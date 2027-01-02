import { RULES_MARKDOWN } from "./rules";
import { CURRENT_SCENARIO } from "./scenarios";
import type { GameDetail } from "@/types/game";

export const mkGame: GameDetail = {
	name: "MK",
	tagline:
		"魔法骑士：终极版。选择一位法师，在六边形荒原上翻开迷雾、击退魔物、升级牌库，于四轮之内找到并踏入隐藏的古城。",
	cover: "/mk/heroes/hero-09.jpg",
	category: "策略桌游",
	duration: "30~45 分钟",
	players: "1 人",
	age: "14 岁以上",
	version: "v0.2",
	tags: ["单人", "六边形地图", "牌组构筑", "奇幻"],
	status: "已上线",
	accent: "#D4A84B",
	gradient: "linear-gradient(160deg, #12141c 0%, #161a24 58%, #08090d 100%)",
	gameplay: RULES_MARKDOWN,
	cta: { label: `开始剧本 · ${CURRENT_SCENARIO.name}` },
	author: {
		name: "Vlaada Chvátil",
		role: "《Mage Knight Board Game》设计师 · WizKids",
		bio: "本站使用 Mage Knight Ultimate Edition 中文打印版卡图实现单人网页版，当前开放第一个剧本「初次勘探」：探索大陆，找到并进入第一座古城。",
	},
};
