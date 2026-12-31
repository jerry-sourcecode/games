import { computed, ref, watch } from "vue";

/**
 * 全站字号设置：把倍率写进 CSS 变量 --ui-fs。
 * 页面里的 text-[calc(Npx*var(--ui-fs))] 会跟着一起缩放。
 */
const STORAGE_KEY = "ui:font-scale";
/** 旧默认 1.0 升级到 1.2 的一次性迁移标记 */
const MIGRATED_KEY = "ui:font-scale:default-120";
/** 默认字号 120%（全站小字放大 1.2 倍） */
const DEFAULT = 1.2;
const MIN = 0.85;
const MAX = 1.5;
const STEP = 0.05;

const scale = ref(DEFAULT);
let booted = false;

function clamp(value: number) {
	return Math.min(MAX, Math.max(MIN, Math.round(value * 100) / 100));
}

function apply(value: number) {
	if (typeof document === "undefined") return;
	document.documentElement.style.setProperty("--ui-fs", String(value));
}

function boot() {
	if (booted) return;
	booted = true;
	try {
		let raw = localStorage.getItem(STORAGE_KEY);
		if (!localStorage.getItem(MIGRATED_KEY)) {
			if (!raw || Number(raw) === 1) raw = String(DEFAULT);
			localStorage.setItem(MIGRATED_KEY, "1");
		}
		const parsed = raw ? Number(raw) : Number.NaN;
		if (Number.isFinite(parsed)) scale.value = clamp(parsed);
	} catch {
		// 隐私模式下忽略
	}
	apply(scale.value);
	watch(scale, (value) => {
		apply(value);
		try {
			localStorage.setItem(STORAGE_KEY, String(value));
		} catch {
			// 忽略写入失败
		}
	});
}

export function useFontScale() {
	boot();
	const percent = computed(() => Math.round(scale.value * 100));
	return {
		scale,
		percent,
		increase: () => (scale.value = clamp(scale.value + STEP)),
		decrease: () => (scale.value = clamp(scale.value - STEP)),
		reset: () => (scale.value = DEFAULT),
	};
}
