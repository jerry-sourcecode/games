import gameplay from "./gameplay.md?raw";
import type { GameDetail } from "@/types/game";

export const ironHelmGame: GameDetail = {
    name: "铁盔",
    tagline: "战斗、搜刮战利品、做出抉择，并在前往地牢首领的途中学习技能。",
    cover: "/ironhelm/index.webp",
    category: "美式",
    duration: "30~45 分钟",
    players: "1 人",
    age: "12 岁以上",
    version: "v1.0",
    tags: ["跑团", "地牢", "肉鸽"],
    status: "已上线",
    accent: "#F59E0B",
    gradient: "linear-gradient(160deg, #2a1a08 0%, #17100a 60%, #06070a 100%)",
    gameplay,
    author: {
        name: "Jason Glover · Grey Gnome Games",
        role: "《Iron Helm》原版设计师",
        bio: "《铁盔》改编自 Jason Glover 设计、Grey Gnome Games 出版的单人地牢探险游戏 Iron Helm（2019）。",
    },
};
