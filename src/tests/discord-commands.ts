import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatInputCommandInteraction } from "discord.js";
import { type Interaction, MessageFlags, SlashCommandBuilder, SlashCommandSubcommandBuilder, SlashCommandSubcommandGroupBuilder } from "discord.js";
import { Preferences } from "@/bot/core/preferences";
import { createCommandHandler } from "@/bot/discord/command-handler";
import { getGcmChart } from "@/bot/discord/gcm-chart";
import { linkPrompt } from "@/bot/discord/link-prompt";
import { versionFolders } from "@/bot/discord/maimai/folder/helpers";
import { folderThemes } from "@/bot/discord/maimai/folder/themes";
import { LinkUserCommand } from "@/bot/discord/maimai/link";
import { best50Theme, localizedChoices } from "@/bot/discord/options";
import { Telemetry } from "@/bot/util/telemetry";
import { ResultTypes } from "@/bot/util/telemetry/type";

function interaction(kind: "chat" | "autocomplete" | "button" | "select", path: string, fields = {}) {
    const [commandName, ...parts] = path.split(" ");
    return {
        commandName,
        options: {
            getSubcommandGroup: () => (parts.length === 2 ? parts[0] : null),
            getSubcommand: () => parts.at(-1) ?? null,
        },
        customId: path,
        isAutocomplete: () => kind === "autocomplete",
        isChatInputCommand: () => kind === "chat",
        isButton: () => kind === "button",
        isStringSelectMenu: () => kind === "select",
        ...fields,
    } as unknown as Interaction;
}

test("registration and dispatch use the same enabled subcommands and group paths", async (t) => {
    const log = t.mock.method(Telemetry, "logDiscordCommand", async () => {});
    const execute = t.mock.fn(async () => ResultTypes.SUCCESS);
    const autocomplete = t.mock.fn(async () => {});
    const disabled = t.mock.fn(async () => ResultTypes.ERROR);
    const group = new SlashCommandSubcommandGroupBuilder()
        .setName("b50")
        .setDescription("Scores")
        .addSubcommand((sub) => sub.setName("kamai").setDescription("Kamaitachi").addStringOption(best50Theme().setAutocomplete(true)));
    const commands = createCommandHandler([
        {
            data: new SlashCommandBuilder().setName("mai").setDescription("maimai"),
            subcommands: [
                { data: group, execute, autocomplete },
                LinkUserCommand,
                { data: new SlashCommandSubcommandBuilder().setName("chart").setDescription("Chart"), enabled: false, execute: disabled },
            ],
        },
    ]);
    assert.deepEqual(
        commands.data[0].toJSON().options?.map((option) => option.name),
        ["b50", "link"],
    );
    await commands.handleInteraction(interaction("chat", "mai b50 kamai"));
    await commands.handleInteraction(interaction("autocomplete", "mai b50 kamai"));
    const reply = t.mock.fn(async (_message: { flags: MessageFlags }) => {});
    const respond = t.mock.fn(async (_choices: unknown[]) => {});
    await commands.handleInteraction(interaction("chat", "mai b50 disabled", { reply }));
    await commands.handleInteraction(interaction("chat", "mai chart", { reply }));
    await commands.handleInteraction(interaction("autocomplete", "mai chart", { respond }));
    assert.deepEqual(
        reply.mock.calls.map((call) => call.arguments[0].flags),
        [MessageFlags.Ephemeral, MessageFlags.Ephemeral],
    );
    assert.deepEqual(respond.mock.calls[0].arguments, [[]]);
    await commands.handleInteraction(interaction("chat", "chu b50 kamai"));
    await commands.handleInteraction(interaction("chat", "mai b50 kamai", { deferred: true }));
    assert.equal(execute.mock.callCount(), 1);
    assert.equal(autocomplete.mock.callCount(), 1);
    assert.equal(disabled.mock.callCount(), 0);
    assert.equal(log.mock.callCount(), 1);
    assert.deepEqual(log.mock.calls[0].arguments.slice(1), [["mai", "b50", "kamai"], ResultTypes.SUCCESS]);
});

test("standalone commands, direct subcommands, buttons and select menus reach just their handler", async (t) => {
    t.mock.method(Telemetry, "logDiscordCommand", async () => {});
    const standalone = t.mock.fn(async () => ResultTypes.SUCCESS);
    const execute = t.mock.fn(async () => ResultTypes.CONFIG_SUCCESS);
    const component = t.mock.fn(async () => {});
    const update = t.mock.fn(async () => {});
    const commands = createCommandHandler([
        { data: new SlashCommandBuilder().setName("maint").setDescription("Maintenance"), execute: standalone },
        {
            data: new SlashCommandBuilder().setName("mai").setDescription("maimai"),
            subcommands: [
                LinkUserCommand,
                {
                    data: new SlashCommandSubcommandBuilder().setName("config").setDescription("Defaults"),
                    execute,
                    componentPrefix: "mai::config.",
                    component,
                },
            ],
        },
    ]);
    await commands.handleInteraction(interaction("chat", "maint"));
    await commands.handleInteraction(interaction("chat", "mai config"));
    await commands.handleInteraction(interaction("button", "maimai::tracker.link.nocomment", { update }));
    await commands.handleInteraction(interaction("select", "mai::config.cmd._._"));
    await commands.handleInteraction(interaction("button", "chu::config.resetall._._"));
    assert.equal(standalone.mock.callCount(), 1);
    assert.equal(execute.mock.callCount(), 1);
    assert.equal(component.mock.callCount(), 1);
    assert.equal(update.mock.callCount(), 1);
});

