/** 《20 强: 太阳哨兵》的数据模型与首批卡牌数据 */

import { DIE_FACES, DICE_POOL, DIE_META, dieFaceImage } from "../core/dice";
import type {
    DieColor,
    DieFace,
    DieState,
    InstantEffect,
    ItemDef,
    ItemEffect,
} from "../core/types";

export { DIE_FACES, DICE_POOL, DIE_META, dieFaceImage };
export type { DieColor, DieFace, DieState, InstantEffect, ItemDef, ItemEffect };

export interface HeroDef {
    no: number;
    name: string;
    /** 红心：生命上限 */
    hp: number;
    /** 紫：策略值（每回合投入次数 / 物品上限） */
    strategy: number;
    /** 绿：每回合可恢复的骰子数 */
    recover: number;
    /** 能力名 */
    text: string;
    /** 能力说明 */
    ability: string;
}

export interface BossDef {
    no: number;
    name: string;
    power: number;
    counter: number;
    /** ☠ 随从数 */
    skulls: number;
    rule: string;
}

export interface EnemyDef {
    no: number;
    name: string;
    /** 卡面左上角的等级：1 或 2 */
    level: 1 | 2;
    power: number;
    counter: number;
    /** ☠ 随从数 */
    skulls: number;
    /** 橙框：强制敌人，弃置牌堆时不能被选为「非强制卡牌」 */
    forced?: boolean;
    /** Ψ 期间效果 */
    ongoing?: string;
    /** 后续效果（交战结束时结算） */
    followup?: string;
    /** 特殊效果 */
    special?: string;
    /** ✦ 即时奖励文本 */
    instant?: string;
    /** ✦ 即时奖励的自动结算 */
    instantEffect?: InstantEffect;
    /** ⭐ 击杀后获得的物品 */
    item?: ItemDef;
}

export interface TaskDef {
    no: number;
    name: string;
    text: string;
    quote?: string;
    /** 自动判定用的目标值；为空表示只能由玩家手动判定 */
    goal?: number;
}

/** 6 名英雄（数值取自卡面：红心 / 紫 / 绿） */
export const HEROES: HeroDef[] = [
    {
        no: 1,
        name: "星际侦察暗鸦",
        hp: 3,
        strategy: 2,
        recover: 2,
        text: "X 射线目镜",
        ability:
            "设置阶段可互换 2 张任务卡牌的位置。每一轮开始时，可将一个牌堆最顶部的卡牌移至最底部，至多 2 次。",
    },
    {
        no: 2,
        name: "太阳锻造者贝克特",
        hp: 4,
        strategy: 2,
        recover: 1,
        text: "物质重塑装置",
        ability: "每当你使用 1 个一次性物品，就可以选择 +2 生命或恢复 2 颗骰子。",
    },
    {
        no: 3,
        name: "瓦尔基里，MK.7",
        hp: 3,
        strategy: 2,
        recover: 2,
        text: "适应性盔甲",
        ability: "若在设置阶段选择了它，则将你的属性值总共 +2（生命 / 策略 / 恢复任选分配）。",
    },
    {
        no: 4,
        name: "恒星之刃伊索德",
        hp: 3,
        strategy: 2,
        recover: 1,
        text: "绿色能源",
        ability:
            "每个消耗骰子的环节开始前，选择任意 1 种绿色以外的骰子颜色：每有 1 颗该颜色的已投入骰子，则归还 1 颗已投入的绿色骰子。",
    },
    {
        no: 5,
        name: "执矛战士盖尔",
        hp: 1,
        strategy: 3,
        recover: 2,
        text: "自动标枪",
        ability: "每个消耗骰子的环节开始前，可以归还至多 2 颗结果为暴击的已投入骰子。",
    },
    {
        no: 6,
        name: "P.I.K.E. 奥罗大师",
        hp: 2,
        strategy: 2,
        recover: 2,
        text: "太阳凶焰",
        ability: "黄色骰子的未命中结果应用于 1 名等级 2 的敌人时，可变为普通命中。",
    },
];

