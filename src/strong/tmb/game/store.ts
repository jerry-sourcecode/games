import { computed, markRaw, ref, shallowRef, watch } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import { createPool, damageOf, DIE_FACES, shuffle } from "../../core/dice";
import type { DieColor, DieState, Phase, SettleStep } from "../../core/types";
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
    DICTATORS,
    DICTATOR_ENCOUNTERS,
    ENEMIES_1PT,
    ENEMIES_5PT,
    buildEncounterDeck,
    findEnemy,
    findTentacle,
    getDictator,
    getHero,
    type TmbDictator,
    type TmbEncounter,
    type TmbEnemy,
    type TmbHero,
} from "../data/cards";
import { useTmbRecord } from "../data/record";
import {
    TMB_ITEM_EFFECTS,
    TMB_BACKUP_EXPANSION,
    itemNameOf,
    type TmbItemEffect,
} from "../data/itemEffects";

/** 激活区里的一张卡（普通敌人或独裁者） */
export interface TmbCard {
    uid: string;
    no: number;
    name: string;
    pt: 1 | 5;
    life: number;
    maxLife: number;
    damage: number;
    type: string;
    effect?: string;
    reward?: string;
    /** 奖励是物品（【持续】/【一次性】）而不是【即时】奖励 */
    item?: boolean;
    isDictator: boolean;
    /** 藤壶终局里翻面的触手 */
    tentacle?: boolean;
    /** 时间跳跃：本场交战忽略这名敌人的【特殊】/【后续】 */
    ignoreEffect?: boolean;
    /** 海藻飘带 / 乌木之魂：只在后续效果环节忽略这名敌人的【后续】 */
    ignoreFollowup?: boolean;
    /** 已应用到这张卡上的骰子 id（长剑可以收回其中 1 颗） */
    appliedDice?: string[];
    /** 卡面原始数值（群体加成会临时改动 damage / maxLife） */
    baseDamage?: number;
    baseLife?: number;
    defeated: boolean;
    colors: DieColor[];
    applied: number;
}

/** 库存里的东西：奖励或未解锁的解锁遭遇 */
export interface TmbItem {
    uid: string;
    kind: "reward" | "unlock";
    name: string;
    text: string;
    /** 纳格特留存的【即时】奖励文本（使用时按即时奖励结算） */
    instant?: string;
    /** 解锁遭遇的卡牌编号（用于取卡面图） */
    no?: number;
    /** 解锁遭遇需要的骰子数 */
    need?: number;
    /** 解锁遭遇的骰槽颜色（按卡面顺序，可重复） */
    slotColors?: DieColor[];
    placed: DieColor[];
    unlocked?: boolean;
    /** 机械化效果（未列出的物品按卡面手动结算） */
    effect?: TmbItemEffect;
}

export interface BackupSlot {
    /** null = 扩展出来的通用骰槽，任何颜色都能放 */
    color: DieColor | null;
    dice: DieState[];
}

/** 需要玩家自己选择的【即时】奖励 */
export interface PendingReward {
    uid: string;
    source: string;
    text: string;
    /** stat = 二选一属性；backup = 挑骰子放备用计划；scout = 自己选侦查哪堆；instant = 蒸汽机器人取舍；keep = 纳格特留存为物品 */
    mode: "stat" | "backup" | "scout" | "instant" | "keep";
    options?: { key: "strategy" | "recover"; amount: number }[];
    from?: "spent" | "abolished";
    limit?: number;
}

/** 战斗序列来源的中文名 */
const PILE_LABEL = {
    one: "1Pt 原堆",
    five: "5Pt 原堆",
    scoutedOne: "侦查后 1Pt",
    scoutedFive: "侦查后 5Pt",
} as const;

let uidSeed = 0; function uid(prefix: string) {
    uidSeed += 1;
    return `${prefix}-${uidSeed}`;
}

/** 属性骰范围 1~6：生命的上限是 6，不随英雄初始值封顶 */
export const HP_CAP = 6;

/** 骸骨险境的对局存档 key（本地与云存档共用） */
export const TMB_SAVE_KEY = "strong:tmb:save";

export const SETTLE_LABEL: Record<SettleStep, string> = {
    1: "承受伤害",
    2: "后续效果",
    3: "消耗骰子",
    4: "恢复骰子",
    5: "获得物品奖励",
    6: "清理",
};

const COLOR_CN: Record<DieColor, string> = {
    yellow: "黄",
    green: "绿",
    blue: "蓝",
    purple: "紫",
    red: "红",
};

/** 存档快照（纯数据，方便 JSON 落盘） */
export interface TmbSnapshot {
    heroNo: number;
    dictatorNo: number;
    enhanced: boolean;
    bonusStrategy?: number;
    bonusRecover?: number;
    day: number;
    hp: number;
    phase: Phase;
    settleStep: SettleStep;
    throwsUsed: number;
    recoveredThisStep: number;
    appliedThisStep: DieColor[];
    endgame: boolean;
    restPending: boolean;
    battleTarget: number;
    combatNo: number;
    bannedColors: DieColor[];
    banFirstCombat?: boolean;
    one: TmbEnemy[];
    five: TmbEnemy[];
    encounters: TmbEncounter[];
    active: TmbCard[];
    pool: DieState[];
    invested: DieState[];
    spent: DieState[];
    inventory: TmbItem[];
    backup: BackupSlot[];
    pendingEncounter: TmbEncounter | null;
    lastEncounter?: TmbEncounter | null;
    pendingScout?: TmbEncounter | null;
    pendingDart?: boolean;
    pendingAttr?: { reason: string; amount: number; remaining: number; allowItem: boolean } | null;
    investCap?: number | null;
    /** 达兹特「影袭者」：等待选择「战斗序列 +1」或「敌人 Pt -1」 */
    pendingShadow?: boolean;
    /** 影袭者带来的战斗序列修正（开战时生效后清零） */
    battlePtMod?: number;
    /** 待玩家选择的【即时】奖励 */
    pendingRewards?: PendingReward[];
    /** 备用计划的三种等待选择 */
    pendingBackupSlot?: boolean;
    pendingIgnoreTarget?: boolean;
    pendingBackupSword?: boolean;
    pendingSwap?: boolean;
    pendingItemTarget?:
    | { itemUid: string; kind: "defeat" | "ignore" | "finishOff" | "ignoreFollowup" }
    | { itemUid: string; kind: "recoverColor" | "toBackup" | "transfer" }
    | null;
    shieldArmed?: boolean;
    copyInstantArmed?: boolean;
    extraScouts?: number;
    level?: number;
    battleKills?: number;
    scouted?: { one: TmbEnemy[]; five: TmbEnemy[]; encounter: TmbEncounter[] };
    pendingDraw?: {
        total: number;
        need: number;
        extraFive: number;
        extraOne: number;
        picked: TmbCard[];
        sources: ("one" | "five" | "scoutedOne" | "scoutedFive")[];
    } | null;
    oxidizerPicks?: number;
    oxidizerSkills?: string[];
    /** 小型盔甲：待玩家决定抵扣方式的【生命】损失 */
    pendingHpLoss?: { reason: string; amount: number }[];
    /** 已弃置的独裁者遭遇 */
    discardedEncounters?: { no: number; name: string }[];
    /** 辛德：正在选「数值 -1」的骰子 */
    xindeDie?: string | null;
    /** 后续环节是否已经询问过「忽略【后续】」物品 */
    followupOffered?: boolean;
    /** 山寨乌木制品：待使用的一次免费侦查 */
    pendingFreeScout?: boolean;
    abolished?: DieState[];
    kills: number;
    dictatorEncounters: number;
    log: string[];
    result: "win" | "lose" | null;
}

/** 回放中的一步：动作名、参数、展示文案、随机数与骰盘落点 */
export interface TmbReplayAction {
    fn: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    args: any[];
    label: string;
    rand: number[];
    rolls: (number[] | null)[];
}

/** 骸骨险境回放数据（存进战绩记录） */
export interface TmbReplayV2 {
    version: 1;
    hero: number;
    dictator: number;
    level: number;
    startRand: number[];
    actions: TmbReplayAction[];
}

export interface TmbReplayFrame {
    label: string;
    state: TmbSnapshot;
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

export const useTmbGame = defineStore("tmbGame", () => {
    /* ---------- 设置 ---------- */
    const heroNo = ref(1);
    const dictatorNo = ref(1);
    const hero = computed<TmbHero>(() => getHero(heroNo.value));
    const dictator = computed<TmbDictator>(() => getDictator(dictatorNo.value));
    /** 是否已翻到强化天赋面 */
    const enhanced = ref(false);
    /** 卡面效果造成的属性修正（【策略】/【恢复】） */
    const bonusStrategy = ref(0);
    const bonusRecover = ref(0);

    const strategyRate = computed(() => {
        const base = hero.value.strategy + (enhanced.value ? 1 : 0) + bonusStrategy.value;
        return Math.max(1, Math.min(6, base));
    });
    const recoverRate = computed(() => {
        const base = hero.value.recover + (enhanced.value ? 1 : 0) + bonusRecover.value;
        return Math.max(1, Math.min(6, base));
    });
    /** 猎宝者（纳格特强化面）让库存 +2 */
    const inventoryCap = computed(
        () => strategyRate.value + (enhanced.value && hero.value.no === 4 ? 2 : 0),
    );

    /* ---------- 对局 ---------- */
    const day = ref(1);
    const hp = ref(0);
    const phase = ref<Phase>("setup");
    const settleStep = ref<SettleStep>(1);
    const throwsUsed = ref(0);
    const recoveredThisStep = ref(0);
    const appliedThisStep = ref<DieColor[]>([]);
    const endgame = ref(false);
    /** 本场战斗需要凑出的 Pt（= 当天天数 + 遭遇修正） */
    const battleTarget = ref(0);
    /** 本次战斗第几场交战 */
    const combatNo = ref(0);
    /** 敌人全灭、等待选择休息 / 侦查 */
    const restPending = ref(false);
    /** 本场战斗禁止投入的颜色（独裁者遭遇） */
    const bannedColors = ref<DieColor[]>([]);
    /** 禁投只作用于本场战斗的首场交战（传奇半身人） */
    const banFirstCombat = ref(false);
    /** 正在结算的遭遇（莫尔诺需要玩家二选一） */
    const pendingEncounter = ref<TmbEncounter | null>(null);
    /** 最近抽到 / 侦查弃置的遭遇，用于在牌堆上方展示卡图 */
    const lastEncounter = ref<TmbEncounter | null>(null);
    /** 侦查莫尔诺遭遇后待结算的惩罚 */
    const pendingScout = ref<TmbEncounter | null>(null);
    /** 危险的飞镖：等待玩家选择投入几颗骰子 */
    const pendingDart = ref(false);
    /** 已废除的骰子（离开本局，不参与恢复） */
    const abolished = ref<DieState[]>([]);
    /** 「和大恶棍说拜拜」选中的敌人：消耗环节废除应用于它的命中 */
    const noCritTargetUid = ref<string | null>(null);
    /** 等待玩家选择要减少的属性（辛德、藤壶等「任意一种属性」效果） */
    const pendingAttr = ref<{
        reason: string;
        amount: number;
        remaining: number;
        allowItem: boolean;
    } | null>(null);
    /** 本场交战的投入上限（尼姆投出未命中时 = 【策略】） */
    const investCap = ref<number | null>(null);

    const one = ref<TmbEnemy[]>([]);
    const five = ref<TmbEnemy[]>([]);
    const encounters = ref<TmbEncounter[]>([]);
    const active = ref<TmbCard[]>([]);
    const pool = ref<DieState[]>([]);
    const invested = ref<DieState[]>([]);
    const spent = ref<DieState[]>([]);
    const inventory = ref<TmbItem[]>([]);
    /** 备用计划的 4 个骰槽 */
    const backup = ref<BackupSlot[]>([]);
    /** 达兹特「影袭者」：等待选择战斗序列修正 */
    const pendingShadow = ref(false);
    /** 影袭者给出的战斗序列修正（开战时用掉后清零） */
    const battlePtMod = ref(0);
    /** 待玩家选择的【即时】奖励 */
    const pendingRewards = ref<PendingReward[]>([]);
    /** 帕奇斯「E 细胞」：多个骰槽可选，先让玩家挑颜色 */
    const pendingBackupSlot = ref(false);
    /** 费格姆特「时间跳跃」：交战开始时挑 1 名敌人忽略效果 */
    const pendingIgnoreTarget = ref(false);
    /** 纳格特「长剑」：挑 1 颗已击败敌人身上的骰子取消应用 */
    const pendingBackupSword = ref(false);
    /** 寻宝者「抓取」：与牌堆顶互换的等待状态 */
    const pendingSwap = ref(false);
    /** 物品效果需要选目标 / 选骰子的等待状态 */
    const pendingItemTarget = ref<
        | { itemUid: string; kind: "defeat" | "ignore" | "finishOff" | "ignoreFollowup" }
        | { itemUid: string; kind: "recoverColor" | "toBackup" | "transfer" }
        | null
    >(null);

    const kills = ref(0);
    /** 已完成的独裁者遭遇数 */
    const dictatorEncounters = ref(0);
    /** 小型盔甲：把「将要减少的生命」挂起，等玩家决定用哪种属性抵扣 */
    const pendingHpLoss = ref<{ reason: string; amount: number }[]>([]);
    /** 已弃置的独裁者遭遇（「制图师的噩梦」要用） */
    const discardedEncounters = ref<{ no: number; name: string }[]>([]);
    /** 辛德：正在选择「骰子数值 -1」的骰子 */
    const xindeDie = ref<string | null>(null);
    /** 后续环节：是否已经给过「忽略【后续】」物品的机会 */
    const followupOffered = ref(false);
    /** 莫尔诺「山寨乌木制品」：弃置物品后得到的一次免费侦查 */
    const pendingFreeScout = ref(false);
    const log = ref<string[]>([]);
    const result = ref<"win" | "lose" | null>(null);
    const notice = ref<{ id: number; text: string } | null>(null);

    /* ---------- 派生 ---------- */
    const throwsLeft = computed(() => Math.max(0, strategyRate.value - throwsUsed.value));
    const aliveCards = computed(() => active.value.filter((card) => !card.defeated));
    const pileTops = computed(() => ({
        one: one.value[0] ?? null,
        five: five.value[0] ?? null,
        encounter: encounters.value[0] ?? null,
    }));
    /** 还有没有遭遇牌可抽（原堆或侦查后堆） */
    const hasEncounters = computed(
        () => encounters.value.length + scouted.value.encounter.length > 0,
    );
    const endgameDue = computed(() => day.value >= dictator.value.minDays);
    const backupCharged = computed(() =>
        backup.value.reduce((sum, slot) => sum + slot.dice.length, 0),
    );
    const canFlip = computed(
        () =>
            !enhanced.value &&
            backup.value
                .slice(0, hero.value.slots.length)
                .every((slot) => slot.dice.length > 0),
    );
    /** 备用计划扩展：库存里的扩展物品 + 小型观测镜带来的额外通用骰槽数 */
    const backupExtraSlots = computed(() =>
        inventory.value.reduce(
            (sum, item) =>
                sum +
                (TMB_BACKUP_EXPANSION[item.name] ?? 0) +
                (item.kind === "unlock" && item.no === 12 && item.unlocked ? 1 : 0),
            0,
        ),
    );
    /** 持续型物品的减伤（巨魔佳酿） */
    const damageReduction = computed(() =>
        inventory.value.reduce((sum, item) => {
            const effect = item.effect;
            return effect?.kind === "damageReduce" ? sum + effect.amount : sum;
        }, 0),
    );
    /** 强化盾牌：本场交战免伤是否已启用 */
    const shieldArmed = ref(false);
    /** 高级鱼竿：本次清理还能额外侦查几次 */
    const extraScouts = ref(0);
    /** 难度等级 1~5（影响遭遇牌堆里保留的独裁者遭遇数） */
    const level = ref(1);
    /** 氧化终局：需要选择的技能数 */
    const oxidizerPicks = ref(0);
    /** 氧化终局：已选择的技能 */
    const oxidizerSkills = ref<string[]>([]);
    /** 电掣：本应用环节已应用于氧化的骰子数 */
    const oxidizerAppliedThisStep = ref(0);
    /** 本场战斗已击败的敌人数（胆怯的食土者要看是不是首杀） */
    const battleKills = ref(0);
    /** 侦查后堆：被侦查的牌移到各自的「侦查后」堆顶 */
    const scouted = ref<{ one: TmbEnemy[]; five: TmbEnemy[]; encounter: TmbEncounter[] }>({
        one: [],
        five: [],
        encounter: [],
    });
    /** 战斗序列：等待玩家逐张选择从哪个牌堆取敌人 */
    const pendingDraw = ref<{
        total: number;
        need: number;
        extraFive: number;
        extraOne: number;
        picked: TmbCard[];
        /** 每张已取卡来自哪一堆（取消时放回去） */
        sources: ("one" | "five" | "scoutedOne" | "scoutedFive")[];
    } | null>(null);
    /** 故障机械：下一个即时奖励再获得一次 */
    const copyInstantArmed = ref(false);
    const unlockCards = computed(() =>
        inventory.value.filter((item) => item.kind === "unlock"),
    );
    /** 小型盔甲（解锁遭遇 9）：生命损失可以改用属性抵扣 */
    const armorUnlocked = computed(() =>
        unlockCards.value.some((item) => item.no === 9 && item.unlocked),
    );
    const rewards = computed(() => inventory.value.filter((item) => item.kind === "reward"));
    /** 激活区里仍存活的触手 */
    const aliveTentacles = computed(() => aliveCards.value.filter((card) => card.tentacle));
    const tentacleAlive = (no: number) => aliveTentacles.value.some((card) => card.no === no);
    /** 敌人里是否有指定名字的存活者（用于卡面效果） */
    const enemyAlive = (name: string) => aliveCards.value.some((card) => card.name === name);
    /** 同上，但被「时间跳跃」忽略的敌人不算 */
    const specialActive = (name: string) =>
        aliveCards.value.some((card) => card.name === name && !card.ignoreEffect);

    function say(text: string) {
        log.value = [...log.value, text];
    }

    let noticeSeed = 0;
    function notify(text: string) {
        if (replayMode.value) return;
        noticeSeed += 1;
        notice.value = { id: noticeSeed, text };
    }

    /* ---------- 回放 ---------- */
    const replayMode = ref(false);
    const replayIndex = ref(0);
    const replayFrames = shallowRef<TmbReplayFrame[]>([]);
    let liveStartRand: number[] = [];
    let liveActions: TmbReplayAction[] = [];
    let replayAvailable = false;
    let liveHeroNo = 1;
    let liveDictatorNo = 1;
    let liveLevel = 1;
    let recCtx: { rand: number[]; rolls: (number[] | null)[] } | null = null;
    let replayCtx: { rand: number[]; rolls: (number[] | null)[] } | null = null;
    /** 正在重建的那一帧里掷出的骰子 */
    let replayFrameRolls: ReplayDiceRoll[] = [];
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
            return die ? `${COLOR_CN[die.color]}骰` : "骰子";
        };
        const cardName = (uid: unknown) =>
            active.value.find((card) => card.uid === uid)?.name ?? "敌人";
        const itemName = (uid: unknown) =>
            inventory.value.find((item) => item.uid === uid)?.name ?? "物品";
        switch (name) {
            case "drawEncounter":
                return args[0] ? "从侦查堆抽遭遇" : "抽遭遇卡";
            case "chooseMorno":
                return `莫尔诺：选择选项 ${Number(args[0])}`;
            case "startBattle":
                return `开始战斗序列（目标 ${battleTarget.value || day.value} Pt）`;
            case "drawBattleCard":
                return `挑选敌人（${String(args[0])}）`;
            case "autoDrawRest":
                return "自动补足剩余敌人";
            case "cancelDraw":
                return "取消战斗序列";
            case "finishDraw":
                return "确认战斗序列";
            case "swapWithPile":
                return `与牌堆顶互换：${cardName(args[0])}`;
            case "skipSwap":
                return "不互换敌人";
            case "payHpLoss":
                return `承受属性损失（${String(args[0])}）`;
            case "toggleInvest":
                return pool.value.some((die) => die.id === args[0])
                    ? `投入${dieName(args[0])}`
                    : `撤回${dieName(args[0])}`;
            case "rollInvested":
                return `投掷骰子（第 ${throwsUsed.value + 1} 次）`;
            case "applyDice":
                return `应用骰子 → ${cardName(args[1])}`;
            case "chargeBackup":
                return `备用计划：充能${dieName(args[1])}`;
            case "flipHero":
                return "翻面英雄";
            case "useBackup":
                return "使用备用计划骰";
            case "useItem":
                return `使用物品「${itemName(args[0])}」`;
            case "discardItem":
                return `弃置物品「${itemName(args[0])}」`;
            case "resolveItemTarget":
                return `物品目标 → ${cardName(args[0])}`;
            case "resolveItemColor":
                return `物品选择颜色：${COLOR_CN[args[0] as DieColor] ?? "?"}`;
            case "resolveItemBackup":
                return `物品选择骰子：${dieName(args[0])}`;
            case "cancelItemTarget":
                return "取消物品选择";
            case "chooseShadow":
                return `影袭者：${args[0] === "plus" ? "战斗序列 +1" : "敌人 Pt -1"}`;
            case "chooseIgnoreEffect":
                return `忽略效果：${cardName(args[0])}`;
            case "skipIgnoreEffect":
                return "不忽略效果";
            case "useSword":
                return `使用剑：${dieName(args[0])}`;
            case "gainRewardInstant":
                return "获得即时奖励";
            case "keepRewardAsItem":
                return "把奖励保留为物品";
            case "steamRobot":
                return "蒸汽机器人";
            case "gainRewardStat":
                return `奖励属性：${String(args[1])}`;
            case "gainRewardBackup":
                return "奖励：备用计划充能";
            case "scoutReward":
                return `奖励：侦查（${String(args[1])}）`;
            case "dropReward":
                return "放弃奖励";
            case "claimUnlock":
                return `领取解锁卡「${String(args[0])}」`;
            case "toSettlement":
                return "进入结算阶段";
            case "recoverPick":
                return `恢复${dieName(args[0])}`;
            case "settleNext":
                return "结算：继续下一步";
            case "rest":
                return "休息";
            case "scout":
                return `侦查（${String(args[0])}）`;
            case "nextDay":
                return `进入第 ${day.value + 1} 天`;
            case "resolveScout":
                return `结算侦查惩罚（${String(args[0])}）`;
            case "throwDarts":
                return `飞镖：投入 ${Number(args[0])} 颗骰子`;
            case "chooseAttrLoss":
                return `选择属性损失：${String(args[0])}`;
            case "chooseItemLoss":
                return "选择损失物品";
            case "pickOxidizerSkill":
                return `氧化技能：${String(args[0])}`;
            case "useStaff":
                return `法杖：${COLOR_CN[args[0] as DieColor] ?? "?"}骰`;
            case "xindePick":
                return `辛德：选择${dieName(args[0])}`;
            case "xindeGain":
                return `辛德：获得属性（${String(args[0])}）`;
            case "resolveTransfer":
                return "转移效果：选择目标";
            case "skipFollowupItem":
                return "跳过后续物品效果";
            case "freeScout":
                return `免费侦查（${String(args[0])}）`;
            default:
                return name;
        }
    }

