import fs from "node:fs";
import { Cache } from "@saltcute/cache";
import { logger } from "@saltcute/logger";
import axios from "axios";
import { AttachmentBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction } from "discord.js";
import Fuse from "fuse.js";
import { Difficulty } from "gcm-database/chunithm";
import type { Chart } from "gcm-database-local/chunithm";
import type { DataOrError } from "maidraw";
import { ChartPainter, type ChunithmScoreAdapter } from "maidraw/chunithm";
import { KamaiTachiScoreAdapter } from "maidraw-kamai-tachi-adapter/chunithm";
import { LxnsScoreAdapter } from "maidraw-lxns-adapter/chunithm";
import TSV from "tsv";
import upath from "upath";
import { getConfig } from "@/bot/core/config";
import { Connections } from "@/bot/core/connections";
import { Preferences } from "@/bot/core/preferences";
import { Util } from "@/bot/util/index";
import { ResultTypes } from "@/bot/util/telemetry/type";
import { getGcmChart } from "../../gcm-chart";
import { best50Theme, chartSource, chartSubcommand, chunithmType, localizedChoices } from "../../options";
import { database, otogedb, otogedbIntl } from "../database";
import { gcmNet, gcmNetIntl } from "../gcm";

const painter = new ChartPainter(database);

export class ChartQueryCommand {
    static readonly DATABASE_PATH = getConfig("maimai::config.localDatabasePath") ?? "";
    static readonly CHART_PATH = upath.join(this.DATABASE_PATH, "assets", "chunithm", "charts");
    static readonly enabled = !!this.DATABASE_PATH && fs.existsSync(this.CHART_PATH);
    private static readonly DEFAULT_RATING_ALOGRITHM = "new";

    static getChoices<T>(payload: unknown, choices: T[], defaults: T): T {
        if (choices.includes(payload as T)) return payload as T;
        else return defaults;
    }

    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        await interaction.deferReply();

