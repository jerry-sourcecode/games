/**
 * 骸骨险境物品的机械化效果。
 * 卡面写「可以……」的地方仍然拆成可选按钮，但结算本身由引擎完成。
 */
export type TmbItemEffect =
	/** 回血 */
	| { kind: "heal"; amount: number }
	/** 从消耗区取回至多 N 颗骰子 */
	| { kind: "recoverUpTo"; amount: number }
	/** 把至多 N 颗已废除的骰子放回骰池 */
	| { kind: "recoverAbolished"; amount: number }
	/** 恢复某一种颜色的所有已消耗骰子（使用时选颜色） */
	| { kind: "recoverColor" }
	/** 立即击败并弃置 1 名非独裁者敌人（使用时选目标） */
	| { kind: "defeatEnemy" }
	/** 忽略 1 名敌人的效果（使用时选目标）；scope=followup 时只能在后续环节忽略【后续】 */
	| { kind: "ignoreEffect"; scope?: "followup" }
	/** 本场交战的承受伤害环节免伤 */
	| { kind: "shield" }
	/** 下一个【即时】奖励再获得一次 */
	| { kind: "copyInstant" }
	/** 解锁库存里的 1 个解锁遭遇 */
	| { kind: "unlockStock" }
	/** 击败 1 名生命 ≤ N 的敌人（分泌除臭剂） */
	| { kind: "finishOff"; threshold: number }
	/** 备用计划扩展 N 个通用骰槽 */
	| { kind: "backupExpand"; slots: number }
	/** 承受伤害环节伤害 -N（持续） */
	| { kind: "damageReduce"; amount: number }
	/** 往备用计划槽放入 1 颗已废除 / 已消耗的骰子（使用时选骰子） */
	| { kind: "toBackup" }
	/** 侦查（清理环节额外侦查，次数 = 天数） */
	| { kind: "scout" }
	/** 香蕉薰：把一名敌人身上的已应用伤害转移给另一名敌人 */
	| { kind: "transferDamage" };

/** 按物品名映射效果；未列出的物品按卡面手动结算 */
export const TMB_ITEM_EFFECTS: Record<string, TmbItemEffect> = {
	"低质龙脂": { kind: "recoverUpTo", amount: 2 },
	"海藻飘带": { kind: "ignoreEffect", scope: "followup" },
	"听觉传感器": { kind: "toBackup" },
	"胃酸": { kind: "unlockStock" },
	"分泌除臭剂": { kind: "finishOff", threshold: 1 },
	"乌木之魂": { kind: "ignoreEffect" },
	"恶性循环": { kind: "defeatEnemy" },
	"巨魔佳酿": { kind: "damageReduce", amount: 1 },
	"红牛头": { kind: "recoverUpTo", amount: 8 },
	"强化盾牌": { kind: "shield" },
	"特瓦伦宝石": { kind: "recoverColor" },
	"毒刺脏辫": { kind: "recoverAbolished", amount: 2 },
	"故障机械": { kind: "copyInstant" },
	"高级鱼竿": { kind: "scout" },
	"香蕉薰": { kind: "transferDamage" },
};

/** 备用计划扩展：物品 ⇒ 额外骰槽数 */
export const TMB_BACKUP_EXPANSION: Record<string, number> = {
	"恶性循环": 4,
	"巨魔佳酿": 2,
	"红牛头": 4,
	"毒刺脏辫": 3,
};

/** 从奖励文本里取出物品名（形如「低质龙脂【一次性】：…」或「海藻飘带 — 【一次性】：…」） */
export function itemNameOf(reward: string) {
	const match = reward.match(/^([^【—]+?)\s*(?:—|【)/);
	return match ? match[1]!.trim() : reward.trim();
}
