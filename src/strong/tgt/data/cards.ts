/**
 * 《20 强：崇高胜利》（Hoplomachus Victorum）卡牌数据。
 *
 * 术语（以官方图标对照表为准）：
 * - 冲突牌三类：杀戮 Bloodshed（红）/ 竞技 Sport（蓝）/ 机遇 Opportunity（绿）
 * - 【生命】【伤害】是敌人的两个数值；+随从 = 击败它要多激活的敌人数
 * - 【头目影响】= 该卡被击败后加入「头目影响」牌堆的张数
 * - ♦ = 击败奖励；【持续】/【一次性】= ∞ / ▼ 物品
 * - 卡面里彩色六边形 = 骰子颜色（黄 / 绿 / 蓝 / 紫 / 红）
 */

import type { DieColor } from "../../core/types";

const ART_DIR = "/20strong/HoplomachusVictorum";

/** 重复卡共用同一图源（8→7、12→11 …），第二张不再单独出图 */
const DUPLICATE_NO: Record<number, number> = {
    8: 7,
    12: 11,
    17: 16,
    35: 34,
    38: 37,
    40: 39,
    49: 48,
    54: 53,
};

function artNo(no: number) {
    return DUPLICATE_NO[no] ?? no;
}

export function heroImage(no: number) {
    return `${ART_DIR}/hero-${no}.webp`;
}

export function primusImage(no: number) {
    return `${ART_DIR}/primus-${no}.webp`;
}

export function scionImage(no: number) {
    return `${ART_DIR}/scion-${no}.webp`;
}

export function scionRulesImage(no: number) {
    return `${ART_DIR}/scion-rules-${no}.webp`;
}

export function conflictImage(no: number) {
    return `${ART_DIR}/conflict-${artNo(no)}.webp`;
}

export function tacticImage(no: number) {
    return `${ART_DIR}/tactic-${no}.webp`;
}

/* ---------- 英雄 ---------- */

export interface TgtHero {
    no: number;
    name: string;
    hp: number;
    strategy: number;
    recover: number;
    talent: string;
    talentText: string;
    /** 生命上限（得西穆为 4） */
    hpCap?: number;
    /** 特殊起手骰组（帕提亚人） */
    poolOverride?: DieColor[];
    /** 引擎里已接入的天赋 */
    talentKind?:
    | "attr3"
    | "recoverOnMulti"
    | "itemRecover"
    | "farOpportunity"
    | "weakenForHp"
    | "recoverPerOpportunity"
    | "primusTrophy"
    | "shieldWall"
    | "sling";
}

export const TGT_HEROES: TgtHero[] = [
    {
        no: 1,
        name: "维拉戈",
        hp: 2,
        strategy: 2,
        recover: 2,
        talent: "矢志不渝",
        talentText: "游戏开始时，将你的属性值总共 +3。然后，招募或加强 2 颗骰子。",
        talentKind: "attr3",
    },
    {
        no: 2,
        name: "斯蒂吉亚娜",
        hp: 2,
        strategy: 3,
        recover: 2,
        talent: "强攻",
        talentText: "每场交战开始时，若有超过 1 名激活的敌人，你可以恢复与激活敌人等量的骰子数。",
        talentKind: "recoverOnMulti",
    },
    {
        no: 3,
        name: "得西穆",
        hp: 3,
        strategy: 3,
        recover: 1,
        talent: "精英战术家",
        talentText:
            "你的【生命】永远不可超过 4。每当你使用一个【一次性】物品，就可以恢复 1 颗骰子和/或 +1【生命】。",
        hpCap: 4,
        talentKind: "itemRecover",
    },
    {
        no: 4,
        name: "帕提亚人",
        hp: 1,
        strategy: 3,
        recover: 3,
        talent: "探险家",
        talentText:
            "不按常规设置，以 3 颗黄、3 颗绿、3 颗蓝、1 颗红和 0 颗紫开始游戏。激活期间，若一个非相邻营地顶部的卡牌为机遇卡，则你可以移动至该营地。",
        poolOverride: [
            "yellow",
            "yellow",
            "yellow",
            "green",
            "green",
            "green",
            "blue",
            "blue",
            "blue",
            "red",
        ],
        talentKind: "farOpportunity",
    },
    {
        no: 5,
        name: "海洋跨步者",
        hp: 3,
        strategy: 2,
        recover: 2,
        talent: "投石索",
        talentText:
            "用【黄色骰子】投掷出【普通命中】时造成 2 点伤害。恢复骰子的环节结束时，你可以恢复 1 颗【黄色骰子】。",
        talentKind: "sling",
    },
    {
        no: 6,
        name: "诺克斯",
        hp: 4,
        strategy: 1,
        recover: 2,
        talent: "混乱中立",
        talentText:
            "你可以在任何时候削弱你骰池中的 1 颗骰子，从而 +1【生命】。你可以忽略杀戮敌人上的杀戮惩罚（杀戮惩罚：必须在清理环节废除一颗骰子）。",
        talentKind: "weakenForHp",
    },
    {
        no: 7,
        name: "海怪长矛",
        hp: 2,
        strategy: 4,
        recover: 1,
        talent: "缆解",
        talentText:
            "每个恢复骰子的环节结束时，你的库存中每有 1 个未完成的机遇，你就可以恢复 1 颗【蓝色骰子】或【绿色骰子】。",
        talentKind: "recoverPerOpportunity",
    },
    {
        no: 8,
        name: "阿普利斯",
        hp: 2,
        strategy: 2,
        recover: 2,
        talent: "模仿大师",
        talentText:
            "完成一场竞争者冲突后，招募训练场中最强的骰子。然后，你可以将被击败的竞争者卡牌作为 1 个物品放在你的库存中，英雄面朝上，且将其技能作为【持续】物品来使用。",
        talentKind: "primusTrophy",
    },
    {
        no: 9,
        name: "冰清",
        hp: 4,
        strategy: 2,
        recover: 1,
        talent: "盾墙",
        talentText:
            "在承受伤害的环节中，你可以将受到的总伤害减少 1（至少为 1）。每当你的【生命】减少时，你可以招募 1 颗【黄色骰子】。",
        talentKind: "shieldWall",
    },
];

