import type { TacticDef } from "./types";

/**
 * 战术牌（白昼 / 黑夜各 6 张）
 * 原版规则：每轮开始玩家挑选一张；编号 1-6 决定行动顺序（越小越先行动）；
 * 单人模式下玩家先选，虚拟玩家从剩余牌中随机取一张，两张本局移除。
 * 素材来源：IMG026（白昼，金背）/ IMG025（黑夜，紫背）中文扫描图。
 */
export const TACTICS: TacticDef[] = [
	/* ---------------- 白昼战术 ---------------- */
	{
		id: "day-1",
		name: "捷足先登",
		side: "day",
		order: 1,
		image: "/mk/tactics/tactic-day-1.jpg",
		raw: "（卡面仅印编号 1，无额外文字）",
		desc: "无额外效果；编号 1，先手行动。",
	},
	{
		id: "day-2",
		name: "三思后行",
		side: "day",
		order: 2,
		image: "/mk/tactics/tactic-day-2.jpg",
		raw: "拿取本战术时，从手牌中弃掉最多3张（包括创伤在内的）卡牌，随后抽取同等数量的卡牌。将你的弃牌堆洗回你的功能牌库。",
		desc: "拿取时：从手牌弃掉至多 3 张（含创伤），再抽同等数量，随后将弃牌堆洗回牌库。",
	},
	{
		id: "day-3",
		name: "魔力窃取",
		side: "day",
		order: 3,
		image: "/mk/tactics/tactic-day-3.jpg",
		raw: "拿取本战术时，从魔力源中拿取一颗基本色魔力骰子，放在本卡牌上。你可以在这个白昼中你的任意回合中使用该魔力。如果这么做，在当回合结束时重掷并放回魔力源中。",
		desc: "拿取时从魔力源取 1 颗基本色骰子置于本卡；本白昼任一回合计可使用 1 次其魔力，用后回合结束重掷放回魔力源。",
	},
	{
		id: "day-4",
		name: "周密计划",
		side: "day",
		order: 4,
		image: "/mk/tactics/tactic-day-4.jpg",
		raw: "在你每个回合结束时，如果你抽牌前手牌至少剩余两张，抽牌时视为手牌上限增加1张。",
		desc: "本白昼每回合结束时若手牌 ≥2，下回合抽牌 +1。",
	},
	{
		id: "day-5",
		name: "完美开端",
		side: "day",
		order: 5,
		image: "/mk/tactics/tactic-day-5.jpg",
		raw: "拿取本战术时，立即抽取2张卡牌。",
		desc: "拿取时立即抽 2 张牌。",
	},
	{
		id: "day-6",
		name: "最佳时机",
		side: "day",
		order: 6,
		image: "/mk/tactics/tactic-day-6.jpg",
		raw: "这个白昼中你有一次机会，可以在你的回合中声明在当回合结束后立即再进行一个回合。如果这么做，将本卡牌翻面至正面朝下。",
		desc: "本白昼第一次结束回合后，立即额外获得一个回合（虚拟玩家不行动）。",
	},
	/* ---------------- 黑夜战术 ---------------- */
	{
		id: "night-1",
		name: "华灯初上",
		side: "night",
		order: 1,
		image: "/mk/tactics/tactic-night-1.jpg",
		raw: "（卡面仅印编号 1，无额外文字）",
		desc: "无额外效果；编号 1，先手行动。",
	},
	{
		id: "night-2",
		name: "漫漫长夜",
		side: "night",
		order: 2,
		image: "/mk/tactics/tactic-night-2.jpg",
		raw: "这个黑夜中你有一次机会，如果你的功能牌库已空，你可以将弃牌堆洗混并将随机3张卡牌放回你的功能牌库。随后将本卡牌翻面至正面朝下。",
		desc: "本黑夜一次：当牌库抽空时，将弃牌堆洗混并随机 3 张放回牌库。",
	},
	{
		id: "night-3",
		name: "魔力搜寻",
		side: "night",
		order: 3,
		image: "/mk/tactics/tactic-night-3.jpg",
		raw: "每个回合你有一次机会，在你使用魔力源的魔力之前，你可以重掷魔力源中最多两颗骰子。选择重掷的骰子时，如果有金色（枯竭的）骰子，你必须优先选择。",
		desc: "本黑夜每回合可取用魔力源之前，自行选择重掷魔力源最多 2 颗骰子；有金色（枯竭）骰子时只能选择金色骰子。",
	},
	{
		id: "night-4",
		name: "午夜冥想",
		side: "night",
		order: 4,
		image: "/mk/tactics/tactic-night-4.jpg",
		raw: "这个黑夜中你有一次机会，在你的任何回合开始前，你可以将手牌中最多5张卡牌（包括创伤）洗回功能牌库，随后抽取同等数量的卡牌。随后将本卡牌翻面至正面朝下。",
		desc: "本黑夜一次：在你的任意回合开始前，可将至多 5 张手牌（含创伤）洗回牌库，再抽等量。",
	},
	{
		id: "night-5",
		name: "万全准备",
		side: "night",
		order: 5,
		image: "/mk/tactics/tactic-night-5.jpg",
		raw: "拿取本战术时，在你的功能牌库中搜寻一张任意卡牌加入手牌，随后将你的功能牌库洗混。",
		desc: "拿取时：从牌库中自选 1 张牌加入手牌，随后洗混牌库。",
	},
	{
		id: "night-6",
		name: "积蓄力量",
		side: "night",
		order: 6,
		image: "/mk/tactics/tactic-night-6.jpg",
		raw: "你每个回合开始前，选择以下一项：将你功能牌库顶的一张卡牌正面朝下放在本卡牌下，或者将本卡牌翻面至正面朝下并把本卡牌下的所有功能卡牌加入手牌。",
		desc: "每个回合开始时选择：将牌库顶 1 张牌扣在战术牌下，或翻面取回扣下的全部牌加入手牌（翻面后本黑夜失效）。",
	},
];

export const TACTIC_BY_ID: Record<string, TacticDef> = Object.fromEntries(
	TACTICS.map((t) => [t.id, t]),
);

export function tacticById(id: string): TacticDef | undefined {
	return TACTIC_BY_ID[id];
}

export function tacticsForSide(side: "day" | "night"): TacticDef[] {
	return TACTICS.filter((t) => t.side === side).sort((a, b) => a.order - b.order);
}
