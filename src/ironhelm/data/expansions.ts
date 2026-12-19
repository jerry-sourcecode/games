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
        intro: "等级 2 的巢穴：独眼巨人守着深处，格伦克与瞬移怪成群游荡，火焰是它们共同的弱点。",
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
        intro: "等级 3 的焦土：巢母在深处孵育虫群，余烬蜂结队袭人，冰霜是它们共同的弱点。",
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
        intro: "等级 2 的迷宫：加尔诺克守着深处，浮空颅骨与死亡先知在回廊间游荡，沿途散落着米兹拉克的遗物。",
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
        intro: "等级 3 的晶洞：寒冰生物在霜雾里出没，水晶龙盘踞在洞窟尽头，冰霜是它们共同的弱点。",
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
        intro: "补充包：三位新英雄、七件新装备与三处奇遇。",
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
        intro: "补充包：八只凶兽，外加八张重担——开局随机背上一个，整局都甩不掉。",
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
        intro: "补充包：九张环境牌让每层地下城各有风貌，外加八件稀有神器——可花祝福标记从神器牌库抽取。",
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
        intro: "补充包：八位可雇佣的随从（营地酒馆）、七件新装备，以及一无所有却额外 +10 分的乞丏米兹拉克。",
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
        intro: "等级 2 的熔炉：火元素盘踞余烬王座，蜥蜴人与火蝠成群出没；格里姆利带着疾行、朝圣者之杖与水壶踏入火光。",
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
        intro: "等级 3 的贫血之地：玛莉西亚的伤害随道德值起伏，堕落祭司与战士索求祝福；艾尔朵拉以生命汲取对抗亡灵。",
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
        intro: "等级 4 的诅咒高塔：佐加尔免疫火焰与冰霜，乌姆鲁斯、被附身者与骸骨领主在塔中巡行；五张剧情卡与五张战利品在此汇集。",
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
        intro: "粉丝创作合集：格林瓦尔德与野蛮人纳诺克两位英雄、八件奇物，以及哥布林王、魔镜、刺客、巨型蜘蛛与陷阱陷阱。",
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
        intro: "补充包：8 个种族与 7 位角色、星座系统（熟练度 / 初始道德值 / 初始装备）、19 个敌人、8 件奇物、8 项技能、21 张剧情卡与 4 张环境牌。",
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
        intro: "地下城牌组 #2：13 张专属地下城卡（凶残遭遇、层数加生命、箭雨陷阱、商人货架等）与 3 张剧情卡。",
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
