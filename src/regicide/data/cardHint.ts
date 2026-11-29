import { SUIT_META } from "./rules";
import type { Card, Enemy } from "../game/types";

export interface CardHint {
	suitLabel: string;
	symbol: string;
	color: string;
	rank: string;
	value: number;
	/** 技能名：防御 / 治疗 / 招募 / 暴击 */
	power: string;
	powerText: string;
	/** 按当前敌人结算的结果 */
	result: string;
	/** 被敌人同花色压制 */
	blocked: boolean;
	/** 组合提示 */
	combo: string | null;
}

/** 生成一张牌的悬停说明 */
export function buildCardHint(
	card: Card,
	options: { enemy?: Enemy | null; hand?: Card[] } = {},
): CardHint {
	const meta = SUIT_META[card.suit];
	const enemy = options.enemy ?? null;
	const target = enemy ? "该皇室成员" : "皇室成员";
	const blocked = Boolean(enemy && enemy.suit === card.suit);
	const damage = card.suit === "club" && !blocked ? card.value * 2 : card.value;

	let result: string;
	if (blocked) {
		result = `被${SUIT_META[enemy!.suit].label}压制：${meta.power}效果无效，仍造成 ${card.value} 点伤害`;
	} else if (card.suit === "club") {
		result = `对${target}造成 ${damage} 点伤害（${card.value} × 2）`;
	} else if (card.suit === "spade") {
		result = `造成 ${card.value} 点伤害，并削减${target} ${card.value} 点反击`;
	} else if (card.suit === "heart") {
		result = `造成 ${card.value} 点伤害，并把 ${card.value} 张弃牌堆的牌压回摸牌堆底部`;
	} else {
		result = `造成 ${card.value} 点伤害，并招募 ${card.value} 张牌`;
	}

	let combo: string | null = null;
	const hand = options.hand;
	if (hand) {
		if (card.rank === "A") {
			combo = "动物伙伴：可单独出，也可与任意一张手牌配对，攻击值与受伤值都按 1 算";
		} else {
			const group = hand.filter((item) => item.rank === card.rank);
			if (group.length > 1) {
				const total = group.reduce((sum, item) => sum + item.value, 0);
				const clubBlocked = Boolean(enemy && enemy.suit === "club");
				const hasClub = group.some((item) => item.suit === "club");
				const groupDamage = hasClub && !clubBlocked ? total * 2 : total;
				combo = `手牌里还有 ${group.length - 1} 张 ${card.rank}，最多 ${group.length} 张一起出（攻击值 ${total} → ${groupDamage} 伤害）`;
			}
		}
	}

	return {
		suitLabel: meta.label,
		symbol: meta.symbol,
		color: meta.color,
		rank: card.rank,
		value: card.value,
		power: meta.power,
		powerText: meta.powerText,
		result,
		blocked,
		combo,
	};
}
