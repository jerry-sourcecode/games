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
    /** 巨型蜘蛛：下一次攻击额外消耗的能量（打完后清零） */
    tax?: number;
    /** 刺客（伏击第二张）：初始伤害结算两次 */
    doubleInitial?: boolean;
    /** 剧情战斗的额外胜利奖励：额外战利品张数 / 金币（简陋小屋） */
    bonusLoot?: number;
    bonusGold?: number;
    /** 首次攻击加成（哀嚎深渊的伏击 / 凶残遭遇） */
    firstAttackBonus?: number;
    firstAttackUsed?: boolean;
    /** 沉默药水：敌人的特殊能力被封锁 */
    silenced?: boolean;
    /** 骨噬者：附着在你身上，你的攻击回合受到 1 点伤害 */
    attached?: boolean;
    /** 暗影刺客：化为液体并洗回牌堆（本场战斗无奖励） */
    escaped?: boolean;
    /** 吸收药水：每次躲过攻击累积的攻击加成 */
    attackBonus?: number;
    /** 潜能能量：每次躲过攻击回复的能量 */
    dodgeEnergy?: number;
    /** 吸收药水：本次战斗剩余的躲过次数可提供的加伤 */
    dodgeAttackBonus?: number;
    /** 相位移动：本次敌人攻击的闪避判定结果 */
    phaseShift?: number;
    /** 魅魔：已进行过一次魅惑判定 */
    charmResolved?: boolean;
    /** 狼血药剂：战斗结束后需要裁剪超出的生命 / 能量 */
    overflow?: boolean;
    /** 和事佬：和平结束战斗（无战利品） */
    peaceful?: boolean;
    /** 大卫·加拉哈德已在本场战斗中射过一箭 */
    davidShot?: boolean;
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

/** 一局里的一次玩家操作（调用 store 的某个操作方法） */
export interface IronHelmAction {
    fn: string;
    args: unknown[];
}

/** 回放数据：seed + 开局设置 + 行动序列 + 实际掷出的骰子结果 */
export interface IronHelmReplayV2 {
    version: 1;
    seed: number;
    heroId: string;
    expansions: string[];
    actions: IronHelmAction[];
    rolls: number[][];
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
    /** 新版可交互回放；旧记录没有这个字段 */
    replayV2?: IronHelmReplayV2;
}

export type SlotKey = Exclude<Slot, "AS">;
