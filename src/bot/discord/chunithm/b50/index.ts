import { AttachmentBuilder, type ChatInputCommandInteraction, MessageFlags } from "discord.js";
import type { DataOrError } from "maidraw";
import { BestPainter } from "maidraw/chunithm";
import { ChunithmNetAdapter, ChunithmNetEngAdapter } from "maidraw-gcm-net-adapter/chunithm";
import { KamaiTachiScoreAdapter } from "maidraw-kamai-tachi-adapter/chunithm";
import { LxnsScoreAdapter } from "maidraw-lxns-adapter/chunithm";
import { getConfig } from "@/bot/core/config";
import { Connections } from "@/bot/core/connections";
import { Preferences } from "@/bot/core/preferences";
import { Util } from "@/bot/util/index";
import { ResultTypes } from "@/bot/util/telemetry/type";
import { linkPrompt } from "../../link-prompt";
import { best50Group, best50Theme, best50User, chunithmType, kamaiProfilePicture, kamaiUser, localizedChoices, lxnsFriendCode } from "../../options";
import { database, otogedb, otogedbIntl } from "../database";
import { LinkUserCommand } from "../link";

const kamai = new KamaiTachiScoreAdapter({ database });
const lxns = new LxnsScoreAdapter({
    auth: getConfig("maimai::lxns.token"),
    database,
});
const gcmNet = new ChunithmNetAdapter({ database: otogedb });
const gcmNetIntl = new ChunithmNetEngAdapter({ database: otogedbIntl });

const painter = new BestPainter(database);
const otogeDbPainter = new BestPainter(otogedb);
const otogeDbIntlPainter = new BestPainter(otogedbIntl);

export class Best50ChartCommand {
    private static readonly AVAILABLE_VERSION_THEME = [
        "jp-mate",
        "jp-xversex",
        "jp-xverse",
        "jp-verse",
        "jp-luminousplus",
        "jp-luminous",
        "jp-paradiselost",
    ];
    private static readonly DEFAULT_VERSION_BY_TRACKER = {
        kamai: "jp-verse",
        "lxns-chuni": "cn-2025",
        "gcm-net": "jp-mate",
        "gcm-net-intl": "jp-xversex",
    };
    private static readonly DEFAULT_THEME_BY_TRACKER = {
        kamai: "jp-verse-landscape",
        "lxns-chuni": "jp-verse-landscape",
        "gcm-net": "jp-mate-landscape",
        "gcm-net-intl": "jp-xversex-landscape",
    };
    private static readonly DEFAULT_USE_TRACKER_PROFILE_PICTURE = true;
    private static readonly DEFAULT_RATING_ALOGRITHM = "new";

    private static readonly DEFAULT_VERSION_RATING_ALOGRITHM_MAP: Record<string, "new" | "recents"> = {
        "jp-mate": "new",
        "jp-xversex": "new",
        "jp-xverse": "new",
        "jp-verse": "new",
        "jp-luminousplus": "recents",
        "jp-luminous": "recents",
        "jp-sunplus": "recents",
        "jp-sun": "recents",
        "jp-newplus": "recents",
        "jp-new": "recents",
        "jp-paradiselost": "recents",
        "jp-paradise": "recents",
        "jp-crystalplus": "recents",
        "jp-crystal": "recents",
        "jp-amazonplus": "recents",
        "jp-amazon": "recents",
        "jp-starplus": "recents",
        "jp-star": "recents",
        "jp-airplus": "recents",
        "jp-air": "recents",
        "jp-chunithmplus": "recents",
        "jp-chunithm": "recents",
    };
    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        let result: DataOrError<Buffer>;

