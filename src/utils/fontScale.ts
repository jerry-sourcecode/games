import { computed, ref, watch } from "vue";

/**
 * 全站字号设置：把倍率写进 CSS 变量 --ui-fs。
 * 页面里的 text-[calc(Npx*var(--ui-fs))] 会跟着一起缩放。
 */
const STORAGE_KEY = "ui:font-scale";
const MIN = 0.85;
const MAX = 1.5;
const STEP = 0.05;

const scale = ref(1);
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
		const raw = localStorage.getItem(STORAGE_KEY);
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
		reset: () => (scale.value = 1),
	};
}
