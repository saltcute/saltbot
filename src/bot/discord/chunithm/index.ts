import { SlashCommandBuilder } from "discord.js";
import { Best50ChartCommand } from "./b50";
import { ChartQueryCommand } from "./chart";
import { ConfigCommand } from "./config";
import { LinkUserCommand } from "./link";
import { UnlinkUserCommand } from "./unlink";

export const Chuni = {
    data: new SlashCommandBuilder()
        .setName("chu")
        .setDescription("Everything about CHUNITHM!")
        .setDescriptionLocalizations({ "zh-CN": "中二节奏小工具！", "zh-TW": "CHUNITHM 小工具！" }),
    subcommands: [Best50ChartCommand, LinkUserCommand, ChartQueryCommand, UnlinkUserCommand, ConfigCommand],
};
