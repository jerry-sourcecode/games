import type { DieColor } from "./cards";

/**
 * 敌人卡的机械化效果（Ψ 期间效果 / 应用限制 / 掷骰触发）。
 * 需要玩家自己做选择的物品与「可以……」效果不在此列，仍按卡面文字人工处理。
 */
export interface CombatRules {
	/** 本场交战可投入的骰子上限（12 / 19 / 29 / 38） */
	commitTotalCap?: number;
	/** 单个投入环节的上限（31） */
	commitStepCap?: number;
	/** 不可投入的颜色（10） */
	commitForbidColors?: DieColor[];
	/** 投入一颗就必须投入所有同色骰子（9） */
	commitBatchSameColor?: boolean;
	/** 先前阶段的未命中骰子不重掷（23） */
	noRerollMisses?: boolean;
	/** 每个应用环节可应用的骰子上限（20） */
	applyStepCap?: number;
	/** 单个敌人每环节可应用的骰子上限（40） */
	applyCapPerTarget?: number;
	/** 每个应用环节每种颜色的上限（30） */
	applyColorCap?: number;
	/** 不可应用的颜色（16） */
	applyForbidColors?: DieColor[];
	/** 暴击不可应用（43） */
	applyForbidCrit?: boolean;
	/** 命中骰子必须成对同色才能应用（2） */
	pairRequired?: boolean;
	/** 应用前消耗区必须有同色骰子（25） */
	requireSpentSameColor?: boolean;
	/** 每名敌人仅能被应用 1 种颜色（45） */
	oneColorPerEnemy?: boolean;
	/** 击破需要的不同颜色命中数（37，只对该敌人生效） */
	minColorsToDefeat?: number;
	/** 每个应用环节只能击败 1 名敌人（21） */
	maxDefeatsPerStep?: number;
	/** 暴击不造成伤害；all = 全部颜色（7） */
	critNoDamage?: DieColor[] | "all";
	/** 普通命中不造成伤害的指定颜色（11） */
	hitNoDamage?: DieColor[];
	/** 指定颜色的普通命中造成更高伤害（18：蓝绿 2 点） */
	hitDamage?: Partial<Record<DieColor, number>>;
	/** 每 N 个未命中扣 1 点生命（4） */
	missPenalty?: { per: number; damage: number };
	/** 每种颜色每 N 个命中扣 1 点生命（26） */
	hitPenaltyPerColor?: { per: number; damage: number };
	/** 掷出 N 个及以上未命中时弃置此敌人（14） */
	selfDiscardOnMiss?: number;
	/** 掷出 N 个及以上命中时弃置此敌人（44） */
	selfDiscardOnHit?: number;
	/** 应用指定颜色后弃置牌堆顶卡牌（3） */
	discardOnApplyColors?: { colors: DieColor[]; count: number; pile: "all" | "left" };
	/** 被击败时若不是本场首杀，弃置最左侧牌堆顶卡牌（1） */
	onDefeatDiscardLeft?: { count: number };
	/** 掷骰后把命中与未命中互换（红色除外），未命中变暴击（24） */
	rollConvert?: boolean;
	/** 交战结束时跳过恢复环节（28 / 34） */
	skipRecover?: boolean;
}

export const ENEMY_RULES: Record<number, CombatRules> = {
	1: { onDefeatDiscardLeft: { count: 2 } },
	2: { pairRequired: true },
	3: { discardOnApplyColors: { colors: ["red", "purple"], count: 1, pile: "all" } },
	4: { missPenalty: { per: 2, damage: 1 } },
	7: { critNoDamage: "all" },
	9: { commitBatchSameColor: true },
	10: { commitForbidColors: ["green"] },
	11: { hitNoDamage: ["red", "purple"] },
	18: { hitDamage: { blue: 2, green: 2 } },
	12: { commitTotalCap: 4 },
	14: { selfDiscardOnMiss: 2 },
	16: { applyForbidColors: ["purple"] },
	19: { commitTotalCap: 5 },
	20: { applyStepCap: 2 },
	21: { maxDefeatsPerStep: 1 },
	23: { noRerollMisses: true },
	24: { rollConvert: true },
	25: { requireSpentSameColor: true },
	26: { hitPenaltyPerColor: { per: 2, damage: 1 } },
	28: { skipRecover: true },
	29: { commitTotalCap: 8 },
	30: { applyColorCap: 1 },
	31: { commitStepCap: 3 },
	34: { skipRecover: true },
	37: { minColorsToDefeat: 4 },
	38: { commitTotalCap: 3 },
	40: { applyCapPerTarget: 2 },
	43: { applyForbidCrit: true },
	44: { selfDiscardOnHit: 4 },
	45: { oneColorPerEnemy: true },
};

