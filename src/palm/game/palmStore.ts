import { computed, markRaw, ref, shallowRef } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import {
    AchievementCards,
    achievementAreas,
    achievementName,
    achievementNos,
} from "../data/achievement";
import { BasicCardNames, BasicCards } from "../data/data";
import {
    makeOrders,
    orderBonusOf,
    orderSpec,
    type PalmOrder,
    type PalmOrderStatus,
} from "../data/orders";
import { VillagerCards, villagerNos } from "../data/villager";
import type {
    PalmCardSnapshot,
    PalmSaveFile,
    PalmSettings,
    PalmStartTask,
    PalmState,
    PalmStep,
} from "../data/palmSave";
import { PALM_SAVE_VERSION, isState } from "../data/palmSave";
import type { PalmReplayStep, PalmReplayV2 } from "../data/palmRecord";
import type { Palm } from "../modal/modal";
import { mulberry32, randomSeed } from "./rng";

/** 四个有效区域：a 面上半 / a 面下半 / b 面上半 / b 面下半 */
export type PalmArea = 1 | 2 | 3 | 4;
export type PalmActionKind = "produce" | "rotate" | "flip";
/** 牌来自基础牌组还是村民扩展 */
export type PalmCardSource = "basic" | "villager" | "achievement";
export type PalmItem = Palm.Item;
export type PalmCondition = Palm.Condition;
export type PalmCost = Palm.Condition[];
export type PalmAbility = Palm.Ability;

export interface PalmCardInstance {
    uid: string;
    /** 1–16 为基础建筑牌，1–7 为村民牌，17 为回合标记；配合 source 唯一 */
    cardNo: number;
    source: PalmCardSource;
    area: PalmArea;
    /** 是否已旋转 90° 成为资源牌 */
    stored: boolean;
    /** 生产时确定的资源内容 */
    resource?: PalmCondition;
    /** 生产出的万能资源数量（支付时可当作任意一种资源） */
    wild?: number;
    /** 「每场一次」的效果已经用掉 */
    used?: boolean;
    /** 村民技能本轮已经发动过 */
    activated?: boolean;
}

/** 回合标记卡的编号 */
export const TRACKER_NO = 17;
/** 默认只能查看牌库顶这么多张 */
export const PEEK_LIMIT = 3;
/** 每局轮数 */
export const ROUNDS = 8;
/** 同时可储存的资源牌上限 */
export const MAX_STORED = 4;
/** 村民扩展：每局从 7 张村民里随机抽这么多张加入牌库 */
export const VILLAGER_DRAW = 3;
/** 开局补给：1 石 + 1 鱼 + 1 木 */
export const STARTER_BONUS: PalmCondition = { Rock: 1, Fish: 1, Log: 1 };

/**
 * 一局里的一个玩家操作。回放只保存 seed + settings + 这些操作，
 * 重放时用同一 seed 重建牌库，再依次执行操作即可还原每一步局面。
 * uid 可以安全引用：重建时 uidSeed 从 0 按固定顺序生成，与原局一致。
 */
export type PalmAction =
    | { t: "perform"; index: number; kind: PalmActionKind; payUids: string[] }
    | { t: "discard" }
    | { t: "releaseStored"; uid: string }
    | { t: "activateVillager"; uid: string }
    | { t: "submitOrder"; no: number; payUids: string[] }
    | { t: "startUpgrade"; uid: string; kind: "rotate" | "flip" }
    | { t: "startMove"; uid: string };

const cardNos = Object.keys(BasicCards)
    .map(Number)
    .sort((a, b) => a - b);

const CARDS_BY_SOURCE: Record<
    PalmCardSource,
    Record<string, Palm.PartialCard>
> = {
    basic: BasicCards,
    villager: VillagerCards,
    achievement: AchievementCards,
};

/** 按来源取出某张牌某个朝向的内容 */
export const contentAt = (
    source: PalmCardSource,
    cardNo: number,
    area: PalmArea,
): Palm.Content | undefined =>
    CARDS_BY_SOURCE[source]?.[String(cardNo)]?.[area];

export const contentOf = (
    cardNo: number,
    area: PalmArea,
    source: PalmCardSource = "basic",
) => contentAt(source, cardNo, area);

/** 牌面显示名：村民 / 功绩牌写在数据里，基础牌查名字表 */
export const nameOf = (card: {
    cardNo: number;
    source: PalmCardSource;
    area?: PalmArea;
}) =>
    contentAt(card.source, card.cardNo, card.area ?? 1)?.name ??
    (card.source === "basic"
        ? BasicCardNames[card.cardNo]
        : card.source === "achievement"
            ? achievementName(card.cardNo)
            : undefined);

export const labelOf = (card: {
    cardNo: number;
    source: PalmCardSource;
    area?: PalmArea;
}) => nameOf(card) ?? `${card.cardNo} 号`;

/** 旋转 180°：同面上下互换 */
export const rotatedArea = (area: PalmArea): PalmArea =>
    area === 1 ? 2 : area === 2 ? 1 : area === 3 ? 4 : 3;

/** 翻面：同一上下位置换到另一面 */
export const flippedArea = (area: PalmArea): PalmArea =>
    area === 1 ? 3 : area === 3 ? 1 : area === 2 ? 4 : 2;

/**
 * 回合标记卡的下一个朝向。
 * 牌面印刷为：a 面正向 1/5、a 面倒置 2/6、b 面倒置 3/7、b 面正向 4/8，
 * 因此推进顺序是 1 → 2 → 4 → 3 → 1（旋转、翻面交替）。
 */
export const nextTrackerArea = (area: PalmArea): PalmArea =>
    area === 1 ? 2 : area === 2 ? 4 : area === 4 ? 3 : 1;

