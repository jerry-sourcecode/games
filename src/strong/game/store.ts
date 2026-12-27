import { computed, markRaw, ref, shallowRef, watch } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import {
    BOSSES,
    DIE_FACES,
    DIE_META,
    ENEMIES,
    HEROES,
    TASKS,
    getTask,
    type BossDef,
    type DieColor,
    type DieState,
    type EnemyDef,
    type HeroDef,
    type ItemDef,
    type ItemEffect,
    type InstantEffect,
    type TaskDef,
} from "../data/cards";
import { createPool, damageOf, rollDice, shuffle } from "./engine";
import { mergeRules, ENEMY_RULES, type CombatRules } from "../data/rules";
import { dismissDiceTable, rollDiceTable, type DiceRollRequest } from "../data/diceTable";
import {
    playReplayDiceRolls,
    strongDiceTableView,
    type ReplayDiceRoll,
} from "../data/replayDice";
import { waitDiceTableIdle } from "@/utils/diceTableIdle";
import {
    strongRandom,
    setStrongRandomSink,
    setStrongRandomSource,
} from "../core/rng";
import { useStrongRecord } from "../data/strongRecord";
import { useStrongLevel } from "../data/strongLevel";
import {
    MAX_STRONG_LEVEL,
    getStrongLevel,
    levelDiceCost,
} from "../data/levels";

/** 太阳哨兵的对局存档 key（本地与云存档共用） */
export const STRONG_SAVE_KEY = "strong:save";

/** 场上的冲突卡（被击败后仍留在激活区，直到清理环节） */
export interface ActiveCard {
    uid: string;
    no: number;
    name: string;
    level?: 1 | 2;
    power: number;
    maxPower: number;
    /** 紫星：承受伤害环节的数值 */
    counter: number;
    isBoss: boolean;
    /** 由 ☠ 图标额外激活的敌人 */
    isMinion: boolean;
    /** 已被击败（仍留在激活区直到清理） */
    defeated: boolean;
    forced: boolean;
    colors: DieColor[];
    /** 本应用环节已被应用过几颗骰子 */
    applied: number;
    /** 本场交战已被「月食发生器」无视效果的卡 */
    effectsIgnored?: boolean;
    ongoing?: string;
    followup?: string;
    special?: string;
    instant?: string;
    instantEffect?: InstantEffect;
    item?: ItemDef;
}

/** 激活 → 策略阶段（可重复）→ 结算六步 → 下一轮 */
export type Phase = "setup" | "activate" | "strategy" | "settle" | "over";
/** 结算阶段：1 承受伤害 / 2 后续效果 / 3 消耗 / 4 恢复 / 5 物品 / 6 清理 */
export type SettleStep = 1 | 2 | 3 | 4 | 5 | 6;

export interface TaskState extends TaskDef {
    status: "todo" | "done" | "abandoned";
}

export interface Snapshot {
    hp: number;
    round: number;
    phase: Phase;
    settleStep: SettleStep;
    throwsUsed: number;
    recoveredThisStep: number;
    appliedThisStep: DieColor[];
    endgame: boolean;
    pendingPicks: number;
    activatedThisRound: number;
    cleanupPending: boolean;
    pendingItemTarget?: { index: number; kind: "setLife" | "ignoreEnemy" } | null;
    pendingReturnColor?: { color: DieColor; count: number; returned: number }[] | null;
    pendingReturnCrit?: DieState[] | null;
    ignoredInstantCards?: number[];
    pendingInstants?: {
        uid: string;
        cardNo: number;
        source: string;
        text: string;
        effect?: InstantEffect;
    }[];
    /** 难度等级 */
    level?: number;
    /** 设置阶段抽到的任务（待玩家挑选「完成数」张） */
    draftTasks?: number[];
    draftKeep?: number[];
    /** 设置阶段削减骰子的进度 */
    setupMode?: "abolish" | "spend";
    setupDone?: number;
    setupPicked?: string[];
    cleanupPicked?: number[];
    cleanupQuota?: number;
    markedPile?: number | null;
    heroBeforeSpendDone?: boolean;
    piles: EnemyDef[][];
    bossDeck: BossDef[];
    active: ActiveCard[];
    pool: DieState[];
    invested: DieState[];
    spent: DieState[];
    inventory: ItemDef[];
    pendingItems: ItemDef[];
    strategyBonus: number;
    recoverBonusStat: number;
    itemUses: Record<string, number>;
    taskProgress: Record<number, number>;
    tasks: TaskState[];
    kills: number;
    defeatsThisStep: number;
    defeatsThisCombat: number;
    commitCount: number;
    investedThisStep: number;
    bossDamageThisRound: number;
    tookDamageThisCombat?: boolean;
    extraActivation?: number;
    heroSetupDone?: boolean;
    log: string[];
    result: "win" | "lose" | null;
}

let uidSeed = 0;
function uid(prefix: string) {
    uidSeed += 1;
    return `${prefix}-${uidSeed}`;
}

const DIE_COLOR_NAME: Record<DieColor, string> = {
    yellow: "黄",
    green: "绿",
    blue: "蓝",
    purple: "紫",
    red: "红",
};

/** 回放中的一步：调用的 store 动作名、参数、展示文案，以及该步消耗的随机数 / 骰盘结果 */
export interface StrongReplayAction {
    fn: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    args: any[];
    label: string;
    rand: number[];
    rolls: (number[] | null)[];
}

/** 太阳哨兵回放数据（存进战绩记录） */
export interface StrongReplayV2 {
    version: 1;
    hero: number;
    level: number;
    startRand: number[];
    actions: StrongReplayAction[];
}

export interface StrongReplayFrame {
    label: string;
    state: Snapshot;
    /** 该步掷出的骰子（回放时重新展示 3D 骰盘） */
    rolls?: ReplayDiceRoll[];
}

/** 深拷贝动作参数，避免调用方后续修改影响回放记录 */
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

