import { defineStore } from "pinia";
import { ref } from "vue";

/**
 * 《崇高胜利》自己的难度等级 Rank（规则书第 9 章）。
 * Rank 1 为普通规则；赢一局升一级、输一局降一级，最高 Rank 5。
 * 每高于 Rank 1 一级：设置时多发 1 张英雄/竞争者卡（因此要多击败 1 名竞争者），
 * 并在搭好火山后从若干摞顶部各移除 1 张牌。
 */
export interface TgtRank {
	rank: number;
	title: string;
	/** 本局要击败的竞争者数量 */
	primusCount: number;
	/** 设置时抽几张英雄/竞争者卡（其中 1 张当英雄，其余都是竞争者） */
	heroDraw: number;
	/** 搭山后要从几摞顶部各移除 1 张牌 */
	extraRemoval: number;
}

export const TGT_RANKS: TgtRank[] = [
	{ rank: 1, title: "天选", primusCount: 3, heroDraw: 4, extraRemoval: 0 },
	{ rank: 2, title: "受福", primusCount: 4, heroDraw: 5, extraRemoval: 2 },
	{ rank: 3, title: "英勇", primusCount: 5, heroDraw: 6, extraRemoval: 3 },
	{ rank: 4, title: "无畏", primusCount: 6, heroDraw: 7, extraRemoval: 4 },
	{ rank: 5, title: "嗜血", primusCount: 7, heroDraw: 8, extraRemoval: 5 },
];

export const MAX_TGT_RANK = TGT_RANKS.length;

export function getTgtRank(rank: number): TgtRank {
	return TGT_RANKS.find((item) => item.rank === rank) ?? TGT_RANKS[0]!;
}

/** 跨对局保存当前 Rank（赢 +1、输 -1） */
export const useTgtRankStore = defineStore(
	"tgtRank",
	() => {
		const rank = ref(1);

		function set(next: number) {
			rank.value = Math.max(1, Math.min(MAX_TGT_RANK, Math.round(next)));
		}

		return { rank, set };
	},
	{ persist: { key: "strong:tgt:rank" } },
);
