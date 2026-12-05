/**
 * 《20 强》系列各模组共用的基础类型。
 * 只放"所有模组都一样"的东西：骰子、奖励、结算步骤。
 */

/** 单位骰颜色（黄 / 绿 / 蓝 / 紫 / 红） */
export type DieColor = "yellow" | "green" | "blue" | "purple" | "red";

/** 骰面结果：命中 1 伤 / 暴击 2 伤 / 未命中 0 伤 */
export type DieFace = "hit" | "crit" | "miss";

/** 一颗骰子在本局中的状态 */
export interface DieState {
	id: string;
	color: DieColor;
	/** 掷出后的面；未掷为 null */
	face: DieFace | null;
	/** 已应用到卡牌上，本环节内不能再分配 */
	used: boolean;
}

/** 一天（一轮）内的阶段 */
export type Phase = "setup" | "activate" | "strategy" | "settle" | "over";

/** 结算阶段的 6 步 */
export type SettleStep = 1 | 2 | 3 | 4 | 5 | 6;

/** 可以自动结算的物品效果；其余物品仍按卡面文字人工处理 */
export type ItemEffect =
	| { kind: "heal"; amount: number }
	| { kind: "healPerEnemy" }
	| { kind: "setHp"; value: number }
	| { kind: "setRecover"; value: number }
	| { kind: "recoverAll" }
	| { kind: "recoverColor"; color: DieColor }
	| { kind: "recoverUpTo"; amount: number }
	| { kind: "roundStartHeal"; threshold: number; amount: number }
	| { kind: "onDefeatHeal"; level: 1 | 2; amount: number }
	| { kind: "recoverBonus"; yellow: number; green: number }
	| { kind: "convertMiss"; perCombat: number; requiresColors?: number; to?: "hit" | "crit"; count?: number }
	| { kind: "convertHit"; perCombat: number }
	| { kind: "laser" }
	| { kind: "hitBonus"; color: DieColor; damage: number; requiresSpent?: number }
	| { kind: "returnMisses"; recoverPenalty: number }
	/** 过滤阀 / 隔离区 / 隔离罩：重翻头目卡（终局外） */
	| { kind: "bossReveal" }
	/** 切断器 / 爆能枪 / 电击枪：立即击败 1 名指定等级敌人 */
	| { kind: "defeatEnemy"; level?: 1 | 2 }
	/** 剧毒墨水：击败最左侧牌堆顶部并取得其奖励 */
	| { kind: "poisonInk" }
	/** 复制器：获得即时奖励时再获得一次 */
	| { kind: "copyInstant" }
	/** 血腥长鞭：本场交战红色命中造成指定伤害 */
	| { kind: "combatHitBonus"; color: DieColor; damage: number };

/** 物品（▼）：击败敌人后取得，一次性用完弃置 / 持续生效 */
export interface ItemDef {
	name: string;
	text: string;
	/** true = 一次性，false = 持续 */
	once: boolean;
	effect?: ItemEffect;
}

/** 击败后立即生效的即时奖励（◆） */
export type InstantEffect =
	| { kind: "strategy"; amount: number }
	| { kind: "recoverStat"; amount: number }
	| { kind: "heal"; amount: number }
	| { kind: "recoverDice"; amount: number };