/** 4 名 Boss */
export const BOSSES: BossDef[] = [
    {
        no: 1,
        name: "阿尔法兽",
        power: 12,
        counter: 2,
        skulls: 2,
        rule: "只有所有未应用骰子的结果都为命中时，才能将命中应用于敌人；消耗环节不移除应用于它的骰子。",
    },
    {
        no: 2,
        name: "虫群领主",
        power: 9,
        counter: 3,
        skulls: 3,
        rule: "若还有其他敌人未击败，命中对它不造成伤害。",
    },
    {
        no: 3,
        name: "虫巢之主",
        power: 8,
        counter: 1,
        skulls: 2,
        rule: "所有其他敌人的命中结果变为 1；每轮对它的伤害不超过 3；消耗环节不移除应用于它的骰子。",
    },
    {
        no: 4,
        name: "孢子之母",
        power: 9,
        counter: 0,
        skulls: 1,
        rule: "每个应用骰子的环节，每种颜色仅能应用至多 1 颗；每个应用环节结束时，每有 1 颗已投入的未命中骰子则 −1 生命。",
    },
];

/**
 * 45 张敌人（argument）卡。
 * level = 卡面左上角等级，power = 红滴，counter = 紫星，skulls = ☠ 随从数。
 * forced = 橙框强制敌人（37/38/40/42/43/45）。
 */
