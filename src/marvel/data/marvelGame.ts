import type { GameDetail } from "@/types/game";

export const marvelGame: GameDetail = {
    name: "漫威群英传",
    tagline: "用独特的标志性英雄队伍对抗漫威反派。",
    cover: "/marvel/index.webp",
    category: "合作卡牌",
    duration: "20~40 分钟",
    players: "1 人",
    age: "12 岁以上",
    version: "v0.2",
    tags: ["卡牌", "LCG", "单人"],
    status: "已上线",
    accent: "#E23636",
    gradient: "linear-gradient(160deg, #3b0d0d 0%, #1c0808 58%, #05060a 100%)",
    gameplay: "",
    rulePdfs: [
        {
            id: "guide",
            label: "新手指引",
            load: () => import("@/assets/rules/marvel-new").then((m) => m.default),
        },
        {
            id: "rules",
            label: "规则详解",
            load: () => import("@/assets/rules/marvel-rule").then((m) => m.default),
        },
    ],
    cta: { label: "开始对局" },
    author: {
        name: "Fantasy Flight Games",
        role: "《漫威群英传》原版出版方",
        bio: "《漫威群英传》（Marvel Champions: The Card Game）是 Fantasy Flight Games 出版的合作式成长卡牌游戏（LCG）。",
        links: [
            {
                label: "BoardGameGeek",
                value: "Marvel Champions: The Card Game",
                href: "https://boardgamegeek.com/boardgame/285774/marvel-champions-the-card-game",
            },
        ],
    },
};
