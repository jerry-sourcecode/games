import gameplay from "./gameplay.md?raw";
import type { GameDetail } from "@/types/game";

export const resistGame: GameDetail = {
	name: "抵抗！",
	tagline:
		"率领西班牙马基斯游击队潜伏山区，在佛朗哥的镇压下完成任务，然后活着全身而退。",
	cover: "/resist/index.webp",
	category: "卡牌游戏",
	duration: "20~30 分钟",
	players: "1 人",
	age: "10 岁以上",
	version: "v0.1",
	tags: ["单人", "卡牌", "历史"],
	status: "已上线",
	accent: "#E0705A",
	gradient: "linear-gradient(160deg, #3a1810 0%, #1b0f0c 60%, #06070a 100%)",
	gameplay,
	author: {
		name: "Trevor Benjamin · Roger Tankersley · David Thompson",
		role: "《Resist!》原版设计师 · Salt & Pepper Games",
		bio: "《抵抗！》改编自 Trevor Benjamin、Roger Tankersley 与 David Thompson 设计、Albert Monteys 绘制插画、Salt & Pepper Games 出版的单人卡牌游戏 Resist!（Résistance !）；本站使用其中文打印版素材实现了网页单人版。",
	},
};
