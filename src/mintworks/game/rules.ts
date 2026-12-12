import { planDef, type AiDef, type PlanType } from "../data/cards";
import type { CardInstance } from "../game/types";

/** 游戏中共有 30 个薄荷指示物 */
export const MINT_TOTAL = 30;
/** 单人模式计划供应堆为 2 张 */
export const SOLO_SUPPLY_SIZE = 2;
/** 达到 7 分触发终局 */
export const WIN_SCORE = 7;
/** 单人模式玩家起始薄荷 */
export const PLAYER_START_MINTS = 4;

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