export const ENEMIES: EnemyDef[] = [
    {
        no: 1,
        name: "蜘蛛兽",
        level: 1,
        power: 2,
        counter: 3,
        skulls: 1,
        special:
            "此敌人被击败时，若其不是本场交战中被击败的首名敌人，则弃置位于最左侧牌堆顶部的 2 张卡牌。",
        item: {
            name: "太空寿司",
            text: "投掷所有已消耗的骰子，并恢复所有结果为命中的骰子。",
            once: true,
            effect: { kind: "rollSpentHits" },
        },
    },
    {
        no: 2,
        name: "吸血巨蚊",
        level: 1,
        power: 4,
        counter: 2,
        skulls: 0,
        ongoing: "只有成对的相同颜色的命中骰子能应用于敌人。",
        instant: "+1 策略。",
        instantEffect: { kind: "strategy", amount: 1 },
    },
    {
        no: 3,
        name: "蛆虫成山",
        level: 1,
        power: 3,
        counter: 3,
        skulls: 0,
        followup:
            "若你将红色或紫色应用在任意敌人上，则弃置所有 3 个牌堆顶部的卡牌。",
        item: { name: "瓶装水", text: "恢复所有蓝色骰子。", once: true, effect: { kind: "recoverColor", color: "blue" } },
    },
    {
        no: 4,
        name: "深渊爬行者",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 1,
        ongoing: "在每个掷骰的环节中，每投掷出 2 个未命中结果，则 -1 生命。",
        item: {
            name: "杀虫剂",
            text: "激活区中当前每有 1 名敌人在场，则 +1 生命。",
            once: true,
            effect: { kind: "healPerEnemy" },
        },
    },
    {
        no: 5,
        name: "沟壑飞行者",
        level: 1,
        power: 6,
        counter: 1,
        skulls: 0,
        special: "此敌人被击败时，你可以击败另外 1 名等级 1 或等级 2 的敌人。",
        item: {
        	name: "牵引光束",
        	text: "恢复至多 3 颗骰子。",
        	once: true,
        	effect: { kind: "recoverUpTo", amount: 3 },
        },
    },
    {
        no: 6,
        name: "潜袭者",
        level: 1,
        power: 1,
        counter: 2,
        skulls: 0,
        followup: "若此敌人被击败，则废除应用于它的所有骰子。",
        instant: "+1 恢复。",
        instantEffect: { kind: "recoverStat", amount: 1 },
    },
    {
        no: 7,
        name: "杀戮螳螂",
        level: 1,
        power: 4,
        counter: 1,
        skulls: 0,
        ongoing: "暴击不造成伤害。",
        item: {
        	name: "太阳能激素",
        	text: "+3 生命。",
        	once: true,
        	effect: { kind: "heal", amount: 3 },
        },
    },
    {
        no: 8,
        name: "嗜肉蝗虫",
        level: 1,
        power: 6,
        counter: 2,
        skulls: 1,
        followup: "若此敌人未被击败，则废除你的骰池中最强的骰子。",
        instant: "+1 策略。",
        instantEffect: { kind: "strategy", amount: 1 },
    },
    {
        no: 9,
        name: "腐化哨兵",
        level: 1,
        power: 3,
        counter: 2,
        skulls: 1,
        ongoing: "每投入一颗骰子，你必须从你的骰池中投入所有与其相同颜色的骰子。",
        instant: "+1 策略。",
        instantEffect: { kind: "strategy", amount: 1 },
    },
    {
        no: 10,
        name: "失准哨兵",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 0,
        ongoing: "不可投入绿色骰子。",
        instant:
            "+1 恢复和 / 或从任意一个牌堆的顶部弃置 1 张非强制敌人卡牌。",
        instantEffect: { kind: "recoverStat", amount: 1 },
    },
    {
        no: 11,
        name: "狂血吞噬者",
        level: 1,
        power: 4,
        counter: 1,
        skulls: 0,
        ongoing: "用红色和紫色投掷出普通命中时不造成伤害。",
        item: {
            name: "日食发生器",
            text: "你可以从你的骰池中消耗 1 颗骰子，使得本场交战用黄色投掷出普通命中时造成 2 点伤害。",
            once: false,
            effect: { kind: "hitBonus", color: "yellow", damage: 2 },
        },
    },
    {
        no: 12,
        name: "素敌孢种",
        level: 1,
        power: 2,
        counter: 2,
        skulls: 0,
        ongoing: "本场交战仅能投入至多 4 颗骰子。",
        item: {
            name: "过滤阀",
            text: "翻开最顶部的头目卡牌。若最顶部的头目卡牌已翻开，则先将其弃置，然后重新翻开一张。此效果不可在终局中使用。",
            effect: { kind: "bossReveal" },
            once: true,
        },
    },
    {
        no: 13,
        name: "怒奔兽",
        level: 1,
        power: 6,
        counter: 1,
        skulls: 1,
        item: {
            name: "角蛋白补丁",
            text: "消耗 2 颗已投入的未命中蓝色骰子，从而将你的恢复变为 3 和 / 或恢复 3 颗骰子。",
            once: true,
            effect: { kind: "setRecover", value: 3 },
        },
    },
    {
        no: 14,
        name: "走肉",
        level: 1,
        power: 5,
        counter: 1,
        skulls: 1,
        ongoing: "在掷骰环节中，若你投掷出 2 个及以上的未命中结果，则弃置此敌人（不获得奖励）。",
        item: {
            name: "探测天线",
            text: "从你的骰池中消耗 1 颗骰子，使 1 名等级 1 或等级 2 敌人的生命变为 2。",
            once: true,
            effect: { kind: "setEnemyLife", value: 2 },
        },
    },
    {
        no: 15,
        name: "孤蜂 2 号",
        level: 1,
        power: 4,
        counter: 2,
        skulls: 0,
        ongoing: "每应用一个暴击至一名敌人时，你必须首先消耗一个未应用的命中。",
        item: {
            name: "云土盾牌",
            text: "每一轮开始时，若你的生命小于等于 3，则 +1 生命。",
            once: false,
            effect: { kind: "roundStartHeal", threshold: 3, amount: 1 },
        },
    },
    {
        no: 16,
        name: "幼虫盘结",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 2,
        ongoing: "紫色骰子不可应用于敌人。",
        item: {
            name: "复制器",
            text: "获得一个即时奖励时，再次获得该奖励。",
            effect: { kind: "copyInstant" },
            once: true,
        },
    },
    {
        no: 17,
        name: "诡行者",
        level: 1,
        power: 3,
        counter: 2,
        skulls: 0,
        followup: "废除激活区中所有结果为未命中的骰子。",
        item: {
            name: "月食发生器",
            text: "无视 1 名等级 1 或等级 2 敌人的效果。",
            once: true,
            effect: { kind: "ignoreEnemy" },
        },
    },
    {
        no: 18,
        name: "深渊飞行者",
        level: 1,
        power: 6,
        counter: 1,
        skulls: 0,
        ongoing: "用蓝色和绿色投掷出普通命中时造成 2 点而非 1 点伤害。",
        instant: "恢复 2 颗骰子。",
        instantEffect: { kind: "recoverDice", amount: 2 },
    },
    {
        no: 19,
        name: "野生孢种",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 0,
        ongoing: "本场交战仅能投入至多 5 颗骰子。",
        item: {
            name: "隔离区",
            text: "翻开最顶部的头目卡牌。若最顶部的头目卡牌已翻开，则先将其弃置，然后重新翻开一张。此效果不可在终局中使用。",
            effect: { kind: "bossReveal" },
            once: true,
        },
    },
    {
        no: 20,
        name: "狂蜂",
        level: 2,
        power: 5,
        counter: 3,
        skulls: 0,
        ongoing: "在每个应用骰子的环节中，你仅能应用至多 2 颗骰子。",
        item: {
            name: "大剂量肾上腺素",
            text: "在掷骰环节中，若你投掷了至少 3 种不同颜色的骰子，则你可以将 1 个未命中的结果改为 1 个普通命中。",
            once: false,
            effect: { kind: "convertMiss", perCombat: 1, requiresColors: 3, to: "hit" },
        },
    },
    {
        no: 21,
        name: "开膛巨夫",
        level: 2,
        power: 2,
        counter: 2,
        skulls: 2,
        ongoing: "在每个应用骰子的环节中，仅有 1 名敌人能被击败。",
        item: {
            name: "屠杀丝线",
            text: "每当你击败 1 名等级 2 敌人，你可以 +1 生命。",
            once: false,
            effect: { kind: "onDefeatHeal", level: 2, amount: 1 },
        },
    },
    {
        no: 22,
        name: "腐毒螳螂",
        level: 2,
        power: 5,
        counter: 3,
        skulls: 0,
        ongoing: "不可使用物品。",
        item: {
            name: "切断器",
            text: "从你的骰池中废除 2 颗骰子，从而立即击败 1 名等级 1 敌人。",
            effect: { kind: "defeatEnemy", level: 1 },
            once: true,
        },
    },
    {
        no: 23,
        name: "战争孢子",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 0,
        ongoing: "在掷骰环节中，先前策略阶段中的未命中骰子不进行重掷。",
        instant: "恢复 2 颗骰子。",
        instantEffect: { kind: "recoverDice", amount: 2 },
    },
    {
        no: 24,
        name: "杀戮虫群",
        level: 2,
        power: 5,
        counter: 2,
        skulls: 1,
        ongoing:
            "在掷骰环节中，将所有命中的掷骰结果改为未命中（红色除外），以及所有未命中的掷骰结果改为普通命中。",
        item: {
            name: "爆能枪",
            text: "消耗 3 颗已投入的未命中骰子，以立即击败 1 名等级 1 或等级 2 敌人。",
            effect: { kind: "defeatEnemy" },
            once: true,
        },
    },
    {
        no: 25,
        name: "孤蜂 3 号",
        level: 2,
        power: 6,
        counter: 2,
        skulls: 0,
        ongoing:
            "若要将一颗骰子应用于敌人，消耗区中必须有与其相同颜色的骰子。你可以在任何时候消耗未应用的命中骰子。",
        item: {
            name: "回溯",
            text: "你可以将 2 个相同颜色骰子的未命中结果改为普通命中。每场交战仅限 1 次。",
            once: false,
            effect: { kind: "convertMiss", perCombat: 1, to: "hit", count: 2 },
        },
    },
    {
        no: 26,
        name: "深渊追猎者",
        level: 2,
        power: 5,
        counter: 1,
        skulls: 0,
        ongoing: "在掷骰环节中，你每用一种颜色的骰子投掷出 2 个及以上的命中结果，则 -1 生命。",
        item: {
            name: "小型地形改造器",
            text: "每个恢复骰子的环节结束后，你可以恢复 1 颗黄色骰子和 / 或 1 颗绿色骰子。",
            once: false,
            effect: { kind: "recoverBonus", yellow: 1, green: 1 },
        },
    },
    {
        no: 27,
        name: "莫图厄斯",
        level: 2,
        power: 7,
        counter: 3,
        skulls: 0,
        instant: "+2 生命和 / 或恢复 2 颗骰子。",
        instantEffect: { kind: "healRecover", heal: 2, recover: 2 },
    },
    {
        no: 28,
        name: "使徒虫群",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 0,
        followup: "跳过恢复骰子的环节。",
        instant: "+2 生命。",
        instantEffect: { kind: "heal", amount: 2 },
    },
    {
        no: 29,
        name: "孢种骚动",
        level: 2,
        power: 6,
        counter: 2,
        skulls: 0,
        ongoing:
            "本场交战仅能投入至多 8 颗骰子。非黄色骰子仅能在其与黄色一同应用时才能对此敌人应用。",
        item: {
            name: "隔离罩",
            text: "翻开最顶部的头目卡牌。若最顶部的头目卡牌已翻开，则先将其弃置，然后重新翻开一张。此效果不可在终局中使用。",
            effect: { kind: "bossReveal" },
            once: true,
        },
    },
    {
        no: 30,
        name: "刺蜂",
        level: 2,
        power: 7,
        counter: 2,
        skulls: 0,
        ongoing: "在每个应用骰子的环节中，每种颜色的骰子仅能应用至多 1 颗。",
        item: {
            name: "巨刺导弹",
            text: "消耗区中有 8 颗及以上的骰子时，用蓝色投掷出的普通命中造成 2 点伤害。",
            once: false,
            effect: { kind: "hitBonus", color: "blue", damage: 2, requiresSpent: 8 },
        },
    },
    {
        no: 31,
        name: "空袭者",
        level: 2,
        power: 5,
        counter: 3,
        skulls: 1,
        ongoing: "在每个投入骰子的环节中，你仅能从你的骰池中投入至多 3 颗骰子。",
        item: {
            name: "太阳镭射",
            text: "从你的骰池中废除 1 颗骰子，从而对 1 名等级 1 或等级 2 敌人造成伤害，造成的伤害值等于所废除骰子的命中面数量。",
            once: false,
            effect: { kind: "laser" },
        },
    },
    {
        no: 32,
        name: "沟壑死神",
        level: 2,
        power: 8,
        counter: 1,
        skulls: 0,
        followup:
            "若你在本场交战的承受伤害环节中受到了伤害，则将「激活 1 名额外敌人」加入下一场交战。",
        item: {
        	name: "遮风港",
        	text: "恢复你的所有骰子。",
        	once: true,
        	effect: { kind: "recoverAll" },
        },
    },
    {
        no: 33,
        name: "月球哨兵",
        level: 2,
        power: 8,
        counter: 2,
        skulls: 0,
        instant: "恢复至多 5 颗骰子和 / 或从任意一个牌堆的顶部弃置 1 张非强制敌人卡牌。",
        instantEffect: { kind: "recoverAndDiscard", amount: 5 },
    },
    {
        no: 34,
        name: "仆从虫群",
        level: 1,
        power: 4,
        counter: 2,
        skulls: 0,
        ongoing: "跳过恢复骰子的环节。",
        instant: "+2 生命和 / 或从任意一个牌堆的顶部弃置 1 张非强制敌人卡牌。",
        instantEffect: { kind: "healAndDiscard", amount: 2 },
    },
    {
        no: 35,
        name: "食髓蝗虫",
        level: 2,
        power: 2,
        counter: 4,
        skulls: 0,
        followup:
            "若此敌人未被击败，则将此卡牌放置在任意一个牌堆顶部。其奖励现在变为一次性：在激活期间，你需要激活的敌人减少 1 名（至少为 1 名）。",
        item: { name: "月球凋零", text: "无。", once: true },
    },
    {
        no: 36,
        name: "终极蜘蛛兽",
        level: 2,
        power: 7,
        counter: 4,
        skulls: 0,
        followup:
            "翻开最顶部的头目卡牌。若最顶部的头目卡牌已翻开，则先将其弃置，然后重新翻开一张。若在终局中则忽略上述效果。",
        item: {
            name: "剧毒墨水",
            text: "击败最左侧牌堆顶部的卡牌并获得其奖励。",
            effect: { kind: "poisonInk" },
            once: true,
        },
    },
    {
        no: 37,
        name: "噬血祸乱",
        level: 2,
        power: 6,
        counter: 2,
        skulls: 0,
        forced: true,
        ongoing: "只有将至少 4 种不同颜色的命中骰子应用于此敌人时，它才能被击败。",
        item: {
            name: "混合基因",
            text: "你可以从你的骰池中消耗 1 颗骰子，从而将 1 个普通命中改为暴击，每轮仅限 1 次。",
            once: false,
            effect: { kind: "convertHit", perCombat: 1 },
        },
    },
    {
        no: 38,
        name: "行尸",
        level: 1,
        power: 1,
        counter: 3,
        skulls: 1,
        forced: true,
        ongoing: "本场交战至多能投入 3 颗骰子。",
        special:
            "此敌人被击败时，若其为本场交战中击败的首名敌人，则将此卡牌放回一个牌堆顶部。",
        item: {
            name: "血腥长鞭",
            text: "本场交战红色的命中造成 3 点伤害。",
            effect: { kind: "combatHitBonus", color: "red", damage: 3 },
            once: true,
        },
    },
    {
        no: 39,
        name: "侦蜂",
        level: 1,
        power: 4,
        counter: 2,
        skulls: 0,
        forced: true,
        followup: "计算已应用的骰子总数。弃置任意牌堆顶部同等数量的卡牌（每次 1 张）。",
        instant: "+2 生命。",
        instantEffect: { kind: "heal", amount: 2 },
    },
    {
        no: 40,
        name: "脓水祸乱",
        level: 2,
        power: 4,
        counter: 0,
        skulls: 0,
        forced: true,
        ongoing: "仅能对此敌人应用至多 2 颗骰子。",
        item: {
            name: "吐真剂",
            text: "在掷骰环节中，你可以选择不重掷先前策略阶段中未应用的命中结果。",
            once: false,
            effect: { kind: "keepHits" },
        },
    },
    {
        no: 41,
        name: "孤蜂",
        level: 1,
        power: 4,
        counter: 1,
        skulls: 1,
        forced: true,
        ongoing:
            "在每个掷骰环节中，确认未命中骰子的数量，对相同数量（或尽可能多）的命中骰子进行重掷。",
        instant: "+1 恢复或恢复 3 颗骰子。",
        instantEffect: { kind: "recoverDice", amount: 3 },
    },
    {
        no: 42,
        name: "全面战争孢子",
        level: 2,
        power: 5,
        counter: 3,
        skulls: 0,
        forced: true,
        followup:
            "投掷本场交战所投入的最弱的 3 颗骰子。若你投掷出至少 2 个命中结果，则废除 1 颗紫色骰子。",
        item: {
            name: "焦月政策",
            text: "获得此奖励时 -1 恢复。每个策略阶段结束时，归还所有未命中的已投入骰子。",
            once: false,
            effect: { kind: "returnMisses", recoverPenalty: 1 },
        },
    },
    {
        no: 43,
        name: "致命虫群",
        level: 2,
        power: 5,
        counter: 2,
        skulls: 1,
        forced: true,
        ongoing: "暴击不可应用于敌人。",
        item: {
            name: "圣痕",
            text: "+5 生命和 / 或从任意一个牌堆的顶部弃置 1 张非强制敌人卡牌。",
            once: true,
            effect: { kind: "heal", amount: 5 },
        },
    },
    {
        no: 44,
        name: "奴仆大军",
        level: 2,
        power: 4,
        counter: 2,
        skulls: 1,
        ongoing: "在掷骰环节中，若你投掷出至少 4 个命中结果，则弃置此敌人（不获得奖励）。",
        item: {
            name: "太空算盘",
            text: "你可以将 1 个未应用的命中结果改为未命中，从而将 1 个未命中的结果改为普通命中，每场交战仅限 1 次。",
            once: false,
            effect: { kind: "convertMiss", perCombat: 1, to: "hit" },
        },
    },
    {
        no: 45,
        name: "寄生祸乱",
        level: 1,
        power: 3,
        counter: 1,
        skulls: 1,
        forced: true,
        ongoing: "每名敌人仅能被应用 1 种颜色的骰子。",
        item: {
            name: "电击枪",
            text: "从本场交战中弃置 1 名等级 2 敌人（不获得奖励）。",
            effect: { kind: "defeatEnemy", level: 2 },
            once: true,
        },
    },
];

