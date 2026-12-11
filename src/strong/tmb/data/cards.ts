/** 《20 强: 骸骨险境》卡牌数据（卡面见 /20strong/ToManyBones）
 *
 * 术语（与卡面一致）：
 * - 【特殊】★ / 【期间】Ψ / 【后续】» 是敌人效果触发的时机
 * - 【即时】✦ / 【持续】∞ / 【一次性】▼ 是奖励与物品的类型
 * - 【生命】❤ / 【策略】■ / 【恢复】▼ 是你的三种属性
 * - 【敌人生命】(红滴/黑滴) / 【敌人伤害】(星) 是敌人的两个数值
 * - 【普通命中】(✦ 骰面) / 【暴击】(带环的骰面) 是骰子的命中类型
 */

import type { DieColor } from "../../core/types";

export type TmbType =
    | "深海生物"
    | "机械"
    | "哥布林"
    | "鳞族"
    | "类人"
    | "沼泽生物"
    | "兽人"
    | "野兽"
    | "巨魔";

/** 敌人（1Pt / 5Pt 两堆，以及藤壶终局的触手） */
export interface TmbEnemy {
    no: number;
    name: string;
    pt: 1 | 5;
    life: number;
    damage: number;
    type: TmbType;
    /** 效果文字（已带【特殊】/【期间】/【后续】前缀） */
    effect?: string;
    /** 击败奖励（已带【即时】/【持续】/【一次性】前缀） */
    reward?: string;
    /** 奖励是物品 */
    item?: boolean;
}

/** 独裁者（a = 设置面，b = 效果面） */
export interface TmbDictator {
    no: number;
    name: string;
    life: number;
    damage: number;
    type: string;
    /** 最小天数：日期计数器达到该值时，当天必须开战 */
    minDays: number;
    effect: string;
    setup: string;
}

export interface TmbHero {
    no: number;
    name: string;
    hp: number;
    strategy: number;
    recover: number;
    talent: string;
    talentText: string;
    /** 强化天赋面的天赋 */
    enhancedTalent?: string;
    enhancedTalentText?: string;
    backup: string;
    backupText: string;
    /** 强化面加成 */
    bonus?: string;
    /** 备用计划的 4 个骰槽颜色（卡面固定） */
    slots: DieColor[];
}

export type EncounterKind = "dictator" | "morno" | "unlock" | "tentacle";

export interface TmbEncounter {
    no: number;
    name: string;
    kind: EncounterKind;
    text: string;
    /** 独裁者遭遇的战斗序列修正 */
    modifier?: string;
    /** 战斗序列 Pt 修正 */
    ptDelta?: number;
    /** 额外激活的 5Pt / 1Pt 敌人数量 */
    extraFive?: number;
    extraOne?: number;
    /** 本次战斗禁止投入的颜色 */
    banColors?: DieColor[];
    /** 禁投只作用于本场战斗的首场交战 */
    banFirstCombat?: boolean;
    /** 解锁遭遇的骰槽颜色（按卡面顺序，可重复） */
    slotColors?: DieColor[];
    /** 解锁遭遇需要的骰子数 */
    need?: number;
    /** 莫尔诺遭遇：若被侦查的惩罚（2 = 消耗骰子，1 = 废除骰子或 -1 生命） */
    scoutPenalty?: "lose1OrAbolish" | "spendTwoOrAbolish";
}

const ART_DIR = "/20strong/ToManyBones";

export function enemyImage(e: TmbEnemy) {
    return `${ART_DIR}/enemy-${e.pt}pt-${e.no}.webp`;
}

export function dictatorImage(no: number, face: "a" | "b" = "a") {
    return `${ART_DIR}/dictator-${no}${face}.webp`;
}

export function heroImage(no: number) {
    return `${ART_DIR}/hero-${no}.webp`;
}

export function enhancedHeroImage(no: number) {
    return `${ART_DIR}/hero-enhanced-${no}.webp`;
}

export function encounterImage(no: number) {
    return `${ART_DIR}/encounter-${no}.webp`;
}

export function dictatorEncounterImage(no: number) {
    return `${ART_DIR}/dictator-encounter-${no}.webp`;
}

export function contingencyImage(no: number) {
    return `${ART_DIR}/contingency-${no}.webp`;
}

