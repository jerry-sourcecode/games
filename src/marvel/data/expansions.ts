/**
 * 《漫威群英传》扩展分组表（按官方产品编号归类）
 *
 * 编号依据：扩展素材卡图 newFile 的 MarvelCDB 产品前缀（01=核心包，02=绿魔，
 * 04=红骷髅的崛起，07=拆迁组，11=康，其余为英雄补充包）。
 * 设置界面按本表把英雄、剧本、模组遭遇组归入各自扩展并显示。
 */

export interface ExpansionGroup {
    /** 分组 id */
    id: string;
    /** 官方产品编号（MC01 等） */
    code: string;
    /** 中文扩展名 */
    name: string;
    /** 扩展类型 */
    kind: "核心" | "战役扩展" | "剧本扩展" | "英雄扩展";
    /** 英雄 heroId 列表 */
    heroes: string[];
    /** 剧本 id 列表（对应 scenarios.ts 的 ScenarioDef.id） */
    scenarios: string[];
    /** 模组遭遇组 id 列表 */
    modulars: string[];
}

export const EXPANSION_GROUPS: ExpansionGroup[] = [
    {
        id: "core",
        code: "MC01",
        name: "核心包",
        kind: "核心",
        heroes: [
            "iron-man-hero-iron-man",
            "spider-man-hero-spider-man",
            "captain-marvel-hero-captain-marvel",
            "black-panther-hero-black-panther",
            "she-hulk-hero-she-hulk",
        ],
        scenarios: ["klaw", "rhino", "ultron"],
        modulars: [
            "bomb-scare",
            "masters-of-evil",
            "under-attack",
            "legions-of-hydra",
            "the-doomsday-chair",
        ],
    },
    {
        id: "green-goblin",
        code: "MC02",
        name: "绿魔（风险事业）",
        kind: "剧本扩展",
        heroes: [],
        scenarios: ["risky-business", "mutagen-formula"],
        modulars: [
            "a-mess-of-things",
            "power-drain",
            "running-interference",
            "goblin-gimmicks",
        ],
    },
    {
        id: "captain-america",
        code: "MC03",
        name: "美国队长",
        kind: "英雄扩展",
        heroes: ["captain-america-hero-captain-america"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "red-skull",
        code: "MC04",
        name: "红骷髅的崛起",
        kind: "战役扩展",
        heroes: ["hawkeye-hero-hawkeye", "spider-woman-hero-spider-woman"],
        scenarios: ["crossbones", "absorbing-man", "taskmaster", "zola", "red-skull"],
        modulars: ["hydra-assault", "hydra-patrol", "weap-master"],
    },
    {
        id: "ms-marvel",
        code: "MC05",
        name: "惊奇女士",
        kind: "英雄扩展",
        heroes: ["ms-marvel-hero-ms-marvel"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "thor",
        code: "MC06",
        name: "托尔",
        kind: "英雄扩展",
        heroes: ["thor-hero-thor"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "wrecking-crew",
        code: "MC07",
        name: "拆迁组",
        kind: "剧本扩展",
        heroes: [],
        scenarios: ["wrecking-crew"],
        modulars: [],
    },
    {
        id: "black-widow",
        code: "MC08",
        name: "黑寡妇",
        kind: "英雄扩展",
        heroes: ["black-widow-hero-black-widow"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "doctor-strange",
        code: "MC09",
        name: "奇异博士",
        kind: "英雄扩展",
        heroes: ["doctor-strange-hero-doctor-strange"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "hulk",
        code: "MC10",
        name: "绿巨人",
        kind: "英雄扩展",
        heroes: ["hulk-hero-hulk"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "kang",
        code: "MC11",
        name: "康（古今康）",
        kind: "剧本扩展",
        heroes: [],
        scenarios: ["kang"],
        modulars: ["anachronauts", "temporal", "mot"],
    },
    {
        id: "ant",
        code: "MC12",
        name: "蚁人",
        kind: "英雄扩展",
        heroes: ["ant-hero-ant-man-2"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "wasp",
        code: "MC13",
        name: "黄蜂女",
        kind: "英雄扩展",
        heroes: ["wsp-hero-wasp-2"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "quicksilver",
        code: "MC14",
        name: "快银",
        kind: "英雄扩展",
        heroes: ["qsv-hero-quicksilver"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "scarlet-witch",
        code: "MC15",
        name: "猩红女巫",
        kind: "英雄扩展",
        heroes: ["scw-hero-scarlet-witch"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "star-lord",
        code: "MC17",
        name: "星爵",
        kind: "英雄扩展",
        heroes: ["stld-hero-star-lord"],
        scenarios: [],
        modulars: [],
    },
    {
        id: "gamora",
        code: "MC18",
        name: "卡魔拉",
        kind: "英雄扩展",
        heroes: ["gam-hero-gamora"],
        scenarios: [],
        modulars: [],
    },
];
