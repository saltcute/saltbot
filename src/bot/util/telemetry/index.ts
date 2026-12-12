import type { ChatInputCommandInteraction, CommandInteractionOption } from "discord.js";
import { getDatabase } from "@/bot/core/database";
import { ResultTypes } from "./type";

type Argument = { name: string; value?: string } | { name: string; options: Argument[] };

function serializeOption({ name, options, value }: CommandInteractionOption): Argument {
    if (options?.length) return { name, options: options.map(serializeOption) };
    return { name, value: value?.toString() };
}

export class Telemetry {
    public static async logDiscordCommand(interaction: ChatInputCommandInteraction, command: string[], result: ResultTypes): Promise<void> {
        if (result === ResultTypes.IGNORED) return;
        const usage = {
            source: "discord",
            user: { name: interaction.user.username, id: interaction.user.id },
            place: { guildId: interaction.guildId || "", channelId: interaction.channelId || "" },
            command,
            args: interaction.options.data.map(serializeOption),
            result,
            time: new Date(),
        };
        await getDatabase().collection("usage").insertOne(usage);
    }
}
