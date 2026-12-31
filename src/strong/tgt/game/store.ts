import { computed, markRaw, ref, shallowRef, watch } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import { DIE_FACES, damageOf, shuffle } from "../../core/dice";
import type { DieColor, DieFace, DieState } from "../../core/types";
import { dismissDiceTable, rollDiceTable, type DiceRollRequest } from "../../data/diceTable";
import {
    playReplayDiceRolls,
    strongDiceTableView,
    type ReplayDiceRoll,
} from "../../data/replayDice";
import { waitDiceTableIdle } from "@/utils/diceTableIdle";
import {
    strongRandom,
    setStrongRandomSink,
    setStrongRandomSource,
} from "../../core/rng";
import {
    TGT_CONFLICTS,
    TGT_HEROES,
    TGT_PRIMUS,
    TGT_SCIONS,
    TGT_TACTICS,
    getConflict,
    getTgtHero,
    getTgtPrimus,
    getTgtScion,
    type ConflictKind,
    type TgtConflict,
    type TgtPrimus,
    type TgtReward,
    type TgtScion,
    type TgtTactic,
} from "../data/cards";
import { useTgtRecord } from "../data/record";
import { MAX_TGT_RANK, getTgtRank, useTgtRankStore } from "../data/rank";

export const TGT_SAVE_KEY = "strong:tgt:save";

export type TgtPhase = "setup" | "activate" | "strategy" | "settle" | "over";
export type TgtCombatKind = "normal" | "primus" | "scion";

/** 场上的一张敌人（冲突牌 / 竞争者 / 头目 / 蛇头） */
export interface TgtEnemy {
    uid: string;
    no: number;
    name: string;
    kind: ConflictKind | "primus" | "scion";
    life: number;
    maxLife: number;
    damage: number;
    skulls: number;
    influence: number;
    text?: string;
    reward?: TgtReward;
    rewardText?: string;
    item?: string;
    itemText?: string;
    rule?: TgtConflict["rule"];
    isPrimus: boolean;
    isScion: boolean;
    /** 九头蛇的蛇头（面朝下） */
    head?: boolean;
    /** 白色恶魔上方的恶敌 */
    foe?: boolean;
    defeated: boolean;
    colors: DieColor[];
    applied: number;
    appliedDice: string[];
    ignoreEffect?: boolean;
    /** 伤害改为「应用于它的骰子数」（冰清） */
    damageByApplied?: boolean;
    /** 本次交战首名激活 */
    firstActivated?: boolean;
    /** 本次交战它造成过伤害（杀戮卡清理惩罚） */
    dealtDamage?: boolean;
    /** 强悍之敌：生命已被翻倍 */
    doubled?: boolean;
}

/** 一摞营地：顶部冲突牌 + 底部的竞争者 */
export interface TgtCamp {
    /** 冲突牌，栈顶在数组末尾（pop = 取顶部） */
    cards: number[];
    primusNo: number | null;
}

/** 库存条目：战术 / 物品 / 机遇 / 竞争者战利品 */
export interface TgtItem {
    uid: string;
    kind: "tactic" | "item" | "opportunity" | "trophy";
    name: string;
    text: string;
    once: boolean;
    no?: number;
    /** 机遇：完成奖励与是否已完成 */
    reward?: TgtReward;
    rewardText?: string;
    done?: boolean;
    /** 战术类型 */
    tacticKind?: TgtTactic["kind"];
}

export interface Snapshot {
    phase: TgtPhase;
    round: number;
    hp: number;
    bonusStrategy: number;
    bonusRecover: number;
    pos: number | null;
    pendingMove: boolean;
    camps: TgtCamp[];
    active: TgtEnemy[];
    pool: DieState[];
    invested: DieState[];
    spent: DieState[];
    training: DieState[];
    inventory: TgtItem[];
    tacticArea?: number[];
    influence: number[];
    scionKept: number[];
    scionStore: DieState[];
    defeatedPrimus: number[];
    combatKind: TgtCombatKind; throwsUsed: number;
    pendingPicks: number;
    activatedThisRound: number;
    settleStep: number;
    recoveredThisStep: number;
    log: string[];
    result: "win" | "lose" | null;
    /** 本轮已应用的骰子颜色（判定用） */
    appliedThisStep: DieColor[];
    /** 交战开始时的生命（流星锤手等） */
    combatStartHp: number;
    /** 每个应用环节的统计 */
    appliedThisRound: number;
    scionDefeated: boolean;
    endgameReady: boolean;
    hpLossPending: { reason: string; amount: number }[];
    pendingStartChoice?: { uid: string; name: string }[];
    appliedSteps?: number;
    extraMove?: boolean;
    markMoveItem?: string | null;
    primusStartHp?: number;
    opp26Armed?: boolean;
    opp31Active?: boolean;
    skullSurvived?: boolean;
    combatStartDone?: boolean;
    /** 难度等级 Rank（存档用） */
    rank?: number;
    pendingSport?: {
        uid: string;
        name: string;
        reward?: TgtReward;
        rewardText?: string;
        item?: string;
        itemText?: string;
    }[];
    attrDamage?: { total: number; left: number } | null;
    demonFoes?: number;
    calRecruited?: boolean;
    hydraOffered?: boolean;
    campPicks?: { kind: "bloodshed" | "sport" | "conflict" | "opportunity"; reason: string }[];
    /** 反应式物品 / 战术的待询问队列（回放帧需要还原界面提示） */
    reactionOffers?: { uid: string; kind: "heal2" | "daze" | "regeneration" | "rerollRecover"; title: string }[];
    pendingDrain?: { cardName: string; amount: number; options: ("hp" | "strategy" | "recover")[] }[];
    dazeIgnoreUid?: string | null;
    regenIgnoreUid?: string | null;
    spectateState?: {
        cardNo: number;
        campIndex: number;
        step: "roll" | "choose";
        color?: DieColor;
        hit?: boolean;
    } | null;
    spectateReward?: boolean;
    /** 维拉戈「矢志不渝」开局待决：属性 +3 与招募/加强 2 颗骰子 */
    vigaroSetup?: { attrLeft: number; diceLeft: number; mode: "recruit" | "upgrade" | null } | null;
}

/** 回放中的一步：动作名、参数、展示文案、随机数与骰盘落点 */
export interface TgtReplayAction {
    fn: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    args: any[];
    label: string;
    rand: number[];
    rolls: (number[] | null)[];
}

/** 崇高胜利回放数据（存进战绩记录） */
export interface TgtReplayV2 {
    version: 1;
    hero: number;
    scion: number;
    primus: number[];
    tactic: number;
    rank: number;
    startRand: number[];
    actions: TgtReplayAction[];
}

