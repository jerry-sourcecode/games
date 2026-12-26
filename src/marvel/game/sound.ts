import { ref } from "vue";

/**
 * 《漫威群英传》音效：音频文件位于 public/sound/，访问路径为 /sound/*.mp3。
 * 使用少量 Audio 元素池循环复用，避免连续触发时互相打断或叠加成噪音。
 */
export type SoundKey = "card" | "attack" | "resolve";

const SOURCE: Record<SoundKey, string> = {
	card: "/sound/card.mp3",
	attack: "/sound/attack.mp3",
	resolve: "/sound/resolve.mp3",
};

/** 各音效基础音量（0–1），让不同音效之间音量均衡 */
const VOLUME: Record<SoundKey, number> = {
	card: 0.42,
	attack: 0.55,
	resolve: 0.48,
};

/** 同一种音效的最短触发间隔（毫秒）：一次结算里连续抽多张牌时只响一声 */
const MIN_GAP: Record<SoundKey, number> = {
	card: 70,
	attack: 80,
	resolve: 60,
};

const POOL_SIZE = 3;
const STORAGE_KEY = "marvel:sound-muted";

function readMuted(): boolean {
	try {
		return (
			typeof localStorage !== "undefined" &&
			localStorage.getItem(STORAGE_KEY) === "1"
		);
	} catch {
		return false;
	}
}

/** 是否已静音（持久化到本地） */
export const soundMuted = ref(readMuted());

export function setSoundMuted(muted: boolean) {
	soundMuted.value = muted;
	try {
		if (typeof localStorage === "undefined") return;
		if (muted) localStorage.setItem(STORAGE_KEY, "1");
		else localStorage.removeItem(STORAGE_KEY);
	} catch {
		// 隐私模式等场景写入失败时忽略
	}
}

export function toggleSound() {
	setSoundMuted(!soundMuted.value);
}

const pools: Partial<Record<SoundKey, HTMLAudioElement[]>> = {};
const nextIdx: Record<SoundKey, number> = { card: 0, attack: 0, resolve: 0 };
const lastAt: Record<SoundKey, number> = { card: 0, attack: 0, resolve: 0 };

function buildPool(key: SoundKey): HTMLAudioElement[] {
	const list: HTMLAudioElement[] = [];
	for (let i = 0; i < POOL_SIZE; i += 1) {
		const el = new Audio(SOURCE[key]);
		el.preload = "auto";
		el.volume = VOLUME[key];
		list.push(el);
	}
	pools[key] = list;
	return list;
}

/** 预加载全部音效，首次触发时无需等待加载 */
export function preloadSounds() {
	if (typeof window === "undefined" || typeof Audio === "undefined") return;
	(Object.keys(SOURCE) as SoundKey[]).forEach((key) => {
		if (!pools[key]) buildPool(key);
	});
}

/** 播放一次音效；自动播放受限或音频不可用时静默忽略，不影响游戏流程 */
export function playSound(key: SoundKey) {
	if (soundMuted.value) return;
	if (typeof window === "undefined" || typeof Audio === "undefined") return;
	const now = Date.now();
	if (now - lastAt[key] < MIN_GAP[key]) return;
	lastAt[key] = now;
	try {
		const list = pools[key] ?? buildPool(key);
		const idx = nextIdx[key] % list.length;
		nextIdx[key] = (idx + 1) % list.length;
		const el = list[idx]!;
		try {
			el.pause();
		} catch {
			// 忽略未开始播放时的 pause 异常
		}
		el.currentTime = 0;
		el.volume = VOLUME[key];
		const p = el.play();
		if (p && typeof p.catch === "function") p.catch(() => {});
	} catch {
		// 忽略音频播放异常
	}
}
