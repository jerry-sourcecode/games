/**
 * 《漫威群英传》卡牌效果表
 *
 * 基础包官方卡（190 张）的结构化效果定义：事件 / 盟友 / 升级 / 支援 / 英雄能力 /
 * 遭遇牌（爪牙翻开、诡计、支线密谋、附属）全部覆盖；卡牌文字仍以 cards.ts 为准。
 *
 * 资源结算：每张手牌在支付费用时按卡图左下角印刷的资源图标产生资源；
 * 需要指定类型的费用（如「花费 1 个[能量]资源」）用 costIcons 标注，任意（wild）图标可充当任一类型；
 * 卡牌文字中的 [能量] / [精神] / [物理] / [任意] 即卡面资源图标（OCR 丢失后按卡图补回）。
 */

import type { ExpansionEffect } from "./expansion";
import type { CardDef, CardKind, ResourceType, StatusKind } from "./types";

/** 资源类型中文名（与卡面图标对应） */
export const RESOURCE_LABEL: Record<ResourceType, string> = {
    energy: "能量",
    physical: "物理",
    mental: "精神",
    wild: "任意",
};

/* ------------------------------------------------------------ 虚拟卡 */

/** 状态卡 id 映射：点击「击晕 / 困惑 / 不屈 / 背叛」标签时展示对应官方状态卡 */
export const STATUS_CARD_ID: Record<StatusKind, string> = {
    stunned: "status-stunned",
    confused: "status-confused",
    tough: "status-tough",
    betrayed: "status-betrayed",
};

/** 奥创无人机：由奥创的卡牌效果从牌库顶生成，不在实体卡表里 */
export const DRONE_ID = "token-ultron-drone";

export const VIRTUAL_CARDS: Record<string, CardDef> = {
    [DRONE_ID]: {
        id: DRONE_ID,
        name: "奥创无人机",
        nameEn: "Ultron Drone",
        kind: "minion",
        official: true,
        attack: 1,
        scheme: 1,
        hp: 1,
        text: "正面朝下的无人机爪牙。基础值：1 密谋 / 1 攻击 / 1 生命。",
        set: "ultron",
    },
    [STATUS_CARD_ID.stunned]: {
        id: STATUS_CARD_ID.stunned,
        name: "击晕",
        nameEn: "Stunned",
        kind: "special",
        official: true,
        text: "下一次本角色将要攻击时，改为弃掉本状态卡牌。",
        set: "status",
    },
    [STATUS_CARD_ID.confused]: {
        id: STATUS_CARD_ID.confused,
        name: "困惑",
        nameEn: "Confused",
        kind: "special",
        official: true,
        text: "下一次本角色将要化解或进行密谋时，改为弃掉本状态卡牌。",
        set: "status",
    },
    [STATUS_CARD_ID.tough]: {
        id: STATUS_CARD_ID.tough,
        name: "不屈",
        nameEn: "Tough",
        kind: "special",
        official: true,
        text: "下一次本角色将要承受任意数量的伤害时，改为弃掉本状态卡牌。",
        set: "status",
    },
    [STATUS_CARD_ID.betrayed]: {
        id: STATUS_CARD_ID.betrayed,
        name: "背叛",
        nameEn: "Betrayed",
        kind: "special",
        official: true,
        text: "获得背叛的角色转换阵营。",
        set: "status",
    },
};

/* ------------------------------------------------------------ 效果原语 */

