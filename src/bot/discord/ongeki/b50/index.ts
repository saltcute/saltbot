import { AttachmentBuilder, type ChatInputCommandInteraction, MessageFlags } from "discord.js";
import type { DataOrError } from "maidraw";
import { Best50Painter } from "maidraw/ongeki";
import { OngekiNetAdapter } from "maidraw-gcm-net-adapter/ongeki";
import { KamaiTachiScoreAdapter } from "maidraw-kamai-tachi-adapter/ongeki";
import { Connections } from "@/bot/core/connections";
import { Preferences } from "@/bot/core/preferences";
import { Util } from "@/bot/util/index";
import { ResultTypes } from "@/bot/util/telemetry/type";
import { linkPrompt } from "../../link-prompt";
import { best50Group, best50Theme, best50User, kamaiProfilePicture, kamaiUser, localizedChoices, ongekiType } from "../../options";
import { database, otogedb } from "../database";
import { LinkUserCommand } from "../link";

const kamai = new KamaiTachiScoreAdapter({ database });
const gcmNet = new OngekiNetAdapter({ database: otogedb });

const painter = new Best50Painter(database);
const otogedbPainter = new Best50Painter(otogedb);

export class Best50ChartCommand {
    private static readonly AVAILABLE_VERSION_THEME = ["jp-refresh", "jp-brightmemory"];
    private static readonly DEFAULT_VERSION_BY_TRACKER = {
        kamai: "jp-brightmemoryact3",
        "gcm-net": "jp-refreshact2",
    };
    private static readonly DEFAULT_THEME_BY_TRACKER = {
        kamai: "jp-brightmemory-landscape",
        "gcm-net": "jp-refresh-landscape",
    };
    private static readonly DEFAULT_USE_TRACKER_PROFILE_PICTURE = true;
    private static readonly DEFAULT_RATING_ALOGRITHM_BY_TRACKER = {
        kamai: "classic",
        "gcm-net": "refresh",
    };

    private static readonly DEFAULT_VERSION_RATING_ALOGRITHM_MAP: Record<string, "refresh" | "classic"> = {
        "jp-refreshact2": "refresh",
        "jp-refreshact1": "refresh",
        "jp-brightmemoryact3": "classic",
        "jp-brightmemoryact2": "classic",
        "jp-brightmemoryact1": "classic",
        "jp-bright": "classic",
        "jp-redplus": "classic",
        "jp-red": "classic",
        "jp-summerplus": "classic",
        "jp-summer": "classic",
        "jp-plus": "classic",
        "jp-ongeki": "classic",
    };
    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        let result: DataOrError<Buffer>;

        const tracker = interaction.options.getSubcommand();

        if (!(tracker === "kamai" || tracker === "gcm-net")) {
            await interaction.reply({
                content: "Invalid tracker. Please try again.",
                flags: MessageFlags.Ephemeral,
            });
            return ResultTypes.INVALID_TRACKER;
        }
        let username: string | null = null;
        const saved = await Preferences.get(interaction.user.id, { game: "geki", command: "b50", tracker });
        const version =
            interaction.options.getString("version", false) ||
            Preferences.pick(saved.version, this.versions) ||
            this.DEFAULT_VERSION_BY_TRACKER[tracker];
        const themeVersion = version.includes("act") ? version.replace(/act[1-3]/, "") : version;
        const requestedType = interaction.options.getString("type", false) || Preferences.pick(saved.type, this.types);
        const type =
            requestedType === "classic"
                ? "classic"
                : requestedType === "refresh"
                  ? "refresh"
                  : this.DEFAULT_VERSION_RATING_ALOGRITHM_MAP[version] || this.DEFAULT_RATING_ALOGRITHM_BY_TRACKER[tracker];

        const theme =
            (interaction.options.getString("theme", false) ||
                Preferences.pick(saved.theme, this.themes) ||
                (themeVersion && this.AVAILABLE_VERSION_THEME.includes(themeVersion)
                    ? `${themeVersion}-landscape`
                    : this.DEFAULT_THEME_BY_TRACKER[tracker])) +
            "-" +
            type;