/** 12 张任务卡 */
export const TASKS: TaskDef[] = [
    {
        no: 1,
        name: "炫耀罢了",
        goal: 2,
        text: "忽略 2 个不同的即时奖励而非获得它们。",
        quote: "如果你能证明这一点，就不算吹牛。——恒星之刃伊索德",
    },
    {
        no: 2,
        name: "5 强",
        goal: 1,
        text: "将所有五种颜色的骰子应用于 1 名敌人。",
        quote: "5 强总感觉差点意思，而 20 强就对味了……——P.I.K.E. 奥罗大师",
    },
    {
        no: 3,
        name: "现场测试",
        goal: 3,
        text: "使用 3 个一次性物品。",
        quote: "要么利用你的物品，要么放弃你的生命。——太阳锻造者贝克特",
    },
    {
        no: 4,
        name: "数量重于质量",
        goal: 6,
        text: "击败 6 名等级 1 的敌人。",
        quote: "成为灭虫专家。——瓦尔基里，MK.7",
    },
    {
        no: 5,
        name: "威吓战术",
        goal: 3,
        text: "此卡牌为你的当前任务时，你可以在清理环节从不同牌堆中弃置 2 张而非 1 张非强制卡牌。在 3 场不同的交战中执行上述操作。",
        quote: "我在你眼里就是一个身穿战甲的可怕女人？告诉你，我也是有七情六欲的。——瓦尔基里，MK.7",
    },
    {
        no: 6,
        name: "建立月球基地",
        goal: 4,
        text: "此卡牌为你的当前任务时，你可以在任何时候消耗未应用的暴击。以此方式消耗 4 个暴击。",
        quote: "就称之为……奥罗堡吧。——P.I.K.E. 奥罗大师",
    },
    {
        no: 7,
        name: "声嘶力竭",
        goal: 1,
        text: "在 1 个投入骰子的环节中，从你的骰池中投入 3 种不同颜色的所有骰子。",
        quote: "在太空中，没有人能听到你……嗯，我本来想说「尖叫」，不过其实没有说的必要。——星际侦察暗鸦",
    },
    {
        no: 8,
        name: "复仇之渊",
        goal: 4,
        text: "击败 4 名等级 2 的敌人。",
        quote: "我喜欢清晨虫子燃烧的味道。要不是我摘下头盔就会因太空的真空而窒息，我肯定会闻到心醉神迷。——太阳锻造者贝克特",
    },
    {
        no: 9,
        name: "诱饵陷阱",
        goal: 3,
        text: "在 3 场不同的交战中分别承受至少 1 点伤害。",
        quote: "我们绝对想不到他们来了！等等，我是说，他们绝对想不到我们来了！——执矛战士盖尔",
    },
    {
        no: 10,
        name: "搜索与歼灭",
        goal: 5,
        text: "选择一个冲突牌堆。此卡牌为你的当前任务时，你选择的牌堆中的所有卡牌都视为强制敌人。以此方式完成接下来的 5 轮。",
        quote: "我们在太空中，而且……是在太空中的月球上。而月球上，有……虫子和外星人。外星虫子！——星际侦察暗鸦",
    },
    {
        no: 11,
        name: "决不投降",
        goal: 1,
        text: "在 1 次激活中激活至少 3 名敌人。",
        quote: "至少，你嘴巴要硬。——恒星之刃伊索德",
    },
    {
        no: 12,
        name: "月之暗面",
        goal: 1,
        text: "以 1 点生命结束一轮。",
        quote: "这是我的秘密……我的生命始终保持在 1。——执矛战士盖尔",
    },
];

export function getHero(no: number): HeroDef {
    return HEROES.find((item) => item.no === no) ?? HEROES[0]!;
}

export function getBoss(no: number): BossDef {
    return BOSSES.find((item) => item.no === no) ?? BOSSES[0]!;
}

export function getTask(no: number): TaskDef | null {
    return TASKS.find((item) => item.no === no) ?? null;
}

const ART_DIR = "/20strong/SolarSentinels";

export function enemyImage(no: number) {
    return `${ART_DIR}/argument-${no}.webp`;
}

export function bossImage(no: number) {
    return `${ART_DIR}/boss-${no}.webp`;
}

export function heroImage(no: number) {
    return `${ART_DIR}/hero-${no}.webp`;
}

export function taskImage(no: number) {
    return `${ART_DIR}/task-${no}.webp`;
}