export type CoreEffect =
    | { t: "dmg"; n: number } // 对反派造成伤害（卡面写明「对反派」）
    | { t: "dmgEnemy"; n: number } // 对 1 个敌人造成伤害（由玩家选择反派或某个爪牙）
    | { t: "dmgMinion"; n: number } // 对 1 个爪牙造成伤害（由玩家选择；无爪牙则打反派）
    | { t: "dmgAll"; n: number } // 对反派和所有爪牙各造成伤害
    | { t: "dmgHeroAttack" } // 对反派造成等于英雄攻击值的伤害
    | { t: "dmgAerial"; n: number; aerial: number } // 对 1 个敌人造成伤害（由玩家选择），拥有空中特性时改用另一数值
    | { t: "repulsorBlast" } // 冲击爆破
    | { t: "markVHelmet" } // 马克5号头盔（拥有空中特性时每个密谋各移除 1 点）
    | { t: "gammaSlam" } // 伽马重击
    | { t: "energyBurst" } // 能量引导：按能量指示物造成伤害
    | { t: "chargeCounter" } // 能量引导：放置能量指示物
    | { t: "aerialOn" } // 本环节获得空中特性
    | { t: "alphaFlight" } // 阿尔法空间站：弃 1 手牌抽 1（卡罗尔抽 2）
    | { t: "discardHand" } // 弃掉全部手牌
    | { t: "thwartMain"; n: number } // 移除主线密谋威胁
    | { t: "thwartScheme"; n: number; mentalBonus?: number } // 移除 1 个密谋的威胁（由玩家选择；mentalBonus 为支付精神资源时增加的数值）
    | { t: "thwartSide"; n: number } // 移除支线密谋威胁
    | { t: "draw"; n: number }
    | { t: "drawToHandSize" }
    | { t: "heal"; n: number; target?: "self" | "friendly" | "any" } // 治疗：默认自己（英雄）；friendly=友方角色（英雄自己+盟友）；any=任意角色（场上所有有生命值的角色：英雄自己、盟友、反派、爪牙）
    | { t: "damageSelf"; n: number }
    | { t: "stun" }
    | { t: "confuse" }
    | { t: "tough" }
    | { t: "readyHero" }
    | { t: "readyAlly" }
    | { t: "flip" }
    | { t: "reviveAlly" } // 弃牌堆盟友进场（支付其印刷费用）
    | { t: "recoverDiscard"; n: number }
    | { t: "discardForThreat"; n: number }
    | { t: "discount" } // 下一张牌费用 -1（如浮空母舰）
    | { t: "generate"; icons?: ResourceType[]; fromDiscardTop?: boolean } // 生成待支付资源（科学家 / 蛛网发射器 / 小辣椒）
    | { t: "relentlessAssault"; n: number } // 无情突袭：对爪牙造成 n 点伤害，支付了物理资源时获得溢伤
    | { t: "millTop"; n: number }
    | { t: "tutorUpgrade" } // 从牌库查找一张升级加入手牌
    | { t: "recoverUpgrade"; prefix?: string } // 从弃牌堆取回一张升级
    | { t: "wakandaForever" }
    | { t: "ifAerial"; then: Effect[] }
    | { t: "ifPaidEnergy"; then: Effect[] }
    | { t: "ifPaidMental"; then: Effect[] }
    | { t: "ifPaidPhysical"; then: Effect[] }
    // ---- 民间英雄：火风暴（点燃标记） ----
    | { t: "igniteEnemy"; n: number } // 给予反派（或爪牙）n 个点燃标记
    | { t: "nuclearBlast" } // 核爆：对每个敌人 2 点伤害并给予 2 个点燃标记
    | { t: "combust" } // 自燃：对点燃标记最多的敌人造成等量伤害并移除 1 个
    // ---- 民间英雄：神奇女侠（亚马逊特性） ----
    | { t: "amazonCharge" } // 亚马逊冲锋：弃掉手牌中的亚马逊牌，每张移除 2 点威胁
    | { t: "amazonFury" } // 亚马逊怒火：对反派造成等同弃牌堆中亚马逊牌数的伤害
    | { t: "discardLowest"; n: number } // 弃掉手牌中面值最低的 n 张牌
    | { t: "recoverAmazon" } // 从弃牌堆取回 1 张含亚马逊特性的牌
    | { t: "tutorAmazon" } // 弃 1 张手牌，从牌库查找 1 张含亚马逊特性的牌加入手牌
    | { t: "lookTopPick"; n: number } // 查看牌库顶 n 张牌，选择其中 1 张加入手牌并弃掉其余

/** 全部效果原语：基础包 + 扩展包声明式原语 */
export type Effect = CoreEffect | ExpansionEffect;

/* ------------------------------------------------------------ 事件 */

