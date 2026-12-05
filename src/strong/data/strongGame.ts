import gameplay from "../content/gameplay.md?raw";
import solar from "../content/solar.md?raw";
import tmb from "../content/tmb.md?raw";
import type { GameDetail } from "@/types/game";

export const STRONG_ICON_CHART = "/20strong/icon.webp";

export const strongGame: GameDetail = {
    name: "20 强",
    tagline: "十七颗骰子对上一套敌人牌库：太阳哨兵与骸骨险境，两个模组共用同一套骰子与结算规则。",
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
    ],
    author: {
        name: "Chip Theory Games",
        role: "《20 强》原版出版方",
        bio: "《20 强》是 Chip Theory Games 出品的单人骰子对战系列，核心只有 17 颗骰子和一副敌人牌库。《太阳哨兵》是其中的科幻题材版本：三名太阳哨兵在希利俄斯殖民地迎战不断增殖的虫群。本站按卡面数值实现了单人对局，敌人卡与任务卡的效果文本会随录入进度逐步补齐。",
    },
};
