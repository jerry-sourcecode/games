import { computed, markRaw, ref, shallowRef } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import { shuffle } from "@/utils/utils";
import { mulberry32, randomSeed } from "./rng";
import {
    describeCard,
    ENEMY_TOTAL,
    enemyName,
    EXACT_KILL_RECYCLES_PLAYED,
    HAND_LIMIT,
    JESTER_FLIPS,
    START_HAND,
    SUIT_META,
    type RoyalRank,
} from "../data/rules";
import {
    analysePlay,
    buildDeck,
    buildEnemyQueue,
    handValue,
    toEnemy,
    validatePlay,
} from "./engine";
import { useRegicideRecord, type RegicideRecord } from "../data/regicideRecord";
import type { Card, Enemy, Grade, LogEntry, LogTone, Phase } from "./types";

const SAVE_KEY = "regicide:save";
const SAVE_VERSION = 2;

export function describeCards(cards: Card[]): string {
    return cards.map((card) => describeCard(card.suit, card.rank)).join(" ");
}

interface SavedState {
    version: number;
    savedAt: number;
    turn: number;
    phase: Phase;
    hand: Card[];
    drawPile: Card[];
    discard: Card[];
    enemyQueue: Card[];
    enemy: Enemy | null;
    shield: number;
    required: number;
    flips: number;
    defeated: Card[];
    converted: number;
    log: LogEntry[];
    startedAt: number;
}

/** 一帧回放所需的完整局面（去掉存档元信息） */
type RegicideState = Omit<SavedState, "version" | "savedAt">;

/** 一局里的一个玩家操作。回放只保存 seed + 这些操作，重建时逐步重演 */
export type RegicideAction =
    | { t: "play"; ids: string[] }
    | { t: "defend"; ids: string[] }
    | { t: "flip" };

/** 回放的一帧：操作描述 + 完整局面（markRaw 避免深度代理） */
export interface RegicideReplayFrame {
    label: string;
    state: RegicideState;
}

/** 回放数据：seed + 行动序列 */
export interface RegicideReplayV2 {
    version: 1;
    seed: number;
    actions: RegicideAction[];
}