const ENCOUNTER_KIND_CN: Record<EncounterKind, string> = {
    dictator: "独裁者遭遇",
    morno: "莫尔诺遭遇",
    unlock: "解锁遭遇",
    tentacle: "触手",
};

export function encounterKindLabel(kind: EncounterKind) {
    return ENCOUNTER_KIND_CN[kind];
}

/**
 * 遭遇卡美术：`dictator-encounter-*` 是正面（骰槽要求 / 遭遇内容），
 * `encounter-*` 是背面（解锁遭遇的物品面、独裁者遭遇的触手面）。
 */
export function encounterImageOf(card: { kind: EncounterKind; no: number }) {
    if (card.kind === "tentacle") return encounterImage(card.no);
    // 解锁遭遇在牌堆里 / 未解锁时显示正面
    return dictatorEncounterImage(card.no);
}

/** 解锁遭遇：未解锁显示正面，解锁后翻到背面的物品面 */
export function unlockEncounterImage(no: number, unlocked: boolean) {
    return unlocked ? encounterImage(no) : dictatorEncounterImage(no);
}

/** 4 名独裁者；minDays 以卡面「最小天数」为准 */
export const DICTATORS: TmbDictator[] = [
    {
        no: 1,
        name: "藤壶",
        life: 8,
        damage: 2,
        type: "深海生物",
        minDays: 8,
        effect:
            "【期间】命中不可应用于藤壶，直至你击败藤壶所有的触手。【特殊】每场交战开始时，若藤壶为唯一激活的敌人，则执行下列选项之一共 3 次：弃置 1 个物品 / 将任意一种属性 -1。",
        setup:
            "终局设置：把仍在遭遇牌堆中的独裁者遭遇全部翻至「触手」面朝上，与藤壶一起放入激活区（这些触手属于非独裁者敌人）。",
    },
    {
        no: 2,
        name: "辛德",
        life: 10,
        damage: 3,
        type: "沼泽生物",
        minDays: 10,
        effect:
            "每个应用骰子的环节结束时，将任意一种属性 -2（若【策略】或【恢复】无法减少 2，则不能选择它们）。任何时候你可以将骰子的数值减少 1，以将任意一种属性 +1。",
        setup:
            "终局设置：计算仍在遭遇牌堆中的独裁者遭遇数量，把筹码设置为 8 减去该数值（不再用作日期计数器）。激活辛德、牌堆中的 1 名 5Pt 敌人和 1 名 1Pt 敌人。",
    },
    {
        no: 3,
        name: "尼姆",
        life: 9,
        damage: 2,
        type: "巨魔",
        minDays: 9,
        effect:
            "消耗骰子的环节中，不消耗应用于尼姆的命中骰子。每场交战开始时，从骰池投掷 1 颗骰子并消耗它；若为未命中，则该场交战你能投入的骰子上限等于你的【策略】。",
        setup:
            "终局设置：计算仍在遭遇牌堆中的独裁者遭遇数量，每有 1 张剩余则尼姆 +2【敌人生命】。把筹码设置为尼姆的新生命值（不再用作日期计数器）。激活尼姆和牌堆中的 1 名 5Pt 敌人。",
    },
    {
        no: 4,
        name: "氧化",
        life: 8,
        damage: 3,
        type: "机械",
        minDays: 11,
        effect:
            "【期间】氧化的技能如下：电触：每场交战至多投入 5 颗骰子。电掣：每个应用环节至多将 2 颗骰子应用于氧化。电击：每个掷骰环节结束时废除你最强的未应用骰子。自我修复：每个掷骰环节中每投出 1 个未命中，就把 1 个已投入的命中改为未命中。生物技术：战斗开始时激活牌堆中的 1 名 5Pt 和 1 名 1Pt 敌人。",
        setup:
            "终局设置：计算仍在遭遇牌堆中的独裁者遭遇数量。战斗开始时从骰池中消耗等量骰子，然后激活氧化并选择本次战斗启用的技能（数量为上述数值，至少 1 项、至多 5 项）。",
    },
];

