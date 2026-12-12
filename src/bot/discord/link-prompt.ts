import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from "discord.js";

export function linkPrompt(prefix: string, tracker: string, userId: string, username: string) {
    const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Onegai shimasu").setStyle(ButtonStyle.Primary).setCustomId(`${prefix}${tracker}.${userId}.${username}`),
        new ButtonBuilder().setLabel("Later").setStyle(ButtonStyle.Success).setCustomId(`${prefix}nocomment`),
        new ButtonBuilder().setLabel("GO MIND YOUR OWN BUSINESS").setStyle(ButtonStyle.Danger).setCustomId(`${prefix}ignore.${tracker}.${userId}`),
    );
    return {
        content: `Do you want to link this user on \`${tracker}\` to your discord account?`,
        flags: MessageFlags.Ephemeral,
        components: [buttons],
    } as const;
}
