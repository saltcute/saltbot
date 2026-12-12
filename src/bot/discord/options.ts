import {
    type LocalizationMap,
    SlashCommandBooleanOption,
    SlashCommandStringOption,
    SlashCommandSubcommandBuilder,
    SlashCommandSubcommandGroupBuilder,
    SlashCommandUserOption,
} from "discord.js";
import snakecaseKeys from "snakecase-keys";

// Config menus use camelCase, while builder choices use the Discord API field name.
export function localizedChoices(choices: readonly { name: string; value: string; nameLocalizations?: LocalizationMap }[]) {
    return snakecaseKeys([...choices], { deep: false });
}

export function best50Theme() {
    return new SlashCommandStringOption()
        .setName("theme")
        .setNameLocalizations({ "zh-CN": "主题", "zh-TW": "主題" })
        .setDescription("Choose from a variety of themes for your Best 50 chart.")
        .setDescriptionLocalizations({ "zh-CN": "选择 b50 图片的主题。", "zh-TW": "選擇 Best 50 圖像的主題。" });
}

export function kamaiUser() {
    return new SlashCommandStringOption()
        .setName("user")
        .setNameLocalizations({ "zh-CN": "用户", "zh-TW": "使用者" })
        .setDescription("Enter your username or check your user ID at https://kamai.tachi.ac/u/me.")
        .setDescriptionLocalizations({
            "zh-CN": "输入用户名或在 https://kamai.tachi.ac/u/me 检查你的用户 ID。",
            "zh-TW": "輸入使用者名稱或在 https://kamai.tachi.ac/u/me 檢視您的使用者 ID。",
        });
}

export function best50User() {
    return new SlashCommandUserOption()
        .setName("dox")
        .setNameLocalizations({ "zh-CN": "看看你的", "zh-TW": "看看你的" })
        .setDescription("Get the b50 chart of the selected user.")
        .setDescriptionLocalizations({ "zh-CN": "看看 ta 的 b50。", "zh-TW": "看看他的 Best 50 圖像。" });
}

export function kamaiProfilePicture() {
    return new SlashCommandBooleanOption()
        .setName("use_profile_picture")
        .setNameLocalizations({ "zh-CN": "使用头像", "zh-TW": "使用個人資料圖像" })
        .setDescription("Use your profile picture from Kamaitachi.")
        .setDescriptionLocalizations({ "zh-CN": "使用你在 Kamaitachi 上的头像。", "zh-TW": "使用您在 Kamaitachi 上的個人資料圖像。" });
}

export function lxnsFriendCode() {
    return new SlashCommandStringOption()
        .setName("friendcode")
        .setNameLocalizations({ "zh-CN": "好友码", "zh-TW": "好友代號" })
        .setDescription("You can see your friend code at https://maimai.lxns.net/user/profile.")
        .setDescriptionLocalizations({
            "zh-CN": "你可以在 https://maimai.lxns.net/user/profile 看到你的好友码。",
            "zh-TW": "您可以在 https://maimai.lxns.net/user/profile 檢視您的好友代號。",
        });
}

export function divingfishUsername() {
    return new SlashCommandStringOption()
        .setName("username")
        .setNameLocalizations({ "zh-CN": "用户名", "zh-TW": "使用者名稱" })
        .setDescription("Use the username you use to log in DivingFish.")
        .setDescriptionLocalizations({ "zh-CN": "使用你用来登录水鱼查分器的用户名。", "zh-TW": "使用您用來登入 DivingFish 的使用者名稱。" });
}

export function maishiftUsername() {
    return new SlashCommandStringOption()
        .setName("username")
        .setNameLocalizations({ "zh-CN": "用户名", "zh-TW": "使用者名稱" })
        .setDescription("Enter your username on Maishift.")
        .setDescriptionLocalizations({ "zh-CN": "输入您在 Maishift 上的用户名。", "zh-TW": "輸入您在 Maishift 上的使用者名稱。" });
}

export function chartSource() {
    return new SlashCommandStringOption()
        .setName("source")
        .setNameLocalizations({ "zh-CN": "来源", "zh-TW": "來源" })
        .setDescription("The score tracker to use for the chart. (Defaults to Kamaitachi)")
        .setDescriptionLocalizations({
            "zh-CN": "生成图片使用的查分器。（默认为 Kamaitachi）",
            "zh-TW": "生成圖片使用的查分器。（默認為 Kamaitachi）",
        });
}

export function chunithmType() {
    return new SlashCommandStringOption()
        .setName("type")
        .setNameLocalizations({ "zh-CN": "模式", "zh-TW": "模式" })
        .setDescription("Choose between generating Best 40 (recents 10) or Best 50 (new 20).")
        .setDescriptionLocalizations({
            "zh-CN": "选择生成 b40 (r10 + b30) 或是 b50 (b20 + b30)。",
            "zh-TW": "選擇生成 Best 40 (recents 10) 或是 Best 50 (new 20)。",
        });
}

export function ongekiType() {
    return new SlashCommandStringOption()
        .setName("type")
        .setNameLocalizations({ "zh-CN": "模式", "zh-TW": "模式" })
        .setDescription("Choose between generating Best 60 (platinum 50) or Best 55 (recent 10).")
        .setDescriptionLocalizations({
            "zh-CN": "选择生成 b60 (b10 + b50 + p50) 或是 b55 (b15 + b30 + r10)。",
            "zh-TW": "選擇生成 Best 60 (platinum 50) 或是 Best 55 (recent 10)。",
        });
}

export function best50Group() {
    return new SlashCommandSubcommandGroupBuilder()
        .setName("b50")
        .setDescription("Generate a nice little chart of your best 50 scores!")
        .setDescriptionLocalizations({ "zh-CN": "生成 b50 图片！", "zh-TW": "生成 Best 50 圖像！" });
}

export function chartSubcommand() {
    return new SlashCommandSubcommandBuilder()
        .setName("chart")
        .setDescription("Check the details of a chart.")
        .setDescriptionLocalizations({ "zh-CN": "查看谱面详情。", "zh-TW": "檢視譜面資料。" })
        .addIntegerOption((option) =>
            option
                .setName("song")
                .setNameLocalizations({ "zh-CN": "歌曲", "zh-TW": "歌曲" })
                .setDescription("The name of the song you are looking for. (Including English names and aliases)")
                .setDescriptionLocalizations({ "zh-CN": "你想要搜索的歌名。（支持中文别名）", "zh-TW": "您想要搜尋的歌名。" })
                .setRequired(true)
                .setAutocomplete(true),
        );
}
