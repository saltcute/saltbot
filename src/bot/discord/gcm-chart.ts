import type { ChatInputCommandInteraction } from "discord.js";
import type { DataOrError } from "maidraw";
import { Util } from "@/bot/util";
import { ResultTypes } from "@/bot/util/telemetry/type";

interface LocalChart {
    level: string;
    internalLevel?: number;
    artist: string;
}

type Search<C> = (chart: C, level: number) => Promise<{ data: { chart: { identifier: string; artist: string } }[] }>;

// Score adapters index Otoge-DB IDs. The painter still needs the local ID for jackets and version history.
export async function findGcmChartId<C extends LocalChart>(charts: C[], search: Search<C>) {
    for (const chart of charts) {
        const level = chart.internalLevel ?? Number.parseFloat(chart.level) + (String(chart.level).endsWith("+") ? 0.7 : 0);
        if (!Number.isFinite(level)) continue;
        const { data } = await search(chart, level);
        const match = data.find(({ chart: candidate }) => candidate.artist === chart.artist) ?? data[0];
        if (match?.chart.identifier) return match.chart.identifier;
    }
    return null;
}

interface ChartAdapter<Scores, Args extends unknown[]> {
    maintenanceSchedule: { isMaintenance(): boolean };
    allNetMaintenanceError: { getDiscordMarkdownContent(): string };
    getPlayerInfo(username: string, ...args: Args): Promise<DataOrError<{ name: string; rating: number }>>;
    getPlayerScore(username: string, identifier: string): Promise<DataOrError<Scores>>;
    getPlayerProfilePicture(username: string): Promise<DataOrError<Buffer>>;
}

export async function getGcmChart<C extends LocalChart, Scores, Args extends unknown[]>(
    interaction: ChatInputCommandInteraction,
    tracker: "gcm-net" | "gcm-net-intl",
    username: string | undefined,
    charts: C[],
    search: Search<C>,
    adapter: ChartAdapter<Scores, Args>,
    ...args: Args
) {
    if (!username) {
        await interaction.editReply({ content: `Please link your Sega ID using \`/${interaction.commandName} link ${tracker}\` first.` });
        return ResultTypes.INVALID_USERNAME;
    }
    if (adapter.maintenanceSchedule.isMaintenance()) {
        await interaction.editReply({ content: adapter.allNetMaintenanceError.getDiscordMarkdownContent() });
        return ResultTypes.ERROR;
    }
    const identifier = await findGcmChartId(charts, search);
    if (!identifier) {
        await interaction.editReply({ content: "This chart could not be found in the selected region." });
        return ResultTypes.INVALID_INPUT;
    }
    const profile = await adapter.getPlayerInfo(username, ...args);
    if (profile.err) {
        await Util.reportError(interaction, profile.err);
        return ResultTypes.TRACKER_BAD_RESPONSE;
    }
    const scores = await adapter.getPlayerScore(username, identifier);
    if (scores.err) {
        await Util.reportError(interaction, scores.err);
        return ResultTypes.TRACKER_BAD_RESPONSE;
    }
    const picture = await adapter.getPlayerProfilePicture(username);
    return { username: profile.data.name, rating: profile.data.rating, scores: scores.data, profilePicture: picture.data };
}
