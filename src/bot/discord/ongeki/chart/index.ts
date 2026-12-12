import fs from "node:fs";
import { Cache } from "@saltcute/cache";
import { logger } from "@saltcute/logger";
import { AttachmentBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction } from "discord.js";
import Fuse from "fuse.js";
import { Difficulty, LunaticType } from "gcm-database/ongeki";
import type { Chart } from "gcm-database-local/ongeki";
import type { DataOrError } from "maidraw";
import { ChartPainter, type OngekiScoreAdapter } from "maidraw/ongeki";
import { KamaiTachiScoreAdapter } from "maidraw-kamai-tachi-adapter/ongeki";
import TSV from "tsv";
import upath from "upath";
import { getConfig } from "@/bot/core/config";
import { Connections } from "@/bot/core/connections";
import { Preferences } from "@/bot/core/preferences";
import { Util } from "@/bot/util/index";
import { ResultTypes } from "@/bot/util/telemetry/type";
import { getGcmChart } from "../../gcm-chart";
import { best50Theme, chartSource, chartSubcommand, localizedChoices, ongekiType } from "../../options";
import { database, otogedb } from "../database";
import { gcmNet } from "../gcm";

const painter = new ChartPainter(database);

export class ChartQueryCommand {
    static readonly DATABASE_PATH = getConfig("maimai::config.localDatabasePath") ?? "";
    static readonly CHART_PATH = upath.join(this.DATABASE_PATH, "assets", "ongeki", "charts");
    static readonly enabled = !!this.DATABASE_PATH && fs.existsSync(this.CHART_PATH);
    private static readonly DEFAULT_RATING_ALOGRITHM = "refresh";

    static getChoices<T>(payload: unknown, choices: T[], defaults: T): T {
        if (choices.includes(payload as T)) return payload as T;
        else return defaults;
    }

    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        await interaction.deferReply();