/** 该朝向是否具备某个行动；null 表示不可用，[] 表示免费 */
export function actionCostOf(
    cardNo: number,
    area: PalmArea,
    kind: PalmActionKind,
    source: PalmCardSource = "basic",
): PalmCost | null {
    const content = contentOf(cardNo, area, source);
    if (!content) return null;
    if (kind === "produce") {
        return content.produce ? (content.produce.cons ?? []) : null;
    }
    if (kind === "rotate") {
        return content.rotate ? content.rotate.cons : null;
    }
    return content.flip ? content.flip.cons : null;
}

/** 生产这张牌时提供的资源；已经生产过的以当时确定的为准 */
export function gainOf(card: PalmCardInstance): Palm.Condition {
    return card.stored && card.resource
        ? card.resource
        : gainAt(card.cardNo, card.area, card.source);
}

/** 这张牌横置后提供的万能资源数量 */
export function wildOf(card: PalmCardInstance): number {
    return card.stored ? (card.wild ?? 0) : 0;
}

/** 这个朝向生产时会产出多少万能资源 */
export function wildAt(card: {
    cardNo: number;
    area: PalmArea;
    source: PalmCardSource;
}): number {
    return contentOf(card.cardNo, card.area, card.source)?.produce?.wild ?? 0;
}

/** 指定朝向的资源产出 */
export function gainAt(
    cardNo: number,
    area: PalmArea,
    source: PalmCardSource = "basic",
): Palm.Condition {
    return contentOf(cardNo, area, source)?.produce?.gain ?? {};
}

/** 该朝向的星星分 */
export function repuOf(card: { cardNo: number; area: PalmArea; source: PalmCardSource }): number {
    return repuAt(card.cardNo, card.area, card.source);
}

/** 指定朝向的星星分 */
export function repuAt(
    cardNo: number,
    area: PalmArea,
    source: PalmCardSource = "basic",
): number {
    return contentOf(cardNo, area, source)?.repu ?? 0;
}

/** 该朝向的常驻能力 */
export function abilityOf(card: {
    cardNo: number;
    area: PalmArea;
    source: PalmCardSource;
}): PalmAbility | undefined {
    return contentOf(card.cardNo, card.area, card.source)?.ability;
}

/** 从 from 换到 to 需要执行的动作 */
export function relationLabel(from: PalmArea, to: PalmArea): string {
    const sameSide = from <= 2 === to <= 2;
    if (sameSide) return "旋转";
    return from % 2 === to % 2 ? "翻面" : "翻面 + 旋转";
}

/** 这张牌存在哪些朝向 */
export function areasOf(card: {
    source: PalmCardSource;
    cardNo: number;
}): PalmArea[] {
    if (card.source === "villager") return [1, 2];
    // 功绩卡跳过 a 面的解锁条件，只用 b 面
    if (card.source === "achievement") return achievementAreas(card.cardNo);
    return [1, 2, 3, 4];
}

/** 这张牌除当前朝向外的其它朝向 */
export function otherAreasOf(card: {
    source: PalmCardSource;
    cardNo: number;
    area: PalmArea;
}): PalmArea[] {
    return areasOf(card).filter((item) => item !== card.area);
}

/** 多组资源相加 */
function merge(...sources: Palm.Condition[]): Palm.Condition {
    const total: Palm.Condition = {};
    for (const source of sources) {
        for (const [item, amount] of Object.entries(source)) {
            const key = item as PalmItem;
            total[key] = (total[key] ?? 0) + (amount ?? 0);
        }
    }
    return total;
}

/** 多张资源牌的合计产出 */
function totalGain(cards: PalmCardInstance[]): Palm.Condition {
    return merge(...cards.map((card) => gainOf(card)));
}

/** 多张资源牌的万能资源合计 */
function totalWild(cards: PalmCardInstance[]): number {
    return cards.reduce((sum, card) => sum + wildOf(card), 0);
}

/** 合计资源（含万能）是否覆盖某一组花费 */
function coversWithWild(
    total: Palm.Condition,
    wild: number,
    need: Palm.Condition,
): boolean {
    let deficit = 0;
    for (const [item, amount] of Object.entries(need)) {
        const lack = (amount ?? 0) - (total[item as PalmItem] ?? 0);
        if (lack > 0) deficit += lack;
    }
    return deficit <= wild;
}

/** Fisher–Yates 洗牌，返回新数组；rng 可注入以保证回放确定性 */
function shuffled<T>(list: readonly T[], rng: () => number = Math.random): T[] {
    const next = [...list];
    for (let i = next.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [next[i], next[j]] = [next[j]!, next[i]!];
    }
    return next;
}

function cloneState(state: PalmState): PalmState {
    return {
        roundsCompleted: state.roundsCompleted,
        turn: state.turn,
        upgrades: state.upgrades,
        bonusStars: state.bonusStars ?? 0,
        lastEvent: state.lastEvent,
        bonus: { ...state.bonus },
        deck: state.deck.map(copySnapshot),
        retired: (state.retired ?? []).map(copySnapshot),
        startTasks: (state.startTasks ?? []).map((task) => ({
            ...task,
            cardNos: [...task.cardNos],
        })),
        orders: (state.orders ?? []).map((order) => ({
            ...order,
            need: { ...order.need },
        })),
        orderStars: state.orderStars ?? 0,
    };
}

/** 深拷贝一张牌的快照（资源对象要拆开） */
function copySnapshot(card: PalmCardSnapshot): PalmCardSnapshot {
    return {
        ...card,
        resource: card.resource ? { ...card.resource } : undefined,
    };
}

