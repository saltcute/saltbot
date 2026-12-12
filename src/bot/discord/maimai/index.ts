import { SlashCommandBuilder } from "discord.js";
import { Best50ChartCommand } from "./b50";
import { ChartQueryCommand } from "./chart";
import { ConfigCommand } from "./config";
import { FolderCommand } from "./folder";
import { Level50ChartCommand } from "./level50";
import { LinkUserCommand } from "./link";
import { UnlinkUserCommand } from "./unlink";

export const Maimai = {
    data: new SlashCommandBuilder()
        .setName("mai")
        .setDescription("Everything about Dance Cube!")
        .setDescriptionLocalizations({ "zh-CN": "舞萌小工具！", "zh-TW": "maimai 小工具！" }),
    subcommands: [Best50ChartCommand, LinkUserCommand, ChartQueryCommand, FolderCommand, Level50ChartCommand, UnlinkUserCommand, ConfigCommand],
};