        const pfpOption = interaction.options.getBoolean("use_profile_picture", false);
        const useProfilePicture = pfpOption ?? Preferences.flag(saved.use_profile_picture) ?? this.DEFAULT_USE_TRACKER_PROFILE_PICTURE;
        switch (tracker) {
            case "kamai": {
                username = interaction.options.getString("user");
                break;
            }
        }
        const mention = interaction.options.getUser("dox");
        if (username == null) {
            if (mention) {
                const dbUsername = await Connections.getLink(mention.id, tracker);
                if (!dbUsername) {
                    await interaction.reply({
                        content: `This user has not connected their ${tracker} username to their Discord account.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return ResultTypes.INVALID_USERNAME;
                } else username = dbUsername;
            } else {
                const dbUsername = await Connections.getLink(interaction.user.id, tracker);
                if (!dbUsername) {
                    if (tracker === "gcm-net") {
                        await interaction.reply({
                            content: `Please link your Sega ID using \`/geki link ${tracker}\``,
                            flags: MessageFlags.Ephemeral,
                        });
                    } else {
                        await interaction.reply({
                            content: `Please provide your username. To use without a username, you need to select "remember my username" after generating a chart or use \`/geki link\` to link your account.`,
                            flags: MessageFlags.Ephemeral,
                        });
                    }
                    return ResultTypes.INVALID_USERNAME;
                } else username = dbUsername;
            }
        }

        if (tracker === "gcm-net") {
            if (gcmNet.maintenanceSchedule.isMaintenance()) {
                await interaction.reply({
                    content: gcmNet.allNetMaintenanceError.getDiscordMarkdownContent(),
                });
                return ResultTypes.ERROR;
            }
        }
        await interaction.deferReply();
        switch (tracker) {
            case "kamai": {
                let kamaiInstance: KamaiTachiScoreAdapter;
                switch (version) {
                    case "jp-refreshact2":
                        kamaiInstance = kamai.refreshAct2();
                        break;
                    case "jp-refreshact1":
                        kamaiInstance = kamai.refreshAct1();
                        break;
                    case "jp-brightmemoryact3":
                        kamaiInstance = kamai.brightMemoryAct3();
                        break;
                    case "jp-brightmemoryact2":
                        kamaiInstance = kamai.brightMemoryAct2();
                        break;
                    case "jp-brightmemoryact1":
                        kamaiInstance = kamai.brightMemoryAct1();
                        break;
                    case "jp-bright":
                        kamaiInstance = kamai.bright();
                        break;
                    case "jp-redplus":
                        kamaiInstance = kamai.redPlus();
                        break;
                    case "jp-red":
                        kamaiInstance = kamai.red();
                        break;
                    case "jp-summerplus":
                        kamaiInstance = kamai.summerPlus();
                        break;
                    case "jp-summer":
                        kamaiInstance = kamai.summer();
                        break;
                    case "jp-plus":
                        kamaiInstance = kamai.plus();
                        break;
                    case "jp-ongeki":
                        kamaiInstance = kamai.ongeki();
                        break;
                    default:
                        kamaiInstance = kamai;
                        break;
                }
                result = await painter.drawWithScoreSource(
                    kamaiInstance,
                    { username },
                    {
                        theme,
                        profilePicture: useProfilePicture ? undefined : null,
                        type,
                    },
                );
                break;
            }
            case "gcm-net": {
                result = await otogedbPainter.drawWithScoreSource(
                    gcmNet,
                    { username },
                    {
                        theme,
                        type: "refresh",
                        // profilePicture: useProfilePicture ? undefined : null,
                    },
                );
            }
        }
        if (result.err) {
            await Util.reportError(interaction, result.err);
            return ResultTypes.TRACKER_BAD_RESPONSE;
        } else {
            await interaction.editReply({
                content: "",
                files: [
                    new AttachmentBuilder(result.data, {
                        name: "result.png",
                    }),
                ],
            });
            const connections = await Connections.get(interaction.user.id);
            const link = connections?.links?.[tracker];
            const ignore = connections?.ignored?.[tracker];
            if (!link && !ignore && !mention) {
                await interaction.followUp(linkPrompt(LinkUserCommand.componentPrefix, tracker, interaction.user.id, username));
            }
            return ResultTypes.GENERATE_SUCCESS;
        }
    };
    static readonly types = [
        {
            name: "Best 60 (New 10 + Old 50 + Platinum 50)",
            nameLocalizations: { "zh-CN": "B50（b10 + b50 + p50）" },
            value: "refresh",
        },
        {
            name: "Best 55 (New 15 + Best 30 + Recent 10)",
            nameLocalizations: { "zh-CN": "B55（b15 + b30 + r10）" },
            value: "classic",
        },
    ];

    static readonly themes = [
        {
            name: "オンゲキ Re:Fresh (Japan), landscape",
            nameLocalizations: {
                "zh-CN": "オンゲキ Re:Fresh（日服），横向",
                "zh-TW": "オンゲキ Re:Fresh（日本），橫向",
            },
            value: "jp-refresh-landscape",
        },
        {
            name: "オンゲキ bright MEMORY (Japan), landscape",
            nameLocalizations: {
                "zh-CN": "オンゲキ bright MEMORY（日服），横向",
                "zh-TW": "オンゲキ bright MEMORY（日本），橫向",
            },
            value: "jp-brightmemory-landscape",
        },
    ];

    static readonly versions = [
        {
            name: "オンゲキ Re:Fresh Act.2 (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Re:Fresh Act.2（日服）",
                "zh-TW": "オンゲキ Re:Fresh Act.2（日本）",
            },
            value: "jp-refreshact2",
        },
        {
            name: "オンゲキ Re:Fresh Act.1 (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Re:Fresh Act.1（日服）",
                "zh-TW": "オンゲキ Re:Fresh Act.1（日本）",
            },
            value: "jp-refreshact1",
        },
        {
            name: "オンゲキ Bright MEMORY Act.3 (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Bright MEMORY Act.3（日服）",
                "zh-TW": "オンゲキ Bright MEMORY Act.3（日本）",
            },
            value: "jp-brightmemoryact3",
        },
        {
            name: "オンゲキ Bright MEMORY Act.2 (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Bright MEMORY Act.2 （日服）",
                "zh-TW": "オンゲキ Bright MEMORY Act.2 （日本）",
            },
            value: "jp-brightmemoryact2",
        },
        {
            name: "オンゲキ Bright MEMORY Act.1 (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Bright MEMORY Act.1（日服）",
                "zh-TW": "オンゲキ Bright MEMORY Act.1（日本）",
            },
            value: "jp-brightmemoryact1",
        },
        {
            name: "オンゲキ Bright (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Bright （日服）",
                "zh-TW": "オンゲキ Bright （日本）",
            },
            value: "jp-bright",
        },
        {
            name: "オンゲキ R.E.D. PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ R.E.D. PLUS（日服）",
                "zh-TW": "オンゲキ R.E.D. PLUS（日本）",
            },
            value: "jp-redplus",
        },
        {
            name: "オンゲキ R.E.D. (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ R.E.D.（日服）",
                "zh-TW": "オンゲキ R.E.D.（日本）",
            },
            value: "jp-red",
        },
        {
            name: "オンゲキ SUMMER PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ SUMMER PLUS（日服）",
                "zh-TW": "オンゲキ SUMMER PLUS（日本）",
            },
            value: "jp-summerplus",
        },
        {
            name: "オンゲキ SUMMER (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ SUMMER （日服）",
                "zh-TW": "オンゲキ SUMMER （日本）",
            },
            value: "jp-summer",
        },
        {
            name: "オンゲキ PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ PLUS（日服）",
                "zh-TW": "オンゲキ PLUS（日本）",
            },
            value: "jp-plus",
        },
        {
            name: "オンゲキ (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ（日服）",
                "zh-TW": "オンゲキ（日本）",
            },
            value: "jp-ongeki",
        },
    ];

    static readonly data = best50Group()
        .addSubcommand((subcommand) =>
            subcommand
                .setName("gcm-net")
                .setDescription("Get best 50 scores from オンゲキ-NET.")
                .setDescriptionLocalizations({ "zh-CN": "从 オンゲキ-NET 获取 b50 信息。", "zh-TW": "從 オンゲキ-NET 獲取 Best 50 資料。" })
                .addStringOption(best50Theme().addChoices(localizedChoices(this.themes))),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("kamai")
                .setDescription("Get best 50 scores from Kamaitachi.")
                .setDescriptionLocalizations({ "zh-CN": "从 Kamaitachi 获取 b50 信息。", "zh-TW": "從 Kamaitachi 獲取 Best 50 資料。" })
                .addStringOption(kamaiUser())
                .addUserOption(best50User())
                .addStringOption(ongekiType().addChoices(localizedChoices(this.types)))
                .addStringOption(best50Theme().addChoices(localizedChoices(this.themes)))
                .addStringOption((option) =>
                    option
                        .setName("version")
                        .setNameLocalizations({ "zh-CN": "版本", "zh-TW": "版本" })
                        .setDescription("Select the target version for New Version scores.")
                        .setDescriptionLocalizations({ "zh-CN": "选择 b10/b15 的版本。", "zh-TW": "選擇 New Version 分數的版本。" })
                        .addChoices(localizedChoices(this.versions)),
                )
                .addBooleanOption(kamaiProfilePicture()),
        );
}
