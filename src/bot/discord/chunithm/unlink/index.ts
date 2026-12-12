import { type ChatInputCommandInteraction, MessageFlags, SlashCommandSubcommandGroupBuilder } from "discord.js";
import { Connections } from "@/bot/core/connections";
import { ResultTypes } from "@/bot/util/telemetry/type";

export class UnlinkUserCommand {
    static readonly execute = async (interaction: ChatInputCommandInteraction) => {
        const subcommand = interaction.options.getSubcommand();
        const tracker = subcommand === "lxns" ? "lxns-chuni" : subcommand;
        switch (tracker) {
            case "kamai":
            case "lxns-chuni":
            case "gcm-net":
            case "gcm-net-intl":
                await Connections.removeLink(interaction.user.id, tracker);
                await interaction.reply({
                    content: `Your \`${subcommand}\` account is now unlinked. `,
                    flags: MessageFlags.Ephemeral,
                });
                break;
        }

        return ResultTypes.LINK_SUCCESS;
    };

    static readonly data = new SlashCommandSubcommandGroupBuilder()
        .setName("unlink")
        .setDescription("Unlink your CHUNITHM account to your discord account.")
        .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 中二节奏 账号。", "zh-TW": "取消連結您的 CHUNITHM 使用者資料。" })
        .addSubcommand((subcommand) =>
            subcommand
                .setName("gcm-net")
                .setDescription("Unlink your CHUNITHM-NET account.")
                .setDescriptionLocalizations({ "zh-CN": "取消绑定你的 CHUNITHM-NET 账号。", "zh-TW": "取消連結您的 CHUNITHM-NET 使用者資料。" }),
        )
        .addSubcommand((subcommand) =>
            subcommand.setName("gcm-net-intl").setDescription("Unlink your CHUNITHM-NET (International ver.) account.").setDescriptionLocalizations({
                "zh-CN": "取消绑定你的 CHUNITHM-NET (国际服) 账号。",
                "zh-TW": "取消連結您的 CHUNITHM-NET (國際版) 使用者資料。",
            }),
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
        );
}