export const EVENT_EFFECTS: Record<string, Effect[]> = {
    // 基础（core）
    "core-event-chase-them-down": [{ t: "dmgAll", n: 1 }],
    "core-event-counter-punch": [{ t: "dmgHeroAttack" }],
    "core-event-emergency": [{ t: "thwartScheme", n: 1 }],
    "core-event-first-aid": [{ t: "heal", n: 2, target: "any" }],
    "core-event-for-justice": [
        { t: "thwartScheme", n: 3, mentalBonus: 1 },
    ],
    "core-event-get-behind-me": [{ t: "stun" }],
    "core-event-get-ready": [{ t: "reviveAlly" }],
    "core-event-great-responsibility": [
        { t: "thwartMain", n: 1 },
        { t: "damageSelf", n: 1 },
    ],
    "core-event-lead-from-the-front": [{ t: "readyAlly" }],
    "core-event-relentless-assault": [{ t: "relentlessAssault", n: 5 }],
    "core-event-uppercut": [{ t: "dmgEnemy", n: 5 }],
    // 钢铁侠
    "iron-man-event-repulsor-blast": [{ t: "repulsorBlast" }],
    "iron-man-event-supersonic-punch": [{ t: "dmgAerial", n: 4, aerial: 8 }],
    // 蜘蛛侠
    "spider-man-event-backflip": [{ t: "tough" }],
    "spider-man-event-enhanced-spider-sense": [{ t: "confuse" }],
    "spider-man-event-swinging-web-kick": [{ t: "dmgEnemy", n: 8 }],
    // 惊奇队长
    "captain-marvel-event-crisis-interdiction": [
        { t: "thwartScheme", n: 2 },
        { t: "ifAerial", then: [{ t: "thwartScheme", n: 2 }] },
    ],
    "captain-marvel-event-photonic-blast": [
        { t: "dmgEnemy", n: 5 },
        { t: "ifPaidEnergy", then: [{ t: "draw", n: 1 }] },
    ],
    // 黑豹
    "black-panther-event-ancestral-knowledge": [{ t: "recoverDiscard", n: 3 }],
    "black-panther-event-wakanda-forever": [{ t: "wakandaForever" }],
    // 女绿巨人
    "she-hulk-event-gamma-slam": [{ t: "gammaSlam" }],
    "she-hulk-event-ground-stomp": [{ t: "dmgAll", n: 1 }],
    "she-hulk-event-legal-practice": [{ t: "discardForThreat", n: 5 }],
    "she-hulk-event-one-two-punch": [{ t: "readyHero" }],
    "she-hulk-event-split-personality": [
        { t: "flip" },
        { t: "drawToHandSize" },
    ],
    // 民间英雄：火风暴
    "firestorm-event-nuclear-blast": [{ t: "nuclearBlast" }],
    "firestorm-event-spontaneous-combustion": [{ t: "combust" }],
    // 民间英雄：神奇女侠
    "wonder-woman-event-amazon-charge": [{ t: "amazonCharge" }],
    "wonder-woman-event-amazon-fury": [{ t: "amazonFury" }],
};

/**
 * 响应 / 打断类事件：卡面写明只能在特定时机打出（例如英雄防御后、诡计翻开时）。
 * 这些牌不提供主动出牌按钮。响应牌在条件满足时自动结算；打断牌在触发时弹窗询问是否打出。
 */
export const REACTIVE_EVENTS: Record<string, string> = {
    "core-event-counter-punch": "响应：英雄防御攻击后自动打出（对反派造成等同攻击值的伤害）",
    "core-event-emergency": "打断：每一次密谋将要放置威胁时询问是否打出（打出则威胁 -1）",
    "core-event-get-behind-me": "打断：翻开诡计时询问是否打出（取消诡计，改为反派攻击）",
    "core-event-great-responsibility": "打断：主线密谋将要放置威胁时询问是否打出（改为英雄承受等量伤害）",
    "spider-man-event-backflip": "打断：英雄将要承受攻击伤害时询问是否打出（防止全部伤害）",
    "spider-man-event-enhanced-spider-sense": "打断：翻开诡计时询问是否打出（取消其翻开时效果）",
    "she-hulk-event-one-two-punch": "响应：女绿巨人基础攻击后自动打出（重整女绿巨人）",
};