export const useRegicideGame = defineStore("regicideGame", () => {
    const turn = ref(1);
    const phase = ref<Phase>("play");
    const hand = ref<Card[]>([]);
    const drawPile = ref<Card[]>([]);
    const discard = ref<Card[]>([]);
    const enemyQueue = ref<Card[]>([]);
    const enemy = ref<Enemy | null>(null);
    const shield = ref(0);
    const required = ref(0);
    const flips = ref(JESTER_FLIPS);
    const defeated = ref<Card[]>([]);
    const converted = ref(0);
    const log = ref<LogEntry[]>([]);
    const startedAt = ref(0);

    const selected = ref<string[]>([]);
    const defenseSelected = ref<string[]>([]);

    let logId = 0;

    /* ---- 回放：seed + 行动序列 ---- */
    /** 本局随机种子；回放时用同一 seed 重建牌堆与皇室队列 */
    const seed = ref(0);
    const actions = ref<RegicideAction[]>([]);
    /** 回放模式：只读驱动局面，禁交互、不写存档、不写战绩 */
    const replayMode = ref(false);
    /** 回放帧缓存：只在重建时整体写入、之后只读 */
    const replayFrames = shallowRef<RegicideReplayFrame[]>([]);
    const replayIndex = ref(0);
    /** 刚写入的战绩引用，供结算弹窗「保存本局回放」补写 replayV2 */
    const lastRecord = shallowRef<RegicideRecord | null>(null);
    /** 重建期间：操作只写回放帧，不写 actions */
    let rebuildingFrames = false;
    /** 当前对局消费的随机源，newGame 时按 seed 初始化 */
    let rng: () => number = Math.random;

    const finished = computed(() => phase.value === "won" || phase.value === "lost");
    const bossName = computed(() =>
        enemy.value ? enemyName(enemy.value.suit, enemy.value.royal) : "",
    );
    const grade = computed<Grade>(() =>
        flips.value >= 2 ? "gold" : flips.value === 1 ? "silver" : "bronze",
    );
    /** 手牌为空时只能靠小丑续命 */
    const mustFlip = computed(
        () => phase.value === "play" && hand.value.length === 0,
    );
    const canFlip = computed(
        () =>
            flips.value > 0 &&
            drawPile.value.length > 0 &&
            (phase.value === "play" || phase.value === "defend"),
    );

    /* ---------- 选牌 ---------- */

    function pickFrom(list: Card[], ids: string[]): Card[] {
        return list.filter((card) => ids.includes(card.id));
    }

    const selectedCards = computed(() => pickFrom(hand.value, selected.value));
    const preview = computed(() => analysePlay(selectedCards.value, enemy.value));

    const defenseCards = computed(() => pickFrom(hand.value, defenseSelected.value));
    const defenseValue = computed(() => handValue(defenseCards.value));
    const defenseReady = computed(
        () => required.value > 0 && defenseValue.value >= required.value,
    );
    const defenseShort = computed(() => Math.max(0, required.value - defenseValue.value));
    const handTotal = computed(() => handValue(hand.value));

    function pushLog(text: string, tone: LogTone = "info") {
        log.value.push({ id: logId++, turn: turn.value, tone, text });
        if (log.value.length > 160) log.value.splice(0, log.value.length - 160);
    }

    /** 手牌按点数从小到大排列，同点数按花色（♠♥♦♣）排序 */
    const SUIT_ORDER: Record<string, number> = {
        spade: 0,
        heart: 1,
        diamond: 2,
        club: 3,
    };
    const sortedHand = computed(() =>
        [...hand.value].sort(
            (a, b) => a.value - b.value || SUIT_ORDER[a.suit]! - SUIT_ORDER[b.suit]!,
        ),
    );

    /* ---------- 牌堆 ---------- */

    function draw(count: number): Card[] {
        const drawn: Card[] = [];
        while (
            drawn.length < count &&
            hand.value.length < HAND_LIMIT &&
            drawPile.value.length > 0
        ) {
            const card = drawPile.value.shift()!;
            hand.value.push(card);
            drawn.push(card);
        }
        return drawn;
    }

    /** ♥ 治疗：洗混弃牌堆，随机抽若干张压到摸牌堆底部 */
    function recycle(count: number) {
        if (count <= 0 || discard.value.length === 0) return;
        const pool = shuffle([...discard.value], rng).slice(0, count);
        const ids = new Set(pool.map((card) => card.id));
        discard.value = discard.value.filter((card) => !ids.has(card.id));
        drawPile.value.push(...pool);
        pushLog(`♥ 治疗：${pool.length} 张牌压到摸牌堆底部`, "info");
    }

    /* ---------- 开局 / 存档 ---------- */

    function newGame(fixedSeed?: number) {
        seed.value = fixedSeed ?? randomSeed();
        rng = mulberry32(seed.value);
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        actions.value = [];
        lastRecord.value = null;
        const deck = buildDeck(rng);
        enemyQueue.value = buildEnemyQueue(rng);
        hand.value = deck.splice(0, START_HAND);
        drawPile.value = deck;
        discard.value = [];
        defeated.value = [];
        converted.value = 0;
        log.value = [];
        logId = 0;
        turn.value = 1;
        shield.value = 0;
        required.value = 0;
        flips.value = JESTER_FLIPS;
        selected.value = [];
        defenseSelected.value = [];
        startedAt.value = Date.now();

        const first = toEnemy(enemyQueue.value.shift()!);
        enemy.value = first;
        phase.value = "play";
        pushLog(
            `战斗开始：${enemyName(first.suit, first.royal)}（${first.maxHp} 血 · 攻击 ${first.attack}）`,
            "info",
        );
        if (!rebuildingFrames) save();
    }

    /** 抓取可回放的完整局面（数组与敌人对象都克隆一份，避免后续修改污染帧数据） */
    function captureState(): RegicideState {
        return {
            turn: turn.value,
            phase: phase.value,
            hand: [...hand.value],
            drawPile: [...drawPile.value],
            discard: [...discard.value],
            enemyQueue: [...enemyQueue.value],
            enemy: enemy.value ? { ...enemy.value } : null,
            shield: shield.value,
            required: required.value,
            flips: flips.value,
            defeated: [...defeated.value],
            converted: converted.value,
            log: [...log.value],
            startedAt: startedAt.value,
        };
    }

    /** 把某一帧的局面写回 store */
    function applyState(state: RegicideState) {
        turn.value = state.turn;
        phase.value = state.phase;
        hand.value = [...state.hand];
        drawPile.value = [...state.drawPile];
        discard.value = [...state.discard];
        enemyQueue.value = [...state.enemyQueue];
        enemy.value = state.enemy ? { ...state.enemy } : null;
        shield.value = state.shield;
        required.value = state.required;
        flips.value = state.flips;
        defeated.value = [...state.defeated];
        converted.value = state.converted;
        log.value = [...state.log];
        startedAt.value = state.startedAt;
        logId = log.value.reduce((max, item) => Math.max(max, item.id + 1), 0);
        selected.value = [];
        defenseSelected.value = [];
    }

    function snapshot(): SavedState {
        return {
            version: SAVE_VERSION,
            savedAt: Date.now(),
            ...captureState(),
        };
    }

    function save() {
        // 回放模式：局面由回放驱动，绝不写真实存档
        if (replayMode.value) return;
        if (finished.value) return;
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot()));
        } catch {
            // 隐私模式下 localStorage 不可用，忽略
        }
    }

    function hasSave(): boolean {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return false;
            const parsed = JSON.parse(raw) as Partial<SavedState>;
            return (
                parsed.version === SAVE_VERSION &&
                parsed.phase !== "won" &&
                parsed.phase !== "lost" &&
                parsed.enemy !== null &&
                Array.isArray(parsed.hand)
            );
        } catch {
            return false;
        }
    }

    function load(): boolean {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return false;
            const data = JSON.parse(raw) as SavedState;
            if (data.version !== SAVE_VERSION || !data.enemy) return false;

            // 从回放/设置页恢复真实对局时，确保退出回放状态
            replayMode.value = false;
            replayFrames.value = [];
            replayIndex.value = 0;
            applyState({
                turn: data.turn ?? 1,
                phase: data.phase === "defend" ? "defend" : "play",
                hand: data.hand ?? [],
                drawPile: data.drawPile ?? [],
                discard: data.discard ?? [],
                enemyQueue: data.enemyQueue ?? [],
                enemy: data.enemy,
                shield: data.shield ?? 0,
                required: data.required ?? 0,
                flips: data.flips ?? JESTER_FLIPS,
                defeated: data.defeated ?? [],
                converted: data.converted ?? 0,
                log: data.log ?? [],
                startedAt: data.startedAt ?? Date.now(),
            });
            return true;
        } catch {
            return false;
        }
    }

    function clearSave() {
        try {
            localStorage.removeItem(SAVE_KEY);
        } catch {
            // 忽略
        }
    }

    /* ---------- 出牌 ---------- */

    function toggleCard(id: string) {
        if (phase.value !== "play") return;
        if (selected.value.includes(id)) {
            selected.value = selected.value.filter((item) => item !== id);
            return;
        }
        const card = hand.value.find((item) => item.id === id);
        if (!card) return;

        const next = [...selected.value, id];
        // 不合法的组合直接以新点的这张牌重新开始
        selected.value = validatePlay(pickFrom(hand.value, next)).legal ? next : [id];
    }

    function clearSelection() {
        selected.value = [];
    }

    /** 执行一次出牌（前置：play 阶段且选中的牌合法）；只改局面，不记录操作 */
    function performPlay() {
        if (phase.value !== "play") return;
        const current = enemy.value;
        const info = preview.value;
        if (!current || !info.legal) return;

        const ids = new Set(info.cards.map((card) => card.id));
        hand.value = hand.value.filter((card) => !ids.has(card.id));
        selected.value = [];

        /* 1. 花色效果：红桃治疗先于方块招募 */
        shield.value += info.shield;
        pushLog(
            `打出 ${describeCards(info.cards)}，攻击力 ${info.total}${info.doubled ? `，♣ 暴击 → ${info.damage}` : ""
            }`,
            "good",
        );
        if (info.blocked.length > 0) {
            pushLog(
                `${bossName.value} 压制了${info.blocked
                    .map((suit) => `${SUIT_META[suit].symbol}${SUIT_META[suit].power}`)
                    .join("、")}效果`,
                "bad",
            );
        }
        if (info.shield > 0) {
            pushLog(
                `♠ 防御：敌方攻击力 -${info.shield}（已累计 -${shield.value}）`,
                "good",
            );
        }
        if (info.recycle > 0) recycle(info.recycle);
        if (info.draw > 0) {
            const drawn = draw(info.draw);
            pushLog(
                `♦ 招募 ${drawn.length}/${info.draw} 张${drawn.length < info.draw ? "（手牌已满或摸牌堆已空）" : ""
                }`,
                "info",
            );
        }

        /* 2. 造成伤害并结算 */
        current.hp -= info.damage;

        if (current.hp < 0) {
            discard.value.push(...info.cards, current.card);
            defeated.value.push(current.card);
            pushLog(
                `击败 ${enemyName(current.suit, current.royal)}（${defeated.value.length}/${ENEMY_TOTAL}）`,
                "good",
            );
            nextEnemy();
            return;
        }

        if (current.hp === 0) {
            // 精确伤害：皇室成员被感化，进入摸牌堆顶部
            if (EXACT_KILL_RECYCLES_PLAYED) {
                drawPile.value.unshift(current.card, ...info.cards);
            } else {
                drawPile.value.unshift(current.card);
                discard.value.push(...info.cards);
            }
            defeated.value.push(current.card);
            converted.value += 1;
            pushLog(
                `刚好 ${info.damage} 点伤害感化了 ${enemyName(current.suit, current.royal)}，它加入摸牌堆顶部${EXACT_KILL_RECYCLES_PLAYED ? "，打出的牌也一并回到牌堆顶部" : ""
                }`,
                "good",
            );
            nextEnemy();
            return;
        }

        discard.value.push(...info.cards);
        beginDefense();
    }

    function confirmPlay() {
        if (phase.value !== "play") return;
        const info = preview.value;
        if (!info.legal) return;
        const action: RegicideAction = {
            t: "play",
            ids: info.cards.map((card) => card.id),
        };
        const label = `出牌 ${describeCards(info.cards)}`;
        performPlay();
        afterAction(action, label);
    }

    /* ---------- 结算 ---------- */

    function nextEnemy() {
        enemy.value = null;
        // 黑桃防御只对当前敌人生效，换人后清零
        shield.value = 0;
        if (enemyQueue.value.length === 0) {
            phase.value = "won";
            if (!replayMode.value) {
                clearSave();
                recordResult("won");
            }
            return;
        }
        const next = toEnemy(enemyQueue.value.shift()!);
        enemy.value = next;
        pushLog(
            `下一名：${enemyName(next.suit, next.royal)}（${next.maxHp} 血 · 攻击 ${next.attack}）`,
            "info",
        );
        endTurn();
    }

    function beginDefense() {
        const current = enemy.value!;
        const need = Math.max(0, current.attack - shield.value);
        required.value = need;

        if (need <= 0) {
            pushLog(`♠ 防御完全抵消了 ${enemyName(current.suit, current.royal)} 的反击`, "good");
            endTurn();
            return;
        }

        if (handTotal.value < need && !(flips.value > 0 && drawPile.value.length > 0)) {
            pushLog(
                `${enemyName(current.suit, current.royal)} 反击 ${need} 点，手牌不足以抵挡`,
                "bad",
            );
            lose();
            return;
        }

        pushLog(
            `${enemyName(current.suit, current.royal)} 反击 ${need} 点`,
            "hurt",
        );
        if (handTotal.value < need) {
            pushLog("手牌不足！", "bad");
        }
        defenseSelected.value = [];
        phase.value = "defend";
        save();
    }

    function toggleDefenseCard(id: string) {
        if (phase.value !== "defend") return;
        defenseSelected.value = defenseSelected.value.includes(id)
            ? defenseSelected.value.filter((item) => item !== id)
            : [...defenseSelected.value, id];
    }

    function clearDefense() {
        defenseSelected.value = [];
    }

    /** 执行一次抵挡弃牌（前置：defenseReady） */
    function performDefense(): boolean {
        if (!defenseReady.value) return false;
        const cards = defenseCards.value;
        const ids = new Set(cards.map((card) => card.id));
        hand.value = hand.value.filter((card) => !ids.has(card.id));
        discard.value.push(...cards);
        const over = defenseValue.value - required.value;
        pushLog(
            `弃掉 ${describeCards(cards)} 抵挡 ${required.value} 点${over > 0 ? `（溢出 ${over} 点）` : ""
            }`,
            "hurt",
        );
        defenseSelected.value = [];
        required.value = 0;
        endTurn();
        return true;
    }

    function confirmDefense() {
        if (!defenseReady.value) return;
        const cards = defenseCards.value;
        const action: RegicideAction = {
            t: "defend",
            ids: cards.map((card) => card.id),
        };
        const label = `抵挡 ${describeCards(cards)}`;
        performDefense();
        afterAction(action, label);
    }

    function endTurn() {
        turn.value += 1;
        selected.value = [];
        defenseSelected.value = [];
        required.value = 0;
        // 黑桃防御对当前敌人持续有效，这里不清零
        phase.value = "play";

        if (hand.value.length === 0) {
            if (flips.value > 0 && drawPile.value.length > 0) {
                pushLog("手牌已空，只能翻一张小丑重抽", "bad");
            } else {
                pushLog("手牌已空，既无法出牌也无法让步", "bad");
                lose();
                return;
            }
        }
        save();
    }

    /** 执行一次翻小丑重抽（前置：canFlip） */
    function performFlip(): boolean {
        if (!canFlip.value) return false;
        flips.value -= 1;
        const used = hand.value.length;
        if (used > 0) {
            discard.value.push(...hand.value);
            hand.value = [];
        }
        const drawn = draw(HAND_LIMIT);
        selected.value = [];
        defenseSelected.value = [];
        pushLog(
            `翻出小丑：弃掉 ${used} 张手牌，重抽 ${drawn.length} 张`,
            "info",
        );
        if (phase.value === "defend" && handTotal.value < required.value) {
            if (flips.value > 0 && drawPile.value.length > 0) {
                pushLog("重抽后仍然不足，还可以再翻一张小丑", "bad");
            } else {
                pushLog(`重抽后仍然无法抵挡 ${required.value} 点反击`, "bad");
                lose();
                return true;
            }
        }
        save();
        return true;
    }

    function flipJester() {
        if (!canFlip.value) return;
        performFlip();
        afterAction({ t: "flip" }, "翻小丑重抽");
    }

    function lose() {
        if (phase.value === "won" || phase.value === "lost") return;
        phase.value = "lost";
        if (replayMode.value) return;
        clearSave();
        recordResult("lost");
    }

    /** 对局结束时写一条战绩；回放期间跳过 */
    function recordResult(result: "won" | "lost") {
        if (replayMode.value) return;
        const lastDefeated = defeated.value[defeated.value.length - 1];
        const bossCard =
            result === "lost"
                ? enemy.value?.card ?? lastDefeated
                : lastDefeated;
        lastRecord.value = useRegicideRecord().add({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            time: Date.now(),
            result,
            turns: turn.value,
            defeated: defeated.value.length,
            converted: converted.value,
            flips: flips.value,
            grade: grade.value,
            boss: bossCard
                ? enemyName(bossCard.suit, bossCard.rank as RoyalRank)
                : "—",
            // 旧版文字战报不再写入新记录；老记录仍只读可看
            log: undefined,
        });
    }

    /* ------------------------------------------------------------ 回放 */

    /** 写入一帧回放画面（state 已克隆，markRaw 避免深度代理） */
    function pushReplayFrame(label: string) {
        replayFrames.value.push(markRaw({ label, state: captureState() }));
    }

    /** 玩家操作完成：重建时写入回放帧，正常对局时记录操作 */
    function afterAction(action: RegicideAction, label: string) {
        if (rebuildingFrames) {
            pushReplayFrame(label);
        } else if (!replayMode.value) {
            actions.value.push(action);
        }
    }

    /** 根据操作与当前手牌拼出这一步的简短描述（需在操作执行前调用） */
    function replayActionLabel(action: RegicideAction): string {
        if (action.t === "play") {
            return `出牌 ${describeCards(pickFrom(hand.value, action.ids))}`;
        }
        if (action.t === "defend") {
            return `抵挡 ${describeCards(pickFrom(hand.value, action.ids))}`;
        }
        return "翻小丑重抽";
    }

    /** 重建时执行一步操作；失败返回 false 中止重建 */
    function applyReplayAction(action: RegicideAction): boolean {
        if (action.t === "play") {
            selected.value = [...action.ids];
            if (!preview.value.legal) {
                selected.value = [];
                return false;
            }
            performPlay();
            return true;
        }
        if (action.t === "defend") {
            defenseSelected.value = [...action.ids];
            if (!defenseReady.value) {
                defenseSelected.value = [];
                return false;
            }
            return performDefense();
        }
        return performFlip();
    }

    /**
     * 从一份回放数据重建所有帧。全程 replayMode=true：禁交互、不写存档、不写战绩。
     */
    function rebuildReplay(replay: RegicideReplayV2): boolean {
        if (replay.version !== 1) return false;
        replayMode.value = true;
        replayIndex.value = 0;
        rebuildingFrames = true;
        newGame(replay.seed); // newGame 内部会置 replayMode=false、清 actions
        replayMode.value = true;
        rebuildingFrames = false;
        // 开局帧
        replayFrames.value = [
            markRaw({ label: "开局", state: captureState() }),
        ];
        for (const action of replay.actions) {
            rebuildingFrames = true;
            const label = replayActionLabel(action);
            const ok = applyReplayAction(action);
            if (ok) pushReplayFrame(label);
            rebuildingFrames = false;
            if (!ok) break; // 单步失败：保留此前帧，中止后续
        }
        // 回放从第一帧（开局）开始展示，而不是直接跳到终局帧
        const first = replayFrames.value[0];
        if (first) {
            replayIndex.value = 0;
            applyState(first.state);
        }
        if (!replayFrames.value.length) replayMode.value = false;
        return replayFrames.value.length > 0;
    }

    /** 跳到某一帧并把局面渲染出来 */
    function showReplayFrame(index: number) {
        if (!replayFrames.value.length) return;
        const i = Math.max(0, Math.min(index, replayFrames.value.length - 1));
        replayIndex.value = i;
        applyState(replayFrames.value[i]!.state);
    }

    /** 复位到未开局状态（不动存档）：退出回放、从结算返回主页时用，避免残留终局局面 */
    function resetToSetup() {
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        turn.value = 1;
        phase.value = "play";
        hand.value = [];
        drawPile.value = [];
        discard.value = [];
        enemyQueue.value = [];
        enemy.value = null;
        shield.value = 0;
        required.value = 0;
        flips.value = JESTER_FLIPS;
        defeated.value = [];
        converted.value = 0;
        log.value = [];
        logId = 0;
        startedAt.value = 0;
        selected.value = [];
        defenseSelected.value = [];
        actions.value = [];
        seed.value = 0;
        lastRecord.value = null;
    }

    /** 退出回放：清标记与帧并复位局面，避免残留终局状态在退出后弹出结算 */
    function exitReplay() {
        resetToSetup();
    }

    /** 导出当前对局的回放数据（seed + actions） */
    function exportReplay(): RegicideReplayV2 {
        return {
            version: 1,
            seed: seed.value,
            actions: actions.value.map((action): RegicideAction => {
                if (action.t === "play") {
                    return { t: "play", ids: [...action.ids] };
                }
                if (action.t === "defend") {
                    return { t: "defend", ids: [...action.ids] };
                }
                return { t: "flip" };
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
        turn,
        phase,
        hand,
        sortedHand,
        drawPile,
        discard,
        enemyQueue,
        enemy,
        shield,
        required,
        flips,
        defeated,
        converted,
        log,
        startedAt,
        selected,
        defenseSelected,
        finished,
        bossName,
        grade,
        mustFlip,
        canFlip,
        selectedCards,
        preview,
        defenseCards,
        defenseValue,
        defenseReady,
        defenseShort,
        handTotal,
        seed,
        actions,
        replayMode,
        replayFrames,
        replayIndex,
        lastRecord,
        newGame,
        hasSave,
        load,
        clearSave,
        toggleCard,
        clearSelection,
        confirmPlay,
        toggleDefenseCard,
        clearDefense,
        confirmDefense,
        flipJester,
        rebuildReplay,
        showReplayFrame,
        exitReplay,
        resetToSetup,
        exportReplay,
        saveReplayToLastRecord,
    };
});

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useRegicideGame, import.meta.hot));
}
