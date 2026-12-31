import type { GameDetail } from "@/types/game";

export const mintworksGame: GameDetail = {
    name: "薄荷工厂",
    tagline: "用薄荷当工人，抢地点、买计划、盖建筑，先拿到 7 分。",
    cover: "/MintWorks/logo.webp",
    category: "德式轻策",
    duration: "15~20 分钟",
    players: "1 人",
    age: "10 岁以上",
    version: "v1.0",
    tags: ["工人放置", "卡牌"],
    status: "已上线",
    accent: "#34D399",
    gradient:
        "linear-gradient(160deg, #073b33 0%, #06231f 58%, #05060a 100%)",
    gameplay: "",
    rulePdfs: [
        {
            id: "main",
            label: "规则书",
            load: () =>
                import("@/assets/rules/mintworks-rule").then((m) => m.default),
        },
    ],
    author: {
        name: "Justin Blaske",
        role: "《薄荷工厂》原版设计师",
        bio: "《薄荷工厂》（Mint Works）是一款轻量级工人放置游戏，由 Justin Blaske 设计、Five24 Labs 出版。本站实现了单人模式，包含四位固定路线的 AI 对手。",
        links: [
            {
                label: "BoardGameGeek",
                value: "Mint Works",
                href: "https://boardgamegeek.com/boardgame/200891/mint-works",
            },
        ],
    },
};