/* ---------- 竞争者 Primus ---------- */

export interface TgtPrimusRule {
    /** 承受伤害提前到策略阶段之前（维拉戈） */
    sufferFirst?: boolean;
    /** 每应用 1 颗【暴击】-1 生命（斯蒂吉亚娜） */
    perHitHp?: boolean;
    /** 不可使用物品（得西穆） */
    noItem?: boolean;
    /** 这些颜色不可应用（帕提亚人） */
    banColors?: DieColor[];
    /** 忽略所有非头目敌人的效果和奖励（海洋跨步者） */
    ignoreOthers?: boolean;
    /** 生命 = 12 - 头目影响，不低于 6（诺克斯） */
    lifeByInfluence?: boolean;
    /** 本场战斗激活敌人时必须选带 +随从 的（海怪长矛） */
    preferSkulls?: boolean;
    /** 已击败敌人不弃置直到全清（阿普利斯） */
    keepDefeated?: boolean;
    /** 首个应用环节只能应用于此敌人，伤害 = 应用于她的骰子数（冰清） */
    soloFirstApply?: boolean;
}

export interface TgtPrimus {
    no: number;
    name: string;
    life: number;
    damage: number;
    start?: string;
    special?: string;
    followup?: string;
    bane: string;
    /** 卡面上的【随从】数值：击败它时要额外激活几名敌人 */
    skulls?: number;
    rule?: TgtPrimusRule;
}

export const TGT_PRIMUS: TgtPrimus[] = [
    {
        no: 1,
        name: "维拉戈",
        life: 5,
        damage: 1,
        skulls: 1,
        special: "在策略阶段之前，而非结算阶段中结算承受伤害的环节。",
        bane: "互换你的最高属性值和最低属性值。若所有属性值相等，则将每种属性值 -1。",
        rule: { sufferFirst: true },
    },
    {
        no: 2,
        name: "斯蒂吉亚娜",
        life: 4,
        damage: 2,
        skulls: 1,
        start: "斯蒂吉亚娜被击败时，将所有应用于她的骰子放在一边（用于结算灾祸）。若该灾祸被忽略，则消耗这些骰子。",
        special: "你每将 1 个【暴击】应用于斯蒂吉亚娜，则 -1【生命】。",
        bane: "撤回斯蒂吉亚娜被击败时所有应用于她的骰子。然后，恢复所有骰子。",
        rule: { perHitHp: true },
    },
    {
        no: 3,
        name: "得西穆",
        life: 5,
        damage: 2,
        skulls: 2,
        special: "不可使用物品。",
        bane: "从你的库存或供应堆中废除 1 个战术或将任意一种属性值 -1。执行 4 次上述选项。然后，恢复所有骰子。",
        rule: { noItem: true },
    },
    {
        no: 4,
        name: "帕提亚人",
        life: 3,
        damage: 2,
        skulls: 1,
        start: "红、紫和绿骰不可应用于帕提亚人。",
        bane: "若你已招募的骰子少于训练场中的骰子，则忽略此灾祸。恢复所有骰子。然后，将训练场中所有的骰子与你的骰池互换。",
        rule: { banColors: ["red", "purple", "green"] },
    },
    {
        no: 5,
        name: "海洋跨步者",
        life: 4,
        damage: 2,
        skulls: 2,
        special: "忽略所有非头目敌人的效果和奖励。",
        bane: "你每招募 1 颗【紫色骰子】，则将你的任意一种属性值 -1。若你未招募过【紫色骰子】，则 -2【生命】。",
        rule: { ignoreOthers: true },
    },
    {
        no: 6,
        name: "诺克斯",
        life: 12,
        damage: 1,
        skulls: 1,
        start: "将诺克斯的【生命】减去当前的【头目影响】（不可减少至 6【生命】以下）。",
        bane: "选择与你的最高属性值等量的营地。你必须优先选择顶部卡牌带有【头目影响】的营地。将所选营地顶部的卡牌加至【头目影响】牌堆（若卡牌没有【头目影响】则将其弃置）。",
        rule: { lifeByInfluence: true },
    },
    {
        no: 7,
        name: "海怪长矛",
        life: 5,
        damage: 2,
        skulls: 1,
        special: "在本场战斗中激活敌人时，你必须选择带有 +1 随从 / +2 随从的敌人（若可能的话）。",
        bane: "废除若干颗已招募的骰子，使得所废除的骰子中有至少 6 个命中面。然后，恢复所有骰子。",
        rule: { preferSkulls: true },
    },
    {
        no: 8,
        name: "阿普利斯",
        life: 4,
        damage: 1,
        skulls: 2,
        special:
            "敌人在被击败后其【期间】效果仍然生效。除非所有激活敌人已被击败，否则已被击败的敌人在清理环节中不会被弃置。",
        bane: "承受你的英雄卡竞争者面上的灾祸。若灾祸提及了某个角色名称，则将其替换为「阿普利斯」。",
        rule: { keepDefeated: true },
    },
    {
        no: 9,
        name: "冰清",
        life: 7,
        damage: 0,
        skulls: 1,
        special:
            "在每场交战的首个应用骰子环节中，冰清是你可以应用骰子的唯一敌人。冰清的【伤害】等于你应用于她的骰子数。",
        followup: "若没有应用于冰清的骰子，则 -1【策略】。",
        bane: "恢复所有骰子。然后，削弱骰子 5 次。若你无法削弱，则每无法削弱 1 次，就从你的骰池中消耗 1 颗骰子。",
        rule: { soloFirstApply: true },
    },
];

/* ---------- 头目 Scion ---------- */

