import { computed, markRaw, ref, shallowRef } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import { shuffle } from "@/utils/utils";
import { mulberry32, randomSeed } from "./rng";
import {
    ADVANCED_LOCATION_CHOICES,
    PLANS,
    SOLO_LOCATION_LINE,
    aiDef,
    locationDef,
    planDef,
    type AiId,
} from "../data/cards";
import { useMintRecord, type MintRecord } from "../data/record";
import {
    DEFAULT_DIFFICULTY,
    MINT_TOTAL,
    SOLO_SUPPLY_SIZE,
    aiCanAfford,
    builderCost,
    cardMints,
    cardPoints,
    countBuildings,
    findDifficulty,
    hasBuilt,
    pickAiSupplierCard,
    planValue,
    recycleGain,
    supplierCost,
    totalScore,
} from "./rules";
import type {
    ActionResult,
    AiMove,
    AiState,
    CardInstance,
    DifficultyId,
    LocationState,
    LogTone,
    MintState,
    Owner,
    PlaceCheck,
    PlaceChoices,
    SlotState,
} from "./types";

export const MINT_SAVE_KEY = "mintworks:save";
const SAVE_VERSION = 1;
const MAX_LOG = 320;

let logId = 0;
let uidSeq = 0;

/**
 * 卡牌 uid 用对局内自增序号生成（newGame 时清零），
 * 这样同一 seed 重建时每张卡的 uid 与原局完全一致，回放里的选牌操作才能对上。
 */
function mkUid() {
    uidSeq += 1;
    return `c${uidSeq.toString(36)}`;
}

/** 一局里的一个玩家操作。AI 回合是确定性的，回放只需保存玩家的放置/跳过 */
export type MintAction =
    | { t: "place"; no: number; choices: PlaceChoices }
    | { t: "pass" }
    | { t: "skipRound" };

/** 回放的一帧：操作描述 + 完整局面（markRaw 避免深度代理） */
export interface MintReplayFrame {
    label: string;
    state: MintState;
}

/** 回放数据：seed + 开局设置 + 玩家行动序列 */
export interface MintReplayV2 {
    version: 1;
    seed: number;
    persona: AiId;
    advancedNo: number | null;
    difficulty: DifficultyId;
    actions: MintAction[];
}

function emptyState(): MintState {
    return {
        version: SAVE_VERSION,
        savedAt: 0,
        startedAt: 0,
        phase: "setup",
        round: 1,
        turn: "player",
        firstPlayer: "player",
        pendingFirstPlayer: "player",
        player: { mints: 0, cards: [] },
        ai: { mints: 0, cards: [], persona: "rachael" },
        locations: [],
        deck: [],
        supply: [],
        burned: 0,
        log: [],
        endReason: null,
        forcedWinner: null,
        result: null,
        advancedNo: null,
        difficulty: DEFAULT_DIFFICULTY,
        playerPassed: false,
        aiPassed: false,
        playerSkippedRound: false,
    };
}

function makeCard(no: number): CardInstance {
    return { uid: mkUid(), no, built: false, mints: 0 };
}

function clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
}