export const HEROES: TmbHero[] = [
    {
        no: 1,
        name: "达兹特",
        hp: 1,
        strategy: 3,
        recover: 2,
        talent: "阿尔法狼",
        talentText:
            "承受伤害环节中，若有 2 名及以上激活的敌人（即使已被击败），则你承受的伤害减少 1。",
        enhancedTalent: "恐狼",
        enhancedTalentText:
            "在承受伤害的环节中，若有 2 名及以上激活的敌人（即使已被击败），则将你承受的伤害减少 1；或在承受伤害后，若与你所受伤害等量的伤害将击败 1 名敌人，则对其造成该等量伤害。",
        backup: "影袭者",
        backupText: "激活中，将战斗序列 +1 或敌人 Pt -1。",
        bonus: "策略 +1 / 恢复 +1",
        slots: ["purple", "blue", "green", "yellow"],
    },
    {
        no: 2,
        name: "费格慕特",
        hp: 2,
        strategy: 2,
        recover: 2,
        talent: "时间巧手",
        talentText: "清理环节进行侦查时，可侦查至多 3 次。",
        enhancedTalent: "时间领主",
        enhancedTalentText:
            "忽略侦查莫尔诺遭遇的惩罚。你在清理环节进行侦查时，可侦查至多 3 次。",
        backup: "时间跳跃",
        backupText: "一场交战开始时，忽略该场交战中 1 名敌人的【特殊】或【后续】效果。",
        bonus: "策略 +1 / 恢复 +1",
        slots: ["purple", "blue", "green", "yellow"],
    },
    {
        no: 3,
        name: "盖斯特",
        hp: 2,
        strategy: 1,
        recover: 3,
        talent: "抓取",
        talentText:
            "每场战斗开始时，你可以将激活区中的 1 名 1Pt 敌人与 1Pt 牌堆顶部卡牌互换。",
        enhancedTalent: "索取",
        enhancedTalentText:
            "每场战斗开始时，你可以将激活区中的一名 5Pt/1Pt 敌人与一个对应敌人牌堆的顶部卡牌互换。",
        backup: "蒸汽机器人",
        backupText: "你将要获得 1 个【即时】奖励时，放弃该奖励并 +1【生命】。",
        bonus: "策略 +1 / 恢复 +1",
        slots: ["purple", "blue", "green", "yellow"],
    },
    {
        no: 4,
        name: "纳格特",
        hp: 2,
        strategy: 3,
        recover: 1,
        talent: "寻宝者",
        talentText: "你可以将【即时】奖励视为【一次性】物品，留在库存中直至使用。",
        enhancedTalent: "猎宝者",
        enhancedTalentText:
            "你的库存中可以放置 2 物品。你可以将【即时】奖励视为【一次性】物品，将它们留在库存中直至你使用它们。",
        backup: "长剑",
        backupText:
            "投入骰子环节中，取消应用 1 颗已击败敌人上的骰子（与其他未应用骰子放在一起）。",
        bonus: "策略 +1 / 恢复 +1",
        slots: ["purple", "blue", "green", "yellow"],
    },
    {
        no: 5,
        name: "帕奇斯",
        hp: 2,
        strategy: 2,
        recover: 1,
        talent: "回复",
        talentText:
            "每场战斗开始时 +1【生命】。若你的【生命】在承受伤害环节中减少了，你可以恢复你最弱的骰子。",
        enhancedTalent: "大回复",
        enhancedTalentText:
            "每场战斗开始时，+1【生命】并恢复 1 颗骰子。若你的【生命】在承受伤害的环节中减少了，你可以恢复你最弱的骰子。",
        backup: "E 细胞",
        backupText:
            "应用骰子环节中，找出所有与你为使用备用计划技能而消耗的骰子同色的未应用骰子，将其中的【普通命中】改为【暴击】。",
        bonus: "策略 +1 / 恢复 +1",
        slots: ["purple", "blue", "green", "yellow"],
    },
];