/** 主动出牌额外条件（除费用外） */
export const EVENT_NEEDS: Record<string, string> = {
    "core-event-get-ready": "affordableAllyInDiscard",
    "core-event-lead-from-the-front": "exhaustedAlly",
    "she-hulk-event-legal-practice": "anyCard",
    "core-event-relentless-assault": "minion",
    // 民间英雄
    "firestorm-event-spontaneous-combustion": "ignited",
    "wonder-woman-event-amazon-charge": "amazonCard",
    "wonder-woman-event-amazon-fury": "amazonDiscard",
};

/* ------------------------------------------------------------ 盟友进场 */

export const ALLY_ENTER_EFFECTS: Record<string, Effect[]> = {
    "black-panther-ally-shuri": [{ t: "tutorUpgrade" }],
    "captain-marvel-ally-spider-woman": [{ t: "confuse" }],
    "core-ally-maria-hill": [{ t: "draw", n: 1 }],
    "core-ally-mockingbird": [{ t: "stun" }],
};

/** 盟友进场自带的指示物（按 cardId 计数） */
export const ALLY_COUNTERS: Record<string, number> = {
    "core-ally-hawkeye": 4,
};

/** 盟友文本里自带「坚韧」的，进场即带不屈 */
export const TOUGH_ALLIES = new Set(["core-ally-luke-cage"]);

/* ------------------------------------------------------------ 被动加成 */

export interface PassiveBonus {
    attack?: number;
    thwart?: number;
    defense?: number;
    hp?: number;
}

/** 升级 / 支援在场时给英雄的被动修正（惊奇队长的头盔按空中特性另算） */
export const PASSIVE_BONUS: Record<string, PassiveBonus> = {
    "core-upgrade-armored-vest": { defense: 1 },
    "core-upgrade-combat-training": { attack: 1 },
    "core-upgrade-heroic-intuition": { thwart: 1 },
    "she-hulk-upgrade-superhuman-strength": { attack: 2 },
    "iron-man-upgrade-mark-v-armor": { hp: 6 },
    "iron-man-upgrade-rocket-boots": { hp: 1 },
    "captain-marvel-upgrade-captain-marvels-helmet": { defense: 1 },
};

/* ------------------------------------------------------------ 主动能力 */

export interface AbilityDef {
    id: string;
    /** 按钮上的短说明 */
    label: string;
    /** 需要额外支付的资源数 */
    cost?: number;
    /** 支付时必须包含的资源图标（如花费 1 个[能量]资源 → ["energy"]；[能量][精神][物理] → 三种各 1） */
    costIcons?: ResourceType[];
    /** 使用后横置该牌 */
    exhaustSelf?: boolean;
    /** 使用后横置英雄（身份卡能力） */
    exhaustHero?: boolean;
    /** 使用后消耗 1 个指示物（指示物耗尽弃掉该牌） */
    useCounter?: boolean;
    /** 需要处于该身份 */
    form?: "hero" | "alter_ego";
    /** 使用后弃掉该牌（一次性） */
    sacrifice?: boolean;
    /** 需要手牌中至少有一张可弃的牌 */
    needHand?: boolean;
    /** 可重复使用（不记「本轮已使用」；如原子侠的缩小能力可多次花费资源） */
    repeatable?: boolean;
    effects: Effect[];
}

/** 带有指示物 / 使用次数的牌及其初始数量 */
export const COUNTER_CARDS: Record<string, number> = {
    "core-support-med-team": 3,
    "core-support-surveillance-team": 3,
    "core-support-tac-team": 3,
    "spider-man-upgrade-web-shooter": 3,
};

