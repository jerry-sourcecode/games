/**
 * 《铁盔 / Iron Helm》扩展包注册表
 *
 * 一个扩展包 = 若干张卡（英雄 / 技能 / 装备 / 敌人 / 战利品 / 剧情 / 重担）。
 * 开局勾选后，包内卡牌（按 `pack` 字段标记）并入对应牌堆，
 * 专属英雄出现在选人列表里，装备进入出发前的商店。
 *
 * 冒险扩展包（A1/A2）与补充扩展包（S1/S2）可以同时启用。
 */

export interface ExpansionDef {
    /** 扩展 id，同时作为卡牌与卡图的 pack 标记 */
    id: string;
    name: string;
    /** 官方称谓，如「冒险扩展包 #1」 */
    pack: string;
    /** 难度等级（卡面「等级 N」） */
    level: number;
    /** 冒险扩展 = 一整套地牢；补充扩展 = 往牌堆里加料 */
    kind: "adventure" | "supplement";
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
        cover: "a1-cover",
        map: "a1-map-despair-lair",
        heroes: 1,
        intro: "等级 2 的巢穴：独眼巨人守着深处，格伦克与瞬移怪成群游荡，火焰是它们共同的弱点。",
    },
    {
        id: "a2-scorched-depths",
        name: "焦黑深窟",
        pack: "冒险扩展包 #2",
        level: 3,
        kind: "adventure",
        cover: "a2-cover",
        map: "a2-map-scorched-depths",
        heroes: 1,
        intro: "等级 3 的焦土：巢母在深处孵育虫群，余烬蜂结队袭人，冰霜是它们共同的弱点。",
    },
    {
        id: "a3-garnok",
        name: "加尔诺克的迷宫",
        pack: "冒险扩展包 #3",
        level: 2,
        kind: "adventure",
        cover: "a3-cover",
        map: "a3-map-garnok-labyrinth",
        heroes: 1,
        intro: "等级 2 的迷宫：加尔诺克守着深处，浮空颅骨与死亡先知在回廊间游荡，沿途散落着米兹拉克的遗物。",
    },
    {
        id: "a4-crystal-cavern",
        name: "水晶洞窟",
        pack: "冒险扩展包 #4",
        level: 3,
        kind: "adventure",
        cover: "a4-cover",
        map: "a4-map-crystal-cavern",
        heroes: 1,
        intro: "等级 3 的晶洞：寒冰生物在霜雾里出没，水晶龙盘踞在洞窟尽头，冰霜是它们共同的弱点。",
    },
    {
        id: "s1-loot-legends",
        name: "战利品传说",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s1-cover",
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
        cover: "s2-cover",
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
        cover: "s3-cover",
        map: "",
        heroes: 0,
        intro: "补充包：九张环境牌让每层地下城各有风貌，外加八件稀有神器——可花祝福标记从神器牌库抽取。",
    },
    {
        id: "s4-troll-tavern",
        name: "孤独巨魔酒馆",
        pack: "补充扩展包",
        level: 0,
        kind: "supplement",
        cover: "s4-cover",
        map: "",
        heroes: 1,
        intro: "补充包：八位可雇佣的随从（营地酒馆）、七件新装备，以及一无所有却额外 +10 分的乞丏米兹拉克。",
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
};