        const song = interaction.options.getInteger("song", true);
        const saved = await Preferences.get(interaction.user.id, { game: "geki", command: "chart" });
        const requestedSource = interaction.options.getString("source", false) ?? saved.source;
        const tracker = this.sources.find((source) => source.value === requestedSource)?.value ?? "kamai";
        const type = this.getChoices<"refresh" | "classic">(
            interaction.options.getString("type", false) ?? saved.type,
            ["refresh", "classic"],
            this.DEFAULT_RATING_ALOGRITHM,
        );
        const theme = Preferences.theme(interaction.options.getString("theme", false), saved.theme, this.themes);
        let source: OngekiScoreAdapter | null;
        switch (tracker) {
            case "kamai":
                source = new KamaiTachiScoreAdapter({ database });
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
        if (tracker === "gcm-net") {
            const player = await getGcmChart(
                interaction,
                tracker,
                username,
                charts,
                (entry, level) => otogedb.searchChart({ title: entry.title, difficulty: entry.difficulty, level }),
                gcmNet,
                type,
            );
            if (typeof player === "string") return player;
            const { profilePicture, ...scores } = player;
            result = await painter.draw({ ...scores, chartIdentifier: song.toString(), type }, { theme, profilePicture });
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
                    username: "ONGEKI",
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
                .filter((v) => !(v.item.chart.lunatic === LunaticType.REMASTER))
                .map((v) => {
                    const id = parseInt(v.item.id, 10);
                    return {
                        name: `${v.item.name.length > 50 ? `${v.item.name.slice(0, 50)}...` : v.item.name}${v.item.chart.lunatic === LunaticType.NONE ? "" : " Lunatic"}${v.matches?.[0].value && v.matches[0].key?.toLowerCase().includes("alias") ? `　|「${v.matches[0].value}」` : ""}`,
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
        cleanName: string;
        alias: string[];
        nameRomaji: string;
        chart: Chart;
    }>;
    static searchDatabaseLock = true;
    static {
        if (ChartQueryCommand.enabled) {
            ChartQueryCommand.loadSearchDatabase().catch((error) =>
                logger.withError(error).error("[ongeki] Failed to load the chart search database."),
            );
        }
    }

    private static async loadSearchDatabase() {
        const Kuroshiro = require("kuroshiro").default;
        const KuromojiAnalyzer = require("kuroshiro-analyzer-kuromoji");
        const kuroshiro = new Kuroshiro();

        await kuroshiro.init(new KuromojiAnalyzer());
        const loadAliases = async () => ChartQueryCommand.OtherSongNameAlias.getAllAlias();
        const otherAlias = await loadAliases();
        const songs = await Promise.all(
            (await ChartQueryCommand.getAllSongs()).map(async (v) => {
                return {
                    id: v.identifier.toString(),
                    name: v.title,
                    cleanName: v.title.replace(/[\p{P}\p{S}]/gu, "").replace(/ {2,}/g, " "),
                    alias: [...(otherAlias[v.title] || [])],
                    nameRomaji: Kuroshiro.Util.isJapanese(v.title)
                        ? await kuroshiro.convert(v.title, {
                              to: "romaji",
                          })
                        : v.title,
                    chart: v,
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
        logger.info(`[ONGEKI] Fuzzy search database loading finished.`);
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

    static async getAllSongs(): Promise<Chart[]> {
        const CacheKey = "geki-chart-ongeki-all-songs";
        const cached = await ChartQueryCommand.cache.get(CacheKey);
        if (cached) return cached;
        const charts: Chart[] = [];
        const chartFolders = fs.readdirSync(ChartQueryCommand.CHART_PATH);
        for (const folder of chartFolders) {
            for (const difficulty of Object.values(Difficulty)) {
                if (fs.existsSync(upath.join(ChartQueryCommand.CHART_PATH, folder, `${difficulty}.json`))) {
                    charts.push(require(upath.join(ChartQueryCommand.CHART_PATH, folder, `${difficulty}.json`)));
                    break;
                }
            }
        }
        await ChartQueryCommand.cache.put(CacheKey, charts, 1000 * 60 * 60);
        return charts;
    }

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

    static readonly sources = [
        { name: "Kamaitachi", value: "kamai" },
        { name: "オンゲキ-NET (Japan)", value: "gcm-net", nameLocalizations: { "zh-CN": "オンゲキ-NET（日服）", "zh-TW": "オンゲキ-NET（日本）" } },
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
            name: "オンゲキ Re:Fresh (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ Re:Fresh（日服）",
                "zh-TW": "オンゲキ Re:Fresh（日本）",
            },
            value: "jp-refresh",
        },
        {
            name: "オンゲキ bright MEMORY (Japan)",
            nameLocalizations: {
                "zh-CN": "オンゲキ bright MEMORY（日服）",
                "zh-TW": "オンゲキ bright MEMORY（日本）",
            },
            value: "jp-brightmemory",
        },
    ];

    static readonly data = chartSubcommand()
        .addStringOption(ongekiType().addChoices(localizedChoices(this.types)))
        .addStringOption(chartSource().addChoices(localizedChoices(this.sources)))
        .addStringOption(best50Theme().addChoices(localizedChoices(this.themes)));
}
export namespace ChartQueryCommand {
    export const cache = new Cache("saltbot/ongeki/chart");
    export class OtherSongNameAlias {
        private static readonly CACHE_KEY = "GCMBOT_ALIAS_GEKI";
        static path = upath.join(__dirname, "..", "..", "..", "..", "..", "GCM-bot", "data", "aliases");
        static async getAllAlias() {
            const cached = await ChartQueryCommand.cache.get(OtherSongNameAlias.CACHE_KEY);
            if (cached) return cached;
            const contents: { [k: string]: string[] } = {};
            for (const locale of ["en", "ko", "ja"]) {
                if (fs.existsSync(upath.join(OtherSongNameAlias.path, locale, "ongeki.tsv"))) {
                    const tsv = fs.readFileSync(upath.join(OtherSongNameAlias.path, locale, "ongeki.tsv"), { encoding: "utf8" });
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
