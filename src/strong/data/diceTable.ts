import { ref } from "vue";
import type {
    DiceConfig,
    DiceRoller as DiceRollerInstance,
    DiceRollerOptions,
} from "open-dice-dnd";
import type { DieColor } from "./cards";
import { DIE_FACES, dieFaceImage } from "./cards";

type DiceRollerCtor = new (options: DiceRollerOptions) => DiceRollerInstance;

/** 20 强 的 3D 骰盘：每颗战斗骰都是一颗 6 面骰，面值 1~6 对应 DIE_FACES 的下标 */
export interface DiceRollRequest {
    color: DieColor;
    /** 1~6，由游戏侧随机给出 */
    value: number;
}

/** 骰体颜色直接从骰面卡作图里取样，保证骰身与面图背景完全一致 */
const COLOR_HEX: Record<DieColor, number> = {
    yellow: 0xead138,
    green: 0x5d9335,
    blue: 0x397ce9,
    purple: 0x7745d1,
    red: 0xc11256,
};

/** 骰盘每一面都换成官方卡面图（命中 / 暴击 / 未命中） */
const decalCache = new Map<DieColor, Record<string, { src: string; scale: number }>>();

/** 面值 1~6 对应 DIE_FACES 的下标，逐面挂图 */
const DECAL_SCALE = 1.4;

function decalsFor(color: DieColor) {
    const cached = decalCache.get(color);
    if (cached) return cached;
    const decals: Record<string, { src: string; scale: number }> = {};
    DIE_FACES[color].forEach((face, index) => {
    	decals[String(index + 1)] = { src: dieFaceImage(color, face), scale: DECAL_SCALE };
    });
    decalCache.set(color, decals);
    return decals;
}

const FACE_URLS = [
    ...new Set(
    	(Object.keys(DIE_FACES) as DieColor[]).flatMap((color) =>
    		DIE_FACES[color].map((face) => dieFaceImage(color, face)),
    	),
    ),
];

let Ctor: DiceRollerCtor | null = null;
let loading: Promise<DiceRollerCtor | null> | null = null;
let roller: DiceRollerInstance | null = null;
let host: HTMLElement | null = null;
let busy = false;
/** 加载或创建失败后不再重试 */
let broken = false;

/** 骰盘是否可见（面板据此隐藏点数） */
export const diceRolling = ref(false);
/** 骰子是否已经停稳 */
export const diceSettled = ref(false);
/** 等待玩家关闭骰盘 */
let closeWaiter: (() => void) | null = null;
const CLOSE_TIMEOUT = 30000;
/** 一次投掷最多等多久 */
const ROLL_TIMEOUT = 8000;
/** 收到收起请求（回放切帧 / 退出回放）：仍在抛掷，停稳后不再等按钮直接关闭 */
let dismissAfterSettle = false;

function waitForClose(): Promise<void> {
    return new Promise((resolve) => {
        const finish = () => {
            clearTimeout(timer);
            closeWaiter = null;
            resolve();
        };
        const timer = setTimeout(finish, CLOSE_TIMEOUT);
        closeWaiter = finish;
    });
}

/** 玩家点击「关闭骰盘」 */
export function closeDiceTable() {
    dismissAfterSettle = false;
    diceRolling.value = false;
    diceSettled.value = false;
    const finish = closeWaiter;
    closeWaiter = null;
    finish?.();
}

/**
 * 收起骰盘：已停稳则直接关闭；仍在抛掷则记下标记，停稳后立刻自动关闭，
 * 不再停留等待「关闭骰盘」（回放切到不掷骰的帧 / 退出回放时用）。
 */
export function dismissDiceTable() {
    if (!diceRolling.value) return;
    if (diceSettled.value) {
        closeDiceTable();
        return;
    }
    dismissAfterSettle = true;
}

