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
    tags: ["骰子", "战斗"],
    status: "已上线",
    accent: "#F0B429",
    gradient: "linear-gradient(160deg, #3b2a07 0%, #1a1408 58%, #05060a 100%)",
    gameplay: "",
    rulePdfs: [
        {
            id: "general",
            label: "总则",
            load: () => import("@/assets/rules/strong-base").then((m) => m.default),
        },
        {
            id: "solar",
            label: "太阳哨兵",
            load: () => import("@/assets/rules/strong-solar").then((m) => m.default),
        },
        {
            id: "tmb",
            label: "骸骨险境",
            load: () => import("@/assets/rules/strong-tmb").then((m) => m.default),
        },
        {
            id: "tgt",
            label: "崇高胜利",
            load: () => import("@/assets/rules/strong-tgt").then((m) => m.default),
        },
    ],
    author: {
        name: "Chip Theory Games",
        role: "《20 强》原版出版方",
    },
};