function minDefined(a: number | undefined, b: number | undefined) {
	if (a === undefined) return b;
	if (b === undefined) return a;
	return Math.min(a, b);
}

function maxDefined(a: number | undefined, b: number | undefined) {
	if (a === undefined) return b;
	if (b === undefined) return a;
	return Math.max(a, b);
}

/** 把场上所有敌人的规则合并成一份「最严格」的规则。 */
export function mergeRules(cardNos: number[]): CombatRules {
	const out: CombatRules = {};
	for (const no of cardNos) {
		const rule = ENEMY_RULES[no];
		if (!rule) continue;
		out.commitTotalCap = minDefined(out.commitTotalCap, rule.commitTotalCap);
		out.commitStepCap = minDefined(out.commitStepCap, rule.commitStepCap);
		out.applyStepCap = minDefined(out.applyStepCap, rule.applyStepCap);
		out.applyColorCap = minDefined(out.applyColorCap, rule.applyColorCap);
		out.maxDefeatsPerStep = minDefined(out.maxDefeatsPerStep, rule.maxDefeatsPerStep);
		out.selfDiscardOnMiss = minDefined(out.selfDiscardOnMiss, rule.selfDiscardOnMiss);
		out.selfDiscardOnHit = minDefined(out.selfDiscardOnHit, rule.selfDiscardOnHit);
		if (rule.commitForbidColors) {
			out.commitForbidColors = [...(out.commitForbidColors ?? []), ...rule.commitForbidColors];
		}
		if (rule.applyForbidColors) {
			out.applyForbidColors = [...(out.applyForbidColors ?? []), ...rule.applyForbidColors];
		}
		if (rule.critNoDamage === "all" || out.critNoDamage === "all") {
			out.critNoDamage = "all";
		} else if (rule.critNoDamage) {
			out.critNoDamage = [...(out.critNoDamage ?? []), ...rule.critNoDamage];
		}
		if (rule.hitNoDamage) {
			out.hitNoDamage = [...(out.hitNoDamage ?? []), ...rule.hitNoDamage];
		}
		if (rule.hitDamage) {
			out.hitDamage = { ...(out.hitDamage ?? {}), ...rule.hitDamage };
		}
		out.commitBatchSameColor = out.commitBatchSameColor || rule.commitBatchSameColor;
		out.noRerollMisses = out.noRerollMisses || rule.noRerollMisses;
		out.applyForbidCrit = out.applyForbidCrit || rule.applyForbidCrit;
		out.pairRequired = out.pairRequired || rule.pairRequired;
		out.requireSpentSameColor = out.requireSpentSameColor || rule.requireSpentSameColor;
		out.oneColorPerEnemy = out.oneColorPerEnemy || rule.oneColorPerEnemy;
		out.rollConvert = out.rollConvert || rule.rollConvert;
		out.skipRecover = out.skipRecover || rule.skipRecover;
		out.missPenalty = out.missPenalty ?? rule.missPenalty;
		out.hitPenaltyPerColor = out.hitPenaltyPerColor ?? rule.hitPenaltyPerColor;
		out.discardOnApplyColors = out.discardOnApplyColors ?? rule.discardOnApplyColors;
		out.onDefeatDiscardLeft = out.onDefeatDiscardLeft ?? rule.onDefeatDiscardLeft;
	}
	return out;
}