/** 1Pt 敌人堆 */
export const ENEMIES_1PT: TmbEnemy[] = [
    { no: 1, name: "暗涌追踪者", pt: 1, life: 1, damage: 2, type: "深海生物", effect: "【特殊】：跳过恢复骰子环节。", reward: "【即时】：将 1 颗已废除的骰子放回骰池。" },
    { no: 2, name: "G-800", pt: 1, life: 3, damage: 2, type: "机械", effect: "【特殊】：承受伤害环节结束时，若此敌人已被击败但还有未击败的敌人，则它变为未击败。", reward: "故障机械 — 【一次性】：获得一个【即时】时，再次获得该效果。", item: true },
    { no: 3, name: "哥布林广播员", pt: 1, life: 1, damage: 1, type: "哥布林", effect: "【特殊】：战斗开始时，若牌堆顶部有 5Pt【哥布林】敌人则激活它，否则从牌堆激活 1 名 1Pt 敌人。", reward: "【即时】：侦查。" },
    { no: 4, name: "幼龙", pt: 1, life: 2, damage: 1, type: "鳞族", effect: "【期间】：战斗的首场交战结束时，-1【策略】。", reward: "【即时】：恢复 1 颗骰子。" },
    { no: 5, name: "暗涌诱捕者", pt: 1, life: 2, damage: 1, type: "深海生物", effect: "【特殊】：每场交战的首个掷骰环节中，废除 1 颗已投掷的骰子。", reward: "【即时】：+1【恢复】。" },
    { no: 6, name: "粪狗头人", pt: 1, life: 3, damage: 1, type: "类人", effect: "【期间】：每种颜色的骰子仅能应用至多 1 颗至【类人】和【鳞族】敌人。", reward: "【即时】：+1【策略】。" },
    { no: 7, name: "哥布林破坏者", pt: 1, life: 2, damage: 1, type: "哥布林", effect: "【后续】：若有未应用的命中，或应用于 1 名敌人的命中数量超过该敌人的生命值，则 -1【生命】。", reward: "【即时】：将 1 颗已废除的骰子放回骰池。" },
    { no: 8, name: "沼泽呱呱", pt: 1, life: 1, damage: 1, type: "沼泽生物", effect: "【期间】：你每次使用备用计划时，-1【生命】。", reward: "【即时】：往备用计划槽放入 1 颗已消耗的骰子。" },
    { no: 9, name: "迷你龙", pt: 1, life: 3, damage: 1, type: "鳞族", effect: "【期间】：战斗的首场交战结束时，-1【策略】。", reward: "低质龙脂【一次性】：恢复至多 2 颗骰子。", item: true },
    { no: 10, name: "哥布林投弹手", pt: 1, life: 2, damage: 1, type: "哥布林", effect: "【后续】：若激活区有未命中骰子，则废除其中 1 颗。", reward: "【即时】：恢复 1 颗骰子。" },
    { no: 11, name: "原型憎恶", pt: 1, life: 3, damage: 1, type: "机械", effect: "【后续】：激活区中每有 1 个未命中结果，则 -1【生命】。", reward: "【即时】：+1【策略】。" },
    { no: 12, name: "海藻怪", pt: 1, life: 2, damage: 1, type: "深海生物", effect: "【特殊】：跳过恢复骰子环节。", reward: "海藻飘带 — 【一次性】：在一个后续效果环节中，忽略该环节 1 名敌人的【后续】。", item: true },
    { no: 13, name: "粘土巨像", pt: 1, life: 2, damage: 1, type: "沼泽生物", effect: "【后续】：废除所有应用于此敌人的骰子。", reward: "【即时】：+1【恢复】。" },
    { no: 14, name: "兽人博士", pt: 1, life: 2, damage: 1, type: "兽人", effect: "【期间】：每有 1 名其他面朝上的【兽人】，则此敌人获得 +1【敌人伤害】。", reward: "【即时】：侦查。" },
    { no: 15, name: "机械北极熊", pt: 1, life: 2, damage: 2, type: "机械", effect: "【期间】：每个掷骰环节计算未命中数量，拿取等量（至多所有）未应用的命中并重掷。", reward: "【即时】：恢复至多 2 颗骰子。" },
    { no: 16, name: "狗头人学徒", pt: 1, life: 3, damage: 1, type: "鳞族", effect: "【期间】：每种颜色的骰子仅能应用至多 1 颗至此敌人。", reward: "听觉传感器 — 【一次性】：往备用计划槽放入 1 颗已废除或已消耗的骰子。", item: true },
    { no: 17, name: "逃脱的实验品", pt: 1, life: 2, damage: 1, type: "类人", effect: "【特殊】：每场交战开始时，从备用计划中消耗 1 颗骰子。", reward: "【即时】：往备用计划槽放入 1 颗已废除的骰子。" },
    { no: 18, name: "怨恨幼崽", pt: 1, life: 3, damage: 1, type: "野兽", effect: "【期间】：每场交战的首个应用骰子环节结束时，-1【生命】。", reward: "【即时】：+1【策略】。" },
    { no: 19, name: "逃跑兽人", pt: 1, life: 2, damage: 1, type: "兽人", effect: "【特殊】：每场交战开始时，若没有其他面朝上的【兽人】，则从牌堆激活 1 名 1Pt 敌人或 -1【生命】。", reward: "【即时】：+1【生命】。" },
    { no: 20, name: "穴居疾行者", pt: 1, life: 2, damage: 2, type: "类人", effect: "【特殊】：每场交战开始时，若有其他面朝上的【类人】，则 -1【恢复】。", reward: "【即时】：恢复 1 颗骰子。" },
    { no: 21, name: "豹鱼", pt: 1, life: 2, damage: 2, type: "深海生物", effect: "【期间】：【普通命中】不可应用于此敌人。", reward: "高级鱼竿 — 【一次性】：侦查至多 X 次（X 等于天数）。", item: true },
    { no: 22, name: "咕噜兽人", pt: 1, life: 2, damage: 2, type: "兽人", effect: "【期间】：每有 1 名其他面朝上的【兽人】，此敌人 +1【敌人伤害】。", reward: "【即时】：+1【生命】。" },
    { no: 23, name: "改良农用设备", pt: 1, life: 3, damage: 1, type: "机械", effect: "【期间】：每个掷骰环节中，每投出 1 个未命中，就把 1 个未应用的命中改为未命中。", reward: "【即时】：将 1 颗已废除的骰子放回骰池。" },
    { no: 24, name: "胆怯的食土者", pt: 1, life: 4, damage: 0, type: "野兽", effect: "【特殊】：若此敌人不是本场战斗击败的首名敌人，则弃置它并从骰池废除 1 颗骰子。", reward: "胃酸 — 【一次性】：解锁你库存中的 1 个解锁遭遇。", item: true },
    { no: 25, name: "巨魔隐士", pt: 1, life: 4, damage: 2, type: "巨魔", effect: "【特殊】：战斗开始时，其他任意 1 名激活敌人 -2【敌人生命】（至多减至 1）。", reward: "【即时】：恢复 1 颗骰子。" },
    { no: 26, name: "微醺巨魔", pt: 1, life: 3, damage: 1, type: "巨魔", effect: "【期间】：每个掷骰环节中，若投出至少 1 个未命中，则可把 1 个未应用命中改为未命中，或把 1 颗应用于未击败敌人的骰子归还骰池。", reward: "【即时】：侦查。" },
    { no: 27, name: "邪恶蘑菇", pt: 1, life: 2, damage: 1, type: "沼泽生物", effect: "【期间】：你每往备用计划槽放入 1 颗骰子，则 -1【生命】。", reward: "【即时】：往备用计划槽放入 1 颗已消耗的骰子。" },
    { no: 28, name: "枭熊幼崽", pt: 1, life: 2, damage: 1, type: "野兽", effect: "【期间】：每有 1 名其他面朝上的【野兽】，此敌人 +1【敌人生命】；枭熊幼崽的【敌人伤害】等于面朝上敌人中最高的【敌人伤害】。", reward: "【即时】：往备用计划槽放入至多 2 颗已消耗的骰子。" },
    { no: 29, name: "顽皮巨魔", pt: 1, life: 4, damage: 1, type: "巨魔", reward: "【即时】：侦查。" },
];