/** 牌面自带的行动 / 资源能力 */
export const CARD_ABILITIES: Record<string, AbilityDef[]> = {
    // 基础支援
    "core-support-avengers-mansion": [
        {
            id: "mansion",
            label: "横置：抽 1 张牌",
            exhaustSelf: true,
            effects: [{ t: "draw", n: 1 }],
        },
    ],
    "core-support-helicarrier": [
        {
            id: "helicarrier",
            label: "横置：下一张牌费用 -1",
            exhaustSelf: true,
            effects: [{ t: "discount" }],
        },
    ],
    "core-support-med-team": [
        {
            id: "med",
            label: "横置并消耗 1 指示物：治疗 1 个友方角色的 2 点伤害",
            exhaustSelf: true,
            useCounter: true,
            effects: [{ t: "heal", n: 2, target: "friendly" }],
        },
    ],
    "core-support-surveillance-team": [
        {
            id: "surveillance",
            label: "横置并消耗 1 指示物：移除 1 点威胁",
            exhaustSelf: true,
            useCounter: true,
            effects: [{ t: "thwartScheme", n: 1 }],
        },
    ],
    "core-support-tac-team": [
        {
            id: "tac",
            label: "横置并消耗 1 指示物：对 1 个敌人造成 2 点伤害",
            exhaustSelf: true,
            useCounter: true,
            effects: [{ t: "dmgEnemy", n: 2 }],
        },
    ],
    // 基础升级
    "core-upgrade-tenacity": [
        {
            id: "tenacity",
            label: "花费 1 点物理资源并弃掉此牌：重整英雄",
            cost: 1,
            costIcons: ["physical"],
            sacrifice: true,
            form: "hero",
            effects: [{ t: "readyHero" }],
        },
    ],
    // 钢铁侠
    "iron-man-upgrade-arc-reactor": [
        {
            id: "arc-reactor",
            label: "横置：重整钢铁侠",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "readyHero" }],
        },
    ],
    "iron-man-upgrade-mark-v-helmet": [
        {
            id: "mark-v-helmet",
            label: "横置：移除 1 点威胁（拥有空中特性时每个密谋各 1 点）",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "markVHelmet" }],
        },
    ],
    "iron-man-upgrade-powered-gauntlets": [
        {
            id: "powered-gauntlets",
            label: "横置：对 1 个敌人造成 1 点伤害（拥有空中特性时改为 2 点）",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "dmgAerial", n: 1, aerial: 2 }],
        },
    ],
    "iron-man-upgrade-rocket-boots": [
        {
            id: "rocket-boots",
            label: "横置并花费 1 点精神资源：本环节获得空中特性",
            exhaustSelf: true,
            cost: 1,
            costIcons: ["mental"],
            form: "hero",
            effects: [{ t: "aerialOn" }],
        },
    ],
    "iron-man-support-stark-tower": [
        {
            id: "stark-tower",
            label: "横置：从弃牌堆取回 1 张科技升级",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "recoverUpgrade", prefix: "iron-man-upgrade-" }],
        },
    ],
    "iron-man-support-pepper-potts": [
        {
            id: "pepper",
            label: "横置：产生弃牌堆顶牌的印刷资源",
            exhaustSelf: true,
            effects: [{ t: "generate", fromDiscardTop: true }],
        },
    ],
    // 蜘蛛侠
    "spider-man-upgrade-web-shooter": [
        {
            id: "web-shooter",
            label: "横置并消耗 1 指示物：产生 1 点任意资源",
            exhaustSelf: true,
            useCounter: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "spider-man-support-aunt-may": [
        {
            id: "aunt-may",
            label: "横置：治疗 4 点伤害",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "heal", n: 4 }],
        },
    ],
    // 女绿巨人
    "she-hulk-upgrade-focused-rage": [
        {
            id: "focused-rage",
            label: "横置并承受 1 点伤害：抽 1 张牌",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "damageSelf", n: 1 }, { t: "draw", n: 1 }],
        },
    ],
    "she-hulk-support-superhuman-law-division": [
        {
            id: "law-division",
            label: "横置并花费 1 点精神资源：移除 2 点威胁",
            exhaustSelf: true,
            cost: 1,
            costIcons: ["mental"],
            form: "alter_ego",
            effects: [{ t: "thwartScheme", n: 2 }],
        },
    ],
    // 惊奇队长
    "captain-marvel-upgrade-cosmic-flight": [],
    "captain-marvel-upgrade-energy-channel": [
        {
            id: "energy-charge",
            label: "花费 1 点能量资源：放置 1 个能量指示物",
            cost: 1,
            costIcons: ["energy"],
            repeatable: true,
            effects: [{ t: "chargeCounter" }],
        },
        {
            id: "energy-release",
            label: "弃掉此牌：按能量指示物数量对反派造成伤害（每个 2 点，最多 10 点）",
            form: "hero",
            sacrifice: true,
            effects: [{ t: "energyBurst" }],
        },
    ],
    "captain-marvel-support-alpha-flight-station": [
        {
            id: "alpha-flight",
            label: "横置并弃 1 张手牌：抽 1 张牌（卡罗尔·丹弗斯改为抽 2 张）",
            exhaustSelf: true,
            needHand: true,
            effects: [{ t: "alphaFlight" }],
        },
    ],
    // 黑豹
    "black-panther-support-the-golden-city": [
        {
            id: "golden-city",
            label: "横置：抽 2 张牌",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "draw", n: 2 }],
        },
    ],
    // 民间英雄：神奇女侠
    "wonder-woman-support-paradise-island": [
        {
            id: "paradise",
            label: "横置并弃 1 张手牌：从牌库查找 1 张含亚马逊特性的牌加入手牌",
            exhaustSelf: true,
            form: "alter_ego",
            needHand: true,
            effects: [{ t: "tutorAmazon" }],
        },
    ],
};