        const subCommand = interaction.options.getSubcommand();
        const tracker = subCommand === "lxns" ? "lxns-chuni" : subCommand;
        if (
            !(
                tracker === "kamai" ||
                // tracker == "divingfish" ||
                tracker === "lxns-chuni" ||
                tracker === "gcm-net" ||
                tracker === "gcm-net-intl"
            )
        ) {
            await interaction.reply({
                content: "Invalid tracker. Please try again.",
                flags: MessageFlags.Ephemeral,
            });
            return ResultTypes.INVALID_TRACKER;
        }
        const saved = await Preferences.get(interaction.user.id, { game: "chu", command: "b50", tracker });
        const version =
            interaction.options.getString("version", false) ||
            Preferences.pick(saved.version, this.versions) ||
            this.DEFAULT_VERSION_BY_TRACKER[tracker];
        const maiDrawVersion = (() => {
            switch (version) {
                case "jp-chunithm":
                case "jp-chunithmplus":
                case "jp-air":
                case "jp-airplus":
                case "jp-star":
                case "jp-starplus":
                case "jp-amazon":
                case "jp-amazonplus":
                    return "chunithm";
                case "jp-crystal":
                case "jp-crystalplus":
                case "jp-paradise":
                case "jp-paradiselost":
                    return "crystal";
                case "jp-new":
                case "jp-newplus":
                case "jp-sun":
                case "jp-sunplus":
                case "jp-luminous":
                case "jp-luminousplus":
                    return "new";
                default:
                    return "verse";
            }
        })();
        const requestedType = interaction.options.getString("type", false) || Preferences.pick(saved.type, this.types);
        const type =
            requestedType === "recents"
                ? "recents"
                : requestedType === "new"
                  ? "new"
                  : this.DEFAULT_VERSION_RATING_ALOGRITHM_MAP[version] || this.DEFAULT_RATING_ALOGRITHM;
        const theme =
            (interaction.options.getString("theme", false) ||
                Preferences.pick(saved.theme, this.themes) ||
                (version && this.AVAILABLE_VERSION_THEME.includes(version) ? `${version}-landscape` : this.DEFAULT_THEME_BY_TRACKER[tracker])) +
            "-" +
            type;
        const pfpOption = interaction.options.getBoolean("use_profile_picture", false);
        const useProfilePicture = pfpOption ?? Preferences.flag(saved.use_profile_picture) ?? this.DEFAULT_USE_TRACKER_PROFILE_PICTURE;
        let username: string | null = null;
        switch (tracker) {
            case "kamai": {
                username = interaction.options.getString("user");
                break;
            }
            // case "divingfish": {
            //     // username = interaction.options.getString("username");
            //     break;
            // }
            case "lxns-chuni": {
                username = interaction.options.getString("friendcode");
                break;
            }
        }
        const mention = interaction.options.getUser("dox");
        if (username == null) {
            if (mention) {
                const dbUsername = await Connections.getLink(mention.id, tracker);
                if (!dbUsername) {
                    await interaction.reply({
                        content: `This user has not connected their ${tracker} ${tracker === "lxns-chuni" ? "friend code" : "username"} to their Discord account.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return ResultTypes.INVALID_USERNAME;
                } else username = dbUsername;
            } else {
                const dbUsername = await Connections.getLink(interaction.user.id, tracker);
                if (!dbUsername) {
                    if (tracker === "gcm-net" || tracker === "gcm-net-intl") {
                        await interaction.reply({
                            content: `Please link your Sega ID using \`/chu link ${tracker}\``,
                            flags: MessageFlags.Ephemeral,
                        });
                    } else {
                        await interaction.reply({
                            content: `Please provide your ${tracker === "lxns-chuni" ? "friend code" : "username"}. To use without a ${tracker === "lxns-chuni" ? "friend code" : "username"}, you need to select "remember my username" after generating a chart or use \`/chu link\` to link your account.`,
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
        if (tracker === "gcm-net-intl") {
            if (gcmNetIntl.maintenanceSchedule.isMaintenance()) {
                await interaction.reply({
                    content: gcmNetIntl.allNetMaintenanceError.getDiscordMarkdownContent(),
                });
                return ResultTypes.ERROR;
            }
        }
        await interaction.deferReply();
        switch (tracker) {
            case "kamai": {
                let kamaiInstance: KamaiTachiScoreAdapter;
                switch (version) {
                    case "jp-chunithm":
                        kamaiInstance = kamai.chunithm();
                        break;
                    case "jp-chunithmplus":
                        kamaiInstance = kamai.plus();
                        break;
                    case "jp-air":
                        kamaiInstance = kamai.air();
                        break;
                    case "jp-airplus":
                        kamaiInstance = kamai.airPlus();
                        break;
                    case "jp-star":
                        kamaiInstance = kamai.star();
                        break;
                    case "jp-starplus":
                        kamaiInstance = kamai.starPlus();
                        break;
                    case "jp-amazon":
                        kamaiInstance = kamai.amazon();
                        break;
                    case "jp-amazonplus":
                        kamaiInstance = kamai.amazonPlus();
                        break;
                    case "jp-crystal":
                        kamaiInstance = kamai.crystal();
                        break;
                    case "jp-crystalplus":
                        kamaiInstance = kamai.crystalPlus();
                        break;
                    case "jp-paradise":
                        kamaiInstance = kamai.paradise();
                        break;
                    case "jp-paradiselost":
                        kamaiInstance = kamai.paradiseLost();
                        break;
                    case "jp-new":
                        kamaiInstance = kamai.new();
                        break;
                    case "jp-newplus":
                        kamaiInstance = kamai.newPlus();
                        break;
                    case "jp-sun":
                        kamaiInstance = kamai.sun();
                        break;
                    case "jp-sunplus":
                        kamaiInstance = kamai.sunPlus();
                        break;
                    case "jp-luminous":
                        kamaiInstance = kamai.luminous();
                        break;
                    case "jp-luminousplus":
                        kamaiInstance = kamai.luminousPlus();
                        break;
                    case "jp-verse":
                        kamaiInstance = kamai.verse();
                        break;
                    case "jp-xverse":
                        kamaiInstance = kamai.xverse();
                        break;
                    case "jp-xversex":
                        kamaiInstance = kamai.xversex();
                        break;
                    case "jp-mate":
                        kamaiInstance = kamai.mate();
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
                        version: maiDrawVersion,
                    },
                );
                break;
            }
            // case "divingfish": {
            //     // result =
            //     //     await MaiDraw.Chuni.Best50.drawWithScoreSource(
            //     //         divingfish,
            //     //         username,
            //     //         { theme }
            //     //     );
            //     break;
            // }
            case "lxns-chuni": {
                result = await painter.drawWithScoreSource(
                    lxns,
                    { username },
                    {
                        theme,
                        profilePicture: useProfilePicture ? undefined : null,
                        type: "new",
                    },
                );
                break;
            }
            case "gcm-net": {
                result = await otogeDbPainter.drawWithScoreSource(gcmNet, { username }, { theme });
                break;
            }
            case "gcm-net-intl": {
                result = await otogeDbIntlPainter.drawWithScoreSource(gcmNetIntl, { username }, { theme });
                break;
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
            name: "Best 50 (New 20 + Old 30)",
            nameLocalizations: { "zh-CN": "B50（b20 + b30）" },
            value: "new",
        },
        {
            name: "Best 40 (Recent 10 + Best 30)",
            nameLocalizations: { "zh-CN": "B50（r10 + b30）" },
            value: "recents",
        },
    ];

    static readonly themes = [
        {
            name: "CHUNITHM Mate (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM Mate（日服）",
                "zh-TW": "CHUNITHM Mate（日本）",
            },
            value: "jp-mate-landscape",
        },
        {
            name: "CHUNITHM X-VERSE-X (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM X-VERSE-X（日服）",
                "zh-TW": "CHUNITHM X-VERSE-X（日本）",
            },
            value: "jp-xversex-landscape",
        },
        {
            name: "CHUNITHM X-VERSE (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM X-VERSE（日服）",
                "zh-TW": "CHUNITHM X-VERSE（日本）",
            },
            value: "jp-xverse-landscape",
        },
        {
            name: "CHUNITHM VERSE (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM VERSE（日服）",
                "zh-TW": "CHUNITHM VERSE（日本）",
            },
            value: "jp-verse-landscape",
        },
        {
            name: "CHUNITHM LUMINOUS PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM LUMINOUS PLUS（日服）",
                "zh-TW": "CHUNITHM LUMINOUS PLUS（日本）",
            },
            value: "jp-luminousplus-landscape",
        },
        {
            name: "CHUNITHM LUMINOUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM LUMINOUS（日服）",
                "zh-TW": "CHUNITHM LUMINOUS（日本）",
            },
            value: "jp-luminous-landscape",
        },
        {
            name: "CHUNITHM PARADISE LOST (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM PARADISE LOST（日服）",
                "zh-TW": "CHUNITHM PARADISE LOST（日本）",
            },
            value: "jp-paradiselost-landscape",
        },
    ];

    static readonly versions = [
        {
            name: "CHUNITHM Mate (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM Mate（日服）",
                "zh-TW": "CHUNITHM Mate（日本）",
            },
            value: "jp-mate",
        },
        {
            name: "CHUNITHM X-VERSE-X (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM X-VERSE-X（日服）",
                "zh-TW": "CHUNITHM X-VERSE-X（日本）",
            },
            value: "jp-xversex",
        },
        {
            name: "CHUNITHM X-VERSE (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM X-VERSE（日服）",
                "zh-TW": "CHUNITHM X-VERSE（日本）",
            },
            value: "jp-xverse",
        },
        {
            name: "CHUNITHM VERSE (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM VERSE（日服）",
                "zh-TW": "CHUNITHM VERSE（日本）",
            },
            value: "jp-verse",
        },
        {
            name: "CHUNITHM LUMINOUS PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM LUMINOUS PLUS（日服）",
                "zh-TW": "CHUNITHM LUMINOUS PLUS（日本）",
            },
            value: "jp-luminousplus",
        },
        {
            name: "CHUNITHM LUMINOUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM LUMINOUS （日服）",
                "zh-TW": "CHUNITHM LUMINOUS （日本）",
            },
            value: "jp-luminous",
        },
        {
            name: "CHUNITHM SUN PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM SUN PLUS（日服）",
                "zh-TW": "CHUNITHM SUN PLUS（日本）",
            },
            value: "jp-sunplus",
        },
        {
            name: "CHUNITHM SUN (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM SUN（日服）",
                "zh-TW": "CHUNITHM SUN（日本）",
            },
            value: "jp-sun",
        },
        {
            name: "CHUNITHM NEW PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM NEW PLUS（日服）",
                "zh-TW": "CHUNITHM NEW PLUS（日本）",
            },
            value: "jp-newplus",
        },
        {
            name: "CHUNITHM NEW (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM NEW（日服）",
                "zh-TW": "CHUNITHM NEW（日本）",
            },
            value: "jp-new",
        },
        {
            name: "CHUNITHM PARADISE LOST (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM PARADISE LOST（日服）",
                "zh-TW": "CHUNITHM PARADISE LOST（日本）",
            },
            value: "jp-paradiselost",
        },
        {
            name: "CHUNITHM PARADISE (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM PARADISE（日服）",
                "zh-TW": "CHUNITHM PARADISE（日本）",
            },
            value: "jp-paradise",
        },
        {
            name: "CHUNITHM CRYSTAL PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM CRYSTAL PLUS（日服）",
                "zh-TW": "CHUNITHM CRYSTAL PLUS（日本）",
            },
            value: "jp-crystalplus",
        },
        {
            name: "CHUNITHM CRYSTAL (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM CRYSTAL（日服）",
                "zh-TW": "CHUNITHM CRYSTAL（日本）",
            },
            value: "jp-crystal",
        },
        {
            name: "CHUNITHM AMAZON PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM AMAZON PLUS（日服）",
                "zh-TW": "CHUNITHM AMAZON PLUS（日本）",
            },
            value: "jp-amazonplus",
        },
        {
            name: "CHUNITHM AMAZON (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM AMAZON（日服）",
                "zh-TW": "CHUNITHM AMAZON（日本）",
            },
            value: "jp-amazon",
        },
        {
            name: "CHUNITHM STAR PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM STAR PLUS（日服）",
                "zh-TW": "CHUNITHM STAR PLUS（日本）",
            },
            value: "jp-starplus",
        },
        {
            name: "CHUNITHM STAR (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM STAR（日服）",
                "zh-TW": "CHUNITHM STAR（日本）",
            },
            value: "jp-star",
        },
        {
            name: "CHUNITHM AIR PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM AIR PLUS（日服）",
                "zh-TW": "CHUNITHM AIR PLUS（日本）",
            },
            value: "jp-airplus",
        },
        {
            name: "CHUNITHM AIR (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM AIR（日服）",
                "zh-TW": "CHUNITHM AIR（日本）",
            },
            value: "jp-air",
        },
        {
            name: "CHUNITHM PLUS (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM PLUS（日服）",
                "zh-TW": "CHUNITHM PLUS（日本）",
            },
            value: "jp-chunithmplus",
        },
        {
            name: "CHUNITHM (Japan)",
            nameLocalizations: {
                "zh-CN": "CHUNITHM（日服）",
                "zh-TW": "CHUNITHM（日本）",
            },
            value: "jp-chunithm",
        },
    ];

    private static buildData() {
        const group = best50Group()
            .addSubcommand((subcommand) =>
                subcommand
                    .setName("gcm-net")
                    .setDescription("Get best 50 scores from CHUNITHM-NET.")
                    .setDescriptionLocalizations({ "zh-CN": "从 CHUNITHM-NET 获取 b50 信息。", "zh-TW": "從 CHUNITHM-NET 獲取 Best 50 資料。" })
                    .addStringOption(best50Theme().addChoices(localizedChoices(Best50ChartCommand.themes))),
            )
            .addSubcommand((subcommand) =>
                subcommand
                    .setName("gcm-net-intl")
                    .setDescription("Get best 50 scores from CHUNITHM-NET (International ver.).")
                    .setDescriptionLocalizations({
                        "zh-CN": "从 CHUNITHM-NET (国际版) 获取 b50 信息。",
                        "zh-TW": "從 CHUNITHM-NET (國際版) 獲取 Best 50 資料。",
                    })
                    .addStringOption(best50Theme().addChoices(localizedChoices(Best50ChartCommand.themes))),
            )
            .addSubcommand((subcommand) =>
                subcommand
                    .setName("kamai")
                    .setDescription("Get best 50 scores from Kamaitachi.")
                    .setDescriptionLocalizations({ "zh-CN": "从 Kamaitachi 获取 b50 信息。", "zh-TW": "從 Kamaitachi 獲取 Best 50 資料。" })
                    .addStringOption(kamaiUser())
                    .addUserOption(best50User())
                    .addStringOption(chunithmType().addChoices(localizedChoices(Best50ChartCommand.types)))
                    .addStringOption(best50Theme().addChoices(localizedChoices(Best50ChartCommand.themes)))
                    .addStringOption((option) =>
                        option
                            .setName("version")
                            .setNameLocalizations({ "zh-CN": "版本", "zh-TW": "版本" })
                            .setDescription("Select the target version for New Version scores.")
                            .setDescriptionLocalizations({ "zh-CN": "选择 b20 的版本。", "zh-TW": "選擇 New Version 分數的版本。" })
                            .addChoices(localizedChoices(Best50ChartCommand.versions)),
                    )
                    .addBooleanOption(kamaiProfilePicture()),
            );
        if (getConfig("maimai::lxns.token"))
            group.addSubcommand((subcommand) =>
                subcommand
                    .setName("lxns")
                    .setDescription("Get best 50 scores from LXNS.")
                    .setDescriptionLocalizations({ "zh-CN": "从 落雪查分器 获取 b50 信息。", "zh-TW": "從 LXNS 獲取 Best 50 資料。" })
                    .addStringOption(lxnsFriendCode())
                    .addUserOption(best50User())
                    .addStringOption(best50Theme().addChoices(localizedChoices(Best50ChartCommand.themes))),
            );
        return group;
    }

    static readonly data = this.buildData();
}