/** 5Pt 敌人堆 */
export const ENEMIES_5PT: TmbEnemy[] = [
    { no: 1, name: "兽人巫师", pt: 5, life: 4, damage: 2, type: "兽人", effect: "【期间】：每有 1 名其他面朝上的【兽人】，则此敌人获得 +2【敌人伤害】；若没有其他面朝上的【兽人】，则此敌人转而获得 +2【敌人生命】。", reward: "【即时】：+1【恢复】。" },
    { no: 2, name: "巨魔学者", pt: 5, life: 5, damage: 2, type: "巨魔", effect: "【期间】：骰子不可应用于其他敌人。", reward: "分泌除臭剂 — 【一次性】：若一名敌人会因 1 点伤害被击败，则对其造成 1 点伤害。", item: true },
    { no: 3, name: "恐狼", pt: 5, life: 5, damage: 2, type: "野兽", effect: "【期间】：每场交战的首个应用骰子环节结束时，-2【生命】。", reward: "乌木之魂 — 【一次性】：忽略 1 名非独裁者敌人的效果直至本场交战结束。", item: true },
    { no: 4, name: "手足缝合者", pt: 5, life: 4, damage: 2, type: "类人", effect: "【特殊】：每场交战开始时，若有其他面朝上的【类人】，则 -1【恢复】。", reward: "【即时】：+1【恢复】。" },
    { no: 5, name: "毁灭实验", pt: 5, life: 4, damage: 2, type: "类人", effect: "【特殊】：每场交战开始时，消耗放在备用计划中的所有骰子。", reward: "恶性循环 — 【持续】：备用计划扩展 4 - 立即击败并弃置 1 名非独裁者敌人。", item: true },
    { no: 6, name: "巨魔酿酒师", pt: 5, life: 8, damage: 3, type: "巨魔", reward: "巨魔佳酿 — 【持续】：备用计划扩展 2 - 承受伤害环节中将伤害减少 1。", item: true },
    { no: 7, name: "哥布林发明家", pt: 5, life: 4, damage: 2, type: "哥布林", effect: "【特殊】：每场交战开始时，从骰池投掷并消耗 1 颗骰子，若未命中则 -1【生命】。【后续】：若激活区有未命中骰子，则废除其中 1 颗。", reward: "【即时】：+1【策略】或 +1【恢复】。" },
    { no: 8, name: "嗔怒的兽人", pt: 5, life: 3, damage: 2, type: "兽人", effect: "【期间】：每有 1 名其他面朝上的【兽人】，此敌人 +1【敌人伤害】；若没有其他面朝上的【兽人】，则改为 +1【敌人生命】。", reward: "红牛头 — 【持续】：备用计划扩展 4 - 恢复至多 8 颗骰子（不含备用计划中的已消耗骰子）。", item: true },
    { no: 9, name: "狗头人精英", pt: 5, life: 4, damage: 3, type: "鳞族", effect: "【期间】：每种颜色的骰子仅能应用至多 1 颗至此敌人。", reward: "强化盾牌 — 【一次性】：一场交战的承受伤害环节中，忽略对你造成的所有伤害。", item: true },
    { no: 10, name: "岩石巨像", pt: 5, life: 3, damage: 3, type: "沼泽生物", effect: "【后续】：废除所有应用于此敌人的骰子。", reward: "特瓦伦宝石 — 【一次性】：恢复 1 种颜色的所有已消耗骰子。", item: true },
    { no: 11, name: "迷你良工者", pt: 5, life: 3, damage: 2, type: "野兽", effect: "【期间】：只有在所有其他非独裁者敌人被击败后，才能将骰子应用于此敌人。", reward: "香蕉薰 — 【一次性】：承受伤害环节前，若一名未击败敌人被应用的伤害足以击败另一名敌人，则把该伤害应用于后者（后者仍对你造成伤害）。", item: true },
    { no: 12, name: "哥布林工兵", pt: 5, life: 4, damage: 2, type: "哥布林", effect: "【特殊】：战斗开始时，若牌堆顶部有 5Pt 的【哥布林】敌人则激活它，否则从牌堆激活 1 名 1Pt 敌人。【后续】：若激活区有未命中骰子，则废除其中 1 颗。", reward: "【即时】：+2【生命】。" },
    { no: 13, name: "巨蝎", pt: 5, life: 4, damage: 2, type: "沼泽生物", effect: "【期间】：你每次使用备用计划时，-2【生命】。", reward: "毒刺脏辫 — 【持续】：备用计划扩展 3 - 将至多 2 颗已废除的骰子放回骰池。", item: true },
    { no: 14, name: "狗头人中尉", pt: 5, life: 4, damage: 2, type: "鳞族", effect: "【特殊】：每场交战结束时，若你已击败此敌人而未击败其余所有敌人，则 -1【生命】。", reward: "【即时】：+1【策略】。" },
];

