import gameplay from "./gameplay.md?raw";
import type { GameDetail } from "@/types/game";

export const sprawlGame: GameDetail = {
    name: "无限都市",
    tagline: "按照规划规则建设最棒的大都市。",
    cover: "/SprawlOpolis/index.webp",
    category: "拼图",
    duration: "15~25 分钟",
    players: "1 人",
    age: "10 岁以上",
    version: "v0.3",
    tags: ["卡牌", "拼图", "单人", "计分"],
    status: "已上线",
    accent: "#F5B942",
    gradient: "linear-gradient(160deg, #3a2a10 0%, #1b150c 60%, #07060a 100%)",
    gameplay,
    author: {
        name: "Steven Aramini · Danny Devine · Paul Kluka",
        role: "《Sprawlopolis》原版设计师",
        bio: "《无限都市》改编自 Button Shy 出版的 18 卡单人/合作拼图游戏 Sprawlopolis。本站使用其卡面美术实现了单人版：18 张城市卡 + 18 条计分条件，实时结算并标出每一分的来源；另有两个可选扩展——海滩（Beach）用水岸线给城市加上硬性边界，施工区域（Construction Zone）则塞进必须盖掉否则扣分的烂尾工地。",
    },
};