export type TgtSpectate =
    | { kind: "rollChoice" }
    | { kind: "rollInfluence" }
    | { kind: "keepConsumeMiss" }
    | { kind: "keepConsumeHit" }
    | { kind: "rollStoreDie" }
    | { kind: "rollMustActivate" }
    | { kind: "spendPerPrimus" }
    | { kind: "discardItem" }
    | { kind: "weakenAndFoe" };

export interface TgtScion {
    no: number;
    name: string;
    /** 观战面的红色数值 = 终局生命；0 表示卡面没有数值（坎马卓兹只靠【后续】被击败） */
    life: number;
    /** 观战面的伤害；0 表示卡面没有数值 */
    damage: number;
    spectateText: string;
    spectate: TgtSpectate;
    rulesText: string;
}

export const TGT_SCIONS: TgtScion[] = [
    {
        no: 1,
        name: "坎马卓兹",
        life: 0,
        damage: 0,
        spectateText:
            "投掷任意 1 颗【绿色骰子】。若为命中，则 -2【生命】、-1【策略】或 -1【恢复】（无法减少的选项不可选）。",
        spectate: { kind: "rollChoice" },
        rulesText:
            "每一轮开始时 +1 随从。【期间】：敌人从弃牌堆而非【头目影响】牌堆加入。将要弃置敌人时改为放入【头目影响】牌堆顶部（即使没有【头目影响】）。你每受到 1 点伤害则废除牌堆顶部的卡牌。承受伤害时可以改为减少任意（不同）属性值。【后续】：坎马卓兹投掷所有应用于它的骰子，若造成的伤害超过当前【头目影响】，则它被击败；否则你承受该伤害。",
    },
    {
        no: 2,
        name: "普鲁托",
        life: 9,
        damage: 1,
        spectateText:
            "投掷任意 1 颗【紫色骰子】。若为命中且观战卡牌带有【头目影响】，则将其加入【头目影响】牌堆；若不带有，则撤回 1 颗骰子。",
        spectate: { kind: "rollInfluence" },
        rulesText:
            "+1 随从，并且每有 3 个【头目影响】再 +1 随从。【期间】：在每个投入骰子的环节之前，你必须撤回 1 颗骰子。【后续】：你可以归还应用于 1 名已击败敌人的最弱的骰子。",
    },
    {
        no: 3,
        name: "九头蛇",
        life: 8,
        damage: 1,
        spectateText:
            "将观战卡牌放在九头蛇旁。在每个掷骰环节后，你必须消耗与旁边观战牌数等量（或尽可能多）的未命中骰子，每因此消耗 1 颗未命中骰子，则弃置 1 张观战牌。",
        spectate: { kind: "keepConsumeMiss" },
        rulesText:
            "+2 随从。【特殊】：加入本次战斗的敌人保持面朝下，视为九头蛇的蛇头，它们的【敌人生命】和【伤害】都等于其背面的【头目影响】数量。消耗骰子的环节中，你可以废除应用于 1 名敌人的所有骰子来获得 +2【生命】。【期间】：【头目影响】牌堆中有卡牌时，命中不对九头蛇造成伤害。每个应用骰子的环节结束时，若该环节有骰子应用于敌人，则 +2 随从。",
    },
    {
        no: 4,
        name: "卡利俄佩",
        life: 4,
        damage: 1,
        spectateText:
            "投掷任意 1 颗【黄色骰子】。若为命中，你必须撤回 1 颗骰子，并将它放在卡利俄佩上方，直到恶敌冲突。",
        spectate: { kind: "rollStoreDie" },
        rulesText:
            "每一轮开始时 +1 随从。设置：恢复所有骰子，然后从骰池中投掷与【头目影响】等量的骰子，把其中的命中放在卡利俄佩上方。【期间】：每场交战你将命中应用于卡利俄佩之前，必须先消耗与上方骰子等量的命中。恢复骰子的环节中，你可以招募上方任意 1 颗骰子。",
    },
    {
        no: 5,
        name: "饕餮",
        life: 0,
        damage: 1,
        spectateText:
            "从骰池中消耗 1 颗骰子，且每有 1 名已击败的竞争者，则额外消耗 1 颗骰子。",
        spectate: { kind: "spendPerPrimus" },
        rulesText:
            "设置：将已击败的竞争者面朝上按任意顺序堆叠。【特殊】：每一轮开始时，激活堆叠最顶部的竞争者（激活其额外效果），然后 +1 随从。忽略已击败竞争者的灾祸。【期间】：饕餮的【敌人生命】等于 1 + 当前【头目影响】数。",
    },
    {
        no: 6,
        name: "科莱穆斯",
        life: 3,
        damage: 1,
        spectateText:
            "投掷 1 颗【绿色骰子】。若为命中，你必须改为激活想观战的卡牌；若该卡牌为机遇卡，则必须将其放入你的库存。",
        spectate: { kind: "rollMustActivate" },
        rulesText:
            "每一轮开始时 +1 随从。设置：每有 2 个【头目影响】，将任意一种属性值 +1；若都无法增加，则每有 1 点无法增加的属性值就 +1 随从。【特殊】：你每将一颗骰子应用于科莱穆斯，则将任意一种属性值 -1。【期间】：所有【命中】都视为未命中，所有未命中都视为【命中】。【后续】：若你的所有属性值都为 1，则科莱穆斯被击败。",
    },
    {
        no: 7,
        name: "查哈克",
        life: 3,
        damage: 1,
        spectateText:
            "从库存中弃置 1 个物品。若无法弃置，则 -1【生命】，并从骰池中消耗 1 颗骰子。",
        spectate: { kind: "discardItem" },
        rulesText:
            "【特殊】：每场交战开始时，抽取【头目影响】牌堆顶部的卡牌放在查哈克上方（弃置先前放在上方的），查哈克获得该敌人的效果，然后 +2 随从。【期间】：只要【头目影响】牌堆中仍有卡牌，命中不对查哈克造成伤害。消耗骰子的环节中，消耗所有应用于查哈克的骰子。【后续】：若应用于查哈克的骰子少于 3 颗，则将任意一种属性值 -1。",
    },
    {
        no: 8,
        name: "伊察姆卡拜因",
        life: 4,
        damage: 1,
        spectateText:
            "将观战卡牌放在伊察姆卡拜因旁。在每个掷骰环节后，你必须消耗与旁边观战牌数等量（或尽可能多）的【暴击】，每消耗 1 颗命中则弃置 1 张观战牌。",
        spectate: { kind: "keepConsumeHit" },
        rulesText:
            "每一轮开始时 +2 随从。【期间】：骰子不可应用于伊察姆卡拜因，直至【头目影响】牌堆耗尽。【暴击】不可应用于敌人，但可以废除，以求弃【头目影响】牌堆顶部的卡牌。",
    },
    {
        no: 9,
        name: "白色恶魔",
        life: 5,
        damage: 2,
        spectateText:
            "削弱你的 1 颗任意骰子；若无骰子可削弱，则废除最弱的骰子。然后随机抽取 1 名恶敌放在白色恶魔上方（若有旧的则弃置）。",
        spectate: { kind: "weakenAndFoe" },
        rulesText:
            "设置：弃置【头目影响】牌堆顶部的 3 张卡牌，然后激活白色恶魔和位于它上方的恶敌（若没有则随机抽 1 名）。【特殊】：骰子不可应用于白色恶魔，白色恶魔也不会造成伤害，直至你击败另一名恶敌。【后续】：消耗 1 颗应用于未击败敌人的骰子。",
    },
];