/** 8 张独裁者遭遇（与牌背「触手」面成对） */
export const DICTATOR_ENCOUNTERS: TmbEncounter[] = [
    { no: 1, name: "在此相遇，皆是意外！", kind: "dictator", extraFive: 1, modifier: "敌人 Pt，增加 1 名 5Pt 敌人。", text: "战斗序列：敌人 Pt，增加 1 名 5Pt 敌人。" },
    { no: 2, name: "打得一拳开，免得百拳来", kind: "dictator", ptDelta: 2, modifier: "敌人 Pt +2。", text: "战斗序列：敌人 Pt +2。" },
    { no: 3, name: "我想我们搞错了", kind: "dictator", text: "战斗序列：1 名随机的未使用独裁者。忽略独裁者卡牌上所有的文本。此战斗不视为与独裁者对峙。" },
    { no: 4, name: "真是铜墙铁壁呀！", kind: "dictator", text: "战斗序列：敌人 Pt。战斗开始时，选择【敌人生命】最高的敌人（若有并列最高则任选 1 名）。该敌人 +4【敌人生命】。" },
    { no: 5, name: "炼狱之苦？在这种形势下？！", kind: "dictator", banColors: ["red", "purple"], text: "战斗序列：敌人 Pt。红和紫不可投入于本次战斗。" },
    { no: 6, name: "传奇半身人", kind: "dictator", banColors: ["red", "purple", "blue"], banFirstCombat: true, text: "战斗序列：敌人 Pt。在本次战斗的首场交战中，不可投入红、紫和蓝。" },
    { no: 7, name: "有备用计划的备用计划吗？", kind: "dictator", ptDelta: 1, text: "战斗序列：敌人 Pt +1。战斗开始时，消耗你备用计划中所有的骰子。" },
    { no: 8, name: "和大恶棍说拜拜", kind: "dictator", text: "战斗序列：敌人 Pt。战斗开始时，选择【敌人生命】最高的敌人（若有并列最高则任选 1 名）。在消耗骰子的环节中，废除所有应用于此敌人的【暴击】。" },
];

