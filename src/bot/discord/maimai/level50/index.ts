import {
    ActionRowBuilder,
    AttachmentBuilder,
    ButtonBuilder,
    ButtonStyle,
    type ChatInputCommandInteraction,
    type MessageComponentInteraction,
    MessageFlags,
    SlashCommandSubcommandGroupBuilder,
} from "discord.js";
import { BaseError, type DataOrError } from "maidraw";
import { Level50Painter } from "maidraw/maimai";
import { KamaiTachiScoreAdapter } from "maidraw-kamai-tachi-adapter/maimai";
import { LxnsScoreAdapter } from "maidraw-lxns-adapter/maimai";
import { MaishiftScoreAdapter } from "maidraw-maishift-adapter/maimai";
import { getConfig } from "@/bot/core/config";
import { Connections } from "@/bot/core/connections";
import { Preferences } from "@/bot/core/preferences";
import { Util } from "@/bot/util/index";
import { ResultTypes } from "@/bot/util/telemetry/type";
import { linkPrompt } from "../../link-prompt";
import { kamaiProfilePicture, kamaiUser, localizedChoices } from "../../options";
import { database } from "../database";
import { LinkUserCommand } from "../link";

const lxns = new LxnsScoreAdapter({
    auth: getConfig("maimai::lxns.token"),
    database,
});
const kamai = new KamaiTachiScoreAdapter({ database });
const maishift = new MaishiftScoreAdapter(database);
// const divingfish = new MaiDraw.Maimai.Adapters.DivingFish({
//     auth: getConfig("maimai::divingFish.token"),
// });

const painter = new Level50Painter(database);

