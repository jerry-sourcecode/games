import { ref } from "vue";
import type {
    DiceConfig,
    DiceRoller as DiceRollerInstance,
    DiceRollerOptions,
} from "open-dice-dnd";

type DiceRollerCtor = new (options: DiceRollerOptions) => DiceRollerInstance;

/**
 * 《铁盔》的 3D 骰盘（与《20 强》《习惯》同一套 open-dice-dnd 引擎）。
 *
 * 点数始终由游戏侧先随机给出，骰盘只负责把它物理地滚出来。停稳后取桌上
 * 真正朝上的那一面作为结果，换算与画面才对得上；没有 WebGL 时退回原来的
 * 直接出点数，不影响流程。
 */

/** 骰子阵营：决定骰身与骰面的配色 */
export type DieKind = "player" | "enemy" | "neutral";

/**
 * 骰身与骰面同色，看起来才像一颗真实骰子；
 * 玩家琥珀、敌人暗红、中性（赌局/祭坛）灰褐。
 */
const PALETTE: Record<DieKind, { body: number; face: string; ink: string }> = {
    player: { body: 0xe6c98d, face: "#f6e6c1", ink: "#2b1d07" },
    enemy: { body: 0xd08a78, face: "#efc3b5", ink: "#2c0f08" },
    neutral: { body: 0xd8d1c0, face: "#eae4d5", ink: "#241d12" },
};

export interface DiceSpec {
    /** 1~6 */
    value: number;
    kind?: DieKind;
}

let Ctor: DiceRollerCtor | null = null;
let loading: Promise<DiceRollerCtor | null> | null = null;
let roller: DiceRollerInstance | null = null;
let host: HTMLElement | null = null;
let busy = false;
/** 加载或创建失败后不再重试 */
let broken = false;

/** 骰盘是否可见（面板据此显示遮罩） */
export const diceRolling = ref(false);
/** 骰子是否已经停稳（停稳后才显示「关闭骰盘」） */
export const diceSettled = ref(false);
/** 刚停稳的点数，供面板显示「3 · 5」 */
export const lastValues = ref<number[]>([]);
/** 等待玩家关闭骰盘 */
let closeWaiter: (() => void) | null = null;
/** 防止玩家一直不关导致流程卡死 */
const CLOSE_TIMEOUT = 30000;
/** 一次投掷最多等多久，避免物理没收敛时把回合卡住 */
const ROLL_TIMEOUT = 7000;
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
            throwSpeed: 12,
            throwSpin: 17,
            pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        });
    } catch {
        roller = null;
        broken = true;
    }
    return roller;
}

/** 骰盘挂到容器上；容器更换（面板重建）时重建骰盘 */
export function mountDiceTable(el: HTMLElement) {
    if (host === el) return;
    host = el;
    roller?.destroy();
    roller = null;
    void ensureRoller();
}

/** 退出时释放 WebGL / 物理资源 */
export function unmountDiceTable() {
    roller?.destroy();
    roller = null;
    host = null;
    busy = false;
    dismissAfterSettle = false;
    diceSettled.value = false;
    diceRolling.value = false;
    lastValues.value = [];
    const finish = closeWaiter;
    closeWaiter = null;
    finish?.();
}

function waitFrame(): Promise<void> {
    return new Promise((resolve) => {
        requestAnimationFrame(() => resolve());
    });
}

const clampFace = (value: number) => Math.max(1, Math.min(6, Math.round(value)));

async function throwDice(specs: DiceSpec[]): Promise<number[] | null> {
    const instance = await ensureRoller();
    if (!instance) return null;
    const config: DiceConfig[] = specs.map((item) => {
        const palette = PALETTE[item.kind ?? "player"];
        return {
            dice: "d6" as const,
            rolled: clampFace(item.value),
            diceColor: palette.body,
            backgroundColor: palette.face,
            textColor: palette.ink,
        };
    });
    try {
        await Promise.race([
            instance.roll(config),
            new Promise((resolve) => setTimeout(resolve, ROLL_TIMEOUT)),
        ]);
        // rolled 只是权威值，物理上可能被别的骰子撞成另一面，
        // 所以取 visible（真正朝上的那一面）作为游戏结果
        const result = instance.getCurrentResults();
        const landed = result.results.map((item) => clampFace(item.visible ?? item.value));
        if (landed.length !== specs.length) return null;
        return landed;
    } catch {
        return null;
    }
}

/**
 * 把一批骰子滚出来。
 *
 * - `specs` 给出颜色与点数（随机性来自游戏侧）；
 * - 停稳后先回调 `onSettled` 把结果写回对局，再等玩家点「关闭骰盘」；
 * - 返回落定的点数；没有可用骰盘时返回 null，调用方用原值即可。
 */
export async function rollDiceTable(
    specs: DiceSpec[],
    onSettled?: (values: number[]) => void,
): Promise<number[] | null> {
    if (!specs.length || busy) return null;
    busy = true;
    dismissAfterSettle = false;
    diceRolling.value = true;
    diceSettled.value = false;
    let landed: number[] | null = null;
    try {
        await waitFrame();
        landed = await throwDice(specs);
    } finally {
        busy = false;
    }
    if (!landed) {
        dismissAfterSettle = false;
        diceRolling.value = false;
        return null;
    }
    if (!diceRolling.value) {
        // 抛掷期间骰盘已被卸载：不再等待「关闭骰盘」
        dismissAfterSettle = false;
        return landed;
    }
    lastValues.value = [...landed];
    onSettled?.(landed);
    if (dismissAfterSettle) {
        // 收起请求在抛掷期间到达：停稳即关闭，不再等待玩家点按钮
        closeDiceTable();
        return landed;
    }
    diceSettled.value = true;
    await waitForClose();
    return landed;
}