export const useMintGame = defineStore("mintGame", () => {
    const state = ref<MintState>(emptyState());
    const record = useMintRecord();

    /* ---- 回放：seed + 行动序列 ---- */
    /** 本局随机种子；回放时用同一 seed 重建牌堆 */
    const seed = ref(0);
    const actions = ref<MintAction[]>([]);
    /** 回放模式：只读驱动局面，禁交互、不写存档、不写战绩 */
    const replayMode = ref(false);
    /** 回放帧缓存：只在重建时整体写入、之后只读 */
    const replayFrames = shallowRef<MintReplayFrame[]>([]);
    const replayIndex = ref(0);
    /** 刚写入的战绩引用，供结算弹窗「保存本局回放」补写 replayV2 */
    const lastRecord = shallowRef<MintRecord | null>(null);
    /** 新一轮开始的过场动画通知（读取存档 / 回放重建 / 复位时不触发） */
    const roundIntro = ref<{
        id: number;
        round: number;
        firstPlayer: Owner;
    } | null>(null);
    let roundIntroSeq = 0;
    function announceRound() {
        roundIntro.value = {
            id: ++roundIntroSeq,
            round: state.value.round,
            firstPlayer: state.value.firstPlayer,
        };
    }
    /** 重建期间：操作只写回放帧，不写 actions */
    let rebuildingFrames = false;
    /** 当前对局消费的随机源，newGame 时按 seed 初始化 */
    let rng: () => number = Math.random;

    /* ---------- 基础派生 ---------- */

    const persona = computed(() => aiDef(state.value.ai.persona));
    const aiInfinite = computed(() => persona.value.mints === null);
    const finished = computed(() => state.value.phase === "ended");
    const isDevelopment = computed(
        () => state.value.phase === "development",
    );
    function isEnded() {
        return state.value.phase === "ended";
    }
    const canAct = computed(
        () =>
            isDevelopment.value &&
            state.value.turn === "player" &&
            !state.value.playerPassed,
    );

    const playerScore = computed(() => totalScore(state.value.player.cards));
    const aiScore = computed(() => totalScore(state.value.ai.cards));
    /** 本局胜利目标分数（随初始难度变化） */
    const targetScore = computed(
        () => findDifficulty(state.value.difficulty).target,
    );
    const playerBuildings = computed(() =>
        countBuildings(state.value.player.cards),
    );
    const aiBuildings = computed(() => countBuildings(state.value.ai.cards));

    const playerPlans = computed(() =>
        state.value.player.cards.filter((card) => !card.built),
    );
    const aiPlans = computed(() =>
        state.value.ai.cards.filter((card) => !card.built),
    );

    const playerCardMints = computed(() =>
        cardMints(state.value.player.cards),
    );
    const aiCardMints = computed(() => cardMints(state.value.ai.cards));

    const playerMintTotal = computed(
        () => state.value.player.mints + playerCardMints.value,
    );
    const aiMintTotal = computed(() =>
        aiInfinite.value
            ? Number.POSITIVE_INFINITY
            : state.value.ai.mints + aiCardMints.value,
    );

    /** 非瑞切尔对手时，薄荷供应堆（银行）视为无限，界面也不显示银行计数 */
    const bankInfinite = computed(() => !persona.value.bankEmptyWins);

    /** 薄荷银行 = 30 - 双方持有 - 地区上 - 卡上 - 已移出游戏；非瑞切尔对局为无限 */
    const bank = computed(() => {
        if (bankInfinite.value) return Number.POSITIVE_INFINITY;
        if (state.value.phase === "setup") return MINT_TOTAL;
        const slotMints = state.value.locations.reduce(
            (sum, loc) =>
                sum +
                loc.slots.reduce((slotSum, slot) => {
                    if (!slot) return slotSum;
                    // 莫特的薄荷是无限的，不占用银行里的 30 个指示物
                    if (aiInfinite.value && slot.owner === "ai") {
                        return slotSum;
                    }
                    return slotSum + slot.mints;
                }, 0),
            0,
        );
        const onCards = state.value.player.cards.reduce(
            (sum, card) => sum + card.mints,
            0,
        ) + state.value.ai.cards.reduce((sum, card) => sum + card.mints, 0);
        const aiMints = aiInfinite.value ? 0 : state.value.ai.mints;
        return clamp(
            MINT_TOTAL -
            state.value.player.mints -
            aiMints -
            slotMints -
            onCards -
            state.value.burned,
            0,
            MINT_TOTAL,
        );
    });

    const aiMintsText = computed(() =>
        aiInfinite.value ? "∞" : String(state.value.ai.mints),
    );

    const occupiedTargets = computed(() =>
        state.value.locations
            .filter(
                (loc) =>
                    loc.open && loc.no !== 8 && loc.slots.some(Boolean),
            )
            .map((loc) => ({
                no: loc.no,
                name: locationDef(loc.no).name,
                cost: 1 + maxSpent(loc),
                owner: firstOwner(loc),
            })),
    );

    function ownerCards(owner: Owner): CardInstance[] {
        return owner === "player" ? state.value.player.cards : state.value.ai.cards;
    }

    function ownerName(owner: Owner) {
        return owner === "player" ? "你" : persona.value.name;
    }

    function otherOwner(owner: Owner): Owner {
        return owner === "player" ? "ai" : "player";
    }

    function findLocation(no: number): LocationState | undefined {
        return state.value.locations.find((loc) => loc.no === no);
    }

    function firstEmptySlot(loc: LocationState): number | null {
        const index = loc.slots.findIndex((slot) => slot === null);
        return index === -1 ? null : index;
    }

    function slotList(loc: LocationState): SlotState[] {
        return loc.slots.filter((slot): slot is SlotState => slot !== null);
    }

    function maxSpent(loc: LocationState): number {
        return slotList(loc).reduce(
            (max, slot) => Math.max(max, slot.spent),
            0,
        );
    }

    function firstOwner(loc: LocationState): Owner | null {
        return slotList(loc)[0]?.owner ?? null;
    }

    function isOccupied(loc: LocationState): boolean {
        return loc.slots.some(Boolean);
    }

    /* ---------- 日志与存档 ---------- */

    function pushLog(text: string, tone: LogTone = "info") {
        state.value.log.push({
            id: logId++,
            round: state.value.round,
            tone,
            text,
        });
        if (state.value.log.length > MAX_LOG) {
            state.value.log.splice(0, state.value.log.length - MAX_LOG);
        }
    }

    function save() {
        // 回放模式：局面由回放驱动，绝不写真实存档
        if (replayMode.value) return;
        if (
            state.value.phase === "ended" ||
            state.value.phase === "setup"
        ) {
            return;
        }
        state.value.savedAt = Date.now();
        try {
            localStorage.setItem(MINT_SAVE_KEY, JSON.stringify(state.value));
        } catch {
            // localStorage 不可用时忽略
        }
    }

    function hasSave(): boolean {
        try {
            const raw = localStorage.getItem(MINT_SAVE_KEY);
            if (!raw) return false;
            const parsed = JSON.parse(raw) as Partial<MintState>;
            return (
                parsed.version === SAVE_VERSION &&
                parsed.phase === "development" &&
                Array.isArray(parsed.locations)
            );
        } catch {
            return false;
        }
    }

    function load(): boolean {
        try {
            const raw = localStorage.getItem(MINT_SAVE_KEY);
            if (!raw) return false;
            const data = JSON.parse(raw) as MintState;
            if (data.version !== SAVE_VERSION) return false;
            if (data.phase !== "development") return false;
            // 从回放/设置页恢复真实对局时，确保退出回放状态
            replayMode.value = false;
            replayFrames.value = [];
            replayIndex.value = 0;
            roundIntro.value = null;
            state.value = data;
            state.value.turn = data.turn === "ai" ? "ai" : "player";
            state.value.difficulty = findDifficulty(data.difficulty).id;
            state.value.playerSkippedRound = !!data.playerSkippedRound;
            logId = state.value.log.reduce(
                (max, item) => Math.max(max, item.id + 1),
                0,
            );
            return true;
        } catch {
            return false;
        }
    }

    function refreshSave() {
        if (!hasSave()) {
            if (state.value.phase !== "setup") resetToSetup();
            return;
        }
        load();
    }

    function clearSave() {
        try {
            localStorage.removeItem(MINT_SAVE_KEY);
        } catch {
            // 忽略
        }
    }

    /* ---------- 开局 ---------- */

    function newGame(
        personaId: AiId,
        advancedNo: number | null = null,
        difficultyId: DifficultyId = DEFAULT_DIFFICULTY,
        fixedSeed?: number,
    ) {
        seed.value = fixedSeed ?? randomSeed();
        rng = mulberry32(seed.value);
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        actions.value = [];
        lastRecord.value = null;
        uidSeq = 0;
        const ai = aiDef(personaId);
        const difficulty = findDifficulty(difficultyId);
        const advanced =
            advancedNo !== null &&
                ADVANCED_LOCATION_CHOICES.includes(advancedNo)
                ? advancedNo
                : null;

        const deck = PLANS.map((plan) => makeCard(plan.no));
        shuffle(deck, rng);
        const supply = deck.splice(0, SOLO_SUPPLY_SIZE);

        // 难度预置：从牌堆顶拿若干张计划卡（未建成）与建筑卡（已建成）
        const dealPrebuilt = (plans: number, buildings: number): CardInstance[] => {
            const cards: CardInstance[] = [];
            for (let i = 0; i < plans; i += 1) {
                const card = deck.shift();
                if (!card) break;
                card.built = false;
                cards.push(card);
            }
            for (let i = 0; i < buildings; i += 1) {
                const card = deck.shift();
                if (!card) break;
                card.built = true;
                cards.push(card);
            }
            return cards;
        };
        const playerCards = dealPrebuilt(difficulty.plans, difficulty.buildings);
        const aiCards = dealPrebuilt(difficulty.aiPlans, difficulty.aiBuildings);

        const playerMints = difficulty.playerMints;
        // AI 的开局薄荷始终沿用人格起始值，不随难度改变（无限人格仍为 ∞）
        const aiMints = ai.mints;

        const line = [...SOLO_LOCATION_LINE];
        if (advanced !== null) line.push(advanced);

        const locations = line.map((no) => {
            const def = locationDef(no);
            return {
                no,
                open: def.kind !== "contract",
                owner: null,
                slots: Array.from(
                    { length: def.slots },
                    () => null,
                ) as (SlotState | null)[],
            } satisfies LocationState;
        });

        const first: Owner = ai.startsFirst ? "ai" : "player";
        state.value = {
            version: SAVE_VERSION,
            savedAt: Date.now(),
            startedAt: Date.now(),
            phase: "development",
            round: 1,
            turn: first,
            firstPlayer: first,
            pendingFirstPlayer: first,
            player: { mints: playerMints, cards: playerCards },
            ai: {
                mints: aiMints ?? 0,
                cards: aiCards,
                persona: ai.id,
            } satisfies AiState,
            locations,
            deck,
            supply,
            burned: 0,
            log: [],
            endReason: null,
            forcedWinner: null,
            result: null,
            advancedNo: advanced,
            difficulty: difficulty.id,
            playerPassed: false,
            aiPassed: false,
            playerSkippedRound: false,
        };
        logId = 0;
        pushLog(
            `第 1 轮开始（难度：${difficulty.name}）：你（${playerMints} 薄荷）对阵 ${ai.name
            }（${aiInfinite.value ? "∞" : aiMints} 薄荷）。`,
            "info",
        );
        if (
            difficulty.plans > 0 ||
            difficulty.buildings > 0 ||
            difficulty.aiPlans > 0 ||
            difficulty.aiBuildings > 0
        ) {
            pushLog(
                `难度预置：你 ${difficulty.plans} 张计划、${difficulty.buildings} 栋建筑；${ai.name} ${difficulty.aiPlans} 张计划、${difficulty.aiBuildings} 栋建筑。`,
                "info",
            );
            for (const [label, cards] of [
                ["你", playerCards],
                [ai.name, aiCards],
            ] as const) {
                const built = cards.filter((card) => card.built);
                const plans = cards.filter((card) => !card.built);
                if (built.length) {
                    pushLog(
                        `${label}的建筑：${built
                            .map((card) => planDef(card.no).name)
                            .join("、")}`,
                        "info",
                    );
                }
                if (plans.length) {
                    pushLog(
                        `${label}的计划：${plans
                            .map((card) => planDef(card.no).name)
                            .join("、")}`,
                        "info",
                    );
                }
            }
        }
        pushLog(
            `先手：${first === "player" ? "你" : ai.name}。目标：先达到 ${difficulty.target} 分。`,
            "info",
        );
        // 难度预置的建筑若恰好是契约计划（大乐透 / 批发商），同样要开启对应契约地点
        for (const [owner, cards] of [
            ["player", playerCards],
            ["ai", aiCards],
        ] as const) {
            for (const card of cards) {
                if (card.built && planDef(card.no).type === "contract") {
                    openContract(owner, card.no);
                }
            }
        }
        if (!rebuildingFrames) {
            announceRound();
            save();
        }
    }

    function restart() {
        newGame(
            state.value.ai.persona,
            state.value.advancedNo,
            state.value.difficulty ?? DEFAULT_DIFFICULTY,
        );
    }

    function resetToSetup() {
        state.value = emptyState();
        logId = 0;
        roundIntro.value = null;
    }

    /* ---------- 薄荷与终局 ---------- */

    function gainMints(owner: Owner, amount: number) {
        if (amount <= 0) return;
        if (owner === "ai" && aiInfinite.value) return;
        const available = bank.value;
        const got = Math.min(amount, available);
        if (got <= 0) {
            pushLog(
                `薄荷供应堆已空，${ownerName(owner)}无法获得 ${amount} 薄荷。`,
                "warn",
            );
            checkBankEmpty();
            return;
        }
        if (owner === "player") state.value.player.mints += got;
        else state.value.ai.mints += got;
        pushLog(
            `${ownerName(owner)}获得 ${got} 薄荷${got < amount ? `（供应堆只够 ${got}）` : ""
            }。`,
            owner === "player" ? "good" : "warn",
        );
        checkBankEmpty();
    }

    function payMints(owner: Owner, cost: number): boolean {
        if (cost <= 0) return true;
        if (owner === "ai" && aiInfinite.value) return true;
        const pool =
            owner === "player" ? state.value.player.mints : state.value.ai.mints;
        if (pool < cost) return false;
        if (owner === "player") state.value.player.mints -= cost;
        else state.value.ai.mints -= cost;
        return true;
    }

    function checkBankEmpty() {
        if (state.value.phase === "ended") return;
        if (persona.value.bankEmptyWins && bank.value <= 0) {
            pushLog(
                "薄荷供应堆已经空了——瑞切尔立即赢得游戏！",
                "bad",
            );
            finishGame("薄荷供应堆耗尽（瑞切尔胜利）", "ai");
        }
    }

    /* ---------- 计划移动 ---------- */

    function openContract(owner: Owner, planNo: number) {
        const loc = state.value.locations.find(
            (item) => locationDef(item.no).contractPlan === planNo,
        );
        if (!loc) return;
        loc.open = true;
        loc.owner = owner;
        pushLog(
            `契约地点「${locationDef(loc.no).name}」开启，业主：${ownerName(
                owner,
            )}。`,
            "good",
        );
    }

    function buildCard(owner: Owner, card: CardInstance, auto = false) {
        if (card.built) return;
        card.built = true;
        const def = planDef(card.no);
        pushLog(
            `${ownerName(owner)}${auto ? "自动" : ""}建成「${def.name}」。`,
            owner === "player" ? "good" : "warn",
        );
        if (def.type === "contract") openContract(owner, def.no);
    }

    function buildPlan(owner: Owner, uid: string) {
        const card = ownerCards(owner).find((item) => item.uid === uid);
        if (!card || card.built) return;
        buildCard(owner, card);
    }

    function refillSupply(count: number) {
        let drawn = 0;
        while (drawn < count && state.value.deck.length > 0) {
            const card = state.value.deck.shift();
            if (!card) break;
            state.value.supply.push(card);
            drawn += 1;
        }
        if (drawn > 0) {
            pushLog(`计划供应堆补充 ${drawn} 张。`, "info");
        }
        return drawn;
    }

    function takeFromSupply(owner: Owner, uid: string, refill = true) {
        const index = state.value.supply.findIndex((card) => card.uid === uid);
        if (index === -1) return;
        const [card] = state.value.supply.splice(index, 1);
        if (!card) return;
        ownerCards(owner).push(card);
        pushLog(
            `${ownerName(owner)}从供应商获得计划「${planDef(card.no).name}」。`,
            owner === "player" ? "good" : "warn",
        );
        // 单人规则：直接使用供应商拿牌后立刻补 1 张；复制能力不补
        if (refill) {
            const drawn = refillSupply(1);
            if (drawn === 0) {
                pushLog("计划牌堆已空，供应堆无法补充。", "warn");
            }
        }
        if (hasBuilt(ownerCards(owner), 6)) {
            buildCard(owner, card, true);
        }
    }

    function takeTopPlan(owner: Owner) {
        const card = state.value.deck.shift();
        if (!card) {
            pushLog("计划牌堆已空，大乐透没有拿到计划。", "warn");
            return;
        }
        ownerCards(owner).push(card);
        pushLog(
            `${ownerName(owner)}从大乐透获得牌堆顶的计划「${planDef(card.no).name
            }」。`,
            owner === "player" ? "good" : "warn",
        );
    }

    function detachCard(owner: Owner, card: CardInstance) {
        if (card.mints > 0) {
            card.mints = 0;
        }
        if (card.built && planDef(card.no).type === "contract") {
            const loc = state.value.locations.find(
                (item) => locationDef(item.no).contractPlan === card.no,
            );
            if (loc && loc.owner === owner) {
                loc.owner = null;
                loc.open = false;
                loc.slots = loc.slots.map(() => null);
                pushLog(
                    `契约地点「${locationDef(loc.no).name}」重新关闭。`,
                    "warn",
                );
            }
        }
        card.built = false;
    }

    function swapMeet(owner: Owner, ownUid: string, supplyUid: string) {
        const cards = ownerCards(owner);
        const ownIndex = cards.findIndex((card) => card.uid === ownUid);
        const supplyIndex = state.value.supply.findIndex(
            (card) => card.uid === supplyUid,
        );
        if (ownIndex === -1 || supplyIndex === -1) return;
        const [own] = cards.splice(ownIndex, 1);
        const [incoming] = state.value.supply.splice(supplyIndex, 1);
        if (!own || !incoming) return;
        detachCard(owner, own);
        incoming.built = false;
        incoming.mints = 0;
        cards.push(incoming);
        state.value.supply.push(own);
        pushLog(
            `${ownerName(owner)}用「${planDef(own.no).name}」交换了供应堆的「${planDef(incoming.no).name
            }」。`,
            owner === "player" ? "good" : "warn",
        );
    }

    function recycle(owner: Owner, uid: string) {
        const cards = ownerCards(owner);
        const index = cards.findIndex(
            (card) => card.uid === uid && !card.built,
        );
        if (index === -1) return;
        const [card] = cards.splice(index, 1);
        if (!card) return;
        const gain = recycleGain(card);
        pushLog(
            `${ownerName(owner)}回收「${planDef(card.no).name}」，获得 ${gain} 薄荷。`,
            owner === "player" ? "good" : "warn",
        );
        card.built = false;
        card.mints = 0;
        state.value.deck.push(card);
        gainMints(owner, gain);
    }

    /* ---------- 放置校验 ---------- */

    function validateCopyChoices(
        owner: Owner,
        targetNo: number,
        choices: PlaceChoices,
    ): { ok: boolean; reason: string } {
        const cards = ownerCards(owner);
        switch (targetNo) {
            case 1:
                return state.value.deck.length > 0
                    ? { ok: true, reason: "" }
                    : { ok: false, reason: "计划牌堆已空，无法复制大乐透" };
            case 2:
            case 5:
            case 6:
            case 7:
                return { ok: true, reason: "" };
            case 3:
                if (state.value.supply.length === 0) {
                    return { ok: false, reason: "计划供应堆已空" };
                }
                if (!choices.tempCardUid) {
                    return { ok: false, reason: "请选择要复制的供应商计划" };
                }
                return state.value.supply.some(
                    (card) => card.uid === choices.tempCardUid,
                )
                    ? { ok: true, reason: "" }
                    : { ok: false, reason: "所选计划不在供应堆" };
            case 4:
                if (cards.every((card) => card.built)) {
                    return { ok: false, reason: "没有可建设的计划卡" };
                }
                if (!choices.tempCardUid) {
                    return { ok: false, reason: "请选择要复制的建筑工计划" };
                }
                return cards.some(
                    (card) =>
                        card.uid === choices.tempCardUid && !card.built,
                )
                    ? { ok: true, reason: "" }
                    : { ok: false, reason: "所选计划不可建设" };
            case 9:
                if (state.value.supply.length === 0) {
                    return { ok: false, reason: "计划供应堆已空" };
                }
                if (
                    !choices.tempOwnUid ||
                    !choices.tempSupplyUid
                ) {
                    return { ok: false, reason: "请选择交换的两张卡" };
                }
                if (!cards.some((card) => card.uid === choices.tempOwnUid)) {
                    return { ok: false, reason: "所选自己的卡不存在" };
                }
                return state.value.supply.some(
                    (card) => card.uid === choices.tempSupplyUid,
                )
                    ? { ok: true, reason: "" }
                    : { ok: false, reason: "所选供应堆卡不存在" };
            case 10:
                if (cards.every((card) => card.built)) {
                    return { ok: false, reason: "没有可回收的计划卡" };
                }
                if (!choices.tempCardUid) {
                    return { ok: false, reason: "请选择要复制的回收计划" };
                }
                return cards.some(
                    (card) =>
                        card.uid === choices.tempCardUid && !card.built,
                )
                    ? { ok: true, reason: "" }
                    : { ok: false, reason: "所选计划不可回收" };
            case 8:
                return { ok: false, reason: "不能复制团队力量本身" };
            default:
                return { ok: false, reason: "该地区不能被复制" };
        }
    }

    function affordability(
        owner: Owner,
        cost: number,
    ): { ok: boolean; reason: string } {
        if (owner === "ai" && aiInfinite.value) {
            return { ok: true, reason: "" };
        }
        const pool =
            owner === "player"
                ? state.value.player.mints
                : state.value.ai.mints;
        return pool >= cost
            ? { ok: true, reason: "" }
            : { ok: false, reason: `薄荷不足（需要 ${cost}）` };
    }

    /** 计算并校验一次放置的费用；不检查回合归属 */
    function resolveCost(
        owner: Owner,
        no: number,
        choices: PlaceChoices,
    ): PlaceCheck {
        const loc = findLocation(no);
        if (!loc) {
            return {
                ok: false,
                reason: "地点不存在",
                cost: null,
                costText: "",
            };
        }
        if (!loc.open) {
            return {
                ok: false,
                reason: "该契约地点尚未开启",
                cost: null,
                costText: "",
            };
        }
        if (firstEmptySlot(loc) === null) {
            return {
                ok: false,
                reason: "该地点已没有空位",
                cost: null,
                costText: "",
            };
        }

        let cost: number | null = null;
        const cards = ownerCards(owner);

        switch (no) {
            case 3: {
                if (!choices.cardUid) {
                    return {
                        ok: false,
                        reason: "请选择要购买的计划",
                        cost: null,
                        costText: "可变",
                    };
                }
                const card = state.value.supply.find(
                    (item) => item.uid === choices.cardUid,
                );
                if (!card) {
                    return {
                        ok: false,
                        reason: "所选计划不在供应堆",
                        cost: null,
                        costText: "可变",
                    };
                }
                cost = supplierCost(card.no, cards);
                break;
            }
            case 4: {
                if (!choices.cardUid) {
                    return {
                        ok: false,
                        reason: "请选择要建设的计划",
                        cost: null,
                        costText: `${builderCost(cards)} 薄荷`,
                    };
                }
                const card = cards.find(
                    (item) => item.uid === choices.cardUid && !item.built,
                );
                if (!card) {
                    return {
                        ok: false,
                        reason: "所选计划不可建设",
                        cost: null,
                        costText: `${builderCost(cards)} 薄荷`,
                    };
                }
                cost = builderCost(cards);
                break;
            }
            case 1:
                if (state.value.deck.length === 0) {
                    return {
                        ok: false,
                        reason: "计划牌堆已空",
                        cost: null,
                        costText: "3 薄荷",
                    };
                }
                cost = 3;
                break;
            case 8: {
                if (choices.target === undefined) {
                    return {
                        ok: false,
                        reason: "请选择要复制的地区",
                        cost: null,
                        costText: "1 + 目标费用",
                    };
                }
                const target = findLocation(choices.target);
                if (!target) {
                    return {
                        ok: false,
                        reason: "目标地区不存在",
                        cost: null,
                        costText: "1 + 目标费用",
                    };
                }
                if (target.no === 8) {
                    return {
                        ok: false,
                        reason: "不能复制团队力量本身",
                        cost: null,
                        costText: "1 + 目标费用",
                    };
                }
                if (!isOccupied(target)) {
                    return {
                        ok: false,
                        reason: "只能复制已经被使用的地区",
                        cost: null,
                        costText: "1 + 目标费用",
                    };
                }
                const copy = validateCopyChoices(
                    owner,
                    target.no,
                    choices,
                );
                if (!copy.ok) {
                    return {
                        ok: false,
                        reason: copy.reason,
                        cost: null,
                        costText: "1 + 目标费用",
                    };
                }
                cost = 1 + maxSpent(target);
                break;
            }
            case 9: {
                if (
                    !choices.ownUid ||
                    !choices.supplyUid
                ) {
                    return {
                        ok: false,
                        reason: "请选择要交换的两张卡",
                        cost: null,
                        costText: "2 薄荷",
                    };
                }
                if (!cards.some((card) => card.uid === choices.ownUid)) {
                    return {
                        ok: false,
                        reason: "所选自己的卡不存在",
                        cost: null,
                        costText: "2 薄荷",
                    };
                }
                if (!state.value.supply.some(
                    (card) => card.uid === choices.supplyUid,
                )) {
                    return {
                        ok: false,
                        reason: "所选供应堆卡不存在",
                        cost: null,
                        costText: "2 薄荷",
                    };
                }
                cost = 2;
                break;
            }
            case 10: {
                if (!choices.cardUid) {
                    return {
                        ok: false,
                        reason: "请选择要回收的计划",
                        cost: null,
                        costText: "1 薄荷",
                    };
                }
                const card = cards.find(
                    (item) => item.uid === choices.cardUid && !item.built,
                );
                if (!card) {
                    return {
                        ok: false,
                        reason: "所选计划不可回收",
                        cost: null,
                        costText: "1 薄荷",
                    };
                }
                cost = 1;
                break;
            }
            default: {
                const def = locationDef(no);
                if (typeof def.cost !== "number") {
                    return {
                        ok: false,
                        reason: "该地点费用异常",
                        cost: null,
                        costText: "",
                    };
                }
                cost = def.cost;
                break;
            }
        }

        const afford = affordability(owner, cost);
        if (!afford.ok) {
            return {
                ok: false,
                reason: afford.reason,
                cost,
                costText: `${cost} 薄荷`,
            };
        }

        return {
            ok: true,
            reason: "",
            cost,
            costText: `${cost} 薄荷`,
        };
    }

    /** 玩家能否点击该地点（还不需要选择具体计划） */
    function canPlace(no: number): PlaceCheck {
        if (!isDevelopment.value) {
            return {
                ok: false,
                reason: "当前不是开发阶段",
                cost: null,
                costText: "",
            };
        }
        if (state.value.turn !== "player") {
            return {
                ok: false,
                reason: "正在等待 AI 行动",
                cost: null,
                costText: "",
            };
        }
        const loc = findLocation(no);
        if (!loc) {
            return {
                ok: false,
                reason: "地点不存在",
                cost: null,
                costText: "",
            };
        }
        if (!loc.open) {
            return {
                ok: false,
                reason: "契约尚未开启",
                cost: null,
                costText: "",
            };
        }
        if (firstEmptySlot(loc) === null) {
            return {
                ok: false,
                reason: "没有空位",
                cost: null,
                costText: "",
            };
        }

        const pool = state.value.player.mints;
        switch (no) {
            case 3: {
                if (state.value.supply.length === 0) {
                    return {
                        ok: false,
                        reason: "供应堆没有计划",
                        cost: null,
                        costText: "可变",
                    };
                }
                const affordable = state.value.supply.filter(
                    (card) =>
                        supplierCost(card.no, state.value.player.cards) <=
                        pool,
                );
                return affordable.length > 0
                    ? {
                        ok: true,
                        reason: "",
                        cost: null,
                        costText: "可变",
                    }
                    : {
                        ok: false,
                        reason: "没有买得起的计划",
                        cost: null,
                        costText: "可变",
                    };
            }
            case 4: {
                const cost = builderCost(state.value.player.cards);
                if (playerPlans.value.length === 0) {
                    return {
                        ok: false,
                        reason: "没有可建设的计划",
                        cost,
                        costText: `${cost} 薄荷`,
                    };
                }
                return pool >= cost
                    ? { ok: true, reason: "", cost, costText: `${cost} 薄荷` }
                    : {
                        ok: false,
                        reason: "薄荷不足",
                        cost,
                        costText: `${cost} 薄荷`,
                    };
            }
            case 1: {
                if (state.value.deck.length === 0) {
                    return {
                        ok: false,
                        reason: "计划牌堆已空",
                        cost: 3,
                        costText: "3 薄荷",
                    };
                }
                return pool >= 3
                    ? { ok: true, reason: "", cost: 3, costText: "3 薄荷" }
                    : {
                        ok: false,
                        reason: "薄荷不足",
                        cost: 3,
                        costText: "3 薄荷",
                    };
            }
            case 8: {
                const valid = occupiedTargets.value.some(
                    (target) => target.cost <= pool,
                );
                return valid
                    ? {
                        ok: true,
                        reason: "",
                        cost: null,
                        costText: "1 + 目标费用",
                    }
                    : {
                        ok: false,
                        reason: "没有可复制的已用地区",
                        cost: null,
                        costText: "1 + 目标费用",
                    };
            }
            case 9: {
                if (
                    state.value.player.cards.length === 0 ||
                    state.value.supply.length === 0
                ) {
                    return {
                        ok: false,
                        reason: "没有可交换的卡",
                        cost: 2,
                        costText: "2 薄荷",
                    };
                }
                return pool >= 2
                    ? { ok: true, reason: "", cost: 2, costText: "2 薄荷" }
                    : {
                        ok: false,
                        reason: "薄荷不足",
                        cost: 2,
                        costText: "2 薄荷",
                    };
            }
            case 10: {
                if (playerPlans.value.length === 0) {
                    return {
                        ok: false,
                        reason: "没有可回收的计划",
                        cost: 1,
                        costText: "1 薄荷",
                    };
                }
                return pool >= 1
                    ? { ok: true, reason: "", cost: 1, costText: "1 薄荷" }
                    : {
                        ok: false,
                        reason: "薄荷不足",
                        cost: 1,
                        costText: "1 薄荷",
                    };
            }
            default: {
                const def = locationDef(no);
                if (typeof def.cost !== "number") {
                    return {
                        ok: false,
                        reason: "该地点费用异常",
                        cost: null,
                        costText: "",
                    };
                }
                return pool >= def.cost
                    ? {
                        ok: true,
                        reason: "",
                        cost: def.cost,
                        costText: `${def.cost} 薄荷`,
                    }
                    : {
                        ok: false,
                        reason: "薄荷不足",
                        cost: def.cost,
                        costText: `${def.cost} 薄荷`,
                    };
            }
        }
    }

    function checkPlace(no: number, choices: PlaceChoices = {}): PlaceCheck {
        const ready = canPlace(no);
        if (!ready.ok) return ready;
        return resolveCost("player", no, choices);
    }

    function quote(no: number, choices: PlaceChoices = {}): number | null {
        const check = checkPlace(no, choices);
        return check.ok ? check.cost : null;
    }

    /* ---------- 执行放置 ---------- */

    function addSlot(
        owner: Owner,
        loc: LocationState,
        cost: number,
        choices: PlaceChoices,
    ) {
        const empty = loc.slots
            .map((slot, index) => (slot === null ? index : -1))
            .filter((index) => index !== -1);
        const burn =
            owner === "ai" &&
            loc.no === 3 &&
            persona.value.supplierBurnsMints === true;
        if (burn) state.value.burned += cost;

        const indices =
            owner === "ai" && persona.value.fillsSlots === true
                ? empty
                : empty.slice(0, 1);

        indices.forEach((index, position) => {
            const isFirst = position === 0;
            loc.slots[index] = {
                owner,
                mints: isFirst && !burn ? cost : 0,
                spent: isFirst ? cost : 0,
                burned: burn && isFirst ? true : undefined,
            };
        });

        return indices.length;
    }

    function copyLocation(
        owner: Owner,
        targetNo: number,
        choices: PlaceChoices,
    ) {
        const target = locationDef(targetNo);
        pushLog(
            `${ownerName(owner)}用团队力量复制「${target.name}」。`,
            owner === "player" ? "good" : "warn",
        );
        switch (targetNo) {
            case 5:
            case 2:
                gainMints(owner, 2);
                break;
            case 7:
                gainMints(owner, 1);
                state.value.pendingFirstPlayer = owner;
                pushLog(
                    `${ownerName(owner)}获得下轮起始玩家标记。`,
                    "info",
                );
                break;
            case 1:
                takeTopPlan(owner);
                break;
            case 6:
                gainMints(owner, 3);
                if (state.value.phase !== "ended") {
                    gainMints(otherOwner(owner), 1);
                }
                break;
            case 3:
                if (choices.tempCardUid) {
                    takeFromSupply(owner, choices.tempCardUid, false);
                }
                break;
            case 4:
                if (choices.tempCardUid) buildPlan(owner, choices.tempCardUid);
                break;
            case 9:
                if (choices.tempOwnUid && choices.tempSupplyUid) {
                    swapMeet(
                        owner,
                        choices.tempOwnUid,
                        choices.tempSupplyUid,
                    );
                }
                break;
            case 10:
                if (choices.tempCardUid) recycle(owner, choices.tempCardUid);
                break;
            default:
                pushLog("团队力量没有可复制的效果。", "warn");
        }
    }

    function applyEffect(
        owner: Owner,
        no: number,
        choices: PlaceChoices,
        _paidCost: number,
    ) {
        switch (no) {
            case 5:
            case 2:
                gainMints(owner, 2);
                break;
            case 3:
                if (choices.cardUid) takeFromSupply(owner, choices.cardUid);
                break;
            case 4:
                if (choices.cardUid) buildPlan(owner, choices.cardUid);
                break;
            case 7:
                gainMints(owner, 1);
                state.value.pendingFirstPlayer = owner;
                pushLog(
                    `${ownerName(owner)}获得下轮起始玩家标记。`,
                    "info",
                );
                break;
            case 1:
                takeTopPlan(owner);
                break;
            case 6:
                gainMints(owner, 3);
                if (state.value.phase !== "ended") {
                    gainMints(otherOwner(owner), 1);
                }
                break;
            case 8:
                if (choices.target !== undefined) {
                    copyLocation(owner, choices.target, choices);
                }
                break;
            case 9:
                if (choices.ownUid && choices.supplyUid) {
                    swapMeet(owner, choices.ownUid, choices.supplyUid);
                }
                break;
            case 10:
                if (choices.cardUid) recycle(owner, choices.cardUid);
                break;
            default:
                break;
        }
    }

    /**
     * 一次行动（放置）完成后：双方上一轮的「跳过」都作废，轮到对手行动。
     * 跳过只是让出一次行动，之后对手行动完还会轮到自己；
     * 只有连续跳过（你跳过 + 对手也跳过，中间无人放置）才结束本轮。
     */
    function advanceTurn(actor: Owner) {
        if (state.value.phase !== "development") return;
        state.value.playerPassed = false;
        state.value.aiPassed = false;
        if (actor === "player") state.value.playerSkippedRound = false;
        state.value.turn = otherOwner(actor);
    }

    function place(no: number, choices: PlaceChoices = {}): ActionResult {
        const check = checkPlace(no, choices);
        if (!check.ok || check.cost === null) {
            return {
                ok: false,
                error: check.reason || "无法在该地点放置",
            };
        }
        const loc = findLocation(no);
        if (!loc) return { ok: false, error: "地点不存在" };

        if (!payMints("player", check.cost)) {
            return { ok: false, error: "薄荷不足" };
        }
        const filled = addSlot("player", loc, check.cost, choices);
        pushLog(
            `你在「${locationDef(no).name}」放置 ${check.cost} 薄荷${filled > 1 ? `，占据 ${filled} 个空位` : ""
            }。`,
            "good",
        );
        applyEffect("player", no, choices, check.cost);
        checkBankEmpty();
        if (state.value.phase !== "ended") advanceTurn("player");
        save();
        afterAction(
            { t: "place", no, choices: { ...choices } },
            `在「${locationDef(no).name}」放置 ${check.cost} 薄荷`,
        );
        return { ok: true };
    }

    function pass(): boolean {
        if (!canAct.value) return false;
        state.value.playerPassed = true;
        pushLog("你选择跳过，让对手行动。", "info");
        if (state.value.aiPassed) {
            // 双方都跳过（中间无人放置）：本轮结束，进入维护
            runMaintenance();
        } else {
            state.value.turn = "ai";
            save();
        }
        afterAction({ t: "pass" }, "跳过");
        return true;
    }

    /**
     * 跳过本轮：玩家退出本轮剩余行动，由 AI 继续行动（每完成一次行动仍轮到 AI），
     * 直到 AI 也无法行动 / 选择跳过，本轮才进入维护阶段；下一轮恢复由玩家行动。
     */
    function skipRound(): boolean {
        if (!canAct.value) return false;
        state.value.playerSkippedRound = true;
        state.value.playerPassed = true;
        pushLog("你选择跳过本轮，本轮剩余行动交由对手继续。", "info");
        if (state.value.aiPassed) {
            // 对手本轮已经跳过：双方都不再行动，直接进入维护
            runMaintenance();
        } else {
            state.value.turn = "ai";
            save();
        }
        afterAction({ t: "skipRound" }, "跳过本轮");
        return true;
    }

    /* ---------- AI ---------- */

    function aiMoveFor(no: number): AiMove | null {
        const cards = state.value.ai.cards;
        const ai = persona.value;
        switch (no) {
            case 5:
            case 2:
            case 7:
                return { locationNo: no };
            case 6:
                return { locationNo: 6 };
            case 1:
                return state.value.deck.length > 0
                    ? { locationNo: 1 }
                    : null;
            case 4: {
                const card = cards.find((item) => !item.built);
                return card
                    ? { locationNo: 4, cardUid: card.uid }
                    : null;
            }
            case 3: {
                const card = pickAiSupplierCard(
                    state.value.supply,
                    cards,
                    ai,
                    aiInfinite.value ? null : state.value.ai.mints,
                );
                return card
                    ? { locationNo: 3, cardUid: card.uid }
                    : null;
            }
            case 8:
                return aiTempMove();
            case 9:
                return aiSwapMove();
            case 10:
                return aiRecycleMove();
            default:
                return null;
        }
    }

    function aiTempMove(): AiMove | null {
        for (const loc of state.value.locations) {
            if (loc.no === 8 || !loc.open || !isOccupied(loc)) continue;
            const cost = 1 + maxSpent(loc);
            if (!aiCanAfford(persona.value, state.value.ai.mints, cost)) {
                continue;
            }
            const targetNo = loc.no;
            const move: AiMove = { locationNo: 8, target: targetNo };
            switch (targetNo) {
                case 1:
                    if (state.value.deck.length === 0) continue;
                    break;
                case 3: {
                    const card = pickAiSupplierCard(
                        state.value.supply,
                        state.value.ai.cards,
                        persona.value,
                        null,
                    );
                    if (!card) continue;
                    move.tempCardUid = card.uid;
                    break;
                }
                case 4: {
                    const card = state.value.ai.cards.find(
                        (item) => !item.built,
                    );
                    if (!card) continue;
                    move.tempCardUid = card.uid;
                    break;
                }
                case 9: {
                    const swap = aiSwapMove();
                    if (!swap) continue;
                    move.tempOwnUid = swap.ownUid;
                    move.tempSupplyUid = swap.supplyUid;
                    break;
                }
                case 10: {
                    const card = state.value.ai.cards
                        .filter((item) => !item.built)
                        .sort(
                            (a, b) => planValue(a) - planValue(b),
                        )
                        .at(0);
                    if (!card) continue;
                    move.tempCardUid = card.uid;
                    break;
                }
                case 8:
                    continue;
                default:
                    break;
            }
            return move;
        }
        return null;
    }

    function aiSwapMove(): AiMove | null {
        if (state.value.supply.length === 0) return null;
        const unbuilt = state.value.ai.cards
            .filter((card) => !card.built)
            .sort((a, b) => planValue(a) - planValue(b));
        const worst = unbuilt.at(0);
        if (!worst) return null;
        const best = [...state.value.supply]
            .sort((a, b) => planValue(b) - planValue(a))
            .at(0);
        if (!best) return null;
        if (planValue(best) <= planValue(worst)) return null;
        return {
            locationNo: 9,
            ownUid: worst.uid,
            supplyUid: best.uid,
        };
    }

    function aiRecycleMove(): AiMove | null {
        const card = state.value.ai.cards
            .filter((item) => !item.built)
            .sort((a, b) => planValue(a) - planValue(b))
            .at(0);
        return card ? { locationNo: 10, cardUid: card.uid } : null;
    }

    function chooseAiMove(restrictSupplier: boolean): AiMove | null {
        for (const loc of state.value.locations) {
            if (restrictSupplier && loc.no !== 3) continue;
            if (!loc.open) continue;
            if (firstEmptySlot(loc) === null) continue;
            const move = aiMoveFor(loc.no);
            if (!move) continue;
            const check = resolveCost("ai", loc.no, move);
            if (!check.ok) continue;
            return move;
        }
        return null;
    }

    function aiTakeTurn() {
        if (!isDevelopment.value) return;
        if (state.value.turn !== "ai" || state.value.aiPassed) return;
        const logStart = state.value.log.length;
        aiTakeTurnCore();
        if (rebuildingFrames) {
            const added = state.value.log
                .slice(logStart)
                .map((item) => item.text);
            const picked = added.filter(
                (text) =>
                    text.includes("在「") ||
                    text.includes("跳过") ||
                    text.includes("没有可用"),
            );
            pushReplayFrame(
                picked.length ? `${picked.join("；")}` : "AI 行动",
            );
        }
    }

    function aiTakeTurnCore() {
        if (!isDevelopment.value) return;
        if (state.value.turn !== "ai" || state.value.aiPassed) return;

        const ai = persona.value;
        const restrict =
            ai.supplierOnlyWithoutPlan === true &&
            state.value.ai.cards.every((card) => card.built);
        const actions = ai.actionsPerTurn ?? 1;

        if (restrict) {
            pushLog(
                `${ai.name}没有计划卡，本回合只使用供应商。`,
                "info",
            );
        }

        let acted = false;

        for (let step = 0; step < actions; step += 1) {
            if (!isDevelopment.value) break;
            const move = chooseAiMove(restrict);
            if (!move) {
                pushLog(`${ai.name}没有可用的地点，跳过。`, "warn");
                break;
            }
            const check = resolveCost("ai", move.locationNo, move);
            if (!check.ok || check.cost === null) {
                pushLog(
                    `${ai.name}放弃行动（${check.reason}）。`,
                    "warn",
                );
                break;
            }
            const loc = findLocation(move.locationNo);
            if (!loc) break;
            payMints("ai", check.cost);
            const filled = addSlot("ai", loc, check.cost, move);
            pushLog(
                `${ai.name}在「${locationDef(loc.no).name}」放置 ${check.cost
                } 薄荷${filled > 1 ? `，占据 ${filled} 个空位` : ""}。`,
                "warn",
            );
            applyEffect("ai", move.locationNo, move, check.cost);
            acted = true;
            checkBankEmpty();
            if (state.value.phase === "ended") return;
        }

        if (!acted) {
            // AI 这一回合一次行动都没做出：视为跳过。
            // 如果玩家刚才也跳过（中间没人放置），本轮结束进入维护。
            state.value.aiPassed = true;
            if (state.value.playerPassed || state.value.playerSkippedRound) {
                runMaintenance();
                return;
            }
            state.value.turn = "player";
            save();
            return;
        }

        if (state.value.playerSkippedRound) {
            // 玩家已跳过本轮：AI 继续行动，直到其无法行动后本轮结束
            state.value.aiPassed = false;
            state.value.playerPassed = true;
            state.value.turn = "ai";
            save();
            return;
        }

        // AI 完成了它的回合行动：双方的「跳过」清零，重新轮到你行动
        state.value.playerPassed = false;
        state.value.aiPassed = false;
        state.value.turn = "player";
        save();
    }

    /* ---------- 维护阶段 ---------- */

    function resolveBuildingEffects(owner: Owner) {
        const cards = ownerCards(owner);
        for (const card of [...cards]) {
            if (!card.built) continue;
            const def = planDef(card.no);
            switch (def.no) {
                case 1:
                    gainMints(owner, 3);
                    break;
                case 10:
                    gainMints(owner, 2);
                    break;
                case 11:
                case 14:
                case 17:
                    gainMints(owner, 1);
                    break;
                case 13:
                    gainMints(owner, 1);
                    if (state.value.phase !== "ended") {
                        gainMints(otherOwner(owner), 1);
                    }
                    break;
                case 16:
                    gainMints(owner, countBuildings(cards));
                    break;
                case 15:
                    if (bank.value > 0) {
                        card.mints += 1;
                        pushLog(
                            `${ownerName(owner)}的画廊增加 1 薄荷（${card.mints
                            } 分）。`,
                            owner === "player" ? "good" : "warn",
                        );
                        checkBankEmpty();
                        if (isEnded()) return;
                    } else {
                        pushLog("薄荷供应堆已空，画廊无法增加薄荷。", "warn");
                    }
                    break;
                default:
                    break;
            }
            if (state.value.phase === "ended") return;
        }
    }

    function runMaintenance() {
        if (!isDevelopment.value) return;
        state.value.phase = "maintenance";
        state.value.turn = "player";
        pushLog("—— 维护阶段 ——", "info");

        if (persona.value.bankEmptyWins && bank.value <= 0) {
            finishGame("薄荷供应堆耗尽（瑞切尔胜利）", "ai");
            return;
        }

        let endReason: string | null = null;
        if (
            playerScore.value >= targetScore.value ||
            aiScore.value >= targetScore.value
        ) {
            endReason = `有玩家达到 ${targetScore.value} 分`;
            pushLog(
                `终局条件触发：有玩家达到 ${targetScore.value} 分。仍会结算完维护阶段。`,
                "warn",
            );
        }

        const need = SOLO_SUPPLY_SIZE - state.value.supply.length;
        if (need > 0) {
            if (state.value.deck.length < need) {
                endReason ??= "计划牌堆无法补满";
                pushLog(
                    "计划牌堆不足以补满供应堆，游戏结束。",
                    "warn",
                );
            } else {
                refillSupply(need);
            }
        }

        resolveBuildingEffects("player");
        if (isEnded()) return;
        resolveBuildingEffects("ai");
        if (isEnded()) return;

        for (const loc of state.value.locations) {
            const def = locationDef(loc.no);
            if (
                loc.owner &&
                def.income !== undefined &&
                isOccupied(loc)
            ) {
                pushLog(
                    `契约地点「${def.name}」被占用，业主${ownerName(
                        loc.owner,
                    )}获得 ${def.income} 薄荷。`,
                    loc.owner === "player" ? "good" : "warn",
                );
                gainMints(loc.owner, def.income);
                if (isEnded()) return;
            }
        }

        const supplier = findLocation(3);
        const supplierUsed = supplier ? isOccupied(supplier) : false;

        for (const loc of state.value.locations) {
            loc.slots = loc.slots.map(() => null);
        }
        pushLog("所有地区上的薄荷归还薄荷银行。", "info");

        if (!supplierUsed) {
            pushLog(
                "供应商上没有薄荷，计划供应堆洗换为 2 张新牌。",
                "info",
            );
            const old = state.value.supply.splice(0);
            state.value.deck.push(...old);
            const drawn = state.value.deck.splice(0, SOLO_SUPPLY_SIZE);
            state.value.supply.push(...drawn);
            if (state.value.supply.length < SOLO_SUPPLY_SIZE) {
                endReason ??= "计划牌堆无法补满";
            }
        }

        gainMints("player", 1);
        if (isEnded()) return;
        gainMints("ai", 1);
        if (isEnded()) return;

        if (
            !endReason &&
            (playerScore.value >= targetScore.value ||
                aiScore.value >= targetScore.value)
        ) {
            endReason = `维护结算后达到 ${targetScore.value} 分`;
            pushLog(
                `维护结算后有玩家达到 ${targetScore.value} 分，游戏结束。`,
                "warn",
            );
        }

        if (endReason) {
            finishGame(endReason);
            return;
        }

        state.value.round += 1;
        state.value.playerPassed = false;
        state.value.aiPassed = false;
        state.value.playerSkippedRound = false;
        state.value.firstPlayer = state.value.pendingFirstPlayer;
        state.value.turn = state.value.firstPlayer;
        state.value.phase = "development";
        if (!rebuildingFrames) announceRound();
        pushLog(
            `第 ${state.value.round} 轮开始，先手：${state.value.firstPlayer === "player"
                ? "你"
                : persona.value.name
            }。`,
            "info",
        );
        save();
    }

    /* ---------- 结算 ---------- */

    function decideWinner(forced: Owner | null): "win" | "lose" | "draw" {
        if (forced === "player") return "win";
        if (forced === "ai") return "lose";
        if (playerScore.value !== aiScore.value) {
            return playerScore.value > aiScore.value ? "win" : "lose";
        }
        if (playerBuildings.value !== aiBuildings.value) {
            return playerBuildings.value < aiBuildings.value ? "win" : "lose";
        }
        if (playerMintTotal.value !== aiMintTotal.value) {
            return playerMintTotal.value > aiMintTotal.value
                ? "win"
                : "lose";
        }
        return "draw";
    }

    function finishGame(
        reason: string,
        forcedWinner: Owner | null = null,
    ) {
        if (state.value.phase === "ended") return;
        const result = decideWinner(forcedWinner);
        state.value.phase = "ended";
        state.value.endReason = reason;
        state.value.forcedWinner = forcedWinner;
        state.value.result = result;
        pushLog(`游戏结束：${reason}`, result === "win" ? "good" : "bad");
        pushLog(
            `最终分数：你 ${playerScore.value} — ${persona.value.name} ${aiScore.value}。`,
            "info",
        );
        const verdict =
            result === "win"
                ? "你赢了"
                : result === "lose"
                    ? `${persona.value.name}赢了`
                    : "平局";
        pushLog(`结果：${verdict}。`, result === "win" ? "good" : "warn");
        // 回放模式：只驱动画面，不写存档、不写战绩
        if (replayMode.value) return;
        clearSave();
        lastRecord.value = record.add({
            id: `${Date.now().toString(36)}-${Math.random()
                .toString(36)
                .slice(2, 7)}`,
            time: Date.now(),
            ai: persona.value.id,
            aiName: persona.value.name,
            result,
            playerScore: playerScore.value,
            aiScore: aiScore.value,
            rounds: state.value.round,
            playerBuildings: playerBuildings.value,
            aiBuildings: aiBuildings.value,
            playerMints: playerMintTotal.value,
            aiMints: aiInfinite.value ? null : aiMintTotal.value,
            reason,
            // 旧版行动记录不再写入新记录；老记录仍只读可看
            log: undefined,
        });
    }

    /* ------------------------------------------------------------ 回放 */

    /** 深拷贝一份局面，避免后续修改污染回放帧 */
    function cloneState(s: MintState): MintState {
        return {
            ...s,
            player: {
                ...s.player,
                cards: s.player.cards.map((card) => ({ ...card })),
            },
            ai: {
                ...s.ai,
                cards: s.ai.cards.map((card) => ({ ...card })),
            },
            locations: s.locations.map((loc) => ({
                ...loc,
                slots: loc.slots.map((slot) =>
                    slot ? { ...slot } : null,
                ),
            })),
            deck: s.deck.map((card) => ({ ...card })),
            supply: s.supply.map((card) => ({ ...card })),
            log: s.log.map((entry) => ({ ...entry })),
        };
    }

    /** 写入一帧回放画面（state 已深拷贝） */
    function pushReplayFrame(label: string) {
        replayFrames.value.push(
            markRaw({ label, state: cloneState(state.value) }),
        );
    }

    /** 玩家操作完成：重建时写入回放帧，正常对局时记录操作 */
    function afterAction(action: MintAction, label: string) {
        if (rebuildingFrames) {
            pushReplayFrame(label);
        } else if (!replayMode.value) {
            actions.value.push(action);
        }
    }

    /** 当前轮到 AI 时同步把 AI 回合计完（重建期间由它补齐玩家看不到的 AI 行动） */
    function settleAiTurns() {
        let guard = 0;
        while (
            guard < 50 &&
            state.value.phase === "development" &&
            state.value.turn === "ai" &&
            !state.value.aiPassed
        ) {
            guard += 1;
            aiTakeTurn();
        }
    }

    /**
     * 从一份回放数据重建所有帧。玩家操作后若轮到 AI，同步模拟 AI 回合并各记一帧。
     * 全程 replayMode=true：禁交互、不写存档、不写战绩。
     */
    function rebuildReplay(replay: MintReplayV2): boolean {
        if (replay.version !== 1) return false;
        replayMode.value = true;
        replayIndex.value = 0;
        roundIntro.value = null;
        rebuildingFrames = true;
        newGame(
            replay.persona,
            replay.advancedNo,
            replay.difficulty,
            replay.seed,
        ); // newGame 内部会置 replayMode=false、清 actions
        replayMode.value = true;
        rebuildingFrames = false;
        // 开局帧
        replayFrames.value = [
            markRaw({ label: "开局", state: cloneState(state.value) }),
        ];
        rebuildingFrames = true;
        settleAiTurns(); // 先手为 AI 时，开局先由 AI 行动
        rebuildingFrames = false;
        for (const action of replay.actions) {
            rebuildingFrames = true;
            const ok =
                action.t === "place"
                    ? place(action.no, { ...action.choices }).ok
                    : action.t === "skipRound"
                        ? skipRound()
                        : pass();
            if (ok) settleAiTurns();
            rebuildingFrames = false;
            if (!ok) break; // 单步失败：保留此前帧，中止后续
        }
        // 回放从第一帧（开局）开始展示，而不是直接跳到终局帧
        const first = replayFrames.value[0];
        if (first) {
            replayIndex.value = 0;
            state.value = cloneState(first.state);
        }
        if (!replayFrames.value.length) replayMode.value = false;
        return replayFrames.value.length > 0;
    }

    /** 跳到某一帧并把局面渲染出来 */
    function showReplayFrame(index: number) {
        if (!replayFrames.value.length) return;
        const i = Math.max(0, Math.min(index, replayFrames.value.length - 1));
        replayIndex.value = i;
        state.value = cloneState(replayFrames.value[i]!.state);
    }

    /** 退出回放：清标记与帧，并把局面复位到设置页，避免残留的终局状态弹出结算弹窗 */
    function exitReplay() {
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        roundIntro.value = null;
        resetToSetup();
    }

    /** 导出当前对局的回放数据（seed + 开局设置 + actions） */
    function exportReplay(): MintReplayV2 {
        return {
            version: 1,
            seed: seed.value,
            persona: state.value.ai.persona,
            advancedNo: state.value.advancedNo,
            difficulty: state.value.difficulty ?? DEFAULT_DIFFICULTY,
            actions: actions.value.map((action): MintAction => {
                if (action.t === "place") {
                    return {
                        t: "place",
                        no: action.no,
                        choices: { ...action.choices },
                    };
                }
                return { t: action.t };
            }),
        };
    }

    /** 结算弹窗里点「保存本局回放」：把 seed+actions 补写进刚生成的战绩 */
    function saveReplayToLastRecord(): boolean {
        const target = lastRecord.value;
        if (!target || !actions.value.length) return false;
        target.replayV2 = exportReplay();
        return true;
    }

    return {
        state,
        seed,
        actions,
        replayMode,
        replayFrames,
        replayIndex,
        lastRecord,
        roundIntro,
        rebuildReplay,
        showReplayFrame,
        exitReplay,
        exportReplay,
        saveReplayToLastRecord,
        persona,
        aiInfinite,
        finished,
        isDevelopment,
        canAct,
        playerScore,
        aiScore,
        targetScore,
        playerBuildings,
        aiBuildings,
        playerPlans,
        aiPlans,
        playerCardMints,
        aiCardMints,
        playerMintTotal,
        aiMintTotal,
        bank,
        bankInfinite,
        aiMintsText,
        occupiedTargets,
        newGame,
        restart,
        resetToSetup,
        hasSave,
        load,
        refreshSave,
        clearSave,
        canPlace,
        checkPlace,
        quote,
        place,
        pass,
        skipRound,
        aiTakeTurn,
        maxSpent,
        firstOwner,
        isOccupied,
        findLocation,
        buildCard,
        cardPoints,
    };
});

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useMintGame, import.meta.hot));
}
