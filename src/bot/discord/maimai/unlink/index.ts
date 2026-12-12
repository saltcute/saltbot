import { type ChatInputCommandInteraction, MessageFlags, SlashCommandSubcommandGroupBuilder } from "discord.js";
import { Connections } from "@/bot/core/connections";
import { ResultTypes } from "@/bot/util/telemetry/type";

export class UnlinkUserCommand {
    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        const tracker = interaction.options.getSubcommand();
        switch (tracker) {
            case "kamai":
            case "divingfish":
            case "lxns":
            case "maishift":
            case "gcm-net":
            case "gcm-net-intl":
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
        .setDescription("Unlink your maimai DX account to your discord account.")
        .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 舞萌DX 账号。", "zh-TW": "取消連結您的 maimai DX 使用者資料。" })
        .addSubcommand((subcommand) =>
            subcommand.setName("gcm-net").setDescription("Unlink your maimaiでらっくすNET account.").setDescriptionLocalizations({
                "zh-CN": "取消绑定你的 maimaiでらっくすNET 账号。",
                "zh-TW": "取消連結您的 maimaiでらっくすNET 使用者資料。",
            }),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("gcm-net-intl")
                .setDescription("Unlink your maimai DX NET account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 maimai DX NET 账号。", "zh-TW": "取消連結您的 maimai DX NET 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("kamai")
                .setDescription("Unlink your Kamaitachi account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 Kamaitachi 账号。", "zh-TW": "取消連結您的 Kamaitachi 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("lxns")
                .setDescription("Unlink your LXNS account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 落雪查分器 账号。", "zh-TW": "取消連結您的 LXNS 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("divingfish")
                .setDescription("Unlink your DivingFish account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 水鱼查分器 账号。", "zh-TW": "取消連結您的 DivingFish 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName("maishift")
                .setDescription("Unlink your Maishift account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 Maishift 账号。", "zh-TW": "取消連結您的 Maishift 使用者資料。" }),
        );
}