export const usePalm = defineStore("palm", () => {
    const deck = ref<PalmCardInstance[]>([]);
    const roundsCompleted = ref(0);
    const turn = ref(0);
    /** 升级次数：执行旋转 / 翻面的累计次数 */
    const upgrades = ref(0);
    /** 村民能力带来的额外星星 */
    const bonusStars = ref(0);
    const gameOver = ref(false);
    const lastEvent = ref<string | null>(null);
    /** 开局补给资源，有效期一回合 */
    const bonus = ref<PalmCondition>({});
    /** 全部历史步骤，末位即当前状态；用于撤回与回放 */
    const steps = ref<PalmStep[]>([]);
    /** 开局效果待处理的队列（兽牙 / 幻象石头 / 伟大的斧） */
    const startTasks = ref<PalmStartTask[]>([]);
    /** 效果已结算、移出取牌循环的牌（仍留在牌库列表里） */
    const retiredCards = ref<PalmCardInstance[]>([]);
    /** 订单扩展：4 张订单（未启用时为空） */
    const orders = ref<PalmOrder[]>([]);
    /** 订单收益累计的声望 */
    const orderStars = ref(0);
    const settings = ref<PalmSettings>({
        starter: false,
        villagers: false,
        achievements: [],
        peekAll: false,
        orders: false,
    });
    /** 每次状态变化自增，供自动存档监听 */
    const revision = ref(0);
    let uidSeed = 0;

    /* ---- 回放：seed + 行动序列 ---- */
    /** 本局随机种子；回放时用同一 seed 重建牌库 */
    const seed = ref(0);
    /** 本局已执行的操作序列，回放引擎据此逐步重建局面 */
    const actions = ref<PalmAction[]>([]);
    /**
     * 回放模式：true 时局面由回放引擎驱动，UI 应禁用一切玩家操作，
     * 且不写自动存档、不写战绩记录。
     */
    const replayMode = ref(false);
    /**
     * 当前回放帧缓存：每一步重建后的 label + 完整状态。
     * 帧数据只在重建时整体写入一次、之后只读；用 shallowRef + markRaw 避免
     * Vue 对上百帧完整局面做深度响应式代理（这是进入回放卡顿的主因之一）。
     */
    const replayFrames = shallowRef<{ label: string; state: PalmState }[]>([]);
    /** 当前回放帧下标 */
    const replayIndex = ref(0);
    /** 重建期间：pushStep 把帧写入 replayFrames，而不是写 steps（单一帧来源） */
    let rebuildingFrames = false;

    const topCards = computed(() => deck.value.slice(0, 2));
    /** 设置里允许看完整顺序时给全部牌，否则只给牌库顶 3 张 */
    const peekCards = computed(() =>
        settings.value.peekAll
            ? deck.value.slice()
            : deck.value.slice(0, PEEK_LIMIT),
    );
    /** 回合标记卡实例（用于展示当前轮次的牌面） */
    const trackerCard = computed(
        () => deck.value.find((card) => card.cardNo === TRACKER_NO) ?? null,
    );
    const storedCards = computed(() => deck.value.filter((card) => card.stored));
    /**
     * 已储存资源 + 距离「被顶到牌库顶而自动回收」还剩几回合。
     * 牌库每回合把顶上 1 张移到底部，所以这张牌前面有几张就还剩几回合。
     */
    const storedEntries = computed(() =>
        deck.value
            .map((card, index) => ({ card, turns: index }))
            .filter((entry) => entry.card.stored),
    );
    const storedCount = computed(() => storedCards.value.length);
    const round = computed(() =>
        Math.min(ROUNDS, roundsCompleted.value + 1),
    );
    /** 距离本轮结束（回合标记卡）还剩多少张 */
    const remaining = computed(() => {
        const index = deck.value.findIndex((card) => card.cardNo === TRACKER_NO);
        return index < 0 ? 0 : index + 1;
    });
    /** 已完成订单数 / 结算时的额外声望 */
    const completedOrders = computed(
        () => orders.value.filter((order) => order.done).length,
    );
    const orderBonus = computed(() => orderBonusOf(completedOrders.value));
    /** 已打满 8 轮（含刚结束、尚未刷新标记的情况） */
    const finished = computed(
        () => gameOver.value || roundsCompleted.value >= ROUNDS,
    );
    const score = computed(
        () =>
            deck.value.reduce((sum, card) => sum + repuOf(card), 0) +
            retiredCards.value.reduce((sum, card) => sum + repuOf(card), 0) +
            bonusStars.value +
            orderStars.value +
            // 订单的完成数量奖励只在结算时计入
            (finished.value ? orderBonus.value : 0),
    );
    /** 当前待处理的开局效果；为空表示开局已经处理完 */
    const startTask = computed(() => startTasks.value[0] ?? null);
    const hasBonus = computed(() => Object.keys(bonus.value).length > 0);
    const canUndo = computed(() => !gameOver.value && steps.value.length > 1);

    /** 当前生效的全部常驻能力（只看牌库中各牌当前的朝向） */
    const activeAbilities = computed(() =>
        deck.value.flatMap((card) => {
            // 横置成资源牌时只露出资源条，能力不生效
            if (card.stored) return [];
            // 村民技能是主动技：每一轮发动一次，持续到本轮结束
            if (card.source === "villager" && !card.activated) return [];
            const ability = abilityOf(card);
            return ability ? [{ card, ability }] : [];
        }),
    );

    /** 这张村民牌现在能否发动技能 */
    function canActivate(uid: string): boolean {
        const card = deck.value.find((item) => item.uid === uid);
        return Boolean(card && activateReason(card) === null);
    }

    /** 不能发动时的原因；null 表示可以发动 */
    function activateReason(card: PalmCardInstance): string | null {
        if (gameOver.value) return "本局已结束";
        if (card.source !== "villager") return "不是村民牌";
        if (card.area !== 2) return "先付资源招募它";
        if (card.stored) return "正在充当资源";
        if (card.activated) return "本轮已发动";
        if (!abilityOf(card)) return "这张村民没有技能";
        return null;
    }

    /** 已储存资源上限，村民能力可以把它抬高 */
    const storeLimit = computed(() => {
        let limit = MAX_STORED;
        for (const { ability } of activeAbilities.value) {
            if (ability.id === "storeLimit")
                limit = Math.max(limit, ability.value);
        }
        return limit;
    });

    /** 每执行一次升级（旋转 / 翻面）额外获得的星星 */
    const upgradeStars = computed(() =>
        activeAbilities.value.reduce(
            (sum, { ability }) =>
                sum + (ability.id === "upgradeScore" ? ability.amount : 0),
            0,
        ),
    );

    /** 消耗减免：所有花费里每种资源各减这么多（最低 0） */
    const discount = computed(() =>
        activeAbilities.value.reduce(
            (sum, { ability }) =>
                sum + (ability.id === "discount" ? ability.amount : 0),
            0,
        ),
    );

    /** 把减免作用到一组花费上 */
    function discounted(cost: PalmCost): PalmCost {
        const amount = discount.value;
        if (!amount) return cost;
        return cost.map((option) => {
            const next: PalmCondition = {};
            for (const [item, need] of Object.entries(option)) {
                const left = (need ?? 0) - amount;
                if (left > 0) next[item as PalmItem] = left;
            }
            return next;
        });
    }

    /** 「2 张房屋升级到 3⬆ 或更高」这类非资源门槛是否满足 */
    function requireMet(require?: { housesUpgraded?: number }): boolean {
        const need = require?.housesUpgraded;
        if (!need) return true;
        const done = deck.value.filter(
            (card) =>
                card.source === "basic" &&
                BasicCardNames[card.cardNo] === "房屋" &&
                card.area >= 3,
        ).length;
        return done >= need;
    }

    /** 这个行动被门槛挡住的原因；null 表示没被挡 */
    function blockedReason(
        card: { cardNo: number; area: PalmArea; source: PalmCardSource },
        kind: PalmActionKind,
    ): string | null {
        const content = contentOf(card.cardNo, card.area, card.source);
        if (actionCostOf(card.cardNo, card.area, kind, card.source) === null) {
            return null;
        }
        if (!content?.require || requireMet(content.require)) return null;
        // 这个提示用于 title 提示，富文本牌面说明退化为通用文案
        return typeof content.note === "string" ? content.note : "条件未满足";
    }

    /** 某个行动的实际花费（已计入减免与门槛）；null 表示不可用 */
    function costOf(
        card: {
            cardNo: number;
            area: PalmArea;
            source: PalmCardSource;
            used?: boolean;
        },
        kind: PalmActionKind,
    ): PalmCost | null {
        const base = actionCostOf(card.cardNo, card.area, kind, card.source);
        if (base === null) return null;
        // 每场一次的效果用掉之后不能再生产
        if (kind === "produce" && card.used) return null;
        // 额外的牌面门槛（例如「2 张房屋升级到 3⬆ 或更高」）
        if (blockedReason(card, kind) !== null) return null;
        return discounted(base);
    }

    function makeCard(
        cardNo: number,
        source: PalmCardSource = "basic",
    ): PalmCardInstance {
        uidSeed += 1;
        return {
            uid: `${source === "villager" ? "v" : "c"}${cardNo}-${uidSeed}`,
            cardNo,
            source,
            area: areasOf({ source, cardNo })[0] ?? 1,
            stored: false,
        };
    }

    /** 当前局面导出为一份纯数据 */
    function captureState(): PalmState {
        return {
            roundsCompleted: roundsCompleted.value,
            turn: turn.value,
            upgrades: upgrades.value,
            bonusStars: bonusStars.value,
            lastEvent: lastEvent.value,
            bonus: { ...bonus.value },
            deck: deck.value.map(snapshot),
            retired: retiredCards.value.map(snapshot),
            startTasks: startTasks.value.map((task) => ({ ...task })),
            orders: orders.value.map((order) => ({
                ...order,
                need: { ...order.need },
            })),
            orderStars: orderStars.value,
        };
    }

    /** 单张牌导出为纯数据 */
    function snapshot(card: PalmCardInstance): PalmCardSnapshot {
        return {
            cardNo: card.cardNo,
            source: card.source,
            area: card.area,
            stored: card.stored,
            resource: card.resource ? { ...card.resource } : undefined,
            wild: card.wild,
            used: card.used,
            activated: card.activated,
        };
    }

    function restore(card: PalmCardSnapshot): PalmCardInstance {
        const source = card.source ?? "basic";
        uidSeed += 1;
        return {
            uid: `${source === "villager" ? "v" : "c"}${card.cardNo}-${uidSeed}`,
            cardNo: card.cardNo,
            source,
            area: card.area,
            stored: card.stored,
            resource: card.resource ? { ...card.resource } : undefined,
            wild: card.wild,
            used: card.used,
            activated: card.activated,
        };
    }

    /** 用一份纯数据覆盖当前局面 */
    function applyState(state: PalmState) {
        uidSeed = 0;
        deck.value = state.deck.map(restore);
        retiredCards.value = (state.retired ?? []).map(restore);
        startTasks.value = (state.startTasks ?? []).map((task) => ({
            ...task,
        }));
        orders.value = (state.orders ?? []).map((order) => ({
            ...order,
            need: { ...order.need },
        }));
        orderStars.value = state.orderStars ?? 0;
        roundsCompleted.value = state.roundsCompleted;
        turn.value = state.turn;
        upgrades.value = state.upgrades ?? 0;
        bonusStars.value = state.bonusStars ?? 0;
        lastEvent.value = state.lastEvent ?? null;
        bonus.value = { ...(state.bonus ?? {}) };
        gameOver.value = false;
        revision.value += 1;
    }

    function pushStep(label: string) {
        const frame = markRaw({ label, state: captureState() });
        if (rebuildingFrames) {
            // 回放重建：只写回放帧，不再额外写 steps（避免双份完整状态）
            replayFrames.value.push(frame);
        } else {
            steps.value.push(frame);
        }
    }

    /** 记录一条玩家操作；回放重建时不记录（避免污染） */
    function recordAction(action: PalmAction) {
        if (!replayMode.value) actions.value.push(action);
    }

    /** 同步设置（例如从存档恢复后沿用本地的显示选项） */
    function applySettings(next: Partial<PalmSettings>) {
        settings.value = { ...settings.value, ...next };
    }

    /**
     * 开新局：洗混基础牌（可选村民 / 功绩牌），回合标记卡放在最底。
     * 传入 seed 时用确定性 PRNG 洗牌与生成订单，供回放重建同一局面；
     * 不传则随机生成 seed（普通对局）。
     */
    function start(next?: Partial<PalmSettings>, fixedSeed?: number) {
        if (next) settings.value = { ...settings.value, ...next };
        seed.value = fixedSeed ?? randomSeed();
        replayMode.value = false;
        replayFrames.value = [];
        actions.value = [];
        const rng = mulberry32(seed.value);
        uidSeed = 0;
        const order: PalmCardInstance[] = cardNos.map((cardNo) =>
            makeCard(cardNo),
        );
        if (settings.value.villagers) {
            // 每局只随机抽 3 张村民加入牌库
            order.push(
                ...shuffled(villagerNos, rng)
                    .slice(0, VILLAGER_DRAW)
                    .map((cardNo) => makeCard(cardNo, "villager")),
            );
        }
        const pick = new Set(settings.value.achievements ?? []);
        order.push(
            ...achievementNos
                .filter((cardNo) => pick.has(cardNo))
                .map((cardNo) => makeCard(cardNo, "achievement")),
        );
        deck.value = [
            ...shuffled(order, rng),
            {
                uid: "tracker",
                cardNo: TRACKER_NO,
                source: "basic",
                area: 1,
                stored: false,
            },
        ];
        retiredCards.value = [];
        startTasks.value = buildStartTasks();
        orders.value = settings.value.orders ? makeOrders(rng) : [];
        orderStars.value = 0;
        roundsCompleted.value = 0;
        turn.value = 0;
        upgrades.value = 0;
        bonusStars.value = 0;
        gameOver.value = false;
        lastEvent.value = null;
        bonus.value = settings.value.starter ? { ...STARTER_BONUS } : {};
        steps.value = [];
        pushStep("开局");
        revision.value += 1;
    }

    function moveToBack(index: number) {
        const [card] = deck.value.splice(index, 1);
        if (card) deck.value.push(card);
    }

    /** 名字对应的基础牌编号，例如「船屋」→ 1 / 2 / 3 */
    function cardNosNamed(name: string): number[] {
        return cardNos.filter((no) => BasicCardNames[no] === name);
    }

    /** 勾选的功绩卡里，需要在开局时结算效果的那些 */
    function buildStartTasks(): PalmStartTask[] {
        const pick = new Set(settings.value.achievements ?? []);
        const tasks: PalmStartTask[] = [];
        if (pick.has(1)) {
            tasks.push({
                kind: "upgrade",
                featNo: 1,
                title: "兽牙",
                note: "游戏开始时，一个船屋升级 1⬆",
                cardNos: cardNosNamed("船屋"),
            });
        }
        if (pick.has(7)) {
            tasks.push({
                kind: "move",
                featNo: 7,
                title: "幻象石头",
                note: "游戏开始时，将任意一张牌移到牌组的前面",
                cardNos: [],
            });
        }
        if (pick.has(9)) {
            tasks.push({
                kind: "upgrade",
                featNo: 9,
                title: "伟大的斧",
                note: "游戏开始时，一个樵夫升级 1⬆",
                cardNos: cardNosNamed("樵夫"),
            });
        }
        return tasks;
    }

    /** 把一张牌移出取牌循环：仍然留在牌库列表里，但不再出现在牌库顶 */
    function retire(card: PalmCardInstance) {
        const index = deck.value.indexOf(card);
        if (index < 0) return;
        deck.value.splice(index, 1);
        card.stored = false;
        card.resource = undefined;
        card.wild = undefined;
        retiredCards.value.push(card);
    }

    /** 一项开局效果结算完毕：移出触发它的功绩卡，并记录一步 */
    function finishStartTask(task: PalmStartTask, label: string) {
        startTasks.value = startTasks.value.filter((item) => item !== task);
        const feat = deck.value.find(
            (card) =>
                card.source === "achievement" && card.cardNo === task.featNo,
        );
        if (feat) {
            const name = labelOf(feat);
            retire(feat);
            lastEvent.value = `${label}（${name} 已结算，移出取牌循环。）`;
        } else {
            lastEvent.value = label;
        }
        pushStep(label);
        revision.value += 1;
    }

    /** 结算「升级 1⬆」类开局效果：选择旋转或翻面 */
    function resolveStartUpgrade(uid: string, kind: PalmActionKind): boolean {
        const task = startTask.value;
        if (!task || task.kind !== "upgrade") return false;
        if (kind !== "rotate" && kind !== "flip") return false;
        const card = deck.value.find((item) => item.uid === uid);
        if (!card) return false;
        if (card.source !== "basic" || !task.cardNos.includes(card.cardNo)) {
            return false;
        }
        card.area =
            kind === "rotate" ? rotatedArea(card.area) : flippedArea(card.area);
        finishStartTask(
            task,
            `${task.title}：${labelOf(card)}${kind === "rotate" ? "旋转 180°" : "翻面"}，升级 1⬆。`,
        );
        recordAction({ t: "startUpgrade", uid, kind });
        return true;
    }

    /** 结算「移到牌组前面」类开局效果 */
    function resolveStartMove(uid: string): boolean {
        const task = startTask.value;
        if (!task || task.kind !== "move") return false;
        const index = deck.value.findIndex((item) => item.uid === uid);
        if (index < 0) return false;
        const [card] = deck.value.splice(index, 1);
        if (!card) return false;
        deck.value.unshift(card);
        finishStartTask(
            task,
            `${task.title}：${labelOf(card)}被移到牌库的最前面。`,
        );
        recordAction({ t: "startMove", uid });
        return true;
    }

    /** 开局补给只在本轮有效，轮次推进后立即失效 */
    function expireBonus() {
        if (roundsCompleted.value < 1 || !hasBonus.value) return;
        bonus.value = {};
        lastEvent.value = `${lastEvent.value ?? ""}（开局补给已过期）`;
    }

    /**
     * 每次牌序变化后结算牌库顶：回合标记卡 → 换轮；
     * 已储存的资源牌被顶上来 → 立即回收（资源浪费）。
     */
    function settle() {
        while (!gameOver.value && deck.value.length > 0) {
            const top = deck.value[0]!;
            if (top.cardNo === TRACKER_NO) {
                // 回合标记卡翻 / 转到下一个数字，再放到牌库底
                top.area = nextTrackerArea(top.area);
                moveToBack(0);
                roundsCompleted.value += 1;
                // 新一轮：村民技能重新可以发动一次
                [...deck.value, ...retiredCards.value].forEach((card) => {
                    card.activated = false;
                });
                if (roundsCompleted.value >= ROUNDS) {
                    gameOver.value = true;
                    lastEvent.value = `第 ${ROUNDS} 轮结束，本局结束。`;
                    expireBonus();
                    return;
                }
                lastEvent.value = `第 ${roundsCompleted.value} 轮结束，进入第 ${roundsCompleted.value + 1} 轮。`;
                expireBonus();
                continue;
            }
            if (top.used && !top.stored) {
                retire(top);
                continue;
            }
            if (top.stored) {
                top.stored = false;
                moveToBack(0);
                if (top.used) retire(top);
                lastEvent.value =
                    "已储存的资源牌被顶到牌库顶，按规则自动回收，资源浪费。";
                continue;
            }
            return;
        }
    }

    /**
     * 校验并执行支付：整张资源牌一次性消耗，多余资源作废；
     * 开局补给视为额外资源池，优先扣除。
     */
    function payWith(uids: string[], cost: PalmCost): boolean {
        const picked = uids
            .map((uid) => deck.value.find((card) => card.uid === uid))
            .filter((card): card is PalmCardInstance => Boolean(card));
        if (picked.length !== uids.length) return false;
        if (picked.some((card) => !card.stored)) return false;
        if (!cost.length) return picked.length === 0;

        const total = merge(totalGain(picked), bonus.value);
        const wild = totalWild(picked);
        const matched = cost.find((option) =>
            coversWithWild(total, wild, option),
        );
        if (!matched) return false;

        for (const [item, amount] of Object.entries(matched)) {
            const key = item as PalmItem;
            const fromBonus = Math.min(bonus.value[key] ?? 0, amount ?? 0);
            if (fromBonus <= 0) continue;
            const left = (bonus.value[key] ?? 0) - fromBonus;
            if (left > 0) bonus.value[key] = left;
            else delete bonus.value[key];
        }

        picked.forEach((card) => {
            card.stored = false;
            // 效果已用尽的牌交出资源后退出取牌循环
            if (card.used) retire(card);
        });
        return true;
    }

    /** 为某个花费挑一组数量最少的资源牌；null 表示付不起 */
    function findPayment(cost: PalmCost): string[] | null {
        if (!cost.length) return [];
        const pool = storedCards.value;
        let best: string[] | null = null;
        for (let mask = 0; mask < 1 << pool.length; mask += 1) {
            const subset = pool.filter((_, index) => mask & (1 << index));
            if (best !== null && subset.length >= best.length) continue;
            const total = merge(totalGain(subset), bonus.value);
            const wild = totalWild(subset);
            if (cost.some((option) => coversWithWild(total, wild, option))) {
                best = subset.map((card) => card.uid);
            }
        }
        return best;
    }

    const canAfford = (cost: PalmCost | null) =>
        cost !== null && findPayment(cost) !== null;

    /** 已选中的资源（含万能）能否付清这笔花费，供支付面板实时校验 */
    function canPay(uids: string[], cost: PalmCost): boolean {
        if (!cost.length) return true;
        const picked = uids
            .map((uid) => storedCards.value.find((card) => card.uid === uid))
            .filter((card): card is PalmCardInstance => Boolean(card));
        const total = merge(totalGain(picked), bonus.value);
        return cost.some((option) =>
            coversWithWild(total, totalWild(picked), option),
        );
    }

    /** 执行行动；index 为牌库顶的下标 0 或 1 */
    function perform(
        index: number,
        kind: PalmActionKind,
        payUids: string[] = [],
    ): boolean {
        if (gameOver.value) return false;
        if (index !== 0 && index !== 1) return false;
        const card = deck.value[index];
        if (!card || card.cardNo === TRACKER_NO) return false;

        const cost = costOf(card, kind);
        if (cost === null) return false;
        if (kind === "produce" && storedCount.value >= storeLimit.value)
            return false;

        if (!payWith(payUids, cost)) return false;

        const before = card.area;
        const label = labelOf(card);
        if (kind === "produce") {
            card.stored = true;
            card.resource = { ...gainAt(card.cardNo, card.area, card.source) };
            card.wild = wildAt(card);
            // 「每场一次」的牌生产过就标记为已消耗
            if (contentOf(card.cardNo, card.area, card.source)?.produce?.once) {
                card.used = true;
            }
            lastEvent.value = `${label}进行生产获得资源。`;
        } else {
            // 村民能力在升级前结算：这张牌自己转成村民面时，本次不计入
            const stars = upgradeStars.value;
            card.area =
                kind === "rotate" ? rotatedArea(before) : flippedArea(before);
            upgrades.value += 1;
            bonusStars.value += stars;
            lastEvent.value = `${label}${kind === "rotate" ? "旋转 180°" : "翻面"}。`;
            if (stars > 0) lastEvent.value += `村民能力 +${stars}★。`;
        }

        const stepLabel =
            kind === "produce"
                ? `生产 ${label}`
                : `${kind === "rotate" ? "旋转" : "翻面"} ${label}`;

        turn.value += 1;
        // 支付时可能有牌退出取牌循环，按下标会错位，改按实例定位
        const position = deck.value.indexOf(card);
        if (position >= 0) moveToBack(position);
        settle();
        pushStep(stepLabel);
        revision.value += 1;
        recordAction({ t: "perform", index, kind, payUids: [...payUids] });
        return true;
    }

    /** 弃掉牌库顶第 1 张 */
    function discardTop(): boolean {
        if (gameOver.value) return false;
        const top = deck.value[0];
        if (!top || top.cardNo === TRACKER_NO) return false;
        const label = labelOf(top);
        lastEvent.value = `弃掉 ${label}。`;
        turn.value += 1;
        moveToBack(0);
        settle();
        pushStep(`弃掉 ${label}`);
        revision.value += 1;
        recordAction({ t: "discard" });
        return true;
    }

    /** 主动释放一张已储存的资源牌（不消耗回合） */
    function releaseStored(uid: string): boolean {
        const card = deck.value.find((item) => item.uid === uid);
        if (!card || !card.stored) return false;
        const label = labelOf(card);
        card.stored = false;
        if (card.used) retire(card);
        lastEvent.value = `丢弃了${label}。`;
        pushStep(`丢弃资源 ${label}`);
        revision.value += 1;
        recordAction({ t: "releaseStored", uid });
        return true;
    }

    /** 发动村民技能：免费，每轮一次，持续到本轮结束 */
    function activateVillager(uid: string): boolean {
        const card = deck.value.find((item) => item.uid === uid);
        if (!card || activateReason(card) !== null) return false;
        card.activated = true;
        const label = labelOf(card);
        lastEvent.value = `${label} 发动技能（持续到本轮结束）。`;
        pushStep(`发动 ${label}`);
        revision.value += 1;
        recordAction({ t: "activateVillager", uid });
        return true;
    }

    function orderStatus(order: PalmOrder): PalmOrderStatus {
        const spec = orderSpec(order.no);
        if (!spec) return "hidden";
        if (order.done) return "done";
        const current = round.value;
        if (current < spec.reveal) return "hidden";
        if (current < spec.from) return "waiting";
        if (current > spec.to) return "expired";
        return "open";
    }

    /** 订单需求作为一笔花费（不享受建筑工减免） */
    const orderCost = (order: PalmOrder): PalmCost => [{ ...order.need }];

    /** 当前能否提交这张订单 */
    function canSubmitOrder(order: PalmOrder): boolean {
        return (
            !gameOver.value &&
            orderStatus(order) === "open" &&
            canAfford(orderCost(order))
        );
    }

    /** 提交订单：只花已储存资源，不消耗行动 */
    function submitOrder(no: number, payUids: string[] = []): boolean {
        if (gameOver.value) return false;
        const order = orders.value.find((item) => item.no === no);
        if (!order || orderStatus(order) !== "open") return false;
        if (!payWith(payUids, orderCost(order))) return false;
        const spec = orderSpec(no);
        order.done = true;
        const reward = spec?.reward ?? 0;
        orderStars.value += reward;
        lastEvent.value = `提交了订单 ${no}，获得 ${reward}★。`;
        pushStep(`提交订单 ${no}`);
        revision.value += 1;
        recordAction({ t: "submitOrder", no, payUids: [...payUids] });
        return true;
    }

    /** 撤回上一步 */
    function undo(): boolean {
        if (!canUndo.value) return false;
        steps.value.pop();
        const prev = steps.value[steps.value.length - 1];
        if (!prev) return false;
        applyState(prev.state);
        return true;
    }

    /** 导出存档（含历史步骤，支持撤回与回放） */
    function exportSave(): PalmSaveFile {
        const history: PalmStep[] = steps.value.map((step) => ({
            label: step.label,
            state: cloneState(step.state),
        }));
        // 末位强制对齐当前局面，避免漏掉未入栈的细微变化
        const last = history[history.length - 1];
        if (last) last.state = captureState();
        return {
            version: PALM_SAVE_VERSION,
            savedAt: Date.now(),
            steps: history,
        };
    }

    /**
     * 把整局历史压成精简的复盘记录：每步只留「做了什么」和之后的关键状态，
     * 避免把 17–24 张的完整快照写进 localStorage。
     */
    function replaySteps(): PalmReplayStep[] {
        return steps.value.map((step) => {
            const { state } = step;
            const names = (card: PalmState["deck"][number]) =>
                labelOf({
                    cardNo: card.cardNo,
                    source: card.source ?? "basic",
                    area: card.area,
                });
            return {
                label: step.label,
                round: Math.min(ROUNDS, state.roundsCompleted + 1),
                turn: state.turn,
                score:
                    [...state.deck, ...(state.retired ?? [])].reduce(
                        (sum, card) =>
                            sum + repuAt(card.cardNo, card.area, card.source),
                        0,
                    ) +
                    (state.bonusStars ?? 0) +
                    (state.orderStars ?? 0) +
                    (state.roundsCompleted >= ROUNDS
                        ? orderBonusOf(
                              (state.orders ?? []).filter((order) => order.done)
                                  .length,
                          )
                        : 0),
                upgrades: state.upgrades ?? 0,
                top: state.deck.slice(0, 2).map((card) => ({
                    cardNo: card.cardNo,
                    source: card.source ?? "basic",
                    area: card.area,
                })),
                stored: state.deck
                    .filter((card) => card.stored)
                    .map((card) => ({
                        name: names(card),
                        gain: card.resource ?? gainAt(card.cardNo, card.area, card.source),
                        wild: card.wild ?? 0,
                    })),
            };
        });
    }

    /** 从存档恢复 */
    function importSave(file: PalmSaveFile): boolean {
        if (!file || !Array.isArray(file.steps) || !file.steps.length) {
            return false;
        }
        // 非法局面（例如功绩卡停在解锁条件面）直接拒绝
        if (!file.steps.every((step) => isState(step.state))) return false;
        steps.value = file.steps.map((step) => ({
            label: step.label,
            state: cloneState(step.state),
        }));
        const last = steps.value[steps.value.length - 1]!;
        applyState(last.state);
        lastEvent.value = `已恢复存档：第 ${roundsCompleted.value + 1} 轮，第 ${turn.value} 回合。`;
        return true;
    }

    /* ------------------------------------------------------------ 回放 */

    /** 把一条操作重新作用到当前局面（不记录 action） */
    function applyAction(action: PalmAction): boolean {
        switch (action.t) {
            case "perform":
                return perform(action.index, action.kind, action.payUids);
            case "discard":
                return discardTop();
            case "releaseStored":
                return releaseStored(action.uid);
            case "activateVillager":
                return activateVillager(action.uid);
            case "submitOrder":
                return submitOrder(action.no, action.payUids);
            case "startUpgrade":
                return resolveStartUpgrade(action.uid, action.kind);
            case "startMove":
                return resolveStartMove(action.uid);
        }
    }

    /**
     * 从一份回放数据重建所有帧。每执行一个操作就 capture 一份完整状态，
     * 得到「开局 + 每步之后」的帧序列；这些帧只在内存里，不写盘。
     */
    function rebuildReplay(replay: PalmReplayV2): boolean {
        if (replay.version !== 1) return false;
        // 回放全程保持 replayMode=true：既禁止污染 action 序列，也让自动存档 watch
        // 跳过。否则每一帧都会把整份 steps 序列化进 localStorage，造成明显卡顿。
        // 只有 exitReplay() 或下一次 start() 才会解除。
        replayMode.value = true;
        replayIndex.value = 0;
        // 重建期间让 pushStep 把帧写进 replayFrames（单一帧来源），steps 保持为空
        rebuildingFrames = true;
        start(replay.settings, replay.seed); // start 内部会置 replayMode=false、清帧
        replayMode.value = true; // start 之后恢复
        rebuildingFrames = false;
        for (const action of replay.actions) {
            rebuildingFrames = true;
            const ok = applyAction(action);
            rebuildingFrames = false;
            if (!ok) {
                // 单个操作重放失败：保留此前帧，中止后续，避免错误局面
                break;
            }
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

    /** 跳到回放的某一帧，并把该帧局面渲染出来 */
    function showReplayFrame(index: number) {
        if (!replayFrames.value.length) return;
        const i = Math.max(0, Math.min(index, replayFrames.value.length - 1));
        replayIndex.value = i;
        applyState(replayFrames.value[i]!.state);
    }

    /** 退出回放：结束标志置位，避免残留回放状态影响下一局 */
    function exitReplay() {
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
    }

    /** 导出当前对局的回放数据（seed + settings + actions） */
    function exportReplay(): PalmReplayV2 {
        return {
            version: 1,
            seed: seed.value,
            settings: {
                ...settings.value,
                achievements: [...(settings.value.achievements ?? [])],
            },
            actions: actions.value.map((action) => ({ ...action })),
        };
    }

    return {
        deck,
        retiredCards,
        startTasks,
        startTask,
        resolveStartUpgrade,
        resolveStartMove,
        activateVillager,
        canActivate,
        activateReason,
        blockedReason,
        orders,
        orderStars,
        completedOrders,
        orderBonus,
        orderStatus,
        orderCost,
        canSubmitOrder,
        submitOrder,
        topCards,
        peekCards,
        trackerCard,
        storedCards,
        storedEntries,
        storedCount,
        round,
        roundsCompleted,
        remaining,
        turn,
        upgrades,
        bonusStars,
        score,
        storeLimit,
        activeAbilities,
        gameOver,
        lastEvent,
        bonus,
        hasBonus,
        steps,
        canUndo,
        settings,
        applySettings,
        seed,
        actions,
        replayMode,
        replayFrames,
        replayIndex,
        rebuildReplay,
        showReplayFrame,
        exitReplay,
        exportReplay,
        start,
        perform,
        discardTop,
        releaseStored,
        undo,
        exportSave,
        importSave,
        replaySteps,
        revision,
        findPayment,
        canAfford,
        canPay,
        costOf,
        discount,
    };
});

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(usePalm, import.meta.hot));
}
