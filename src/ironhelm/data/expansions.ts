/**
 * 《铁盔 / Iron Helm》扩展包注册表
 *
 * 一个扩展包 = 若干张卡（英雄 / 技能 / 装备 / 敌人 / 战利品 / 剧情 / 重担）。
 * 开局勾选后，包内卡牌（按 `pack` 字段标记）并入对应牌堆，
 * 专属英雄出现在选人列表里，装备进入出发前的商店。
 *
 * 冒险扩展包（A1–A6）与补充扩展包（S1–S4）可以同时启用。
 */

export interface ExpansionDef {
    /** 扩展 id，同时作为卡牌与卡图的 pack 标记 */
    id: string;
    name: string;
    /** 官方称谓，如「冒险扩展包 #1」 */
    pack: string;
    /** 难度等级（卡面「等级 N」） */
    level: number;
    /** 冒险扩展 = 一整套地牢；补充扩展 = 往牌堆里加料；粉丝扩展 = 玩家创作包 */
    kind: "adventure" | "supplement" | "fan";
    /** 封面卡 id */
    cover: string;
    /** 地图卡 id（随包展示，暂不参与结算） */
    map: string;
    /** 本包英雄数量（用于选人页提示） */
    heroes: number;
    intro: string;
}

export const EXPANSIONS: ExpansionDef[] = [
    {
        id: "a1-despair-lair",
        name: "绝望巢穴",
        pack: "冒险扩展包 #1",
        level: 2,
        kind: "adventure",
        cover: "a1-despair-lair-separator-cover",
        map: "a1-despair-lair-map-dungeon-map-1",
        heroes: 1,
        intro: "本扩展增加了 1 位英雄（奥兹洛）、1 位首领（独眼巨人）、3 种敌人、4 件装备与 3 张剧情卡，并把火焰作为该巢穴敌人的共同弱点。",
    },
    {
        id: "a2-scorched-depths",
        name: "焦黑深窟",
        pack: "冒险扩展包 #2",
        level: 3,
        kind: "adventure",
        cover: "a2-scorched-depths-separator-cover",
        map: "a2-scorched-depths-map-dungeon-map-1",
        heroes: 1,
        intro: "本扩展增加了 1 位英雄（卡拉）、1 位首领（巢母）、3 种敌人、6 件装备与 2 张剧情卡，并把冰霜作为该深窟敌人的共同弱点。",
    },
    {
        id: "a3-garnok",
        name: "加尔诺克的迷宫",
        pack: "冒险扩展包 #3",
        level: 2,
        kind: "adventure",
        cover: "a3-garnok-separator-cover",
        map: "a3-garnok-map-dungeon-map-1",
        heroes: 1,
        intro: "本扩展增加了 1 位英雄（阿兹拉尔）、1 位首领（加尔诺克）、2 种敌人、5 件装备与 3 张剧情卡，沿途散落着米兹拉克的遗物。",
    },
    {
        id: "a4-crystal-cavern",
        name: "水晶洞窟",
        pack: "冒险扩展包 #4",
        level: 3,
        kind: "adventure",
        cover: "a4-crystal-cavern-separator-cover",
        map: "a4-crystal-cavern-map-dungeon-map-1",
        heroes: 1,
        intro: "本扩展增加了 1 位英雄（布拉兹维茨）、1 位首领（水晶龙）、2 种敌人、6 件装备与 3 张剧情卡，并以冰霜为主要弱点。",
    },
    {
        id: "s1-loot-legends",
        name: "战利品传说",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s1-loot-legends-separator-cover",
        map: "",
        heroes: 3,
        intro: "《战利品与传说》是《铁盔》基础游戏的扩展包，旨在与核心游戏相辅相成，为游戏带来更多变数，并以若干细微方式调整游戏。",
    },
    {
        id: "s2-beasts-burdens",
        name: "野兽与重担",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s2-beasts-burdens-separator-cover",
        map: "",
        heroes: 0,
        intro: "将此扩展包加入基础游戏会显著提升难度：新增敌人让牌堆更凶险，三张「小首领」剧情牌各提供 3 只眼睛，并引入会改变游戏规则的「灾厄」。",
    },
    {
        id: "s3-realms-ruins",
        name: "领域与遗迹",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s3-realms-ruins-separator-cover",
        map: "s3-realms-ruins-map-swampland",
        heroes: 0,
        intro: "加入环境牌让地下城的每一层都独一无二，并整体提高难度；此外还包含极为稀有的神器牌，可支付祝福标记从神器牌库抽取。",
    },
    {
        id: "s4-troll-tavern",
        name: "孤独巨魔酒馆",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s4-troll-tavern-separator-cover",
        map: "",
        heroes: 1,
        intro: "可从酒馆雇佣随从，随从以士气决定能力与互动；本扩展还包含大量新装备，以及初始一无所有、若能完成冒险则额外 +10 分的乞丏米兹拉克。",
    },
    {
        id: "a5-ember-throne",
        name: "余烬王座",
        pack: "冒险扩展包 #5",
        level: 2,
        kind: "adventure",
        cover: "a5-ember-throne-separator-cover",
        map: "a5-ember-throne-map-dungeon-map-1",
        heroes: 1,
        intro: "本扩展增加了 1 位英雄（格里姆利）、1 位首领（火元素）、2 种敌人、6 件装备与 3 张剧情卡，火焰与冰霜交替登场。",
    },
    {
        id: "a6-malicia",
        name: "玛莉西亚的藏身处",
        pack: "冒险扩展包 #6",
        level: 3,
        kind: "adventure",
        cover: "a6-malicia-separator-cover",
        map: "a6-malicia-separator-anemic-lands-cover",
        heroes: 1,
        intro: "本扩展增加了 1 位英雄（艾尔朵拉）、1 位首领（玛莉西亚）、3 种敌人、5 件物品与 3 张剧情卡，玛莉西亚的伤害随道德值起伏。",
    },
    {
        id: "a7-zogar-tower",
        name: "佐加尔之塔",
        pack: "冒险扩展包 #7",
        level: 4,
        kind: "adventure",
        cover: "a7-zogar-tower-separator-cover",
        map: "a7-zogar-tower-map-tower-of-zogar",
        heroes: 0,
        intro: "残月微光下，你踏上被诅咒高塔的最后一级台阶。阴影中浮现出那道身影——折磨你灵魂、统御暗影的暴君佐加尔。",
    },
    {
        id: "f1-fanny-pack",
        name: "腰包扩展",
        pack: "粉丝扩展包",
        level: 0,
        kind: "fan",
        cover: "f1-fanny-pack-separator-cover",
        map: "",
        heroes: 2,
        intro: "本扩展增加了 2 位英雄（格林瓦尔德、野蛮人纳诺克）、8 件奇物、3 种敌人、1 个小首领与 2 张剧情卡。",
    },
    {
        id: "s5-liuru",
        name: "倈儒扩展 #1",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s5-liuru-separator-cover",
        map: "",
        heroes: 15,
        intro: "包含已发布的乌尔恩-罗尔克角色卡，以及一套全新的角色创建系统：8 张双面种族/职业卡与 6 张双面星座卡。",
    },
    {
        id: "d2-howling-abyss",
        name: "哀嚎深渊",
        pack: "地下城牌组 #2",
        level: 0,
        kind: "supplement",
        cover: "d2-howling-abyss-separator-cover",
        map: "",
        heroes: 0,
        intro: "本扩展增加了一套独立的地牢牌组：13 张专属地下城卡（凶残遭遇、层数加生命、箭矢陷阱、商人货架等）与 3 张剧情卡。",
    },
];