    function act<T extends (...args: any[]) => any>(name: string, raw: T): T {
        const wrapped = (...args: Parameters<T>): ReturnType<T> => {
            if (replayMode.value) return raw(...args) as ReturnType<T>;
            let entry: TmbReplayAction | null = null;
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

    /* ---------- 开局 ---------- */
    function newGame(pick?: { hero?: number; dictator?: number; level?: number }) {
        uidSeed = 0;
        if (pick?.hero) heroNo.value = pick.hero;
        if (pick?.dictator) dictatorNo.value = pick.dictator;
        if (pick?.level) level.value = pick.level;

        enhanced.value = false;
        bonusStrategy.value = 0;
        bonusRecover.value = 0;
        day.value = 1;
        hp.value = hero.value.hp;
        phase.value = "activate";
        settleStep.value = 1;
        throwsUsed.value = 0;
        recoveredThisStep.value = 0;
        appliedThisStep.value = [];
        endgame.value = false;
        restPending.value = false;
        battleTarget.value = 0;
        combatNo.value = 0;
        bannedColors.value = [];
        banFirstCombat.value = false;
        pendingEncounter.value = null;
        lastEncounter.value = null;
        pendingScout.value = null;
        pendingDart.value = false;
        pendingAttr.value = null;
        investCap.value = null;
        pendingShadow.value = false;
        battlePtMod.value = 0;
        pendingRewards.value = [];
        pendingBackupSlot.value = false;
        pendingIgnoreTarget.value = false;
        pendingBackupSword.value = false;
        pendingSwap.value = false;
        abolished.value = [];
        one.value = shuffle(ENEMIES_1PT).map((item) => ({ ...item }));
        five.value = shuffle(ENEMIES_5PT).map((item) => ({ ...item }));
        encounters.value = buildEncounterDeck(level.value);
        active.value = [];
        pool.value = createPool();
        invested.value = [];
        spent.value = [];
        inventory.value = [];
        backup.value = hero.value.slots.map((color) => ({ color, dice: [] }));
        shieldArmed.value = false;
        copyInstantArmed.value = false;
        scouted.value = { one: [], five: [], encounter: [] };
        pendingDraw.value = null;
        pendingItemTarget.value = null;
        extraScouts.value = 0;
        battleKills.value = 0;
        oxidizerPicks.value = 0;
        oxidizerSkills.value = [];
        pendingHpLoss.value = [];
        discardedEncounters.value = [];
        xindeDie.value = null;
        followupOffered.value = false;
        pendingFreeScout.value = false;
        kills.value = 0;
        dictatorEncounters.value = 0;
        log.value = [];
        result.value = null;

        say(
            `${hero.value.name} 对阵独裁者「${dictator.value.name}」，最小天数 ${dictator.value.minDays}`,
        );
        say(
            `牌堆：1Pt ${one.value.length} 张 · 5Pt ${five.value.length} 张 · 遭遇 ${encounters.value.length} 张`,
        );
    }

    /** 备用计划扩展：库存变化时补齐通用骰槽 */
    function syncBackupSlots() {
        const want = hero.value.slots.length + backupExtraSlots.value;
        if (backup.value.length >= want) return;
        const add = want - backup.value.length;
        backup.value = [
            ...backup.value,
            ...Array.from({ length: add }, () => ({ color: null, dice: [] })),
        ];
        say(`备用计划扩展：新增 ${add} 个通用骰槽（共 ${want} 个）`);
    }

    function snapshot(): TmbSnapshot {
        return {
            heroNo: heroNo.value,
            dictatorNo: dictatorNo.value,
            enhanced: enhanced.value,
            bonusStrategy: bonusStrategy.value,
            bonusRecover: bonusRecover.value,
            day: day.value,
            hp: hp.value,
            phase: phase.value,
            settleStep: settleStep.value,
            throwsUsed: throwsUsed.value,
            recoveredThisStep: recoveredThisStep.value,
            appliedThisStep: [...appliedThisStep.value],
            endgame: endgame.value,
            restPending: restPending.value,
            battleTarget: battleTarget.value,
            combatNo: combatNo.value,
            bannedColors: [...bannedColors.value],
            banFirstCombat: banFirstCombat.value,
            one: one.value.map((item) => ({ ...item })),
            five: five.value.map((item) => ({ ...item })),
            encounters: encounters.value.map((item) => ({ ...item })),
            active: active.value.map((card) => ({ ...card, colors: [...card.colors] })),
            pool: pool.value.map((die) => ({ ...die })),
            invested: invested.value.map((die) => ({ ...die })),
            spent: spent.value.map((die) => ({ ...die })),
            inventory: inventory.value.map((item) => ({ ...item, placed: [...item.placed] })),
            backup: backup.value.map((slot) => ({
                color: slot.color,
                dice: slot.dice.map((die) => ({ ...die })),
            })),
            pendingEncounter: pendingEncounter.value ? { ...pendingEncounter.value } : null,
            lastEncounter: lastEncounter.value ? { ...lastEncounter.value } : null,
            pendingScout: pendingScout.value ? { ...pendingScout.value } : null,
            pendingDart: pendingDart.value,
            pendingAttr: pendingAttr.value ? { ...pendingAttr.value } : null,
            investCap: investCap.value,
            pendingShadow: pendingShadow.value,
            battlePtMod: battlePtMod.value,
            pendingRewards: pendingRewards.value.map((reward) => ({
                ...reward,
                options: reward.options?.map((option) => ({ ...option })),
            })),
            pendingBackupSlot: pendingBackupSlot.value,
            pendingIgnoreTarget: pendingIgnoreTarget.value,
            pendingBackupSword: pendingBackupSword.value,
            pendingSwap: pendingSwap.value,
            pendingItemTarget: pendingItemTarget.value
                ? { ...pendingItemTarget.value }
                : null,
            shieldArmed: shieldArmed.value,
            copyInstantArmed: copyInstantArmed.value,
            extraScouts: extraScouts.value,
            level: level.value,
            battleKills: battleKills.value,
            scouted: {
                one: scouted.value.one.map((item) => ({ ...item })),
                five: scouted.value.five.map((item) => ({ ...item })),
                encounter: scouted.value.encounter.map((item) => ({ ...item })),
            },
            pendingDraw: pendingDraw.value
                ? {
                    ...pendingDraw.value,
                    sources: [...pendingDraw.value.sources],
                    picked: pendingDraw.value.picked.map((c) => ({
                        ...c,
                        colors: [...c.colors],
                    })),
                }
                : null,
            oxidizerPicks: oxidizerPicks.value,
            oxidizerSkills: [...oxidizerSkills.value],
            pendingHpLoss: pendingHpLoss.value.map((entry) => ({ ...entry })),
            discardedEncounters: discardedEncounters.value.map((entry) => ({ ...entry })),
            xindeDie: xindeDie.value,
            followupOffered: followupOffered.value,
            pendingFreeScout: pendingFreeScout.value,
            abolished: abolished.value.map((die) => ({ ...die })),
            kills: kills.value,
            dictatorEncounters: dictatorEncounters.value,
            log: [...log.value],
            result: result.value,
        };
    }

    function restore(state: TmbSnapshot) {
        heroNo.value = state.heroNo;
        dictatorNo.value = state.dictatorNo;
        enhanced.value = state.enhanced;
        bonusStrategy.value = state.bonusStrategy ?? 0;
        bonusRecover.value = state.bonusRecover ?? 0;
        day.value = state.day;
        hp.value = state.hp;
        phase.value = state.phase;
        settleStep.value = state.settleStep;
        throwsUsed.value = state.throwsUsed;
        recoveredThisStep.value = state.recoveredThisStep;
        appliedThisStep.value = [...state.appliedThisStep];
        endgame.value = state.endgame;
        restPending.value = state.restPending;
        battleTarget.value = state.battleTarget;
        combatNo.value = state.combatNo;
        bannedColors.value = [...state.bannedColors];
        banFirstCombat.value = state.banFirstCombat ?? false;
        one.value = state.one.map((item) => ({ ...item }));
        five.value = state.five.map((item) => ({ ...item }));
        encounters.value = state.encounters.map((item) => ({ ...item }));
        active.value = state.active.map((card) => ({ ...card, colors: [...card.colors] }));
        pool.value = state.pool.map((die) => ({ ...die }));
        invested.value = state.invested.map((die) => ({ ...die }));
        spent.value = state.spent.map((die) => ({ ...die }));
        inventory.value = state.inventory.map((item) => ({ ...item, placed: [...item.placed] }));
        backup.value = state.backup.map((slot) => ({
            color: slot.color,
            dice: slot.dice.map((die) => ({ ...die })),
        }));
        pendingEncounter.value = state.pendingEncounter ? { ...state.pendingEncounter } : null;
        lastEncounter.value = state.lastEncounter ? { ...state.lastEncounter } : null;
        pendingScout.value = state.pendingScout ? { ...state.pendingScout } : null;
        pendingDart.value = state.pendingDart ?? false;
        pendingAttr.value = state.pendingAttr ? { ...state.pendingAttr } : null;
        investCap.value = state.investCap ?? null;
        pendingShadow.value = state.pendingShadow ?? false;
        battlePtMod.value = state.battlePtMod ?? 0;
        pendingRewards.value = (state.pendingRewards ?? []).map((reward) => ({
            ...reward,
            options: reward.options?.map((option) => ({ ...option })),
        }));
        pendingBackupSlot.value = state.pendingBackupSlot ?? false;
        pendingIgnoreTarget.value = state.pendingIgnoreTarget ?? false;
        pendingBackupSword.value = state.pendingBackupSword ?? false;
        pendingSwap.value = state.pendingSwap ?? false;
        pendingItemTarget.value = state.pendingItemTarget ?? null;
        shieldArmed.value = state.shieldArmed ?? false;
        copyInstantArmed.value = state.copyInstantArmed ?? false;
        extraScouts.value = state.extraScouts ?? 0;
        level.value = state.level ?? 1;
        battleKills.value = state.battleKills ?? 0;
        scouted.value = {
            one: (state.scouted?.one ?? []).map((item) => ({ ...item })),
            five: (state.scouted?.five ?? []).map((item) => ({ ...item })),
            encounter: (state.scouted?.encounter ?? []).map((item) => ({ ...item })),
        };
        pendingDraw.value = state.pendingDraw
            ? {
                ...state.pendingDraw,
                sources: [...(state.pendingDraw.sources ?? [])],
                picked: state.pendingDraw.picked.map((c) => ({
                    ...c,
                    colors: [...c.colors],
                })),
            }
            : null;
        oxidizerPicks.value = state.oxidizerPicks ?? 0;
        oxidizerSkills.value = [...(state.oxidizerSkills ?? [])];
        pendingHpLoss.value = (state.pendingHpLoss ?? []).map((entry) => ({ ...entry }));
        discardedEncounters.value = (state.discardedEncounters ?? []).map((entry) => ({
            ...entry,
        }));
        xindeDie.value = state.xindeDie ?? null;
        followupOffered.value = state.followupOffered ?? false;
        pendingFreeScout.value = state.pendingFreeScout ?? false;
        abolished.value = (state.abolished ?? []).map((die) => ({ ...die }));
        kills.value = state.kills;
        dictatorEncounters.value = state.dictatorEncounters;
        log.value = [...state.log];
        result.value = state.result;
        syncBackupSlots();
    }

    /* ---------- 存档 ---------- */
    const SAVE_VERSION = 1;
    const SAVE_KEY = TMB_SAVE_KEY;
    const savedInfo = ref<{
        at: number;
        hero: string;
        day: number;
        hp: number;
    } | null>(null);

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
            const at = Date.now();
            const file: {
                v: number;
                at: number;
                state: TmbSnapshot;
                replay?: {
                    level: number;
                    startRand: number[];
                    actions: TmbReplayAction[];
                };
            } = { v: SAVE_VERSION, at, state: snapshot() };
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
            savedInfo.value = { at, hero: hero.value.name, day: day.value, hp: hp.value };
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

    function refreshSave() {
        const store = storage();
        if (!store) return;
        try {
            const raw = store.getItem(SAVE_KEY);
            if (!raw) {
                savedInfo.value = null;
                return;
            }
            const file = JSON.parse(raw) as { v: number; at: number; state: TmbSnapshot };
            if (file?.v !== SAVE_VERSION || !file.state) {
                clearSave();
                return;
            }
            savedInfo.value = {
                at: file.at,
                hero: getHero(file.state.heroNo).name,
                day: file.state.day,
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
            const raw = store.getItem(SAVE_KEY);
            if (!raw) return false;
            const file = JSON.parse(raw) as {
                v: number;
                state: TmbSnapshot;
                replay?: {
                    level: number;
                    startRand: number[];
                    actions: TmbReplayAction[];
                };
            };
            if (file?.v !== SAVE_VERSION || !file.state) return false;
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
                liveHeroNo = file.state.heroNo;
                liveDictatorNo = file.state.dictatorNo;
                liveLevel = file.replay.level;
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

    /* ---------- 激活 / 遭遇 ---------- */
    function spawn(enemy: TmbEnemy): TmbCard {
        return {
            uid: uid("card"),
            no: enemy.no,
            name: enemy.name,
            pt: enemy.pt,
            life: enemy.life,
            maxLife: enemy.life,
            damage: enemy.damage,
            baseDamage: enemy.damage,
            baseLife: enemy.life,
            type: enemy.type,
            effect: enemy.effect,
            reward: enemy.reward,
            item: enemy.item,
            isDictator: false,
            defeated: false,
            colors: [],
            applied: 0,
        };
    }

    /** 开始战斗序列：把需要多少 Pt 挂起，由玩家逐张挑来源 */
    function startBattle(
        extra: { ptDelta?: number; extraFive?: number; extraOne?: number } = {},
    ) {
        if (phase.value !== "activate" || result.value) return;
        if (pendingDraw.value) return;
        if (restPending.value) {
            notify("先选择休息或侦查，结束这场战斗");
            return;
        }
        if (pendingShadow.value) {
            notify("先用「影袭者」选择「战斗序列 +1」或「敌人 Pt -1」");
            return;
        }
        if (endgameDue.value) {
            startDictatorBattle();
            return;
        }
        const need = Math.max(1, day.value + (extra.ptDelta ?? 0) + battlePtMod.value);
        pendingDraw.value = {
            total: need,
            need,
            extraFive: extra.extraFive ?? 0,
            extraOne: extra.extraOne ?? 0,
            picked: [],
            sources: [],
        };
        if (battlePtMod.value !== 0) {
            say(
                `影袭者：战斗序列修正 ${battlePtMod.value > 0 ? "+" : ""}${battlePtMod.value} Pt（本场 ${need} Pt）`,
            );
            battlePtMod.value = 0;
        }
        say(`第 ${day.value} 天战斗序列 ${need} Pt`);
        autoAdvanceDraw();
    }

    /** 战斗序列可取的四堆（原堆 / 侦查后） */
    const drawPiles = computed(() => {
        const draw = pendingDraw.value;
        const list = [
            { key: "one" as const, label: "1Pt 原堆", pt: 1, top: one.value[0] ?? null },
            { key: "five" as const, label: "5Pt 原堆", pt: 5, top: five.value[0] ?? null },
            {
                key: "scoutedOne" as const,
                label: "侦查后 1Pt",
                pt: 1,
                top: scouted.value.one[0] ?? null,
            },
            {
                key: "scoutedFive" as const,
                label: "侦查后 5Pt",
                pt: 5,
                top: scouted.value.five[0] ?? null,
            },
        ];
        if (!draw) return list.map((item) => ({ ...item, disabled: !item.top }));
        return list.map((item) => ({
            ...item,
            disabled: !item.top || item.top.pt > draw.need,
        }));
    });

    /** 取一张敌人进战斗序列 */
    function drawBattleCard(source: "one" | "five" | "scoutedOne" | "scoutedFive") {
        const draw = pendingDraw.value;
        if (!draw) return;
        const enemy =
            source === "one"
                ? one.value[0]
                : source === "five"
                    ? five.value[0]
                    : source === "scoutedOne"
                        ? scouted.value.one[0]
                        : scouted.value.five[0];
        if (!enemy) {
            notify("这一堆已经空了");
            return;
        }
        if (enemy.pt > draw.need) {
            notify(`战斗序列还需要 ${draw.need} Pt，这张是 ${enemy.pt} Pt，会超出`);
            return;
        }
        if (source === "one") one.value = one.value.slice(1);
        else if (source === "five") five.value = five.value.slice(1);
        else if (source === "scoutedOne") scouted.value.one = scouted.value.one.slice(1);
        else scouted.value.five = scouted.value.five.slice(1);
        const card = spawn(enemy);
        draw.picked = [...draw.picked, card];
        draw.sources = [...draw.sources, source];
        draw.need -= enemy.pt;
        say(`从「${PILE_LABEL[source]}」取 ${enemy.pt}Pt「${enemy.name}」`);
        if (draw.need <= 0) finishDraw();
        else autoAdvanceDraw();
    }

    /** 只有唯一可取的牌堆时没有真正的选择，自动取牌直到出现二选一或凑齐为止 */
    let autoAdvancingDraw = false;
    function autoAdvanceDraw() {
        if (autoAdvancingDraw) return;
        autoAdvancingDraw = true;
        try {
            let guard = 0;
            let announced = false;
            while (pendingDraw.value && pendingDraw.value.need > 0 && guard < 60) {
                guard += 1;
                const options = drawPiles.value.filter((item) => !item.disabled);
                if (options.length !== 1) return;
                if (!announced) {
                    say("没有其他可取的牌堆，自动取牌");
                    announced = true;
                }
                drawBattleCard(options[0]!.key);
            }
        } finally {
            autoAdvancingDraw = false;
        }
    }

    /** 自动补齐：优先 5Pt，原堆优先于侦查后堆 */
    function autoDrawRest() {
        const draw = pendingDraw.value;
        if (!draw) return;
        let guard = 0;
        while (pendingDraw.value && pendingDraw.value.need > 0 && guard < 40) {
            guard += 1;
            const options = drawPiles.value.filter((item) => !item.disabled);
            const pick = options.find((item) => item.pt === 5) ?? options[0];
            if (!pick) break;
            drawBattleCard(pick.key);
        }
        if (pendingDraw.value && pendingDraw.value.need > 0) {
            notify(`牌堆凑不出剩余的 ${pendingDraw.value.need} Pt，请手动选择或点「取消」`);
        }
    }

    /** 取消战斗序列：把已取出的敌人放回原来那一堆的顶端 */
    function cancelDraw() {
        const draw = pendingDraw.value;
        if (!draw) return;
        for (let i = draw.picked.length - 1; i >= 0; i -= 1) {
            const card = draw.picked[i]!;
            const source = draw.sources[i] ?? (card.pt === 5 ? "five" : "one");
            const def = findEnemy(card.pt, card.no);
            if (!def) continue;
            if (source === "one") one.value = [def, ...one.value];
            else if (source === "five") five.value = [def, ...five.value];
            else if (source === "scoutedOne") scouted.value.one = [def, ...scouted.value.one];
            else scouted.value.five = [def, ...scouted.value.five];
        }
        pendingDraw.value = null;
        say("取消战斗序列，敌人放回牌堆");
    }

    /** 战斗序列凑齐：结算额外敌人并进入策略阶段 */
    function finishDraw() {
        const draw = pendingDraw.value;
        if (!draw) return;
        const picked = [...draw.picked];
        for (let i = 0; i < draw.extraFive; i += 1) {
            const enemy = five.value.shift() ?? scouted.value.five.shift();
            if (enemy) picked.push(spawn(enemy));
        }
        for (let i = 0; i < draw.extraOne; i += 1) {
            const enemy = one.value.shift() ?? scouted.value.one.shift();
            if (enemy) picked.push(spawn(enemy));
        }
        pendingDraw.value = null;
        active.value = picked;
        battleTarget.value = draw.total;
        battleKills.value = 0;
        combatNo.value = 1;
        const fives = picked.filter((card) => card.pt === 5).length;
        const ones = picked.filter((card) => card.pt === 1).length;
        say(`第 ${day.value} 天战斗序列 ${draw.total} Pt：${fives} 名 5Pt + ${ones} 名 1Pt`);
        for (const card of picked) {
            say(`激活 ${card.name}（${card.pt}Pt · 【生命】${card.life} · 【攻击】${card.damage} · ${card.type}）`);
        }
        // 盖斯特「抓取 / 索取」：战斗开始时可以与牌堆顶互换 1 名敌人
        if (hero.value.no === 3 && swapCandidates.value.length) {
            pendingSwap.value = true;
            notify(
                `${enhanced.value ? "索取" : "抓取"}：可以选择 1 名敌人与牌堆顶互换`,
            );
            return;
        }
        startStrategy();
    }

    /** 终局：按独裁者的 a 面设置激活敌人 */
    function startDictatorBattle() {
        const boss: TmbCard = {
            uid: uid("boss"),
            no: dictator.value.no,
            name: dictator.value.name,
            pt: 5,
            life: dictator.value.life,
            maxLife: dictator.value.life,
            damage: dictator.value.damage,
            type: dictator.value.type,
            effect: dictator.value.effect,
            isDictator: true,
            defeated: false,
            colors: [],
            applied: 0,
        };
        const remainingCards = encounters.value.filter((item) => item.kind === "dictator");
        const remaining = remainingCards.length;
        const picked: TmbCard[] = [boss];

        if (dictator.value.no === 1) {
            // 藤壶：把剩余的独裁者遭遇全部翻到触手面，和藤壶一起放进激活区
            encounters.value = encounters.value.filter((item) => item.kind !== "dictator");
            for (const card of remainingCards) {
                const tentacle = findTentacle(card.no);
                if (tentacle) picked.push({ ...spawn(tentacle), tentacle: true });
            }
            say(`终局：独裁者「${boss.name}」登场，${remainingCards.length} 张独裁者遭遇翻至触手面`);
        } else if (dictator.value.no === 2) {
            // 辛德：筹码 = 8 - 剩余独裁者遭遇；激活辛德 + 1 名 5Pt + 1 名 1Pt
            say(`终局：计数器设置为 ${Math.max(0, 8 - remaining)}`);
            const fiveCard = five.value.shift();
            if (fiveCard) picked.push(spawn(fiveCard));
            const oneCard = one.value.shift();
            if (oneCard) picked.push(spawn(oneCard));
        } else if (dictator.value.no === 3) {
            // 尼姆：每张剩余独裁者遭遇 +2 生命；激活尼姆 + 1 名 5Pt
            const bonus = remaining * 2;
            boss.life += bonus;
            boss.maxLife += bonus;
            const fiveCard = five.value.shift();
            if (fiveCard) picked.push(spawn(fiveCard));
            say(`终局：独裁者「${boss.name}」+${bonus}【敌人生命】（剩余 ${remaining} 张独裁者遭遇）`);
        } else {
            // 氧化：消耗等量骰子，再激活氧化 + 1 名 5Pt + 1 名 1Pt，并选择启用的技能
            const consumed = Math.min(remaining, pool.value.length);
            if (consumed > 0) {
                const dice = pool.value.slice(0, consumed);
                pool.value = pool.value.slice(consumed);
                spent.value = [
                    ...spent.value,
                    ...dice.map((die) => ({ ...die, face: null, used: false })),
                ];
                say(`终局：从骰池消耗 ${consumed} 颗骰子`);
            }
            oxidizerPicks.value = Math.max(1, Math.min(5, remaining));
            say(
                `终局：氧化可启用 ${oxidizerPicks.value} 项技能，请在下方面板选择（电触 / 电掣 / 电击 / 自我修复 / 生物技术）`,
            );
            const fiveCard = five.value.shift();
            if (fiveCard) picked.push(spawn(fiveCard));
            const oneCard = one.value.shift();
            if (oneCard) picked.push(spawn(oneCard));
        }

        endgame.value = true;
        active.value = picked;
        battleTarget.value = 0;
        combatNo.value = 1;
        battleKills.value = 0;
        say(`终局：独裁者「${boss.name}」登场（生命 ${boss.life} / 攻击 ${boss.damage}）`);
        // 氧化：先选技能，选完再开战
        if (oxidizerPicks.value > 0) {
            phase.value = "strategy";
            return;
        }
        startStrategy();
    }

    /** 盖斯特「抓取 / 索取」：等待选择要与牌堆顶互换的敌人；纳格特「寻宝者」可把【即时】奖励当作一次性物品留存 */

    /** 盖斯特的天赋：可互换的敌人（抓取只限 1Pt，索取 1Pt/5Pt 都可） */
    const swapCandidates = computed(() =>
        active.value.filter((card) => {
            if (card.defeated || card.isDictator || card.tentacle) return false;
            if (enhanced.value) return card.pt === 1 || card.pt === 5;
            return card.pt === 1;
        }),
    );

    /** 盖斯特：把这张敌人与对应牌堆顶部互换 */
    function swapWithPile(cardUid: string) {
        if (!pendingSwap.value) return;
        const card = active.value.find((entry) => entry.uid === cardUid);
        if (!card) return;
        const pile = card.pt === 5 ? five : one;
        const top = pile.value[0];
        if (!top) {
            notify(`${card.pt}Pt 牌堆已经空了，无法互换`);
            return;
        }
        pile.value = pile.value.slice(1);
        const incoming = spawn(top);
        const def = findEnemy(card.pt, card.no);
        if (def) pile.value = [def, ...pile.value];
        active.value = active.value.map((entry) => (entry.uid === cardUid ? incoming : entry));
        say(
            `${enhanced.value ? "索取" : "抓取"}：「${card.name}」与 ${card.pt}Pt 牌堆顶部「${incoming.name}」互换`,
        );
        pendingSwap.value = false;
        recalcGroupEffects();
        startStrategy();
    }

    /** 放弃抓取 */
    function skipSwap() {
        if (!pendingSwap.value) return;
        pendingSwap.value = false;
        startStrategy();
    }

    function startStrategy() {
        phase.value = "strategy";
        throwsUsed.value = 0;
        appliedThisStep.value = [];
        // 传奇半身人：禁投只在本场战斗的首场交战生效
        if (banFirstCombat.value && combatNo.value > 1 && bannedColors.value.length) {
            bannedColors.value = [];
            say("禁投只作用于首场交战，本场交战解除");
        }
        active.value.forEach((card) => {
            card.applied = 0;
            card.ignoreFollowup = false;
        });
        oxidizerAppliedThisStep.value = 0;
        // 帕奇斯「回复 / 大回复」：每场战斗开始时 +1 生命（大回复还会恢复 1 颗骰子）
        if (hero.value.no === 5 && combatNo.value === 1) {
            hp.value = Math.min(HP_CAP, hp.value + 1);
            say(`回复：战斗开始 +1【生命】（❤ ${hp.value}）`);
            if (enhanced.value) {
                const die = spent.value[0];
                if (die) {
                    spent.value = spent.value.slice(1);
                    pool.value = [...pool.value, { ...die, face: null, used: false }];
                    say("大回复：恢复 1 颗骰子");
                }
            }
        }
        say(`交战 ${combatNo.value}：策略阶段，可投掷 ${strategyRate.value} 次`);
        // 时间跳跃：交战开始时先问要不要忽略某名敌人的效果
        if (hero.value.no === 2 && backupCharged.value > 0 && ignoreTargets.value.length) {
            pendingIgnoreTarget.value = true;
            say("时间跳跃：可以消耗 1 颗备用计划骰，忽略 1 名敌人的【特殊】/【后续】");
            return;
        }
        // 交战开始时的敌人效果（自动结算）
        combatStartEffects();
        // 电触：每场交战至多投入 5 颗骰子（放在敌人效果之后，避免被尼姆覆盖）
        if (hasOxidizerSkill("shock")) {
            investCap.value = Math.min(investCap.value ?? 99, 5);
            say(`电触：本场交战至多投入 ${investCap.value} 颗骰子`);
        }
    }

    /** 抽一张遭遇，按类型处理；可以从原遭遇堆或「侦查后遭遇」堆取 */
    function drawEncounter(fromScouted = false) {
        if (phase.value !== "activate" || result.value || restPending.value) return;
        if (pendingDraw.value) {
            notify("先完成战斗序列的取牌");
            return;
        }
        const card = fromScouted
            ? scouted.value.encounter.shift()
            : encounters.value.shift();
        if (!card) {
            notify("遭遇牌堆已经空了");
            return;
        }
        lastEncounter.value = card;
        say(`遭遇：${card.name} — ${card.text}`);
        if (card.kind === "unlock") {
            const need = card.need ?? card.slotColors?.length ?? 3;
            inventory.value = [
                ...inventory.value,
                {
                    uid: uid("unlock"),
                    kind: "unlock",
                    name: card.name,
                    no: card.no,
                    text: card.text,
                    need,
                    slotColors: [...(card.slotColors ?? [])],
                    placed: [],
                    unlocked: false,
                },
            ];
            const colors = card.slotColors?.length
                ? `（${card.slotColors.map((c) => COLOR_CN[c]).join(" / ")}）`
                : "";
            say(`解锁遭遇翻面放入库存（需要 ${need} 颗骰子${colors}解锁），本天跳过战斗`);
            nextDay();
            return;
        }
        if (card.kind === "morno") {
            pendingEncounter.value = card;
            return;
        }
        // 独裁者遭遇：应用修正后进入战斗
        dictatorEncounters.value += 1;
        discardedEncounters.value = [
            ...discardedEncounters.value,
            { no: card.no, name: card.name },
        ];
        bannedColors.value = [...(card.banColors ?? [])];
        banFirstCombat.value = Boolean(card.banFirstCombat);
        if (card.banColors?.length) {
            const scope = card.banFirstCombat ? "首场交战" : "本次战斗";
            say(`${scope}不可投入：${card.banColors.map((c) => COLOR_CN[c]).join(" / ")}色骰子`);
        }
        if (card.no === 7) {
            for (const slot of backup.value) slot.dice = [];
            say("战斗开始时消耗了备用计划中的所有骰子");
        }
        if (card.no === 3) {
            // 1 名随机的未使用独裁者登场，忽略其文本，不视为与独裁者对峙
            const others = DICTATORS.filter((item) => item.no !== dictator.value.no);
            const impostor = others[Math.floor(strongRandom() * others.length)] ?? others[0];
            if (!impostor) {
                startBattle();
                return;
            }
            if (restPending.value) {
                notify("先选择休息或侦查，结束这场战斗");
                return;
            }
            const card2: TmbCard = {
                uid: uid("impostor"),
                no: impostor.no,
                name: impostor.name,
                pt: 5,
                life: impostor.life,
                maxLife: impostor.life,
                damage: impostor.damage,
                type: impostor.type,
                effect: undefined,
                isDictator: false,
                defeated: false,
                colors: [],
                applied: 0,
            };
            active.value = [card2];
            battleTarget.value = 0;
            combatNo.value = 1;
            say(`「${impostor.name}」作为普通敌人登场（忽略文本，不视为与独裁者对峙）`);
            say(`激活 ${card2.name}（生命 ${card2.life} / 攻击 ${card2.damage} · ${card2.type}）`);
            startStrategy();
            return;
        }
        startBattle({
            ptDelta: card.ptDelta,
            extraFive: card.extraFive,
            extraOne: card.extraOne,
        });
        if (card.no === 4 || card.no === 8) {
            // 选择【敌人生命】最高的敌人
            const target = [...active.value].sort((a, b) => b.life - a.life)[0];
            if (!target) return;
            if (card.no === 4) {
                target.life += 4;
                target.maxLife += 4;
                say(`「${target.name}」+4【敌人生命】（现在 ${target.life}）`);
            } else {
                noCritTargetUid.value = target.uid;
                say(`「${target.name}」被视为目标：消耗环节将废除应用于它的【暴击】`);
            }
        }
    }

    /** 莫尔诺遭遇：1 = 开战，2 = 支付代价后跳过战斗 */
    function chooseMorno(option: 1 | 2) {
        const card = pendingEncounter.value;
        if (!card) return;
        if (option === 1) {
            pendingEncounter.value = null;
            say(`莫尔诺遭遇「${card.name}」：选择战斗`);
            startBattle({ extraOne: card.extraOne ?? 1 });
            return;
        }
        say(`莫尔诺遭遇「${card.name}」：选择跳过战斗`);
        if (card.no === 13) {
            const charged = backupCharged.value;
            if (charged < 1) {
                notify("备用计划里没有骰子，无法支付这个代价");
                return;
            }
            for (const slot of backup.value) slot.dice = [];
            let recovered = 0;
            for (let i = 0; i < 2; i += 1) {
                const die = spent.value.shift();
                if (!die) break;
                pool.value = [...pool.value, { ...die, face: null, used: false }];
                recovered += 1;
            }
            say(`消耗备用计划的 ${charged} 颗骰子，恢复 ${recovered} 颗骰子`);
        } else if (card.no === 14) {
            const item = inventory.value.find((entry) => entry.kind === "reward");
            if (item) {
                inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
                say(`弃置物品「${item.name}」`);
            } else {
                say("　没有可弃置的物品");
            }
            // 然后进行侦查：给一次免费侦查
            pendingEncounter.value = null;
            pendingFreeScout.value = true;
            notify("山寨乌木制品：进行 1 次侦查");
            return;
        } else if (card.no === 15) {
            pendingDart.value = true;
            pendingEncounter.value = null;
            return;
        } else if (card.no === 16) {
            // 制图师的噩梦：把 1 张已弃置的独裁者遭遇放回牌堆底部，然后 +1【恢复】
            const discarded = discardedEncounters.value;
            if (!discarded.length) {
                say("　没有已弃置的独裁者遭遇");
            } else {
                const index = Math.floor(strongRandom() * discarded.length);
                const picked = discarded[index]!;
                discardedEncounters.value = discarded.filter((_, i) => i !== index);
                const origin = DICTATOR_ENCOUNTERS.find((entry) => entry.no === picked.no);
                if (origin) {
                    encounters.value = [...encounters.value, origin];
                    say(`　把「${origin.name}」放回遭遇牌堆底部`);
                }
            }
            applyAttr("recover", 1);
        }
        pendingEncounter.value = null;
        if (!result.value) nextDay();
    }

    /* ---------- 卡面效果 / 惩罚 ---------- */

    /** 废除 n 颗骰子：优先从骰池，其次激活区、消耗区 */
    function abolishDice(n: number) {
        let left = n;
        const take = (list: typeof pool.value) => {
            const count = Math.min(left, list.length);
            const picked = list.slice(0, count);
            left -= count;
            return { rest: list.slice(count), picked };
        };
        const fromPool = take(pool.value);
        pool.value = fromPool.rest;
        const fromInvested = take(invested.value);
        invested.value = fromInvested.rest;
        const fromSpent = take(spent.value);
        spent.value = fromSpent.rest;
        const picked = [...fromPool.picked, ...fromInvested.picked, ...fromSpent.picked];
        abolished.value = [
            ...abolished.value,
            ...picked.map((die) => ({ ...die, face: null, used: false })),
        ];
        return picked.length;
    }

    /** 直接改属性（卡面效果自动结算）：生命 0~6，策略 / 恢复钳制 1~6 */
    function applyAttr(kind: "hp" | "strategy" | "recover", delta: number) {
        if (kind === "hp") {
            const before = hp.value;
            hp.value = Math.max(0, Math.min(6, hp.value + delta));
            if (hp.value !== before) {
                say(`【生命】${delta > 0 ? "+" : ""}${delta}（${before} → ${hp.value}）`);
            }
            if (hp.value < 1) finish("lose");
            return;
        }
        if (kind === "strategy") {
            bonusStrategy.value += delta;
            say(`【策略】${delta > 0 ? "+" : ""}${delta}（现在 ${strategyRate.value}）`);
            return;
        }
        bonusRecover.value += delta;
        say(`【恢复】${delta > 0 ? "+" : ""}${delta}（现在 ${recoverRate.value}）`);
    }

    /** 减少【生命】的统一入口：小型盔甲解锁后先挂起，等玩家决定用哪种属性抵扣 */
    function loseHp(amount: number, reason: string) {
        if (amount <= 0) return;
        if (armorUnlocked.value) {
            pendingHpLoss.value = [...pendingHpLoss.value, { reason, amount }];
            say(`${reason}：将要减少 ${amount} 点【生命】（小型盔甲可改用【策略】/【恢复】）`);
            return;
        }
        applyAttr("hp", -amount);
    }

    /** 界面点选：这次生命损失用哪一种属性抵扣 1 点 */
    function payHpLoss(kind: "hp" | "strategy" | "recover") {
        const pending = pendingHpLoss.value[0];
        if (!pending) return;
        if (kind !== "hp") {
            const current = kind === "strategy" ? strategyRate.value : recoverRate.value;
            if (current - 1 < 1) {
                notify(`${kind === "strategy" ? "【策略】" : "【恢复】"}无法再减少`);
                return;
            }
        }
        applyAttr(kind, -1);
        pending.amount -= 1;
        if (pending.amount <= 0) pendingHpLoss.value = pendingHpLoss.value.slice(1);
        if (!pendingHpLoss.value.length && phase.value === "settle" && !result.value) {
            if (!pendingAttr.value) runSettlement();
        }
    }

    /** 生命损失还没结清时，先别让玩家推进流程 */
    function hpLossBlocked() {
        if (!pendingHpLoss.value.length) return false;
        notify("先结算「小型盔甲」的【生命】损失");
        return true;
    }

    /** 需要玩家选属性的效果先挂起，等界面点选 */
    function requestAttrLoss(
        reason: string,
        amount: number,
        opts: { allowItem?: boolean; times?: number } = {},
    ) {
        pendingAttr.value = {
            reason,
            amount,
            remaining: opts.times ?? 1,
            allowItem: Boolean(opts.allowItem),
        };
    }

    /** 界面点选：减少哪一种属性 */
    function chooseAttrLoss(kind: "hp" | "strategy" | "recover") {
        const pending = pendingAttr.value;
        if (!pending) return;
        if (kind !== "hp") {
            const current = kind === "strategy" ? strategyRate.value : recoverRate.value;
            if (current - pending.amount < 1) {
                notify(`${kind === "strategy" ? "【策略】" : "【恢复】"}无法再减少`);
                return;
            }
        }
        applyAttr(kind, -pending.amount);
        pending.remaining -= 1;
        if (pending.remaining <= 0) {
            pendingAttr.value = null;
            if (phase.value === "settle" && !result.value) runSettlement();
        }
    }

    /** 界面点选：用「弃置 1 个物品」代替属性 -1 */
    function chooseItemLoss() {
        const pending = pendingAttr.value;
        if (!pending || !pending.allowItem) return;
        const item =
            inventory.value.find((entry) => entry.kind === "reward") ??
            inventory.value.find((entry) => entry.kind === "unlock" && !entry.unlocked);
        if (!item) {
            notify("库存里没有可弃置的物品");
            return;
        }
        inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
        say(`弃置物品「${item.name}」`);
        pending.remaining -= 1;
        if (pending.remaining <= 0) {
            pendingAttr.value = null;
            if (phase.value === "settle" && !result.value) runSettlement();
        }
    }

    /** 每场交战开始时的敌人效果 */
    function combatStartEffects() {
        const melee = aliveCards.value.filter(
            (card) => card.type === "类人" && !card.ignoreEffect,
        ).length;
        if (specialActive("穴居疾行者") && melee >= 2) {
            say("穴居疾行者：有其他【类人】在场");
            applyAttr("recover", -1);
        }
        if (specialActive("手足缝合者") && melee >= 2) {
            say("手足缝合者：有其他【类人】在场");
            applyAttr("recover", -1);
        }
        if (specialActive("毁灭实验")) {
            const charged = backupCharged.value;
            if (charged) {
                for (const slot of backup.value) slot.dice = [];
                say(`毁灭实验：消耗备用计划中的 ${charged} 颗骰子`);
            }
        } else if (specialActive("逃脱的实验品")) {
            for (const slot of backup.value) {
                if (!slot.dice.length) continue;
                slot.dice = slot.dice.slice(1);
                say("逃脱的实验品：从备用计划消耗 1 颗骰子");
                break;
            }
        }
        if (specialActive("哥布林发明家") && pool.value.length) {
            const die = pool.value[0]!;
            const faces = DIE_FACES[die.color];
            const face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            pool.value = pool.value.slice(1);
            spent.value = [...spent.value, { ...die, face: null, used: false }];
            if (face === "miss") {
                say("哥布林发明家：投出未命中");
                loseHp(1, "哥布林发明家");
            } else {
                say("哥布林发明家：投出命中，无事发生");
            }
        }
        // 巨魔隐士：战斗开始时其他任意 1 名敌人 -2【敌人生命】（至多减至 1）
        if (specialActive("巨魔隐士")) {
            const target = aliveCards.value
                .filter((card) => card.name !== "巨魔隐士")
                .sort((a, b) => a.life - b.life)[0];
            if (target) {
                const before = target.life;
                target.life = Math.max(1, target.life - 2);
                target.maxLife = Math.max(target.maxLife, target.life);
                say(`巨魔隐士：「${target.name}」-${before - target.life}【敌人生命】`);
            }
        }
        // 哥布林广播员 / 哥布林工兵：顶部是 5Pt 哥布林就激活它，否则激活 1 名 1Pt
        for (const name of ["哥布林广播员", "哥布林工兵"]) {
            if (!specialActive(name)) continue;
            const topFive = five.value[0];
            if (topFive && topFive.type === "哥布林") {
                const enemy = five.value.shift()!;
                const card = spawn(enemy);
                active.value = [...active.value, card];
                say(`${name}：牌堆顶部是 5Pt【哥布林】，激活「${card.name}」`);
            } else if (one.value.length) {
                const enemy = one.value.shift()!;
                const card = spawn(enemy);
                active.value = [...active.value, card];
                say(`${name}：从 1Pt 牌堆激活「${card.name}」`);
            }
        }
        // 逃跑兽人：没有其他【兽人】时，激活 1 名 1Pt 敌人或 -1 生命（自动选激活）
        if (specialActive("逃跑兽人")) {
            const others = aliveCards.value.filter(
                (card) => card.name !== "逃跑兽人" && card.type === "兽人",
            ).length;
            if (!others && one.value.length) {
                const enemy = one.value.shift()!;
                const card = spawn(enemy);
                active.value = [...active.value, card];
                say(`逃跑兽人：没有其他【兽人】，激活「${card.name}」`);
            } else if (!others) {
                say("逃跑兽人：没有其他【兽人】且 1Pt 牌堆已空 ⇒ -1【生命】");
                loseHp(1, "逃跑兽人");
            }
        }
        // 尼姆：每场交战开始时投 1 颗骰子并消耗；未命中则该场交战投入上限 = 【策略】
        investCap.value = null;
        if (endgame.value && dictator.value.no === 3 && pool.value.length) {
            const die = pool.value[0]!;
            const faces = DIE_FACES[die.color];
            const face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            pool.value = pool.value.slice(1);
            spent.value = [...spent.value, { ...die, face: null, used: false }];
            if (face === "miss") {
                investCap.value = strategyRate.value;
                say(`尼姆：投出未命中，本场交战投入上限为 ${investCap.value} 颗`);
            } else {
                say("尼姆：投出命中");
            }
        }
        // 藤壶：若为唯一激活的敌人，执行 3 次「弃置物品 / 属性 -1」
        if (
            endgame.value &&
            dictator.value.no === 1 &&
            aliveCards.value.length === 1 &&
            aliveCards.value[0]?.isDictator
        ) {
            requestAttrLoss("藤壶【特殊】", 1, { allowItem: true, times: 3 });
        }
        recalcGroupEffects();
    }

    /** 危险的飞镖：投掷指定数量的骰子 */
    function throwDarts(count: number) {
        if (!pendingDart.value) return;
        const dice = pool.value.slice(0, Math.max(1, Math.min(count, pool.value.length)));
        if (!dice.length) {
            say("　骰池里没有骰子，无法投掷");
            pendingDart.value = false;
            nextDay();
            return;
        }
        let damage = 0;
        const misses: DieState[] = [];
        for (const die of dice) {
            const faces = DIE_FACES[die.color];
            const face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            damage += damageOf(face);
            if (face === "miss") misses.push(die);
        }
        pool.value = pool.value.filter((die) => !dice.includes(die));

        // 未命中可以放进备用计划（只放同色空槽）
        const toBackup: DieState[] = [];
        for (const die of misses) {
            const slot = backup.value.find(
                (item) => item.color === die.color && item.dice.length === 0,
            );
            if (!slot) continue;
            slot.dice = [...slot.dice, { ...die, face: null, used: false }];
            toBackup.push(die);
        }
        const consumed = dice.filter((die) => !toBackup.includes(die));
        spent.value = [
            ...spent.value,
            ...consumed.map((die) => ({ ...die, face: null, used: false })),
        ];

        const diff = 6 - strategyRate.value;
        say(`投入 ${dice.length} 颗骰子，投出 ${damage} 点（需要大于 ${diff}）`);
        if (toBackup.length) say(`${toBackup.length} 颗未命中放入备用计划`);
        if (damage > diff) {
            bonusStrategy.value += 1;
            say(`成功：+1【策略】（现在 ${strategyRate.value}）`);
        } else {
            loseHp(1, "危险的飞镖");
            if (hp.value < 1) {
                pendingDart.value = false;
                finish("lose");
                return;
            }
        }
        pendingDart.value = false;
        nextDay();
    }

    /** 侦查莫尔诺遭遇的惩罚：lose = -1 生命，abolish = 废除 1 颗骰子，spend = 消耗 2 颗骰子 */
    function resolveScout(kind: "lose" | "abolish" | "spend") {
        const card = pendingScout.value;
        if (!card) return;
        if (kind === "lose") {
            loseHp(1, "侦查惩罚");
            if (hp.value < 1) {
                pendingScout.value = null;
                finish("lose");
                return;
            }
        } else if (kind === "abolish") {
            const n = abolishDice(1);
            say(`侦查惩罚：废除 ${n} 颗骰子`);
        } else {
            const n = Math.min(2, pool.value.length);
            const dice = pool.value.slice(0, n);
            pool.value = pool.value.slice(n);
            spent.value = [
                ...spent.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`侦查惩罚：从骰池消耗 ${n} 颗骰子`);
        }
        pendingScout.value = null;
        if (extraScouts.value > 1) {
            extraScouts.value -= 1;
            say(`高级鱼竿：还能额外侦查 ${extraScouts.value} 次`);
            return;
        }
        extraScouts.value = 0;
        nextDay();
    }

    /** 山寨乌木制品：弃置物品后进行一次免费侦查（侦查完照常进入下一天） */
    function freeScout(which: "one" | "five" | "encounter") {
        if (!pendingFreeScout.value) return;
        const pile = which === "one" ? one.value : which === "five" ? five.value : encounters.value;
        if (!pile.length) {
            notify("这个牌堆已经是空的");
            return;
        }
        pendingFreeScout.value = false;
        restPending.value = true;
        extraScouts.value = 0;
        scout(which);
    }

    /* ---------- 策略阶段 ---------- */
    function toggleInvest(dieId: string) {
        if (hpLossBlocked()) return;
        if (phase.value !== "strategy") return;
        if (pendingAttr.value) {
            notify("先结算卡面带来的属性变化");
            return;
        }
        const inPool = pool.value.find((die) => die.id === dieId);
        if (inPool) {
            if (bannedColors.value.includes(inPool.color)) {
                notify(`本场战斗不可投入${COLOR_CN[inPool.color]}色骰子`);
                return;
            }
            // 触手 1：每场交战至多投入 4 颗骰子
            if (tentacleAlive(1) && invested.value.length >= 4) {
                notify("触手 1：每场交战至多投入 4 颗骰子");
                return;
            }
            // 尼姆：投出未命中时投入上限 = 【策略】
            if (investCap.value !== null && invested.value.length >= investCap.value) {
                notify(`本场交战投入上限为 ${investCap.value} 颗`);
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

    /** 掷出激活区里尚未应用的骰子（占用 1 次投掷，走 3D 骰盘） */
    async function rollInvested() {
        if (hpLossBlocked()) return;
        if (phase.value !== "strategy") return;
        if (pendingAttr.value) return;
        if (pendingIgnoreTarget.value) {
            notify("先处理「时间跳跃」的选择");
            return;
        }
        if (oxidizerPicks.value > 0) {
            notify("先选择氧化本次启用的技能");
            return;
        }
        if (pendingSwap.value) {
            notify("先处理「抓取 / 索取」的互换选择");
            return;
        }
        if (throwsLeft.value <= 0) return;
        const dice = invested.value.filter((die) => !die.used);
        if (!dice.length) {
            notify("激活区里没有可掷的骰子");
            return;
        }
        throwsUsed.value += 1;
        const ids = dice.map((die) => die.id);
        const requests: DiceRollRequest[] = dice.map((die) => ({
            color: die.color,
            value: Math.floor(strongRandom() * 6) + 1,
        }));
        const done = await rollOnTable(requests, (landed) => {
            ids.forEach((id, index) => {
                const die = invested.value.find((item) => item.id === id);
                if (!die) return;
                const face = landed[index] ?? 1;
                die.face = DIE_FACES[die.color][face - 1] ?? "miss";
                die.used = false;
            });
        });
        if (!done) {
            // 骰盘不可用时退回直接出结果
            for (const die of dice) {
                const faces = DIE_FACES[die.color];
                die.face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
                die.used = false;
            }
        }
        const hits = dice.filter((die) => damageOf(die.face) > 0).length;
        say(`第 ${throwsUsed.value} 次投掷：${hits} 个命中`);
        // 暗涌诱捕者：每场交战的首个掷骰环节废除 1 颗已投掷的骰子
        if (throwsUsed.value === 1 && specialActive("暗涌诱捕者")) {
            const victim = invested.value.filter((die) => !die.used)[0];
            if (victim) {
                invested.value = invested.value.filter((die) => die.id !== victim.id);
                abolished.value = [
                    ...abolished.value,
                    { ...victim, face: null, used: false },
                ];
                say("　暗涌诱捕者：废除 1 颗已投掷的骰子");
            }
        }
        // 改良农用设备：每个未命中把 1 个未应用命中改为未命中
        if (specialActive("改良农用设备")) {
            const misses = invested.value.filter(
                (die) => !die.used && die.face === "miss",
            ).length;
            let converted = 0;
            for (const die of invested.value) {
                if (converted >= misses) break;
                if (die.used || die.face !== "hit") continue;
                die.face = "miss";
                converted += 1;
            }
            if (converted) say(`　改良农用设备：${converted} 个命中被改为未命中`);
        }
        // 机械北极熊：按未命中数量，拿取等量未应用的命中重掷
        if (specialActive("机械北极熊")) {
            const misses = invested.value.filter(
                (die) => !die.used && die.face === "miss",
            ).length;
            const targets = invested.value
                .filter((die) => !die.used && damageOf(die.face) > 0)
                .slice(0, misses);
            for (const die of targets) {
                const faces = DIE_FACES[die.color];
                die.face = faces[Math.floor(strongRandom() * faces.length)] ?? "miss";
            }
            if (targets.length) say(`　机械北极熊：重掷 ${targets.length} 颗命中骰子`);
        }
        // 氧化 · 自我修复：每投出 1 个未命中，就把 1 个已投入的命中改为未命中
        if (hasOxidizerSkill("repair")) {
            const misses = invested.value.filter(
                (die) => !die.used && die.face === "miss",
            ).length;
            let converted = 0;
            for (const die of invested.value) {
                if (converted >= misses) break;
                if (die.used || damageOf(die.face) <= 0) continue;
                die.face = "miss";
                converted += 1;
            }
            if (converted) say(`自我修复：${converted} 个命中被改为未命中`);
        }
        // 氧化 · 电击：每个掷骰环节结束时废除你最强的未应用骰子
        if (hasOxidizerSkill("strike")) {
            const order: DieColor[] = ["red", "purple", "blue", "green", "yellow"];
            const target = [...invested.value]
                .filter((die) => !die.used)
                .sort((a, b) => order.indexOf(a.color) - order.indexOf(b.color))[0];
            if (target) {
                invested.value = invested.value.filter((die) => die.id !== target.id);
                abolished.value = [
                    ...abolished.value,
                    { ...target, face: null, used: false },
                ];
                say(`电击：废除最强的未应用骰子（${COLOR_CN[target.color]}骰）`);
            }
        }
        // 微醺巨魔：投出至少 1 个未命中时，可把 1 颗应用于未击败敌人的骰子归还骰池
        if (specialActive("微醺巨魔")) {
            const hasMiss = invested.value.some((die) => !die.used && die.face === "miss");
            const applied = invested.value.find((die) => die.used);
            if (hasMiss && applied) {
                applied.used = false;
                const owner = active.value.find((card) =>
                    (card.appliedDice ?? []).includes(applied.id),
                );
                if (owner) {
                    owner.appliedDice = (owner.appliedDice ?? []).filter(
                        (id) => id !== applied.id,
                    );
                    owner.applied = Math.max(0, owner.applied - 1);
                }
                say(`　微醺巨魔：归还 1 颗已应用的${COLOR_CN[applied.color]}骰`);
            }
        }
        // 触手 3：每个掷骰环节中废除 1 颗已投掷的骰子
        if (tentacleAlive(3)) {
            const victims = invested.value.filter((die) => !die.used);
            const victim = victims[Math.floor(strongRandom() * victims.length)];
            if (victim) {
                invested.value = invested.value.filter((die) => die.id !== victim.id);
                abolished.value = [
                    ...abolished.value,
                    { ...victim, face: null, used: false },
                ];
                say("　触手 3：废除 1 颗已投掷的骰子");
            }
        }
    }

    /** 把一批骰子应用到某张卡上 */
    function applyDice(dieIds: string[], targetUid: string) {
        if (hpLossBlocked()) return;
        if (phase.value !== "strategy") return 0;
        if (pendingAttr.value) return 0;
        const target = active.value.find((card) => card.uid === targetUid);
        if (!target) return 0;
        if (target.defeated) {
            notify("这张卡已经被击败了");
            return 0;
        }
        // 藤壶：触手没清完之前命中不可应用于藤壶
        if (target.isDictator && aliveTentacles.value.length) {
            notify("藤壶：先击败所有触手");
            return 0;
        }
        let applied = 0;
        for (const id of dieIds) {
            const die = invested.value.find((item) => item.id === id);
            if (!die || die.used) continue;
            // 电掣：每个应用环节至多 2 颗骰子应用于氧化
            if (
                target.isDictator &&
                endgame.value &&
                dictator.value.no === 4 &&
                hasOxidizerSkill("jolt") &&
                oxidizerAppliedThisStep.value >= 2
            ) {
                notify("电掣：每个应用环节至多把 2 颗骰子应用于氧化");
                break;
            }
            // 巨魔学者：骰子不可应用于其他敌人
            const scholar = aliveCards.value.find((card) => card.name === "巨魔学者");
            if (scholar && target.uid !== scholar.uid) {
                notify("巨魔学者：骰子不可应用于其他敌人");
                return 0;
            }
            // 粪狗头人 / 狗头人学徒 / 狗头人精英：每种颜色的骰子至多应用 1 颗
            const colorLimited =
                target.name === "狗头人学徒" ||
                target.name === "狗头人精英" ||
                (specialActive("粪狗头人") &&
                    (target.type === "类人" || target.type === "鳞族"));
            if (colorLimited && target.colors.includes(die.color)) {
                notify("每种颜色的骰子只能应用 1 颗到这个敌人");
                continue;
            }
            // 豹鱼：【普通命中】不可应用于此敌人
            if (target.name === "豹鱼" && !target.ignoreEffect && die.face === "hit") {
                notify("豹鱼：普通命中不可应用于此敌人");
                continue;
            }
            // 迷你良工者：其他非独裁者敌人全部被击败前不可应用
            if (target.name === "迷你良工者" && !target.ignoreEffect) {
                const others = aliveCards.value.filter(
                    (card) => card.uid !== target.uid && !card.isDictator,
                );
                if (others.length) {
                    notify("迷你良工者：先击败其他所有敌人");
                    continue;
                }
            }
            const mustTarget = aliveCards.value.find(
                (card) => card.tentacle && card.no === 8,
            );
            if (mustTarget && target.uid !== mustTarget.uid) {
                notify("触手 8：骰子不可应用于其他敌人");
                break;
            }
            // 触手 7：普通命中不可应用
            if (tentacleAlive(7) && die.face === "hit") {
                notify("触手 7：普通命中不可应用于敌人");
                continue;
            }
            const damage = damageOf(die.face);
            if (damage <= 0) continue;
            die.used = true;
            target.applied += 1;
            target.appliedDice = [...(target.appliedDice ?? []), die.id];
            if (!target.colors.includes(die.color)) target.colors.push(die.color);
            target.life = Math.max(0, target.life - damage);
            say(`命中 → ${target.name} 受到 ${damage} 点伤害（剩余 ${target.life}）`);
            if (target.isDictator && endgame.value && dictator.value.no === 4) {
                oxidizerAppliedThisStep.value += 1;
            }
            applied += 1;
            if (target.life <= 0 && !target.defeated) defeat(target);
        }
        return applied;
    }

    /** 击败后立即结算的【即时】奖励：机械可判的自动结算，需要取舍的挂起等玩家选 */
    function applyInstantReward(card: TmbCard) {
        const body = (card.reward ?? "").replace(/^【即时】\s*[:：]?\s*/, "").trim();
        // 盖斯特「蒸汽机器人」：可以放弃这条奖励换 +1 生命
        if (hero.value.no === 3 && backupCharged.value > 0) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source: card.name,
                    text: body,
                    mode: "instant",
                },
            ];
            say(
                `即时奖励（${card.name}）：${body} → 蒸汽机器人：放弃它 +1 生命，或照常获得`,
            );
            return;
        }
        grantInstant(body, card.name);
    }

    /** 真正发放一条【即时】奖励 */
    function grantInstant(body: string, source: string, allowKeep = true) {
        // 纳格特「寻宝者」：可以把【即时】奖励留作一次性物品
        if (allowKeep && hero.value.no === 4) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source,
                    text: body,
                    mode: "keep",
                },
            ];
            say(`即时奖励（${source}）：${body} → 可以立即结算，或留作一次性物品`);
            return;
        }
        // 故障机械：这条奖励再获得一次
        if (copyInstantArmed.value) {
            copyInstantArmed.value = false;
            say("故障机械：这条【即时】奖励再获得一次");
            grantInstant(body, source);
        }
        // 「+1【策略】或 +1【恢复】」这类二选一交给玩家
        const statOptions = [...body.matchAll(/\+(\d+)【(策略|恢复)】/g)].map((match) => ({
            key: (match[2] === "策略" ? "strategy" : "recover") as "strategy" | "recover",
            amount: Number(match[1]),
        }));
        if (body.includes("或") && statOptions.length >= 2) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source,
                    text: body,
                    mode: "stat",
                    options: statOptions,
                },
            ];
            say(`即时奖励（${source}）：${body} → 请选择其中一项`);
            return;
        }
        const option = body.split("或")[0]!.trim();
        say(`即时奖励（${source}）：${option}`);
        if (option.includes("侦查")) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source,
                    text: body,
                    mode: "scout",
                },
            ];
            say("　请自行选择侦查哪个牌堆");
            return;
        }
        const heal = option.match(/\+(\d+)【生命】/);
        if (heal) {
            hp.value = Math.min(HP_CAP, hp.value + Number(heal[1]));
            say(`生命 +${heal[1]}（❤ ${hp.value}）`);
            return;
        }
        const strategy = option.match(/\+(\d+)【策略】/);
        if (strategy) {
            bonusStrategy.value += Number(strategy[1]);
            say(`策略 +${strategy[1]}（现在 ${strategyRate.value}）`);
            return;
        }
        const recover = option.match(/\+(\d+)【恢复】/);
        if (recover) {
            bonusRecover.value += Number(recover[1]);
            say(`恢复 +${recover[1]}（现在 ${recoverRate.value}）`);
            return;
        }
        const restore = option.match(/恢复(?:至多)?\s*(\d+)\s*颗骰子/);
        if (restore) {
            const dice = spent.value.slice(0, Number(restore[1]));
            if (!dice.length) {
                say("　消耗区没有骰子可恢复");
                return;
            }
            const ids = new Set(dice.map((die) => die.id));
            spent.value = spent.value.filter((die) => !ids.has(die.id));
            pool.value = [
                ...pool.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`${dice.length} 颗骰子回到骰池`);
            return;
        }
        const abolishBack = option.match(/将\s*(\d+)\s*颗已废除的骰子放回骰池/);
        if (abolishBack) {
            const dice = abolished.value.slice(0, Number(abolishBack[1]));
            if (!dice.length) {
                say("　没有已废除的骰子");
                return;
            }
            const ids = new Set(dice.map((die) => die.id));
            abolished.value = abolished.value.filter((die) => !ids.has(die.id));
            pool.value = [
                ...pool.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`${dice.length} 颗已废除的骰子回到骰池`);
            return;
        }
        const toBackup = option.match(
            /往备用计划槽放入(?:至多)?\s*(\d+)?\s*颗已(消耗|废除)的骰子/,
        );
        if (toBackup) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source,
                    text: body,
                    mode: "backup",
                    from: toBackup[2] === "消耗" ? "spent" : "abolished",
                    limit: Number(toBackup[1] ?? 1),
                },
            ];
            say("　请自行选择要放入备用计划的骰子");
            return;
        }
        say("　这条即时奖励请按卡面手动结算");
    }

    /** 待选即时奖励：照常获得这条奖励（蒸汽机器人选择「获得」时） */
    function gainRewardInstant(rewardUid: string) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        grantInstant(reward.text, reward.source, false);
    }

    /** 纳格特「寻宝者」：把这条【即时】奖励留作一次性物品 */
    function keepRewardAsItem(rewardUid: string) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        if (inventory.value.length >= inventoryCap.value) {
            notify("库存已满，无法留存这条奖励");
            return;
        }
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        inventory.value = [
            ...inventory.value,
            {
                uid: uid("item"),
                kind: "reward",
                name: `留存：${reward.source}`,
                text: `【一次性】${reward.text}`,
                placed: [],
                instant: reward.text,
            },
        ];
        say(`寻宝者：把「${reward.source}」的【即时】奖励留作一次性物品`);
    }

    /** 蒸汽机器人：放弃这条【即时】奖励，消耗 1 颗备用计划骰并 +1 生命 */
    function steamRobot(rewardUid: string) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        const slot = chargedSlots.value[0];
        if (!slot) {
            notify("备用计划里没有骰子");
            return;
        }
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        slot.slot.dice = slot.slot.dice.slice(1);
        hp.value = Math.min(HP_CAP, hp.value + 1);
        say(
            `蒸汽机器人：放弃「${reward.source}」的【即时】奖励，+1【生命】（❤ ${hp.value}）`,
        );
    }

    /** 待选即时奖励：+1 策略 / +1 恢复 二选一 */
    function gainRewardStat(rewardUid: string, key: "strategy" | "recover") {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        const option = reward?.options?.find((item) => item.key === key);
        if (!reward || !option) return;
        if (key === "strategy") bonusStrategy.value += option.amount;
        else bonusRecover.value += option.amount;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        say(
            key === "strategy"
                ? `即时奖励：策略 +${option.amount}（现在 ${strategyRate.value}）`
                : `即时奖励：恢复 +${option.amount}（现在 ${recoverRate.value}）`,
        );
    }

    /** 待选即时奖励：玩家挑好的骰子放进备用计划 */
    function gainRewardBackup(rewardUid: string, dieIds: string[]) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        const fromAbolished = reward.from === "abolished";
        const source = fromAbolished ? abolished.value : spent.value;
        const limit = reward.limit ?? 1;
        const wanted = new Set(dieIds);
        const moved = new Set<string>();
        for (const die of source) {
            if (moved.size >= limit) break;
            if (!wanted.has(die.id)) continue;
            const slot = backup.value.find(
                (entry) => entry.color === die.color && !entry.dice.length,
            );
            if (!slot) continue;
            slot.dice = [...slot.dice, { ...die, face: null, used: false }];
            moved.add(die.id);
        }
        if (!moved.size) {
            notify("没有同色的空骰槽可用");
            return;
        }
        if (fromAbolished) abolished.value = abolished.value.filter((die) => !moved.has(die.id));
        else spent.value = spent.value.filter((die) => !moved.has(die.id));
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        say(
            `即时奖励：${moved.size} 颗骰子放入备用计划（${backupCharged.value}/${backup.value.length}）`,
        );
    }

    /** 待选即时奖励：玩家自己选择侦查哪一堆 */
    function scoutReward(rewardUid: string, which: "one" | "five" | "encounter") {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        scout(which);
    }

    /** 放弃一条待选即时奖励 */
    function dropReward(rewardUid: string) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        say(`放弃即时奖励：${reward.text}`);
    }

    function defeat(target: TmbCard) {
        target.defeated = true;
        kills.value += 1;
        const rewardNote = target.reward && target.item ? `（物品奖励：${target.reward}）` : "";
        say(`击败 ${target.name}${rewardNote}`);
        if (target.isDictator) {
            say("独裁者倒下，胜利！");
            finish("win");
            return;
        }
        const isFirstKill = battleKills.value === 0;
        battleKills.value += 1;
        // 胆怯的食土者：若不是本场战斗的首杀，则弃置它并从骰池废除 1 颗骰子
        if (target.name === "胆怯的食土者" && !isFirstKill) {
            active.value = active.value.filter((card) => card.uid !== target.uid);
            say("　胆怯的食土者：不是本场首杀，弃置它并从骰池废除 1 颗骰子");
            abolishDice(1);
        }
        // 【即时】奖励立刻结算，不进库存；【持续】/【一次性】才是物品
        if (target.reward && !target.item) applyInstantReward(target);
        recalcGroupEffects();
    }

    /** 故障机械：下一个【即时】奖励再获得一次 */

    /* ---------- 备用计划 ---------- */
    /** 把激活区里一颗未应用的未命中骰放进对应颜色的骰槽 */
    function chargeBackup(slotIndex: number, dieId: string) {
        if (hpLossBlocked()) return;
        const slot = backup.value[slotIndex];
        if (!slot) return;
        const die = invested.value.find((item) => item.id === dieId);
        if (!die || die.used) return;
        if (die.face !== "miss") {
            notify("只有未命中的骰子能放进备用计划");
            return;
        }
        if (slot.dice.length) {
            notify("每个骰槽只能放 1 颗骰子");
            return;
        }
        if (slot.color && die.color !== slot.color) {
            notify(`这个骰槽只能放${COLOR_CN[slot.color]}色骰子`);
            return;
        }
        invested.value = invested.value.filter((item) => item.id !== dieId);
        slot.dice = [...slot.dice, { ...die, face: null, used: false }];
        say(
            `备用计划：${COLOR_CN[die.color]}骰放入${slot.color ? "" : "通用"}骰槽（${backupCharged.value}/${backup.value.length}）`,
        );
        // 邪恶蘑菇：每往备用计划槽放入 1 颗骰子，-1 生命
        if (enemyAlive("邪恶蘑菇")) {
            loseHp(1, "邪恶蘑菇");
            if (hp.value < 1) finish("lose");
        }
    }

    /** 4 个骰槽都满了，可翻到强化天赋面（每局 1 次） */
    function flipHero() {
        if (!canFlip.value) {
            notify("需要 4 个骰槽都放入骰子才能翻面");
            return;
        }
        for (const slot of backup.value) slot.dice = [];
        enhanced.value = true;
        say(`翻至强化天赋面：策略与恢复各 +1（现在 ${strategyRate.value} / ${recoverRate.value}）`);
        notify("已翻到强化天赋面");
    }

    /* ---------- 后续效果 ---------- */
    /** 结算第 2 步：按卡面落地每张卡的【后续】 */
    function resolveFollowup(card: TmbCard) {
        const name = card.name;
        // 哥布林破坏者：有未应用命中，或某敌人的命中数超过其生命 ⇒ -1 生命
        if (name === "哥布林破坏者") {
            const unusedHits = invested.value.filter((die) => !die.used && damageOf(die.face) > 0);
            const overkill = active.value.some(
                (entry) => entry.applied > entry.maxLife,
            );
            if (unusedHits.length || overkill) {
                say("　哥布林破坏者：触发 -1【生命】");
                loseHp(1, "哥布林破坏者");
            }
            return;
        }
        // 哥布林投弹手：激活区有未命中 ⇒ 废除其中 1 颗
        if (name === "哥布林投弹手") {
            const miss = invested.value.find((die) => !die.used && die.face === "miss");
            if (!miss) {
                say("　激活区没有未命中的骰子");
                return;
            }
            invested.value = invested.value.filter((die) => die.id !== miss.id);
            abolished.value = [...abolished.value, { ...miss, face: null, used: false }];
            say(`　废除 1 颗未命中（${COLOR_CN[miss.color]}骰）`);
            return;
        }
        // 原型憎恶：激活区每有 1 个未命中 ⇒ -1 生命
        if (name === "原型憎恶") {
            const misses = invested.value.filter((die) => !die.used && die.face === "miss").length;
            if (!misses) {
                say("　激活区没有未命中的骰子");
                return;
            }
            say(`　原型憎恶：${misses} 个未命中 ⇒ -${misses}【生命】`);
            loseHp(misses, "原型憎恶");
            return;
        }
        // 粘土巨像 / 岩石巨像：废除所有应用于此敌人的骰子
        if (name === "粘土巨像" || name === "岩石巨像") {
            const ids = new Set(card.appliedDice ?? []);
            if (!ids.size) {
                say("　没有应用于它的骰子");
                return;
            }
            const victims = invested.value.filter((die) => ids.has(die.id));
            invested.value = invested.value.filter((die) => !ids.has(die.id));
            abolished.value = [
                ...abolished.value,
                ...victims.map((die) => ({ ...die, face: null, used: false })),
            ];
            card.appliedDice = [];
            card.applied = 0;
            say(`　废除应用于它的 ${victims.length} 颗骰子`);
            return;
        }
        // 狗头人中尉：交战结束时若只击败了它 ⇒ -1 生命（在清理环节处理）
    }

    /* ---------- 群体加成（兽人 / 野兽） ---------- */
    /** 兽人博士 / 咕噜兽人 / 兽人巫师 / 嗔怒的兽人 / 枭熊幼崽 的实时数值 */
    function recalcGroupEffects() {
        const alive = active.value.filter((card) => !card.defeated && !card.ignoreEffect);
        for (const card of active.value) {
            const baseDamage = card.baseDamage ?? card.damage;
            const baseLife = card.baseLife ?? card.maxLife;
            card.damage = baseDamage;
            card.maxLife = baseLife;
            if (card.defeated) card.life = Math.min(card.life, baseLife);
        }
        for (const card of active.value) {
            if (card.defeated || card.ignoreEffect) continue;
            const others = alive.filter((entry) => entry.uid !== card.uid);
            const otherOrcs = others.filter((entry) => entry.type === "兽人").length;
            const otherBeasts = others.filter((entry) => entry.type === "野兽").length;
            if (card.name === "兽人博士" || card.name === "咕噜兽人") {
                card.damage += otherOrcs;
            } else if (card.name === "兽人巫师") {
                card.damage += otherOrcs * 2;
                if (!otherOrcs) card.maxLife += 2;
            } else if (card.name === "嗔怒的兽人") {
                card.damage += otherOrcs;
                if (!otherOrcs) card.maxLife += 1;
            } else if (card.name === "枭熊幼崽") {
                card.maxLife += otherBeasts;
                const highest = alive.reduce((max, entry) => Math.max(max, entry.damage), 0);
                card.damage = highest;
            }
        }
        for (const card of active.value) {
            if (card.defeated) continue;
            card.life = Math.min(card.life, card.maxLife);
        }
    }

    /** 氧化终局的技能列表 */
    const OXIDIZER_SKILLS = [
        { key: "shock", name: "电触", text: "每场交战至多投入 5 颗骰子" },
        { key: "jolt", name: "电掣", text: "每个应用环节至多将 2 颗骰子应用于氧化" },
        { key: "strike", name: "电击", text: "每个掷骰环节结束时废除你最强的未应用骰子" },
        { key: "repair", name: "自我修复", text: "每个掷骰环节每投出 1 个未命中，就把 1 个已投入的命中改为未命中" },
        { key: "bio", name: "生物技术", text: "战斗开始时激活 1 名 5Pt 和 1 名 1Pt 敌人" },
    ];

    function hasOxidizerSkill(key: string) {
        return oxidizerSkills.value.includes(key);
    }

    /** 氧化：选定一项技能（选满即开始交战） */
    function pickOxidizerSkill(key: string) {
        if (oxidizerPicks.value <= 0) return;
        if (oxidizerSkills.value.includes(key)) return;
        oxidizerSkills.value = [...oxidizerSkills.value, key];
        const skill = OXIDIZER_SKILLS.find((entry) => entry.key === key);
        say(`氧化启用技能：${skill?.name ?? key}（${skill?.text ?? ""}）`);
        if (oxidizerSkills.value.length >= oxidizerPicks.value) {
            oxidizerPicks.value = 0;
            // 生物技术：开战时额外激活 1 名 5Pt + 1 名 1Pt
            if (hasOxidizerSkill("bio")) {
                const extra: TmbCard[] = [];
                const fiveCard = five.value.shift();
                if (fiveCard) extra.push(spawn(fiveCard));
                const oneCard = one.value.shift();
                if (oneCard) extra.push(spawn(oneCard));
                active.value = [...active.value, ...extra];
                if (extra.length) {
                    say(`生物技术：额外激活 ${extra.map((card) => card.name).join("、")}`);
                }
            }
            startStrategy();
        }
    }

    /** 备用计划里已放入骰子的骰槽 */
    const chargedSlots = computed(() =>
        backup.value
            .map((slot, index) => ({ slot, index }))
            .filter((entry) => entry.slot.dice.length > 0),
    );

    /** 长剑可收回的骰子：已击败敌人身上的已应用骰子 */
    const swordDice = computed(() => {
        const list: {
            cardUid: string;
            cardName: string;
            dieId: string;
            color: DieColor;
        }[] = [];
        for (const card of active.value) {
            if (!card.defeated) continue;
            for (const dieId of card.appliedDice ?? []) {
                const die = invested.value.find((item) => item.id === dieId);
                if (!die || !die.used) continue;
                list.push({
                    cardUid: card.uid,
                    cardName: card.name,
                    dieId,
                    color: die.color,
                });
            }
        }
        return list;
    });

    /** 时间跳跃可选的敌人：有【特殊】或【后续】文本的在场敌人 */
    const ignoreTargets = computed(() =>
        aliveCards.value.filter(
            (card) => !card.ignoreEffect && /【(特殊|后续)】/.test(card.effect ?? ""),
        ),
    );

    /** 使用备用计划：先校验时机，再扣掉 1 颗骰子并结算该英雄的效果 */
    function useBackup(slotIndex?: number) {
        if (hpLossBlocked()) return;
        const heroNo = hero.value.no;
        if (heroNo === 1) {
            if (phase.value !== "activate") {
                notify("「影袭者」只能在激活阶段（开战前）使用");
                return;
            }
        } else if (phase.value !== "strategy") {
            notify(`「${hero.value.backup}」只能在策略阶段使用`);
            return;
        }
        if (heroNo === 3) {
            notify("「蒸汽机器人」是被动的：获得【即时】奖励时可以选择放弃它并 +1 生命");
            return;
        }
        if (heroNo === 2) {
            notify("「时间跳跃」会在每场交战开始时自动询问，无需手动使用");
            return;
        }
        if (heroNo === 4 && !swordDice.value.length) {
            notify("没有可收回的骰子（需要已击败的敌人身上有已应用骰子）");
            return;
        }
        const charged = chargedSlots.value;
        if (!charged.length) {
            notify("备用计划里没有骰子");
            return;
        }
        // E 细胞看骰子颜色，多槽时先让玩家挑
        if (slotIndex === undefined && heroNo === 5 && charged.length > 1) {
            pendingBackupSlot.value = true;
            notify("E 细胞：选择要消耗哪个骰槽的骰子（决定转化哪种颜色）");
            return;
        }
        const picked =
            (slotIndex === undefined
                ? undefined
                : charged.find((entry) => entry.index === slotIndex)) ?? charged[0]!;
        useBackupDie(picked.index);
    }

    /** 真正消耗某颗备用计划骰并结算效果 */
    function useBackupDie(slotIndex: number) {
        const slot = backup.value[slotIndex];
        if (!slot?.dice.length) return;
        const die = slot.dice[0]!;
        slot.dice = slot.dice.slice(1);
        pendingBackupSlot.value = false;
        say(`使用备用计划「${hero.value.backup}」：${hero.value.backupText}`);
        // 在场敌人的「使用备用计划时」惩罚
        let penalty = 0;
        if (enemyAlive("沼泽呱呱")) penalty += 1;
        if (enemyAlive("巨蝎")) penalty += 2;
        if (tentacleAlive(2)) penalty += 1;
        if (penalty > 0) {
            loseHp(penalty, "敌人效果（使用备用计划）");
            if (hp.value < 1) {
                finish("lose");
                return;
            }
        }
        const heroNo = hero.value.no;
        if (heroNo === 1) {
            pendingShadow.value = true;
            notify("影袭者：选择「战斗序列 +1」或「敌人 Pt -1」");
            return;
        }
        if (heroNo === 2) return;
        if (heroNo === 4) {
            pendingBackupSword.value = true;
            notify("长剑：选择要取消应用的那颗骰子");
            return;
        }
        if (heroNo === 5) {
            let converted = 0;
            invested.value = invested.value.map((item) => {
                if (item.color !== die.color || item.used || item.face !== "hit") return item;
                converted += 1;
                return { ...item, face: "crit" as const };
            });
            say(
                converted
                    ? `　E 细胞：${converted} 颗未应用的${COLOR_CN[die.color]}色【普通命中】改为【暴击】`
                    : `　E 细胞：没有可转化的${COLOR_CN[die.color]}色未应用命中`,
            );
            notify(
                converted
                    ? `E 细胞：${converted} 颗${COLOR_CN[die.color]}色命中转为暴击`
                    : "E 细胞：没有可转化的骰子",
            );
            return;
        }
        notify(`按卡面执行：${hero.value.backup}`);
    }

    /** 长剑：把某颗已应用在已击败敌人身上的骰子收回为未应用 */
    function useSword(dieId: string) {
        if (hpLossBlocked()) return;
        if (!pendingBackupSword.value) return;
        const owner = active.value.find((card) => (card.appliedDice ?? []).includes(dieId));
        const die = invested.value.find((item) => item.id === dieId);
        if (!owner || !die) return;
        owner.appliedDice = (owner.appliedDice ?? []).filter((id) => id !== dieId);
        owner.applied = Math.max(0, owner.applied - 1);
        die.used = false;
        pendingBackupSword.value = false;
        say(
            `　长剑：收回应用于「${owner.name}」的${COLOR_CN[die.color]}骰（可重新应用）`,
        );
    }

    /** 时间跳跃：忽略 1 名敌人的【特殊】/【后续】 */
    function chooseIgnoreEffect(cardUid: string) {
        if (!pendingIgnoreTarget.value) return;
        if (!chargedSlots.value.length) {
            notify("备用计划里没有骰子");
            skipIgnoreEffect();
            return;
        }
        const card = active.value.find((entry) => entry.uid === cardUid);
        if (!card) return;
        // 消耗 1 颗备用计划骰 + 使用备用计划的敌人惩罚
        useBackupDie(chargedSlots.value[0]?.index ?? 0);
        pendingIgnoreTarget.value = false;
        if (result.value) return;
        if (!card.ignoreEffect) {
            card.ignoreEffect = true;
            say(`　时间跳跃：本场交战忽略「${card.name}」的【特殊】/【后续】效果`);
        }
        combatStartEffects();
    }

    /** 时间跳跃：不使用，直接开始结算交战开始效果 */
    function skipIgnoreEffect() {
        if (!pendingIgnoreTarget.value) return;
        pendingIgnoreTarget.value = false;
        combatStartEffects();
    }

    /** 达兹特「影袭者」：+1 战斗序列 / -1 敌人 Pt，开战时生效 */
    function chooseShadow(mode: "plus" | "minus") {
        if (!pendingShadow.value) return;
        pendingShadow.value = false;
        battlePtMod.value += mode === "plus" ? 1 : -1;
        say(
            mode === "plus"
                ? `影袭者：本次战斗序列 +1 Pt（当前修正 ${battlePtMod.value > 0 ? "+" : ""}${battlePtMod.value}）`
                : `影袭者：本次战斗序列 -1 Pt（当前修正 ${battlePtMod.value > 0 ? "+" : ""}${battlePtMod.value}）`,
        );
    }

    /** 一次性物品？ */
    function isOnceItem(item: TmbItem) {
        return /【一次性】/.test(item.text);
    }

    /** 消耗掉一件一次性物品（有「可回收物品」时改弃它） */
    function consumeItem(item: TmbItem) {
        if (!isOnceItem(item)) return;
        const recycler = unlockCards.value.find((entry) => entry.no === 11 && entry.unlocked);
        if (recycler && recycler.uid !== item.uid) {
            inventory.value = inventory.value.filter((entry) => entry.uid !== recycler.uid);
            say(`　「可回收物品」被弃置，替代了「${item.name}」`);
            return;
        }
        inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
        say(`　「${item.name}」是一次性物品，已弃置`);
    }

    /** 使用背包里的物品：机械可判的自动结算，需要选目标的挂起等玩家点 */
    function useItem(itemUid: string) {
        if (hpLossBlocked()) return;
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item || item.kind !== "reward") return;
        const effect = item.effect;
        say(`使用物品「${item.name}」：${item.text}`);
        // 纳格特留存的【即时】奖励：使用时按即时奖励结算
        if (item.instant) {
            grantInstant(item.instant, item.name, false);
            consumeItem(item);
            return;
        }
        if (!effect) {
            say("　这条效果请按卡面手动结算");
            consumeItem(item);
            return;
        }
        if (effect.kind === "heal") {
            hp.value = Math.min(HP_CAP, hp.value + effect.amount);
            say(`　生命 +${effect.amount}（❤ ${hp.value}）`);
            consumeItem(item);
            return;
        }
        if (effect.kind === "recoverUpTo") {
            const dice = spent.value.slice(0, effect.amount);
            if (!dice.length) {
                say("　消耗区没有骰子");
            } else {
                const ids = new Set(dice.map((die) => die.id));
                spent.value = spent.value.filter((die) => !ids.has(die.id));
                pool.value = [
                    ...pool.value,
                    ...dice.map((die) => ({ ...die, face: null, used: false })),
                ];
                say(`　${dice.length} 颗骰子回到骰池`);
            }
            consumeItem(item);
            return;
        }
        if (effect.kind === "recoverAbolished") {
            const dice = abolished.value.slice(0, effect.amount);
            if (!dice.length) {
                say("　没有已废除的骰子");
            } else {
                const ids = new Set(dice.map((die) => die.id));
                abolished.value = abolished.value.filter((die) => !ids.has(die.id));
                pool.value = [
                    ...pool.value,
                    ...dice.map((die) => ({ ...die, face: null, used: false })),
                ];
                say(`　${dice.length} 颗已废除的骰子回到骰池`);
            }
            consumeItem(item);
            return;
        }
        if (effect.kind === "shield") {
            shieldArmed.value = true;
            say("　本场交战的承受伤害环节不再受到伤害");
            consumeItem(item);
            return;
        }
        if (effect.kind === "copyInstant") {
            copyInstantArmed.value = true;
            say("　故障机械：下一次【即时】奖励会再获得一次");
            return;
        }
        if (effect.kind === "unlockStock") {
            const target = inventory.value.find(
                (entry) => entry.kind === "unlock" && !entry.unlocked,
            );
            if (!target) {
                notify("库存里没有可解锁的解锁遭遇");
                return;
            }
            target.unlocked = true;
            say(`　解锁「${target.name}」`);
            consumeItem(item);
            return;
        }
        if (effect.kind === "finishOff") {
            const target = aliveCards.value.find(
                (card) => card.life <= effect.threshold && !card.isDictator,
            );
            if (!target) {
                notify(`没有生命 ≤ ${effect.threshold} 的敌人`);
                return;
            }
            pendingItemTarget.value = { itemUid, kind: "finishOff" };
            notify(`选择要击败的敌人（生命 ≤ ${effect.threshold}）`);
            return;
        }
        if (effect.kind === "defeatEnemy") {
            pendingItemTarget.value = { itemUid, kind: "defeat" };
            notify("选择要击败并弃置的非独裁者敌人");
            return;
        }
        if (effect.kind === "ignoreEffect") {
            if (effect.scope === "followup") {
                if (phase.value !== "settle" || settleStep.value !== 2) {
                    notify("「海藻飘带 / 乌木之魂」只能在后续效果环节使用");
                    return;
                }
                pendingItemTarget.value = { itemUid, kind: "ignoreFollowup" };
                notify("选择要忽略【后续】的敌人");
                return;
            }
            pendingItemTarget.value = { itemUid, kind: "ignore" };
            notify("选择要忽略效果的敌人");
            return;
        }
        if (effect.kind === "recoverColor") {
            pendingItemTarget.value = { itemUid, kind: "recoverColor" };
            notify("选择要恢复的颜色");
            return;
        }
        if (effect.kind === "toBackup") {
            pendingItemTarget.value = { itemUid, kind: "toBackup" };
            notify("选择要放进备用计划的骰子");
            return;
        }
        if (effect.kind === "backupExpand" || effect.kind === "damageReduce") {
            say("　这件物品是持续生效的，放在背包里就会一直起作用");
            return;
        }
        if (effect.kind === "scout") {
            if (!restPending.value) {
                notify("「高级鱼竿」只能在清理环节（选择休息 / 侦查时）使用");
                return;
            }
            extraScouts.value += day.value;
            say(`　高级鱼竿：本次清理可以额外侦查 ${extraScouts.value} 次`);
            consumeItem(item);
            return;
        }
        if (effect.kind === "transferDamage") {
            pendingItemTarget.value = { itemUid, kind: "transfer" };
            notify("香蕉薰：选择要转移的伤害（来源 → 目标）");
            return;
        }
        say("　这条效果请按卡面手动结算");
        consumeItem(item);
    }

    /** 闪电手杖（解锁遭遇 10）：可把某颜色所有未命中改成【普通命中】的颜色 */
    const staffColors = computed(() => {
        if (!unlockCards.value.some((item) => item.no === 10 && item.unlocked)) return [];
        const poolColors = new Set(pool.value.map((die) => die.color));
        return [...new Set(
            invested.value
                .filter((die) => die.face === "miss" && !die.used && poolColors.has(die.color))
                .map((die) => die.color),
        )];
    });

    /** 闪电手杖：消耗骰池里 1 颗该颜色的骰子，把该颜色所有未命中改成【普通命中】 */
    function useStaff(color: DieColor) {
        if (!unlockCards.value.some((item) => item.no === 10 && item.unlocked)) {
            notify("还没有解锁「闪电手杖」");
            return;
        }
        const die = pool.value.find((entry) => entry.color === color);
        if (!die) {
            notify("骰池里没有这个颜色的骰子");
            return;
        }
        const misses = invested.value.filter(
            (entry) => entry.color === color && entry.face === "miss" && !entry.used,
        );
        if (!misses.length) {
            notify("激活区没有这个颜色的未命中");
            return;
        }
        const ids = new Set(misses.map((entry) => entry.id));
        pool.value = pool.value.filter((entry) => entry.id !== die.id);
        spent.value = [...spent.value, { ...die, face: null, used: false }];
        invested.value = invested.value.map((entry) =>
            ids.has(entry.id) ? { ...entry, face: "hit" } : entry,
        );
        say(
            `闪电手杖：消耗 1 颗${COLOR_CN[color]}骰，把 ${misses.length} 个未命中改为【普通命中】`,
        );
    }

    /** 辛德（独裁者 2）：可以把骰子的数值 -1，换任意一种属性 +1 */
    const xindeCandidates = computed(() =>
        endgame.value && dictator.value.no === 2
            ? invested.value.filter((die) => !die.used && damageOf(die.face) > 0)
            : [],
    );

    function xindePick(dieId: string) {
        if (!xindeCandidates.value.some((die) => die.id === dieId)) return;
        xindeDie.value = xindeDie.value === dieId ? null : dieId;
    }

    function xindeGain(kind: "hp" | "strategy" | "recover") {
        const die = invested.value.find((entry) => entry.id === xindeDie.value);
        if (!die) return;
        const before = damageOf(die.face);
        die.face = before >= 2 ? "hit" : "miss";
        xindeDie.value = null;
        applyAttr(kind, 1);
        say(
            `辛德：${COLOR_CN[die.color]}骰数值 ${before} → ${damageOf(die.face)}，${kind === "hp" ? "【生命】" : kind === "strategy" ? "【策略】" : "【恢复】"} +1`,
        );
    }

    /** 香蕉薰：可选的「来源 → 目标」组合 */
    const transferOptions = computed(() => {
        if (pendingItemTarget.value?.kind !== "transfer") return [];
        const list: {
            sourceUid: string;
            victimUid: string;
            sourceName: string;
            victimName: string;
            amount: number;
        }[] = [];
        const alive = aliveCards.value;
        for (const source of alive) {
            if (source.applied <= 0) continue;
            for (const victim of alive) {
                if (victim.uid === source.uid) continue;
                if (victim.life > source.applied) continue;
                list.push({
                    sourceUid: source.uid,
                    victimUid: victim.uid,
                    sourceName: source.name,
                    victimName: victim.name,
                    amount: source.applied,
                });
            }
        }
        return list;
    });

    /** 香蕉薰：执行一笔转移 */
    function resolveTransfer(sourceUid: string, victimUid: string) {
        const pending = pendingItemTarget.value;
        if (!pending || pending.kind !== "transfer") return;
        const item = inventory.value.find((entry) => entry.uid === pending.itemUid);
        const source = active.value.find((card) => card.uid === sourceUid);
        const victim = active.value.find((card) => card.uid === victimUid);
        if (!item || !source || !victim) return;
        const amount = source.applied;
        victim.life = Math.max(0, victim.life - amount);
        say(`　香蕉薰：把「${source.name}」身上的 ${amount} 点伤害转给「${victim.name}」`);
        if (victim.life <= 0) defeat(victim);
        pendingItemTarget.value = null;
        consumeItem(item);
    }

    /** 物品需要选目标的等待中：可选目标 */
    const pendingItemCards = computed(() => {
        const pending = pendingItemTarget.value;
        if (!pending) return [];
        if (pending.kind === "defeat") {
            return active.value.filter((card) => !card.defeated && !card.isDictator);
        }
        if (pending.kind === "finishOff") {
            return active.value.filter((card) => !card.defeated && !card.isDictator && card.life <= 1);
        }
        if (pending.kind === "ignore") {
            return aliveCards.value.filter((card) => !card.ignoreEffect);
        }
        if (pending.kind === "ignoreFollowup") {
            return aliveCards.value.filter(
                (card) => card.effect?.includes("【后续】") && !card.ignoreFollowup,
            );
        }
        return [];
    });

    /** 物品需要选目标：点某张卡完成结算 */
    function resolveItemTarget(cardUid: string) {
        const pending = pendingItemTarget.value;
        if (!pending) return;
        const item = inventory.value.find((entry) => entry.uid === pending.itemUid);
        const card = active.value.find((entry) => entry.uid === cardUid);
        if (!item || !card) return;
        if (pending.kind === "defeat" || pending.kind === "finishOff") {
            card.life = 0;
            defeat(card);
            say(`　「${item.name}」击败了「${card.name}」`);
        } else if (pending.kind === "ignore") {
            card.ignoreEffect = true;
            say(`　「${item.name}」：本场交战忽略「${card.name}」的效果`);
        } else if (pending.kind === "ignoreFollowup") {
            card.ignoreFollowup = true;
            say(`　「${item.name}」：本次后续环节忽略「${card.name}」的【后续】`);
        }
        pendingItemTarget.value = null;
        consumeItem(item);
        if (phase.value === "settle" && settleStep.value === 2 && !result.value) {
            runSettlement();
        }
    }

    /** 物品需要选颜色：恢复该颜色所有已消耗骰子 */
    function resolveItemColor(color: DieColor) {
        const pending = pendingItemTarget.value;
        if (!pending || pending.kind !== "recoverColor") return;
        const item = inventory.value.find((entry) => entry.uid === pending.itemUid);
        const dice = spent.value.filter((die) => die.color === color);
        if (!dice.length) {
            notify(`消耗区没有${COLOR_CN[color]}色骰子`);
            return;
        }
        const ids = new Set(dice.map((die) => die.id));
        spent.value = spent.value.filter((die) => !ids.has(die.id));
        pool.value = [
            ...pool.value,
            ...dice.map((die) => ({ ...die, face: null, used: false })),
        ];
        say(`　特瓦伦宝石：恢复 ${dice.length} 颗${COLOR_CN[color]}色骰子`);
        pendingItemTarget.value = null;
        if (item) consumeItem(item);
    }

    /** 物品需要选骰子：放进备用计划（听觉传感器） */
    function resolveItemBackup(dieId: string) {
        const pending = pendingItemTarget.value;
        if (!pending || pending.kind !== "toBackup") return;
        const item = inventory.value.find((entry) => entry.uid === pending.itemUid);
        const fromAbolished = abolished.value.find((die) => die.id === dieId);
        const fromSpent = spent.value.find((die) => die.id === dieId);
        const die = fromAbolished ?? fromSpent;
        if (!die) return;
        const slot =
            backup.value.find((entry) => entry.color === die.color && !entry.dice.length) ??
            backup.value.find((entry) => entry.color === null && !entry.dice.length);
        if (!slot) {
            notify("没有可用的骰槽（同色槽已被占用或颜色不匹配）");
            return;
        }
        slot.dice = [...slot.dice, { ...die, face: null, used: false }];
        if (fromAbolished) abolished.value = abolished.value.filter((item2) => item2.id !== dieId);
        else spent.value = spent.value.filter((item2) => item2.id !== dieId);
        say(`　${COLOR_CN[die.color]}骰放入备用计划（${backupCharged.value}/${backup.value.length}）`);
        pendingItemTarget.value = null;
        if (item) consumeItem(item);
    }

    /** 取消物品的目标选择 */
    function cancelItemTarget() {
        pendingItemTarget.value = null;
    }

    /** 后续环节：不打出「忽略【后续】」物品，直接继续结算 */
    function skipFollowupItem() {
        if (phase.value !== "settle" || settleStep.value !== 2) return;
        if (!followupOffered.value) return;
        runSettlement();
    }

    /** 可放进备用计划的骰子（听觉传感器用） */
    const itemBackupDice = computed(() => [...abolished.value, ...spent.value]);

    /** 丢弃背包里的物品 */
    function discardItem(itemUid: string) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item) return;
        inventory.value = inventory.value.filter((entry) => entry.uid !== itemUid);
        say(`丢弃「${item.name}」`);
    }

    /** 把已选骰子放到解锁遭遇上，攒够就解锁；骰槽有颜色，只能放同色骰子 */
    function claimUnlock(itemUid: string, dieIds: string[]) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item || item.kind !== "unlock" || item.unlocked) return;
        const need = item.need ?? item.slotColors?.length ?? 3;
        const slots = item.slotColors ?? [];
        // 剩余空槽的颜色（把已放的骰子按顺序冲掉）
        const open = [...slots];
        for (const color of item.placed) {
            const index = open.indexOf(color);
            if (index >= 0) open.splice(index, 1);
        }
        const picked: DieState[] = [];
        for (const id of dieIds) {
            const die = invested.value.find((entry) => entry.id === id);
            if (!die || die.used) continue;
            if (slots.length) {
                const index = open.indexOf(die.color);
                if (index < 0) continue;
                open.splice(index, 1);
            }
            picked.push(die);
            if (item.placed.length + picked.length >= need) break;
        }
        if (!picked.length) {
            notify(
                slots.length
                    ? `这里还缺${open.map((c) => COLOR_CN[c]).join(" / ")}色骰子`
                    : "先在激活区选中若干骰子",
            );
            return;
        }
        invested.value = invested.value.filter((die) => !picked.includes(die));
        spent.value = [...spent.value, ...picked.map((die) => ({ ...die, face: null, used: false }))];
        item.placed = [...item.placed, ...picked.map((die) => die.color)];
        say(`解锁遭遇「${item.name}」：放置 ${item.placed.length}/${need} 颗骰子`);
        if (item.placed.length >= need) {
            item.unlocked = true;
            syncBackupSlots();
            say(`「${item.name}」已解锁：${item.text}`);
            notify(`解锁成功：${item.name}`);
        }
    }

    /* ---------- 结算 ---------- */
    function toSettlement() {
        if (hpLossBlocked()) return;
        if (phase.value !== "strategy" || result.value) return;
        if (pendingAttr.value) return;
        if (pendingIgnoreTarget.value) {
            notify("先处理「时间跳跃」的选择");
            return;
        }
        if (oxidizerPicks.value > 0) {
            notify("先选择氧化本次启用的技能");
            return;
        }
        if (pendingSwap.value) {
            notify("先处理「抓取 / 索取」的互换选择");
            return;
        }
        phase.value = "settle";
        settleStep.value = 1;
        runSettlement();
    }

    function damageHero(amount: number, why: string) {
        say(`${why}：承受 ${amount} 点伤害`);
        loseHp(amount, why);
        if (hp.value < 1) finish("lose");
    }

    function runSettlement() {
        while (phase.value === "settle" && !result.value) {
            if (pendingHpLoss.value.length) return;
            const step = settleStep.value;
            if (step === 1) {
                // 首个应用骰子环节结束时的敌人效果
                if (combatNo.value === 1) {
                    if (enemyAlive("怨恨幼崽")) {
                        say("怨恨幼崽：首个应用骰子环节结束");
                        loseHp(1, "怨恨幼崽");
                        if (result.value) return;
                    }
                    if (enemyAlive("恐狼")) {
                        say("恐狼：首个应用骰子环节结束");
                        loseHp(2, "恐狼");
                        if (result.value) return;
                    }
                }
                // 触手 5：所有【深海生物】的【敌人伤害】+1
                const deepSeaBuff = tentacleAlive(5) ? 1 : 0;
                let total =
                    aliveCards.value.reduce(
                        (sum, card) =>
                            sum + card.damage + (deepSeaBuff && card.type === "深海生物" ? 1 : 0),
                        0,
                    ) - damageReduction.value;
                total = Math.max(0, total);
                if (shieldArmed.value) {
                    say("强化盾牌：本场交战的承受伤害被完全忽略");
                    shieldArmed.value = false;
                    total = 0;
                }
                // 达兹特「阿尔法狼」：有 2 名及以上激活的敌人（含已被击败）则伤害 -1
                if (hero.value.no === 1 && active.value.length >= 2 && total > 0) {
                    total = Math.max(0, total - 1);
                    say("阿尔法狼：激活敌人 ≥ 2，承受的伤害 -1");
                }
                if (total > 0) damageHero(total, "承受伤害环节");
                else say("承受伤害环节：没有未击败的卡");
                // 达兹特「恐狼」：若等量伤害足以击败 1 名敌人，则对其造成该等量伤害
                if (hero.value.no === 1 && enhanced.value && total > 0 && !result.value) {
                    const victim = aliveCards.value
                        .filter((card) => card.life <= total)
                        .sort((a, b) => a.life - b.life)[0];
                    if (victim) {
                        victim.life = Math.max(0, victim.life - total);
                        say(`恐狼：把 ${total} 点伤害反射给「${victim.name}」`);
                        if (victim.life <= 0) defeat(victim);
                    }
                }
                // 帕奇斯「回复」：承受伤害环节掉血后可以恢复最弱的骰子
                if (hero.value.no === 5 && total > 0 && !result.value) {
                    const order: DieColor[] = ["yellow", "green", "blue", "purple", "red"];
                    const weakest = [...spent.value].sort(
                        (a, b) => order.indexOf(a.color) - order.indexOf(b.color),
                    )[0];
                    if (weakest) {
                        spent.value = spent.value.filter((die) => die.id !== weakest.id);
                        pool.value = [
                            ...pool.value,
                            { ...weakest, face: null, used: false },
                        ];
                        say(`回复：掉血后恢复最弱的骰子（${COLOR_CN[weakest.color]}骰）`);
                    }
                }
                if (result.value) return;
                // G-800：承受伤害环节结束时，若已被击败但还有其他未击败的敌人则复活
                const g800 = active.value.find(
                    (card) => card.name === "G-800" && card.defeated && !card.ignoreEffect,
                );
                if (g800 && aliveCards.value.length > 0) {
                    g800.defeated = false;
                    g800.life = g800.maxLife;
                    kills.value = Math.max(0, kills.value - 1);
                    say("　G-800：还有其他未被击败的敌人，重新站了起来");
                }
                // 触手 4：承受伤害环节后被击败
                for (const card of aliveCards.value.filter(
                    (item) => item.tentacle && item.no === 4,
                )) {
                    card.life = 0;
                    defeat(card);
                    say("　触手 4：承受伤害环节后被击败");
                }
                if (result.value) return;
                // 辛德：每个应用骰子的环节结束时，任意一种属性 -2
                if (endgame.value && dictator.value.no === 2) {
                    settleStep.value = 2;
                    requestAttrLoss("辛德", 2);
                    return;
                }
                settleStep.value = 2;
                continue;
            }
            if (step === 2) {
                const followups = active.value.filter(
                    (card) =>
                        card.effect?.includes("【后续】") &&
                        !card.ignoreEffect &&
                        !card.ignoreFollowup,
                );
                // 手上若有「忽略【后续】」的物品，先停下来问一次
                const canIgnore = inventory.value.some(
                    (item) =>
                        item.effect?.kind === "ignoreEffect" &&
                        item.effect.scope === "followup",
                );
                if (!followupOffered.value && canIgnore && followups.length) {
                    followupOffered.value = true;
                    say("后续效果环节：可以先打出「海藻飘带」忽略 1 名敌人的【后续】");
                    return;
                }
                followupOffered.value = false;
                for (const card of followups) {
                    say(`后续效果 · ${card.name}：${card.effect}`);
                    resolveFollowup(card);
                    if (result.value) return;
                }
                if (!followups.length) say("后续效果：无");
                settleStep.value = 3;
                continue;
            }
            if (step === 3) {
                // 和大恶棍说拜拜：废除应用于目标的暴击
                if (noCritTargetUid.value) {
                    const target = active.value.find((card) => card.uid === noCritTargetUid.value);
                    const quota = target?.applied ?? 0;
                    if (quota > 0) {
                        const victims = invested.value
                            .filter((die) => die.face === "crit")
                            .slice(0, quota);
                        if (victims.length) {
                            invested.value = invested.value.filter((die) => !victims.includes(die));
                            abolished.value = [
                                ...abolished.value,
                                ...victims.map((die) => ({ ...die, face: null, used: false })),
                            ];
                            say(
                                `　和大恶棍说拜拜：废除应用于「${target?.name}」的 ${victims.length} 个暴击`,
                            );
                        }
                    }
                    noCritTargetUid.value = null;
                }
                spent.value = [
                    ...spent.value,
                    ...invested.value.map((die) => ({ ...die, used: false })),
                ];
                say(`消耗 ${invested.value.length} 颗骰子`);
                invested.value = [];
                const skipRecover = aliveCards.value.some(
                    (card) => /跳过恢复/.test(card.effect ?? "") && !card.ignoreEffect,
                );
                if (skipRecover) {
                    say("有敌人的效果要求跳过恢复骰子环节");
                    settleStep.value = 5;
                    continue;
                }
                if (!spent.value.length || recoverRate.value <= 0) {
                    settleStep.value = 5;
                    continue;
                }
                recoveredThisStep.value = 0;
                settleStep.value = 4;
                say(`恢复环节：点击消耗区的骰子恢复，至多 ${recoverRate.value} 颗`);
                return;
            }
            if (step === 4) {
                settleStep.value = 5;
                continue;
            }
            if (step === 5) {
                // 只有物品奖励（【持续】/【一次性】）才进库存；【即时】奖励在击败时已经结算
                for (const card of active.value.filter((c) => c.defeated && c.reward && c.item)) {
                    const name = itemNameOf(card.reward!);
                    inventory.value = [
                        ...inventory.value,
                        {
                            uid: uid("reward"),
                            kind: "reward",
                            name,
                            text: card.reward!,
                            placed: [],
                            effect: TMB_ITEM_EFFECTS[name],
                        },
                    ];
                    say(`收下物品奖励：${card.reward}`);
                }
                syncBackupSlots();
                settleStep.value = 6;
                continue;
            }
            // 第 6 步：清理
            const defeated = active.value.filter((card) => card.defeated && !card.isDictator);
            // 交战结束时的敌人效果
            const firstCombatOver = combatNo.value === 1;
            if (firstCombatOver) {
                for (const name of ["幼龙", "迷你龙"]) {
                    if (!enemyAlive(name)) continue;
                    say(`${name}：首场交战结束`);
                    applyAttr("strategy", -1);
                }
            }
            const lieutenant = defeated.find((card) => card.name === "狗头人中尉");
            if (
                lieutenant &&
                aliveCards.value.some((card) => card.uid !== lieutenant.uid && !card.defeated)
            ) {
                say("狗头人中尉：已击败它但战斗未结束");
                loseHp(1, "狗头人中尉");
                if (result.value) return;
            }
            active.value = active.value.filter((card) => !card.defeated || card.isDictator);
            if (defeated.length) say(`清理：弃置 ${defeated.length} 张已被击败的敌人`);

            if (endgame.value) {
                if (aliveCards.value.length) {
                    combatNo.value += 1;
                    settleStep.value = 1;
                    startStrategy();
                }
                return;
            }
            if (!aliveCards.value.length) {
                restPending.value = true;
                bannedColors.value = [];
                banFirstCombat.value = false;
                phase.value = "activate";
                // 费格慕特「时间巧手」：清理环节可侦查至多 3 次
                if (hero.value.no === 2) {
                    extraScouts.value += 3;
                    say("时间巧手：本次清理可以侦查至多 3 次");
                }
                say("所有敌人已被击败：请选择休息或侦查（本场战斗结束）");
                return;
            }
            combatNo.value += 1;
            settleStep.value = 1;
            startStrategy();
            return;
        }
    }

    function recoverPick(dieId: string) {
        if (hpLossBlocked()) return;
        if (phase.value !== "settle" || settleStep.value !== 4) return;
        if (recoveredThisStep.value >= recoverRate.value) return;
        const die = spent.value.find((item) => item.id === dieId);
        if (!die) return;
        spent.value = spent.value.filter((item) => item.id !== dieId);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        recoveredThisStep.value += 1;
        say(
            `恢复 1 颗${COLOR_CN[die.color]}骰（${recoveredThisStep.value}/${recoverRate.value}）`,
        );
        // 恢复值已用满，或消耗区已空，都自动继续
        if (
            recoveredThisStep.value >= recoverRate.value ||
            !spent.value.length
        ) {
            settleStep.value = 5;
            runSettlement();
        }
    }

    function settleNext() {
        if (hpLossBlocked()) return;
        if (phase.value !== "settle" || result.value) return;
        if (settleStep.value === 4) {
            settleStep.value = 5;
            runSettlement();
        }
    }

    /* ---------- 休息 / 侦查 / 下一天 ---------- */
    function rest() {
        if (hpLossBlocked()) return;
        if (!restPending.value) return;
        const before = hp.value;
        hp.value = Math.min(HP_CAP, hp.value + 1);
        say(`休息：生命 ${before} → ${hp.value}`);
        nextDay();
    }

    function scout(which: "one" | "five" | "encounter") {
        if (hpLossBlocked()) return;
        if (!restPending.value) return;
        // 高级鱼竿 / 时间巧手：本次清理可以额外侦查
        const fromExtra = extraScouts.value > 0;
        if (which === "one") {
            const card = one.value.shift();
            if (!card) {
                notify("1Pt 堆已经空了");
                return;
            }
            scouted.value.one = [card, ...scouted.value.one];
            say(`侦查：把 1Pt 堆顶部「${card.name}」移到「侦查后 1Pt」堆顶`);
        } else if (which === "five") {
            const card = five.value.shift();
            if (!card) {
                notify("5Pt 堆已经空了");
                return;
            }
            scouted.value.five = [card, ...scouted.value.five];
            say(`侦查：把 5Pt 堆顶部「${card.name}」移到「侦查后 5Pt」堆顶`);
        } else {
            const card = encounters.value.shift();
            if (!card) {
                notify("遭遇牌堆已经空了");
                return;
            }
            scouted.value.encounter = [card, ...scouted.value.encounter];
            lastEncounter.value = card;
            say(`侦查：把遭遇堆顶部「${card.name}」移到「侦查后遭遇」堆顶`);
            // 侦查莫尔诺遭遇要结算惩罚；小型观测镜 / 时间领主可以免疫
            const immune =
                unlockCards.value.some((item) => item.no === 12 && item.unlocked) ||
                (enhanced.value && hero.value.no === 2);
            if (card.kind === "morno" && card.scoutPenalty && !immune) {
                pendingScout.value = card;
                notify("侦查惩罚：先选择如何支付");
                return;
            }
            if (card.kind === "morno" && card.scoutPenalty) {
                say("　小型观测镜 / 时间领主：忽略莫尔诺遭遇的侦查惩罚");
            }
        }
        if (fromExtra && extraScouts.value > 1) {
            extraScouts.value -= 1;
            say(`还能额外侦查 ${extraScouts.value} 次`);
            return;
        }
        extraScouts.value = 0;
        nextDay();
    }

    function nextDay() {
        if (result.value) return;
        restPending.value = false;
        bannedColors.value = [];
        banFirstCombat.value = false;
        pendingEncounter.value = null;
        pendingScout.value = null;
        pendingDart.value = false;
        pendingAttr.value = null;
        investCap.value = null;
        lastEncounter.value = null;
        day.value += 1;
        settleStep.value = 1;
        battleTarget.value = 0;
        combatNo.value = 0;
        active.value = [];
        throwsUsed.value = 0;
        phase.value = "activate";
        battleKills.value = 0;
        pendingDraw.value = null;
        say(
            `第 ${day.value} 天：请选择遭遇或战斗${endgameDue.value ? "（已达独裁者最小天数，必须开战）" : ""}`,
        );
        // 遭遇牌堆空了就没有「遭遇」这个选项，直接进入战斗
        if (!hasEncounters.value) {
            say("遭遇牌堆已空，跳过选择，直接进入战斗");
            startBattle();
        }
    }

    function finish(outcome: "win" | "lose") {
        if (result.value) return;
        result.value = outcome;
        phase.value = "over";
        say(outcome === "win" ? "击败独裁者，胜利！" : "❤ 低于 1，失败");
        // 回放中只还原胜负画面与日志，不写记录、不改难度等级
        if (replayMode.value) {
            const played = level.value;
            const next = Math.max(1, Math.min(5, played + (outcome === "win" ? 1 : -1)));
            if (next !== played) say(`难度等级：${played} → ${next}`);
            return;
        }
        // 难度等级：赢一局升一级、输一局降一级（1~5）
        const before = level.value;
        const replayData = exportReplay(before);
        level.value = Math.max(1, Math.min(5, level.value + (outcome === "win" ? 1 : -1)));
        if (level.value !== before) {
            say(`难度等级：${before} → ${level.value}`);
        }
        clearSave();
        useTmbRecord().add({
            time: Date.now(),
            hero: hero.value.name,
            dictator: dictator.value.name,
            days: day.value,
            kills: kills.value,
            win: outcome === "win",
            dictatorEncounters: dictatorEncounters.value,
            level: before,
            replayV2: replayData ?? undefined,
        });
    }


    /* ---------- 回放接口 ---------- */
    function startNewGame(pick?: { hero?: number; dictator?: number; level?: number }) {
        cancelReplayRolls();
        resetRandomEnv();
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        liveActions = [];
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
        liveDictatorNo = dictatorNo.value;
        liveLevel = level.value;
    }

    function exportReplay(levelOverride?: number): TmbReplayV2 | null {
        if (!replayAvailable) return null;
        return {
            version: 1,
            hero: liveHeroNo,
            dictator: liveDictatorNo,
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

    async function rebuildReplay(replay: TmbReplayV2): Promise<boolean> {
        if (!replay || replay.version !== 1) return false;
        cancelReplayRolls();
        resetRandomEnv();
        replayMode.value = true;
        applyingFrame = true;
        replayFrames.value = [];
        replayIndex.value = 0;
        const frames: TmbReplayFrame[] = [];
        try {
            replayCtx = { rand: [...(replay.startRand ?? [])], rolls: [] };
            setStrongRandomSink(null);
            setStrongRandomSource(() => {
                const value = replayCtx?.rand.shift();
                return value === undefined ? 0.5 : value;
            });
            newGame({
                hero: replay.hero,
                dictator: replay.dictator,
                level: replay.level,
            });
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
        applyingFrame = true;
        try {
            restore(frames[0]!.state);
        } finally {
            applyingFrame = false;
        }
        return true;
    }

    /** 把某一帧的存档灌回 store */
    function applyReplayFrame(frame: TmbReplayFrame) {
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
        hp.value = 0;
        day.value = 1;
        active.value = [];
        one.value = [];
        five.value = [];
        encounters.value = [];
        pool.value = [];
        invested.value = [];
        spent.value = [];
        inventory.value = [];
        backup.value = [];
        pendingRewards.value = [];
        pendingItemTarget.value = null;
        pendingEncounter.value = null;
        log.value = [];
        notice.value = null;
    }

    function exitReplay() {
        resetRandomEnv();
        replayFrames.value = [];
        replayIndex.value = 0;
        replayMode.value = false;
        resetToSetup();
        // 恢复被回放重建改写的设置项
        if (liveHeroNo) heroNo.value = liveHeroNo;
        if (liveDictatorNo) dictatorNo.value = liveDictatorNo;
        level.value = liveLevel;
    }

    const actionFns = {
        drawEncounter,
        chooseMorno,
        startBattle,
        drawBattleCard,
        autoDrawRest,
        cancelDraw,
        finishDraw,
        swapWithPile,
        skipSwap,
        payHpLoss,
        toggleInvest,
        rollInvested,
        applyDice,
        chargeBackup,
        flipHero,
        useBackup,
        useItem,
        discardItem,
        resolveItemTarget,
        resolveItemColor,
        resolveItemBackup,
        cancelItemTarget,
        chooseShadow,
        chooseIgnoreEffect,
        skipIgnoreEffect,
        useSword,
        gainRewardInstant,
        keepRewardAsItem,
        steamRobot,
        gainRewardStat,
        gainRewardBackup,
        scoutReward,
        dropReward,
        claimUnlock,
        toSettlement,
        recoverPick,
        settleNext,
        rest,
        scout,
        nextDay,
        resolveScout,
        throwDarts,
        chooseAttrLoss,
        chooseItemLoss,
        pickOxidizerSkill,
        useStaff,
        xindePick,
        xindeGain,
        resolveTransfer,
        skipFollowupItem,
        freeScout,
    };
    const rawApi: Record<string, (...args: any[]) => any> = actionFns;
    const actions = wrapAll(actionFns);
    return {
        heroNo,
        dictatorNo,
        hero,
        dictator,
        enhanced,
        strategyRate,
        recoverRate,
        inventoryCap,
        day,
        hp,
        phase,
        settleStep,
        throwsUsed,
        throwsLeft,
        recoveredThisStep,
        endgame,
        battleTarget,
        combatNo,
        restPending,
        bannedColors,
        pendingEncounter,
        lastEncounter,
        one,
        five,
        encounters,
        active,
        pool,
        invested,
        spent,
        abolished,
        inventory,
        backup,
        kills,
        dictatorEncounters,
        log,
        result,
        notice,
        aliveCards,
        pileTops,
        hasEncounters,
        endgameDue,
        backupCharged,
        canFlip,
        unlockCards,
        rewards,
        aliveTentacles,
        pendingScout,
        pendingDart,
        pendingAttr,
        investCap,
        pendingShadow,
        battlePtMod,
        pendingRewards,
        pendingBackupSlot,
        pendingIgnoreTarget,
        pendingBackupSword,
        pendingSwap,
        swapCandidates,
        pendingHpLoss,
        staffColors,
        xindeCandidates,
        xindeDie,
        followupOffered,
        pendingFreeScout,
        discardedEncounters,
        pendingItemTarget,
        pendingItemCards,
        itemBackupDice,
        transferOptions,
        OXIDIZER_SKILLS,
        shieldArmed,
        damageReduction,
        backupExtraSlots,
        extraScouts,
        level,
        scouted,
        pendingDraw,
        drawPiles,
        oxidizerPicks,
        oxidizerSkills,
        chargedSlots,
        swordDice,
        ignoreTargets,
        bonusStrategy,
        bonusRecover,
        savedInfo,
        newGame: startNewGame,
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

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useTmbGame, import.meta.hot));
}