export class Level50ChartCommand {
    // private static readonly AVAILABLE_VERSION_THEME = ["jp-finale", "jp-buddies", "jp-buddiesplus", "jp-prism", "jp-prismplus", "jp-circle"];
    // private static readonly DEFAULT_VERSION = "jp-prismplus";
    private static readonly DEFAULT_THEME = "jp-magical-portrait";
    private static readonly DEFAULT_USE_TRACKER_PROFILE_PICTURE = true;

    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        let result: DataOrError<Buffer>,
            useBrainrot = false;
        const saved = await Preferences.get(interaction.user.id, { game: "mai", command: "level50" });
        const theme =
            interaction.options.getString("theme", false) ||
            Preferences.pick(saved.theme, this.themes) ||
            (Util.isAprilFools() ? "salt-2026-portrait" : this.DEFAULT_THEME);
        const level = interaction.options.getNumber("level", true);
        if (level < 1 || level > 15) {
            await interaction.reply({
                content: "Invalid level. Please try again with a level between 1 and 15.",
                flags: [MessageFlags.Ephemeral],
            });
        }
        const page = interaction.options.getInteger("page", false) || 1;
        const pfpOption = interaction.options.getBoolean("use_profile_picture", false);
        const useProfilePicture = pfpOption ?? Preferences.flag(saved.use_profile_picture) ?? this.DEFAULT_USE_TRACKER_PROFILE_PICTURE;
        const tracker = interaction.options.getSubcommand();
        if (!(tracker === "kamai" || tracker === "divingfish" || tracker === "lxns" || tracker === "maishift")) {
            await interaction.editReply({
                content: "Invalid tracker. Please try again.",
            });
            return ResultTypes.INVALID_TRACKER;
        }
        let username: string | null = null;
        switch (tracker) {
            case "kamai": {
                username = interaction.options.getString("user");
                break;
            }
            case "divingfish": {
                username = interaction.options.getString("username");
                break;
            }
            case "lxns": {
                username = interaction.options.getString("friendcode");
                break;
            }
            case "maishift": {
                username = interaction.options.getString("username");
                break;
            }
        }
        if (username == null) {
            const dbUsername = await Connections.getLink(interaction.user.id, tracker);
            if (!dbUsername) {
                await interaction.reply({
                    content: `Please provide your ${tracker === "lxns" ? "friend code" : "username"}. To use without a ${tracker === "lxns" ? "friend code" : "username"}, you need to select "remember my username" after generating a chart or use \`/mai link\` to link your account.`,
                    flags: MessageFlags.Ephemeral,
                });
                return ResultTypes.INVALID_USERNAME;
            } else {
                username = dbUsername;
            }
        }
        await interaction.deferReply();
        switch (tracker) {
            case "kamai": {
                const { data: score, err: serr } = await kamai.getPlayerLevel50(username, level, page);
                if (serr) {
                    await Util.reportError(interaction, serr);
                    return ResultTypes.ERROR;
                }
                if (score && score.findIndex((v) => v.chart.title === "Baqeela") !== -1) {
                    useBrainrot = true;
                }
                result = await painter.drawWithScoreSource(kamai, { username, level, page }, { theme });
                break;
            }
            case "divingfish": {
                // result = await painter.drawWithScoreSource(divingfish, { username, level, page }, { theme });
                result = { err: new BaseError("saltbot", "unsupported-action", "Diving-fish is not supported") };
                break;
            }
            case "lxns": {
                result = await painter.drawWithScoreSource(
                    lxns,
                    { username, level, page },
                    {
                        theme,
                        profilePicture: useProfilePicture ? undefined : null,
                    },
                );
                break;
            }
            case "maishift": {
                result = await painter.drawWithScoreSource(
                    maishift,
                    { username, level, page },
                    {
                        theme,
                        profilePicture: useProfilePicture ? undefined : null,
                    },
                );
                break;
            }
        }
        if (result.err) {
            await Util.reportError(interaction, result.err);
            return ResultTypes.TRACKER_BAD_RESPONSE;
        } else {
            await interaction.editReply({
                content: `Showing results ${(page - 1) * 50 + 1} to ${page * 50}`,
                files: [
                    new AttachmentBuilder(result.data, {
                        name: "result.png",
                    }),
                ],
                components: [this.pageButtons(tracker, username, theme, level, page)],
            });
            const connections = await Connections.get(interaction.user.id);
            const link = connections?.links?.[tracker];
            const ignore = connections?.ignored?.[tracker];
            if (!link && !ignore) {
                await interaction.followUp(linkPrompt(LinkUserCommand.componentPrefix, tracker, interaction.user.id, username));
            }
            if (useBrainrot) {
                const content = Util.brainrotGenerator();
                if (content) {
                    await interaction.followUp({
                        content,
                    });
                    return ResultTypes.GENERATE_BAQEELA_SUCCESS;
                }
            }
            return ResultTypes.GENERATE_SUCCESS;
        }
    };
    static readonly componentPrefix = "maimai::level50.page.";

    private static pageButtons(tracker: string, username: string, theme: string, level: number, page: number) {
        const prefix = `${Level50ChartCommand.componentPrefix}${tracker},${username},${theme},${level},`;
        return new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
                .setLabel("Previous Page")
                .setStyle(ButtonStyle.Primary)
                .setCustomId(`${prefix}${Math.max(1, page - 1)}`)
                .setDisabled(page <= 1),
            new ButtonBuilder()
                .setLabel("Next Page")
                .setStyle(ButtonStyle.Primary)
                .setCustomId(`${prefix}${page + 1}`),
        );
    }

    static readonly component = async (interaction: MessageComponentInteraction) => {
        if (!interaction.isButton()) return;
        const [tracker, username, theme, levelRaw, pageRaw] = interaction.customId.slice(this.componentPrefix.length).split(",");
        const level = parseFloat(levelRaw),
            page = parseInt(pageRaw, 10);
        if (tracker === "kamai" && username && theme && level && page >= 1) {
            if (interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
                await interaction.reply({
                    content: "You can't change the page of someone else's chart.",
                    flags: [MessageFlags.Ephemeral],
                });
                return;
            }
            await interaction.update({
                content: `Loading results ${(page - 1) * 50 + 1} to ${page * 50}...`,
                files: [],
                components: [],
            });
            let result: DataOrError<Buffer>;
            switch (tracker) {
                case "kamai":
                    result = await painter.drawWithScoreSource(kamai, { username, level, page }, { theme });
                    break;
            }
            if (result.err) {
                await Util.reportError(interaction, result.err);
                return;
            } else {
                await interaction
                    .editReply({
                        content: `Showing results ${(page - 1) * 50 + 1} to ${page * 50}`,
                        files: [
                            new AttachmentBuilder(result.data, {
                                name: "result.png",
                            }),
                        ],
                        components: [this.pageButtons(tracker, username, theme, level, page)],
                    })
                    .catch(() => {});
            }
        }
    };

    static readonly themes = [
        {
            name: "maimai でらっくす MAGiCAL (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす MAGiCAL（日服），纵向",
                "zh-TW": "maimai でらっくす MAGiCAL（日本），縱向",
            },
            value: "jp-magical-portrait",
        },
        {
            name: "maimai でらっくす CiRCLE PLUS (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす CiRCLE PLUS（日服），纵向",
                "zh-TW": "maimai でらっくす CiRCLE PLUS（日本），縱向",
            },
            value: "jp-circleplus-portrait",
        },
        {
            name: "maimai でらっくす CiRCLE (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす CiRCLE（日服），纵向",
                "zh-TW": "maimai でらっくす CiRCLE（日本），縱向",
            },
            value: "jp-circle-portrait",
        },
        {
            name: "maimai でらっくす PRiSM PLUS (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす PRiSM PLUS（日服），纵向",
                "zh-TW": "maimai でらっくす PRiSM PLUS（日本），縱向",
            },
            value: "jp-prismplus-portrait",
        },
        {
            name: "maimai でらっくす PRiSM (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす PRiSM（日服），纵向",
                "zh-TW": "maimai でらっくす PRiSM（日本），縱向",
            },
            value: "jp-prism-portrait",
        },
        {
            name: "maimai でらっくす BUDDiES PLUS (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす BUDDiES PLUS（日服），纵向",
                "zh-TW": "maimai でらっくす BUDDiES PLUS（日本），縱向",
            },
            value: "jp-buddiesplus-portrait",
        },
        {
            name: "maimai でらっくす BUDDiES (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai でらっくす BUDDiES（日服），纵向",
                "zh-TW": "maimai でらっくす BUDDiES（日本），縱向",
            },
            value: "jp-buddies-portrait",
        },
        {
            name: "maimai FiNALE (Japan), portrait",
            nameLocalizations: {
                "zh-CN": "maimai FiNALE（日服），纵向",
                "zh-TW": "maimai FiNALE（日本），縱向",
            },
            value: "jp-finale-portrait",
        },
        {
            name: "舞萌DX 2024 (China), portrait",
            nameLocalizations: {
                "zh-CN": "舞萌DX 2024（国服），纵向",
                "zh-TW": "舞萌DX 2024（中國），縱向",
            },
            value: "cn-2024-portrait",
        },
    ];

    static readonly levels = [
        {
            name: "15",
            value: 15,
        },
        {
            name: "14+",
            value: 14.7,
        },
        {
            name: "14",
            value: 14,
        },
        {
            name: "13+",
            value: 13.7,
        },
        {
            name: "13",
            value: 13,
        },
        {
            name: "12+",
            value: 12.7,
        },
        {
            name: "12",
            value: 12,
        },
        {
            name: "11+",
            value: 11.7,
        },
        {
            name: "11",
            value: 11,
        },
        {
            name: "10+",
            value: 10.7,
        },
        {
            name: "10",
            value: 10,
        },
        {
            name: "9+",
            value: 9.7,
        },
        {
            name: "9",
            value: 9,
        },
        {
            name: "8+",
            value: 8.7,
        },
        {
            name: "8",
            value: 8,
        },
        {
            name: "7+",
            value: 7.7,
        },
        {
            name: "7",
            value: 7,
        },
        {
            name: "6",
            value: 6,
        },
        {
            name: "5",
            value: 5,
        },
        {
            name: "4",
            value: 4,
        },
        {
            name: "3",
            value: 3,
        },
        {
            name: "2",
            value: 2,
        },
        {
            name: "1",
            value: 1,
        },
    ];

    static readonly data = new SlashCommandSubcommandGroupBuilder()
        .setName("level50")
        .setDescription("Generate a chart of your best scores in a specific level.")
        .setDescriptionLocalizations({ "zh-CN": "生成等级牌子图片。", "zh-TW": "生成等級最高分圖像。" })
        .addSubcommand((subcommand) =>
            subcommand
                .setName("kamai")
                .setDescription("Get Level 50 scores from Kamaitachi.")
                .setDescriptionLocalizations({ "zh-CN": "从 Kamaitachi 获取 L50 信息。", "zh-TW": "從 Kamaitachi 獲取 Level 50 資料。" })
                .addNumberOption((option) =>
                    option
                        .setName("level")
                        .setNameLocalizations({ "zh-CN": "难度", "zh-TW": "難度" })
                        .setDescription("The target level for the Level 50 chart.")
                        .setDescriptionLocalizations({ "zh-CN": "选择生成 L50 图片的目标难度。", "zh-TW": "選擇生成 Level 50 圖像的目標難度。" })
                        .setRequired(true)
                        .addChoices(this.levels),
                )
                .addStringOption(kamaiUser())
                .addIntegerOption((option) =>
                    option
                        .setName("page")
                        .setNameLocalizations({ "zh-CN": "分页", "zh-TW": "分頁" })
                        .setDescription("The page number for the Level 50 chart. (50 scores per page)")
                        .setDescriptionLocalizations({
                            "zh-CN": "选择生成 L50 图片的页码。（每页 50 个）",
                            "zh-TW": "選擇生成 Level 50 圖像的頁碼。（每頁 50 個）",
                        }),
                )
                .addStringOption((option) =>
                    option
                        .setName("theme")
                        .setNameLocalizations({ "zh-CN": "主题", "zh-TW": "主題" })
                        .setDescription("Choose from a variety of themes for your Level 50 chart.")
                        .setDescriptionLocalizations({ "zh-CN": "选择 L50 图片的主题。", "zh-TW": "選擇 Level 50 圖像的主題。" })
                        .addChoices(localizedChoices(this.themes)),
                )
                .addBooleanOption(kamaiProfilePicture()),
        );
}