export const findExpansion = (id: string | null | undefined): ExpansionDef | null => {
    if (!id) return null;
    return EXPANSIONS.find((pack) => pack.id === id) ?? null;
};

/** 某个英雄属于哪个扩展包（基础英雄返回 null） */
export const packOfHero = (heroId: string): ExpansionDef | null =>
    EXPANSIONS.find((pack) => HERO_PACKS[heroId] === pack.id) ?? null;

/** 英雄 id → 所属扩展 id */
export const HERO_PACKS: Record<string, string> = {
    "a1-hero-ozlo": "a1-despair-lair",
    "a2-hero-kara": "a2-scorched-depths",
    "a3-hero-azrael": "a3-garnok",
    "a4-hero-brazvits": "a4-crystal-cavern",
    "s1-hero-azra": "s1-loot-legends",
    "s1-hero-kirn-olma": "s1-loot-legends",
    "s1-hero-skral": "s1-loot-legends",
    "s4-hero-mizrak": "s4-troll-tavern",
    "a5-hero-grimly": "a5-ember-throne",
    "a6-hero-eldora": "a6-malicia",
    "f1-hero-grunwald": "f1-fanny-pack",
    "f1-hero-nanok": "f1-fanny-pack",
    "s5-liuru-hero-dwarf": "s5-liuru",
    "s5-liuru-hero-fishman": "s5-liuru",
    "s5-liuru-hero-halfling": "s5-liuru",
    "s5-liuru-hero-forest-elf": "s5-liuru",
    "s5-liuru-hero-half-orc": "s5-liuru",
    "s5-liuru-hero-tinuo": "s5-liuru",
    "s5-liuru-hero-ravenfolk": "s5-liuru",
    "s5-liuru-hero-human": "s5-liuru",
    "s5-liuru-hero-uln-rolk": "s5-liuru",
    "s5-liuru-hero-grubrot": "s5-liuru",
    "s5-liuru-enemy-jinn-slash": "s5-liuru",
    "s5-liuru-enemy-beast": "s5-liuru",
    "s5-liuru-enemy-may": "s5-liuru",
    "s5-liuru-enemy-samurai": "s5-liuru",
    "s5-liuru-enemy-thorne": "s5-liuru",
};
