import { ref } from "vue";
import type {
	DiceConfig,
	DiceRoller as DiceRollerInstance,
	DiceRollerOptions,
} from "open-dice-dnd";

type DiceRollerCtor = new (options: DiceRollerOptions) => DiceRollerInstance;

/**
 * 习惯游戏的 3D 骰子盘。
 *
 * 骰子结果始终由游戏状态（habits.dices）决定，这里只负责把给定面值
 * 交给 open-dice-dnd 滚出来，因此换个屏幕尺寸也不会改变点数。
 *
 * 库里的正交相机视高固定为 18 个世界单位，而 d6 直径只有约 1 个单位，
 * 骰子在屏幕上大不大完全取决于渲染高度——所以投掷时铺一块覆盖屏幕的大骰盘，
 * 而不是把它塞在侧边栏里。
 */
let Ctor: DiceRollerCtor | null = null;
let loading: Promise<DiceRollerCtor | null> | null = null;
let roller: DiceRollerInstance | null = null;
let host: HTMLElement | null = null;
/** 桌上当前显示的面值 */
let shown: number[] = [];
/** 正在滚动 */
let busy = false;
/** 加载或创建失败后不再重试 */
let broken = false;
/** 骰盘是否可见（面板据此显示遮罩） */
export const diceRolling = ref(false);
/** 骰子是否已经停稳（停稳后才显示「关闭骰盘」） */
export const diceSettled = ref(false);
/** 等待玩家关闭骰盘 */
let closeWaiter: (() => void) | null = null;
/** 防止玩家一直不关导致回合卡死 */
const CLOSE_TIMEOUT = 30000;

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
	diceRolling.value = false;
	diceSettled.value = false;
	const finish = closeWaiter;
	closeWaiter = null;
	finish?.();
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
	} catch {
		roller = null;
		broken = true;
	}
	return roller;
}

/** 骰盘挂到容器上；容器更换（面板每回合重建）时重建骰盘 */
export function mountDiceTable(el: HTMLElement) {
	if (host === el) return;
	host = el;
	shown = [];
	roller?.destroy();
	roller = null;
	void ensureRoller();
}

/** 退出时释放 WebGL / 物理资源 */
export function unmountDiceTable() {
	roller?.destroy();
	roller = null;
	host = null;
	shown = [];
	busy = false;
	diceSettled.value = false;
	// 卸下时放行正在等待关闭的回合，避免游戏循环卡住
	diceRolling.value = false;
	const finish = closeWaiter;
	closeWaiter = null;
	finish?.();
}

/** 一次投掷最多等多久，避免物理没收敛时把回合卡住 */
const ROLL_TIMEOUT = 6000;

function waitFrame(): Promise<void> {
	return new Promise((resolve) => {
		requestAnimationFrame(() => resolve());
	});
}

/** 滚一次骰子，返回骰盘上真实停稳的面；失败返回 null */
async function throwValues(values: number[]): Promise<number[] | null> {
	const instance = await ensureRoller();
	if (!instance) return null;
	// 随机性由调用方给出：引擎的「自然滚落」不放 seed 时结果并不随机
	const config: DiceConfig[] = values.map((value) => ({
		dice: "d6" as const,
		rolled: Math.max(1, Math.min(6, value)),
	}));
	try {
		await Promise.race([
			instance.roll(config),
			new Promise((resolve) => setTimeout(resolve, ROLL_TIMEOUT)),
		]);
		// 预定值只是权威点数和，物理上可能被另一颗骰子撞成别的面，
		// 所以取 visible（真正朝上的那一面）作为游戏结果，画面与状态才对得上
		const result = instance.getCurrentResults();
		const landed = result.results.map((item) =>
			Math.max(1, Math.min(6, item.visible ?? item.value)),
		);
		if (landed.length !== values.length) return null;
		shown = landed;
		return landed;
	} catch {
		return null;
	}
}

/**
 * 滚一次骰子并显示骰盘。
 *
 * - `values` 是这一掷的点数（随机性来自调用方），引擎负责把它滚出来；
 * - 停稳后先回调 `onSettled`（调用方据此更新游戏状态），再等玩家点「关闭骰盘」
 *   （超时会自动放行）；
 * - 返回是否成功（失败时调用方退回原来的 2D 展示）。
 */
export async function rollDiceTable(
	values: number[],
	onSettled?: (values: number[]) => void,
): Promise<boolean> {
	if (busy) return false;
	busy = true;
	diceRolling.value = true;
	diceSettled.value = false;
	let landed: number[] | null = null;
	try {
		// 先让遮罩出现，再开始滚，避免第一帧看不到
		await waitFrame();
		landed = await throwValues(values);
	} finally {
		busy = false;
	}
	if (!landed) {
		// 没有可用的骰盘：直接收起，让流程继续
		diceRolling.value = false;
		return false;
	}
	onSettled?.(landed);
	diceSettled.value = true;
	await waitForClose();
	return true;
}

/** 技能改骰后静默更新桌面，下次投掷沿用 */
export function syncDiceTable(values: number[]): void {
	shown = [...values];
}

/** 新一局清空骰盘 */
export async function clearDiceTable(): Promise<void> {
	shown = [];
	closeWaiter = null;
	diceRolling.value = false;
	diceSettled.value = false;
	await roller?.reset();
}
