import baseRule from "./gameplay/base.md?raw";
import a1 from "./gameplay/a1.md?raw";
import a2 from "./gameplay/a2.md?raw";
import a3 from "./gameplay/a3.md?raw";
import a4 from "./gameplay/a4.md?raw";
import a5 from "./gameplay/a5.md?raw";
import a6 from "./gameplay/a6.md?raw";
import a7 from "./gameplay/a7.md?raw";
import s1 from "./gameplay/s1.md?raw";
import s2 from "./gameplay/s2.md?raw";
import s3 from "./gameplay/s3.md?raw";
import s4 from "./gameplay/s4.md?raw";
import s5 from "./gameplay/s5.md?raw";
import d2 from "./gameplay/d2.md?raw";
import f1 from "./gameplay/f1.md?raw";
import type { GameDetail } from "@/types/game";

const gameplay = [baseRule, a1, a2, a3, a4, a5, a6, a7, s1, s2, s3, s4, s5, d2, f1].join("\n\n");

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
    gameplaySections: [
        { id: "base", label: "基础", markdown: baseRule },
        {
            id: "adventure",
            label: "冒险扩展",
            children: [
                { id: "a1", label: "A1 绝望巢穴", markdown: a1 },
                { id: "a2", label: "A2 焦黑深窟", markdown: a2 },
                { id: "a3", label: "A3 加尔诺克的迷宫", markdown: a3 },
                { id: "a4", label: "A4 水晶洞窟", markdown: a4 },
                { id: "a5", label: "A5 余烬王座", markdown: a5 },
                { id: "a6", label: "A6 玛莉西亚的藏身处", markdown: a6 },
                { id: "a7", label: "A7 佐加尔之塔", markdown: a7 },
            ],
        },
        {
            id: "supplement",
            label: "补充扩展",
            children: [
                { id: "s1", label: "S1 战利品传说", markdown: s1 },
                { id: "s2", label: "S2 野兽与重担", markdown: s2 },
                { id: "s3", label: "S3 领域与遗迹", markdown: s3 },
                { id: "s4", label: "S4 孤独巨魔酒馆", markdown: s4 },
                { id: "s5", label: "S5 倈儒扩展 #1", markdown: s5 },
                { id: "d2", label: "D2 哀嚎深渊", markdown: d2 },
            ],
        },
        {
            id: "fan",
            label: "粉丝扩展",
            children: [{ id: "f1", label: "F1 腰包扩展", markdown: f1 }],
        },
    ],
    author: {
        name: "Jason Glover · Grey Gnome Games",
        role: "《Iron Helm》原版设计师",
        bio: "《铁盔》改编自 Jason Glover 设计、Grey Gnome Games 出版的单人地牢探险游戏 Iron Helm（2019）。",
    },
};
