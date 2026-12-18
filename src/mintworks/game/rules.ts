import { planDef, type AiDef, type PlanType } from "../data/cards";
import type { CardInstance, DifficultyId } from "../game/types";

/** 游戏中共有 30 个薄荷指示物 */
export const MINT_TOTAL = 30;
/** 单人模式计划供应堆为 2 张 */
export const SOLO_SUPPLY_SIZE = 2;
/** 达到 7 分触发终局 */
export const WIN_SCORE = 7;
/** 单人模式玩家起始薄荷 */
export const PLAYER_START_MINTS = 4;

/* ------------------------------------------------------------ 初始难度 */

export interface DifficultyDef {
    id: DifficultyId;
    name: string;
    /** 界面上的简短说明 */
    desc: string;
    /** 玩家开局已经拥有的计划卡（未翻面）张数 */
    plans: number;
    /** 玩家开局已经建成的建筑张数 */
    buildings: number;
    /** AI 开局已经拥有的计划卡（未翻面）张数 */
    aiPlans: number;
    /** AI 开局已经建成的建筑张数 */
    aiBuildings: number;
    /** 玩家开局薄荷（AI 薄荷始终沿用人格起始值，不随难度改变） */
    playerMints: number;
    /** 双方共同的胜利分数目标 */
    target: number;
}

export const DIFFICULTIES: DifficultyDef[] = [
    {
        id: "beginner",
        name: "初学者",
        desc: "你预置 1 栋建筑，目标降为 5 分。",
        plans: 0,
        buildings: 1,
        aiPlans: 0,
        aiBuildings: 0,
        playerMints: 4,
        target: 5,
    },
    {
        id: "normal",
        name: "普通",
        desc: "标准开局：无预置，目标 7 分。",
        plans: 0,
        buildings: 0,
        aiPlans: 0,
        aiBuildings: 0,
        playerMints: PLAYER_START_MINTS,
        target: WIN_SCORE,
    },
    {
        id: "improved",
        name: "提高",
        desc: "你少 1 枚薄荷（3 枚），目标升为 8 分。",
        plans: 0,
        buildings: 0,
        aiPlans: 0,
        aiBuildings: 0,
        playerMints: 3,
        target: 8,
    },
    {
        id: "advanced",
        name: "进阶",
        desc: "你多 1 枚薄荷（5 枚），AI 预置 1 栋建筑，目标升为 10 分。",
        plans: 0,
        buildings: 0,
        aiPlans: 0,
        aiBuildings: 1,
        playerMints: 5,
        target: 10,
    },
    {
        id: "master",
        name: "大师",
        desc: "你少 1 枚薄荷（3 枚），AI 预置 1 张计划与 1 栋建筑，目标升为 12 分。",
        plans: 0,
        buildings: 0,
        aiPlans: 1,
        aiBuildings: 1,
        playerMints: 3,
        target: 12,
    },
];

export const DEFAULT_DIFFICULTY: DifficultyId = "normal";

export const findDifficulty = (
    id: DifficultyId | string | null | undefined,
): DifficultyDef =>
    DIFFICULTIES.find((item) => item.id === id) ?? DIFFICULTIES[1]!;

export function hasBuilt(cards: CardInstance[], planNo: number): boolean {
    return cards.some((card) => card.built && card.no === planNo);
}

export function countBuildings(cards: CardInstance[]): number {
    return cards.reduce((sum, card) => {
        if (!card.built) return sum;
        const def = planDef(card.no);
        return sum + (def.type === "culture" ? (def.cultureCount ?? 1) : 1);
    }, 0);
}

export function countCultureBuildings(cards: CardInstance[]): number {
    return cards.reduce((sum, card) => {
        if (!card.built) return sum;
        const def = planDef(card.no);
        if (def.type !== "culture") return sum;
        return sum + (def.cultureCount ?? 1);
    }, 0);
}

/** 单张建筑当前提供的分数；未建成返回 0 */
export function cardPoints(card: CardInstance, cards: CardInstance[]): number {
    if (!card.built) return 0;
    const def = planDef(card.no);
    switch (def.scoreKind) {
        case "buildings":
            return countBuildings(cards);
        case "plans":
            return cards.length * 2;
        case "culture":
            return countCultureBuildings(cards);
        case "gallery":
            return card.mints;
        case "landfill":
            return def.points + minCulturePoints(cards);
        default:
            return def.points;
    }
}

/** 所有【文化】建筑中最低的分数；没有文化建筑时为 0 */
export function minCulturePoints(cards: CardInstance[]): number {
    const culture = cards.filter(
        (card) => card.built && planDef(card.no).type === "culture",
    );
    if (culture.length === 0) return 0;
    return Math.min(...culture.map((card) => cardPoints(card, cards)));
}

export function totalScore(cards: CardInstance[]): number {
    return cards.reduce((sum, card) => sum + cardPoints(card, cards), 0);
}

/** 玩家区域中放在卡上的薄荷（画廊） */
export function cardMints(cards: CardInstance[]): number {
    return cards.reduce((sum, card) => sum + card.mints, 0);
}

export function supplierCost(planNo: number, cards: CardInstance[]): number {
    const base = planDef(planNo).cost;
    return Math.max(1, base - (hasBuilt(cards, 4) ? 1 : 0));
}

export function builderCost(cards: CardInstance[]): number {
    return Math.max(0, 2 - (hasBuilt(cards, 8) ? 1 : 0));
}

/** 回收站/跳蚤市场评估用的卡面价值 */
export function planValue(card: CardInstance): number {
    const def = planDef(card.no);
    return def.cost + def.points;
}

export function recycleGain(card: CardInstance): number {
    return planValue(card);
}

export function aiTypeRank(type: PlanType, ai: AiDef): number {
    const index = ai.typeOrder.indexOf(type);
    return index === -1 ? 99 : index;
}

export function aiCanAfford(ai: AiDef, mints: number, cost: number): boolean {
    return ai.mints === null || mints >= cost;
}

/**
 * AI 在供应商选牌：费用优先 → 类型优先 → 右边的计划卡优先。
 * available 为 null 表示无限薄荷（莫特）。
 */
export function pickAiSupplierCard(
    supply: CardInstance[],
    aiCards: CardInstance[],
    ai: AiDef,
    available: number | null,
): CardInstance | null {
    const candidates = supply.filter((card) => {
        const def = planDef(card.no);
        if (ai.exclude?.includes(def.type)) return false;
        const cost = supplierCost(card.no, aiCards);
        return available === null || cost <= available;
    });

    const indexOf = new Map(supply.map((card, index) => [card.uid, index]));
    candidates.sort((a, b) => {
        const costA = supplierCost(a.no, aiCards);
        const costB = supplierCost(b.no, aiCards);
        const costDiff =
            ai.costOrder === "high" ? costB - costA : costA - costB;
        if (costDiff !== 0) return costDiff;

        const typeA = aiTypeRank(planDef(a.no).type, ai);
        const typeB = aiTypeRank(planDef(b.no).type, ai);
        if (typeA !== typeB) return typeA - typeB;

        return (indexOf.get(b.uid) ?? 0) - (indexOf.get(a.uid) ?? 0);
    });

    return candidates.at(0) ?? null;
}