export const MORNO_ENCOUNTERS: TmbEncounter[] = [
    { no: 13, name: "费尽心力的谈话", kind: "morno", extraOne: 1, scoutPenalty: "lose1OrAbolish", text: "选项 1：战斗序列：敌人 Pt，增加 1 名 1Pt 敌人。选项 2：消耗你备用计划中所有的骰子（至少为 1 颗）。然后，恢复至多 2 颗骰子。若被侦查：废除 1 颗骰子或 -1【生命】。" },
    { no: 14, name: "山寨乌木制品", kind: "morno", extraOne: 1, scoutPenalty: "lose1OrAbolish", text: "选项 1：战斗序列：敌人 Pt，增加 1 名 1Pt 敌人。选项 2：弃置 1 个物品。然后，进行侦查。若被侦查：废除 1 颗骰子或 -1【生命】。" },
    { no: 15, name: "危险的飞镖", kind: "morno", extraOne: 1, scoutPenalty: "spendTwoOrAbolish", text: "选项 1：战斗序列：敌人 Pt，增加 1 名 1Pt 敌人。选项 2：从你的骰池中投掷任意数量的骰子，尝试投出大于「6 -【策略】」的伤害值。若成功，则 +1【策略】；若失败，则 -1【生命】。你可以将未命中结果放入你的备用计划中。消耗所有其他已投掷的骰子。若被侦查：从你的骰池中消耗 2 颗骰子，或废除 1 颗骰子。" },
    { no: 16, name: "制图师的噩梦", kind: "morno", extraOne: 1, scoutPenalty: "spendTwoOrAbolish", text: "选项 1：战斗序列：敌人 Pt，增加 1 名 1Pt 敌人。选项 2：随机选择 1 张已弃置的独裁者遭遇卡牌并将其放在独裁者遭遇牌堆底部。然后，+1【恢复】。若被侦查：从你的骰池中消耗 2 颗骰子，或废除 1 颗骰子。" },
];

