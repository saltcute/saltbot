export function versionTheme(version: string): string {
    return `jp-${version.toLowerCase().replaceAll(" ", "")}`;
}

export const folderThemes = [
    ...["MAGiCAL", "CiRCLE PLUS", "CiRCLE", "PRiSM PLUS", "PRiSM"].map((version) => ({
        name: `maimai でらっくす ${version} (Japan)`,
        nameLocalizations: {
            "zh-CN": `maimai でらっくす ${version}（日服）`,
            "zh-TW": `maimai でらっくす ${version}（日本）`,
        },
        value: versionTheme(version),
    })),
    ...[2027, 2026, 2025].map((year) => ({
        name: `舞萌DX ${year} (China)`,
        nameLocalizations: {
            "zh-CN": `舞萌DX ${year}（国服）`,
            "zh-TW": `舞萌DX ${year}（中國）`,
        },
        value: `cn-${year}`,
    })),
];