/** 英雄 / 第二身份卡上的每轮 1 次行动（按形态卡 id 索引） */
export const HERO_ABILITIES: Record<string, AbilityDef> = {
    "captain-marvel-hero-captain-marvel": {
        id: "energy-rechannel",
        label: "能量重导",
        cost: 1,
        costIcons: ["energy"],
        form: "hero",
        effects: [{ t: "heal", n: 1 }, { t: "draw", n: 1 }],
    },
    "captain-marvel-alter_ego-carol-danvers": {
        id: "commander",
        label: "指挥官",
        form: "alter_ego",
        effects: [{ t: "draw", n: 1 }],
    },
    "iron-man-alter_ego-tony-stark": {
        id: "futurist",
        label: "未来学家",
        form: "alter_ego",
        effects: [{ t: "lookTopPick", n: 3 }],
    },
    "spider-man-alter_ego-peter-parker": {
        id: "scientist",
        label: "科学家",
        form: "alter_ego",
        effects: [{ t: "generate", icons: ["mental"] }],
    },
    // 民间英雄：火风暴 / 神奇女侠的身份卡已移除（源素材不含），对应能力入口随之删除；
    // 卡池中 11 张民间玩家牌的点燃 / 亚马逊机制仍保留在 store 的 applyEffect 中。
};

/* ------------------------------------------------------------ 盟友主动能力 */

/** 场上盟友的主动能力（按卡牌 id 索引；实际结算在 store 中按 uid 处理） */
export const ALLY_ABILITIES: Record<string, AbilityDef[]> = {
    "core-ally-vision": [
        {
            id: "vision-attack",
            label: "花费 1 点能量资源：本环节幻视攻击 +2（每轮 1 次）",
            cost: 1,
            costIcons: ["energy"],
            effects: [],
        },
        {
            id: "vision-thwart",
            label: "花费 1 点能量资源：本环节幻视化解 +2（每轮 1 次）",
            cost: 1,
            costIcons: ["energy"],
            effects: [],
        },
    ],
    "iron-man-ally-war-machine": [
        {
            id: "war-machine",
            label: "横置并对自身造成 2 点伤害：对每个敌人造成 1 点伤害",
            exhaustSelf: true,
            effects: [],
        },
    ],
    "she-hulk-ally-hellcat": [
        {
            id: "hellcat",
            label: "将地狱猫返回你的手牌",
            effects: [],
        },
    ],
    // 民间英雄：火风暴
    "firestorm-ally-the-atom": [
        {
            id: "atom-shrink",
            label: "花费 1 点能量资源：原子侠化解 +2（直到回合结束，可重复）",
            cost: 1,
            costIcons: ["energy"],
            repeatable: true,
            effects: [],
        },
    ],
};

/* ------------------------------------------------------------ 遭遇牌辅助 */

/** 爪牙进场时的「翻开时」效果 */
export const MINION_REVEAL_EFFECTS: Record<string, Effect[]> = {
    "rhino-minion-shocker": [{ t: "damageSelf", n: 1 }],
};