export const UNLOCK_ENCOUNTERS: TmbEncounter[] = [
    { no: 9, name: "小型盔甲", kind: "unlock", need: 3, slotColors: ["red", "purple", "blue"], text: "【持续】：任何时候你将要减少【生命】时，你可以用减少【恢复】和/或【策略】来替代（可以替代部分或所有要减少的【生命】）。" },
    { no: 10, name: "闪电手杖", kind: "unlock", need: 3, slotColors: ["purple", "yellow", "yellow"], text: "【持续】：你可以从你的骰池中消耗 1 颗骰子，从而将该骰子对应颜色的所有激活的未命中结果改为【普通命中】。" },
    { no: 11, name: "可回收物品", kind: "unlock", need: 3, slotColors: ["green", "green", "green"], text: "【一次性】：你使用一个其他【一次性】物品时，弃置此物品作为替代。" },
    { no: 12, name: "小型观测镜", kind: "unlock", need: 2, slotColors: ["blue", "blue"], text: "【持续】：备用计划扩展 1 - 侦查。若你侦查了一场莫尔诺遭遇，则不触发惩罚。" },
];

/**
 * 触手面：8 张独裁者遭遇卡的背面（encounter-1~8）。
 * 只在「藤壶」的终局设置里出现，属于非独裁者敌人。
 */
export const TENTACLE_ENCOUNTERS: TmbEnemy[] = [
    { no: 1, name: "触手 1", pt: 1, life: 2, damage: 3, type: "深海生物", effect: "【期间】：每场交战仅能投入至多 4 颗骰子。" },
    { no: 2, name: "触手 2", pt: 1, life: 4, damage: 2, type: "深海生物", effect: "【期间】：你每次使用你的备用计划时，-1【生命】。" },
    { no: 3, name: "触手 3", pt: 1, life: 3, damage: 2, type: "深海生物", effect: "【期间】：在每个掷骰环节中，废除 1 颗已投掷的骰子。" },
    { no: 4, name: "触手 4", pt: 1, life: 2, damage: 1, type: "深海生物", effect: "【期间】：在承受伤害环节后，此敌人被击败。" },
    { no: 5, name: "触手 5", pt: 1, life: 2, damage: 1, type: "深海生物", effect: "【期间】：所有【深海生物】的【敌人伤害】+1。" },
    { no: 6, name: "触手 6", pt: 1, life: 1, damage: 1, type: "深海生物" },
    { no: 7, name: "触手 7", pt: 1, life: 2, damage: 2, type: "深海生物", effect: "【期间】：【普通命中】不可应用于敌人。" },
    { no: 8, name: "触手 8", pt: 1, life: 3, damage: 2, type: "深海生物", effect: "【期间】：骰子不可应用于除此敌人之外的其他敌人。" },
];

/**
 * 遭遇堆：等级 1 共 12 张（4 独裁者遭遇 + 4 莫尔诺 + 4 解锁）。
 * 牌池只有 8 张独裁者遭遇，等级 1 时随机移出 4 张；之后每升 1 级少移 1 张。
 */
export function buildEncounterDeck(level = 1): TmbEncounter[] {
    const keep = Math.max(0, Math.min(8, 4 + (level - 1)));
    const pulled = [...DICTATOR_ENCOUNTERS].sort(() => Math.random() - 0.5).slice(0, keep);
    return [...pulled, ...MORNO_ENCOUNTERS, ...UNLOCK_ENCOUNTERS].sort(
        () => Math.random() - 0.5,
    );
}

export function findEnemy(pt: 1 | 5, no: number): TmbEnemy | null {
    const list = pt === 1 ? ENEMIES_1PT : ENEMIES_5PT;
    return list.find((item) => item.no === no) ?? null;
}

/** 触手面（独裁者遭遇卡的背面） */
export function findTentacle(no: number): TmbEnemy | null {
    return TENTACLE_ENCOUNTERS.find((item) => item.no === no) ?? null;
}

export function getDictator(no: number): TmbDictator {
    return DICTATORS.find((item) => item.no === no) ?? DICTATORS[0]!;
}

export function getHero(no: number): TmbHero {
    return HEROES.find((item) => item.no === no) ?? HEROES[0]!;
}
