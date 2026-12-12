import { SlashCommandBuilder } from "discord.js";
import { Best50ChartCommand } from "./b50";
import { ChartQueryCommand } from "./chart";
import { ConfigCommand } from "./config";
import { LinkUserCommand } from "./link";
import { UnlinkUserCommand } from "./unlink";

export const Ongeki = {
    data: new SlashCommandBuilder()
        .setName("geki")
        .setDescription("Everything about O.N.G.E.K.I.!")
        .setDescriptionLocalizations({ "zh-CN": "音击小工具！", "zh-TW": "O.N.G.E.K.I. 小工具！" }),
    subcommands: [Best50ChartCommand, LinkUserCommand, ChartQueryCommand, UnlinkUserCommand, ConfigCommand],
};