export const useStrongGame = defineStore("strongGame", () => {
    /* ---------- 设置 ---------- */
    const heroNo = ref(HEROES[0]!.no);
    /** 任务卡数量（随机抽取，0~3） */
    const taskCount = ref(0);
    const taskNos = ref<number[]>([]);

    /** 难度等级（跨对局保留：赢一局 +1、输一局 -1） */
    const levelStore = useStrongLevel();
    const level = ref(levelStore.level);
    const levelInfo = computed(() => getStrongLevel(level.value));
    /** 设置阶段：抽到的任务（玩家从中挑「完成数」张） */
    const draftTasks = ref<number[]>([]);
    const draftKeep = ref<number[]>([]);
    /** 设置阶段：削减骰子的进度 */
    const setupMode = ref<"abolish" | "spend">("abolish");
    const setupDone = ref(0);
    const setupPicked = ref<string[]>([]);

    /** 等级 N 一共要削减 N-1 次骰子 */
    const setupCostNeeded = computed(() => levelDiceCost(level.value));
    const setupCostLeft = computed(() =>
        Math.max(0, setupCostNeeded.value - setupDone.value),
    );
    /** 这一次削减要选几颗骰子（废除 1 颗 / 消耗 3 颗） */
    const setupPickSize = computed(() => (setupMode.value === "abolish" ? 1 : 3));
    const setupReady = computed(
        () =>
            draftKeep.value.length === levelInfo.value.complete &&
            setupCostLeft.value === 0,
    );

    const hero = computed<HeroDef>(
        () => HEROES.find((item) => item.no === heroNo.value) ?? HEROES[0]!,
    );
    /** 已翻开的头目卡 */
    const boss = ref<BossDef | null>(null);

    /* ---------- 对局状态 ---------- */
    const hp = ref(0);
    const round = ref(0);
    const phase = ref<Phase>("setup");
    const settleStep = ref<SettleStep>(1);
    /** 本轮已用掉的投掷次数（策略值 = 可投掷的次数） */
    const throwsUsed = ref(0);
    /** 恢复环节已恢复的骰子数 */
    const recoveredThisStep = ref(0);
    /** 本次应用环节已经应用过的骰子颜色（每次投掷后重置） */
    const appliedThisStep = ref<DieColor[]>([]);
    const endgame = ref(false);
    /** 还需从牌堆顶部激活的卡数（常规 1 张 + ☠ / 仆从 / 未完成任务） */
    const pendingPicks = ref(0);
    /** 本轮已激活的卡数（用于标记随从） */
    const activatedThisRound = ref(0);
    /** 清理环节等待玩家选择要弃置的牌堆 */
    const cleanupPending = ref(false);
    /** 物品需要选目标（探测天线 / 月食发生器） */
    const pendingItemTarget = ref<
        { index: number; kind: "setLife" | "ignoreEnemy" } | null
    >(null);
    /** 伊索德「绿色能源」：等待玩家选择归还所依据的骰子颜色 */
    const pendingReturnColor = ref<
        { color: DieColor; count: number; returned: number }[] | null
    >(null);
    /** 盖尔「自动标枪」：等待玩家挑选要归还的暴击骰 */
    const pendingReturnCrit = ref<DieState[] | null>(null);
    /** 消耗环节前的英雄技能本场是否已结算（选色暂停后不要重复触发） */
    const heroBeforeSpendDone = ref(false);
    /** 任务 1「炫耀罢了」：被忽略的即时奖励来自哪些敌人 */
    const ignoredInstantCards = ref<number[]>([]);
    /** 任务 1：等待玩家决定「获得 / 忽略」的即时奖励 */
    const pendingInstants = ref<
        {
            uid: string;
            cardNo: number;
            source: string;
            text: string;
            effect?: InstantEffect;
        }[]
    >([]);
    /** 本次清理已弃置过的牌堆（任务 5 允许从不同牌堆弃 2 张） */
    const cleanupPicked = ref<number[]>([]);
    /** 本次清理允许弃置的牌堆数（默认 1，任务 5 为 2） */
    const cleanupQuota = ref(1);
    /** 任务 10「搜索与歼灭」：整叠视为强制敌人的牌堆 */
    const markedPile = ref<number | null>(null);

    const piles = ref<EnemyDef[][]>([[], [], []]);
    const bossDeck = ref<BossDef[]>([]);
    const active = ref<ActiveCard[]>([]);
    const pool = ref<DieState[]>([]);
    const invested = ref<DieState[]>([]);
    const spent = ref<DieState[]>([]);

    const inventory = ref<ItemDef[]>([]);
    /** 结算第 5 步待领取的物品奖励 */
    const pendingItems = ref<ItemDef[]>([]);
    /** 即时奖励带来的属性提升（策略 / 恢复各一条） */
    const strategyBonus = ref(0);
    const recoverBonusStat = ref(0);
    const tasks = ref<TaskState[]>([]);
    /** 持续性物品本场交战已发动的次数（按物品名计） */
    const itemUses = ref<Record<string, number>>({});
    /** 任务自动判定的进度（按任务编号） */
    const taskProgress = ref<Record<number, number>>({});

    const kills = ref(0);
    const defeatsThisStep = ref(0);
    const defeatsThisCombat = ref(0);
    const commitCount = ref(0);
    /** 本投入环节已投入的骰子数（31 空袭者按环节限 3 颗） */
    const investedThisStep = ref(0);
    const bossDamageThisRound = ref(0);
    /** 本场交战是否在承受伤害环节掉过血（沟壑死神） */
    const tookDamageThisCombat = ref(false);
    /** 下一场交战额外激活的敌人数（沟壑死神） */
    const extraActivation = ref(0);
    /** 瓦尔基里的设置加成是否已应用 */
    const heroSetupDone = ref(false);
    /** 复制器：下一次即时奖励翻倍 */
    const copyInstantArmed = ref(false);
    /** 血腥长鞭：本场交战的某个颜色命中伤害提升（记录生效轮次） */
    const combatHitBonus = ref<{
        color: DieColor;
        damage: number;
        round: number;
    } | null>(null);

    const log = ref<string[]>([]);
    const result = ref<"win" | "lose" | null>(null);
    const history = ref<Snapshot[]>([]);
    /** 需要弹提示给玩家的消息（界面 watch 后清空） */
    const notice = ref<{ id: number; text: string } | null>(null);

    /* ---------- 回放 ---------- */
    const replayMode = ref(false);
    const replayIndex = ref(0);
    const replayFrames = shallowRef<StrongReplayFrame[]>([]);
    /** 本局 newGame 期间的随机数 */
    let liveStartRand: number[] = [];
    /** 本局玩家动作序列（含随机数 / 骰盘结果） */
    let liveActions: StrongReplayAction[] = [];
    /** 本局是否可导出回放（中途读档且旧存档里没有回放数据时为 false） */
    let replayAvailable = false;
    /** 本局开局时的英雄与难度等级（结束后 level 会升降，回放重建要用开局值） */
    let liveHeroNo = 0;
    let liveLevel = 1;
    /** 录制当前动作的随机数收集器 */
    let recCtx: { rand: number[]; rolls: (number[] | null)[] } | null = null;
    /** 重放当前动作的随机数来源 */
    let replayCtx: { rand: number[]; rolls: (number[] | null)[] } | null = null;
    /** 正在重建的那一帧里掷出的骰子 */
    let replayFrameRolls: ReplayDiceRoll[] = [];
    /** 正在执行的顶层动作（pushHistory 计算撤销点用） */
    let activeEntry: StrongReplayAction | null = null;
    /** 与 history 一一对应的动作数，撤销时回退动作日志 */
    let historyActionCounts: number[] = [];
    /** 正在把某一帧的存档灌回 store（避免触发依赖 watch 的副作用） */
    let applyingFrame = false;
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
        const dieName = (id: unknown) => {
            const die = [...pool.value, ...invested.value, ...spent.value].find(
                (item) => item.id === id,
            );
            return die ? `${DIE_COLOR_NAME[die.color]}骰` : "骰子";
        };
        const cardName = (uid: unknown) =>
            active.value.find((card) => card.uid === uid)?.name ?? "目标";
        switch (name) {
            case "toggleSetupTask":
                return "设置：调整要完成的任务";
            case "setSetupMode":
                return `设置：削减方式改为${args[0] === "spend" ? "消耗" : "废除"}`;
            case "toggleSetupDie":
                return "设置：选择要削减的骰子";
            case "confirmSetupCost":
                return "设置：确认削减骰子";
            case "beginGame":
                return "开始第 1 轮";
            case "activateFrom":
                return `激活牌堆 ${Number(args[0]) + 1}：${piles.value[Number(args[0])]?.[0]?.name ?? "?"}`;
            case "toggleInvest": {
                const inPool = pool.value.some((die) => die.id === args[0]);
                return inPool ? `投入${dieName(args[0])}` : `撤回${dieName(args[0])}`;
            }
            case "rollInvested":
                return `投掷骰子（第 ${throwsUsed.value + 1} 次）`;
            case "applyDie":
                return `${dieName(args[0])} → ${cardName(args[1])}`;
            case "applyDice":
                return `应用选中的骰子 → ${cardName(args[1])}`;
            case "toSettlement":
                return "进入结算阶段";
            case "settleNext":
                return "结算：继续下一步";
            case "recoverPick":
                return `恢复${dieName(args[0])}`;
            case "cleanupDiscard":
                return `清理：弃置牌堆 ${Number(args[0]) + 1} 顶部`;
            case "endCleanupEarly":
                return "清理：结束弃牌";
            case "consumeCrit":
                return "建立月球基地：消耗暴击骰";
            case "markPile":
                return `搜索与歼灭：标记牌堆 ${Number(args[0]) + 1}`;
            case "takeInstant":
                return "获得即时奖励";
            case "ignoreInstant":
                return "忽略即时奖励";
            case "chooseReturnColor":
                return `绿色能源：选择${DIE_COLOR_NAME[args[0] as DieColor] ?? "?"}骰`;
            case "confirmReturnCrit":
                return "自动标枪：归还暴击骰";
            case "resolveItemTarget":
                return `物品目标 → ${cardName(args[0])}`;
            case "cancelItemTarget":
                return "取消物品目标";
            case "useItem":
                return `使用物品「${inventory.value[Number(args[0])]?.name ?? "?"}」`;
            case "fireLaser":
                return `太阳镭射 → ${cardName(args[1])}`;
            case "discardItem":
                return `弃置物品「${inventory.value[Number(args[0])]?.name ?? "?"}」`;
            case "takePendingItem":
                return `收下物品「${pendingItems.value[Number(args[0])]?.name ?? "?"}」`;
            case "discardPendingItem":
                return `放弃物品「${pendingItems.value[Number(args[0])]?.name ?? "?"}」`;
            case "takeAllPendingItems":
                return "收下全部待收物品";
            case "discardAllPendingItems":
                return "放弃全部待收物品";
            case "completeTask":
                return `完成任务「${currentTask.value?.name ?? "?"}」`;
            case "abandonTask":
                return `放弃任务「${currentTask.value?.name ?? "?"}」`;
            case "enterEndgame":
                return "进入终局";
            case "quit":
                return "退出对局（判负）";
            default:
                return name;
        }
    }

    /**
     * 把 store 动作包一层：游玩时记录「动作 + 参数 + 随机数 + 骰盘落点」，
     * 回放时这些动作直接透传（不做录制）。
     */
    function act<T extends (...args: any[]) => any>(name: string, raw: T): T {
        const wrapped = (...args: Parameters<T>): ReturnType<T> => {
            if (replayMode.value) return raw(...args) as ReturnType<T>;
            let entry: StrongReplayAction | null = null;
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
                activeEntry = entry;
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
                if (activeEntry === entry) activeEntry = null;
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

    /* ---------- 派生 ---------- */
    const running = computed(() => phase.value !== "setup" && result.value === null);
    const canUndo = computed(() => history.value.length > 0);
    /** 还在场上的卡（未击败） */
    const aliveCards = computed(() => active.value.filter((card) => !card.defeated));
    const pileTops = computed(() => piles.value.map((pile) => pile[0] ?? null));
    const anyPileEmpty = computed(() => piles.value.some((pile) => pile.length === 0));
    const allPilesEmpty = computed(() => piles.value.every((pile) => pile.length === 0));
    const inventoryCap = computed(() => strategyRate.value);
    /** 即时奖励加成后的策略值（决定每轮可投掷次数与库存上限） */
    const strategyRate = computed(() =>
        Math.min(6, hero.value.strategy + strategyBonus.value),
    );
    /** 受持续性物品影响后的恢复值（不低于 1，不高于 6） */
    const recoverRate = computed(() => {
        let penalty = 0;
        for (const item of inventory.value) {
            if (item.effect?.kind === "returnMisses") penalty += item.effect.recoverPenalty;
        }
        for (const item of pendingItems.value) {
            if (item.effect?.kind === "returnMisses") penalty += item.effect.recoverPenalty;
        }
        return Math.max(1, Math.min(6, hero.value.recover + recoverBonusStat.value - penalty));
    });
    const unfinishedTasks = computed(
        () => tasks.value.filter((task) => task.status !== "done").length,
    );
    /** 本轮生效的机械化规则 */
    const rules = computed<CombatRules>(() =>
        mergeRules(
            active.value
                .filter((card) => !card.defeated && !card.effectsIgnored)
                .map((card) => card.no),
        ),
    );
    const throwsLeft = computed(() => Math.max(0, strategyRate.value - throwsUsed.value));

    /** 强制敌人优先：只要某个牌堆顶部是强制敌人，就只能从这些牌堆里选 */
    const forcedTops = computed(() =>
        piles.value
            .map((pile, index) => ({ index, card: pile[0] }))
            // 任务 10 标记过的牌堆：整叠都视为强制敌人
            .filter(
                (item) =>
                    Boolean(item.card) &&
                    (Boolean(item.card?.forced) ||
                        (currentTask.value?.no === 10 &&
                            item.index === markedPile.value)),
            ),
    );

    /** 清理环节还能选哪些牌堆：非强制、任务 10 未标记、本次清理还没动过 */
    const cleanupCandidates = computed(() =>
        piles.value
            .map((pile, index) => ({ index, card: pile[0] }))
            .filter(
                (item) =>
                    item.card &&
                    !item.card.forced &&
                    !(currentTask.value?.no === 10 && item.index === markedPile.value) &&
                    !cleanupPicked.value.includes(item.index),
            ),
    );

    function say(text: string) {
        log.value = [...log.value, text];
    }

    let noticeSeed = 0;
    /** 让界面弹一条提示 */
    function notify(text: string) {
        if (replayMode.value) return;
        noticeSeed += 1;
        notice.value = { id: noticeSeed, text };
    }

    /* ---------- 快照 ---------- */
    function snapshot(): Snapshot {
        return {
            hp: hp.value, round: round.value,
            phase: phase.value,
            settleStep: settleStep.value,
            throwsUsed: throwsUsed.value,
            recoveredThisStep: recoveredThisStep.value,
            appliedThisStep: [...appliedThisStep.value],
            endgame: endgame.value,
            pendingPicks: pendingPicks.value,
            activatedThisRound: activatedThisRound.value,
            cleanupPending: cleanupPending.value,
            pendingItemTarget: pendingItemTarget.value ? { ...pendingItemTarget.value } : null,
            pendingReturnColor: pendingReturnColor.value
                ? pendingReturnColor.value.map((option) => ({ ...option }))
                : null,
            pendingReturnCrit: pendingReturnCrit.value
                ? pendingReturnCrit.value.map((die) => ({ ...die }))
                : null,
            ignoredInstantCards: [...ignoredInstantCards.value],
            pendingInstants: pendingInstants.value.map((entry) => ({ ...entry })),
            level: level.value,
            draftTasks: [...draftTasks.value],
            draftKeep: [...draftKeep.value],
            setupMode: setupMode.value,
            setupDone: setupDone.value,
            setupPicked: [...setupPicked.value],
            cleanupPicked: [...cleanupPicked.value],
            cleanupQuota: cleanupQuota.value,
            markedPile: markedPile.value,
            heroBeforeSpendDone: heroBeforeSpendDone.value,
            piles: piles.value.map((pile) => [...pile]),
            bossDeck: [...bossDeck.value],
            active: active.value.map((card) => ({ ...card, colors: [...card.colors] })),
            pool: pool.value.map((die) => ({ ...die })),
            invested: invested.value.map((die) => ({ ...die })),
            spent: spent.value.map((die) => ({ ...die })),
            inventory: [...inventory.value],
            pendingItems: [...pendingItems.value],
            strategyBonus: strategyBonus.value,
            recoverBonusStat: recoverBonusStat.value,
            itemUses: { ...itemUses.value },
            taskProgress: { ...taskProgress.value },
            tasks: tasks.value.map((task) => ({ ...task })),
            kills: kills.value,
            defeatsThisStep: defeatsThisStep.value,
            defeatsThisCombat: defeatsThisCombat.value,
            commitCount: commitCount.value,
            investedThisStep: investedThisStep.value,
            bossDamageThisRound: bossDamageThisRound.value,
            tookDamageThisCombat: tookDamageThisCombat.value,
            extraActivation: extraActivation.value,
            heroSetupDone: heroSetupDone.value,
            log: [...log.value],
            result: result.value,
        };
    }

    function restore(state: Snapshot) {
        hp.value = state.hp;
        round.value = state.round;
        phase.value = state.phase;
        settleStep.value = state.settleStep;
        throwsUsed.value = state.throwsUsed;
        recoveredThisStep.value = state.recoveredThisStep;
        appliedThisStep.value = [...state.appliedThisStep];
        endgame.value = state.endgame;
        pendingPicks.value = state.pendingPicks;
        activatedThisRound.value = state.activatedThisRound;
        cleanupPending.value = state.cleanupPending;
        pendingItemTarget.value = state.pendingItemTarget ?? null;
        pendingReturnColor.value = state.pendingReturnColor
            ? state.pendingReturnColor.map((option) => ({ ...option }))
            : null;
        pendingReturnCrit.value = state.pendingReturnCrit
            ? state.pendingReturnCrit.map((die) => ({ ...die }))
            : null;
        ignoredInstantCards.value = [...(state.ignoredInstantCards ?? [])];
        pendingInstants.value = (state.pendingInstants ?? []).map((entry) => ({
            ...entry,
        }));
        level.value = Math.max(
            1,
            Math.min(MAX_STRONG_LEVEL, state.level ?? level.value),
        );
        if (!replayMode.value) levelStore.set(level.value);
        draftTasks.value = [...(state.draftTasks ?? [])];
        draftKeep.value = [...(state.draftKeep ?? [])];
        setupMode.value = state.setupMode ?? "abolish";
        setupDone.value = state.setupDone ?? 0;
        setupPicked.value = [...(state.setupPicked ?? [])];
        cleanupPicked.value = [...(state.cleanupPicked ?? [])];
        cleanupQuota.value = state.cleanupQuota ?? 1;
        markedPile.value = state.markedPile ?? null;
        heroBeforeSpendDone.value = state.heroBeforeSpendDone ?? false;
        piles.value = state.piles.map((pile) => [...pile]);
        bossDeck.value = [...state.bossDeck];
        active.value = state.active.map((card) => ({ ...card, colors: [...card.colors] }));
        pool.value = state.pool.map((die) => ({ ...die }));
        invested.value = state.invested.map((die) => ({ ...die }));
        spent.value = state.spent.map((die) => ({ ...die }));
        inventory.value = [...state.inventory];
        pendingItems.value = [...state.pendingItems];
        strategyBonus.value = state.strategyBonus;
        recoverBonusStat.value = state.recoverBonusStat;
        itemUses.value = { ...state.itemUses };
        taskProgress.value = { ...(state.taskProgress ?? {}) };
        // 任务定义里带判定逻辑，从存档恢复时按编号重新取回
        tasks.value = state.tasks.map((task) => ({
            ...(getTask(task.no) ?? task),
            status: task.status,
        }));
        kills.value = state.kills;
        defeatsThisStep.value = state.defeatsThisStep;
        defeatsThisCombat.value = state.defeatsThisCombat;
        commitCount.value = state.commitCount;
        investedThisStep.value = state.investedThisStep;
        bossDamageThisRound.value = state.bossDamageThisRound;
        tookDamageThisCombat.value = state.tookDamageThisCombat ?? false;
        extraActivation.value = state.extraActivation ?? 0;
        heroSetupDone.value = state.heroSetupDone ?? false;
        log.value = [...state.log];
        result.value = state.result;
    }

    function pushHistory() {
        if (replayMode.value) return;
        history.value = [...history.value.slice(-30), snapshot()];
        const actionCount =
            liveActions.length - (activeEntry ? 1 : 0);
        historyActionCounts = [...historyActionCounts.slice(-30), actionCount];
    }

    /* ---------- 存档 ---------- */
    const SAVE_VERSION = 1;
    const SAVE_KEY = STRONG_SAVE_KEY;

    interface SaveFile {
        v: number;
        /** 存档时间 */
        at: number;
        heroNo: number;
        taskCount: number;
        taskNos: number[];
        bossNo: number | null;
        state: Snapshot;
        /** 回放录制进度（读档后可继续录回放） */
        replay?: {
            level: number;
            startRand: number[];
            actions: StrongReplayAction[];
        };
    }

    /** 存档摘要，供开局界面显示「继续上局」 */
    const savedInfo = ref<{
        at: number;
        hero: string;
        round: number;
        hp: number;
        boss: string | null;
    } | null>(null);

    function storage(): Storage | null {
        try {
            return typeof localStorage === "undefined" ? null : localStorage;
        } catch {
            return null;
        }
    }

    function summarize(file: SaveFile) {
        return {
            at: file.at,
            hero: HEROES.find((item) => item.no === file.heroNo)?.name ?? "未知英雄",
            round: file.state.round,
            hp: file.state.hp,
            boss: file.bossNo === null
                ? null
                : BOSSES.find((item) => item.no === file.bossNo)?.name ?? null,
        };
    }

    function writeSave() {
        if (replayMode.value) return;
        const store = storage();
        if (!store || phase.value === "setup" || result.value) return;
        try {
            const file: SaveFile = {
                v: SAVE_VERSION,
                at: Date.now(),
                heroNo: heroNo.value,
                taskCount: taskCount.value,
                taskNos: [...taskNos.value],
                bossNo: boss.value?.no ?? null,
                state: snapshot(),
            };
            if (replayAvailable) {
                file.replay = {
                    level: liveLevel,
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
            store.setItem(SAVE_KEY, JSON.stringify(file));
            savedInfo.value = summarize(file);
        } catch {
            // 隐私模式 / 配额不足时静默失败
        }
    }

    function clearSave() {
        if (replayMode.value) return;
        try {
            storage()?.removeItem(SAVE_KEY);
        } catch {
            // 忽略
        }
        savedInfo.value = null;
    }

    /** 读取存档摘要（组件挂载时调用） */
    function refreshSave() {
        const store = storage();
        if (!store) {
            savedInfo.value = null;
            return;
        }
        try {
            const raw = store.getItem(SAVE_KEY);
            if (!raw) {
                savedInfo.value = null;
                return;
            }
            const file = JSON.parse(raw) as SaveFile;
            if (file?.v !== SAVE_VERSION || !file.state) {
                clearSave();
                return;
            }
            savedInfo.value = summarize(file);
        } catch {
            savedInfo.value = null;
        }
    }

    /** 读取存档并恢复对局；成功返回 true */
    function resumeGame() {
        const store = storage();
        if (!store) return false;
        try {
            const raw = store.getItem(SAVE_KEY);
            if (!raw) return false;
            const file = JSON.parse(raw) as SaveFile;
            if (file?.v !== SAVE_VERSION || !file.state) return false;
            heroNo.value = file.heroNo;
            taskCount.value = file.taskCount;
            taskNos.value = [...file.taskNos];
            boss.value =
                file.bossNo === null
                    ? null
                    : BOSSES.find((item) => item.no === file.bossNo) ?? null;
            history.value = [];
            historyActionCounts = [];
            cancelReplayRolls();
            replayMode.value = false;
            replayFrames.value = [];
            replayIndex.value = 0;
            resetRandomEnv();
            activeEntry = null;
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
                liveLevel = file.replay.level;
                replayAvailable = true;
            } else {
                liveStartRand = [];
                liveActions = [];
                replayAvailable = false;
            }
            restore(file.state);
            savedInfo.value = summarize(file);
            notify("已读取存档，继续上局");
            return true;
        } catch {
            return false;
        }
    }

    // 对局中任何状态变化都自动存档（400ms 防抖），结束后清空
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

    /* ---------- 开局 / 难度等级设置 ---------- */
    /** 按当前 draftKeep 重建任务列表（按牌阶，也就是任务编号排序） */
    function syncDraftTasks() {
        taskNos.value = [...draftKeep.value].sort((a, b) => a - b);
        tasks.value = taskNos.value
            .map((no) => getTask(no))
            .filter((task): task is TaskDef => Boolean(task))
            .map((task) => ({ ...task, status: "todo" }));
        taskCount.value = tasks.value.length;
    }

    function newGame(pick?: { hero?: number; level?: number }) {
        uidSeed = 0;
        if (pick?.hero) heroNo.value = pick.hero;
        if (pick?.level) {
            level.value = Math.max(1, Math.min(MAX_STRONG_LEVEL, pick.level));
        }
        if (!replayMode.value) {
            levelStore.set(level.value);
            // 新开局会重建牌堆，旧存档不再适用
            clearSave();
        }

        const deck = shuffle(ENEMIES);
        const size = Math.ceil(deck.length / 3);
        piles.value = [
            deck.slice(0, size),
            deck.slice(size, size * 2),
            deck.slice(size * 2),
        ];
        bossDeck.value = shuffle(BOSSES);
        boss.value = null;

        active.value = [];
        pool.value = createPool();
        invested.value = [];
        spent.value = [];
        inventory.value = [];
        pendingItems.value = [];
        strategyBonus.value = 0;
        recoverBonusStat.value = 0;
        itemUses.value = {};
        taskProgress.value = {};
        kills.value = 0;
        defeatsThisStep.value = 0;
        defeatsThisCombat.value = 0;
        commitCount.value = 0;
        investedThisStep.value = 0;
        bossDamageThisRound.value = 0;
        tookDamageThisCombat.value = false;
        extraActivation.value = 0;
        heroSetupDone.value = false;
        combatHitBonus.value = null;
        copyInstantArmed.value = false;
        log.value = [];
        history.value = [];
        result.value = null;
        hp.value = hero.value.hp;
        round.value = 0;
        settleStep.value = 1;
        throwsUsed.value = 0;
        recoveredThisStep.value = 0;
        appliedThisStep.value = [];
        endgame.value = false;
        pendingPicks.value = 0;
        activatedThisRound.value = 0;
        cleanupPending.value = false;
        pendingItemTarget.value = null;
        pendingReturnColor.value = null;
        pendingReturnCrit.value = null;
        heroBeforeSpendDone.value = false;
        pendingInstants.value = [];
        ignoredInstantCards.value = [];
        cleanupPicked.value = [];
        cleanupQuota.value = 1;
        markedPile.value = null;

        // 设置阶段：抽「抽取数」张任务，由玩家从里面挑「完成数」张
        const info = levelInfo.value;
        draftTasks.value = shuffle(TASKS)
            .slice(0, Math.min(TASKS.length, info.draw))
            .map((task) => task.no);
        draftKeep.value = [...draftTasks.value].sort((a, b) => a - b).slice(0, info.complete);
        syncDraftTasks();
        setupMode.value = "abolish";
        setupDone.value = 0;
        setupPicked.value = [];
        phase.value = "setup";

        say(`难度等级 ${info.level}「${info.title}」：抽取 ${info.draw} 张任务，需要完成 ${info.complete} 张`);
        if (setupCostNeeded.value > 0) {
            say(
                `等级 ${info.level}：设置阶段要削减骰子 ${setupCostNeeded.value} 次（废除 1 颗 或 消耗 3 颗）`,
            );
        }
    }

    /** 设置阶段：勾选 / 取消要完成的任务 */
    function toggleSetupTask(no: number) {
        if (phase.value !== "setup") return;
        if (draftKeep.value.includes(no)) {
            draftKeep.value = draftKeep.value.filter((item) => item !== no);
        } else if (draftKeep.value.length >= levelInfo.value.complete) {
            notify(`本等级需要完成 ${levelInfo.value.complete} 张任务，先取消一张`);
            return;
        } else {
            draftKeep.value = [...draftKeep.value, no];
        }
        syncDraftTasks();
    }

    /** 设置阶段：切换这次削减的方式 */
    function setSetupMode(mode: "abolish" | "spend") {
        if (phase.value !== "setup") return;
        setupMode.value = mode;
        setupPicked.value = [];
    }

    /** 设置阶段：选 / 取消选一颗骰子 */
    function toggleSetupDie(dieId: string) {
        if (phase.value !== "setup") return;
        if (setupPicked.value.includes(dieId)) {
            setupPicked.value = setupPicked.value.filter((id) => id !== dieId);
            return;
        }
        if (setupPicked.value.length >= setupPickSize.value) {
            notify(
                setupMode.value === "abolish"
                    ? "废除模式一次只能选 1 颗骰子"
                    : "消耗模式一次要选 3 颗骰子（先取消一颗）",
            );
            return;
        }
        setupPicked.value = [...setupPicked.value, dieId];
    }

    /** 设置阶段：结算这一次削减 */
    function confirmSetupCost() {
        if (phase.value !== "setup") return;
        if (setupCostLeft.value <= 0) return;
        if (setupPicked.value.length !== setupPickSize.value) {
            notify(`还需要选 ${setupPickSize.value} 颗骰子`);
            return;
        }
        const dice = pool.value.filter((die) => setupPicked.value.includes(die.id));
        if (dice.length !== setupPickSize.value) {
            notify("骰池里的骰子不够了");
            return;
        }
        const names = dice.map((die) => DIE_COLOR_NAME[die.color]).join("、");
        pool.value = pool.value.filter((die) => !setupPicked.value.includes(die.id));
        if (setupMode.value === "abolish") {
            say(`设置：废除 ${names}色骰（永久移出本局）`);
        } else {
            spent.value = [
                ...spent.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`设置：消耗 ${names}色骰（进入消耗区，恢复环节可以拿回来）`);
        }
        setupDone.value += 1;
        setupPicked.value = [];
        if (setupCostLeft.value === 0) notify("骰子削减完成，可以开始第 1 轮");
    }

    /** 设置完成，进入第 1 轮 */
    function beginGame() {
        if (phase.value !== "setup" || result.value) return;
        if (!setupReady.value) {
            const tasks = `${draftKeep.value.length}/${levelInfo.value.complete}`;
            const dice = `${setupDone.value}/${setupCostNeeded.value}`;
            notify(`设置还没完成：任务 ${tasks}，削减骰子 ${dice}`);
            return;
        }
        round.value = 1;
        pendingPicks.value = 1;
        activatedThisRound.value = 0;
        throwsUsed.value = 0;
        phase.value = "activate";
        say(`第 1 轮：${hero.value.name} 进入战场`);
        // 瓦尔基里：设置阶段自动分配 +2（+2 生命）
        if (hero.value.no === 3 && !heroSetupDone.value) {
            hp.value = Math.min(6, hp.value + 2);
            heroSetupDone.value = true;
            say("适应性盔甲：属性 +2（自动分配到生命）");
        }
        if (taskNos.value.length) {
            say(`任务：共 ${taskNos.value.length} 张，最左侧为当前任务`);
        }
    }

    /* ---------- 激活 ---------- */
    function canActivatePile(index: number) {
        if (phase.value !== "activate") return false;
        const card = piles.value[index]?.[0];
        if (!card) return false;
        if (!forcedTops.value.length) return true;
        // 强制敌人（含任务 10 标记过的整叠）才能被激活
        return forcedTops.value.some((item) => item.index === index);
    }

    /** 从指定牌堆顶部激活 1 张卡 */
    function activateFrom(index: number) {
        if (!canActivatePile(index)) return;
        pushHistory();
        const card = piles.value[index]?.shift();
        if (!card) return;
        const isMinion = activatedThisRound.value > 0 || endgame.value;
        const spawned = spawn(card, isMinion);
        active.value = [...active.value, spawned];
        activatedThisRound.value += 1;
        pendingPicks.value = Math.max(0, pendingPicks.value - 1) + card.skulls;
        if (activatedThisRound.value === 1 && extraActivation.value > 0) {
            pendingPicks.value += extraActivation.value;
            say(`沟壑死神：本场额外激活 ${extraActivation.value} 名敌人`);
            extraActivation.value = 0;
        }
        say(`激活 ${spawned.name}`);
        if (card.skulls > 0) {
            say(`${spawned.name} 还需额外激活 ${card.skulls} 名敌人`);
        }
        if (activatedThisRound.value >= 3) advanceTask(11);
        if (pendingPicks.value === 0) startStrategy();
        else {
            notify(`还需额外激活 ${pendingPicks.value} 名敌人：点击牌堆顶部继续`);
            autoSkipExtraActivation();
        }
    }

    /** 牌堆里已经没有卡可激活时，自动忽略剩余的额外激活 */
    function autoSkipExtraActivation() {
        if (pendingPicks.value <= 0) return;
        if (piles.value.some((pile) => pile.length > 0)) return;
        say(`牌堆已无卡可激活，忽略剩余 ${pendingPicks.value} 次额外激活`);
        pendingPicks.value = 0;
        startStrategy();
    }

    function spawn(card: EnemyDef, isMinion = false): ActiveCard {
        return {
            uid: uid("card"),
            no: card.no,
            name: card.name,
            level: card.level,
            power: card.power,
            maxPower: card.power,
            counter: card.counter,
            isBoss: false,
            isMinion,
            defeated: false,
            forced: Boolean(card.forced),
            colors: [],
            applied: 0,
            ongoing: card.ongoing,
            followup: card.followup,
            special: card.special,
            instant: card.instant,
            instantEffect: card.instantEffect,
            item: card.item,
        };
    }

    /* ---------- 策略阶段 ---------- */
    function startStrategy() {
        phase.value = "strategy";
        throwsUsed.value = 0;
        defeatsThisStep.value = 0;
        investedThisStep.value = 0;
        say(`策略阶段：本轮可投掷 ${strategyRate.value} 次，每次投掷前可以投入骰子`);
    }

    function canInvest() {
        return phase.value === "strategy";
    }

    /** 投入 / 撤回骰子（已应用的不再能撤回） */
    function toggleInvest(dieId: string) {
        if (phase.value !== "strategy") return;
        const inPool = pool.value.find((die) => die.id === dieId);
        if (inPool) {
            if (commitBlocked(inPool)) return;
            pushHistory();
            const batch = rules.value.commitBatchSameColor
                ? pool.value.filter((die) => die.color === inPool.color)
                : [inPool];
            pool.value = pool.value.filter((die) => !batch.includes(die));
            invested.value = [...invested.value, ...batch];
            commitCount.value += batch.length;
            investedThisStep.value += batch.length;
            if (batch.length > 1) say(`腐化哨兵：同色骰子必须一并投入（${batch.length} 颗）`);
            checkFullColorCommit();
            return;
        }
        const inInvested = invested.value.find((die) => die.id === dieId);
        if (inInvested && !inInvested.used) {
            pushHistory();
            invested.value = invested.value.filter((die) => die.id !== dieId);
            pool.value = [...pool.value, { ...inInvested, face: null, used: false }];
            commitCount.value = Math.max(0, commitCount.value - 1);
            investedThisStep.value = Math.max(0, investedThisStep.value - 1);
        }
    }

    /** 任务 7：一次投入环节里，把 3 种颜色的骰子全部从骰池投入激活区 */
    function checkFullColorCommit() {
        const committed = new Set<DieColor>();
        for (const die of invested.value) if (!die.used) committed.add(die.color);
        let full = 0;
        for (const color of committed) {
            if (!pool.value.some((die) => die.color === color)) full += 1;
        }
        if (full >= 3) advanceTask(7);
    }

    function afterRoll() {
        defeatsThisStep.value = 0;
        appliedThisStep.value = [];
        for (const card of active.value) card.applied = 0;
        applyRollEffects();
        const hits = invested.value.filter((die) => damageOf(die.face) > 0).length;
        say(`掷出激活区内未应用的骰子：${hits} 个命中`);
        applyReturnMisses();
    }

    async function throwOnTable(dice: DieState[], isReroll: boolean): Promise<boolean> {
        const rule = rules.value;
        // 吐真剂：可以用「保留已有命中」的方式重掷
        const keepHits =
            isReroll &&
            (inventory.value.some((item) => item.effect?.kind === "keepHits") ||
                pendingItems.value.some((item) => item.effect?.kind === "keepHits"));
        const ids = dice.map((die) => die.id);
        const requests: DiceRollRequest[] = dice.map((die) => {
            const keepMiss = isReroll && rule.noRerollMisses && die.face === "miss";
            const keepHit = keepHits && die.face !== null && damageOf(die.face) > 0;
            const index =
                keepMiss || keepHit
                    ? Math.max(0, DIE_FACES[die.color].indexOf(die.face ?? "miss"))
                    : Math.floor(strongRandom() * 6);
            return { color: die.color, value: index + 1 };
        });
        if (keepHits) say("吐真剂：已有的命中结果不重掷");
        return rollOnTable(requests, (landed) => {
            ids.forEach((id, index) => {
                const die = invested.value.find((item) => item.id === id);
                if (!die) return;
                const face = landed[index] ?? 1;
                die.face = DIE_FACES[die.color][face - 1] ?? "miss";
            });
            afterRoll();
        });
    }

    /** 掷出激活区内所有尚未应用的骰子；每次投掷消耗 1 点策略值 */
    async function rollInvested() {
        if (phase.value !== "strategy") return;
        if (throwsUsed.value >= strategyRate.value) return;
        const dice = invested.value.filter((die) => !die.used);
        if (!dice.length) return;
        pushHistory();
        throwsUsed.value += 1;
        // 每次投掷前都是一个新的「投入环节」，环节上限从头计
        investedThisStep.value = 0;
        say(`第 ${throwsUsed.value}/${strategyRate.value} 次投掷`);
        if (await throwOnTable(dice, throwsUsed.value > 1)) return;
        rollDice(dice);
        afterRoll();
    }

    /* ---------- 应用骰子 ---------- */
    function commitBlocked(die: DieState): string | null {
        const rule = rules.value;
        if (rule.commitForbidColors?.includes(die.color)) return "该颜色不可投入";
        if (rule.commitStepCap !== undefined && investedThisStep.value >= rule.commitStepCap)
            return `每个投入环节至多 ${rule.commitStepCap} 颗`;
        if (rule.commitTotalCap !== undefined && commitCount.value >= rule.commitTotalCap)
            return `本场交战至多投入 ${rule.commitTotalCap} 颗`;
        return null;
    }

    function applyBlocked(die: DieState, target: ActiveCard): string | null {
        const rule = rules.value;
        if (rule.applyForbidColors?.includes(die.color)) return "该颜色不可应用";
        if (rule.applyForbidCrit && die.face === "crit") return "暴击不可应用";
        if (
            (rule.critNoDamage === "all" || rule.critNoDamage?.includes(die.color)) &&
            die.face === "crit"
        )
            return "暴击不造成伤害";
        const applied = appliedThisStep.value.length;
        if (rule.applyStepCap !== undefined && applied >= rule.applyStepCap)
            return `每个应用环节至多 ${rule.applyStepCap} 颗`;
        if (rule.applyColorCap !== undefined) {
            const sameColor = appliedThisStep.value.filter((color) => color === die.color).length;
            if (sameColor >= rule.applyColorCap) return "该颜色本环节已应用过";
        }
        if (
            rule.requireSpentSameColor &&
            !spent.value.some((item) => item.color === die.color)
        )
            return "消耗区没有同色骰子";
        if (rule.oneColorPerEnemy && target.colors.length && !target.colors.includes(die.color))
            return "该卡已应用过其它颜色";
        if (rule.pairRequired) {
            const hits = invested.value.filter(
                (item) => item.color === die.color && damageOf(item.face) > 0,
            ).length;
            if (hits < 2) return "命中骰子需成对同色";
        }
        const own = ENEMY_RULES[target.no];
        if (own?.applyCapPerTarget !== undefined && target.applied >= own.applyCapPerTarget)
            return `该卡本环节至多被应用 ${own.applyCapPerTarget} 颗`;
        if (
            rule.maxDefeatsPerStep !== undefined &&
            !target.defeated &&
            damageWithItems(die) >= target.power &&
            defeatsThisStep.value >= rule.maxDefeatsPerStep
        )
            return "本环节已经击败过敌人";
        return null;
    }

    function findCard(uidValue: string) {
        return active.value.find((card) => card.uid === uidValue) ?? null;
    }

    function canApply(dieId: string, targetUid: string) {
        const die = invested.value.find((item) => item.id === dieId);
        if (!die || die.used) return false;
        const target = findCard(targetUid);
        if (!target) return false;
        if (effectiveDamage(die, target) <= 0) return false;
        if (target.isBoss && bossBlocked()) return false;
        return !applyBlocked(die, target);
    }

    /** 实际伤害：物品加成 + 太阳凶焰（黄色未命中打等级 2 视为普通命中） */
    function effectiveDamage(die: DieState, target: ActiveCard) {
        const base = damageWithItems(die);
        if (base > 0) return base;
        if (
            hero.value.no === 6 &&
            die.face === "miss" &&
            die.color === "yellow" &&
            target.level === 2
        )
            return 1;
        return 0;
    }

    function bossBlocked() {
        const target = active.value.find((card) => card.isBoss);
        if (!target) return true;
        if (boss.value?.no === 2 && aliveCards.value.some((card) => !card.isBoss)) return true;
        return false;
    }

    /** 普通命中的伤害（含物品加成 / 狂血吞噬者的减伤） */
    function damageWithItems(die: DieState): number {
        const damage = damageOf(die.face);
        if (die.face !== "hit") return damage;
        // 狂血吞噬者：红、紫的普通命中不造成伤害
        if (rules.value.hitNoDamage?.includes(die.color)) return 0;
        let bonus = damage;
        // 深渊飞行者：蓝色、绿色的普通命中造成 2 点
        const ruleBonus = rules.value.hitDamage?.[die.color];
        if (ruleBonus !== undefined) bonus = Math.max(bonus, ruleBonus);
        // 血腥长鞭：本场交战指定颜色的命中伤害提升
        if (
            combatHitBonus.value?.color === die.color &&
            combatHitBonus.value.round === round.value
        ) {
            bonus = Math.max(bonus, combatHitBonus.value.damage);
        }
        for (const item of inventory.value) {
            const effect = item.effect;
            if (effect?.kind !== "hitBonus" || effect.color !== die.color) continue;
            if (
                effect.requiresSpent !== undefined &&
                spent.value.length < effect.requiresSpent
            )
                continue;
            bonus = Math.max(bonus, effect.damage);
        }
        return bonus;
    }

    function applyDie(dieId: string, targetUid: string) {
        if (phase.value !== "strategy") return;
        const die = invested.value.find((item) => item.id === dieId);
        if (!die || die.used) return;
        // 孤蜂 2 号：应用暴击前必须先消耗 1 个未应用的普通命中
        if (die.face === "crit" && active.value.some((card) => card.no === 15 && !card.defeated)) {
            const cost = invested.value.find(
                (item) => item.id !== dieId && !item.used && item.face === "hit",
            );
            if (!cost) {
                notify("孤蜂 2 号：应用暴击前必须先消耗 1 个未应用的普通命中");
                return;
            }
            cost.used = true;
            say(`孤蜂 2 号：先消耗 1 个未应用的普通命中（${DIE_COLOR_NAME[cost.color]}骰）`);
        }
        const target = findCard(targetUid);
        if (!target) return;
        const damage = effectiveDamage(die, target);
        if (damage <= 0) return;
        if (target.isBoss && bossBlocked()) return;
        if (applyBlocked(die, target)) return;

        pushHistory();
        const rule = rules.value;
        const own = ENEMY_RULES[target.no];
        let dealt = damage;
        const colorCount = target.colors.includes(die.color)
            ? target.colors.length
            : target.colors.length + 1;
        if (
            !target.isBoss &&
            own?.minColorsToDefeat !== undefined &&
            !target.defeated &&
            dealt >= target.power &&
            colorCount < own.minColorsToDefeat
        ) {
            dealt = target.power - 1;
            say(`${target.name} 需 ${own.minColorsToDefeat} 种颜色才能击破，伤害被限制为 ${dealt}`);
        }
        if (target.isBoss && boss.value?.no === 3) {
            dealt = Math.max(0, Math.min(dealt, 3 - bossDamageThisRound.value));
            bossDamageThisRound.value += dealt;
        }
        target.power = Math.max(0, target.power - dealt);
        die.used = true;
        appliedThisStep.value = [...appliedThisStep.value, die.color];
        target.applied += 1;
        if (!target.colors.includes(die.color)) target.colors.push(die.color);
        say(`骰子命中 → ${target.name} 受到 ${dealt} 点伤害`);
        if (target.colors.length >= 5) advanceTask(2);

        if (rule.discardOnApplyColors?.colors.includes(die.color)) {
            const cfg = rule.discardOnApplyColors;
            discardTop(cfg.pile === "all" ? [0, 1, 2] : [0], cfg.count);
            say(`应用${die.color === "red" ? "红色" : "紫色"}触发弃牌效果`);
        }

        if (target.power <= 0 && !target.defeated) defeat(target);
    }

    /** 一次应用多颗选中的骰子（遇到规则拦截就停下，前面成功的保留） */
    function applyDice(dieIds: string[], targetUid: string) {
        let applied = 0;
        for (const dieId of dieIds) {
            const die = invested.value.find((item) => item.id === dieId);
            if (!die || die.used || damageOf(die.face) <= 0) continue;
            const target = findCard(targetUid);
            if (!target) break;
            if (applyBlocked(die, target)) break;
            applyDie(dieId, targetUid);
            applied += 1;
        }
        return applied;
    }

    function defeat(target: ActiveCard) {
        if (target.isBoss) {
            target.defeated = true;
            say(`击败头目 ${target.name}！`);
            finish("win");
            return;
        }
        target.defeated = true;
        if (target.instantEffect && currentTask.value?.no === 1) {
            // 任务 1「炫耀罢了」：即时奖励先挂起，由你决定「获得」还是「忽略」
            pendingInstants.value = [
                ...pendingInstants.value,
                {
                    uid: uid("instant"),
                    cardNo: target.no,
                    source: target.name,
                    text: target.instant ?? "",
                    effect: target.instantEffect,
                },
            ];
            say(`${target.name} 被击败，即时奖励待处理（获得 / 忽略）`);
        } else {
            say(`${target.name} 被击败${target.instant ? "，结算即时奖励" : ""}`);
            applyInstant(target.instantEffect);
        }
        // 物品奖励留到结算第 5 步
        if (target.item) pendingItems.value = [...pendingItems.value, target.item];
        defeatsThisStep.value += 1;
        kills.value += 1;
        if (target.level === 1) advanceTask(4);
        else if (target.level === 2) advanceTask(8);
        applyDefeatItems(target.level);
        const own = ENEMY_RULES[target.no];
        if (own?.onDefeatDiscardLeft && defeatsThisCombat.value > 0) {
            say("非本场首杀，触发蜘蛛兽的弃牌效果");
            discardTop([0], own.onDefeatDiscardLeft.count);
        }
        // 沟壑飞行者：击败时可以再击败 1 名等级 1 / 2 的敌人（自动选最弱的）
        if (target.no === 5) {
            const other = [...aliveCards.value]
                .sort((a, b) => a.power - b.power)[0];
            if (other) {
                say(`沟壑飞行者：顺带击败 ${other.name}`);
                defeat(other);
            }
        }
        // 行尸：若是本场首杀，则放回牌堆顶部
        if (target.no === 38 && defeatsThisCombat.value === 0) {
            const def = ENEMIES.find((enemy) => enemy.no === 38);
            if (def) {
                piles.value[0] = [def, ...piles.value[0]!];
                say("行尸：本场首杀，放回牌堆 1 顶部");
                active.value = active.value.filter((card) => card.uid !== target.uid);
            }
        }
        defeatsThisCombat.value += 1;
    }

    /** 骰盘触发：结果互换、受到反击伤害、自我退场 */
    function applyRollEffects() {
        const rule = rules.value;
        if (rule.rollConvert) {
            for (const die of invested.value) {
                if (!die.used && die.color !== "red" && die.face === "hit") die.face = "miss";
            }
            for (const die of invested.value) {
                if (!die.used && die.face === "miss") die.face = "hit";
            }
            say("杀戮虫群：命中与未命中互换，未命中变普通命中");
        }
        const misses = invested.value.filter((die) => !die.used && die.face === "miss").length;
        const hits = invested.value.filter((die) => !die.used && damageOf(die.face) > 0).length;

        if (rule.missPenalty && misses >= rule.missPenalty.per) {
            const loss = Math.floor(misses / rule.missPenalty.per) * rule.missPenalty.damage;
            if (loss > 0) damageHero(loss, `${misses} 个未命中`);
        }
        if (rule.hitPenaltyPerColor) {
            const perColor = new Map<DieColor, number>();
            for (const die of invested.value) {
                if (die.used || damageOf(die.face) <= 0) continue;
                perColor.set(die.color, (perColor.get(die.color) ?? 0) + 1);
            }
            let loss = 0;
            for (const count of perColor.values()) {
                if (count >= rule.hitPenaltyPerColor.per) loss += rule.hitPenaltyPerColor.damage;
            }
            if (loss > 0) damageHero(loss, "同色多命中");
        }

        const doomed = active.value.filter((card) => {
            const own = ENEMY_RULES[card.no];
            if (!own || card.defeated) return false;
            if (own.selfDiscardOnMiss !== undefined && misses >= own.selfDiscardOnMiss) return true;
            if (own.selfDiscardOnHit !== undefined && hits >= own.selfDiscardOnHit) return true;
            return false;
        });
        // 孤蜂：按未命中数量重掷等量命中
        if (active.value.some((card) => card.no === 41 && !card.defeated)) {
            const reroll = invested.value
                .filter((die) => !die.used && damageOf(die.face) > 0)
                .slice(0, misses);
            for (const die of reroll) {
                const faces = DIE_FACES[die.color];
                die.face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            }
            if (reroll.length) say(`孤蜂：重掷 ${reroll.length} 颗命中骰子`);
        }
        if (!doomed.length) return;
        active.value = active.value.filter((card) => !doomed.includes(card));
        for (const card of doomed) say(`${card.name} 触发条件退场（不获得奖励）`);
    }

    /** 废除若干颗骰子（移出本局，不再回到骰池） */
    function abolishDice(dice: DieState[], reason: string) {
        if (!dice.length) return;
        const ids = new Set(dice.map((die) => die.id));
        pool.value = pool.value.filter((die) => !ids.has(die.id));
        invested.value = invested.value.filter((die) => !ids.has(die.id));
        spent.value = spent.value.filter((die) => !ids.has(die.id));
        say(`${reason}：废除 ${dice.length} 颗骰子`);
    }

    /** 骰池里「最强」的骰子（命中面最多） */
    function strongestDie() {
        const order: DieColor[] = ["red", "purple", "blue", "green", "yellow"];
        return (
            [...pool.value].sort(
                (a, b) => order.indexOf(a.color) - order.indexOf(b.color),
            )[0] ?? null
        );
    }

    /** 后续效果（第 2 步）的自动结算 */
    function resolveFollowup(card: ActiveCard) {
        const no = card.no;
        say(`后续效果 · ${card.name}：${card.followup}`);
        if (no === 6) {
            // 潜袭者：被击败时废除应用于它的所有骰子
            if (!card.defeated) return;
            const count = card.applied;
            const dice = invested.value.filter((die) => die.used).slice(0, count);
            abolishDice(dice, "潜袭者");
            return;
        }
        if (no === 8) {
            // 嗜肉蝗虫：未被击败则废除骰池里最强的骰子
            if (card.defeated) return;
            const die = strongestDie();
            if (die) abolishDice([die], "嗜肉蝗虫");
            return;
        }
        if (no === 17) {
            // 诡行者：废除激活区里所有未命中的骰子
            abolishDice(
                invested.value.filter((die) => !die.used && die.face === "miss"),
                "诡行者",
            );
            return;
        }
        if (no === 32) {
            // 沟壑死神：本场承受过伤害则下一场多激活 1 名
            if (!tookDamageThisCombat.value) {
                say("　本场没有受到伤害，无效果");
                return;
            }
            extraActivation.value += 1;
            say("　下一场交战将额外激活 1 名敌人");
            return;
        }
        if (no === 35) {
            // 食髓蝗虫：未被击败则放回牌堆顶，其奖励改为「激活数 -1」的一次性物品
            if (card.defeated) return;
            const def = ENEMIES.find((enemy) => enemy.no === no);
            if (!def) return;
            const pileIndex = piles.value
                .map((pile, index) => ({ index, size: pile.length }))
                .sort((a, b) => a.size - b.size)[0]?.index;
            if (pileIndex === undefined) return;
            piles.value[pileIndex] = [
                {
                    ...def,
                    item: {
                        name: "月球凋零",
                        text: "在激活期间，你需要激活的敌人减少 1 名（至少为 1 名）。",
                        once: true,
                        effect: { kind: "reducePicks", amount: 1 },
                    },
                },
                ...piles.value[pileIndex]!,
            ];
            active.value = active.value.filter((item) => item.uid !== card.uid);
            say("放回牌堆顶部：其奖励现在变为一次性「激活数 -1」");
            return;
        }
        if (no === 39) {
            // 侦蜂：按已应用骰子总数，轮流弃置牌堆顶卡牌
            const total = appliedThisStep.value.length;
            if (total <= 0) return;
            let left = total;
            let index = 0;
            while (left > 0) {
                const pile = piles.value[index % 3];
                if (pile?.length) {
                    const removed = pile.shift();
                    if (removed) say(`弃置牌堆 ${((index % 3) + 1)} 顶部：${removed.name}`);
                    left -= 1;
                }
                index += 1;
                if (index > total * 3) break;
            }
            return;
        }
        if (no === 36) {
            // 终极蜘蛛兽：翻开最顶部的头目卡（终局中忽略）
            if (endgame.value) {
                say("　终局中忽略此效果");
                return;
            }
            const next = bossDeck.value.shift();
            if (!next) {
                say("　头目牌堆已空");
                return;
            }
            boss.value = next;
            say(`　重新翻开头目卡「${next.name}」`);
            return;
        }
        if (no === 42) {
            // 全面战争孢子：投掷本场最弱的 3 颗已投入骰子
            const order: DieColor[] = ["yellow", "green", "blue", "purple", "red"];
            const weakest = [...invested.value]
                .sort((a, b) => order.indexOf(a.color) - order.indexOf(b.color))
                .slice(0, 3);
            if (!weakest.length) return;
            let hits = 0;
            for (const die of weakest) {
                const faces = DIE_FACES[die.color];
                const face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                if (damageOf(face) > 0) hits += 1;
            }
            say(`重投 ${weakest.length} 颗骰子，命中 ${hits} 个`);
            if (hits >= 2) {
                const purple = [...pool.value, ...invested.value].find(
                    (die) => die.color === "purple",
                );
                if (purple) abolishDice([purple], "全面战争孢子");
            }
            return;
        }
    }

    function damageHero(amount: number, reason: string) {
        hp.value -= amount;
        say(`${reason}：-${amount} 生命（剩余 ${hp.value}）`);
        if (hp.value < 1) finish("lose");
    }

    /** 从任意一个牌堆顶部弃置 1 张非强制卡（即时奖励用） */
    function discardNonForcedTop(reason: string) {
        const index = piles.value.findIndex((pile) => pile[0] && !pile[0].forced);
        if (index < 0) {
            say(`${reason}：三个牌堆顶部都是强制敌人，无法弃置`);
            return;
        }
        const removed = piles.value[index]?.shift();
        if (removed) say(`${reason}：弃置牌堆 ${index + 1} 顶部「${removed.name}」`);
    }

    function discardTop(pileIndexes: number[], count: number) {
        for (const index of pileIndexes) {
            const pile = piles.value[index];
            if (!pile?.length) continue;
            const removed = pile.splice(0, count);
            if (!removed.length) continue;
            say(
                `弃置牌堆 ${index + 1} 顶部 ${removed.length} 张：${removed.map((card) => card.name).join("、")}`,
            );
        }
    }

    /* ---------- 结算阶段 ---------- */
    function toSettlement() {
        if (phase.value !== "strategy") return;
        pushHistory();
        phase.value = "settle";
        settleStep.value = 1;
        pendingReturnColor.value = null;
        pendingReturnCrit.value = null;
        heroBeforeSpendDone.value = false;
        say("进入结算阶段");
        runSettlement();
    }

    /**
     * 自动推进结算：1 承受伤害 → 2 后续效果 → 3 消耗 → 4 恢复（需选骰）→ 5 物品（需取舍）→ 6 清理（需选牌堆）。
     * 只有需要玩家做选择时才停下来。
     */
    function runSettlement() {
        while (phase.value === "settle" && !result.value) {
            const step = settleStep.value;
            if (step === 1) {
                const total = aliveCards.value.reduce((sum, card) => sum + card.counter, 0);
                if (total > 0) {
                    damageHero(total, "承受伤害环节");
                    tookDamageThisCombat.value = true;
                    advanceTask(9);
                } else say("承受伤害环节：没有未击败的卡");
                if (result.value) return;
                settleStep.value = 2;
                continue;
            }
            if (step === 2) {
                const followups = active.value.filter((card) => card.followup);
                if (!followups.length) say("后续效果：无");
                for (const card of followups) resolveFollowup(card);
                if (result.value) return;
                settleStep.value = 3;
                continue;
            }
            if (step === 3) {
                pushHistory();
                // 伊索德「绿色能源」需要玩家选颜色，选完再继续消耗
                if (prepareHeroBeforeSpend()) return;
                spent.value = [
                    ...spent.value,
                    ...invested.value.map((die) => ({ ...die, used: false })),
                ];
                say(`消耗 ${invested.value.length} 颗骰子`);
                invested.value = [];
                const skip = active.value.some((card) => ENEMY_RULES[card.no]?.skipRecover);
                if (skip) {
                    say("有残敌（使徒虫群 / 仆从虫群）：跳过恢复环节");
                    settleStep.value = 5;
                    continue;
                }
                if (spent.value.length === 0 || recoverRate.value <= 0) {
                    settleStep.value = 5;
                    continue;
                }
                recoveredThisStep.value = 0;
                settleStep.value = 4;
                say(`恢复环节：点击消耗区的骰子恢复，至多 ${recoverRate.value} 颗`);
                return;
            }
            if (step === 4) {
                applyRecoverBonus();
                settleStep.value = 5;
                continue;
            }
            if (step === 5) {
                if (!pendingItems.value.length) {
                    settleStep.value = 6;
                    continue;
                }
                // 物品奖励可以自由取舍：等玩家逐个「收下」或「丢弃」，处理完才继续
                return;
            }
            // 第 6 步：清理
            pushHistory();
            if (endgame.value) {
                const discarded = active.value.filter((card) => card.defeated && !card.isBoss);
                active.value = active.value.filter((card) => !discarded.includes(card));
                say(`清理：弃置 ${discarded.length} 张已击败的卡，未击败的敌人保留到下一轮`);
            } else {
                const count = active.value.filter((card) => !card.isBoss).length;
                active.value = active.value.filter((card) => card.isBoss);
                say(`清理：弃置 ${count} 张激活卡`);
            }
            bossDamageThisRound.value = 0;

            // 太阳哨兵专属：从牌堆顶弃置非强制卡（任务 5「威吓战术」允许从不同牌堆弃 2 张）
            cleanupPicked.value = [];
            cleanupQuota.value = currentTask.value?.no === 5 ? 2 : 1;
            if (!cleanupCandidates.value.length) {
                cleanupQuota.value = 1;
                say("清理：牌堆顶部都是强制敌人（或已空），本轮不弃牌");
                endRound();
                return;
            }
            cleanupPending.value = true;
            say(
                cleanupQuota.value > 1
                    ? "清理：弃置一个牌堆顶部 1 张；任务「威吓战术」允许再从另一个牌堆弃 1 张"
                    : "清理：请选择一个牌堆，弃置其顶部 1 张非强制卡",
            );
            return;
        }
    }

    /** 恢复环节确认（没选也算跳过），随后继续自动结算 */
    function settleNext() {
        if (phase.value !== "settle" || result.value) return;
        if (cleanupPending.value) return;
        if (settleStep.value === 4) {
            if (recoveredThisStep.value === 0 && recoverRate.value > 0) {
                say("恢复环节：本次没有恢复骰子");
            }
            applyRecoverBonus();
            settleStep.value = 5;
        } else if (settleStep.value === 5) {
            if (pendingItems.value.length) {
                const names = pendingItems.value.map((item) => item.name).join("、");
                pendingItems.value = [];
                say(`放弃物品奖励：${names}`);
            }
            settleStep.value = 6;
        } else {
            return;
        }
        runSettlement();
    }

    /** 物品需要选目标：可选敌人（等级 1/2，未击败） */
    const itemTargetCards = computed(() =>
        aliveCards.value.filter((card) => !card.isBoss),
    );

    /** 探测天线 / 月食发生器：选定目标 */
    function resolveItemTarget(cardUid: string) {
        const pending = pendingItemTarget.value;
        if (!pending) return;
        const item = inventory.value[pending.index];
        const card = active.value.find((entry) => entry.uid === cardUid);
        if (!item || !card) return;
        pushHistory();
        if (pending.kind === "setLife") {
            if (!pool.value.length) {
                notify("骰池里没有骰子可以支付");
                return;
            }
            const paid = pool.value[0]!;
            pool.value = pool.value.slice(1);
            spent.value = [...spent.value, { ...paid, face: null, used: false }];
            const value = item.effect?.kind === "setEnemyLife" ? item.effect.value : 2;
            card.power = Math.min(card.maxPower, value);
            say(`探测天线：消耗 1 颗骰子，「${card.name}」生命变为 ${card.power}`);
        } else {
            card.effectsIgnored = true;
            say(`月食发生器：本场交战无视「${card.name}」的效果`);
        }
        inventory.value = inventory.value.filter((_, i) => i !== pending.index);
        pendingItemTarget.value = null;
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    function cancelItemTarget() {
        pendingItemTarget.value = null;
    }

    /** 清理环节：从指定牌堆弃置顶部卡（任务 5 可再从另一个牌堆补 1 张） */
    function cleanupDiscard(pileIndex: number) {
        if (!cleanupPending.value) return;
        if (cleanupPicked.value.includes(pileIndex)) return;
        const card = piles.value[pileIndex]?.[0];
        if (!card || card.forced) return;
        if (currentTask.value?.no === 10 && markedPile.value === pileIndex) return;
        pushHistory();
        piles.value[pileIndex]?.shift();
        cleanupPicked.value = [...cleanupPicked.value, pileIndex];
        say(`清理：弃置牌堆 ${pileIndex + 1} 顶部「${card.name}」`);
        if (cleanupPicked.value.length < cleanupQuota.value && cleanupCandidates.value.length) {
            say("威吓战术：还可以从另一个牌堆再弃置 1 张（或结束清理只弃 1 张）");
            return;
        }
        finishCleanup();
    }

    /** 结束清理：弃够 2 张才算完成「威吓战术」 */
    function finishCleanup() {
        const count = cleanupPicked.value.length;
        cleanupPending.value = false;
        cleanupPicked.value = [];
        cleanupQuota.value = 1;
        if (count >= 2) advanceTask(5);
        endRound();
    }

    /** 玩家选择不在清理时多弃一张 */
    function endCleanupEarly() {
        if (!cleanupPending.value) return;
        finishCleanup();
    }

    /**
     * 英雄技能：消耗环节开始前（伊索德 / 盖尔）。
     * 返回 true 表示需要玩家先做选择，此时暂停结算。
     * 「已投入」按卡面算：投入区里的骰子（已应用 / 未应用都算），它们要到第 3 步才进消耗区。
     */
    function prepareHeroBeforeSpend(): boolean {
        if (heroBeforeSpendDone.value) return false;
        if (hero.value.no === 5) {
            const crits = invested.value.filter((die) => die.face === "crit");
            if (!crits.length) {
                heroBeforeSpendDone.value = true;
                return false;
            }
            pendingReturnCrit.value = crits.map((die) => ({ ...die }));
            say("自动标枪：选择至多 2 颗结果为暴击的已投入骰子归还骰池");
            return true;
        }
        heroBeforeSpendDone.value = true;
        if (hero.value.no !== 4) return false;
        const greens = invested.value.filter((die) => die.color === "green");
        if (!greens.length) return false;
        const counts = new Map<DieColor, number>();
        for (const die of invested.value) {
            if (die.color === "green") continue;
            counts.set(die.color, (counts.get(die.color) ?? 0) + 1);
        }
        if (!counts.size) return false;
        pendingReturnColor.value = [...counts.entries()].map(([color, count]) => ({
            color,
            count,
            returned: Math.min(count, greens.length),
        }));
        heroBeforeSpendDone.value = false;
        say("绿色能源：选择 1 种绿色以外的颜色，按该颜色的投入骰数归还等量绿色骰子");
        return true;
    }

    /** 伊索德「绿色能源」：玩家选定的颜色 */
    function chooseReturnColor(color: DieColor) {
        const option = pendingReturnColor.value?.find((entry) => entry.color === color);
        if (!option) return;
        pushHistory();
        pendingReturnColor.value = null;
        heroBeforeSpendDone.value = true;
        const greens = invested.value
            .filter((die) => die.color === "green")
            .slice(0, option.returned);
        if (greens.length) {
            returnToPool(
                greens,
                `绿色能源：按${DIE_COLOR_NAME[color]}骰数量归还绿色骰子`,
            );
        }
        runSettlement();
    }

    /** 盖尔「自动标枪」：归还玩家勾选的暴击骰（至多 2 颗） */
    function confirmReturnCrit(dieIds: string[]) {
        if (!pendingReturnCrit.value) return;
        pushHistory();
        const picked = pendingReturnCrit.value
            .filter((die) => dieIds.includes(die.id))
            .slice(0, 2);
        pendingReturnCrit.value = null;
        heroBeforeSpendDone.value = true;
        if (picked.length) returnToPool(picked, "自动标枪：归还暴击骰子");
        else say("自动标枪：本场不归还骰子");
        runSettlement();
    }

    /** 恢复环节：选择消耗区里的一颗骰子放回骰池 */
    function recoverPick(dieId: string) {
        if (phase.value !== "settle" || settleStep.value !== 4) return;
        if (recoveredThisStep.value >= recoverRate.value) return;
        const die = spent.value.find((item) => item.id === dieId);
        if (!die) return;
        pushHistory();
        spent.value = spent.value.filter((item) => item.id !== dieId);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        recoveredThisStep.value += 1;
        say(
            `恢复 1 颗${DIE_COLOR_NAME[die.color]}骰子（${recoveredThisStep.value}/${recoverRate.value}）`,
        );
        // 选满目标数量就自动继续结算
        if (recoveredThisStep.value >= recoverRate.value) {
            applyRecoverBonus();
            settleStep.value = 5;
            runSettlement();
        }
    }

    /** 任务 6「建立月球基地」：消耗玩家选中的未应用暴击 */
    function consumeCrit(dieIds: string[]) {
        if (currentTask.value?.no !== 6) return;
        const wanted = new Set(dieIds);
        const dice = invested.value.filter(
            (item) => wanted.has(item.id) && !item.used && item.face === "crit",
        );
        if (!dice.length) {
            notify("请先选中未应用的暴击骰");
            return;
        }
        pushHistory();
        const ids = new Set(dice.map((die) => die.id));
        invested.value = invested.value.filter((item) => !ids.has(item.id));
        spent.value = [...spent.value, ...dice.map((die) => ({ ...die, used: false }))];
        say(`建立月球基地：消耗 ${dice.length} 个未应用的暴击`);
        advanceTask(6, dice.length);
    }

    /** 任务 10「搜索与歼灭」：标记一个牌堆，其所有卡都视为强制敌人 */
    function markPile(index: number) {
        if (currentTask.value?.no !== 10) return;
        if (markedPile.value !== null) return;
        if (!piles.value[index]?.length) return;
        pushHistory();
        markedPile.value = index;
        say(`搜索与歼灭：牌堆 ${index + 1} 的敌人全部视为强制敌人，持续 5 轮`);
    }

    function endRound() {
        if (hp.value === 1) advanceTask(12);
        // 任务 10：标记过的牌堆每过 1 轮算 1 次进度
        if (markedPile.value !== null && currentTask.value?.no === 10) advanceTask(10);
        round.value += 1;
        settleStep.value = 1;
        cleanupPending.value = false;
        defeatsThisCombat.value = 0;
        commitCount.value = 0;
        tookDamageThisCombat.value = false;
        itemUses.value = {};
        applyRoundStartItems();
        applyHeroRoundStart();
        if (endgame.value) {
            pendingPicks.value = 0;
            activatedThisRound.value = 0;
            startStrategy();
            say(`终局 · 第 ${round.value} 轮：跳过激活`);
            return;
        }
        if (anyPileEmpty.value) {
            say("有冲突牌堆已清空，进入终局");
            enterEndgame();
            return;
        }
        pendingPicks.value = 1;
        activatedThisRound.value = 0;
        phase.value = "activate";
        say(`第 ${round.value} 轮：请从牌堆顶部激活 1 张卡`);
    }

    /** 英雄技能：每轮开始时（暗鸦） */
    function applyHeroRoundStart() {
        if (hero.value.no !== 1) return;
        // 把最长牌堆的顶部移到底部（自动执行 1 次）
        const index = piles.value
            .map((pile, i) => ({ i, size: pile.length }))
            .sort((a, b) => b.size - a.size)[0]?.i;
        if (index === undefined) return;
        const pile = piles.value[index];
        if (!pile || pile.length < 2) return;
        const [top] = pile.splice(0, 1);
        if (top) {
            pile.push(top);
            say(`X 射线目镜：牌堆 ${index + 1} 顶部「${top.name}」移到底部`);
        }
    }

    /* ---------- 物品 ---------- */
    function useItem(index: number) {
        const item = inventory.value[index];
        if (!item) return;
        const effect = item.effect;

        // 腐毒螳螂：在场时不可使用物品
        if (aliveCards.value.some((card) => card.no === 22)) {
            notify("腐毒螳螂在场：本场交战不可使用物品");
            return;
        }

        // 月球凋零只在激活阶段、且本轮确实要激活 2 名以上时才有意义
        if (effect?.kind === "reducePicks") {
            if (phase.value !== "activate") {
                notify("「月球凋零」只能在激活阶段使用");
                return;
            }
            if (pendingPicks.value <= 1) {
                notify("本轮本来只需激活 1 名敌人，无法再减少");
                return;
            }
        }

        // 持续性物品的主动效果：未命中 → 普通命中（回溯一次两颗同色）
        if (effect?.kind === "convertMiss") {
            const used = itemUses.value[item.name] ?? 0;
            if (used >= effect.perCombat) {
                notify(`「${item.name}」本场交战已经用过了`);
                return;
            }
            if (effect.requiresColors !== undefined) {
                const colors = new Set(
                    invested.value.filter((die) => !die.used).map((die) => die.color),
                ).size;
                if (colors < effect.requiresColors) {
                    notify(`需要已投入至少 ${effect.requiresColors} 种颜色的骰子`);
                    return;
                }
            }
            const need = effect.count ?? 1;
            const misses = invested.value.filter((die) => !die.used && die.face === "miss");
            const picked: DieState[] = [];
            for (const die of misses) {
                const sameColor = picked.filter((item) => item.color === die.color).length;
                if (need > 1 && misses.filter((m) => m.color === die.color).length < need) continue;
                if (sameColor >= need) continue;
                picked.push(die);
                if (picked.length >= need) break;
            }
            if (picked.length < need) {
                notify(
                    need > 1
                        ? `激活区没有 ${need} 颗同色的未命中骰子`
                        : "激活区没有未应用的未命中骰子",
                );
                return;
            }
            pushHistory();
            const to = effect.to ?? "hit";
            for (const die of picked) die.face = to;
            itemUses.value = { ...itemUses.value, [item.name]: used + 1 };
            say(
                `「${item.name}」：${picked.length} 个未命中改为${to === "crit" ? "暴击" : "普通命中"}`,
            );
            return;
        }

        // 普通命中 → 暴击（混合基因）
        if (effect?.kind === "convertHit") {
            const used = itemUses.value[item.name] ?? 0;
            if (used >= effect.perCombat) {
                notify(`「${item.name}」本场交战已经用过了`);
                return;
            }
            const die = invested.value.find((item) => !item.used && item.face === "hit");
            if (!die) {
                notify("激活区没有未应用的普通命中骰子");
                return;
            }
            pushHistory();
            die.face = "crit";
            itemUses.value = { ...itemUses.value, [item.name]: used + 1 };
            say(`「${item.name}」：1 个普通命中改为暴击`);
            return;
        }

        pushHistory();
        say(`使用物品「${item.name}」：${item.text}`);
        applyItemEffect(effect, index);
        if (item.once) {
            inventory.value = inventory.value.filter((_, i) => i !== index);
            advanceTask(3);
            // 贝克特：每使用 1 个一次性物品，自动 +2 生命
            if (hero.value.no === 2) healHero(2);
        }
        // 在物品环节用掉一次性物品腾出空间后，自动继续结算
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    /** 击败后立即结算的即时奖励 */
    function applyInstant(effect?: InstantEffect) {
        if (!effect) return;
        if (copyInstantArmed.value) {
            copyInstantArmed.value = false;
            say("复制器：再次获得该即时奖励");
            applyInstant(effect);
        }
        if (effect.kind === "strategy") {
            const before = strategyRate.value;
            strategyBonus.value += effect.amount;
            say(`即时奖励：策略 +${strategyRate.value - before}（${strategyRate.value}/6）`);
            return;
        }
        if (effect.kind === "recoverStat") {
            const before = recoverRate.value;
            recoverBonusStat.value += effect.amount;
            say(`即时奖励：恢复 +${recoverRate.value - before}（${recoverRate.value}/6）`);
            return;
        }
        if (effect.kind === "heal") {
            healHero(effect.amount);
            return;
        }
        if (effect.kind === "healRecover") {
            healHero(effect.heal);
            const dice = spent.value.slice(0, effect.recover);
            if (dice.length) returnToPool(dice, `即时奖励：恢复 ${dice.length} 颗骰子`);
            return;
        }
        if (effect.kind === "recoverAndDiscard") {
            const dice = spent.value.slice(0, effect.amount);
            if (dice.length) returnToPool(dice, `即时奖励：恢复 ${dice.length} 颗骰子`);
            discardNonForcedTop("即时奖励");
            return;
        }
        if (effect.kind === "healAndDiscard") {
            healHero(effect.amount);
            discardNonForcedTop("即时奖励");
            return;
        }
        returnToPool(spent.value.slice(0, effect.amount), `即时奖励：恢复 ${effect.amount} 颗骰子`);
    }

    /** 任务 1「炫耀罢了」：获得 1 个待处理的即时奖励 */
    function takeInstant(id: string) {
        const entry = pendingInstants.value.find((item) => item.uid === id);
        if (!entry) return;
        pushHistory();
        pendingInstants.value = pendingInstants.value.filter((item) => item.uid !== id);
        say(`获得即时奖励（来自「${entry.source}」）`);
        applyInstant(entry.effect);
    }

    /** 任务 1「炫耀罢了」：忽略 1 个待处理的即时奖励（来自不同敌人累计 2 个即完成） */
    function ignoreInstant(id: string) {
        const entry = pendingInstants.value.find((item) => item.uid === id);
        if (!entry) return;
        pushHistory();
        pendingInstants.value = pendingInstants.value.filter((item) => item.uid !== id);
        const fresh = !ignoredInstantCards.value.includes(entry.cardNo);
        if (fresh) ignoredInstantCards.value = [...ignoredInstantCards.value, entry.cardNo];
        say(
            `忽略即时奖励（来自「${entry.source}」）${fresh ? `· 已忽略 ${ignoredInstantCards.value.length}/2` : "· 同一敌人只算一次"}`,
        );
        if (fresh && ignoredInstantCards.value.length >= 2) advanceTask(1);
    }

    /** 每轮开始时触发的持续性物品（云土盾牌） */
    function applyRoundStartItems() {
        for (const item of inventory.value) {
            const effect = item.effect;
            if (effect?.kind !== "roundStartHeal") continue;
            if (hp.value > effect.threshold) continue;
            healHero(effect.amount);
            say(`「${item.name}」：生命 ≤ ${effect.threshold}，+${effect.amount}`);
        }
    }

    /** 击败敌人时触发的持续性物品（屠杀丝线） */
    function applyDefeatItems(level?: 1 | 2) {
        if (!level) return;
        for (const item of inventory.value) {
            const effect = item.effect;
            if (effect?.kind !== "onDefeatHeal" || effect.level !== level) continue;
            healHero(effect.amount);
            say(`「${item.name}」：击败等级 ${level} 敌人 +${effect.amount} 生命`);
        }
    }

    /** 恢复环节结束后的额外恢复（小型地形改造器） */
    function applyRecoverBonus() {
        for (const item of inventory.value) {
            const effect = item.effect;
            if (effect?.kind !== "recoverBonus") continue;
            const picked: DieState[] = [];
            for (let i = 0; i < effect.yellow; i += 1) {
                const die = spent.value.find(
                    (candidate) => candidate.color === "yellow" && !picked.includes(candidate),
                );
                if (die) picked.push(die);
            }
            for (let i = 0; i < effect.green; i += 1) {
                const die = spent.value.find(
                    (candidate) => candidate.color === "green" && !picked.includes(candidate),
                );
                if (die) picked.push(die);
            }
            if (picked.length) returnToPool(picked, `「${item.name}」额外恢复`);
        }
    }

    /** 每次投掷后归还未命中的已投入骰子（焦月政策） */
    function applyReturnMisses() {
        const active = inventory.value.some(
            (item) => item.effect?.kind === "returnMisses",
        );
        if (!active) return;
        const misses = invested.value.filter((die) => !die.used && die.face === "miss");
        if (!misses.length) return;
        const ids = new Set(misses.map((die) => die.id));
        invested.value = invested.value.filter((die) => !ids.has(die.id));
        pool.value = [
            ...pool.value,
            ...misses.map((die) => ({ ...die, face: null, used: false })),
        ];
        say(`焦月政策：归还 ${misses.length} 颗未命中的已投入骰子`);
    }

    /** 太阳镭射：废除骰池里一颗骰子，对目标造成等于该颜色命中面数的伤害 */
    function fireLaser(dieId: string, targetUid: string) {
        if (result.value) return;
        const hasLaser = inventory.value.some((item) => item.effect?.kind === "laser");
        if (!hasLaser) return;
        const die = pool.value.find((item) => item.id === dieId);
        if (!die) return;
        const target = findCard(targetUid);
        if (!target) return;
        if (target.isBoss && bossBlocked()) return;
        const damage = DIE_META[die.color].hits;
        pushHistory();
        pool.value = pool.value.filter((item) => item.id !== dieId);
        target.power = Math.max(0, target.power - damage);
        appliedThisStep.value = [...appliedThisStep.value, die.color];
        if (!target.colors.includes(die.color)) target.colors.push(die.color);
        say(
            `太阳镭射：废除 1 颗${DIE_COLOR_NAME[die.color]}骰，对 ${target.name} 造成 ${damage} 点伤害`,
        );
        if (target.power <= 0 && !target.defeated) defeat(target);
    }

    function healHero(amount: number) {
        if (amount <= 0) return;
        const before = hp.value;
        hp.value = Math.min(6, hp.value + amount);
        say(`生命 +${hp.value - before}（${hp.value}/6）`);
    }

    function returnToPool(dice: DieState[], reason: string) {
        if (!dice.length) {
            say(`${reason}：消耗区没有符合条件的骰子`);
            return;
        }
        const ids = new Set(dice.map((die) => die.id));
        // 骰子可能还在投入区（英雄技能在消耗环节之前结算），两处都要摘掉，否则会多出骰子
        spent.value = spent.value.filter((die) => !ids.has(die.id));
        invested.value = invested.value.filter((die) => !ids.has(die.id));
        pool.value = [
            ...pool.value,
            ...dice.map((die) => ({ ...die, face: null, used: false })),
        ];
        say(`${reason}：${dice.length} 颗骰子回到骰池`);
    }

    /** 自动结算物品效果（没有 effect 的物品按卡面文字人工处理） */
    function applyItemEffect(effect?: ItemEffect, index = -1) {
        if (!effect) return;
        if (effect.kind === "heal") healHero(effect.amount);
        else if (effect.kind === "healPerEnemy") healHero(aliveCards.value.length);
        else if (effect.kind === "setHp") {
            hp.value = Math.min(6, effect.value);
            say(`生命变为 ${hp.value}`);
        } else if (effect.kind === "setRecover") {
            recoverBonusStat.value = effect.value - hero.value.recover;
            say(`恢复变为 ${recoverRate.value}`);
        } else if (effect.kind === "recoverAll") {
            returnToPool([...spent.value], "恢复所有骰子");
        } else if (effect.kind === "recoverColor") {
            returnToPool(
                spent.value.filter((die) => die.color === effect.color),
                `恢复所有${DIE_COLOR_NAME[effect.color]}骰子`,
            );
        } else if (effect.kind === "recoverUpTo") {
            returnToPool(
                spent.value.slice(0, effect.amount),
                `恢复至多 ${effect.amount} 颗骰子`,
            );
        } else if (effect.kind === "bossReveal") {
            if (endgame.value) {
                say("此效果不可在终局中使用");
                return;
            }
            const next = bossDeck.value.shift();
            if (!next) {
                say("头目牌堆已空");
                return;
            }
            bossDeck.value = [...bossDeck.value, next];
            say(`翻开最顶部头目卡「${next.name}」，并放到牌堆底部`);
        } else if (effect.kind === "defeatEnemy") {
            const target = [...aliveCards.value]
                .filter((card) => !card.isBoss)
                .filter((card) => (effect.level ? card.level === effect.level : true))
                .sort((a, b) => a.power - b.power)[0];
            if (!target) {
                say("没有符合条件的敌人");
                return;
            }
            say(`「${target.name}」被直接击败`);
            target.power = 0;
            defeat(target);
        } else if (effect.kind === "poisonInk") {
            const card = piles.value[0]?.[0];
            if (!card) {
                say("牌堆 1 已空");
                return;
            }
            piles.value[0]!.shift();
            say(`剧毒墨水：击败牌堆 1 顶部「${card.name}」`);
            if (card.instantEffect) applyInstant(card.instantEffect);
            if (card.item) {
                if (inventory.value.length < inventoryCap.value) {
                    inventory.value = [...inventory.value, card.item];
                    say(`取得物品「${card.item.name}」`);
                } else {
                    pendingItems.value = [...pendingItems.value, card.item];
                }
            }
        } else if (effect.kind === "copyInstant") {
            say("复制器：下次获得即时奖励时会再获得一次");
            copyInstantArmed.value = true;
        } else if (effect.kind === "combatHitBonus") {
            // 在结算的物品环节用掉时，从下一轮开始生效
            combatHitBonus.value = {
                color: effect.color,
                damage: effect.damage,
                round: phase.value === "settle" ? round.value + 1 : round.value,
            };
            say(`本场交战${DIE_COLOR_NAME[effect.color]}命中造成 ${effect.damage} 点伤害`);
        } else if (effect.kind === "reducePicks") {
            const before = pendingPicks.value;
            pendingPicks.value = Math.max(1, before - effect.amount);
            say(
                before > pendingPicks.value
                    ? `月球凋零：本轮还需激活的敌人 -${before - pendingPicks.value}（现在 ${pendingPicks.value} 名）`
                    : `月球凋零：本轮已经只需激活 ${before} 名，无法再减少`,
            );
        } else if (effect.kind === "rollSpentHits") {
            // 太空寿司：投掷所有已消耗骰子，命中的收回骰池
            if (!spent.value.length) {
                say("消耗区没有骰子");
                return;
            }
            const recovered: DieState[] = [];
            for (const die of [...spent.value]) {
                const faces = DIE_FACES[die.color];
                const face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                if (damageOf(face) > 0) recovered.push(die);
            }
            if (recovered.length) {
                const ids = new Set(recovered.map((die) => die.id));
                spent.value = spent.value.filter((die) => !ids.has(die.id));
                pool.value = [...pool.value, ...recovered.map((die) => ({ ...die, face: null, used: false }))];
            }
            say(`太空寿司：投掷 ${recovered.length === 0 ? "全部" : ""}已消耗骰子，恢复 ${recovered.length} 颗`);
        } else if (effect.kind === "setEnemyLife") {
            pendingItemTarget.value = { index, kind: "setLife" };
        } else if (effect.kind === "ignoreEnemy") {
            pendingItemTarget.value = { index, kind: "ignoreEnemy" };
        } else if (effect.kind === "keepHits") {
            say("吐真剂：掷骰时会保留已有的命中结果");
        }
    }

    function discardItem(index: number) {
        const item = inventory.value[index];
        if (!item) return;
        pushHistory();
        inventory.value = inventory.value.filter((_, i) => i !== index);
        say(`弃置物品「${item.name}」`);
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    /** 结算第 5 步：收下 1 个待收物品（库存满了要先腾位置） */
    function takePendingItem(index: number) {
        const item = pendingItems.value[index];
        if (!item) return;
        if (inventory.value.length >= inventoryCap.value) {
            notify("库存已满：先使用或丢弃一件物品，再收下这件");
            return;
        }
        pushHistory();
        inventory.value = [...inventory.value, item];
        pendingItems.value = pendingItems.value.filter((_, i) => i !== index);
        say(`收下物品「${item.name}」`);
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    /** 结算第 5 步：一次收下全部待收物品（放得下才行） */
    function takeAllPendingItems() {
        if (!pendingItems.value.length) return;
        if (inventory.value.length + pendingItems.value.length > inventoryCap.value) {
            notify("库存空间不足，无法全部收下");
            return;
        }
        pushHistory();
        const names = pendingItems.value.map((item) => item.name).join("、");
        inventory.value = [...inventory.value, ...pendingItems.value];
        pendingItems.value = [];
        say(`收下全部物品：${names}`);
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    /** 结算第 5 步：放弃全部待收物品 */
    function discardAllPendingItems() {
        if (!pendingItems.value.length) return;
        pushHistory();
        const names = pendingItems.value.map((item) => item.name).join("、");
        pendingItems.value = [];
        say(`放弃物品奖励：${names}`);
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    /** 丢弃「还没收进库存」的物品（结算第 5 步的待收物品） */
    function discardPendingItem(index: number) {
        const item = pendingItems.value[index];
        if (!item) return;
        pushHistory();
        pendingItems.value = pendingItems.value.filter((_, i) => i !== index);
        say(`放弃待收物品「${item.name}」`);
        if (phase.value === "settle" && settleStep.value === 5) runSettlement();
    }

    /* ---------- 任务 ---------- */
    /** 当前任务（最左侧还未完成 / 放弃的那张） */
    const currentTask = computed<TaskState | null>(
        () => tasks.value.find((task) => task.status === "todo") ?? null,
    );

    /**
     * 推进某个任务的自动进度。只有「当前任务」能被满足（规则：必须按从左到右的顺序完成），
     * 达标后自动标记完成并切到下一张。
     */
    function advanceTask(no: number, amount = 1) {
        const task = tasks.value.find((item) => item.no === no);
        if (!task || task.status !== "todo" || !task.goal) return;
        if (currentTask.value !== task) return;
        const before = taskProgress.value[no] ?? 0;
        const next = Math.min(task.goal, before + amount);
        if (next === before) return;
        taskProgress.value = { ...taskProgress.value, [no]: next };
        if (next < task.goal) {
            say(`任务「${task.name}」进度 ${next}/${task.goal}`);
            return;
        }
        task.status = "done";
        say(`完成任务「${task.name}」（${next}/${task.goal}）`);
        notify(`任务「${task.name}」完成`);
        // 任务 10 的标记随任务结束一起解除
        if (task.no === 10) markedPile.value = null;
        const nextTask = currentTask.value;
        if (nextTask) say(`当前任务：${nextTask.name}`);
    }

    /** 任务进度文案，例如 2/6；无自动目标时返回空串 */
    function taskProgressText(task: TaskState) {
        if (!task.goal) return "";
        return `${taskProgress.value[task.no] ?? 0}/${task.goal}`;
    }

    function completeTask() {
        const current = currentTask.value;
        if (!current) return;
        pushHistory();
        current.status = "done";
        say(`完成任务「${current.name}」（手动）`);
    }

    function abandonTask() {
        const current = currentTask.value;
        if (!current) return;
        pushHistory();
        current.status = "abandoned";
        if (current.no === 10) markedPile.value = null;
        say(`放弃任务「${current.name}」`);
    }

    /* ---------- 终局 ---------- */
    function enterEndgame() {
        if (endgame.value) return;
        pushHistory();
        endgame.value = true;
        const picked = bossDeck.value[0] ?? null;
        if (!picked) {
            finish("lose");
            return;
        }
        boss.value = picked;
        const bossCard: ActiveCard = {
            uid: uid("boss"),
            no: picked.no,
            name: picked.name,
            power: picked.power,
            maxPower: picked.power,
            counter: picked.counter,
            isBoss: true,
            isMinion: false,
            defeated: false,
            forced: false,
            colors: [],
            applied: 0,
        };
        active.value = [bossCard, ...active.value];
        activatedThisRound.value = 0;
        pendingPicks.value = picked.skulls + unfinishedTasks.value;
        phase.value = "activate";
        say(`终局：头目「${picked.name}」登场`);
        if (pendingPicks.value > 0) {
            say(
                `还需激活 ${picked.skulls} 名仆从${unfinishedTasks.value
                    ? ` + ${unfinishedTasks.value} 名未完成任务带来的额外敌人`
                    : ""
                }`,
            );
            notify(`终局：还需激活 ${pendingPicks.value} 名敌人`);
            autoSkipExtraActivation();
        } else {
            startStrategy();
        }
    }

    /* ---------- 收尾 ---------- */
    function finish(outcome: "win" | "lose") {
        if (result.value) return;
        result.value = outcome;
        phase.value = "over";
        say(outcome === "win" ? "击败头目，胜利！" : "生命低于 1，失败");
        // 回放中只还原胜负画面与日志，不写记录、不改难度等级
        if (replayMode.value) {
            const played = level.value;
            const next = Math.max(
                1,
                Math.min(MAX_STRONG_LEVEL, played + (outcome === "win" ? 1 : -1)),
            );
            if (next !== played) {
                say(
                    `难度等级：${played}「${getStrongLevel(played).title}」→ ${next}「${getStrongLevel(next).title}」`,
                );
            }
            return;
        }
        // 难度等级：赢一局升一级、输一局降一级（1~6），并跨对局保留
        const playedLevel = level.value;
        const replayData = exportReplay(playedLevel);
        const nextLevel = Math.max(
            1,
            Math.min(MAX_STRONG_LEVEL, playedLevel + (outcome === "win" ? 1 : -1)),
        );
        if (nextLevel !== playedLevel) {
            level.value = nextLevel;
            levelStore.set(nextLevel);
            say(
                `难度等级：${playedLevel}「${getStrongLevel(playedLevel).title}」→ ${nextLevel}「${getStrongLevel(nextLevel).title}」`,
            );
        } else {
            levelStore.set(playedLevel);
        }
        clearSave();
        useStrongRecord().add({
            time: Date.now(),
            hero: hero.value.name,
            boss: boss.value?.name ?? "未揭开",
            rounds: round.value,
            hpLeft: Math.max(0, hp.value),
            win: outcome === "win",
            task: tasks.value[0]?.name,
            kills: kills.value,
            level: playedLevel,
            replayV2: replayData ?? undefined,
        });
    }

    function undo() {
        const previous = history.value.pop();
        historyActionCounts.pop();
        if (!previous) return;
        restore(previous);
    }

    function quit() {
        finish("lose");
    }


    /* ---------- 回放接口 ---------- */
    function startNewGame(pick?: { hero?: number; level?: number }) {
        cancelReplayRolls();
        resetRandomEnv();
        activeEntry = null;
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        liveActions = [];
        historyActionCounts = [];
        liveStartRand = [];
        liveStartRand = [];
        setStrongRandomSource(null);
        setStrongRandomSink((value) => {
            liveStartRand.push(value);
        });
        try {
            newGame(pick);
        } finally {
            setStrongRandomSink(null);
        }
        replayAvailable = true;
        liveHeroNo = heroNo.value;
        liveLevel = level.value;
    }

    function undoAction() {
        if (replayMode.value) return;
        if (!history.value.length) return;
        const target = historyActionCounts[historyActionCounts.length - 1];
        undo();
        resetRandomEnv();
        activeEntry = null;
        if (typeof target === "number") {
            liveActions = liveActions.slice(0, target);
        }
        // 被撤销动作的骰盘记录不需要保留，后续动作继续追加即可
    }

    function exportReplay(levelOverride?: number): StrongReplayV2 | null {
        if (!replayAvailable) return null;
        return {
            version: 1,
            hero: liveHeroNo,
            level: levelOverride ?? liveLevel,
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

    async function rebuildReplay(replay: StrongReplayV2): Promise<boolean> {
        if (!replay || replay.version !== 1) return false;
        cancelReplayRolls();
        resetRandomEnv();
        activeEntry = null;
        replayMode.value = true;
        applyingFrame = true;
        replayFrames.value = [];
        replayIndex.value = 0;
        const frames: StrongReplayFrame[] = [];
        try {
            replayCtx = { rand: [...(replay.startRand ?? [])], rolls: [] };
            setStrongRandomSink(null);
            setStrongRandomSource(() => {
                const value = replayCtx?.rand.shift();
                return value === undefined ? 0.5 : value;
            });
            newGame({ hero: replay.hero, level: replay.level });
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
            activeEntry = null;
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
    function applyReplayFrame(frame: StrongReplayFrame) {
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
        history.value = [];
        historyActionCounts = [];
        result.value = null;
        phase.value = "setup";
        hp.value = 0;
        round.value = 0;
        active.value = [];
        piles.value = [[], [], []];
        bossDeck.value = [];
        boss.value = null;
        pool.value = [];
        invested.value = [];
        spent.value = [];
        inventory.value = [];
        pendingItems.value = [];
        pendingInstants.value = [];
        tasks.value = [];
        taskNos.value = [];
        draftTasks.value = [];
        draftKeep.value = [];
        log.value = [];
        notice.value = null;
        endgame.value = false;
        cleanupPending.value = false;
        pendingItemTarget.value = null;
        pendingReturnColor.value = null;
        pendingReturnCrit.value = null;
    }

    function exitReplay() {
        resetRandomEnv();
        activeEntry = null;
        replayFrames.value = [];
        replayIndex.value = 0;
        replayMode.value = false;
        const heroBefore = liveHeroNo;
        resetToSetup();
        // 恢复被回放重建改写的设置项（难度等级以跨对局存档为准）
        level.value = levelStore.level;
        if (heroBefore) heroNo.value = heroBefore;
    }

    const actionFns = {
        toggleSetupTask,
        setSetupMode,
        toggleSetupDie,
        confirmSetupCost,
        beginGame,
        activateFrom,
        toggleInvest,
        rollInvested,
        applyDie,
        applyDice,
        toSettlement,
        settleNext,
        recoverPick,
        cleanupDiscard,
        endCleanupEarly,
        consumeCrit,
        markPile,
        takeInstant,
        ignoreInstant,
        chooseReturnColor,
        confirmReturnCrit,
        resolveItemTarget,
        cancelItemTarget,
        useItem,
        fireLaser,
        discardItem,
        discardPendingItem,
        takePendingItem,
        takeAllPendingItems,
        discardAllPendingItems,
        completeTask,
        abandonTask,
        enterEndgame,
        quit,
    };
    const rawApi: Record<string, (...args: any[]) => any> = actionFns;
    const actions = wrapAll(actionFns);

    return {
        heroNo,
        taskCount,
        taskNos,
        level,
        levelInfo,
        draftTasks,
        draftKeep,
        setupMode,
        setupDone,
        setupPicked,
        setupCostNeeded,
        setupCostLeft,
        setupPickSize,
        setupReady,
        hero,
        boss,
        tasks,
        currentTask,
        taskProgress,
        taskProgressText,
        hp,
        round,
        phase,
        settleStep,
        throwsUsed,
        throwsLeft,
        recoveredThisStep,
        endgame,
        pendingPicks,
        activatedThisRound,
        forcedTops,
        cleanupPending,
        pendingReturnColor,
        pendingReturnCrit,
        pendingItemTarget,
        itemTargetCards,
        pendingInstants,
        ignoredInstantCards,
        cleanupPicked,
        cleanupQuota,
        cleanupCandidates,
        markedPile,
        piles,
        pileTops,
        bossDeck,
        active,
        aliveCards,
        pool,
        invested,
        spent,
        inventory,
        inventoryCap,
        strategyRate,
        recoverRate,
        pendingItems,
        kills,
        log,
        result,
        notice,
        running,
        canUndo,
        anyPileEmpty,
        allPilesEmpty,
        unfinishedTasks,
        rules,
        canActivatePile,
        canInvest,
        commitBlocked,
        applyBlocked,
        canApply,
        bossBlocked,
        newGame: startNewGame,
        undo: undoAction,
        savedInfo,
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
    };
});

// 改动 store 时热更新会替换动作，避免页面继续用旧实例（例如新增的 recoverPick 找不到）
if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useStrongGame, import.meta.hot));
}