        const song = interaction.options.getInteger("song", true);
        const saved = await Preferences.get(interaction.user.id, { game: "chu", command: "chart" });
        const requestedSource = interaction.options.getString("source", false) ?? saved.source;
        const tracker = this.sources.find((source) => source.value === requestedSource)?.value ?? "kamai";
        const type = this.getChoices<"new" | "recents">(
            interaction.options.getString("type", false) ?? saved.type,
            ["new", "recents"],
            this.DEFAULT_RATING_ALOGRITHM,
        );
        const theme = Preferences.theme(interaction.options.getString("theme", false), saved.theme, this.themes);
        let source: ChunithmScoreAdapter | null;
        switch (tracker) {
            case "kamai":
                source = new KamaiTachiScoreAdapter({ database });
                break;
            case "lxns-chuni":
                source = new LxnsScoreAdapter({
                    auth: getConfig("maimai::lxns.token"),
                    database,
                });
                break;
            default:
                source = null;
        }
        const username = tracker === "none" ? undefined : await Connections.getLink(interaction.user.id, tracker);
        const charts = this.getChartsBySongId(song);
        if (!charts?.length) {
            await interaction.editReply({
                content: `Failed to find a chart with ID ${song}.`,
            });
            return ResultTypes.INVALID_INPUT;
        }
        let result: DataOrError<Buffer>;
        if (tracker === "gcm-net" || tracker === "gcm-net-intl") {
            const netDatabase = tracker === "gcm-net" ? otogedb : otogedbIntl;
            const adapter = tracker === "gcm-net" ? gcmNet : gcmNetIntl;
            const player = await getGcmChart(
                interaction,
                tracker,
                username,
                charts,
                (entry, level) => netDatabase.searchChart({ title: entry.title, difficulty: entry.difficulty, level }),
                adapter,
                type,
            );
            if (typeof player === "string") return player;
            const { profilePicture, ...scores } = player;
            result = await painter.draw(
                { ...scores, chartIdentifier: song.toString(), type },
                { theme, profilePicture, region: tracker === "gcm-net-intl" ? "INT" : "JPN" },
            );
        } else if (source && username) {
            result = await painter.drawWithScoreSource(
                source,
                {
                    username,
                    chartIdentifier: song.toString(),
                    type,
                },
                { theme },
            );
        } else {
            result = await painter.draw(
                {
                    username: "CHUNITHM",
                    rating: 0,
                    chartIdentifier: song.toString(),
                    scores: Object.fromEntries(Object.values(Difficulty).map((v) => [v, null])) as Record<Difficulty, null>,
                    type,
                },
                { theme },
            );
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
            return ResultTypes.GENERATE_SUCCESS;
        }
    };
    static readonly autocomplete = async (interaction: AutocompleteInteraction) => {
        const focusedValue = interaction.options.getFocused();
        if (!ChartQueryCommand.searchDatabaseLock && focusedValue) {
            const result = ChartQueryCommand.fuse
                .search(focusedValue)
                .filter((v) => (v.score ? v.score < 0.1 : false))
                .map((v) => {
                    const id = parseInt(v.item.id, 10);
                    return {
                        name: `${v.item.name.length > 50 ? `${v.item.name.slice(0, 50)}...` : v.item.name}${v.matches?.[0].value && v.matches[0].key?.toLowerCase().includes("alias") ? `　|「${v.matches[0].value}」` : ""}`,
                        value: id,
                    };
                })
                .slice(0, 25);
            await interaction.respond(result);
        } else await interaction.respond([]);
    };

    static fuse: Fuse<{
        id: string;
        name: string;
        nameRomaji: string;
        cleanName: string;
        alias: string[];
    }>;
    static searchDatabaseLock = true;
    static {
        if (ChartQueryCommand.enabled) {
            ChartQueryCommand.loadSearchDatabase().catch((error) =>
                logger.withError(error).error("[chunithm] Failed to load the chart search database."),
            );
        }
    }

    private static async loadSearchDatabase() {
        const Kuroshiro = require("kuroshiro").default;
        const KuromojiAnalyzer = require("kuroshiro-analyzer-kuromoji");
        const kuroshiro = new Kuroshiro();

        await kuroshiro.init(new KuromojiAnalyzer());
        const loadAliases = async () =>
            Promise.all([ChartQueryCommand.OtherSongNameAlias.getAllAlias(), ChartQueryCommand.ChineseSongNameAlias.getAllAlias()]);
        const [otherAlias, cnAlias] = await loadAliases();
        const cnAliasById = new Map(cnAlias.map((v) => [v.song_id, v.aliases]));
        const songs = await Promise.all(
            ChartQueryCommand.getAllSongs().map(async (v) => {
                return {
                    id: v.identifier.toString(),
                    name: v.title,
                    cleanName: v.title.replace(/[\p{P}\p{S}]/gu, "").replace(/ {2,}/g, " "),
                    alias: [...(otherAlias[v.title] || []), ...(cnAliasById.get(parseInt(v.identifier, 10)) || [])],
                    nameRomaji: Kuroshiro.Util.isJapanese(v.title)
                        ? await kuroshiro.convert(v.title, {
                              to: "romaji",
                          })
                        : v.title,
                };
            }),
        );
        ChartQueryCommand.fuse = new Fuse(songs, {
            keys: ["id", "name", "nameRomaji", "cleanName", "alias"],
            includeScore: true,
            ignoreLocation: true,
            ignoreDiacritics: true,
            useExtendedSearch: true,
            ignoreFieldNorm: true,
            includeMatches: true,
        });
        logger.info(`[CHUNITHM] Fuzzy search database loading finished.`);
        ChartQueryCommand.searchDatabaseLock = false;
    }

    static getChartsBySongId(id: number) {
        const targetPath = upath.join(ChartQueryCommand.CHART_PATH, `${id.toString().padStart(4, "0")}`);
        if (fs.existsSync(targetPath)) {
            const chartFiles = fs.readdirSync(targetPath);
            const charts: Chart[] = [];
            for (const chart of chartFiles) {
                try {
                    charts.push(require(upath.join(targetPath, chart)));
                } catch {}
            }
            return charts;
        }
        return null;
    }

    static getAllSongs() {
        const chartFolders = fs.readdirSync(ChartQueryCommand.CHART_PATH);
        const songs: Chart[] = [];
        for (const folder of chartFolders) {
            for (const difficulty of Object.values(Difficulty)) {
                if (fs.existsSync(upath.join(ChartQueryCommand.CHART_PATH, folder, `${difficulty}.json`))) {
                    songs.push(require(upath.join(ChartQueryCommand.CHART_PATH, folder, `${difficulty}.json`)));
                    break;
                }
            }
        }
        return songs;
    }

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

    static readonly sources = [
        { name: "Kamaitachi", value: "kamai" },
        {
            name: "LXNS",
            value: "lxns-chuni",
            nameLocalizations: {
                "zh-CN": "落雪查分器",
                "zh-TW": "LXNS",
            },
        },
        { name: "CHUNITHM-NET (Japan)", value: "gcm-net", nameLocalizations: { "zh-CN": "CHUNITHM-NET（日服）", "zh-TW": "CHUNITHM-NET（日本）" } },
        {
            name: "CHUNITHM-NET (International)",
            value: "gcm-net-intl",
            nameLocalizations: { "zh-CN": "CHUNITHM-NET（国际服）", "zh-TW": "CHUNITHM-NET（國際）" },
        },
        {
            name: "None",
            nameLocalizations: {
                "zh-CN": "无",
                "zh-TW": "无",
            },
            value: "none",
        },
    ] as const;

    static readonly themes = [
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
    ];

    static readonly data = chartSubcommand()
        .addStringOption(chunithmType().addChoices(localizedChoices(this.types)))
        .addStringOption(chartSource().addChoices(localizedChoices(this.sources)))
        .addStringOption(best50Theme().addChoices(localizedChoices(this.themes)));
}
export namespace ChartQueryCommand {
    export const cache = new Cache("saltbot/chunithm/chart");
    export class ChineseSongNameAlias {
        static readonly ENDPOINT = "https://maimai.lxns.net/api/v0/chunithm/alias/list";
        private static async get(endpoint: string, data?: unknown, options?: object) {
            const cached = await ChartQueryCommand.cache.get(endpoint);
            if (cached) {
                return cached;
            }
            const response = await axios.get(endpoint, { ...options, data, timeout: 30 * 1000 }).catch(() => null);
            if (!response) {
                return null;
            }
            await ChartQueryCommand.cache.put(endpoint, response.data, 24 * 60 * 60 * 1000);
            return response.data;
        }
        static async getAllAlias() {
            const res = await ChineseSongNameAlias.get(ChineseSongNameAlias.ENDPOINT);
            if (!res) return [];
            const contents: {
                // biome-ignore lint/style/useNamingConvention: LXNS API naming
                song_id: number;
                aliases: string[];
            }[] = res.aliases;
            return contents;
        }
    }
    export class OtherSongNameAlias {
        private static readonly CACHE_KEY = "GCMBOT_ALIAS_CHUNI";
        static path = upath.join(__dirname, "..", "..", "..", "..", "..", "GCM-bot", "data", "aliases");
        static async getAllAlias() {
            const cached = await ChartQueryCommand.cache.get(OtherSongNameAlias.CACHE_KEY);
            if (cached) return cached;
            const contents: { [k: string]: string[] } = {};
            for (const locale of ["en", "ko", "ja"]) {
                if (fs.existsSync(upath.join(OtherSongNameAlias.path, locale, "chuni.tsv"))) {
                    const tsv = fs.readFileSync(upath.join(OtherSongNameAlias.path, locale, "chuni.tsv"), { encoding: "utf8" });
                    const records: string[][] = new TSV.Parser("\t", {
                        header: false,
                    }).parse(tsv);
                    records.forEach((record) => {
                        const id = record.shift();
                        if (id) {
                            if (!contents[id]) contents[id] = [];
                            contents[id].push(...record);
                        }
                    });
                }
            }
            await ChartQueryCommand.cache.put(OtherSongNameAlias.CACHE_KEY, contents, 24 * 60 * 60 * 1000);
            return contents;
        }
    }
}
