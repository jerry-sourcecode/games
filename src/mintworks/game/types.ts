import type { AiId } from "../data/cards";

export type Owner = "player" | "ai";
export type Phase = "setup" | "development" | "maintenance" | "ended";
/** 初始难度：初学者 / 普通 / 提高 / 进阶 / 大师 */
export type DifficultyId =
    | "beginner"
    | "normal"
    | "improved"
    | "advanced"
    | "master";
export type LogTone = "info" | "good" | "bad" | "warn";
export type GameResult = "win" | "lose" | "draw";

export interface LogEntry {
    id: number;
    round: number;
    tone: LogTone;
    text: string;
}

export interface CardInstance {
    uid: string;
    /** 计划编号 1~21 */
    no: number;
    /** 是否已翻面成为建筑 */
    built: boolean;
    /** 放在卡上的薄荷（画廊） */
    mints: number;
}

export interface SlotState {
    owner: Owner;
    /** 本格上可归还银行的薄荷 */
    mints: number;
    /** 本次放置支付的总费用（团队力量按此计价） */
    spent: number;
    /** 瑞切尔在供应商消耗、直接移出游戏的薄荷 */
    burned?: boolean;
}

export interface LocationState {
    no: number;
    open: boolean;
    owner: Owner | null;
    slots: (SlotState | null)[];
}

export interface PlayerState {
    mints: number;
    cards: CardInstance[];
}

export interface AiState extends PlayerState {
    persona: AiId;
}

export interface MintState {
    version: number;
    savedAt: number;
    startedAt: number;
    phase: Phase;
    round: number;
    turn: Owner;
    firstPlayer: Owner;
    /** 领导委员会拿到标记后，下轮先手 */
    pendingFirstPlayer: Owner;
    player: PlayerState;
    ai: AiState;
    locations: LocationState[];
    deck: CardInstance[];
    supply: CardInstance[];
    /** 被瑞切尔移出游戏的薄荷总数 */
    burned: number;
    log: LogEntry[];
    endReason: string | null;
    forcedWinner: Owner | null;
    result: GameResult | null;
    advancedNo: number | null;
    /** 本局采用的初始难度（老存档缺省按普通处理） */
    difficulty?: DifficultyId;
    playerPassed: boolean;
    aiPassed: boolean;
    /** 玩家选择「跳过本轮」：本轮剩余行动不再参与，由 AI 继续行动直到本轮结束 */
    playerSkippedRound?: boolean;
}

export interface PlaceChoices {
    /** 供应商 / 建筑工 / 回收站选中的计划 */
    cardUid?: string;
    /** 跳蚤市场：自己的卡 */
    ownUid?: string;
    /** 跳蚤市场：供应堆的卡 */
    supplyUid?: string;
    /** 团队力量：目标地点 */
    target?: number;
    /** 团队力量复制供应商 / 建筑工 / 回收站时选中的计划 */
    tempCardUid?: string;
    /** 团队力量复制跳蚤市场：自己的卡 */
    tempOwnUid?: string;
    /** 团队力量复制跳蚤市场：供应堆的卡 */
    tempSupplyUid?: string;
}

export interface AiMove extends PlaceChoices {
    locationNo: number;
}

export interface PlaceCheck {
    ok: boolean;
    reason: string;
    cost: number | null;
    costText: string;
}

export interface ActionResult {
    ok: boolean;
    error?: string;
}
