import gameplay from "../content/gameplay.md?raw";
import solar from "../content/solar.md?raw";
import tmb from "../content/tmb.md?raw";
import tgt from "../content/tgt.md?raw";
import type { GameDetail } from "@/types/game";

export const STRONG_ICON_CHART = "/20strong/icon.webp";

export const strongGame: GameDetail = {
    name: "20 强",
    tagline: "一个模块化的单人冒险系统，特色是以独特方式整合的20个骰子。",
    cover: "/20strong/index.webp",
    category: "骰子",
    duration: "20~40 分钟",
    players: "1 人",
    age: "12 岁以上",
    version: "v0.7",
    tags: ["骰子", "卡牌", "单人", "牌库构筑"],
    status: "已上线",
    accent: "#F0B429",
    gradient: "linear-gradient(160deg, #3b2a07 0%, #1a1408 58%, #05060a 100%)",
    gameplay,
    gameplaySections: [
        { id: "general", label: "总则", markdown: gameplay },
        { id: "solar", label: "太阳哨兵", markdown: solar },
        { id: "tmb", label: "骸骨险境", markdown: tmb },
        { id: "tgt", label: "崇高胜利", markdown: tgt },
    ],
    author: {
        name: "Chip Theory Games",
        role: "《20 强》原版出版方",
    },
};
