import base from "./base.md?raw";
import beach from "./exp-beach.md?raw";
import construction from "./exp-construction.md?raw";
import wrecker from "./exp-wrecker.md?raw";
import roadworks from "./exp-roadworks.md?raw";
import landmark from "./exp-landmark.md?raw";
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
    gameplay: base,
    gameplaySections: [
        { id: "base", label: "基础", markdown: base },
        { id: "beach", label: "海滩", markdown: beach },
        { id: "construction", label: "施工区域", markdown: construction },
        { id: "wrecker", label: "破坏王", markdown: wrecker },
        { id: "roadworks", label: "道路工程", markdown: roadworks },
        { id: "landmark", label: "名胜", markdown: landmark },
    ],
    author: {
        name: "Steven Aramini · Danny Devine · Paul Kluka",
        role: "《Sprawlopolis》原版设计师",
        bio: "《无限都市》改编自 Button Shy 出版的 18 卡单人/合作拼图游戏 Sprawlopolis。本站使用其卡面美术实现了单人版：18 张城市卡 + 18 条计分条件，实时结算并标出每一分的来源；另做齐了五个可选扩展——海滩（Beach）用水岸线给城市加上硬性边界，施工区域（Construction Zone）塞进必须盖掉否则扣分的烂尾工地，破坏王（Wrecktar）整张盖住上一张牌并在它所在行列罚分，道路工程（Roadwork）发一张必须接到路网上的工程订单，名胜（Points of Interest）用金边街区换相邻加分。",
    },
};
