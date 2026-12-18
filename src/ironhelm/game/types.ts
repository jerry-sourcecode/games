import type { Slot, Weakness } from "../data/cards";

export type Phase =
    | "setup"
    | "market"
    | "draw"
    | "reveal"
    | "combat"
    | "story"
    | "interact"
    | "over";

export type CombatStep = "initial" | "player" | "counter" | "done";

export interface CombatState {
    enemyId: string;
    name: string;
    code: string;
    life: number;
    maxLife: number;
    damage: number;
    armor: number;
    weak: Weakness;
    gold: number;
    loot: number;
    /** 谁先行动：伏击第一阶段玩家先攻 */
    opener: "player" | "enemy";
    /** 第一阶段直接忽略敌人初始伤害 */
    ignoreInitial: boolean;
    step: CombatStep;
    round: number;
    /** 本回合已投入的能量骰 */
    energy: number;
    /** 最近一次掷骰结果 */
    dice: number[];
    total: number;
    note: string;
    /** 每轮行动记录 */
    lines: string[];
    boss: boolean;
}

export interface RollResult {
    dice: number[];
    total: number;
    note: string;
}

export interface GearSlots {
    PH: string | null;
    OH: string | null;
    "2H": string | null;
    HD: string | null;
    BD: string | null;
}

export const EMPTY_GEAR: GearSlots = { PH: null, OH: null, "2H": null, HD: null, BD: null };

export interface LogEntry {
    id: number;
    turn: number;
    level: number;
    tone: "info" | "good" | "bad" | "hurt" | "story";
    text: string;
}

export interface RecordItem {
    id: string;
    time: number;
    hero: string;
    boss: string;
    win: boolean;
    level: number;
    turns: number;
    kills: number;
    gold: number;
    score: number;
    morality: number;
}

export type SlotKey = Exclude<Slot, "AS">;