/** 支线密谋「翻开时」在基础威胁之外额外放置的威胁数 */
export const SIDE_SCHEME_EXTRA: Record<string, number> = {
    "rhino-side_scheme-breakin-and-takin": 1,
    "bomb-scare-side_scheme-bomb-scare": 12,
    "klaw-side_scheme-defense-network": 1,
    "klaw-side_scheme-illegal-arms-factory": 1,
    "iron-man-nemesis-side_scheme-imminent-overload": 1,
    "captain-marvel-nemesis-side_scheme-the-psyche-magnitron": 1,
    "she-hulk-nemesis-side_scheme-personal-challenge": 1,
};

/** 资源费用：amount 为总点数，icons 为其中必须包含的资源图标（任意图标可代替任一类型） */
export interface ResourceCost {
    amount: number;
    icons?: ResourceType[];
}

/** 附属牌被拆除的资源费用（英雄身份行动：按卡面图标支付，通常还会横置英雄） */
export const ATTACHMENT_DISMISS_COSTS: Record<string, ResourceCost> = {
    "klaw-attachment-solid-sound-body": { amount: 3, icons: ["energy", "mental", "physical"] },
    "klaw-attachment-sonic-converter": { amount: 3, icons: ["energy", "mental", "physical"] },
    "rhino-attachment-enhanced-ivory-horn": { amount: 3, icons: ["physical", "physical", "physical"] },
    "ultron-attachment-program-transmitter": { amount: 2, icons: ["mental", "mental"] },
    "ultron-attachment-upgraded-drones": { amount: 3, icons: ["energy", "mental", "physical"] },
    "under-attack-attachment-concussion-blasters": { amount: 2, icons: ["energy", "energy"] },
    "under-attack-attachment-vibranium-armor": { amount: 2, icons: ["physical", "physical"] },
};

/** 未列出的附属默认拆除费用 */
export const ATTACHMENT_DISMISS_COST: ResourceCost = { amount: 2 };

/** 简化说明（已全部自动化后为空；仅保留接口以便个别牌面特殊情况说明） */
export const SIMPLIFIED_CARDS: Record<string, string> = {
    "firestorm-ally-the-atom": "「缩小-行动」可重复使用：每次花费 1 点能量资源，原子侠化解 +2（直到回合结束）。",
    "core-ally-hulk": "[物理] 对 1 个敌人造成 2 点伤害；[能量] 对每个角色造成 1 点伤害；[精神] 弃掉绿巨人；[任意] 以上全部。",
    "core-event-relentless-assault": "支付本牌费用时用了物理（或任意）资源，则本次攻击的溢伤由反派承受。",
    "firestorm-event-spontaneous-combustion": "自动选择点燃标记最多的敌人（数量相同时优先反派）。",
    "firestorm-upgrade-atomic-reconstruction": "自动附属到反派；被附属角色攻击火风暴且伤害大于 2 时自动移除其 1 个点燃标记，将本次伤害降为 2（每轮 1 次）。",
    "wonder-woman-event-amazon-charge": "自动弃掉手牌中所有带「亚马逊」特性的牌（不含打出的本牌），每弃 1 张移除 2 点威胁。",
    "wonder-woman-event-amazon-fury": "自动以反派为目标；伤害 = 弃牌堆中带「亚马逊」特性的牌数（不含正在结算的本牌）。",
    "wonder-woman-upgrade-demigod-physique": "玩家阶段开始时自动恢复 1 点生命；英雄身份下每轮第一次打出手牌时自动抽 1 张牌。",
    "wonder-woman-upgrade-lasso-of-truth": "自动附属到反派；按卡面文字：被附属反派密谋时弃掉此牌并击晕反派、攻击时弃掉此牌并困惑反派。",
    "wonder-woman-support-paradise-island": "弃牌自动选择手牌中面值最低的非亚马逊牌；查找时取牌库中第一张亚马逊牌。",
};

/** 类型中文名 */
export const KIND_LABEL: Record<CardKind, string> = {
    hero: "英雄",
    alter_ego: "第二身份",
    ally: "盟友",
    event: "事件",
    upgrade: "升级",
    support: "支援",
    resource: "资源",
    obligation: "重担",
    villain: "反派",
    main_scheme: "主线密谋",
    side_scheme: "支线密谋",
    minion: "爪牙",
    treachery: "诡计",
    attachment: "附属",
    environment: "环境",
    special: "特殊",
};
