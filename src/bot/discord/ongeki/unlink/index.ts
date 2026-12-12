import { type ChatInputCommandInteraction, MessageFlags, SlashCommandSubcommandGroupBuilder } from "discord.js";
import { Connections } from "@/bot/core/connections";
import { ResultTypes } from "@/bot/util/telemetry/type";

export class UnlinkUserCommand {
    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        const tracker = interaction.options.getSubcommand();
        switch (tracker) {
            case "kamai":
            case "gcm-net":
                await Connections.removeLink(interaction.user.id, tracker);
                await interaction.reply({
                    content: `Your \`${tracker}\` account is now unlinked. `,
                    flags: MessageFlags.Ephemeral,
                });
                break;
        }

        return ResultTypes.LINK_SUCCESS;
    };

    static readonly data = new SlashCommandSubcommandGroupBuilder()
        .setName("unlink")
        .setDescription("Unlink your ONGEKI account to your discord account.")
        .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 音击 账号。", "zh-TW": "取消連結您的 音擊 使用者資料。" })
        .addSubcommand((subcommand) =>
            subcommand
                .setName("gcm-net")
                .setDescription("Unlink your オンゲキ-NET account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 オンゲキ-NET 账号。", "zh-TW": "取消連結您的 オンゲキ-NET 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("kamai")
                .setDescription("Unlink your Kamaitachi account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 Kamaitachi 账号。", "zh-TW": "取消連結您的 Kamaitachi 使用者資料。" }),
        );
}