export interface TgtReplayFrame {
    label: string;
    state: Snapshot;
    /** 该步掷过的骰子（回放时重放 3D 骰盘） */
    rolls?: ReplayDiceRoll[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function cloneArgs(args: unknown[]): any[] {
    return args.map((arg) => {
        if (arg === undefined) return undefined;
        try {
            return JSON.parse(JSON.stringify(arg)) as unknown;
        } catch {
            return arg;
        }
    });
}

const COLORS: DieColor[] = ["yellow", "green", "blue", "purple", "red"];
export const COLOR_CN: Record<DieColor, string> = {
    yellow: "黄",
    green: "绿",
    blue: "蓝",
    purple: "紫",
    red: "红",
};

/** 起始 9 颗：1 红 / 2 紫 / 2 蓝 / 2 绿 / 2 黄；其余 8 颗在训练场 */
const START_POOL: DieColor[] = [
    "red",
    "purple",
    "purple",
    "blue",
    "blue",
    "green",
    "green",
    "yellow",
    "yellow",
];
const TRAINING_POOL: DieColor[] = [
    "purple",
    "purple",
    "blue",
    "blue",
    "green",
    "green",
    "yellow",
    "yellow",
];

/**
 * 火山的 9 个营地（编号 1~9，下标 0~8），9 = 山顶头目。相对位置（规则书地图）：
 *
 * ```
 *             10
 *         4       3
 *     9      2        8
 * 1     6    5       7
 * ```
 *
 * 这里按「山脚 → 上段」列出每一排（左 → 右）的营地下标。
 */
export const CAMP_ROWS: number[][] = [
    [0, 5, 4, 6], // 1 6 5 7
    [8, 1, 7], // 9 2 8
    [3, 2], // 4 3
];
export const SCION_CAMP = 9;

/** 相邻营地：同一排左右相邻 + 斜上方 / 斜下方相邻 */
export const CAMP_ADJACENCY: Record<number, number[]> = {
    0: [5, 8], // 1 → 6 / 9
    5: [0, 4, 8, 1], // 6 → 1 / 5 / 9 / 2
    4: [5, 6, 1, 7], // 5 → 6 / 7 / 2 / 8
    6: [4, 7], // 7 → 5 / 8
    8: [0, 5, 3, 1], // 9 → 1 / 6 / 4 / 2
    1: [5, 4, 3, 2, 8, 7], // 2 → 6 / 5 / 4 / 3 / 9 / 8
    7: [4, 6, 2, 1], // 8 → 5 / 7 / 3 / 2
    3: [8, 1, 9, 2], // 4 → 9 / 2 / 山顶 / 3
    2: [1, 7, 9, 3], // 3 → 2 / 8 / 山顶 / 4
    9: [3, 2], // 山顶 → 4 / 3
};

/** 第一轮可以落在的山脚营地 */
export const FOOT_CAMPS = [0, 5, 4, 6];

let uidSeed = 0;
function uid(prefix: string) {
    uidSeed += 1;
    return `${prefix}-${uidSeed}`;
}

function makeDice(colors: DieColor[], prefix: string): DieState[] {
    return colors.map((color, index) => ({
        id: `${prefix}-${color}-${index}`,
        color,
        face: null,
        used: false,
    }));
}

/** ∞ 效果的物品（不弃置）；其余冲突物品都是一次性 */
const INFINITE_ITEMS = new Set(["标枪", "再生", "流星锤", "吸血鬼之力"]);

export const useTgtGame = defineStore("tgtGame", () => {
    /* ---------- 设置 ---------- */
    const heroNo = ref(1);
    const scionNo = ref(1);
    /** 本局的 3 名竞争者（来自未选中的英雄） */
    const primusNos = ref<number[]>([]);
    /** 起手战术 */
    const tacticNo = ref(1);

    const hero = computed(() => getTgtHero(heroNo.value));
    const scion = computed(() => getTgtScion(scionNo.value));

    /* ---------- 对局状态 ---------- */
    const phase = ref<TgtPhase>("setup");
    const round = ref(0);
    const hp = ref(0);
    const bonusStrategy = ref(0);
    const bonusRecover = ref(0);
    const pos = ref<number | null>(null);
    const pendingMove = ref(false);
    const camps = ref<TgtCamp[]>([]);
    const active = ref<TgtEnemy[]>([]);
    const pool = ref<DieState[]>([]);
    const invested = ref<DieState[]>([]);
    const spent = ref<DieState[]>([]);
    const training = ref<DieState[]>([]);
    const inventory = ref<TgtItem[]>([]);
    /** 战术区：没被选作起手的 3 张战术，奖励「获得战术」时从这里取 */
    const tacticArea = ref<number[]>([]);
    /** 头目影响牌堆（存冲突牌编号） */
    const influence = ref<number[]>([]);
    /** 头目旁留存的观战牌（九头蛇 / 伊察姆卡拜因） */
    const scionKept = ref<number[]>([]);
    /** 卡利俄佩上方的骰子 */
    const scionStore = ref<DieState[]>([]);
    const defeatedPrimus = ref<number[]>([]);
    const combatKind = ref<TgtCombatKind>("normal");
    const throwsUsed = ref(0);
    const pendingPicks = ref(0);
    const activatedThisRound = ref(0);
    const settleStep = ref(1);
    const recoveredThisStep = ref(0);
    const appliedThisStep = ref<DieColor[]>([]);
    const combatStartHp = ref(0);
    const appliedThisRound = ref(0);
    const scionDefeated = ref(false);
    const endgameReady = ref(false);
    /** 小型盔甲式的「生命损失待结算」队列（头目让任意属性 -1 时用不到，留作通用） */
    const hpLossPending = ref<{ reason: string; amount: number }[]>([]);
    /** 【起始】「-1 生命 或 弃置 1 个物品」的待选择列表 */
    const pendingStartChoice = ref<{ uid: string; name: string }[]>([]);
    /** 竞技卡奖励替换：击败时挂起，等玩家选原奖励 / 招募 1 骰 / 取 1 战术 */
    const pendingSport = ref<
        {
            uid: string;
            name: string;
            reward?: TgtReward;
            rewardText?: string;
            item?: string;
            itemText?: string;
        }[]
    >([]);
    /** 坎马卓兹：承受伤害可以摊到其它属性，left 为还没分配的伤害 */
    const attrDamage = ref<{ total: number; left: number } | null>(null);
    /** 白色恶魔上方因观战而累积的恶敌数量（终局时按此数登场） */
    const demonFoes = ref(0);
    /** 卡利俄佩：本个恢复环节是否已经招募过她上方的骰子 */
    const calRecruited = ref(false);
    /** 九头蛇：本次结算是否已经停过一次消耗环节 */
    const hydraOffered = ref(false);
    /** 本场交战已经结束过几个「应用骰子环节」 */
    const appliedSteps = ref(0);
    /** 火山泥流：本轮的免费移动 */
    const extraMove = ref(false);
    /** 马克胡特：等待选择来源 / 目标的物品 */
    const markMoveItem = ref<string | null>(null);
    /** 竞争者战开始时的生命（一息尚存用） */
    const primusStartHp = ref(0);
    /** 强悍之敌：本场交战的一名杀戮敌人生命已翻倍 */
    const opp26Armed = ref(false);
    /** 贪婪：本场实行「每击败 1 名敌人，其他敌人 +2 生命」 */
    const opp31Active = ref(false);
    /** 本次交战出现过额外随从（倍增用） */
    const skullSurvived = ref(false);
    /** 本场交战的【起始】效果是否已经结算过 */
    const combatStartDone = ref(false);

    const log = ref<string[]>([]);
    const result = ref<"win" | "lose" | null>(null);
    const notice = ref<{ id: number; text: string } | null>(null);
    let noticeSeed = 0;

    /* ---------- 回放 ---------- */
    const replayMode = ref(false);
    const replayIndex = ref(0);
    const replayFrames = shallowRef<TgtReplayFrame[]>([]);
    let liveStartRand: number[] = [];
    let liveActions: TgtReplayAction[] = [];
    let replayAvailable = false;
    let liveHeroNo = 1;
    let liveScionNo = 1;
    let livePrimus: number[] = [];
    let liveTacticNo = 1;
    let liveRank = 1;
    let recCtx: { rand: number[]; rolls: (number[] | null)[] } | null = null;
    let replayCtx: { rand: number[]; rolls: (number[] | null)[] } | null = null;
    /** 正在重建的那一帧里掷出的骰子 */
    let replayFrameRolls: ReplayDiceRoll[] = [];
    let applyingFrame = false;
    let restoringState = false;
    /** 回放切帧令牌：每次切帧 / 退出回放自增，作废尚未完成的「先播骰盘、后改局面」流程 */
    let replayRollToken = 0;

    /** 作废进行中的回放掷骰流程并收起骰盘（退出回放 / 复位 / 读档 / 重开时用） */
    function cancelReplayRolls() {
        replayRollToken += 1;
        dismissDiceTable();
    }

    function resetRandomEnv() {
        setStrongRandomSource(null);
        setStrongRandomSink(null);
        recCtx = null;
        replayCtx = null;
    }

    /** 清掉不属于 newGame 重置范围的临时选择 / 询问状态 */
    function resetTransientChoices() {
        campPickQueue.value = [];
        reactionOffers.value = [];
        pendingDrain.value = [];
        dazeIgnoreUid.value = null;
        regenIgnoreUid.value = null;
        spectateState.value = null;
        spectateReward.value = false;
        vigaroSetup.value = null;
    }

    /** 骰盘封装：录制时记录落点；回放时按记录直接回调，跳过 3D 动画 */
    async function rollOnTable(
        requests: DiceRollRequest[],
        onSettled: (landed: number[]) => void,
    ): Promise<boolean> {
        if (replayCtx) {
            const landed = replayCtx.rolls.shift();
            if (!landed) return false;
            replayFrameRolls.push({
                requests: requests.map((request) => ({ ...request })),
                landed: [...landed],
            });
            onSettled([...landed]);
            return true;
        }
        const ctx = recCtx;
        let settled = false;
        const ok = await rollDiceTable(requests, (landed) => {
            settled = true;
            ctx?.rolls.push([...landed]);
            onSettled(landed);
        });
        if (!ok && !settled) ctx?.rolls.push(null);
        return ok;
    }

    function actionLabel(name: string, args: unknown[]): string {
        const allDice = () => [
            ...pool.value,
            ...invested.value,
            ...spent.value,
            ...training.value,
            ...scionStore.value,
        ];
        const dieName = (id: unknown) => {
            const die = allDice().find((item) => item.id === id);
            return die ? `${COLOR_CN[die.color]}骰` : "骰子";
        };
        const cardName = (uid: unknown) =>
            active.value.find((card) => card.uid === uid)?.name ?? "敌人";
        const itemName = (uid: unknown) =>
            inventory.value.find((item) => item.uid === uid)?.name ?? "物品";
        const attrName = (kind: unknown) =>
            kind === "hp" ? "生命" : kind === "strategy" ? "策略" : kind === "recover" ? "恢复" : String(kind);
        switch (name) {
            case "resolveStartChoice":
                return `交战开始：${args[0] === "hp" ? "失去 1 生命" : "弃置 1 个物品"}`;
            case "resolveSportChoice":
                return `竞技奖励：${args[0] === "reward" ? "原奖励" : args[0] === "recruit" ? "招募 1 骰" : "取 1 战术"}`;
            case "jiumaAbsorb":
                return `九马：以${attrName(args[0])}承受伤害`;
            case "jiumaAbsorbAll":
                return "九马：全部由生命承受";
            case "hydraBulkHeal":
                return "九头蛇：批量治疗";
            case "calRecruit":
                return "卡利俄佩：招募骰子";
            case "moveCampTop":
                return `火山泥流：营地 ${Number(args[0]) + 1} → 营地 ${Number(args[1]) + 1}`;
            case "burnHitForInfluence":
                return "焚烧命中换取头目影响";
            case "clearCalDice":
                return "清空卡利俄佩上的骰子";
            case "useFlail":
                return "使用流星锤";
            case "useJavelin":
                return "使用标枪";
            case "useSpikedArmor":
                return "使用尖刺护甲";
            case "withdrawDie":
                return `撤回${dieName((args[0] as DieState | undefined)?.id)}`;
            case "autoGainAttr":
                return `${String(args[1] ?? "属性提升")}：+${Number(args[0])} 属性`;
            case "autoDropAllAttr":
                return `${String(args[1] ?? "属性下降")}：全属性 -${Number(args[0])}`;
            case "moveTo":
                return `移动到营地 ${Number(args[0]) + 1}`;
            case "activateCamp":
                return `激活营地 ${pos.value === null ? "?" : pos.value + 1} 顶牌`;
            case "activateExtra":
                return `额外激活营地 ${Number(args[0]) + 1}`;
            case "skipExtra":
                return "跳过额外激活";
            case "spectate":
                return `观战营地 ${pos.value === null ? "?" : pos.value + 1} 顶牌`;
            case "spectateRoll":
                return `观战判定：投${COLOR_CN[args[0] as DieColor] ?? "?"}骰`;
            case "spectatePenalty":
                return `观战惩罚：${attrName(args[0])}`;
            case "finishSpectate":
                return "完成观战";
            case "takeSpectateReward":
                return `观战奖励：${String(args[0])}`;
            case "startStrategy":
                return "开始策略阶段";
            case "toggleInvest":
                return pool.value.some((die) => die.id === args[0])
                    ? `投入${dieName(args[0])}`
                    : `撤回${dieName(args[0])}`;
            case "rollInvested":
                return `投掷骰子（第 ${throwsUsed.value + 1} 次）`;
            case "applyDice":
                return `应用骰子 → ${cardName(args[1])}`;
            case "toSettlement":
                return "进入结算阶段";
            case "recoverPick":
                return `恢复${dieName(args[0])}`;
            case "settleNext":
                return "结算：继续下一步";
            case "recruit":
                return `训练场：招募${dieName(args[0])}`;
            case "abolish":
                return `废除${dieName(args[0])}`;
            case "shiftDie":
                return `${args[1] === "up" ? "强化" : "弱化"}${dieName(args[0])}`;
            case "weakenForHp":
                return `以生命为代价弱化${dieName(args[0])}`;
            case "useItem":
                return `使用物品「${itemName(args[0])}」`;
            case "discardItem":
                return `弃置物品「${itemName(args[0])}」`;
            case "gainTactic":
                return "获得战术牌";
            case "completeOpportunity":
                return `完成机遇「${itemName(args[0])}」`;
            case "acceptReaction":
                return `使用反应牌：${reactionOffer.value?.title ?? ""}`;
            case "declineReaction":
                return "放弃反应牌";
            case "resolveDrain":
                return `属性流失：选择${attrName(args[0])}`;
            case "chooseVigaroAttr":
                return `矢志不渝：${attrName(args[0])} +1`;
            case "chooseVigaroDiceMode":
                return `矢志不渝：选择${args[0] === "recruit" ? "招募" : "加强"}`;
            case "chooseVigaroRecruit":
                return "矢志不渝：招募骰子";
            case "chooseVigaroUpgrade":
                return "矢志不渝：加强骰子";
            case "resolveCampPick":
                return `营地选择：营地 ${Number(args[0]) + 1}`;
            case "skipCampPick":
                return "跳过营地选择";
            default:
                return name;
        }
    }

    function act<T extends (...args: any[]) => any>(name: string, raw: T): T {
        const wrapped = (...args: Parameters<T>): ReturnType<T> => {
            if (replayMode.value) return raw(...args) as ReturnType<T>;
            let entry: TgtReplayAction | null = null;
            if (replayAvailable) {
                entry = {
                    fn: name,
                    args: cloneArgs(args),
                    label: actionLabel(name, args),
                    rand: [],
                    rolls: [],
                };
                liveActions.push(entry);
                recCtx = entry;
                setStrongRandomSource(null);
                const target = entry;
                setStrongRandomSink((value) => {
                    target.rand.push(value);
                });
            }
            const cleanup = () => {
                if (!entry) return;
                if (recCtx === entry) recCtx = null;
                setStrongRandomSink(null);
            };
            let result: ReturnType<T>;
            try {
                result = raw(...args) as ReturnType<T>;
            } catch (error) {
                cleanup();
                throw error;
            }
            if (
                result &&
                typeof (result as { then?: unknown }).then === "function"
            ) {
                return (result as Promise<unknown>).then(
                    (value) => {
                        cleanup();
                        return value;
                    },
                    (error) => {
                        cleanup();
                        throw error;
                    },
                ) as ReturnType<T>;
            }
            cleanup();
            return result;
        };
        return wrapped as T;
    }

    function wrapAll<T extends Record<string, (...args: any[]) => any>>(fns: T): T {
        const out: Record<string, (...args: any[]) => any> = {};
        for (const key of Object.keys(fns)) {
            out[key] = act(key, fns[key]!);
        }
        return out as T;
    }

    /** 观战状态机 */
    const spectateState = ref<{
        cardNo: number;
        campIndex: number;
        step: "roll" | "choose";
        color?: DieColor;
        hit?: boolean;
    } | null>(null);

    /* ---------- 反应式物品 / 战术：条件满足时才询问 ---------- */
    type ReactionKind = "heal2" | "daze" | "regeneration" | "rerollRecover";
    const reactionOffers = ref<{ uid: string; kind: ReactionKind; title: string }[]>([]);
    const reactionOffer = computed(() => reactionOffers.value[0] ?? null);
    /** 「眩晕」本环节要忽略的敌人 */
    const dazeIgnoreUid = ref<string | null>(null);
    /** 「再生」本环节要忽略的敌人 */
    const regenIgnoreUid = ref<string | null>(null);
    /** 受到这次生命扣减后不允许使用「生命力强化」 */
    let suppressHeal2 = false;
    /** 本环节是否已经问过反应式物品 */
    let reactionStepAsked = false;

    /* ---------- 「-1 生命 / -1 属性 / -1 骰子」的选择 ---------- */
    type DrainOption = "hp" | "strategy" | "recover";
    const ATTR_CN: Record<DrainOption, string> = {
        hp: "生命",
        strategy: "策略",
        recover: "恢复",
    };
    const pendingDrain = ref<
        { cardName: string; amount: number; options: DrainOption[] }[]
    >([]);
    const drainChoice = computed(() => pendingDrain.value[0] ?? null);

    /* ---------- 维拉戈「矢志不渝」：开局属性 +3 与招募/加强 2 颗骰子，全部由玩家点选 ---------- */
    const vigaroSetup = ref<{
        attrLeft: number;
        diceLeft: number;
        mode: "recruit" | "upgrade" | null;
    } | null>(null);

    /** 当前可选的属性 +1 项（已达上限则禁用） */
    function vigaroAttrOptions() {
        return [
            { key: "hp" as const, label: "生命 +1", value: hp.value, cap: hpCap.value },
            { key: "strategy" as const, label: "策略 +1", value: strategyRate.value, cap: 6 },
            { key: "recover" as const, label: "恢复 +1", value: recoverRate.value, cap: 6 },
        ].map((entry) => ({ ...entry, disabled: entry.value >= entry.cap }));
    }

    /** 「加强」时可选的骰池骰子：训练场必须有更高一级的同色骰子 */
    function vigaroUpgradeOptions() {
        return pool.value.filter((die) => {
            const next = COLORS[COLORS.indexOf(die.color) + 1];
            return !!next && training.value.some((candidate) => candidate.color === next);
        });
    }

    /** 招募时可选的训练场骰子：规则要求取最弱的一颗 */
    function vigaroRecruitOptions() {
        const weakest = Math.min(...training.value.map((die) => COLORS.indexOf(die.color)));
        return training.value.filter((die) => COLORS.indexOf(die.color) === weakest);
    }

    function canDrain(option: DrainOption): boolean {
        if (option === "hp") return hp.value > 1;
        if (option === "strategy") return strategyRate.value > 1;
        if (option === "recover") return recoverRate.value > 1;
        return pool.value.length + training.value.length > 0;
    }

    function resolveDrain(option: DrainOption) {
        const entry = drainChoice.value;
        if (!entry) return;
        if (!entry.options.includes(option)) {
            notify("卡面不允许这一项");
            return;
        }
        if (!canDrain(option)) {
            notify(`没法再减少【${ATTR_CN[option]}】`);
            return;
        }
        if (option === "hp") {
            hp.value -= 1;
            say(`　${entry.cardName}：-1【生命】（${Math.max(0, hp.value)}）`);
            if (hp.value < 1) {
                pendingDrain.value = [];
                finish("lose");
                return;
            }
        } else if (option === "strategy") {
            bonusStrategy.value -= 1;
            say(`　${entry.cardName}：-1【策略】（现为 ${strategyRate.value}）`);
        } else if (option === "recover") {
            bonusRecover.value -= 1;
            say(`　${entry.cardName}：-1【恢复】（现为 ${recoverRate.value}）`);
        }
        pendingDrain.value = pendingDrain.value.slice(1);
        if (!pendingDrain.value.length && phase.value === "settle") runSettlement();
    }

    /** 矢志不渝：玩家选择一项属性 +1（共 3 次） */
    function chooseVigaroAttr(attr: DrainOption) {
        const state = vigaroSetup.value;
        if (!state || state.attrLeft <= 0) return;
        const opt = vigaroAttrOptions().find((entry) => entry.key === attr);
        if (!opt || opt.disabled) {
            notify(`无法再增加【${ATTR_CN[attr]}】`);
            return;
        }
        if (attr === "hp") hp.value += 1;
        else if (attr === "strategy") bonusStrategy.value += 1;
        else bonusRecover.value += 1;
        say(`矢志不渝：${ATTR_CN[attr]} +1（现为 ${opt.value + 1}）`);
        state.attrLeft -= 1;
        if (state.attrLeft <= 0) state.mode = null;
    }

    /** 矢志不渝：玩家在「招募 1 颗最弱骰子」与「加强 1 颗骰子」间选择（共 2 次） */
    function chooseVigaroDiceMode(mode: "recruit" | "upgrade") {
        const state = vigaroSetup.value;
        if (!state || state.attrLeft > 0 || state.diceLeft <= 0) return;
        if (mode === "recruit" && !vigaroRecruitOptions().length) {
            notify("训练场已空，无法招募");
            return;
        }
        if (mode === "upgrade" && !vigaroUpgradeOptions().length) {
            notify("没有可以加强的骰子");
            return;
        }
        state.mode = mode;
    }

    /** 矢志不渝：选定加强的目标骰子（训练场自动换成高一级同色骰） */
    function chooseVigaroUpgrade(dieId: string) {
        const state = vigaroSetup.value;
        if (!state || state.mode !== "upgrade" || state.diceLeft <= 0) return;
        const die = vigaroUpgradeOptions().find((entry) => entry.id === dieId);
        if (!die) {
            notify("这颗骰子无法加强");
            return;
        }
        const next = COLORS[COLORS.indexOf(die.color) + 1]!;
        const candidate = training.value.find((entry) => entry.color === next);
        if (!candidate) return;
        pool.value = pool.value.filter((entry) => entry.id !== die.id);
        training.value = training.value.filter((entry) => entry.id !== candidate.id);
        training.value = [...training.value, { ...die, face: null, used: false }];
        pool.value = [...pool.value, { ...candidate, face: null, used: false }];
        say(`矢志不渝：加强 ${COLOR_CN[die.color]}色 → ${COLOR_CN[next]}色骰子`);
        state.diceLeft -= 1;
        state.mode = null;
        if (state.diceLeft <= 0) vigaroSetup.value = null;
    }

    /** 矢志不渝：确认招募训练场最弱的 1 颗骰子 */
    function chooseVigaroRecruit(dieId: string) {
        const state = vigaroSetup.value;
        if (!state || state.mode !== "recruit" || state.diceLeft <= 0) return;
        const die = vigaroRecruitOptions().find((entry) => entry.id === dieId);
        if (!die) {
            notify("招募时必须先拿训练场最弱的骰子");
            return;
        }
        training.value = training.value.filter((entry) => entry.id !== die.id);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        say(`矢志不渝：招募 ${COLOR_CN[die.color]}色骰子`);
        state.diceLeft -= 1;
        state.mode = null;
        if (state.diceLeft <= 0) vigaroSetup.value = null;
    }

    function offerReaction(kind: ReactionKind, title: string) {
        const item = inventory.value.find((entry) => {
            if (entry.done) return false;
            if (kind === "regeneration") return entry.name === "再生";
            return entry.kind === "tactic" && entry.tacticKind === kind;
        });
        if (!item) return;
        if (reactionOffers.value.some((entry) => entry.uid === item.uid)) return;
        reactionOffers.value = [...reactionOffers.value, { uid: item.uid, kind, title }];
    }

    function resumeAfterReaction() {
        if (!reactionOffers.value.length && phase.value === "settle") runSettlement();
    }

    function acceptReaction() {
        const offer = reactionOffer.value;
        if (!offer) return;
        const item = inventory.value.find((entry) => entry.uid === offer.uid);
        if (!item) {
            reactionOffers.value = reactionOffers.value.slice(1);
            resumeAfterReaction();
            return;
        }
        if (offer.kind === "heal2") {
            hp.value = Math.min(hpCap.value, hp.value + 2);
            say("生命力强化：+2【生命】");
        } else if (offer.kind === "daze") {
            const target = [...aliveEnemies.value]
                .filter((card) => !card.isScion)
                .sort((a, b) => b.damage - a.damage)[0] ?? aliveEnemies.value[0];
            if (!target) {
                notify("场上没有可指定的敌人");
                reactionOffers.value = reactionOffers.value.slice(1);
                resumeAfterReaction();
                return;
            }
            dazeIgnoreUid.value = target.uid;
            say(`眩晕：本环节「${target.name}」的【伤害】减至 0`);
        } else if (offer.kind === "regeneration") {
            const target = aliveEnemies.value.find((card) => !card.isScion && card.damage > 0);
            const spare = invested.value.find((die) => !die.used);
            if (!target || !spare) {
                notify("没有可撤回的骰子或可忽略的敌人");
                reactionOffers.value = reactionOffers.value.slice(1);
                resumeAfterReaction();
                return;
            }
            withdrawDie(spare);
            regenIgnoreUid.value = target.uid;
            say(`再生：撤回 1 颗骰子，本环节忽略「${target.name}」的伤害`);
        } else if (offer.kind === "rerollRecover") {
            const unapplied = invested.value.filter((die) => !die.used);
            for (const die of unapplied) {
                const faces = DIE_FACES[die.color];
                die.face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            }
            say(`肾上腺素：重掷了 ${unapplied.length} 颗未应用骰子`);
            recoverPickAny(2);
        }
        reactionOffers.value = reactionOffers.value.slice(1);
        if (item.kind === "tactic") consumeItem(item);
        resumeAfterReaction();
    }

    function declineReaction() {
        if (!reactionOffer.value) return;
        reactionOffers.value = reactionOffers.value.slice(1);
        resumeAfterReaction();
    }

    /** 生命减少后询问是否使用「生命力强化」 */
    watch(
        hp,
        (now, prev) => {
            if (now >= prev) return;
            if (!now || result.value) return;
            if (suppressHeal2) return;
            if (restoringState || applyingFrame) return;
            if (phase.value === "activate" && round.value === 0) return;
            offerReaction("heal2", "生命减少后：+2【生命】");
        },
        { flush: "sync" },
    );

    /* ---------- 派生 ---------- */
    const strategyRate = computed(() =>
        Math.max(1, Math.min(6, hero.value.strategy + bonusStrategy.value)),
    );
    const recoverRate = computed(() =>
        Math.max(1, Math.min(6, hero.value.recover + bonusRecover.value)),
    );
    const hpCap = computed(() => hero.value.hpCap ?? 6);
    const inventoryCap = computed(() => strategyRate.value);
    const throwsLeft = computed(() => Math.max(0, strategyRate.value - throwsUsed.value));
    const aliveEnemies = computed(() => active.value.filter((card) => !card.defeated));
    const isEndgameFight = computed(() => combatKind.value !== "normal");
    const influenceCount = computed(() => influence.value.length);
    const totalInfluenceOnCards = computed(
        () =>
            active.value.reduce((sum, card) => sum + (card.influence ?? 0), 0) +
            influence.value.length,
    );
    const headCards = computed(() => active.value.filter((card) => card.head && !card.defeated));
    const scionCard = computed(() => active.value.find((card) => card.isScion) ?? null);
    const foeCard = computed(() => active.value.find((card) => card.foe && !card.defeated) ?? null);
    const campTops = computed(() =>
        camps.value.map((camp, index) => ({
            index,
            conflict:
                camp.cards.length > 0 ? getConflict(camp.cards[camp.cards.length - 1]!) : null,
            primusNo: camp.cards.length === 0 ? camp.primusNo : null,
        })),
    );
    const opportunities = computed(() =>
        inventory.value.filter((item) => item.kind === "opportunity"),
    );
    const unfinishedOpportunities = computed(
        () => opportunities.value.filter((item) => !item.done).length,
    );
    /** 上帝之酒：覆盖在英雄卡上时英雄技能失效 */
    const heroDisabled = computed(() =>
        opportunities.value.some((item) => item.no === 27 && !item.done),
    );
    /** 实际生效的英雄天赋（上帝之酒会临时关掉） */
    const talent = computed(() =>
        heroDisabled.value ? null : (hero.value.talentKind ?? null),
    );
    /** 拥有某类物品（按名字） */
    function hasItem(name: string) {
        return inventory.value.some((item) => item.name === name);
    }
    /** 可以「忽略 1 个灾祸」的物品 */
    function baneIgnoreItem() {
        return inventory.value.find(
            (item) => item.kind === "item" && /忽略 1 个灾祸/.test(item.text),
        );
    }
    /** 完成某个编号的机遇（若在库存且未完成） */
    function completeOpportunityByNo(no: number) {
        const item = inventory.value.find(
            (entry) => entry.kind === "opportunity" && entry.no === no && !entry.done,
        );
        if (!item) return false;
        completeOpportunity(item.uid);
        return true;
    }
    /** 本场战斗里的限制（来自在场敌人） */
    const combatRules = computed(() => {
        const list = active.value.filter((card) => !card.defeated && !card.ignoreEffect);
        const banned = new Set<DieColor>();
        let noItem = false;
        let noHitApply = false;
        let noCritApply = false;
        const noRecover = new Set<DieColor>();
        for (const card of list) {
            for (const color of card.rule?.banColors ?? []) banned.add(color);
            for (const color of card.rule?.noRecoverColors ?? []) noRecover.add(color);
            if (card.rule?.noItem) noItem = true;
            if (card.rule?.noHitApply) noHitApply = true;
            if (card.rule?.noCritApply) noCritApply = true;
            if (card.isPrimus) {
                for (const color of getTgtPrimus(card.no).rule?.banColors ?? []) banned.add(color);
                if (getTgtPrimus(card.no).rule?.noItem) noItem = true;
            }
        }
        // 科莱穆斯：命中与未命中互换
        const swapFaces = Boolean(
            active.value.some((card) => card.isScion && card.no === 6 && !card.defeated),
        );
        // 伊察姆卡拜因：【暴击】不可应用于敌人（只能废除来弃影响堆）
        const burnOnly = active.value.some(
            (card) => card.isScion && card.no === 8 && !card.defeated,
        );
        return {
            bannedColors: [...banned],
            noRecoverColors: [...noRecover],
            noItem,
            noHitApply,
            noCritApply: noCritApply || burnOnly,
            swapFaces,
            burnOnly,
        };
    }); const mustMove = computed(() => phase.value === "activate" && pendingMove.value);
    const canChooseCamp = computed(() => mustMove.value || pos.value === null);

    /* ---------- 基础 ---------- */
    function say(text: string) {
        log.value = [...log.value, text];
    }

    function notify(text: string) {
        if (replayMode.value) return;
        noticeSeed += 1;
        notice.value = { id: noticeSeed, text };
    }

    /** 一回合内允许的「应用骰子」伤害（科莱穆斯会调换命中/未命中） */
    function dieDamage(die: DieState) {
        const base = damageOf(die.face);
        if (!combatRules.value.swapFaces) return base;
        if (die.face === "hit" || die.face === "crit") return 0;
        if (die.face === "miss") return 1;
        return base;
    }

    /** 是否算「命中」（科莱穆斯下未命中算命中） */
    function isHitFace(die: DieState) {
        const base = damageOf(die.face) > 0;
        if (!combatRules.value.swapFaces) return base;
        return die.face === "miss" || base;
    }

    /* ---------- 开局 ---------- */
    const rankPersist = useTgtRankStore();
    /** 难度等级 Rank（1~5），跨对局保存 */
    const rank = ref(rankPersist.rank);
    const rankInfo = computed(() => getTgtRank(rank.value));

    function newGame(pick?: {
        hero?: number;
        scion?: number;
        primus?: number[];
        tactic?: number;
        rank?: number;
    }) {
        if (pick?.hero) heroNo.value = pick.hero;
        if (pick?.scion) scionNo.value = pick.scion;
        if (pick?.primus) primusNos.value = [...pick.primus];
        if (pick?.tactic) tacticNo.value = pick.tactic;
        uidSeed = 0;
        if (pick?.rank) {
            rank.value = Math.max(1, Math.min(MAX_TGT_RANK, pick.rank));
            if (!replayMode.value) rankPersist.set(rank.value);
        }

        const deck = shuffle(TGT_CONFLICTS).map((card) => card.no);
        const size = Math.ceil(deck.length / 9);
        camps.value = Array.from({ length: 9 }, (_, index) => ({
            cards: deck.slice(index * size, (index + 1) * size).reverse(),
            primusNo: primusNos.value[index] ?? null,
        }));

        const colors = hero.value.poolOverride ?? START_POOL;
        pool.value = makeDice(colors, "pool");
        const used = new Map<DieColor, number>();
        for (const color of colors) used.set(color, (used.get(color) ?? 0) + 1);
        const rest: DieColor[] = [];
        for (const color of COLORS) {
            const total = color === "red" ? 1 : 4;
            const left = Math.max(0, total - (used.get(color) ?? 0));
            for (let i = 0; i < left; i += 1) rest.push(color);
        }
        training.value = makeDice(rest, "train");
        invested.value = [];
        spent.value = [];
        inventory.value = [];
        influence.value = [];
        scionKept.value = [];
        scionStore.value = [];
        defeatedPrimus.value = [];
        active.value = [];
        bonusStrategy.value = 0;
        bonusRecover.value = 0;
        hp.value = hero.value.hp;
        round.value = 0;
        pos.value = null;
        pendingMove.value = true;
        combatKind.value = "normal";
        throwsUsed.value = 0;
        pendingPicks.value = 0;
        activatedThisRound.value = 0;
        settleStep.value = 1;
        recoveredThisStep.value = 0;
        appliedThisStep.value = [];
        appliedThisRound.value = 0;
        combatStartHp.value = hp.value;
        scionDefeated.value = false;
        endgameReady.value = false;
        hpLossPending.value = [];
        spectateState.value = null;
        pendingSport.value = [];
        attrDamage.value = null;
        demonFoes.value = 0;
        calRecruited.value = false;
        hydraOffered.value = false;
        log.value = [];
        result.value = null;
        phase.value = "activate";

        // 起手战术
        const tactic = TGT_TACTICS.find((item) => item.no === tacticNo.value);
        tacticArea.value = TGT_TACTICS.filter((item) => item.no !== tacticNo.value).map(
            (item) => item.no,
        );
        if (tactic) {
            inventory.value = [
                ...inventory.value,
                {
                    uid: uid("tac"),
                    kind: "tactic",
                    name: tactic.name,
                    text: tactic.text,
                    once: true,
                    tacticKind: tactic.kind,
                },
            ];
        }

        // Rank 2+：搭好火山后，从若干摞顶部各移除 1 张；带【头目影响】的进影响堆，否则弃置并废除 1 颗单位骰
        const extraRemoval = rankInfo.value.extraRemoval;
        if (extraRemoval > 0) {
            const picks = shuffle(
                camps.value
                    .map((camp, index) => ({ camp, index }))
                    .filter((entry) => entry.camp.cards.length > 0),
            ).slice(0, extraRemoval);
            let abolished = 0;
            for (const entry of picks) {
                const no = entry.camp.cards.pop();
                if (no === undefined) continue;
                const card = getConflict(no);
                if (card && card.influence > 0) {
                    for (let i = 0; i < card.influence; i += 1) {
                        influence.value = [...influence.value, card.no];
                    }
                    say(`Rank ${rank.value}：营地 ${entry.index + 1} 顶部「${card.name}」进【头目影响】牌堆`);
                } else if (card) {
                    say(`Rank ${rank.value}：营地 ${entry.index + 1} 顶部「${card.name}」弃置`);
                    const die = pool.value[0];
                    if (die) {
                        pool.value = pool.value.slice(1);
                        training.value = [...training.value, { ...die, face: null, used: false }];
                        abolished += 1;
                    }
                }
            }
            if (abolished) say(`Rank ${rank.value}：因此废除 ${abolished} 颗骰子`);
        }

        // 维拉戈「矢志不渝」：开局属性总共 +3、招募或加强 2 颗骰子，逐项由玩家决定
        if (talent.value === "attr3") {
            vigaroSetup.value = { attrLeft: 3, diceLeft: 2, mode: null };
            say("矢志不渝：游戏开始时属性值总共 +3，随后招募或加强 2 颗骰子（请逐项选择）");
        }

        say(
            `难度等级 ${rank.value}「${rankInfo.value.title}」：本局要击败 ${rankInfo.value.primusCount} 名竞争者`,
        );
        say(`英雄 ${hero.value.name} 对阵头目「${scion.value.name}」`);
        say(`9 座营地各 ${size} 张冲突牌；竞争者：${primusNos.value.map((no) => getTgtHero(no).name).join("、")}`);
        say("第 1 轮：移动到山脚 4 个营地之一，然后激活或观战");
    }

    /** 属性值 +N：自动加到当前最低且未达上限的属性上 */
    function autoGainAttr(amount: number, reason = "属性提升") {
        let left = amount;
        while (left > 0) {
            const options = [
                { key: "hp" as const, value: hp.value, cap: hpCap.value, label: "【生命】" },
                { key: "strategy" as const, value: strategyRate.value, cap: 6, label: "【策略】" },
                { key: "recover" as const, value: recoverRate.value, cap: 6, label: "【恢复】" },
            ].filter((entry) => entry.value < entry.cap);
            if (!options.length) {
                say(`${reason}：属性都到上限了，${left} 点无法增加`);
                return;
            }
            options.sort((a, b) => a.value - b.value);
            const pick = options[0]!;
            if (pick.key === "hp") hp.value += 1;
            else if (pick.key === "strategy") bonusStrategy.value += 1;
            else bonusRecover.value += 1;
            say(`${reason}：${pick.label} +1`);
            left -= 1;
        }
    }

    /** 三种属性各 -1（最低 1） */
    function autoDropAllAttr(amount = 1, reason = "属性下降") {
        for (let i = 0; i < amount; i += 1) {
            if (hp.value > 1) hp.value -= 1;
            if (bonusStrategy.value + hero.value.strategy > 1) bonusStrategy.value -= 1;
            if (bonusRecover.value + hero.value.recover > 1) bonusRecover.value -= 1;
            say(`${reason}：三种属性各 -1`);
        }
    }

    /* ---------- 移动 ---------- */
    function adjacentCamps(from: number | null): number[] {
        if (from === null) return [...FOOT_CAMPS];
        return CAMP_ADJACENCY[from] ?? [];
    }

    /**
     * 卡牌进场时的【期间】效果：亡灵先知会让场上激活的竞争者 -1【敌人生命】。
     * 常规营地交战里没有竞争者，只有在头目战（如饕餮拉起竞争者、头目增援翻出亡灵先知）时才会触发。
     */
    function applyEnterEffects(enemy: TgtEnemy) {
        if (enemy.no !== 14 || enemy.defeated) return;
        const primus = active.value.find(
            (card) => card.kind === "primus" && !card.defeated && card.uid !== enemy.uid,
        );
        if (!primus) return;
        primus.life = Math.max(0, primus.life - 1);
        say(`亡灵先知：「${primus.name}」-1【敌人生命】（剩 ${primus.life}）`);
        if (primus.life <= 0) defeat(primus);
    }

    /** 这摞还有东西可打吗 */
    function campHasContent(index: number) {
        if (index === SCION_CAMP) return endgameReady.value && !scionDefeated.value;
        const camp = camps.value[index];
        if (!camp) return false;
        return camp.cards.length > 0 || camp.primusNo !== null;
    }

    function canMoveTo(index: number): boolean {
        if (phase.value !== "activate" || !canChooseCamp.value) return false;
        if (index === SCION_CAMP) return endgameReady.value && !scionDefeated.value;
        if (!campHasContent(index)) return false;
        if (pos.value === null) return FOOT_CAMPS.includes(index);
        if (extraMove.value) return true;
        const adj = CAMP_ADJACENCY[pos.value] ?? [];
        if (adj.includes(index)) return true;
        // 帕提亚人：顶部是机遇卡时可跳到任意营地
        if (talent.value === "farOpportunity") {
            const top = campTops.value[index]?.conflict;
            if (top && top.kind === "opportunity") return true;
        }
        // 相邻营地全空时允许走到任意还有卡的营地，避免卡死
        if (!adj.some((item) => campHasContent(item))) return true;
        return false;
    }

    function moveTo(index: number) {
        if (!canMoveTo(index)) {
            notify("只能移动到相邻（且还有卡）的营地");
            return;
        }
        pos.value = index;
        pendingMove.value = false;
        extraMove.value = false;
        if (index === SCION_CAMP) {
            startScionBattle();
            return;
        }
        const top = camps.value[index];
        if (top && top.cards.length === 0 && top.primusNo !== null) {
            say(`营地 ${index + 1} 只剩竞争者「${getTgtHero(top.primusNo).name}」`);
            notify("这摞只剩竞争者：可以直接激活它");
        }
        if (round.value === 0) round.value = 1;
        say(`第 ${Math.max(1, round.value)} 轮：移动到营地 ${index + 1}`);
    }

    /* ---------- 激活 / 观战 ---------- */
    const currentCamp = computed(() => (pos.value === null ? null : camps.value[pos.value] ?? null));
    const currentTopConflict = computed(() => {
        const camp = currentCamp.value;
        if (!camp || camp.cards.length === 0) return null;
        return getConflict(camp.cards[camp.cards.length - 1]!) ?? null;
    });
    const currentPrimus = computed(() => {
        const camp = currentCamp.value;
        if (!camp || camp.cards.length > 0 || camp.primusNo === null) return null;
        return getTgtPrimus(camp.primusNo);
    });

    function spawnConflict(card: TgtConflict, first = false): TgtEnemy {
        const life = card.rule?.lifeByMaxAttr
            ? 1 + Math.max(strategyRate.value, recoverRate.value, hp.value)
            : card.life;
        const enemy: TgtEnemy = {
            uid: uid("conflict"),
            no: card.no,
            name: card.name,
            kind: card.kind,
            life,
            maxLife: life,
            damage: card.damage,
            skulls: card.skulls,
            influence: card.influence,
            text: card.text,
            reward: card.reward,
            rewardText: card.rewardText,
            item: card.item,
            itemText: card.itemText,
            rule: card.rule,
            isPrimus: false,
            isScion: false,
            defeated: false,
            colors: [],
            applied: 0,
            appliedDice: [],
            firstActivated: first,
        };
        return enemy;
    }

    function spawnPrimus(no: number): TgtEnemy {
        const def = getTgtPrimus(no);
        let life = def.life;
        if (def.rule?.lifeByInfluence) {
            life = Math.max(6, life - influenceCount.value);
        }
        return {
            uid: uid("primus"),
            no: def.no,
            name: def.name,
            kind: "primus",
            life,
            maxLife: life,
            damage: def.damage,
            skulls: 0,
            influence: 0,
            text: [def.special, def.followup].filter(Boolean).join(" "),
            isPrimus: true,
            isScion: false,
            defeated: false,
            colors: [],
            applied: 0,
            appliedDice: [],
        };
    }

    /** 激活营地顶牌（若只剩竞争者则打竞争者） */
    function activateCamp() {
        if (phase.value !== "activate" || pendingMove.value || pos.value === null) return;
        const camp = camps.value[pos.value];
        if (!camp) return;
        if (camp.cards.length === 0) {
            if (camp.primusNo === null) {
                notify("这个营地已经空了");
                return;
            }
            startPrimusBattle(camp.primusNo);
            return;
        }
        const no = camp.cards.pop()!;
        const card = getConflict(no);
        if (!card) return;
        if (card.kind === "opportunity") {
            takeOpportunity(card);
            endRound("机遇卡不进入交战");
            return;
        }
        combatKind.value = "normal";
        active.value = [spawnConflict(card, true)];
        applyEnterEffects(active.value[0]!);
        activatedThisRound.value = 1;
        combatStartDone.value = false;
        opp26Armed.value = false;
        opp31Active.value = false;
        skullSurvived.value = false;
        pendingPicks.value = card.rule?.noExtra ? 0 : card.skulls;
        if (card.skulls) skullSurvived.value = true;
        if (card.rule?.noExtra && card.skulls) {
            say("火葬堆斗士：当前冲突不可加入额外敌人，忽略随从");
        }
        say(`激活「${card.name}」（生命 ${card.life} / 伤害 ${card.damage}${card.skulls ? ` / +${card.skulls} 随从` : ""}）`);
        afterActivation();
    }

    /** 取得机遇卡（放库存或弃置） */
    function takeOpportunity(card: TgtConflict, silent = false) {
        if (inventory.value.length >= inventoryCap.value) {
            say(`库存已满（${inventoryCap.value}），机遇「${card.name}」弃置`);
            return;
        }
        inventory.value = [
            ...inventory.value,
            {
                uid: uid("opp"),
                kind: "opportunity",
                name: card.name,
                text: card.text,
                once: false,
                no: card.no,
                reward: card.reward,
                rewardText: card.rewardText,
                done: false,
            },
        ];
        if (!silent) say(`机遇「${card.name}」放入库存（条件：${card.text}）`);
    }

    /** 相邻营地还有没有可以额外翻出来的冲突牌 */
    function hasExtraTargets() {
        if (pos.value === null) return false;
        return (CAMP_ADJACENCY[pos.value] ?? []).some((index) => {
            const pile = camps.value[index]?.cards ?? [];
            const top = pile[pile.length - 1];
            const card = top === undefined ? undefined : getConflict(top);
            return Boolean(card) && card!.kind !== "opportunity";
        });
    }

    /** 额外激活队列：无目标时自动跳过，然后进入策略环节 */
    function continueExtra() {
        if (pendingPicks.value > 0 && !hasExtraTargets()) {
            say("相邻营地没有更多可额外激活的敌人，自动跳过");
            pendingPicks.value = 0;
        }
        if (pendingPicks.value <= 0) startStrategy();
        else notify(`还需额外激活 ${pendingPicks.value} 名敌人`);
    }

    /** 激活后：处理额外敌人 / 开始策略 */
    function afterActivation() {
        if (pendingPicks.value <= 0) {
            startStrategy();
            return;
        }
        continueExtra();
    }

    /** 额外激活：从相邻营地顶部取 1 张 */
    function activateExtra(index: number) {
        if (pendingPicks.value <= 0) return;
        if (pos.value === null) return;
        if (!(CAMP_ADJACENCY[pos.value] ?? []).includes(index)) {
            notify("额外敌人只能从相邻营地顶部取");
            return;
        }
        const camp = camps.value[index];
        if (!camp || camp.cards.length === 0) {
            notify("这个营地没有冲突牌");
            return;
        }
        // 海怪长矛：优先带随从的
        const no = camp.cards.pop()!;
        const card = getConflict(no);
        if (!card) return;
        if (card.kind === "opportunity") {
            takeOpportunity(card);
            continueExtra();
            return;
        }
        const enemy = spawnConflict(card);
        active.value = [...active.value, enemy];
        applyEnterEffects(enemy);
        pendingPicks.value = Math.max(0, pendingPicks.value - 1) + card.skulls;
        if (card.skulls) skullSurvived.value = true;
        say(`额外激活「${card.name}」${card.skulls ? `（再额外 ${card.skulls} 名）` : ""}`);
        continueExtra();
    }

    /** 没有可取的额外敌人时跳过 */
    function skipExtra() {
        if (pendingPicks.value <= 0) return;
        pendingPicks.value = 0;
        say("忽略剩余的额外激活");
        startStrategy();
    }

    function startPrimusBattle(no: number) {
        combatKind.value = "primus";
        active.value = [spawnPrimus(no)];
        combatStartHp.value = hp.value;
        primusStartHp.value = hp.value;
        combatStartDone.value = false;
        opp26Armed.value = false;
        opp31Active.value = false;
        skullSurvived.value = false;
        say(`竞争者「${getTgtPrimus(no).name}」登场（生命 ${active.value[0]!.life}）`);
        say("竞争者战采用终局规则：敌人留场，应用于未击败敌人的骰子不耗尽");
        startStrategy();
    }

    /* ---------- 头目终局 ---------- */
    function startScionBattle() {
        if (pos.value !== SCION_CAMP) return;
        combatKind.value = "scion";
        // 弃置其他所有营地剩余卡
        camps.value = camps.value.map(() => ({ cards: [], primusNo: null }));
        const def = scion.value;
        const enemies: TgtEnemy[] = [];
        let scionLife = def.life;
        let scionDamage = def.damage;
        // 九头蛇：影响堆的卡全部翻成面朝下的蛇头
        if (def.no === 3) {
            for (const no of [...influence.value]) {
                const card = getConflict(no);
                if (!card) continue;
                const value = Math.max(1, card.influence);
                enemies.push({
                    uid: uid("head"),
                    no: card.no,
                    name: `蛇头 · ${card.name}`,
                    kind: card.kind,
                    life: value,
                    maxLife: value,
                    damage: value,
                    skulls: 0,
                    influence: 0,
                    text: `面朝下的蛇头：生命与伤害都等于其【头目影响】数量（${card.influence}）`,
                    isPrimus: false,
                    isScion: false,
                    defeated: false,
                    head: true,
                    colors: [],
                    applied: 0,
                    appliedDice: [],
                });
            }
            say(`九头蛇设置：影响堆的 ${influence.value.length} 张卡翻成蛇头`);
            influence.value = [];
        }
        if (def.no === 5) {
            // 饕餮：生命 = 1 + 头目影响
            scionLife = 1 + influenceCount.value;
            say(`饕餮的生命 = 1 + 头目影响 ${influenceCount.value}`);
        } else if (def.no === 7) {
            // 查哈克：抽取影响堆顶部，获得其效果（该卡离开影响堆）
            const top = influence.value[influence.value.length - 1];
            if (top !== undefined) {
                influence.value = influence.value.slice(0, influence.value.length - 1);
                const card = getConflict(top);
                if (card) {
                    say(`查哈克获得「${card.name}」的效果（该卡离开影响堆，现在 ${influenceCount.value}）`);
                    scionDamage += card.damage;
                }
            }
        } else if (def.no === 9) {
            // 白色恶魔：弃置影响堆顶部 3 张
            const n = Math.min(3, influence.value.length);
            influence.value = influence.value.slice(0, influence.value.length - n);
            say(`白色恶魔设置：弃置【头目影响】牌堆顶部 ${n} 张`);
        } else if (def.no === 6) {
            // 科莱穆斯：每 2 点影响 ⇒ 任意属性 +1（都满了则记随从）
            const gains = Math.floor(influenceCount.value / 2);
            let appliedGain = 0;
            for (let i = 0; i < gains; i += 1) {
                if (hp.value < hpCap.value) {
                    hp.value += 1;
                    appliedGain += 1;
                } else if (bonusStrategy.value + hero.value.strategy < 6) {
                    bonusStrategy.value += 1;
                    appliedGain += 1;
                } else if (bonusRecover.value + hero.value.recover < 6) {
                    bonusRecover.value += 1;
                    appliedGain += 1;
                }
            }
            if (appliedGain) say(`科莱穆斯设置：属性 +${appliedGain}`);
            const extraSkulls = gains - appliedGain;
            if (extraSkulls > 0) {
                say(`科莱穆斯设置：${extraSkulls} 点属性无法增加 ⇒ +${extraSkulls} 随从（额外激活）`);
            }
        } else if (def.no === 4) {
            // 卡利俄佩：先恢复所有骰子，再投与影响等量的骰，命中的放到她上方
            if (spent.value.length) {
                pool.value = [
                    ...pool.value,
                    ...spent.value.map((die) => ({ ...die, face: null, used: false })),
                ];
                spent.value = [];
                say("卡利俄佩设置：恢复所有骰子");
            }
            for (let i = 0; i < influenceCount.value; i += 1) {
                const die: DieState = {
                    id: uid("cal"),
                    color: "yellow",
                    face: strongRandom() < 0.5 ? "hit" : "miss",
                    used: false,
                };
                if (die.face === "hit") scionStore.value = [...scionStore.value, { ...die, face: null }];
            }
            say(`卡利俄佩设置：上方放置了 ${scionStore.value.length} 颗骰子`);
        }
        const scionEnemy: TgtEnemy = {
            uid: uid("scion"),
            no: def.no,
            name: def.name,
            kind: "scion",
            life: scionLife,
            maxLife: scionLife,
            damage: scionDamage,
            skulls: def.no === 3 ? 2 : def.no === 8 ? 2 : 1,
            influence: 0,
            text: def.rulesText,
            isPrimus: false,
            isScion: true,
            defeated: false,
            colors: [],
            applied: 0,
            appliedDice: [],
        };
        enemies.push(scionEnemy);
        // 头目的盟友：白色恶魔按其上方的恶敌数量登场（观战会增加）
        if (def.no === 9) {
            const count = Math.max(1, demonFoes.value);
            const pool2 = TGT_CONFLICTS.filter((card) => card.kind !== "opportunity");
            for (let i = 0; i < count; i += 1) {
                const pick = pool2[Math.floor(strongRandom() * pool2.length)]!;
                const foe = spawnConflict(pick);
                foe.foe = true;
                enemies.push(foe);
                say(`白色恶魔上方出现恶敌「${foe.name}」`);
            }
        }
        active.value = enemies;
        combatStartHp.value = hp.value;
        primusStartHp.value = hp.value;
        combatStartDone.value = false;
        opp26Armed.value = false;
        opp31Active.value = false;
        skullSurvived.value = false;
        say(
            scionLife > 0
                ? `终局：头目「${def.name}」登场（生命 ${scionLife} / 伤害 ${scionDamage}）`
                : `终局：头目「${def.name}」登场（没有生命值，只能靠【后续】判定击败）`,
        );
        say("终局规则：所有敌人都要击败；未击败的敌人留场，应用于它们的骰子不耗尽");
        startStrategy();
    }

    /* ---------- 交战开始 / 应用环节结束的卡面效果 ---------- */
    /** 【起始】效果：-1 生命 或 弃置 1 个物品（挂起等玩家选） */
    function runCombatStartEffects() {
        const choices: { uid: string; name: string }[] = [];
        for (const card of aliveEnemies.value) {
            if (card.rule?.startHpOrItem) choices.push({ uid: card.uid, name: card.name });
        }
        pendingStartChoice.value = choices;
        if (choices.length) {
            say(`${choices.map((item) => item.name).join("、")}：交战开始时 -1【生命】或弃置 1 个物品`);
        }
        // 强悍之敌（机遇 26）：激活杀戮敌人时生命翻倍
        if (opportunities.value.some((item) => item.no === 26 && !item.done)) {
            const bloodshed = aliveEnemies.value.find((card) => card.kind === "bloodshed");
            if (bloodshed && !bloodshed.doubled) {
                bloodshed.life *= 2;
                bloodshed.maxLife *= 2;
                bloodshed.doubled = true;
                opp26Armed.value = true;
                say(`强悍之敌：「${bloodshed.name}」的生命翻倍（现在 ${bloodshed.life}）`);
            }
        }
        // 贪婪（机遇 31）：加至一场竞争者冲突
        if (combatKind.value === "primus" && opportunities.value.some((item) => item.no === 31 && !item.done)) {
            opp31Active.value = true;
            say("贪婪：每击败 1 名敌人，所有未击败的敌人各 +2 生命");
        }
        // 受操纵的战斗（机遇 32）：竞争者冲突开始时 -2 生命
        if (combatKind.value === "primus" && opportunities.value.some((item) => item.no === 32 && !item.done)) {
            // 卡面：此次生命扣减后不可使用「生命力强化」
            suppressHeal2 = true;
            hp.value -= 2;
            suppressHeal2 = false;
            say("受操纵的战斗：-2【生命】（此次扣减后不能使用「生命力强化」）");
            if (hp.value < 1) finish("lose");
        }
        // 斩草除根（机遇 25）：营地已被清空 ⇒ 完成
        if (combatKind.value === "primus" && completeOpportunityByNo(25)) {
            say("斩草除根：该营地其他卡牌已耗尽");
        }
        // 维拉戈（竞争者 1）：承受伤害提前到策略阶段之前结算一次
        const early = aliveEnemies.value.find(
            (card) => card.isPrimus && getTgtPrimus(card.no).rule?.sufferFirst,
        );
        if (early) {
            let total = 0;
            for (const card of aliveEnemies.value) total += card.damage;
            if (total > 0) {
                hp.value -= total;
                say(`维拉戈：策略阶段之前先承受 ${total} 点伤害`);
                if (hp.value < 1) finish("lose");
            }
        }
    }

    /** 解决一条【起始】选择 */
    function resolveStartChoice(kind: "hp" | "item") {
        const entry = pendingStartChoice.value[0];
        if (!entry) return;
        if (kind === "hp") {
            hp.value -= 1;
            say(`「${entry.name}」：-1【生命】`);
            if (hp.value < 1) {
                pendingStartChoice.value = [];
                finish("lose");
                return;
            }
        } else {
            const item = inventory.value.find((entry2) => entry2.kind !== "opportunity");
            if (!item) {
                notify("库存里没有可弃置的物品，只能 -1【生命】");
                return;
            }
            inventory.value = inventory.value.filter((entry2) => entry2.uid !== item.uid);
            say(`「${entry.name}」：弃置物品「${item.name}」`);
        }
        pendingStartChoice.value = pendingStartChoice.value.slice(1);
    }

    /**
     * 「应用骰子环节」结束：结算首环节惩罚 / 打其他敌人的惩罚。
     * 由「再掷一次」与「进入结算」触发。
     */
    function finishApplyStep() {
        // 还没掷过骰，就没有「应用环节」可结算
        if (throwsUsed.value === 0) return;
        const first = appliedSteps.value === 0;
        const targets = new Set<string>();
        for (const die of invested.value) {
            if (!die.used) continue;
            const owner = active.value.find((card) => card.appliedDice.includes(die.id));
            if (owner) targets.add(owner.uid);
        }
        for (const card of aliveEnemies.value) {
            if (card.ignoreEffect) continue;
            if (first && card.rule?.firstApplyPenalty) {
                hp.value -= card.rule.firstApplyPenalty;
                say(`　${card.name}：首个应用环节结束时仍存活 ⇒ -${card.rule.firstApplyPenalty}【生命】`);
            }
            if (card.rule?.otherTargetPenalty && targets.size > 1) {
                pendingDrain.value = [
                    ...pendingDrain.value,
                    {
                        cardName: card.name,
                        amount: card.rule.otherTargetPenalty,
                        options: card.rule.otherTargetDrain ?? ["hp"],
                    },
                ];
                const drainOptions = card.rule.otherTargetDrain ?? ["hp"];
                say(
                    `　${card.name}：本环节还打了其他敌人 ⇒ 选择 -1【${drainOptions
                        .map((option) => ATTR_CN[option])
                        .join("】或 -1【")}】`,
                );
            }
        }
        appliedSteps.value += 1;
        // 九头蛇：本环节有骰子应用于敌人 ⇒ +2 随从
        const hydra = active.value.find(
            (card) => card.isScion && card.no === 3 && !card.defeated,
        );
        if (hydra && appliedThisStep.value.length) {
            say("九头蛇：本环节有骰子应用于敌人 ⇒ +2 随从");
            activateScionAllies(2);
        }
        if (hp.value < 1) finish("lose");
    }

    /** 头目「每一轮开始时 +N 随从」的 N */
    function scionRoundSkulls() {
        const no = scion.value.no;
        if (no === 1 || no === 4 || no === 6) return 1;
        if (no === 7) return 2;
        if (no === 3 || no === 8) return 2;
        if (no === 2) return 1 + Math.floor(influenceCount.value / 3);
        return 0;
    }

    /** 头目增援：从影响堆（坎马卓兹从弃牌堆）翻出敌人，忽略其【头目影响】 */
    function activateScionAllies(count: number) {
        for (let i = 0; i < count; i += 1) {
            let no: number | undefined;
            if (scion.value.no !== 1) {
                no = influence.value[influence.value.length - 1];
                if (no !== undefined) influence.value = influence.value.slice(0, influence.value.length - 1);
            }
            const pool2 = no === undefined
                ? TGT_CONFLICTS.filter((card) => card.kind !== "opportunity")
                : null;
            if (pool2) no = pool2[Math.floor(strongRandom() * pool2.length)]!.no;
            const card = no === undefined ? null : getConflict(no);
            if (!card) return;
            if (card.kind === "opportunity") {
                say(`头目增援翻到机遇「${card.name}」，跳过`);
                continue;
            }
            const enemy = spawnConflict(card);
            enemy.influence = 0;
            enemy.skulls = 0;
            active.value = [...active.value, enemy];
            applyEnterEffects(enemy);
            say(`头目增援：「${card.name}」加入（忽略其【头目影响】，随后 ${influenceCount.value} 张）`);
        }
    }

    /* ---------- 策略阶段 ---------- */
    function startStrategy() {
        phase.value = "strategy";
        throwsUsed.value = 0;
        appliedThisStep.value = [];
        appliedThisRound.value = 0;
        appliedSteps.value = 0;
        combatStartHp.value = hp.value;
        if (scionDefeated.value && !aliveEnemies.value.length) {
            finish("win");
            return;
        }
        if (!combatStartDone.value) {
            combatStartDone.value = true;
            runCombatStartEffects();
            if (result.value) return;
        }
        // 斯蒂吉亚娜「强攻」：交战开始时敌人 >1 可恢复
        if (talent.value === "recoverOnMulti" && active.value.length > 1) {
            const n = Math.min(active.value.length, spent.value.length);
            if (n > 0) {
                const dice = spent.value.slice(0, n);
                spent.value = spent.value.slice(n);
                pool.value = [...pool.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
                say(`强攻：恢复 ${n} 颗骰子`);
            }
        }
        say(`策略阶段：本轮可投掷 ${strategyRate.value} 次`);
        if (combatKind.value === "scion" && scion.value.no === 5) {
            // 饕餮：每轮开始时激活堆叠最顶部的竞争者
            const next = defeatedPrimus.value[defeatedPrimus.value.length - 1];
            if (next !== undefined) {
                const def = getTgtPrimus(next);
                active.value = [
                    ...active.value,
                    {
                        uid: uid("eat"),
                        no: def.no,
                        name: `${def.name}（被吞噬）`,
                        kind: "primus",
                        life: def.life,
                        maxLife: def.life,
                        damage: def.damage,
                        skulls: 0,
                        influence: 0,
                        text: def.special ?? "",
                        isPrimus: false,
                        isScion: false,
                        defeated: false,
                        colors: [],
                        applied: 0,
                        appliedDice: [],
                    },
                ];
                say(`饕餮：激活已击败的竞争者「${def.name}」`);
            }
        }
        if (combatKind.value === "scion") {
            const extra = scionRoundSkulls();
            if (extra > 0) {
                say(`头目规则：本轮开始时 +${extra} 随从`);
                activateScionAllies(extra);
            }
        }
    }

    function canInvest(die: DieState) {
        if (phase.value !== "strategy") return false;
        if (combatRules.value.bannedColors.includes(die.color)) return false;
        return true;
    }

    function toggleInvest(dieId: string) {
        if (phase.value !== "strategy") return;
        const inPool = pool.value.find((die) => die.id === dieId);
        if (inPool) {
            if (combatRules.value.bannedColors.includes(inPool.color)) {
                notify(`本场不可投入${COLOR_CN[inPool.color]}色骰子`);
                return;
            }
            pool.value = pool.value.filter((die) => die.id !== dieId);
            invested.value = [...invested.value, inPool];
            return;
        }
        const inInvested = invested.value.find((die) => die.id === dieId);
        if (inInvested && !inInvested.used) {
            invested.value = invested.value.filter((die) => die.id !== dieId);
            pool.value = [...pool.value, { ...inInvested, face: null, used: false }];
        }
    }

    async function rollInvested() {
        if (phase.value !== "strategy") return;
        if (pendingStartChoice.value.length) {
            notify("先处理交战开始的「-1 生命 / 弃物品」");
            return;
        }
        if (throwsUsed.value >= strategyRate.value) return;
        // 普鲁托：每个投入骰子的环节之前，必须先撤回 1 颗骰子
        if (combatKind.value === "scion" && scion.value.no === 2) {
            const back = spent.value[0] ?? invested.value.find((item) => !item.used);
            if (back) {
                spent.value = spent.value.filter((item) => item.id !== back.id);
                invested.value = invested.value.filter((item) => item.id !== back.id);
                pool.value = [...pool.value, { ...back, face: null, used: false }];
                say("普鲁托：投入骰子之前撤回 1 颗骰子");
            }
        }
        const dice = invested.value.filter((die) => !die.used);
        if (!dice.length) {
            notify("投入区里没有可掷的骰子");
            return;
        }
        // 上一次掷骰的应用环节到此结束，先结算首环节 / 打其他敌人的惩罚
        finishApplyStep();
        if (result.value) return;
        appliedThisStep.value = [];
        throwsUsed.value += 1;
        const ids = dice.map((die) => die.id);
        const requests: DiceRollRequest[] = dice.map((die) => ({
            color: die.color,
            value: Math.floor(strongRandom() * 6) + 1,
        }));
        const landedOk = await rollOnTable(requests, (landed) => {
            ids.forEach((id, index) => {
                const die = invested.value.find((item) => item.id === id);
                if (!die) return;
                const face = landed[index] ?? 1;
                die.face = DIE_FACES[die.color][face - 1] ?? "miss";
                die.used = false;
            });
        });
        if (!landedOk) {
            for (const die of dice) {
                const faces = DIE_FACES[die.color];
                die.face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                die.used = false;
            }
        }
        const hits = dice.filter((die) => dieDamage(die) > 0).length;
        say(`第 ${throwsUsed.value} 次投掷：${hits} 个命中`);
        afterRoll();
        // 肾上腺素：应用环节开始时可以重掷未应用的骰子
        offerReaction("rerollRecover", "应用环节：重掷未应用的骰子，并归还 2 颗骰子");
    }

    /** 掷骰后的卡面处理（观战留牌、姆尔米洛、九头蛇等） */
    function afterRoll() {
        // 九头蛇 / 伊察姆卡拜因：消耗等量未命中 / 命中
        if (scionKept.value.length && combatKind.value === "scion") {
            const need = scionKept.value.length;
            if (scion.value.spectate.kind === "keepConsumeMiss") {
                const misses = invested.value.filter((die) => !die.used && die.face === "miss");
                const take = Math.min(need, misses.length);
                if (take > 0) {
                    const ids = new Set(misses.slice(0, take).map((die) => die.id));
                    invested.value = invested.value.filter((die) => !ids.has(die.id));
                    spent.value = [
                        ...spent.value,
                        ...misses.slice(0, take).map((die) => ({ ...die, face: null, used: false })),
                    ];
                    scionKept.value = scionKept.value.slice(take);
                    say(`九头蛇：消耗 ${take} 颗未命中，弃掉 ${take} 张观战牌`);
                }
            } else if (scion.value.spectate.kind === "keepConsumeHit") {
                const hits = invested.value.filter((die) => !die.used && isHitFace(die));
                const take = Math.min(need, hits.length);
                if (take > 0) {
                    const ids = new Set(hits.slice(0, take).map((die) => die.id));
                    invested.value = invested.value.filter((die) => !ids.has(die.id));
                    spent.value = [
                        ...spent.value,
                        ...hits.slice(0, take).map((die) => ({ ...die, face: null, used: false })),
                    ];
                    scionKept.value = scionKept.value.slice(take);
                    say(`伊察姆卡拜因：消耗 ${take} 颗命中，弃掉 ${take} 张观战牌`);
                }
            }
        }
        // 姆尔米洛：第一个掷骰环节的命中全部消耗
        if (throwsUsed.value === 1) {
            const mummy = active.value.find(
                (card) => !card.defeated && card.rule?.consumeFirstRollHits,
            );
            if (mummy) {
                const hits = invested.value.filter((die) => !die.used && isHitFace(die));
                if (hits.length) {
                    const ids = new Set(hits.map((die) => die.id));
                    invested.value = invested.value.filter((die) => !ids.has(die.id));
                    spent.value = [
                        ...spent.value,
                        ...hits.map((die) => ({ ...die, face: null, used: false })),
                    ];
                    say(`姆尔米洛：消耗第一个掷骰环节的 ${hits.length} 个命中`);
                }
            }
        }
    }

    /* ---------- 应用骰子 ---------- */
    function applyBlocked(die: DieState, target: TgtEnemy): string | null {
        if (die.used) return "已经应用过了";
        if (dieDamage(die) <= 0 && !(target.damageByApplied && isHitFace(die)))
            return "未命中不能造成伤害";
        if (combatRules.value.noCritApply && die.face === "crit") {
            return "【暴击】不可应用于敌人";
        }
        // 冰清：首个应用环节只能打她
        const bingqing = active.value.find(
            (card) => card.isPrimus && !card.defeated && getTgtPrimus(card.no).rule?.soloFirstApply,
        );
        if (bingqing && appliedThisStep.value.length === 0 && target.uid !== bingqing.uid) {
            return "首个应用环节只能应用于冰清";
        }
        // 触须/巨灵等：不可应用于其他敌人
        const solo = active.value.find(
            (card) => !card.defeated && card.rule?.soloTarget,
        );
        if (solo && target.uid !== solo.uid && aliveEnemies.value.length > 1)
            return "有其他未击败的敌人时不可应用";
        // 蛇头按生命/伤害数值结算，可直接应用
        // 角斗士：首个应用环节的命中必须全部打它
        const forced = active.value.find(
            (card) => !card.defeated && card.rule?.mustTarget && !card.ignoreEffect,
        );
        if (forced && appliedSteps.value === 0 && target.uid !== forced.uid && isHitFace(die)) {
            return `首个应用环节的命中必须应用于「${forced.name}」`;
        }
        if (target.head && influenceCount.value === 0) return null;
        // 白色恶魔：先击败恶敌
        const demon = active.value.find((card) => card.isScion && card.no === 9);
        if (demon && target.uid === demon.uid && active.value.some((card) => card.foe && !card.defeated)) {
            return "先击败白色恶魔上方的恶敌";
        }
        // 九头蛇 / 查哈克 / 伊察姆卡拜因：影响堆未清空时不能打本体
        if (target.isScion && influenceCount.value > 0) {
            if (target.no === 3 || target.no === 7 || target.no === 8) {
                return "【头目影响】牌堆还有卡牌，命中打不到它";
            }
        }
        // 卡利俄佩：先消耗上方的命中
        if (target.isScion && target.no === 4 && scionStore.value.length > 0) {
            return "先消耗卡利俄佩上方的命中";
        }
        return null;
    }

    function applyDice(dieIds: string[], targetUid: string) {
        if (phase.value !== "strategy") return 0;
        const target = active.value.find((card) => card.uid === targetUid);
        if (!target || target.defeated) return 0;
        let applied = 0;
        for (const id of dieIds) {
            const die = invested.value.find((item) => item.id === id);
            if (!die) continue;
            const blocked = applyBlocked(die, target);
            if (blocked) {
                notify(blocked);
                continue;
            }
            const baseDamage = target.damageByApplied ? (isHitFace(die) ? 1 : 0) : dieDamage(die);
            // 海洋跨步者「投石索」：黄骰掷出普通命中时造成 2 点伤害
            const damage =
                talent.value === "sling" && die.color === "yellow" && baseDamage > 0
                    ? Math.max(baseDamage, 2)
                    : baseDamage;
            die.used = true;
            target.applied += 1;
            target.appliedDice = [...target.appliedDice, die.id];
            if (!target.colors.includes(die.color)) target.colors.push(die.color);
            // 坎马卓兹没有生命值：只能靠【后续】击败，骰子只用于计数
            const noLife = target.isScion && target.no === 1;
            if (!noLife) target.life = Math.max(0, target.life - damage);
            appliedThisStep.value = [...appliedThisStep.value, die.color];
            appliedThisRound.value += 1;
            if (target.damageByApplied) target.damage = target.applied;
            say(
                noLife
                    ? `命中 → ${target.name}（无生命值，等【后续】判定）`
                    : `命中 → ${target.name} 受到 ${damage} 点伤害（剩余 ${target.life}）`,
            );
            // 斯蒂吉亚娜：每应用 1 颗【暴击】-1 生命
            if (target.isPrimus && getTgtPrimus(target.no).rule?.perHitHp && die.face === "crit") {
                hp.value -= 1;
                say("　斯蒂吉亚娜：应用了【暴击】⇒ -1【生命】");
                if (hp.value < 1) finish("lose");
            }
            // 巨蛇：每个【暴击】对激活的竞争者造成 3 点伤害
            if (target.no === 2 && die.face === "crit") {
                const rival = active.value.find(
                    (card) => card.kind === "primus" && !card.defeated,
                );
                if (rival) {
                    rival.life = Math.max(0, rival.life - 3);
                    say(`　巨蛇：【暴击】⇒ 竞争者「${rival.name}」受到 3 点伤害（剩 ${rival.life}）`);
                    if (rival.life <= 0) defeat(rival);
                }
            }
            // 科莱穆斯：每应用 1 颗 -1 属性（自动扣最高的一项）
            if (target.isScion && target.no === 6) {
                if (bonusStrategy.value + hero.value.strategy > 1 && bonusStrategy.value + hero.value.strategy >= bonusRecover.value + hero.value.recover) {
                    bonusStrategy.value -= 1;
                    say("　科莱穆斯：-1【策略】");
                } else if (bonusRecover.value + hero.value.recover > 1) {
                    bonusRecover.value -= 1;
                    say("　科莱穆斯：-1【恢复】");
                } else if (hp.value > 1) {
                    hp.value -= 1;
                    say("　科莱穆斯：-1【生命】");
                }
            }
            // 坎帕努斯：同色惩罚
            if (target.rule?.sameColorPenalty) {
                const same = target.colors.filter((color) => color === die.color).length;
                if (same > 1) {
                    hp.value -= target.rule.sameColorPenalty;
                    say(`　同色骰子重复应用 ⇒ -${target.rule.sameColorPenalty}【生命】`);
                    if (hp.value < 1) finish("lose");
                }
            }
            applied += 1;
            if (!noLife && target.life <= 0 && !target.defeated) defeat(target);
            if (result.value) return applied;
        }
        return applied;
    }

    /** 击败一个敌人 */
    function defeat(target: TgtEnemy) {
        target.defeated = true;
        say(`击败「${target.name}」`);
        // 吸血鬼之力：仅用绿骰和/或黄骰击败敌人时 +1【生命】
        const usedColors = [...new Set(target.colors)];
        if (
            hasItem("吸血鬼之力") &&
            usedColors.length > 0 &&
            usedColors.every((color) => color === "green" || color === "yellow")
        ) {
            hp.value = Math.min(hpCap.value, hp.value + 1);
            say(
                `　吸血鬼之力：只用${usedColors.map((color) => `${COLOR_CN[color]}色骰子`).join("、")}击败 ⇒ +1【生命】（${hp.value}）`,
            );
        }
        if (target.isScion) {
            scionDefeated.value = true;
            say("头目倒下");
            if (!aliveEnemies.value.length) finish("win");
            return;
        }
        if (target.isPrimus) {
            say(`竞争者「${target.name}」倒下，结算灾祸：${getTgtPrimus(target.no).bane}`);
            defeatedPrimus.value = [...defeatedPrimus.value, target.no];
            // 一息尚存（30）：以 1 生命开始竞争者冲突并完成
            if (primusStartHp.value === 1 && completeOpportunityByNo(30)) {
                say("一息尚存：以 1【生命】完成了竞争者冲突");
            }
            // 贪婪（31）：完成
            if (opp31Active.value && completeOpportunityByNo(31)) {
                say("贪婪：完成了附加「击破加成」的竞争者冲突");
            }
            return;
        }
        // 难寻之敌（24）：生命 ≥ 3 且只用黄骰击败
        if (
            target.maxLife >= 3 &&
            target.colors.length > 0 &&
            target.colors.every((color) => color === "yellow")
        ) {
            if (completeOpportunityByNo(24)) say("难寻之敌：仅用黄色骰子击败了生命 ≥ 3 的敌人");
        }
        // 强悍之敌（26）：被翻倍生命的杀戮敌人被击败
        if (opp26Armed.value && target.doubled) {
            if (completeOpportunityByNo(26)) say("强悍之敌：击败了生命已翻倍的杀戮敌人");
        }
        // 贪婪（31）：其他未击败敌人各 +2 生命
        if (opp31Active.value) {
            for (const card of aliveEnemies.value) {
                if (card.uid === target.uid) continue;
                card.maxLife += 2;
                card.life += 2;
            }
            say("贪婪：其他未击败的敌人各 +2【生命】");
        }
        // 埃及女神：被击败时应用骰子 ≤ 4 颗 ⇒ -2【生命】
        if (
            target.rule?.beatenFewDicePenalty &&
            target.applied <= target.rule.beatenFewDicePenalty
        ) {
            hp.value -= 2;
            say(
                `　${target.name}：应用于它的骰子只有 ${target.applied} 颗 ⇒ -2【生命】（❤ ${Math.max(0, hp.value)}）`,
            );
            if (hp.value < 1) {
                finish("lose");
                return;
            }
        }
        // 亡灵先知：普鲁托为恶敌时再多弃 2 张影响堆
        if (target.no === 14 && scion.value.no === 2) {
            const n = Math.min(2, influence.value.length);
            influence.value = influence.value.slice(0, influence.value.length - n);
            say(`　亡灵先知：普鲁托为恶敌 ⇒ 再弃置影响堆顶部 ${n} 张`);
        }
        // 杀戮奖励 / 头目影响
        if (target.rule?.noRewardIfFirst && target.firstActivated) {
            say("　首名激活：不提供奖励");
            return;
        }
        if (target.rule?.noReward) {
            say("　此敌人不提供奖励");
            return;
        }
        // 吸血鬼之力在 defeat() 里统一结算
        if (target.rewardText) say(`★ 奖励：${target.rewardText}`);
        // 竞技卡：奖励可以改成招募 1 颗骰子或获得 1 张战术，挂起等玩家选
        if (target.kind === "sport" && (target.reward || target.item)) {
            pendingSport.value = [
                ...pendingSport.value,
                {
                    uid: target.uid,
                    name: target.name,
                    reward: target.reward,
                    rewardText: target.rewardText,
                    item: target.item,
                    itemText: target.itemText,
                },
            ];
            say(`　竞技：「${target.name}」的奖励可改为招募 1 颗骰子或获得 1 张战术`);
            return;
        }
        grantConflictReward(target);
    }

    /** 发放一张冲突牌的奖励与物品 */
    function grantConflictReward(entry: {
        name: string;
        reward?: TgtReward;
        rewardText?: string;
        item?: string;
        itemText?: string;
    }) {
        if (entry.rewardText) say(`★ ${entry.name}：奖励 ${entry.rewardText}`);
        if (entry.reward?.kind === "diceHint") {
            const text = entry.rewardText ?? "";
            const matched = text.match(/(\d+)\s*颗/);
            const count = matched ? Math.max(1, Math.min(3, Number(matched[1]))) : 1;
            const canUpgrade = /加强|强化/.test(text);
            const canRecruit = /招募/.test(text);
            autoDiceGrant(
                count,
                "奖励",
                canUpgrade && !canRecruit
                    ? "upgrade"
                    : canRecruit && !canUpgrade
                        ? "recruit"
                        : "either",
            );
        } else if (entry.reward) {
            applyReward(entry.reward);
        }
        if (entry.item && entry.itemText) {
            if (inventory.value.length >= inventoryCap.value) {
                say(`　库存已满，弃置「${entry.item}」`);
            } else {
                inventory.value = [
                    ...inventory.value,
                    {
                        uid: uid("item"),
                        kind: "item",
                        name: entry.item,
                        text: entry.itemText,
                        once: !INFINITE_ITEMS.has(entry.item),
                    },
                ];
                say(`　收下物品「${entry.item}」`);
            }
        }
    }

    /** 竞技卡奖励：原奖励 / 招募 1 颗骰子 / 获得 1 张战术 */
    function resolveSportChoice(choice: "reward" | "recruit" | "tactic") {
        const entry = pendingSport.value[0];
        if (!entry) return;
        if (choice === "recruit") {
            const weakest = [...training.value].sort(
                (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
            )[0];
            if (!weakest) {
                notify("训练场已空，无法招募");
                return;
            }
            pendingSport.value = pendingSport.value.slice(1);
            training.value = training.value.filter((die) => die.id !== weakest.id);
            pool.value = [...pool.value, { ...weakest, face: null, used: false }];
            say(`竞技奖励：「${entry.name}」⇒ 招募 1 颗${COLOR_CN[weakest.color]}色骰子`);
            return;
        }
        if (choice === "tactic") {
            const no = tacticArea.value[0];
            if (no === undefined) {
                notify("战术区已空");
                return;
            }
            if (inventory.value.length >= inventoryCap.value) {
                notify("库存已满，先弃置或使用物品");
                return;
            }
            pendingSport.value = pendingSport.value.slice(1);
            gainTactic(no);
            say(`竞技奖励：「${entry.name}」⇒ 取 1 张战术`);
            return;
        }
        pendingSport.value = pendingSport.value.slice(1);
        grantConflictReward(entry);
    }

    /** 自动结算奖励 */
    function applyReward(reward: TgtReward) {
        if (reward.kind === "heal") {
            hp.value = Math.min(hpCap.value, hp.value + reward.amount);
            say(`　奖励：+${reward.amount}【生命】（${hp.value}）`);
            return;
        }
        if (reward.kind === "attrMin") {
            autoGainAttr(reward.amount, "奖励·最低属性");
            return;
        }
        if (reward.kind === "attr") {
            autoGainAttr(reward.amount, "奖励·属性");
            return;
        }
        if (reward.kind === "recoverGain") {
            bonusRecover.value += reward.amount;
            say(`　奖励：+${reward.amount}【恢复】（现在 ${recoverRate.value}）`);
            return;
        }
        if (reward.kind === "strategyGain") {
            bonusStrategy.value += reward.amount;
            say(`　奖励：+${reward.amount}【策略】（现在 ${strategyRate.value}）`);
            return;
        }
        if (reward.kind === "influenceDiscard") {
            const n = Math.min(reward.amount, influence.value.length);
            influence.value = influence.value.slice(0, influence.value.length - n);
            say(`　奖励：从【头目影响】牌堆顶部弃置 ${n} 张`);
            return;
        }
        if (reward.kind === "tactic") {
            say(`　奖励：从战术区获得至多 ${reward.amount} 个战术（右栏战术区点「取」）`);
            return;
        }
        if (reward.kind === "recoverAll") {
            const n = spent.value.length;
            pool.value = [
                ...pool.value,
                ...spent.value.map((die) => ({ ...die, face: null, used: false })),
            ];
            spent.value = [];
            say(`　奖励：恢复所有骰子（${n} 颗）`);
            return;
        }
        if (reward.kind === "recoverUpTo") {
            const n = Math.min(reward.amount, spent.value.length);
            const dice = spent.value.slice(0, n);
            spent.value = spent.value.slice(n);
            pool.value = [...pool.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
            say(`　奖励：恢复 ${n} 颗骰子`);
            return;
        }
        if (reward.kind === "defeatTop") {
            // 火山蛮灵：任意属性 +1，再挑一块营地弃置顶部冲突卡（视为已击败）
            autoGainAttr(1, "火山蛮灵");
            pushCampPick("conflict", "火山蛮灵：弃置任意营地顶部 1 张杀戮或竞技卡（视为已击败）");
            return;
        }
        if (reward.kind === "opportunityTop") {
            pushCampPick("opportunity", "铁甲骑兵：获得任意营地顶部的机遇卡");
            return;
        }
        if (reward.kind === "diceHint") {
            // 没有奖励文字时按 1 次处理（正常路径由 grantConflictReward 解析「N 颗」）
            autoDiceGrant(1, "奖励");
        }
    }

    /** 观战后的二选一补给 */
    const spectateReward = ref(false);

    /* ---------- 观战 ---------- */
    const scionKeptCards = computed(() =>
        scionKept.value.map((no) => getConflict(no)).filter((card): card is TgtConflict => Boolean(card)),
    );

    function canSpectate() {
        return (
            phase.value === "activate" &&
            !pendingMove.value &&
            pos.value !== null &&
            currentTopConflict.value !== null
        );
    }

    function spectate() {
        if (!canSpectate()) return;
        const card = currentTopConflict.value;
        const index = pos.value;
        if (!card || index === null) return;
        if (card.kind === "opportunity") {
            say(`观战机遇卡「${card.name}」`);
        } else {
            say(`观战「${card.name}」：${scion.value.spectateText}`);
        }
        const kind = scion.value.spectate.kind;
        const ignore =
            inventory.value.some((item) => item.name === "神灯" || item.name === "邪恶之眼");
        if (ignore) {
            say("神灯 / 邪恶之眼：忽略本次观战惩罚");
            spectateState.value = { cardNo: card.no, campIndex: index, step: "choose", hit: false };
            finishSpectate();
            return;
        }
        const needsRoll =
            kind === "rollChoice" ||
            kind === "rollInfluence" ||
            kind === "rollStoreDie" ||
            kind === "rollMustActivate";
        if (needsRoll) {
            spectateState.value = { cardNo: card.no, campIndex: index, step: "roll" };
            const colors = spectateRollColors.value;
            if (colors.length === 1) {
                const only = colors[0]!;
                say(`观战判定：只能投${COLOR_CN[only]}色骰子，自动投掷`);
                void spectateRoll(only);
                return;
            }
            notify("观战：先投 1 颗骰子做判定");
            return;
        }
        // 不需要判定的惩罚：直接结算
        spectateState.value = { cardNo: card.no, campIndex: index, step: "choose" };
        finishSpectate();
    }

    /** 需要掷骰判定的观战惩罚：卡面写死了骰子颜色 */
    const spectateRollColors = computed<DieColor[]>(() => {
        switch (scion.value.spectate.kind) {
            case "rollChoice":
                return ["green"]; // 坎马卓兹：【绿色骰子】
            case "rollInfluence":
                return ["purple"]; // 普鲁托：【紫色骰子】
            case "rollStoreDie":
                return ["yellow"]; // 卡利俄佩：【黄色骰子】
            case "rollMustActivate":
                return ["green"]; // 科莱穆斯：【绿色骰子】
            default:
                return [...COLORS];
        }
    });

    const spectateRolling = ref(false);

    /** 观战判定骰：投 1 颗骰子（带 3D 骰盘动画） */
    async function spectateRoll(color: DieColor) {
        const state = spectateState.value;
        if (!state || state.step !== "roll") return;
        if (!spectateRollColors.value.includes(color)) {
            notify(
                `这个观战判定只能投${spectateRollColors.value
                    .map((item) => COLOR_CN[item])
                    .join("、")}骰`,
            );
            return;
        }
        if (spectateRolling.value) return;
        spectateRolling.value = true;
        let face: DieFace = "miss";
        try {
            const requests: DiceRollRequest[] = [
                { color, value: Math.floor(strongRandom() * 6) + 1 },
            ];
            const landedOk = await rollOnTable(requests, (landed) => {
                face = DIE_FACES[color][(landed[0] ?? 1) - 1] ?? "miss";
            });
            if (!landedOk) {
                const faces = DIE_FACES[color];
                face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            }
        } finally {
            spectateRolling.value = false;
        }
        if (spectateState.value !== state) return;
        const hit = damageOf(face) > 0;
        state.color = color;
        state.hit = hit;
        state.step = "choose";
        say(`观战判定：投${COLOR_CN[color]}色骰子 ⇒ ${hit ? "命中" : "未命中"}`);
        const kind = scion.value.spectate.kind;
        if (kind === "rollChoice" && hit) {
            notify("命中：请选择要承受的惩罚（-2【生命】/ -1【策略】/ -1【恢复】）");
            return;
        }
        if (kind === "rollMustActivate" && hit) {
            // 必须改为激活这张牌
            spectateState.value = null;
            say("科莱穆斯：命中 ⇒ 必须改为激活这张牌");
            activateCamp();
            return;
        }
        if (kind === "rollInfluence") {
            const card = getConflict(state.cardNo);
            if (hit && (card?.influence ?? 0) > 0) {
                influence.value = [...influence.value, state.cardNo];
                say("普鲁托：命中且带【头目影响】⇒ 把观战牌加入【头目影响】牌堆");
            } else if (hit) {
                recoverPickAny(1);
                say("普鲁托：命中但没有【头目影响】⇒ 撤回 1 颗骰子");
            }
        }
        finishSpectate();
    }

    /** 观战惩罚里的「-2 生命 / -1 策略 / -1 恢复」（无法减少的选项不可选） */
    const canCutStrategy = computed(() => strategyRate.value > 1);
    const canCutRecover = computed(() => recoverRate.value > 1);

    function spectatePenalty(choice: "hp" | "strategy" | "recover") {
        const state = spectateState.value;
        if (!state || state.step !== "choose") return;
        if (choice === "hp") {
            hp.value -= 2;
            say("观战惩罚：-2【生命】");
            if (hp.value < 1) {
                spectateState.value = null;
                finish("lose");
                return;
            }
        } else if (choice === "strategy") {
            if (!canCutStrategy.value) {
                notify("【策略】已经是最低 1，不能选这一项");
                return;
            }
            bonusStrategy.value -= 1;
            say(`观战惩罚：-1【策略】（现为 ${strategyRate.value}）`);
        } else {
            if (!canCutRecover.value) {
                notify("【恢复】已经是最低 1，不能选这一项");
                return;
            }
            bonusRecover.value -= 1;
            say(`观战惩罚：-1【恢复】（现为 ${recoverRate.value}）`);
        }
        finishSpectate();
    }

    /** 完成观战：处理顶牌 + 二选一补给 */
    function finishSpectate() {
        const state = spectateState.value;
        if (!state) return;
        const card = getConflict(state.cardNo);
        const kind = scion.value.spectate.kind;
        // 会留牌的三种头目
        if (kind === "keepConsumeMiss" || kind === "keepConsumeHit") {
            scionKept.value = [...scionKept.value, state.cardNo];
            say(`观战牌放到「${scion.value.name}」旁（现在 ${scionKept.value.length} 张）`);
        } else {
            camps.value[state.campIndex]!.cards.pop();
            say("观战牌弃置");
        }
        if (kind === "rollStoreDie" && state.hit) {
            const die = pool.value[0];
            if (die) {
                pool.value = pool.value.slice(1);
                scionStore.value = [...scionStore.value, { ...die, face: null, used: false }];
                say("卡利俄佩：撤回 1 颗骰子并放到她上方");
            }
        }
        if (kind === "spendPerPrimus") {
            const n = 1 + defeatedPrimus.value.length;
            const dice = pool.value.slice(0, Math.min(n, pool.value.length));
            pool.value = pool.value.slice(dice.length);
            spent.value = [...spent.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
            say(`饕餮：从骰池消耗 ${dice.length} 颗骰子`);
        }
        if (kind === "discardItem") {
            const item = inventory.value.find((entry) => entry.kind !== "opportunity");
            if (item) {
                inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
                say(`查哈克：弃置物品「${item.name}」`);
            } else {
                hp.value -= 1;
                const die = pool.value[0];
                if (die) {
                    pool.value = pool.value.slice(1);
                    spent.value = [...spent.value, { ...die, face: null, used: false }];
                }
                say("查哈克：没有物品 ⇒ -1【生命】并消耗 1 颗骰子");
                if (hp.value < 1) {
                    spectateState.value = null;
                    finish("lose");
                    return;
                }
            }
        }
        if (kind === "weakenAndFoe") {
            const die = pool.value.find((item) => COLORS.indexOf(item.color) > 0);
            if (die) {
                shiftDie(die.id, "down");
            } else {
                const weakest = [...pool.value].sort(
                    (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
                )[0];
                if (weakest) {
                    pool.value = pool.value.filter((item) => item.id !== weakest.id);
                    training.value = [
                        ...training.value,
                        { ...weakest, face: null, used: false },
                    ];
                    say(`白色恶魔：没有可削弱的骰子 ⇒ 废除最弱的${COLOR_CN[weakest.color]}色骰子`);
                }
            }
            demonFoes.value += 1;
            say(`白色恶魔：随机抽 1 名恶敌放在它上方（终局现身 ${Math.max(1, demonFoes.value)} 名）`);
        }
        if (card?.kind === "opportunity") {
            say(`观战机遇卡「${card.name}」：弃置`);
        }
        spectateState.value = null;
        // 二选一：恢复 1 颗骰子 或 +1 生命
        spectateReward.value = true;
    }

    function takeSpectateReward(choice: "recover" | "hp" | "skip") {
        if (!spectateReward.value) return;
        spectateReward.value = false;
        if (choice === "recover") {
            const die = spent.value[0];
            if (die) {
                spent.value = spent.value.slice(1);
                pool.value = [...pool.value, { ...die, face: null, used: false }];
                say("观战补给：恢复 1 颗骰子");
            } else {
                say("消耗区没有骰子，改为 +1【生命】");
                hp.value = Math.min(hpCap.value, hp.value + 1);
            }
        } else if (choice === "hp") {
            hp.value = Math.min(hpCap.value, hp.value + 1);
            say("观战补给：+1【生命】");
        } else {
            say("放弃观战补给");
        }
        endRound("观战已结束");
    }

    /* ---------- 结算 ---------- */
    function toSettlement() {
        if (phase.value !== "strategy" || result.value) return;
        if (pendingStartChoice.value.length) {
            notify("先处理交战开始的「-1 生命 / 弃物品」");
            return;
        }
        if (campPick.value) {
            notify(`先处理卡面要求的营地顶牌操作：${campPick.value.reason}`);
            return;
        }
        if (drainChoice.value) {
            notify(`先处理「${drainChoice.value.cardName}」的惩罚选择`);
            return;
        }
        finishApplyStep();
        if (result.value) return;
        phase.value = "settle";
        settleStep.value = 1;
        calRecruited.value = false;
        hydraOffered.value = false;
        reactionStepAsked = false;
        runSettlement();
    }

    function runSettlement() {
        while (phase.value === "settle" && !result.value) {
            if (hpLossPending.value.length) return;
            if (attrDamage.value) return;
            if (pendingDrain.value.length) return;
            const step = settleStep.value;
            if (step === 1) {
                // 承受伤害
                // 本环节可用的反应式物品 / 战术：先问玩家，再结算
                if (!reactionStepAsked) {
                    reactionStepAsked = true;
                    offerReaction("daze", "承受伤害环节：把 1 名敌人的【伤害】减至 0");
                    offerReaction("regeneration", "承受伤害环节：撤回 1 颗骰子，忽略 1 名非头目敌人的伤害");
                    if (reactionOffers.value.length) return;
                }
                const ignored = new Set(
                    [dazeIgnoreUid.value, regenIgnoreUid.value].filter(
                        (uid): uid is string => Boolean(uid),
                    ),
                );
                dazeIgnoreUid.value = null;
                regenIgnoreUid.value = null;
                let total = 0;
                for (const card of aliveEnemies.value) {
                    if (ignored.has(card.uid)) continue;
                    if (card.damageByApplied) total += card.applied;
                    else total += card.damage;
                }
                // 拉哈尼：承受伤害前投训练场最强 2 颗
                for (const card of aliveEnemies.value) {
                    if (card.rule?.doubleRoll) {
                        const strong = [...training.value]
                            .concat([...pool.value])
                            .sort((a, b) => COLORS.indexOf(b.color) - COLORS.indexOf(a.color))
                            .slice(0, 2);
                        const facesKind = strong.map((die) => {
                            const faces = DIE_FACES[die.color];
                            return faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                        });
                        if (facesKind.every((face) => face === "miss")) {
                            total -= card.damage;
                            say(`　${card.name}：双未命中 ⇒ 其伤害为 0`);
                        } else if (facesKind.every((face) => damageOf(face) > 0)) {
                            total += 2;
                            say(`　${card.name}：双命中 ⇒ 其伤害 +2`);
                        }
                    }
                }
                // 承受伤害前投骰判定（獬弓 / 十字弩手 / 奇美拉）
                for (const card of aliveEnemies.value) {
                    if (!card.rule?.damageCheck) continue;
                    const die = pool.value[0] ?? training.value[0];
                    const faces = die ? DIE_FACES[die.color] : DIE_FACES.yellow;
                    const face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                    if (damageOf(face) <= 0) {
                        total -= card.damage;
                        say(`　${card.name}：判定未命中 ⇒ 其伤害为 0`);
                    } else {
                        say(`　${card.name}：判定命中 ⇒ 伤害照常`);
                    }
                }
                // 再生 / 眩晕 的忽略效果已在上面按玩家选择扣除
                // 冰清：伤害 = 应用于她的骰子数
                if (talent.value === "shieldWall" && total > 0) {
                    total = Math.max(1, total - 1);
                    say("盾墙：承受的伤害 -1");
                }
                // 石面：将要受到 5 点及以上伤害时全部忽略
                if (total >= 5) {
                    const stone = inventory.value.find((item) => item.name === "石面");
                    if (stone) {
                        say("石面：即将受到 5 点及以上伤害 ⇒ 忽略全部伤害");
                        inventory.value = inventory.value.filter((item) => item.uid !== stone.uid);
                        total = 0;
                    }
                }
                if (total > 0) {
                    for (const card of aliveEnemies.value) card.dealtDamage = true;
                    // 坎马卓兹：承受伤害时可以把点数摊到任意属性上，等玩家分配
                    const jiumaNow = active.value.find(
                        (card) => card.isScion && card.no === 1 && !card.defeated,
                    );
                    if (jiumaNow) {
                        attrDamage.value = { total, left: total };
                        say(`承受伤害：共 ${total} 点，可分摊到【生命】/【策略】/【恢复】`);
                        notify(`坎马卓兹：把 ${total} 点伤害分摊到属性上`);
                        return;
                    }
                    hp.value -= total;
                    say(`承受伤害：${total} 点（❤ ${Math.max(0, hp.value)}）`);
                    if (hp.value < 1) {
                        finish("lose");
                        return;
                    }
                } else {
                    say("承受伤害：没有未击败的敌人造成伤害");
                }
                settleStep.value = 2;
                continue;
            }
            if (step === 2) {
                // 后续
                for (const card of active.value) {
                    if (card.ignoreEffect) continue;
                    if (card.rule?.afterDiscardTop) {
                        pushCampPick(
                            card.rule.afterDiscardTop,
                            `${card.name} 的【后续】：弃置任意营地顶部的${card.rule.afterDiscardTop === "bloodshed" ? "杀戮" : "竞技"}敌人`,
                        );
                    }
                    if (card.no === 42 && card.applied > 2) {
                        hp.value -= 1;
                        say("灯神：应用骰子超过 2 颗 ⇒ -1【生命】");
                    }
                    // 巨蛇：【后续】本场交战中【生命】减少过 ⇒ -1【策略】或 -1【恢复】
                    if (card.no === 2 && hp.value < combatStartHp.value) {
                        if (
                            strategyRate.value > 1 &&
                            strategyRate.value >= recoverRate.value
                        ) {
                            bonusStrategy.value -= 1;
                            say("巨蛇：本次交战【生命】减少过 ⇒ -1【策略】");
                        } else if (recoverRate.value > 1) {
                            bonusRecover.value -= 1;
                            say("巨蛇：本次交战【生命】减少过 ⇒ -1【恢复】");
                        } else {
                            say("巨蛇：本次交战【生命】减少过，但【策略】/【恢复】都已是最低 1");
                        }
                    }
                    // 格斗士：【后续】撤回所有应用于它的骰子
                    if (card.rule?.withdrawApplied) {
                        const back = invested.value.filter((die) =>
                            card.appliedDice.includes(die.id),
                        );
                        if (back.length) {
                            for (const die of back) withdrawDie(die);
                            say(`格斗士：撤回应用于它的 ${back.length} 颗骰子`);
                        }
                    }
                    if (card.isPrimus) {
                        const rule = getTgtPrimus(card.no).rule;
                        if (rule?.soloFirstApply && card.applied === 0) {
                            if (bonusStrategy.value + hero.value.strategy > 1) {
                                bonusStrategy.value -= 1;
                                say("冰清：没有应用于她的骰子 ⇒ -1【策略】");
                            }
                        }
                    }
                    if (card.isScion) {
                        if (card.no === 1) {
                            // 坎马卓兹：投所有应用于它的骰子
                            const dice = invested.value.filter(
                                (die) => die.used && card.appliedDice.includes(die.id),
                            );
                            const totalDamage = dice.reduce(
                                (sum, die) => sum + damageOf(die.face),
                                0,
                            );
                            if (totalDamage > influenceCount.value) {
                                say(`坎马卓兹：投出 ${totalDamage} > 影响 ${influenceCount.value} ⇒ 被击败`);
                                card.defeated = true;
                                scionDefeated.value = true;
                                if (!aliveEnemies.value.length) finish("win");
                                // 还有盟友时要继续走完结算
                                break;
                            }
                            hp.value -= totalDamage;
                            say(`坎马卓兹：投出 ${totalDamage}，你承受该伤害（❤ ${Math.max(0, hp.value)}）`);
                            if (hp.value < 1) {
                                finish("lose");
                                return;
                            }
                        }
                        if (card.no === 2) {
                            // 普鲁托：可以归还应用于 1 名已击败敌人的最弱骰子
                            const fallen = active.value.find((enemy) => enemy.defeated);
                            const weakest = fallen
                                ? [...invested.value]
                                    .filter((die) => fallen.appliedDice.includes(die.id))
                                    .sort(
                                        (a, b) =>
                                            COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
                                    )[0]
                                : undefined;
                            if (weakest) {
                                withdrawDie(weakest);
                                say(`普鲁托：归还应用于「${fallen!.name}」的最弱骰子`);
                            }
                        }
                        if (card.no === 6) {
                            if (strategyRate.value === 1 && recoverRate.value === 1 && hp.value === 1) {
                                say("科莱穆斯：所有属性都为 1 ⇒ 被击败");
                                card.defeated = true;
                                scionDefeated.value = true;
                                if (!aliveEnemies.value.length) finish("win");
                                // 还有盟友时要继续走完结算
                                break;
                            }
                        }
                        if (card.no === 7 && card.applied < 3) {
                            // 查哈克：应用少于 3 颗 ⇒ 最高属性 -1
                            if (bonusStrategy.value + hero.value.strategy >= bonusRecover.value + hero.value.recover && bonusStrategy.value + hero.value.strategy > 1) {
                                bonusStrategy.value -= 1;
                                say("查哈克：应用于它的骰子少于 3 颗 ⇒ -1【策略】");
                            } else if (bonusRecover.value + hero.value.recover > 1) {
                                bonusRecover.value -= 1;
                                say("查哈克：应用于它的骰子少于 3 颗 ⇒ -1【恢复】");
                            }
                        }
                        if (card.no === 9) {
                            // 白色恶魔：消耗 1 颗应用于未击败敌人的骰子
                            const die = invested.value.find((entry) => {
                                const owner = active.value.find((enemy) =>
                                    enemy.appliedDice.includes(entry.id),
                                );
                                return Boolean(owner && !owner.defeated);
                            });
                            if (die) {
                                invested.value = invested.value.filter((entry) => entry.id !== die.id);
                                spent.value = [
                                    ...spent.value,
                                    { ...die, face: null, used: false },
                                ];
                                say("白色恶魔：后续效果 ⇒ 消耗 1 颗应用于未击败敌人的骰子");
                            }
                        }
                    }
                }
                settleStep.value = 3;
                continue;
            }
            if (step === 3) {
                // 九头蛇：消耗之前先停一下，让玩家决定是否废除敌人身上的骰子换生命
                if (!hydraOffered.value) {
                    const hydra = active.value.find(
                        (card) => card.isScion && card.no === 3 && !card.defeated,
                    );
                    if (hydra) {
                        hydraOffered.value = true;
                        notify(
                            "九头蛇：可以废除敌人身上的骰子换 +2【生命】，或点「完成消耗环节」继续",
                        );
                        return;
                    }
                }
                // 耗尽
                if (isEndgameFight.value) {
                    const keep: DieState[] = [];
                    const rest: DieState[] = [];
                    for (const die of invested.value) {
                        const owner = active.value.find((card) => card.appliedDice.includes(die.id));
                        if (owner && !owner.defeated) keep.push(die);
                        else rest.push(die);
                    }
                    invested.value = keep;
                    spent.value = [...spent.value, ...rest.map((die) => ({ ...die, face: null, used: false }))];
                    say(`耗尽：保留 ${keep.length} 颗（应用于未击败敌人的），消耗 ${rest.length} 颗`);
                } else {
                    const exiling = invested.value.map((die) => ({ ...die, face: null, used: false }));
                    spent.value = [...spent.value, ...exiling];
                    say(`耗尽：消耗 ${invested.value.length} 颗骰子`);
                    invested.value = [];
                    // 血祭（23）/ 迷惑（28）：废除而非消耗，条件满足即自动完成
                    if (hasItem("血祭")) {
                        const red = spent.value.find((die) => die.color === "red");
                        const purple = spent.value.find((die) => die.color === "purple");
                        if (red && purple) {
                            spent.value = spent.value.filter(
                                (die) => die.id !== red.id && die.id !== purple.id,
                            );
                            training.value = [
                                ...training.value,
                                { ...red, face: null, used: false },
                                { ...purple, face: null, used: false },
                            ];
                            say("血祭：红色骰子 + 紫色骰子改为废除而非消耗");
                            completeOpportunityByNo(23);
                        }
                    }
                    if (hasItem("迷惑")) {
                        const purple = spent.value.find((die) => die.color === "purple");
                        if (purple) {
                            spent.value = spent.value.filter((die) => die.id !== purple.id);
                            training.value = [...training.value, { ...purple, face: null, used: false }];
                            say("迷惑：1 颗紫色骰子改为废除而非消耗");
                            completeOpportunityByNo(28);
                        }
                    }
                }
                // 查哈克：消耗所有应用于它的骰子
                const chahak = active.value.find((card) => card.isScion && card.no === 7);
                if (chahak) {
                    const ids = new Set(chahak.appliedDice);
                    const dice = invested.value.filter((die) => ids.has(die.id));
                    invested.value = invested.value.filter((die) => !ids.has(die.id));
                    spent.value = [...spent.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
                    say(`查哈克：消耗应用于它的 ${dice.length} 颗骰子`);
                }
                recoveredThisStep.value = 0;
                settleStep.value = 4;
                continue;
            }
            if (step === 4) {
                if (!spent.value.length || recoverRate.value <= 0) {
                    settleStep.value = 5;
                    continue;
                }
                say(`恢复环节：点击消耗区的骰子恢复，至多 ${recoverRate.value} 颗`);
                return;
            }
            if (step === 5) {
                settleStep.value = 6;
                continue;
            }
            // 第 6 步：清理
            cleanup();
            return;
        }
    }

    /** 坎马卓兹：把 1 点伤害摊到某个属性上 */
    function jiumaAbsorb(kind: "hp" | "strategy" | "recover") {
        const state = attrDamage.value;
        if (!state || state.left <= 0) return;
        if (kind === "strategy") {
            if (bonusStrategy.value + hero.value.strategy <= 1) {
                notify("【策略】已经是最低 1");
                return;
            }
            bonusStrategy.value -= 1;
            say("坎马卓兹：以 -1【策略】承受 1 点伤害");
        } else if (kind === "recover") {
            if (bonusRecover.value + hero.value.recover <= 1) {
                notify("【恢复】已经是最低 1");
                return;
            }
            bonusRecover.value -= 1;
            say("坎马卓兹：以 -1【恢复】承受 1 点伤害");
        } else {
            hp.value -= 1;
            say(`坎马卓兹：承受 1 点伤害（❤ ${Math.max(0, hp.value)}）`);
        }
        state.left -= 1;
        if (hp.value < 1) {
            attrDamage.value = null;
            finish("lose");
            return;
        }
        if (state.left <= 0) finishJiumaDamage();
    }

    /** 坎马卓兹：剩余伤害全部用【生命】承受 */
    function jiumaAbsorbAll() {
        const state = attrDamage.value;
        if (!state) return;
        const left = state.left;
        state.left = 0;
        hp.value -= left;
        say(`坎马卓兹：以【生命】承受剩余 ${left} 点伤害（❤ ${Math.max(0, hp.value)}）`);
        if (hp.value < 1) {
            attrDamage.value = null;
            finish("lose");
            return;
        }
        finishJiumaDamage();
    }

    function finishJiumaDamage() {
        const state = attrDamage.value;
        attrDamage.value = null;
        if (!state) return;
        const jiuma = active.value.find((card) => card.isScion && card.no === 1 && !card.defeated);
        if (jiuma) {
            const n = Math.min(state.total, influence.value.length);
            influence.value = influence.value.slice(0, influence.value.length - n);
            say(`　坎马卓兹：受到 ${state.total} 点伤害 ⇒ 废除影响牌堆顶部 ${n} 张`);
        }
        settleStep.value = 2;
        runSettlement();
    }

    /** 九头蛇：消耗骰子环节可废除应用于 1 名敌人的所有骰子，获得 +2【生命】 */
    function hydraBulkHeal() {
        const hydra = active.value.find((card) => card.isScion && card.no === 3 && !card.defeated);
        if (!hydra) {
            notify("九头蛇不在场");
            return;
        }
        if (phase.value !== "settle" || settleStep.value !== 3) {
            notify("只能在消耗骰子的环节使用");
            return;
        }
        const target = aliveEnemies.value
            .filter((card) => !card.isScion)
            .map((card) => ({
                card,
                dice: invested.value.filter((die) => card.appliedDice.includes(die.id)),
            }))
            .filter((entry) => entry.dice.length > 0)
            .sort((a, b) => b.dice.length - a.dice.length)[0];
        if (!target) {
            notify("没有可废除的、应用于敌人的骰子");
            return;
        }
        const ids = new Set(target.dice.map((die) => die.id));
        invested.value = invested.value.filter((die) => !ids.has(die.id));
        training.value = [
            ...training.value,
            ...target.dice.map((die) => ({ ...die, face: null, used: false })),
        ];
        hp.value = Math.min(hpCap.value, hp.value + 2);
        say(`九头蛇：废除「${target.card.name}」身上的 ${ids.size} 颗骰子 ⇒ +2【生命】（❤ ${hp.value}）`);
    }

    /** 卡利俄佩：恢复环节可以招募她上方的任意 1 颗骰子 */
    function calRecruit() {
        if (phase.value !== "settle" || settleStep.value !== 4) {
            notify("只能在恢复骰子的环节使用");
            return;
        }
        if (calRecruited.value) {
            notify("本个恢复环节已经招募过了");
            return;
        }
        const die = scionStore.value[0];
        if (!die) {
            notify("卡利俄佩上方没有骰子");
            return;
        }
        scionStore.value = scionStore.value.slice(1);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        calRecruited.value = true;
        say(`卡利俄佩：从她上方招募 1 颗${COLOR_CN[die.color]}色骰子`);
    }

    /** 恢复环节：点消耗区的骰子 */
    function recoverPick(dieId: string) {
        if (phase.value !== "settle" || settleStep.value !== 4) return;
        if (recoveredThisStep.value >= recoverRate.value) return;
        const die = spent.value.find((item) => item.id === dieId);
        if (!die) return;
        // 火山蛮灵：本场交战期间不可恢复【红骰】和【紫骰】
        const banned = combatRules.value.noRecoverColors;
        if (banned.includes(die.color)) {
            notify(`本场交战不能恢复${COLOR_CN[die.color]}色骰子`);
            return;
        }
        spent.value = spent.value.filter((item) => item.id !== dieId);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        recoveredThisStep.value += 1;
        say(`恢复 1 颗${COLOR_CN[die.color]}色骰子（${recoveredThisStep.value}/${recoverRate.value}）`);
    }

    /** 结束恢复（含海怪长矛的额外恢复） */
    function settleNext() {
        if (phase.value !== "settle" || result.value) return;
        if (campPick.value) {
            notify(`先处理卡面要求的营地顶牌操作：${campPick.value.reason}`);
            return;
        }
        if (drainChoice.value) {
            notify(`先处理「${drainChoice.value.cardName}」的惩罚选择`);
            return;
        }
        // 九头蛇停在「消耗骰子」环节：点这个继续
        if (settleStep.value === 3) {
            runSettlement();
            return;
        }
        // 其它环节被反应式询问 / 待处理项打断时，点一下继续
        if (settleStep.value !== 4) {
            runSettlement();
            return;
        }
        if (talent.value === "recoverPerOpportunity") {
            // 缆解：每有 1 个未完成的机遇，可以恢复 1 颗【蓝骰】或【绿骰】
            const candidates = spent.value.filter(
                (die) => die.color === "blue" || die.color === "green",
            );
            const n = Math.min(unfinishedOpportunities.value, candidates.length);
            if (n > 0) {
                const dice = candidates.slice(0, n);
                const ids = new Set(dice.map((die) => die.id));
                spent.value = spent.value.filter((die) => !ids.has(die.id));
                pool.value = [...pool.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
                say(`缆解：按 ${unfinishedOpportunities.value} 个未完成机遇恢复 ${n} 颗骰子`);
            }
        }
        settleStep.value = 5;
        runSettlement();
    }

    /** 清理 */
    function cleanup() {
        // 杀戮卡惩罚：每有一张造成过伤害的杀戮卡，废除 1 颗骰子
        if (talent.value !== "weakenForHp") {
            const bloodshed = active.value.filter(
                (card) =>
                    card.kind === "bloodshed" &&
                    card.dealtDamage &&
                    !card.ignoreEffect &&
                    !card.head,
            ).length;
            if (bloodshed > 0) {
                let left = bloodshed;
                while (left > 0) {
                    const die = pool.value[0] ?? invested.value[0] ?? spent.value[0];
                    if (!die) break;
                    pool.value = pool.value.filter((item) => item.id !== die.id);
                    invested.value = invested.value.filter((item) => item.id !== die.id);
                    spent.value = spent.value.filter((item) => item.id !== die.id);
                    training.value = [...training.value, { ...die, face: null, used: false }];
                    left -= 1;
                }
                say(`清理：${bloodshed} 张杀戮卡造成过伤害 ⇒ 废除 ${bloodshed - left} 颗骰子`);
            }
        } else if (active.value.some((card) => card.kind === "bloodshed" && card.dealtDamage)) {
            say("诺克斯：忽略杀戮敌人的 ⊝ 惩罚（没废除骰子）");
        }
        // 头目影响牌堆
        const primusRule = active.value.find((card) => card.isPrimus);
        const ignoreOthers = primusRule
            ? getTgtPrimus(primusRule.no).rule?.ignoreOthers
            : false;
        // 坎马卓兹：所有被弃置的敌人都进影响堆（即使没有【头目影响】）
        const jiumaRule = active.value.some(
            (card) => card.isScion && card.no === 1 && !card.defeated,
        );
        for (const card of active.value.filter((item) => item.defeated && !item.isScion)) {
            if (card.isPrimus) continue;
            if (ignoreOthers) continue;
            if (jiumaRule) {
                influence.value = [...influence.value, card.no];
                say(`清理（坎马卓兹）：「${card.name}」放入【头目影响】牌堆顶部`);
                continue;
            }
            if (card.influence > 0) {
                // 粘土胸甲：忽略其【头目影响】并弃置这张卡
                const armor = inventory.value.find((item) => item.name === "粘土胸甲");
                if (armor) {
                    inventory.value = inventory.value.filter((item) => item.uid !== armor.uid);
                    say(`　粘土胸甲：忽略「${card.name}」的【头目影响】并弃置它`);
                    continue;
                }
                const amount = card.foe ? 0 : card.influence;
                for (let i = 0; i < amount; i += 1) influence.value = [...influence.value, card.no];
                if (amount) say(`清理：「${card.name}」加入【头目影响】牌堆（+${amount}）`);
            }
        }
        // 弃置其他活动卡
        const keepDefeated = Boolean(
            active.value.find((card) => card.isPrimus && getTgtPrimus(card.no).rule?.keepDefeated),
        );
        // 竞争者被打倒：先把灾祸 / 战利品结算掉，再把它从场上移除
        const fallenPrimus = active.value.find((card) => card.isPrimus && card.defeated);
        if (fallenPrimus) {
            // 该营地不再有竞争者，避免重复挑战 / 重复计数
            for (const camp of camps.value) {
                if (camp.primusNo === fallenPrimus.no) camp.primusNo = null;
            }
            applyPrimusBane(fallenPrimus.no);
            if (talent.value === "primusTrophy") {
                const strong = [...training.value].sort(
                    (a, b) => COLORS.indexOf(b.color) - COLORS.indexOf(a.color),
                )[0];
                if (strong) {
                    training.value = training.value.filter((die) => die.id !== strong.id);
                    pool.value = [...pool.value, { ...strong, face: null, used: false }];
                    say(`模仿大师：招募训练场最强的${COLOR_CN[strong.color]}色骰子`);
                }
                const def = getTgtPrimus(fallenPrimus.no);
                inventory.value = [
                    ...inventory.value,
                    {
                        uid: uid("trophy"),
                        kind: "trophy",
                        name: `${def.name}（战利品）`,
                        text: `${def.special ?? ""} ${def.start ?? ""}`.trim() || def.bane,
                        once: false,
                    },
                ];
                say(`模仿大师：把「${def.name}」收为物品`);
            }
            combatKind.value = "normal";
        }
        if (isEndgameFight.value) {
            say("清理：终局规则，未击败的敌人留场");
            active.value = active.value.filter((card) => !card.defeated || card.isScion);
        } else if (keepDefeated) {
            active.value = [];
        } else {
            const n = active.value.length;
            active.value = [];
            if (n) say(`清理：弃置 ${n} 张活动卡`);
        }
        endRound("交战结束");
    }

    /** 灾祸：全部自动结算 */
    function applyPrimusBane(no: number) {
        const def = getTgtPrimus(no);
        const ignore = baneIgnoreItem();
        if (ignore) {
            inventory.value = inventory.value.filter((item) => item.uid !== ignore.uid);
            say(`灾祸（${def.name}）被「${ignore.name}」忽略`);
            return;
        }
        say(`灾祸（${def.name}）：${def.bane}`);
        const setAttr = (key: "hp" | "strategy" | "recover", value: number) => {
            if (key === "hp") hp.value = Math.max(1, Math.min(hpCap.value, value));
            else if (key === "strategy")
                bonusStrategy.value = Math.max(1, Math.min(6, value)) - hero.value.strategy;
            else bonusRecover.value = Math.max(1, Math.min(6, value)) - hero.value.recover;
        };
        const attrList = () => [
            { key: "hp" as const, value: hp.value },
            { key: "strategy" as const, value: strategyRate.value },
            { key: "recover" as const, value: recoverRate.value },
        ];
        const label = (key: string) =>
            key === "hp" ? "【生命】" : key === "strategy" ? "【策略】" : "【恢复】";
        if (no === 1) {
            const sorted = attrList().sort((a, b) => a.value - b.value);
            const low = sorted[0]!;
            const high = sorted[2]!;
            if (low.value === high.value) {
                for (const entry of attrList()) setAttr(entry.key, entry.value - 1);
                say("灾祸：所有属性相等 ⇒ 每种属性 -1");
            } else {
                setAttr(low.key, high.value);
                setAttr(high.key, low.value);
                say(`灾祸：互换最高${label(high.key)}与最低${label(low.key)}`);
            }
        } else if (no === 2) {
            recoverPickAny(99);
            say("灾祸：撤回所有骰子并恢复所有骰子");
        } else if (no === 3) {
            for (let i = 0; i < 4; i += 1) {
                const tactic = inventory.value.find((item) => item.kind === "tactic");
                if (tactic) {
                    inventory.value = inventory.value.filter((item) => item.uid !== tactic.uid);
                    say(`灾祸：废除战术「${tactic.name}」`);
                } else if (bonusStrategy.value + hero.value.strategy > 1) {
                    bonusStrategy.value -= 1;
                    say("灾祸：-1【策略】");
                } else if (bonusRecover.value + hero.value.recover > 1) {
                    bonusRecover.value -= 1;
                    say("灾祸：-1【恢复】");
                } else if (hp.value > 1) {
                    hp.value -= 1;
                    say("灾祸：-1【生命】");
                } else break;
            }
            recoverPickAny(99);
        } else if (no === 4) {
            if (pool.value.length < training.value.length) {
                say("灾祸：已招募的骰子少于训练场 ⇒ 忽略此灾祸");
            } else {
                recoverPickAny(99);
                const kept = pool.value.map((die) => ({ ...die, face: null, used: false }));
                pool.value = training.value.map((die) => ({ ...die, face: null, used: false }));
                training.value = kept;
                say("灾祸：训练场的骰子与骰池互换");
            }
        } else if (no === 5) {
            const purple = pool.value.filter((die) => die.color === "purple").length;
            if (!purple) {
                hp.value -= 2;
                say("灾祸：没有招募过【紫色骰子】⇒ -2【生命】");
                if (hp.value < 1) {
                    finish("lose");
                    return;
                }
            } else {
                for (let i = 0; i < purple; i += 1) {
                    if (
                        bonusStrategy.value + hero.value.strategy >=
                        bonusRecover.value + hero.value.recover &&
                        bonusStrategy.value + hero.value.strategy > 1
                    ) {
                        bonusStrategy.value -= 1;
                        say(`灾祸：第 ${i + 1} 颗【紫色骰子】⇒ -1【策略】`);
                    } else if (bonusRecover.value + hero.value.recover > 1) {
                        bonusRecover.value -= 1;
                        say(`灾祸：第 ${i + 1} 颗【紫色骰子】⇒ -1【恢复】`);
                    } else if (hp.value > 1) {
                        hp.value -= 1;
                        say(`灾祸：第 ${i + 1} 颗【紫色骰子】⇒ -1【生命】`);
                    }
                }
            }
        } else if (no === 6) {
            const n = Math.max(strategyRate.value, recoverRate.value, hp.value);
            const withInfluence = camps.value
                .map((camp, index) => ({ camp, index }))
                .filter((entry) => {
                    const top = entry.camp.cards[entry.camp.cards.length - 1];
                    return top !== undefined && (getConflict(top)?.influence ?? 0) > 0;
                })
                .map((entry) => entry.index);
            const plain = camps.value
                .map((camp, index) => ({ camp, index }))
                .filter((entry) => entry.camp.cards.length > 0)
                .map((entry) => entry.index);
            const order = [...withInfluence, ...plain.filter((i) => !withInfluence.includes(i))];
            const picked = order.slice(0, n);
            for (const index of picked) {
                const camp = camps.value[index]!;
                const cardNo = camp.cards.pop();
                if (cardNo === undefined) continue;
                const card = getConflict(cardNo);
                if (card && card.influence > 0) {
                    for (let i = 0; i < card.influence; i += 1) influence.value = [...influence.value, card.no];
                    say(`灾祸：营地 ${index + 1} 顶部「${card.name}」加入影响堆`);
                } else if (card) {
                    say(`灾祸：营地 ${index + 1} 顶部「${card.name}」弃置`);
                }
            }
            say(`灾祸：按最高属性 ${n} 处理了 ${picked.length} 个营地`);
        } else if (no === 7) {
            let hitFaces = 0;
            let abolished = 0;
            while (hitFaces < 6 && pool.value.length) {
                const die = [...pool.value].sort(
                    (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
                )[0]!;
                pool.value = pool.value.filter((item) => item.id !== die.id);
                training.value = [...training.value, { ...die, face: null, used: false }];
                hitFaces += DIE_FACES[die.color].filter((face) => damageOf(face) > 0).length;
                abolished += 1;
            }
            say(`灾祸：废除 ${abolished} 颗骰子（合计 ${hitFaces} 个命中面）`);
            recoverPickAny(99);
        } else if (no === 8) {
            if (hero.value.no === 8) {
                autoDropAllAttr(1, "灾祸·阿普利斯");
            } else {
                applyPrimusBane(hero.value.no);
            }
        } else if (no === 9) {
            recoverPickAny(99);
            let weakened = 0;
            let failed = 0;
            for (let i = 0; i < 5; i += 1) {
                const target = [...pool.value]
                    .filter((die) => COLORS.indexOf(die.color) > 0)
                    .sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color))[0];
                const weaker = target
                    ? training.value.find(
                        (die) => die.color === COLORS[COLORS.indexOf(target.color) - 1],
                    )
                    : undefined;
                if (target && weaker) {
                    pool.value = pool.value.filter((die) => die.id !== target.id);
                    training.value = training.value.filter((die) => die.id !== weaker.id);
                    training.value = [...training.value, { ...target, face: null, used: false }];
                    pool.value = [...pool.value, { ...weaker, face: null, used: false }];
                    weakened += 1;
                } else {
                    failed += 1;
                }
            }
            const spend = pool.value.slice(0, Math.min(failed, pool.value.length));
            pool.value = pool.value.slice(spend.length);
            spent.value = [...spent.value, ...spend.map((die) => ({ ...die, face: null, used: false }))];
            say(`灾祸：削弱 ${weakened} 次，无法削弱的 ${failed} 次改为消耗 ${spend.length} 颗骰子`);
        }
        if (hp.value < 1) finish("lose");
    }

    /** 一轮结束 */
    function endRound(reason: string) {
        if (result.value) return;
        // 终局交战还没打完：不出营地，继续下一轮交战
        if (isEndgameFight.value && aliveEnemies.value.length) {
            round.value += 1;
            settleStep.value = 1;
            throwsUsed.value = 0;
            appliedThisStep.value = [];
            appliedThisRound.value = 0;
            recoveredThisStep.value = 0;
            say(`— ${reason}，交战继续（第 ${round.value} 轮）—`);
            startStrategy();
            return;
        }
        // 全部竞争者打完后进入终局
        if (
            !endgameReady.value &&
            defeatedPrimus.value.length >= primusNos.value.length &&
            primusNos.value.length > 0
        ) {
            endgameReady.value = true;
            say("所有竞争者已被击败：下一轮可以直接登上山顶挑战头目");
            notify("所有竞争者已被击败：下一轮登上山顶");
        }
        if (scionDefeated.value) {
            finish("win");
            return;
        }
        // 倍增（29）：有敌人获得 +2 随从，且你在该冲突中幸存
        if (skullSurvived.value && completeOpportunityByNo(29)) {
            say("倍增：有敌人获得 +2 随从且你幸存下来");
        }
        skullSurvived.value = false;
        extraMove.value = false;
        round.value += 1;
        pendingMove.value = true;
        phase.value = "activate";
        settleStep.value = 1;
        throwsUsed.value = 0;
        appliedThisStep.value = [];
        hpLossPending.value = [];
        say(`— ${reason}，进入第 ${round.value} 轮 —`);
    }

    /* ---------- 骰子操作（训练场） ---------- */
    /** 自动执行「招募 / 加强骰子」类奖励：加强优先（把骰池最弱的换成训练场里更强的），训练场没了就改为招募 */
    function autoDiceGrant(
        count: number,
        reason = "奖励",
        mode: "either" | "upgrade" | "recruit" = "either",
    ) {
        let left = count;
        let upgraded = 0;
        let recruited = 0;
        while (left > 0) {
            const weakest =
                mode === "recruit"
                    ? undefined
                    : [...pool.value].sort(
                        (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
                    )[0];
            const next = weakest ? COLORS[COLORS.indexOf(weakest.color) + 1] : undefined;
            const candidate =
                next && weakest
                    ? training.value.find((die) => die.color === next)
                    : undefined;
            if (weakest && candidate) {
                pool.value = pool.value.filter((die) => die.id !== weakest.id);
                training.value = training.value.filter((die) => die.id !== candidate.id);
                training.value = [...training.value, { ...weakest, face: null, used: false }];
                pool.value = [...pool.value, { ...candidate, face: null, used: false }];
                upgraded += 1;
                left -= 1;
                continue;
            }
            if (mode === "upgrade") break;
            const weakestTraining = [...training.value].sort(
                (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
            )[0];
            if (!weakestTraining) break;
            training.value = training.value.filter((die) => die.id !== weakestTraining.id);
            pool.value = [...pool.value, { ...weakestTraining, face: null, used: false }];
            recruited += 1;
            left -= 1;
        }
        const parts: string[] = [];
        if (upgraded) parts.push(`加强 ${upgraded} 颗`);
        if (recruited) parts.push(`招募 ${recruited} 颗`);
        say(
            parts.length
                ? `${reason}：${parts.join("、")}骰子`
                : `${reason}：训练场已经没有可用的骰子`,
        );
    }

    function recruit(dieId: string) {
        const die = training.value.find((item) => item.id === dieId);
        if (!die) return;
        // 默认必须招募最弱的可行骰子
        const weakest = Math.min(...training.value.map((item) => COLORS.indexOf(item.color)));
        if (COLORS.indexOf(die.color) > weakest) {
            notify("招募时必须先拿最弱的骰子");
            return;
        }
        training.value = training.value.filter((item) => item.id !== dieId);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        say(`招募 1 颗${COLOR_CN[die.color]}色骰子`);
    }

    function abolish(dieId: string) {
        const die = pool.value.find((item) => item.id === dieId && !item.used);
        if (!die) return;
        pool.value = pool.value.filter((item) => item.id !== dieId);
        training.value = [...training.value, { ...die, face: null, used: false }];
        say(`废除 1 颗${COLOR_CN[die.color]}色骰子`);
    }

    /** 强化 / 弱化：废除一颗再招募相邻的更强 / 更弱骰 */
    function shiftDie(dieId: string, direction: "up" | "down") {
        const die = pool.value.find((item) => item.id === dieId);
        if (!die) return;
        const index = COLORS.indexOf(die.color);
        const target = COLORS[index + (direction === "up" ? 1 : -1)];
        if (!target) {
            notify(direction === "up" ? "已经是最强的红色骰子" : "已经是最弱的黄色骰子");
            return;
        }
        const candidate = training.value.find((item) => item.color === target);
        if (!candidate) {
            notify(`训练场里没有${COLOR_CN[target]}色骰子`);
            return;
        }
        pool.value = pool.value.filter((item) => item.id !== dieId);
        training.value = training.value.filter((item) => item.id !== candidate.id);
        training.value = [...training.value, { ...die, face: null, used: false }];
        pool.value = [...pool.value, { ...candidate, face: null, used: false }];
        say(
            `${direction === "up" ? "强化" : "弱化"}：${COLOR_CN[die.color]}色骰子 → ${COLOR_CN[target]}色骰子`,
        );
    }

    /* ---------- 物品 ---------- */
    function useItem(itemUid: string) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item) return;
        if (combatRules.value.noItem) {
            notify("本场战斗不可使用物品");
            return;
        }
        if (item.kind === "opportunity") {
            notify("机遇卡按卡面条件完成，点「完成」结算奖励");
            return;
        }
        say(`使用「${item.name}」：${item.text}`);
        if (item.kind === "tactic") {
            if (item.tacticKind === "heal2") {
                hp.value = Math.min(hpCap.value, hp.value + 2);
                say("　+2【生命】");
            } else if (item.tacticKind === "rerollRecover") {
                const unapplied = invested.value.filter((die) => !die.used);
                for (const die of unapplied) {
                    const faces = DIE_FACES[die.color];
                    die.face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                }
                say(`　重掷了 ${unapplied.length} 颗未应用骰子`);
                recoverPickAny(2);
            } else if (item.tacticKind === "daze") {
                const target = [...aliveEnemies.value].sort((a, b) => b.damage - a.damage)[0];
                if (target) {
                    target.damage = 0;
                    say(`　「${target.name}」本环节伤害减至 0`);
                }
            } else {
                const target = [...aliveEnemies.value].sort((a, b) => b.damage - a.damage)[0];
                if (target) {
                    target.ignoreEffect = true;
                    say(`　无视「${target.name}」的效果`);
                }
            }
            // 得西穆：使用物品恢复
            if (talent.value === "itemRecover" && item.once) {
                recoverPickAny(1);
                hp.value = Math.min(hpCap.value, hp.value + 1);
                say("　精英战术家：恢复 1 颗骰子 +1【生命】");
            }
            consumeItem(item);
            return;
        }
        // 冲突物品：逐条自动结算
        if (/恢复所有骰子/.test(item.text)) {
            applyReward({ kind: "recoverAll" });
        } else if (/恢复至多 5 颗骰子/.test(item.text)) {
            applyReward({ kind: "recoverUpTo", amount: 5 });
        } else if (/恢复所有【蓝色骰子】/.test(item.text)) {
            recoverColor("blue");
        } else if (/忽略 1 个灾祸/.test(item.text)) {
            notify("这张物品会在结算灾祸时自动消耗，不用手动点「使用」");
            return;
        } else if (/所附带的\s*\+随从/.test(item.text)) {
            if (!ignoreSkullBonus()) return;
        } else if (/获得 1 个战术/.test(item.text)) {
            const no = tacticArea.value[0];
            if (no === undefined) {
                notify("战术区已经没有战术");
                return;
            }
            if (inventory.value.length >= inventoryCap.value) {
                notify("库存已满，先弃置或使用物品");
                return;
            }
            gainTactic(no);
        } else if (/仅使用绿骰/.test(item.text)) {
            notify("吸血鬼之力是被动效果：只用绿色骰子 / 黄色骰子击败敌人时自动 +1【生命】");
            return;
        } else if (/使用另一个【一次性】物品时/.test(item.text)) {
            notify("训练拳套会自动代替其他一次性物品被弃置");
            return;
        } else if (/撤回 1 颗骰子以忽略 1 名非头目敌人的伤害/.test(item.text)) {
            notify("再生会在承受伤害开始时自动结算");
            return;
        } else if (/观战时忽略头目的观战惩罚|若你将受到 5 点及以上伤害|放置在【头目影响】牌堆上时|将要撤回一颗骰子时/.test(item.text)) {
            notify("这张物品的效果是自动触发的，不用手动使用");
            return;
        } else if (/削弱骰池中的 1 颗骰子以额外执行 1 个行动/.test(item.text)) {
            useJavelin();
            return;
        } else if (/从骰池中消耗 1 颗骰子，从而将 1 个未命中结果改为/.test(item.text)) {
            useFlail();
            return;
        } else if (/将 1 种颜色的所有已投入骰子中的未命中结果改为【命中】/.test(item.text)) {
            const colors = [
                ...new Set(
                    invested.value.filter((die) => !die.used && die.face === "miss").map((die) => die.color),
                ),
            ];
            for (const color of colors) {
                for (const die of invested.value) {
                    if (die.color === color && die.face === "miss") die.face = "hit";
                }
            }
            say(
                `　短弓：${colors.map((c) => `${COLOR_CN[c]}色骰子`).join("、")}的未命中改为命中`,
            );
        } else if (/会因 3 点伤害被击败/.test(item.text)) {
            useSpikedArmor();
            return;
        } else if (/移动至任意一个营地/.test(item.text)) {
            extraMove.value = true;
            say("　火山泥流：本轮可以移动到任意一个营地");
        } else if (/移动到另一个任意营地/.test(item.text)) {
            markMoveItem.value = item.uid;
            say("　马克胡特：在中栏「营地顶牌操作」里选择来源营地与目标营地");
            return;
        } else {
            say("　（这条效果按卡面手动结算）");
        }
        if (talent.value === "itemRecover" && item.once) {
            recoverPickAny(1);
            hp.value = Math.min(hpCap.value, hp.value + 1);
            say("　精英战术家：恢复 1 颗骰子 +1【生命】");
        }
        consumeItem(item);
    }

    /** 从战术区取 1 张战术进库存 */
    function gainTactic(no: number) {
        const tactic = TGT_TACTICS.find((item) => item.no === no);
        if (!tactic || !tacticArea.value.includes(no)) return;
        if (inventory.value.length >= inventoryCap.value) {
            notify("库存已满，先弃置或使用物品");
            return;
        }
        tacticArea.value = tacticArea.value.filter((item) => item !== no);
        inventory.value = [
            ...inventory.value,
            {
                uid: uid("tac"),
                kind: "tactic",
                name: tactic.name,
                text: tactic.text,
                once: true,
                tacticKind: tactic.kind,
            },
        ];
        say(`从战术区取得「${tactic.name}」`);
    }

    /** 撤回 1 颗骰子：若持有罗马短剑，改为招募至多 2 颗骰子 */
    function withdrawDie(die: DieState) {
        const sword = inventory.value.find((item) => item.name === "罗马短剑");
        invested.value = invested.value.filter((item) => item.id !== die.id);
        spent.value = spent.value.filter((item) => item.id !== die.id);
        if (sword) {
            inventory.value = inventory.value.filter((item) => item.uid !== sword.uid);
            let left = 2;
            while (left > 0 && training.value.length) {
                const weakest = [...training.value].sort(
                    (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color),
                )[0]!;
                training.value = training.value.filter((item) => item.id !== weakest.id);
                pool.value = [...pool.value, { ...weakest, face: null, used: false }];
                left -= 1;
            }
            say("罗马短剑：撤回改为招募至多 2 颗骰子");
            return;
        }
        pool.value = [...pool.value, { ...die, face: null, used: false }];
    }

    /** 流星锤（∞）：消耗骰池 1 颗骰子，把 1 个未命中改为命中 */
    function useFlail() {
        if (!hasItem("流星锤")) {
            notify("没有「流星锤」");
            return;
        }
        const miss = invested.value.find((die) => !die.used && die.face === "miss");
        const cost = pool.value[0];
        if (!miss || !cost) {
            notify("需要骰池里有 1 颗骰子、且有未应用的未命中");
            return;
        }
        pool.value = pool.value.slice(1);
        spent.value = [...spent.value, { ...cost, face: null, used: false }];
        miss.face = "hit";
        say(`流星锤：消耗 1 颗${COLOR_CN[cost.color]}色骰子，把 1 个未命中改为命中`);
    }

    /** 标枪（∞）：策略阶段后削弱骰池 1 颗骰子，换取额外 1 次行动 */
    function useJavelin() {
        if (!hasItem("标枪")) {
            notify("没有「标枪」");
            return;
        }
        if (phase.value !== "strategy") {
            notify("只能在策略阶段使用");
            return;
        }
        const die = pool.value.find((item) => COLORS.indexOf(item.color) > 0);
        if (!die) {
            notify("骰池里没有可削弱的骰子");
            return;
        }
        shiftDie(die.id, "down");
        if (throwsUsed.value > 0) throwsUsed.value -= 1;
        say("标枪：削弱 1 颗骰子，换取额外 1 次行动");
    }

    /** 刺盾：把消耗区里该颜色的骰子全部恢复 */
    function recoverColor(color: DieColor) {
        const dice = spent.value.filter((die) => die.color === color);
        if (!dice.length) {
            notify(`消耗区没有${COLOR_CN[color]}色骰子`);
            return;
        }
        const ids = new Set(dice.map((die) => die.id));
        spent.value = spent.value.filter((die) => !ids.has(die.id));
        pool.value = [...pool.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
        say(`　恢复 ${dice.length} 颗${COLOR_CN[color]}色骰子`);
    }

    /** 强健体魄：忽略 1 名非头目敌人附带的 +随从（优先随从最多的那个） */
    function ignoreSkullBonus() {
        const target = [...active.value]
            .filter((card) => !card.defeated && !card.isScion && !card.ignoreEffect && card.skulls > 0)
            .sort((a, b) => b.skulls - a.skulls)[0];
        if (!target) {
            notify("场上没有带「+随从」的非头目敌人");
            return false;
        }
        const skulls = target.skulls;
        target.skulls = 0;
        target.ignoreEffect = true;
        pendingPicks.value = Math.max(0, pendingPicks.value - skulls);
        say(`　强健体魄：「${target.name}」的 +${skulls} 随从被忽略`);
        if (phase.value === "activate" && !pendingMove.value) continueExtra();
        return true;
    }

    /** 尖刺铠甲：若一名非头目敌人会因 3 点伤害被击败，则对它造成 3 点伤害 */
    function useSpikedArmor() {
        const armor = inventory.value.find((item) => item.name === "尖刺铠甲");
        if (!armor) {
            notify("没有「尖刺铠甲」");
            return;
        }
        const target = aliveEnemies.value
            .filter((card) => !card.isScion)
            .sort((a, b) => a.life - b.life)[0];
        if (!target || target.life > 3) {
            notify("没有生命 ≤ 3 的非头目敌人");
            return;
        }
        inventory.value = inventory.value.filter((item) => item.uid !== armor.uid);
        target.life = Math.max(0, target.life - 3);
        say(`尖刺铠甲：「${target.name}」受到 3 点伤害（剩余 ${target.life}）`);
        if (target.life <= 0 && !target.defeated) defeat(target);
    }

    /** 一次性物品 / 战术用完弃置（训练拳套可代替弃置） */
    function consumeItem(item: TgtItem) {
        if (!item.once) return;
        if (item.name !== "训练拳套") {
            const glove = inventory.value.find((entry) => entry.name === "训练拳套");
            if (glove) {
                inventory.value = inventory.value.filter((entry) => entry.uid !== glove.uid);
                say(`　训练拳套被弃置，替代了「${item.name}」`);
                return;
            }
        }
        inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
        say(`　「${item.name}」已弃置`);
    }

    function recoverPickAny(count: number) {
        const dice = spent.value.slice(0, Math.max(0, count));
        if (!dice.length) return;
        spent.value = spent.value.slice(dice.length);
        pool.value = [...pool.value, ...dice.map((die) => ({ ...die, face: null, used: false }))];
    }

    function discardItem(itemUid: string) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item) return;
        inventory.value = inventory.value.filter((entry) => entry.uid !== itemUid);
        say(`弃置「${item.name}」`);
    }

    /** 机遇卡：完成并领取奖励 */
    function completeOpportunity(itemUid: string) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item || item.kind !== "opportunity") return;
        item.done = true;
        say(`完成机遇「${item.name}」`);
        if (item.reward) applyReward(item.reward);
        if (item.rewardText) say(`★ 奖励：${item.rewardText}`);
        // 上帝之酒（27）：另一个机遇完成时它随即完成并移除
        if (item.no !== 27) {
            const wine = inventory.value.find(
                (entry) => entry.kind === "opportunity" && entry.no === 27 && !entry.done,
            );
            if (wine) {
                wine.done = true;
                inventory.value = inventory.value.filter((entry) => entry.uid !== wine.uid);
                say(`上帝之酒：另一个机遇已完成 ⇒ 「上帝之酒」完成并移除，英雄技能恢复`);
            }
        }
    }

    /* ---------- 诺克斯：削弱换生命 ---------- */
    function weakenForHp(dieId: string) {
        if (talent.value !== "weakenForHp") {
            notify("只有诺克斯能用这个能力");
            return;
        }
        const die = pool.value.find((item) => item.id === dieId);
        if (!die) return;
        const index = COLORS.indexOf(die.color);
        const target = COLORS[index - 1];
        if (!target) {
            notify("已经是最弱的黄色骰子");
            return;
        }
        const candidate = training.value.find((item) => item.color === target);
        if (!candidate) {
            notify(`训练场里没有${COLOR_CN[target]}色骰子`);
            return;
        }
        pool.value = pool.value.filter((item) => item.id !== dieId);
        training.value = training.value.filter((item) => item.id !== candidate.id);
        training.value = [...training.value, { ...die, face: null, used: false }];
        pool.value = [...pool.value, { ...candidate, face: null, used: false }];
        hp.value = Math.min(hpCap.value, hp.value + 1);
        say(`混乱中立：削弱${COLOR_CN[die.color]}色骰子为${COLOR_CN[target]}色骰子，+1【生命】`);
    }

    /* ---------- 营地顶牌操作（卡面要求时） ---------- */
    type CampPickKind = "bloodshed" | "sport" | "conflict" | "opportunity";
    const CONFLICT_KIND_CN: Record<CampPickKind, string> = {
        bloodshed: "杀戮卡",
        sport: "竞技卡",
        conflict: "杀戮或竞技卡",
        opportunity: "机遇卡",
    };

    /** 弃置某个营地顶部的冲突卡（视为已击败：带【头目影响】的进影响堆） */
    function discardCampTop(index: number, kind?: ConflictKind) {
        const camp = camps.value[index];
        if (!camp || !camp.cards.length) return false;
        const no = camp.cards[camp.cards.length - 1]!;
        const card = getConflict(no);
        if (!card) return false;
        if (card.kind === "opportunity") return false;
        if (kind && card.kind !== kind) {
            notify(`这块营地顶部不是${CONFLICT_KIND_CN[kind]}`);
            return false;
        }
        camp.cards.pop();
        if (card.influence > 0) {
            for (let i = 0; i < card.influence; i += 1) influence.value = [...influence.value, card.no];
        }
        say(
            `弃置营地 ${index + 1} 顶部「${card.name}」并视为已击败${card.influence ? `（+${card.influence} 影响）` : ""}`,
        );
        return true;
    }

    /** 拿取某个营地顶部的机遇卡 */
    function takeCampOpportunity(index: number) {
        const camp = camps.value[index];
        if (!camp || !camp.cards.length) return false;
        const no = camp.cards[camp.cards.length - 1]!;
        const card = getConflict(no);
        if (!card || card.kind !== "opportunity") {
            notify("这块营地顶部不是机遇卡");
            return false;
        }
        camp.cards.pop();
        takeOpportunity(card);
        return true;
    }

    /* ---------- 卡面要求的「营地顶牌操作」 ---------- */
    const campPickQueue = ref<{ kind: CampPickKind; reason: string }[]>([]);
    const campPick = computed(() => campPickQueue.value[0] ?? null);
    /** 符合某类要求的营地（卡面只允许挑这些） */
    function campOptionsFor(kind: CampPickKind) {
        return camps.value
            .map((camp, index) => ({
                index,
                card: camp.cards.length ? getConflict(camp.cards[camp.cards.length - 1]!) : undefined,
            }))
            .filter((entry) => {
                const card = entry.card;
                if (!card) return false;
                if (kind === "opportunity") return card.kind === "opportunity";
                if (card.kind === "opportunity") return false;
                return kind === "conflict" || card.kind === kind;
            })
            .map((entry) => ({
                index: entry.index,
                name: entry.card!.name,
                kind: entry.card!.kind,
                influence: entry.card!.influence,
            }));
    }
    /** 只有确实符合卡面要求的营地才能选 */
    const campPickOptions = computed(() =>
        campPick.value ? campOptionsFor(campPick.value.kind) : [],
    );

    function pushCampPick(kind: CampPickKind, reason: string) {
        if (campPickQueue.value.some((entry) => entry.reason === reason)) return;
        if (!campOptionsFor(kind).length) {
            say(`${reason}：没有符合条件的营地顶部卡，效果不产生`);
            return;
        }
        campPickQueue.value = [...campPickQueue.value, { kind, reason }];
    }

    function resolveCampPick(index: number) {
        const pick = campPick.value;
        if (!pick) return;
        if (!campPickOptions.value.some((option) => option.index === index)) {
            notify(`这块营地顶部不是${CONFLICT_KIND_CN[pick.kind]}`);
            return;
        }
        const done =
            pick.kind === "opportunity"
                ? takeCampOpportunity(index)
                : discardCampTop(index, pick.kind === "conflict" ? undefined : pick.kind);
        if (done) campPickQueue.value = campPickQueue.value.slice(1);
    }

    /** 兜底：符合条件的营地顶牌已经被别的效果用掉时，跳过这条 */
    function skipCampPick() {
        const pick = campPick.value;
        if (!pick) return;
        if (campPickOptions.value.length) {
            notify("还有符合条件的营地，请选择一块");
            return;
        }
        say(`${pick.reason}：没有符合条件的营地顶部卡，跳过`);
        campPickQueue.value = campPickQueue.value.slice(1);
    }

    /** 卡利俄佩：消耗等量命中，移除她上方的骰子 */
    function clearCalDice() {
        const cal = active.value.find((card) => card.isScion && card.no === 4 && !card.defeated);
        if (!cal) {
            notify("只有面对卡利俄佩时才能这样做");
            return;
        }
        const need = scionStore.value.length;
        if (!need) return;
        const hits = invested.value.filter((die) => !die.used && damageOf(die.face) > 0);
        if (hits.length < need) {
            notify(`需要消耗 ${need} 个命中（当前 ${hits.length} 个）`);
            return;
        }
        const take = hits.slice(0, need);
        invested.value = invested.value.filter((die) => !take.some((item) => item.id === die.id));
        spent.value = [
            ...spent.value,
            ...take.map((die) => ({ ...die, face: null, used: false })),
        ];
        scionStore.value = [];
        say(`卡利俄佩：消耗 ${need} 个命中，移除她上方的骰子`);
    }

    /** 伊察姆卡拜因：废除 1 个命中，弃置【头目影响】牌堆顶部的卡牌 */
    function burnHitForInfluence() {
        const scion8 = active.value.find(
            (card) => card.isScion && card.no === 8 && !card.defeated,
        );
        if (!scion8) {
            notify("只有面对伊察姆卡拜因时才能这样做");
            return;
        }
        if (!influence.value.length) {
            notify("【头目影响】牌堆已经空了");
            return;
        }
        const hit = invested.value.find((die) => !die.used && die.face === "crit");
        if (!hit) {
            notify("投入区没有未应用的【暴击】");
            return;
        }
        invested.value = invested.value.filter((die) => die.id !== hit.id);
        spent.value = [...spent.value, { ...hit, face: null, used: false }];
        influence.value = influence.value.slice(0, influence.value.length - 1);
        say(`伊察姆卡拜因：废除 1 个【暴击】，弃置【头目影响】顶部 1 张（剩 ${influenceCount.value}）`);
    }

    /** 马克胡特：把某个营地顶部的冲突牌移到另一个营地顶部 */
    function moveCampTop(from: number, to: number) {
        if (!markMoveItem.value) {
            notify("先使用「马克胡特」");
            return;
        }
        if (from === to) {
            notify("来源和目标不能是同一个营地");
            return;
        }
        const source = camps.value[from];
        const target = camps.value[to];
        if (!source || !target) return;
        const no = source.cards.pop();
        if (no === undefined) {
            notify("来源营地没有冲突牌");
            return;
        }
        target.cards.push(no);
        say(`马克胡特：营地 ${from + 1} 顶部「${getConflict(no)?.name ?? no}」移到营地 ${to + 1} 顶部`);
        const item = inventory.value.find((entry) => entry.uid === markMoveItem.value);
        markMoveItem.value = null;
        if (item) consumeItem(item);
    }

    /* ---------- 存档 ---------- */
    function snapshot(): Snapshot {
        return {
            phase: phase.value,
            round: round.value,
            hp: hp.value,
            bonusStrategy: bonusStrategy.value,
            bonusRecover: bonusRecover.value,
            pos: pos.value,
            pendingMove: pendingMove.value,
            camps: camps.value.map((camp) => ({ cards: [...camp.cards], primusNo: camp.primusNo })),
            active: active.value.map((card) => ({
                ...card,
                colors: [...card.colors],
                appliedDice: [...card.appliedDice],
            })),
            pool: pool.value.map((die) => ({ ...die })),
            invested: invested.value.map((die) => ({ ...die })),
            spent: spent.value.map((die) => ({ ...die })),
            training: training.value.map((die) => ({ ...die })),
            inventory: inventory.value.map((item) => ({ ...item })),
            tacticArea: [...tacticArea.value],
            influence: [...influence.value],
            scionKept: [...scionKept.value],
            scionStore: scionStore.value.map((die) => ({ ...die })),
            defeatedPrimus: [...defeatedPrimus.value],
            combatKind: combatKind.value,
            throwsUsed: throwsUsed.value,
            pendingPicks: pendingPicks.value,
            activatedThisRound: activatedThisRound.value,
            settleStep: settleStep.value,
            recoveredThisStep: recoveredThisStep.value,
            log: [...log.value],
            result: result.value,
            appliedThisStep: [...appliedThisStep.value],
            combatStartHp: combatStartHp.value,
            appliedThisRound: appliedThisRound.value,
            scionDefeated: scionDefeated.value,
            endgameReady: endgameReady.value,
            hpLossPending: hpLossPending.value.map((entry) => ({ ...entry })),
            pendingStartChoice: pendingStartChoice.value.map((entry) => ({ ...entry })),
            appliedSteps: appliedSteps.value,
            extraMove: extraMove.value,
            markMoveItem: markMoveItem.value,
            primusStartHp: primusStartHp.value,
            opp26Armed: opp26Armed.value,
            opp31Active: opp31Active.value,
            skullSurvived: skullSurvived.value,
            combatStartDone: combatStartDone.value,
            rank: rank.value,
            pendingSport: pendingSport.value.map((entry) => ({ ...entry })),
            attrDamage: attrDamage.value ? { ...attrDamage.value } : null,
            demonFoes: demonFoes.value,
            calRecruited: calRecruited.value,
            hydraOffered: hydraOffered.value,
            campPicks: campPickQueue.value.map((entry) => ({ ...entry })),
            reactionOffers: reactionOffers.value.map((entry) => ({ ...entry })),
            pendingDrain: pendingDrain.value.map((entry) => ({
                ...entry,
                options: [...entry.options],
            })),
            dazeIgnoreUid: dazeIgnoreUid.value,
            regenIgnoreUid: regenIgnoreUid.value,
            spectateState: spectateState.value ? { ...spectateState.value } : null,
            spectateReward: spectateReward.value,
            vigaroSetup: vigaroSetup.value ? { ...vigaroSetup.value } : null,
        };
    }

    function restore(state: Snapshot) {
        restoringState = true;
        try {
            restoreInner(state);
        } finally {
            restoringState = false;
        }
    }

    function restoreInner(state: Snapshot) {
        phase.value = state.phase;
        round.value = state.round;
        hp.value = state.hp;
        bonusStrategy.value = state.bonusStrategy ?? 0;
        bonusRecover.value = state.bonusRecover ?? 0;
        pos.value = state.pos;
        pendingMove.value = state.pendingMove;
        camps.value = state.camps.map((camp) => ({ cards: [...camp.cards], primusNo: camp.primusNo }));
        active.value = state.active.map((card) => ({
            ...card,
            colors: [...card.colors],
            appliedDice: [...(card.appliedDice ?? [])],
        }));
        pool.value = state.pool.map((die) => ({ ...die }));
        invested.value = state.invested.map((die) => ({ ...die }));
        spent.value = state.spent.map((die) => ({ ...die }));
        training.value = state.training.map((die) => ({ ...die }));
        inventory.value = state.inventory.map((item) => ({ ...item }));
        tacticArea.value = [...(state.tacticArea ?? [])];
        influence.value = [...state.influence];
        scionKept.value = [...state.scionKept];
        scionStore.value = state.scionStore.map((die) => ({ ...die }));
        defeatedPrimus.value = [...state.defeatedPrimus];
        combatKind.value = state.combatKind;
        throwsUsed.value = state.throwsUsed;
        pendingPicks.value = state.pendingPicks;
        activatedThisRound.value = state.activatedThisRound;
        settleStep.value = state.settleStep;
        recoveredThisStep.value = state.recoveredThisStep;
        log.value = [...state.log];
        result.value = state.result;
        appliedThisStep.value = [...(state.appliedThisStep ?? [])];
        combatStartHp.value = state.combatStartHp ?? state.hp;
        appliedThisRound.value = state.appliedThisRound ?? 0;
        scionDefeated.value = state.scionDefeated ?? false;
        endgameReady.value = state.endgameReady ?? false;
        hpLossPending.value = (state.hpLossPending ?? []).map((entry) => ({ ...entry }));
        pendingStartChoice.value = (state.pendingStartChoice ?? []).map((entry) => ({ ...entry }));
        appliedSteps.value = state.appliedSteps ?? 0;
        extraMove.value = state.extraMove ?? false;
        markMoveItem.value = state.markMoveItem ?? null;
        primusStartHp.value = state.primusStartHp ?? state.hp;
        opp26Armed.value = state.opp26Armed ?? false;
        opp31Active.value = state.opp31Active ?? false;
        skullSurvived.value = state.skullSurvived ?? false;
        combatStartDone.value = state.combatStartDone ?? false;
        if (state.rank) rank.value = Math.max(1, Math.min(MAX_TGT_RANK, state.rank));
        pendingSport.value = (state.pendingSport ?? []).map((entry) => ({ ...entry }));
        attrDamage.value = state.attrDamage ? { ...state.attrDamage } : null;
        demonFoes.value = state.demonFoes ?? 0;
        calRecruited.value = state.calRecruited ?? false;
        hydraOffered.value = state.hydraOffered ?? false;
        campPickQueue.value = (state.campPicks ?? []).map((entry) => ({ ...entry }));
        reactionOffers.value = (state.reactionOffers ?? []).map((entry) => ({ ...entry }));
        pendingDrain.value = (state.pendingDrain ?? []).map((entry) => ({
            ...entry,
            options: [...entry.options],
        }));
        dazeIgnoreUid.value = state.dazeIgnoreUid ?? null;
        regenIgnoreUid.value = state.regenIgnoreUid ?? null;
        spectateState.value = state.spectateState ? { ...state.spectateState } : null;
        spectateReward.value = state.spectateReward ?? false;
        vigaroSetup.value = state.vigaroSetup ? { ...state.vigaroSetup } : null;
    }

    const SAVE_VERSION = 1;
    const savedInfo = ref<{ at: number; hero: string; round: number; hp: number } | null>(null);

    function storage(): Storage | null {
        try {
            return typeof localStorage === "undefined" ? null : localStorage;
        } catch {
            return null;
        }
    }

    function writeSave() {
        if (replayMode.value) return;
        const store = storage();
        if (!store || phase.value === "setup" || result.value) return;
        try {
            const file: {
                v: number;
                at: number;
                heroNo: number;
                scionNo: number;
                primusNos: number[];
                tacticNo: number;
                state: Snapshot;
                replay?: {
                    rank: number;
                    startRand: number[];
                    actions: TgtReplayAction[];
                };
            } = {
                v: SAVE_VERSION,
                at: Date.now(),
                heroNo: heroNo.value,
                scionNo: scionNo.value,
                primusNos: [...primusNos.value],
                tacticNo: tacticNo.value,
                state: snapshot(),
            };
            if (replayAvailable) {
                file.replay = {
                    rank: liveRank,
                    startRand: [...liveStartRand],
                    actions: liveActions.map((entry) => ({
                        fn: entry.fn,
                        args: cloneArgs(entry.args),
                        label: entry.label,
                        rand: [...entry.rand],
                        rolls: entry.rolls.map((roll) => (roll ? [...roll] : null)),
                    })),
                };
            }
            store.setItem(TGT_SAVE_KEY, JSON.stringify(file));
            savedInfo.value = {
                at: file.at,
                hero: hero.value.name,
                round: round.value,
                hp: hp.value,
            };
        } catch {
            // 隐私模式 / 配额不足时静默失败
        }
    }

    function clearSave() {
        if (replayMode.value) return;
        try {
            storage()?.removeItem(TGT_SAVE_KEY);
        } catch {
            // 忽略
        }
        savedInfo.value = null;
    }

    function refreshSave() {
        const store = storage();
        if (!store) {
            savedInfo.value = null;
            return;
        }
        try {
            const raw = store.getItem(TGT_SAVE_KEY);
            if (!raw) {
                savedInfo.value = null;
                return;
            }
            const file = JSON.parse(raw) as {
                v: number;
                at: number;
                heroNo: number;
                state: Snapshot;
            };
            if (file?.v !== SAVE_VERSION || !file.state) {
                savedInfo.value = null;
                return;
            }
            savedInfo.value = {
                at: file.at,
                hero: getTgtHero(file.heroNo).name,
                round: file.state.round,
                hp: file.state.hp,
            };
        } catch {
            savedInfo.value = null;
        }
    }

    function resumeGame() {
        const store = storage();
        if (!store) return false;
        try {
            const raw = store.getItem(TGT_SAVE_KEY);
            if (!raw) return false;
            const file = JSON.parse(raw) as {
                v: number;
                at: number;
                heroNo: number;
                scionNo: number;
                primusNos: number[];
                tacticNo: number;
                state: Snapshot;
                replay?: {
                    rank: number;
                    startRand: number[];
                    actions: TgtReplayAction[];
                };
            };
            if (file?.v !== SAVE_VERSION || !file.state) return false;
            heroNo.value = file.heroNo;
            scionNo.value = file.scionNo;
            primusNos.value = [...file.primusNos];
            tacticNo.value = file.tacticNo;
            cancelReplayRolls();
            replayMode.value = false;
            replayFrames.value = [];
            replayIndex.value = 0;
            resetRandomEnv();
            if (file.replay) {
                liveStartRand = [...file.replay.startRand];
                liveActions = (file.replay.actions ?? []).map((entry) => ({
                    fn: entry.fn,
                    args: cloneArgs(entry.args ?? []),
                    label: entry.label,
                    rand: [...(entry.rand ?? [])],
                    rolls: (entry.rolls ?? []).map((roll) =>
                        roll ? [...roll] : null,
                    ),
                }));
                liveHeroNo = file.heroNo;
                liveScionNo = file.scionNo;
                livePrimus = [...file.primusNos];
                liveTacticNo = file.tacticNo;
                liveRank = file.replay.rank;
                replayAvailable = true;
            } else {
                liveStartRand = [];
                liveActions = [];
                replayAvailable = false;
            }
            restore(file.state);
            notify("已读取存档，继续上局");
            return true;
        } catch {
            return false;
        }
    }

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    watch(
        () => snapshot(),
        () => {
            if (replayMode.value) return;
            if (saveTimer) clearTimeout(saveTimer);
            saveTimer = setTimeout(() => {
                saveTimer = null;
                writeSave();
            }, 400);
        },
    );

    /* ---------- 收尾 ---------- */
    function finish(outcome: "win" | "lose") {
        if (result.value) return;
        result.value = outcome;
        phase.value = "over";
        say(outcome === "win" ? "击败头目，胜利！" : "生命低于 1，失败");
        // 回放中只还原胜负画面与日志，不写记录、不改难度等级
        if (replayMode.value) {
            const played = rank.value;
            const next = Math.max(
                1,
                Math.min(MAX_TGT_RANK, played + (outcome === "win" ? 1 : -1)),
            );
            if (next !== played) {
                say(
                    outcome === "win"
                        ? `难度等级 ${played} → ${next}（下一局更硬）`
                        : `难度等级 ${played} → ${next}（退回上一级）`,
                );
            }
            return;
        }
        clearSave();
        // 难度等级 Rank：赢一局升一级、输一局降一级（1~5）
        const playedRank = rank.value;
        const replayData = exportReplay(playedRank);
        const nextRank = Math.max(
            1,
            Math.min(MAX_TGT_RANK, rank.value + (outcome === "win" ? 1 : -1)),
        );
        if (nextRank !== rank.value) {
            say(
                outcome === "win"
                    ? `难度等级 ${rank.value} → ${nextRank}（下一局更硬）`
                    : `难度等级 ${rank.value} → ${nextRank}（退回上一级）`,
            );
        }
        rank.value = nextRank;
        rankPersist.set(nextRank);
        useTgtRecord().add({
            time: Date.now(),
            hero: hero.value.name,
            scion: scion.value.name,
            rounds: round.value,
            hpLeft: Math.max(0, hp.value),
            kills: defeatedPrimus.value.length,
            win: outcome === "win",
            primus: defeatedPrimus.value.length,
            influence: influenceCount.value,
            rank: playedRank,
            replayV2: replayData ?? undefined,
        });
    }


    /* ---------- 回放接口 ---------- */
    function startNewGame(pick?: {
        hero?: number;
        scion?: number;
        primus?: number[];
        tactic?: number;
        rank?: number;
    }) {
        cancelReplayRolls();
        resetRandomEnv();
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        liveActions = [];
        liveStartRand = [];
        resetRandomEnv();
        resetTransientChoices();
        setStrongRandomSource(null);
        setStrongRandomSink((value) => {
            liveStartRand.push(value);
        });
        applyingFrame = true;
        try {
            newGame(pick);
        } finally {
            applyingFrame = false;
            setStrongRandomSink(null);
        }
        replayAvailable = true;
        liveHeroNo = heroNo.value;
        liveScionNo = scionNo.value;
        livePrimus = [...primusNos.value];
        liveTacticNo = tacticNo.value;
        liveRank = rank.value;
    }

    function exportReplay(rankOverride?: number): TgtReplayV2 | null {
        if (!replayAvailable) return null;
        return {
            version: 1,
            hero: liveHeroNo,
            scion: liveScionNo,
            primus: [...livePrimus],
            tactic: liveTacticNo,
            rank: rankOverride ?? liveRank,
            startRand: [...liveStartRand],
            actions: liveActions.map((entry) => ({
                fn: entry.fn,
                args: cloneArgs(entry.args),
                label: entry.label,
                rand: [...entry.rand],
                rolls: entry.rolls.map((roll) => (roll ? [...roll] : null)),
            })),
        };
    }

    async function rebuildReplay(replay: TgtReplayV2): Promise<boolean> {
        if (!replay || replay.version !== 1) return false;
        cancelReplayRolls();
        resetRandomEnv();
        replayMode.value = true;
        replayFrames.value = [];
        replayIndex.value = 0;
        const frames: TgtReplayFrame[] = [];
        try {
            replayCtx = { rand: [...(replay.startRand ?? [])], rolls: [] };
            resetTransientChoices();
            setStrongRandomSink(null);
            setStrongRandomSource(() => {
                const value = replayCtx?.rand.shift();
                return value === undefined ? 0.5 : value;
            });
            applyingFrame = true;
            try {
                newGame({
                    hero: replay.hero,
                    scion: replay.scion,
                    primus: replay.primus,
                    tactic: replay.tactic,
                    rank: replay.rank,
                });
            } finally {
                applyingFrame = false;
            }
            frames.push(markRaw({ label: "开局", state: snapshot() }));
            for (const entry of replay.actions ?? []) {
                const fn = rawApi[entry.fn];
                if (typeof fn !== "function") break;
                replayCtx = {
                    rand: [...(entry.rand ?? [])],
                    rolls: (entry.rolls ?? []).map((roll) =>
                        roll ? [...roll] : null,
                    ),
                };
                replayFrameRolls = [];
                try {
                    const result = fn(...entry.args);
                    if (
                        result &&
                        typeof (result as { then?: unknown }).then === "function"
                    ) {
                        await result;
                    }
                } catch {
                    break;
                }
                frames.push(
                    markRaw({
                        label: entry.label || entry.fn,
                        state: snapshot(),
                        rolls: replayFrameRolls.length
                            ? replayFrameRolls
                            : undefined,
                    }),
                );
            }
        } finally {
            resetRandomEnv();
            applyingFrame = false;
        }
        if (!frames.length) {
            replayMode.value = false;
            return false;
        }
        replayFrames.value = frames;
        replayIndex.value = 0;
        replayMode.value = true;
        // 回放从第一帧（开局）开始展示
        applyingFrame = true;
        try {
            restore(frames[0]!.state);
        } finally {
            applyingFrame = false;
        }
        return true;
    }

    /** 把某一帧的存档灌回 store */
    function applyReplayFrame(frame: TgtReplayFrame) {
        applyingFrame = true;
        try {
            restore(frame.state);
        } finally {
            applyingFrame = false;
        }
    }

    /**
     * 跳到回放某一帧。
     * 该步掷过骰子时，先把记录的骰盘动画播完（等玩家点「关闭骰盘」），
     * 再把这一帧的局面改动应用到界面，而不是同时发生。
     */
    function showReplayFrame(index: number) {
        const frames = replayFrames.value;
        if (!frames.length) return;
        const i = Math.max(0, Math.min(index, frames.length - 1));
        const frame = frames[i]!;
        replayIndex.value = i;
        if (!replayMode.value) {
            applyReplayFrame(frame);
            return;
        }
        const token = ++replayRollToken;
        const cancelled = () => token !== replayRollToken || !replayMode.value;
        const rolls = frame.rolls;
        if (rolls?.length) {
            void (async () => {
                // 骰盘不可用（加载失败 / 无 WebGL）时直接应用局面
                await playReplayDiceRolls(rolls, cancelled);
                if (cancelled()) return;
                applyReplayFrame(frame);
            })();
            return;
        }
        // 不掷骰的步骤：若上一步的骰盘还在展示，先收起再改动界面
        if (strongDiceTableView.rolling.value) {
            dismissDiceTable();
            void (async () => {
                if (!(await waitDiceTableIdle(strongDiceTableView, cancelled))) return;
                if (cancelled()) return;
                applyReplayFrame(frame);
            })();
            return;
        }
        applyReplayFrame(frame);
    }

    /** 复位置为未开局状态（不碰存档、不写记录） */
    function resetToSetup() {
        cancelReplayRolls();
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        liveActions = [];
        liveStartRand = [];
        replayAvailable = false;
        result.value = null;
        phase.value = "setup";
        round.value = 0;
        hp.value = 0;
        pos.value = null;
        pendingMove.value = false;
        camps.value = [];
        active.value = [];
        pool.value = [];
        invested.value = [];
        spent.value = [];
        training.value = [];
        inventory.value = [];
        tacticArea.value = [];
        influence.value = [];
        scionKept.value = [];
        scionStore.value = [];
        defeatedPrimus.value = [];
        pendingStartChoice.value = [];
        pendingSport.value = [];
        hpLossPending.value = [];
        attrDamage.value = null;
        reactionOffers.value = [];
        pendingDrain.value = [];
        campPickQueue.value = [];
        spectateState.value = null;
        spectateReward.value = false;
        log.value = [];
        notice.value = null;
    }

    function exitReplay() {
        resetRandomEnv();
        replayFrames.value = [];
        replayIndex.value = 0;
        replayMode.value = false;
        resetToSetup();
        // 恢复被回放重建改写的设置项（Rank 以跨对局存档为准）
        rank.value = rankPersist.rank;
        if (liveHeroNo) heroNo.value = liveHeroNo;
        if (liveScionNo) scionNo.value = liveScionNo;
        if (liveTacticNo) tacticNo.value = liveTacticNo;
        primusNos.value = [...livePrimus];
    }

    const actionFns = {
        resolveStartChoice,
        resolveSportChoice,
        jiumaAbsorb,
        jiumaAbsorbAll,
        hydraBulkHeal,
        calRecruit,
        moveCampTop,
        burnHitForInfluence,
        clearCalDice,
        useFlail,
        useJavelin,
        useSpikedArmor,
        withdrawDie,
        autoGainAttr,
        autoDropAllAttr,
        moveTo,
        activateCamp,
        activateExtra,
        skipExtra,
        spectate,
        spectateRoll,
        spectatePenalty,
        finishSpectate,
        takeSpectateReward,
        startStrategy,
        toggleInvest,
        rollInvested,
        applyDice,
        toSettlement,
        recoverPick,
        settleNext,
        recruit,
        abolish,
        shiftDie,
        weakenForHp,
        useItem,
        discardItem,
        gainTactic,
        completeOpportunity,
        acceptReaction,
        declineReaction,
        resolveDrain,
        resolveCampPick,
        skipCampPick,
        chooseVigaroAttr,
        chooseVigaroDiceMode,
        chooseVigaroRecruit,
        chooseVigaroUpgrade,
    };
    const rawApi: Record<string, (...args: any[]) => any> = actionFns;
    const actions = wrapAll(actionFns);
    return {
        heroNo,
        scionNo,
        primusNos,
        tacticNo,
        rank,
        rankInfo,
        hero,
        scion,
        phase,
        round,
        hp,
        hpCap,
        strategyRate,
        recoverRate,
        inventoryCap,
        throwsLeft,
        throwsUsed,
        pos,
        pendingMove,
        canChooseCamp,
        mustMove,
        camps,
        campTops,
        active,
        aliveEnemies,
        pool,
        invested,
        spent,
        training,
        inventory,
        tacticArea,
        influence,
        influenceCount,
        totalInfluenceOnCards,
        scionCard,
        foeCard,
        scionKeptCards,
        scionStore,
        headCards,
        defeatedPrimus,
        combatKind,
        isEndgameFight,
        combatRules,
        settleStep,
        recoveredThisStep,
        pendingPicks,
        endgameReady,
        scionDefeated,
        opportunities,
        unfinishedOpportunities,
        spectateState,
        spectateReward,
        hpLossPending,
        pendingStartChoice,
        pendingSport,
        attrDamage,
        calRecruited,
        hydraOffered,
        demonFoes,
        heroDisabled,
        extraMove,
        markMoveItem,
        log,
        result,
        notice,
        savedInfo,
        newGame: startNewGame,
        canMoveTo,
        canSpectate,
        spectateRollColors,
        spectateRolling,
        canCutStrategy,
        canCutRecover,
        canInvest,
        applyBlocked,
        reactionOffers,
        reactionOffer,
        drainChoice,
        canDrain,
        vigaroSetup,
        vigaroAttrOptions,
        vigaroUpgradeOptions,
        vigaroRecruitOptions,
        campPick,
        campPickOptions,
        refreshSave,
        resumeGame,
        clearSave,
        ...actions,
        replayMode,
        replayIndex,
        replayFrames,
        rebuildReplay,
        showReplayFrame,
        exitReplay,
        exportReplay,
        resetToSetup,
        currentCamp,
        currentTopConflict,
        currentPrimus,
    };
});

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useTgtGame, import.meta.hot));
}