/* ---------- 战术 ---------- */

export interface TgtTactic {
    no: number;
    name: string;
    text: string;
    kind: "heal2" | "rerollRecover" | "daze" | "ignoreEnemy";
}

export const TGT_TACTICS: TgtTactic[] = [
    {
        no: 1,
        name: "生命力强化",
        text: "【一次性】：在你的【生命】减少后，+2【生命】。",
        kind: "heal2",
    },
    {
        no: 2,
        name: "肾上腺素",
        text: "【一次性】：在应用骰子的环节开始时，重掷任意数量未应用的骰子。然后，归还或恢复至多 2 颗骰子。",
        kind: "rerollRecover",
    },
    {
        no: 3,
        name: "眩晕",
        text: "【一次性】：在承受伤害的环节开始时，将该环节 1 名敌人的【伤害】减至 0。",
        kind: "daze",
    },
    {
        no: 4,
        name: "抽筋断骨",
        text: "【一次性】：无视 1 名非头目敌人的效果直至当前冲突结束。",
        kind: "ignoreEnemy",
    },
];

/* ---------- 冲突牌 ---------- */

export type ConflictKind = "bloodshed" | "sport" | "opportunity";

export type TgtReward =
    | { kind: "none" }
    | { kind: "heal"; amount: number }
    | { kind: "attr"; amount: number }
    | { kind: "attrMin"; amount: number }
    | { kind: "influenceDiscard"; amount: number }
    | { kind: "tactic"; amount: number }
    | { kind: "recoverAll" }
    | { kind: "recoverUpTo"; amount: number }
    | { kind: "recoverGain"; amount: number }
    | { kind: "strategyGain"; amount: number }
    | { kind: "diceHint" }
    | { kind: "opportunityTop" }
    | { kind: "defeatTop"; target: ConflictKind };

export interface TgtConflictRule {
    noItem?: boolean;
    noReward?: boolean;
    banColors?: DieColor[];
    noHitApply?: boolean;
    /** 【暴击】不可应用于敌人（轻盾兵） */
    noCritApply?: boolean;
    mustTarget?: boolean;
    firstApplyPenalty?: number;
    otherTargetPenalty?: number;
    /** 「-1 生命 / -1 属性 / -1 骰子」这类选择的可用选项（卡面写死） */
    otherTargetDrain?: ("hp" | "strategy" | "recover")[];
    sameColorPenalty?: number;
    soloTarget?: boolean;
    noRewardIfFirst?: boolean;
    startHpOrItem?: boolean;
    lifeByMaxAttr?: boolean;
    consumeFirstRollHits?: boolean;
    damageCheck?: boolean;
    doubleRoll?: boolean;
    afterDiscardTop?: ConflictKind;
    noExtra?: boolean;
    /** 恢复环节不可恢复这些颜色（火山蛮灵） */
    noRecoverColors?: DieColor[];
    /** 被击败时若应用于它的骰子 ≤ 该值，则 -2【生命】（埃及女神） */
    beatenFewDicePenalty?: number;
    /** 【后续】撤回所有应用于它的骰子（格斗士） */
    withdrawApplied?: boolean;
}

export interface TgtConflict {
    no: number;
    name: string;
    kind: ConflictKind;
    life: number;
    damage: number;
    skulls: number;
    influence: number;
    text: string;
    reward?: TgtReward;
    rewardText?: string;
    item?: string;
    itemText?: string;
    rule?: TgtConflictRule;
}