function loadCtor(): Promise<DiceRollerCtor | null> {
    if (Ctor) return Promise.resolve(Ctor);
    if (broken) return Promise.resolve(null);
    if (!loading) {
        loading = import("open-dice-dnd")
            .then((mod) => {
                Ctor = mod.DiceRoller as unknown as DiceRollerCtor;
                return Ctor;
            })
            .catch(() => {
                broken = true;
                return null;
            });
    }
    return loading;
}

async function ensureRoller(): Promise<DiceRollerInstance | null> {
    if (roller) return roller;
    const ctor = await loadCtor();
    if (!ctor || !host) return null;
    try {
        roller = new ctor({
            container: host,
            throwSpeed: 13,
            throwSpin: 18,
            pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        });
        // 先把 14 张骰面贴图预热，避免首次投掷出现「数字→图」的闪变
        try {
            void Promise.resolve(roller.preloadDecals?.(FACE_URLS)).catch(() => undefined);
        } catch {
            // 旧版本没有 preloadDecals，忽略
        }
    } catch {
        roller = null;
        broken = true;
    }
    return roller;
}

export function mountDiceTable(el: HTMLElement) {
    if (host === el) return;
    host = el;
    roller?.destroy();
    roller = null;
    void ensureRoller();
}

export function unmountDiceTable() {
    roller?.destroy();
    roller = null;
    host = null;
    busy = false;
    dismissAfterSettle = false;
    diceRolling.value = false;
    diceSettled.value = false;
    const finish = closeWaiter;
    closeWaiter = null;
    finish?.();
}

function waitFrame(): Promise<void> {
    return new Promise((resolve) => {
        requestAnimationFrame(() => resolve());
    });
}

function clampFace(value: number) {
    return Math.max(1, Math.min(6, Math.round(value)));
}

async function throwDice(requests: DiceRollRequest[]): Promise<number[] | null> {
    const instance = await ensureRoller();
    if (!instance) return null;
    const config: DiceConfig[] = requests.map((item) => ({
        dice: "d6" as const,
        rolled: clampFace(item.value),
        diceColor: COLOR_HEX[item.color],
        decals: decalsFor(item.color),
    }));
    try {
        await Promise.race([
            instance.roll(config),
            new Promise((resolve) => setTimeout(resolve, ROLL_TIMEOUT)),
        ]);
        // rolled 只是权威值，物理上可能被别的骰子撞成另一面，
        // 所以取 visible（真正朝上的那一面）作为游戏结果
        const result = instance.getCurrentResults();
        const landed = result.results.map((item) => clampFace(item.visible ?? item.value));
        if (landed.length !== requests.length) return null;
        return landed;
    } catch {
        return null;
    }
}

/**
 * 把一批骰子滚出来。
 *
 * - `requests` 给出颜色与点数（随机性来自游戏侧）；
 * - 停稳后先回调 `onSettled` 把结果写回对局，再等玩家点「关闭骰盘」；
 * - 返回是否成功，失败时调用方退回 2D 直接出结果。
 */
export async function rollDiceTable(
    requests: DiceRollRequest[],
    onSettled?: (values: number[]) => void,
): Promise<boolean> {
    if (!requests.length || busy) return false;
    busy = true;
    dismissAfterSettle = false;
    diceRolling.value = true;
    diceSettled.value = false;
    let landed: number[] | null = null;
    try {
        await waitFrame();
        landed = await throwDice(requests);
    } finally {
        busy = false;
    }
    if (!landed) {
        dismissAfterSettle = false;
        diceRolling.value = false;
        return false;
    }
    if (!diceRolling.value) {
        // 抛掷期间骰盘已被卸载：不再等待「关闭骰盘」
        dismissAfterSettle = false;
        return false;
    }
    onSettled?.(landed);
    if (dismissAfterSettle) {
        // 收起请求在抛掷期间到达：停稳即关闭，不再等待玩家点按钮
        closeDiceTable();
        return true;
    }
    diceSettled.value = true;
    await waitForClose();
    return true;
}
