import type { CardDef, CharacterState } from "../game/types";

/** 右侧详情面板 / 移动端底部弹层展示的对象 */
export interface DetailView {
	cardId: string;
	card: CardDef | null;
	kind: "hand" | "hero" | "ally" | "upgrade" | "support" | "attachment" | "obligation" | "status";
	title: string;
	ally?: CharacterState;
}

/**
 * 当前选中的对象：
 * - 桌面端：手牌用于「打出」按钮，英雄 / 盟友用于选择行动者（卡牌预览改为悬浮显示）
 * - 移动端：点选卡牌后在底部弹层展示详情与操作
 */
export type Selection =
	| { kind: "hand"; cardId: string }
	| { kind: "upgrade"; cardId: string }
	| { kind: "support"; cardId: string }
	| { kind: "attachment"; cardId: string }
	| { kind: "obligation"; cardId: string }
	| { kind: "status"; cardId: string }
	| { kind: "actor"; source: string };