export const TGT_CONFLICTS: TgtConflict[] = [
    /* ---------- 杀戮（红） ---------- */
    {
        no: 1,
        name: "獬弓",
        kind: "bloodshed",
        life: 4,
        damage: 3,
        skulls: 0,
        influence: 1,
        text: "【期间】：在承受伤害的环节之前，投掷任意 1 颗【黄色骰子】。若为未命中，则此敌人的【伤害】为 0。",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：加强至多 2 颗骰子，或招募 1 颗任意骰子",
        rule: { damageCheck: true },
    },
    {
        no: 2,
        name: "巨蛇",
        kind: "bloodshed",
        life: 2,
        damage: 1,
        skulls: 1,
        influence: 1,
        text: "【特殊】：每个【暴击】对竞争者造成 3 点伤害。【后续】：若你的【生命】在本次交战中减少了，则 -1【策略】或 -1【恢复】。",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：加强至多 2 颗骰子。若查哈克为恶敌，你还可以至多获得两个战术",
    },
    {
        no: 3,
        name: "维列斯",
        kind: "bloodshed",
        life: 1,
        damage: 3,
        skulls: 1,
        influence: 1,
        text: "【期间】：若有其他未击败的非头目敌人，则不可将骰子应用于此敌人。",
        reward: { kind: "heal", amount: 1 },
        rewardText: "【即时】：+1【生命】",
        rule: { soloTarget: true },
    },
    {
        no: 4,
        name: "火山蛮灵",
        kind: "bloodshed",
        life: 4,
        damage: 1,
        skulls: 0,
        influence: 2,
        text: "【后续】：不可在恢复骰子的环节中恢复【红色骰子】和【紫色骰子】。",
        reward: { kind: "defeatTop", target: "sport" },
        rewardText: "【即时】：任意属性 +1；弃置任意营地顶部 1 张竞技或杀戮卡并视其为已击败",
        rule: { noRecoverColors: ["red", "purple"] },
    },
    {
        no: 5,
        name: "加勒多尼亚的卡尔加库斯",
        kind: "bloodshed",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【期间】：每当 1 颗骰子应用于此敌人时，若已有相同颜色的骰子应用于他，则 -1【生命】。",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：招募至多 2 颗骰子",
        rule: { sameColorPenalty: 1 },
    },
    {
        no: 6,
        name: "骆驼骑士",
        kind: "bloodshed",
        life: 6,
        damage: 1,
        skulls: 1,
        influence: 2,
        text: "【期间】：每个应用骰子的环节结束时，若除此敌人外你还将骰子应用于其他敌人，则 -1【恢复】或 -1【策略】。",
        reward: { kind: "none" },
        rewardText: "持续攀登（【一次性】物品）：忽略 1 个灾祸",
        item: "持续攀登",
        itemText: "忽略 1 个灾祸。",
        rule: { otherTargetPenalty: 1, otherTargetDrain: ["recover", "strategy"] },
    },
    {
        no: 7,
        name: "挑衅者",
        kind: "bloodshed",
        life: 0,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【特殊】：此敌人的【敌人生命】为 1 + 你的最高属性值。【期间】：不可使用物品。",
        reward: { kind: "attrMin", amount: 1 },
        rewardText: "【即时】：将你的最低属性值 +1",
        rule: { lifeByMaxAttr: true, noItem: true },
    },
    {
        no: 8,
        name: "挑衅者",
        kind: "bloodshed",
        life: 0,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【特殊】：此敌人的【敌人生命】为 1 + 你的最高属性值。【期间】：不可使用物品。",
        reward: { kind: "attrMin", amount: 1 },
        rewardText: "【即时】：将你的最低属性值 +1",
        rule: { lifeByMaxAttr: true, noItem: true },
    },
    {
        no: 9,
        name: "火成岩人",
        kind: "bloodshed",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 2,
        text: "【后续】：弃置任意一个营地最顶部的杀戮敌人。",
        reward: { kind: "attrMin", amount: 1 },
        rewardText: "【即时】：将你的最低属性值 +1",
        rule: { afterDiscardTop: "bloodshed" },
    },
    {
        no: 10,
        name: "姆尔米洛",
        kind: "bloodshed",
        life: 1,
        damage: 3,
        skulls: 0,
        influence: 1,
        text: "【期间】：消耗在交战的第一个掷骰环节中投掷的所有【命中】。",
        reward: { kind: "recoverUpTo", amount: 5 },
        rewardText: "盾牌座【一次性】：恢复至多 5 颗骰子",
        item: "盾牌座",
        itemText: "恢复至多 5 颗骰子。",
        rule: { consumeFirstRollHits: true },
    },
    {
        no: 11,
        name: "网斗士",
        kind: "bloodshed",
        life: 2,
        damage: 1,
        skulls: 1,
        influence: 1,
        text: "【期间】：不可使用物品。",
        reward: { kind: "heal", amount: 1 },
        rewardText: "【即时】：+1【生命】，或获得 1 个战术",
        rule: { noItem: true },
    },
    {
        no: 12,
        name: "网斗士",
        kind: "bloodshed",
        life: 2,
        damage: 1,
        skulls: 1,
        influence: 1,
        text: "【期间】：不可使用物品。",
        reward: { kind: "heal", amount: 1 },
        rewardText: "【即时】：+1【生命】，或获得 1 个战术",
        rule: { noItem: true },
    },
    {
        no: 13,
        name: "轻盾兵",
        kind: "bloodshed",
        life: 2,
        damage: 2,
        skulls: 0,
        influence: 1,
        text: "【期间】：【暴击】不可应用于敌人。",
        reward: { kind: "none" },
        rewardText: "标枪【持续】：在策略阶段后，你可以削弱骰池中的 1 颗骰子，从而额外执行 1 个行动。",
        item: "标枪",
        itemText: "在策略阶段后，削弱骰池中的 1 颗骰子以额外执行 1 个行动。",
        rule: { noCritApply: true },
    },
    {
        no: 14,
        name: "亡灵先知",
        kind: "bloodshed",
        life: 4,
        damage: 2,
        skulls: 0,
        influence: 0,
        text: "【期间】：将一名激活的竞争者 -1【敌人生命】。",
        reward: { kind: "influenceDiscard", amount: 2 },
        rewardText:
            "【即时】：从【头目影响】牌堆顶部弃置至多 2 张卡牌，若普鲁托为恶敌，则再弃置至多 2 张",
    },
    {
        no: 15,
        name: "埃及女神麦尔特",
        kind: "bloodshed",
        life: 3,
        damage: 2,
        skulls: 0,
        influence: 2,
        text: "【后续】：若此敌人被击败且应用于她的骰子少于等于 4 颗，则 -2【生命】。",
        reward: { kind: "recoverGain", amount: 1 },
        rewardText: "【即时】：+1【恢复】",
        rule: { beatenFewDicePenalty: 4 },
    },
    {
        no: 16,
        name: "十字弩手",
        kind: "bloodshed",
        life: 2,
        damage: 3,
        skulls: 0,
        influence: 0,
        text: "",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：加强 1 颗骰子",
    },
    {
        no: 17,
        name: "十字弩手",
        kind: "bloodshed",
        life: 2,
        damage: 3,
        skulls: 0,
        influence: 0,
        text: "",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：加强 1 颗骰子",
    },
    {
        no: 18,
        name: "流星锤猎手",
        kind: "bloodshed",
        life: 2,
        damage: 1,
        skulls: 0,
        influence: 2,
        text: "【期间】：在交战的首个应用骰子环节结束时，若此敌人未被击败，则你的【生命】-1。",
        reward: { kind: "strategyGain", amount: 1 },
        rewardText: "【即时】：+1【策略】",
        rule: { firstApplyPenalty: 1 },
    },
    {
        no: 19,
        name: "鱼叉手",
        kind: "bloodshed",
        life: 2,
        damage: 1,
        skulls: 1,
        influence: 1,
        text: "【特殊】：交战开始时，-1【生命】或弃置 1 个物品。",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：加强至多 2 颗骰子和/或归还 1 颗骰子",
        rule: { startHpOrItem: true },
    },
    {
        no: 20,
        name: "穷奇",
        kind: "bloodshed",
        life: 3,
        damage: 2,
        skulls: 0,
        influence: 2,
        text: "【特殊】：若此敌人为本次交战首名激活的敌人，则它被击败时不提供奖励。",
        reward: { kind: "attr", amount: 1 },
        rewardText: "【即时】：将任意一种属性值 +1",
        rule: { noRewardIfFirst: true },
    },
    {
        no: 21,
        name: "阿哈尔普",
        kind: "bloodshed",
        life: 3,
        damage: 2,
        skulls: 0,
        influence: 1,
        text: "【特殊】：交战开始时，-1【生命】或弃置 1 个物品。",
        reward: { kind: "diceHint" },
        rewardText: "【即时】：加强至多 2 颗骰子，或招募 1 颗任意骰子",
        rule: { startHpOrItem: true },
    },
    {
        no: 22,
        name: "刺客",
        kind: "bloodshed",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 2,
        text: "【期间】：在交战的首个应用骰子环节结束时，若此敌人未被击败，则 -1【生命】。",
        reward: { kind: "attr", amount: 1 },
        rewardText: "【即时】：将任意一种属性值 +1",
        rule: { firstApplyPenalty: 1 },
    },

    /* ---------- 机遇（绿） ---------- */
    {
        no: 23,
        name: "血祭",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "你将要同时消耗 1 颗【红色骰子】和 1 颗【紫色骰子】时，废除而非消耗它们。",
        reward: { kind: "attr", amount: 2 },
        rewardText: "【即时】：将你的属性值总共 +2",
    },
    {
        no: 24,
        name: "难寻之敌",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "击败 1 名【敌人生命】为 3 及以上、且仅应用了黄色骰子的敌人。",
        reward: { kind: "none" },
        rewardText: "有所准备【一次性】：忽略 1 个灾祸",
        item: "有所准备",
        itemText: "忽略 1 个灾祸。",
    },
    {
        no: 25,
        name: "斩草除根",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "激活一个营地的竞争者前，耗尽该营地所有其他卡牌。",
        reward: { kind: "attr", amount: 2 },
        rewardText: "【即时】：将你的属性值总共 +2",
    },
    {
        no: 26,
        name: "强悍之敌",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "激活一名杀戮敌人时，将该敌人的【生命】翻倍并击败它。",
        reward: { kind: "none" },
        rewardText: "强健体魄【一次性】：忽略 1 名非头目敌人的 +随从",
        item: "强健体魄",
        itemText: "忽略 1 名非头目敌人所附带的 +随从。",
    },
    {
        no: 27,
        name: "上帝之酒",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "获得此机遇时，将其覆盖在你的英雄卡上，不占用物品槽位；此机遇移除之前你的英雄技能失效。此机遇在另一个机遇完成时随即完成并移除。",
        reward: { kind: "none" },
        rewardText:
            "智慧胜过力量【一次性】：忽略 1 个灾祸；若科莱穆斯为恶敌，你还可以获得至多 2 个战术",
        item: "智慧胜过力量",
        itemText: "忽略 1 个灾祸。",
    },
    {
        no: 28,
        name: "迷惑",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "你将要消耗 1 颗【紫色骰子】时，废除而非消耗该骰子。",
        reward: { kind: "none" },
        rewardText:
            "尖刺铠甲【一次性】：若一名非头目敌人会因 3 点伤害被击败，则对其造成 3 点伤害；若卡利俄佩为恶敌，造成 5 点而非 3 点",
        item: "尖刺铠甲",
        itemText: "若一名非头目敌人会因 3 点伤害被击败，则对其造成 3 点伤害。",
    },
    {
        no: 29,
        name: "倍增",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "1 名敌人获得 +2 随从，且你在该冲突中幸存。",
        reward: { kind: "influenceDiscard", amount: 2 },
        rewardText:
            "【即时】：从【头目影响】牌堆顶部弃置至多 2 张卡牌，若九头蛇为恶敌，则再弃置至多 2 张",
    },
    {
        no: 30,
        name: "一息尚存",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "以 1【生命】开始一场竞争者冲突并成功完成该冲突。",
        reward: { kind: "none" },
        rewardText: "吸血鬼之力【持续】：仅用绿骰和/或黄骰击败敌人时 +1【生命】",
        item: "吸血鬼之力",
        itemText: "每当你仅使用绿骰和/或黄骰击败 1 名敌人时，+1【生命】。",
    },
    {
        no: 31,
        name: "贪婪",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "将「【特殊】：每当一名敌人被击败时，所有未击败的敌人各 +2【生命】」加至一场竞争者冲突并完成它。",
        reward: { kind: "recoverAll" },
        rewardText:
            "本土意识【一次性】：恢复所有骰子，若伊察姆卡拜因为恶敌，你还可以再招募至多 2 颗骰子",
        item: "本土意识",
        itemText: "恢复所有骰子。",
    },
    {
        no: 32,
        name: "受操纵的战斗",
        kind: "opportunity",
        life: 0,
        damage: 0,
        skulls: 0,
        influence: 0,
        text: "在一场竞争者冲突开始时，-2【生命】。在此次生命扣减后不要使用「生命力强化」战术。",
        reward: { kind: "none" },
        rewardText: "受操纵的击打【一次性】：忽略 1 个灾祸",
        item: "受操纵的击打",
        itemText: "忽略 1 个灾祸。",
    },

    /* ---------- 竞技（蓝） ---------- */
    {
        no: 33,
        name: "格斗士",
        kind: "sport",
        life: 2,
        damage: 2,
        skulls: 0,
        influence: 0,
        text: "【后续】：撤回所有应用于此敌人的骰子。",
        reward: { kind: "none" },
        rewardText: "训练拳套【一次性】：使用另一个【一次性】物品时，弃置此物品作为替代",
        item: "训练拳套",
        itemText: "使用另一个【一次性】物品时，弃置此物品作为替代。",
        rule: { withdrawApplied: true },
    },
    {
        no: 34,
        name: "纳科姆",
        kind: "sport",
        life: 3,
        damage: 2,
        skulls: 1,
        influence: 1,
        text: "",
        reward: { kind: "none" },
        rewardText: "马克胡特【一次性】：把任意营地顶部的冲突卡移到另一个营地顶部",
        item: "马克胡特",
        itemText: "将一个任意营地顶部的冲突卡牌移动到另一个任意营地（包括已耗尽的营地）顶部。",
    },
    {
        no: 35,
        name: "纳科姆",
        kind: "sport",
        life: 3,
        damage: 2,
        skulls: 1,
        influence: 1,
        text: "",
        reward: { kind: "none" },
        rewardText: "马克胡特【一次性】：把任意营地顶部的冲突卡移到另一个营地顶部",
        item: "马克胡特",
        itemText: "将一个任意营地顶部的冲突卡牌移动到另一个任意营地（包括已耗尽的营地）顶部。",
    },
    {
        no: 36,
        name: "蜥蜴人",
        kind: "sport",
        life: 4,
        damage: 2,
        skulls: 1,
        influence: 1,
        text: "",
        reward: { kind: "none" },
        rewardText:
            "再生【持续】：在承受伤害的环节开始时，你可以撤回 1 颗骰子，从而忽略 1 名非头目敌人的【普通命中】",
        item: "再生",
        itemText: "承受伤害开始时，撤回 1 颗骰子以忽略 1 名非头目敌人的伤害。",
    },
    {
        no: 37,
        name: "铁甲骑兵",
        kind: "sport",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【期间】：在交战的第一个应用骰子环节结束时，若此敌人未被击败，则 -1【生命】。",
        reward: { kind: "opportunityTop" },
        rewardText: "【即时】：获得任意一个营地顶部的机遇卡（放入库存则忽略其【头目影响】）",
        rule: { firstApplyPenalty: 1 },
    },
    {
        no: 38,
        name: "铁甲骑兵",
        kind: "sport",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【期间】：在交战的第一个应用骰子环节结束时，若此敌人未被击败，则 -1【生命】。",
        reward: { kind: "opportunityTop" },
        rewardText: "【即时】：获得任意一个营地顶部的机遇卡（放入库存则忽略其【头目影响】）",
        rule: { firstApplyPenalty: 1 },
    },
    {
        no: 39,
        name: "火葬堆斗士",
        kind: "sport",
        life: 4,
        damage: 2,
        skulls: 0,
        influence: 0,
        text: "【特殊】：当前冲突不可加入额外敌人。",
        reward: { kind: "influenceDiscard", amount: 1 },
        rewardText: "【即时】：弃置【头目影响】牌堆顶部的卡牌",
        rule: { noExtra: true },
    },
    {
        no: 40,
        name: "火葬堆斗士",
        kind: "sport",
        life: 4,
        damage: 2,
        skulls: 0,
        influence: 0,
        text: "【特殊】：当前冲突不可加入额外敌人。",
        reward: { kind: "influenceDiscard", amount: 1 },
        rewardText: "【即时】：弃置【头目影响】牌堆顶部的卡牌",
        rule: { noExtra: true },
    },
    {
        no: 41,
        name: "熔岩之怒",
        kind: "sport",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 0,
        text: "",
        reward: { kind: "none" },
        rewardText:
            "石面【一次性】：承受伤害环节若你会受到 5 点及以上伤害，则忽略所有伤害",
        item: "石面",
        itemText: "在承受伤害的环节中，若你将受到 5 点及以上伤害，则忽略对你造成的所有伤害。",
    },
    {
        no: 42,
        name: "灯神",
        kind: "sport",
        life: 3,
        damage: 1,
        skulls: 0,
        influence: 0,
        text: "【后续】：若应用于此敌人的骰子超过 2 颗，则 -1【生命】。",
        reward: { kind: "none" },
        rewardText: "神灯【一次性】：观战时忽略头目的观战惩罚",
        item: "神灯",
        itemText: "观战时忽略头目的观战惩罚。",
    },
    {
        no: 43,
        name: "奇美拉",
        kind: "sport",
        life: 3,
        damage: 3,
        skulls: 0,
        influence: 0,
        text: "【期间】：在承受伤害的环节之前，投掷任意 1 颗【黄色骰子】。若为未命中，则此敌人的【伤害】为 0。",
        reward: { kind: "none" },
        rewardText: "邪恶之眼【一次性】：观战时忽略头目的观战惩罚",
        item: "邪恶之眼",
        itemText: "观战时忽略头目的观战惩罚。",
        rule: { damageCheck: true },
    },
    {
        no: 44,
        name: "流星斗士",
        kind: "sport",
        life: 2,
        damage: 2,
        skulls: 0,
        influence: 1,
        text: "【期间】：不可投入【红色骰子】和【紫色骰子】。",
        reward: { kind: "none" },
        rewardText:
            "流星锤【持续】：你可以从骰池中消耗 1 颗骰子，从而将 1 个未命中改为【普通命中】",
        item: "流星锤",
        itemText: "从骰池中消耗 1 颗骰子，从而将 1 个未命中结果改为命中。",
        rule: { banColors: ["red", "purple"] },
    },
    {
        no: 45,
        name: "巨灵",
        kind: "sport",
        life: 3,
        damage: 0,
        skulls: 2,
        influence: 0,
        text: "【期间】：不可获得奖励。",
        reward: { kind: "none" },
        rewardText: "粘土胸甲【一次性】：卡牌将被放入【头目影响】牌堆时，改为弃置它",
        item: "粘土胸甲",
        itemText:
            "当一张卡牌将被放置在【头目影响】牌堆上时，忽略其【头目影响】并弃置该卡牌。",
        rule: { noReward: true },
    },
    {
        no: 46,
        name: "复仇三女神",
        kind: "sport",
        life: 2,
        damage: 1,
        skulls: 1,
        influence: 1,
        text: "",
        reward: { kind: "tactic", amount: 1 },
        rewardText: "神之羽【一次性】：获得 1 个战术",
        item: "神之羽",
        itemText: "获得 1 个战术。",
    },
    {
        no: 47,
        name: "塔米拉卡姆的鲁哈尼",
        kind: "sport",
        life: 3,
        damage: 2,
        skulls: 0,
        influence: 1,
        text: "【期间】：在承受伤害的环节开始时，投掷训练场中最强的两颗骰子。若都为未命中则此敌人的【伤害】为 0；若都为命中则此敌人的【伤害】+2。",
        reward: { kind: "none" },
        rewardText: "刺盾【一次性】：恢复所有【蓝色骰子】",
        item: "刺盾",
        itemText: "恢复所有【蓝色骰子】。",
        rule: { doubleRoll: true },
    },
    {
        no: 48,
        name: "页岩潜伏者",
        kind: "sport",
        life: 4,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【后续】：弃置一个任意营地最顶部的竞技敌人。",
        reward: { kind: "none" },
        rewardText: "火山泥流【一次性】：激活中，移动到任意一个营地",
        item: "火山泥流",
        itemText: "在激活中，移动至任意一个营地。",
        rule: { afterDiscardTop: "sport" },
    },
    {
        no: 49,
        name: "页岩潜伏者",
        kind: "sport",
        life: 4,
        damage: 1,
        skulls: 0,
        influence: 1,
        text: "【后续】：弃置一个任意营地最顶部的竞技敌人。",
        reward: { kind: "none" },
        rewardText: "火山泥流【一次性】：激活中，移动到任意一个营地",
        item: "火山泥流",
        itemText: "在激活中，移动至任意一个营地。",
        rule: { afterDiscardTop: "sport" },
    },
    {
        no: 50,
        name: "古罗马斗士",
        kind: "sport",
        life: 3,
        damage: 1,
        skulls: 1,
        influence: 1,
        text: "【期间】：每个应用骰子的环节结束时，若除了此敌人外你还将骰子应用于其他敌人，则 -1【恢复】或 -1【策略】。",
        reward: { kind: "none" },
        rewardText: "罗马短剑【一次性】：将要撤回一颗骰子时，改为招募至多两颗",
        item: "罗马短剑",
        itemText: "你将要撤回一颗骰子时，转而招募至多两颗骰子。",
        rule: { otherTargetPenalty: 1, otherTargetDrain: ["recover", "strategy"] },
    },
    {
        no: 51,
        name: "御马射手",
        kind: "sport",
        life: 3,
        damage: 3,
        skulls: 0,
        influence: 1,
        text: "【特殊】：不可投入【红色骰子】和【紫色骰子】。",
        reward: { kind: "none" },
        rewardText: "短弓【一次性】：将 1 种颜色的所有已投入骰子的未命中改为【命中】",
        item: "短弓",
        itemText: "将 1 种颜色的所有已投入骰子中的未命中结果改为【命中】。",
        rule: { banColors: ["red", "purple"] },
    },
    {
        no: 52,
        name: "加加尔的芝诺",
        kind: "sport",
        life: 4,
        damage: 3,
        skulls: 0,
        influence: 2,
        text: "【特殊】：若此敌人为本次交战首名激活的敌人，则他被击败时不提供奖励。",
        reward: { kind: "tactic", amount: 4 },
        rewardText: "【即时】：获得至多 4 个战术",
        rule: { noRewardIfFirst: true },
    },
    {
        no: 53,
        name: "战争先知",
        kind: "sport",
        life: 2,
        damage: 2,
        skulls: 0,
        influence: 0,
        text: "【特殊】：交战开始时，-1【生命】或弃置 1 个物品。",
        reward: { kind: "influenceDiscard", amount: 1 },
        rewardText: "【即时】：弃置【头目影响】牌堆顶部的卡牌",
        rule: { startHpOrItem: true },
    },
    {
        no: 54,
        name: "战争先知",
        kind: "sport",
        life: 2,
        damage: 2,
        skulls: 0,
        influence: 0,
        text: "【特殊】：交战开始时，-1【生命】或弃置 1 个物品。",
        reward: { kind: "influenceDiscard", amount: 1 },
        rewardText: "【即时】：弃置【头目影响】牌堆顶部的卡牌",
        rule: { startHpOrItem: true },
    },
];

export function getTgtHero(no: number) {
    return TGT_HEROES.find((item) => item.no === no) ?? TGT_HEROES[0]!;
}

export function getTgtPrimus(no: number) {
    return TGT_PRIMUS.find((item) => item.no === no) ?? TGT_PRIMUS[0]!;
}

export function getTgtScion(no: number) {
    return TGT_SCIONS.find((item) => item.no === no) ?? TGT_SCIONS[0]!;
}

export function getConflict(no: number) {
    return TGT_CONFLICTS.find((item) => item.no === no);
}

export function conflictKindLabel(kind: ConflictKind) {
    if (kind === "bloodshed") return "杀戮";
    if (kind === "sport") return "竞技";
    return "机遇";
}
