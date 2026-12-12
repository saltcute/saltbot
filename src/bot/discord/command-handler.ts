import { logger } from "@saltcute/logger";
import {
    type AutocompleteInteraction,
    type ButtonInteraction,
    type ChatInputCommandInteraction,
    Collection,
    type Interaction,
    MessageFlags,
    type SlashCommandBuilder,
    type SlashCommandOptionsOnlyBuilder,
    type SlashCommandSubcommandBuilder,
    SlashCommandSubcommandGroupBuilder,
    type StringSelectMenuInteraction,
} from "discord.js";
import { Telemetry } from "@/bot/util/telemetry";
import type { ResultTypes } from "@/bot/util/telemetry/type";

interface Handler {
    execute(interaction: ChatInputCommandInteraction): Promise<ResultTypes>;
    autocomplete?(interaction: AutocompleteInteraction): Promise<void>;
}

interface Subcommand extends Handler {
    data: SlashCommandSubcommandBuilder | SlashCommandSubcommandGroupBuilder;
    enabled?: boolean;
    componentPrefix?: string;
    component?(interaction: ButtonInteraction | StringSelectMenuInteraction): Promise<void>;
}

type Command = (Handler & { data: SlashCommandOptionsOnlyBuilder }) | { data: SlashCommandBuilder; subcommands: Subcommand[] };

export function createCommandHandler(commands: Command[]) {
    // Discord command names cannot contain spaces. Use the full path so groups can share tracker names.
    const handlers = new Collection<string, Handler>();
    const components = new Collection<string, NonNullable<Subcommand["component"]>>();
    const builders = commands.map((command) => command.data);
    for (const command of commands) {
        const { name } = command.data;
        if (!("subcommands" in command)) {
            handlers.set(name, command);
            continue;
        }
        for (const subcommand of command.subcommands) {
            if (subcommand.enabled === false) continue;
            const { data, componentPrefix, component } = subcommand;
            if (data instanceof SlashCommandSubcommandGroupBuilder) {
                command.data.addSubcommandGroup(data);
                for (const option of data.options) handlers.set(`${name} ${data.name} ${option.name}`, subcommand);
            } else {
                command.data.addSubcommand(data);
                handlers.set(`${name} ${data.name}`, subcommand);
            }
            if (componentPrefix && component) components.set(componentPrefix, component);
        }
    }

    async function handleInteraction(interaction: Interaction) {
        if (interaction.isAutocomplete() ? interaction.responded : interaction.replied || interaction.deferred) return;

        try {
            if (interaction.isChatInputCommand() || interaction.isAutocomplete()) {
                const path = [
                    interaction.commandName,
                    interaction.options.getSubcommandGroup(false),
                    interaction.options.getSubcommand(false),
                ].filter((name) => name !== null);
                const handler = handlers.get(path.join(" "));
                // Discord can still send an old subcommand while global changes propagate.
                if (!handler && !builders.some((builder) => builder.name === interaction.commandName)) return;
                if (interaction.isAutocomplete()) {
                    if (handler?.autocomplete) await handler.autocomplete(interaction);
                    else await interaction.respond([]);
                } else if (!handler) {
                    await interaction.reply({ content: "This command is currently unavailable.", flags: MessageFlags.Ephemeral });
                } else {
                    const result = await handler.execute(interaction);
                    Telemetry.logDiscordCommand(interaction, path, result).catch((error) =>
                        logger.withError(error).error("Failed to log command usage."),
                    );
                }
            } else if (interaction.isButton() || interaction.isStringSelectMenu()) {
                const component = components.find((_, prefix) => interaction.customId.startsWith(prefix));
                await component?.(interaction);
            }
        } catch (error) {
            logger.withError(error).error("Failed to handle Discord interaction.");
            if (interaction.isAutocomplete()) {
                if (!interaction.responded) await interaction.respond([]);
            } else if (interaction.isRepliable()) {
                const message = { content: "An error occurred while handling this interaction.", flags: MessageFlags.Ephemeral } as const;
                if (interaction.replied || interaction.deferred) await interaction.followUp(message);
                else await interaction.reply(message);
            }
        }
    }

    return { data: builders, handleInteraction };
}