test("choice localization preserves Discord locale codes", () => {
    const choices = localizedChoices([{ name: "Japan", value: "DX", nameLocalizations: { "zh-CN": "日服", "zh-TW": "日本" } }]);
    assert.deepEqual(best50Theme().addChoices(choices).toJSON().choices?.[0].name_localizations, { "zh-CN": "日服", "zh-TW": "日本" });
});

test("link buttons keep the custom IDs already used by Discord messages", () => {
    const prompt = linkPrompt(LinkUserCommand.componentPrefix, "kamai", "1234", "player");
    assert.deepEqual(
        prompt.components[0].toJSON().components.map((button) => "custom_id" in button && button.custom_id),
        ["maimai::tracker.link.kamai.1234.player", "maimai::tracker.link.nocomment", "maimai::tracker.link.ignore.kamai.1234"],
    );
});

test("commands without a version use the latest theme unless explicitly selected or saved", () => {
    const themes = [{ value: "latest" }, { value: "older" }];
    assert.equal(Preferences.theme(null, undefined, themes), "latest");
    assert.equal(Preferences.theme(null, "removed", themes), "latest");
    assert.equal(Preferences.theme(null, "older", themes), "older");
    assert.equal(Preferences.theme("latest", "older", themes), "latest");
});

test("maimai folder themes match the release across regions unless selected or saved", () => {
    const folders = versionFolders({ id: "version-prism-plus", version: "PRiSM PLUS", plate: "彩", songs: [], goals: ["sss", "fc"] });
    for (const { themeVersion } of folders) {
        assert.equal(Preferences.theme(null, undefined, folderThemes, themeVersion), "jp-prismplus");
        assert.equal(Preferences.theme(null, "removed", folderThemes, themeVersion), "jp-prismplus");
        assert.equal(Preferences.theme(null, "cn-2027", folderThemes, themeVersion), "cn-2027");
        assert.equal(Preferences.theme("jp-circle", "cn-2027", folderThemes, themeVersion), "jp-circle");
    }
    assert.equal(Preferences.theme(null, undefined, folderThemes, "jp-buddies"), "jp-magical");
});

test("Best 50 uses the matching version theme before falling back to the latest", () => {
    const themes = [{ value: "jp-magical-landscape" }, { value: "jp-prism-landscape" }, { value: "jp-prism-portrait" }];
    assert.equal(Preferences.theme(null, undefined, themes, "jp-prism"), "jp-prism-landscape");
    assert.equal(Preferences.theme(null, "removed", themes, "jp-prism"), "jp-prism-landscape");
    assert.equal(Preferences.theme(null, undefined, themes, "jp-festival"), "jp-magical-landscape");
    assert.equal(Preferences.theme(null, "jp-prism-portrait", themes, "jp-prism"), "jp-prism-portrait");
    assert.equal(Preferences.theme("jp-magical-landscape", "jp-prism-portrait", themes, "jp-prism"), "jp-magical-landscape");

    const ongeki = [{ value: "jp-refresh-landscape" }, { value: "jp-brightmemory-landscape" }];
    assert.equal(Preferences.theme(null, undefined, ongeki, "jp-brightmemoryact3"), "jp-brightmemory-landscape");
});

test("GCM chart scores use the regional song ID and preserve the selected rating mode", async () => {
    const charts = [
        { artist: "Artist", level: "10", internalLevel: 10.2 },
        { artist: "Artist", level: "13+" },
    ];
    const adapter = {
        maintenanceSchedule: { isMaintenance: () => false },
        allNetMaintenanceError: { getDiscordMarkdownContent: () => "Maintenance" },
        async getPlayerInfo(_username: string, mode: string) {
            assert.equal(mode, "new");
            return { data: { name: "Player", rating: 15 } };
        },
        async getPlayerScore(_username: string, id: string) {
            assert.equal(id, "regional-id");
            return { data: { master: 100 } };
        },
        async getPlayerProfilePicture() {
            return { data: Buffer.from("image") };
        },
    };
    const search = async (_chart: { artist: string }, level: number) => ({
        data:
            level === 10.2
                ? []
                : [{ chart: { identifier: "other-id", artist: "Other" } }, { chart: { identifier: "regional-id", artist: "Artist" } }],
    });
    const replies: string[] = [];
    const command = interaction("chat", "chu chart", {
        editReply: async ({ content }: { content: string }) => replies.push(content),
    }) as ChatInputCommandInteraction;
    const read = (username?: string) => getGcmChart(command, "gcm-net-intl", username, charts, search, adapter, "new");
    assert.equal(await read(), ResultTypes.INVALID_USERNAME);
    assert.match(replies[0], /chu link gcm-net-intl/);
    assert.deepEqual(await read("linked"), { username: "Player", rating: 15, scores: { master: 100 }, profilePicture: Buffer.from("image") });
    adapter.maintenanceSchedule.isMaintenance = () => true;
    assert.equal(await read("linked"), ResultTypes.ERROR);
    assert.equal(replies.at(-1), "Maintenance");
});
