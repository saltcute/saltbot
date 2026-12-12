import { type ChatInputCommandInteraction, type MessageComponentInteraction, MessageFlags, SlashCommandSubcommandGroupBuilder } from "discord.js";
import { Connections } from "@/bot/core/connections";
import { Util } from "@/bot/util";
import { ResultTypes } from "@/bot/util/telemetry/type";
import { kamaiUser, lxnsFriendCode } from "../../options";

export class LinkUserCommand {
    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        const tracker = interaction.options.getSubcommand();
        let username: string | undefined;
        switch (tracker) {
            case "kamai": {
                username = interaction.options.getString("user", true);
                break;
            }
            case "divingfish": {
                username = interaction.options.getString("username", true);
                break;
            }
            case "lxns": {
                username = interaction.options.getString("friendcode", true);
                break;
            }
        }
        if (!(tracker === "gcm-net" || tracker === "gcm-net-intl") && !username) {
            await interaction.reply({
                content: "Please provide your username.",
                flags: MessageFlags.Ephemeral,
            });
            return ResultTypes.INVALID_USERNAME;
        }
        switch (tracker) {
            case "kamai":
            case "divingfish":
            case "lxns":
                await Connections.setLink(interaction.user.id, tracker === "lxns" ? "lxns-chuni" : tracker, username as string);
                await interaction.reply({
                    content: `I have linked your discord account to your \`${tracker}\` account \`${username}\`. You can now omit the username field next time you use \`/chu b50 ${tracker}\`.`,
                    flags: MessageFlags.Ephemeral,
                });
                break;
            case "gcm-net":
            case "gcm-net-intl": {
                await Util.gcmNetLinkNotice(interaction, tracker, "chunithm");
            }
        }

        return ResultTypes.LINK_SUCCESS;
    };

    static readonly componentPrefix = "chuni::tracker.link.";
    static readonly component = async (interaction: MessageComponentInteraction) => {
        if (!interaction.isButton()) return;
        const action = interaction.customId.slice(this.componentPrefix.length);
        switch (true) {
            case action === "nocomment":
                await interaction.update({
                    content: "Okay, I will remind you the next time.",
                    components: [],
                });
                break;
            case action.startsWith("ignore"): {
                const [_, tracker, userId] = action.split(".");
                if (tracker && userId) {
                    if (!interaction.user.id) return;
                    if (userId !== interaction.user.id) {
                        await interaction.reply({
                            content: "Bruh you shouldn't be seeing this.",
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }
                    if (!(tracker === "kamai" || tracker === "divingfish" || tracker === "lxns-chuni")) {
                        await interaction.reply({
                            content: "This shouldn't happen but I don't see the tracker you are using. Please try again.",
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }
                    await Connections.setIgnored(userId, tracker);
                    await interaction.update({
                        content: `Okay, I won't bother you again, but you can always use \`/chu link ${tracker === "lxns-chuni" ? "lxns" : tracker}\` to link your account if you changed your mind.`,
                        components: [],
                    });
                    break;
                }
                break;
            }
            default: {
                const [tracker, userId, username] = action.split(".");
                if (tracker && userId && username) {
                    if (!interaction.user.id) return;
                    if (userId !== interaction.user.id) {
                        await interaction.reply({
                            content: "Bruh you shouldn't be seeing this.",
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }
                    if (!username) {
                        await interaction.reply({
                            content: "This shouldn't happen but I don't see a username. Please try again.",
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }
                    if (!(tracker === "kamai" || tracker === "divingfish" || tracker === "lxns-chuni")) {
                        await interaction.reply({
                            content: "This shouldn't happen but I don't see the tracker you are using. Please try again.",
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }
                    await Connections.setLink(userId, tracker, username);
                    await interaction.update({
                        content: `I have linked your discord account to your \`${tracker}\` account \`${username}\`. You can now omit the username field next time you use the command.`,
                        components: [],
                    });
                }
            }
        }
    };

    static readonly data = new SlashCommandSubcommandGroupBuilder()
        .setName("link")
        .setDescription("Link your CHUNITHM account to your discord account.")
        .setDescriptionLocalizations({ "zh-CN": "绑定你的 中二节奏 账号。", "zh-TW": "連結您的 CHUNITHM 使用者資料。" })
        .addSubcommand((subcommand) =>
            subcommand
                .setName("kamai")
                .setDescription("Link your Kamaitachi account.")
                .setDescriptionLocalizations({ "zh-CN": "绑定你的 Kamaitachi 账号。", "zh-TW": "連結您的 Kamaitachi 使用者資料。" })
                .addStringOption(kamaiUser().setRequired(true)),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("lxns")
                .setDescription("Link your LXNS account.")
                .setDescriptionLocalizations({ "zh-CN": "绑定你的 落雪查分器 账号。", "zh-TW": "連結您的 LXNS 使用者資料。" })
                .addStringOption(lxnsFriendCode().setRequired(true)),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("gcm-net")
                .setDescription("Link your CHUNITHM-NET account.")
                .setDescriptionLocalizations({ "zh-CN": "绑定你的 CHUNITHM-NET 账号。", "zh-TW": "連結您的 CHUNITHM-NET 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand.setName("gcm-net-intl").setDescription("Link your CHUNITHM-NET (International ver.) account.").setDescriptionLocalizations({
                "zh-CN": "绑定你的 CHUNITHM-NET (国际版) 账号。",
                "zh-TW": "連結您的 CHUNITHM-NET (國際版) 使用者資料。",
            }),
        );
}
