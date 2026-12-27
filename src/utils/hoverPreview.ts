import type { Directive } from "vue";
import { ref } from "vue";

/**
 * 桌面端悬浮大图预览（全站统一）：
 * 悬浮在任何带放大镜的图片上时，在屏幕另一侧中间显示放大后的图片：
 * 卡牌在屏幕左半 → 预览出现在右边；卡牌在屏幕右半 → 预览出现在左边。
 * 由 HoverPreview.vue 统一渲染，v-hover-preview 指令负责写入 / 清除状态。
 */

export type HoverPreviewSide = "left" | "right";

export interface HoverPreviewState {
	src: string;
	/** 预览出现在悬停元素的对侧，避免挡住正在看的卡牌 */
	side: HoverPreviewSide;
}

/** 当前预览（null 表示不显示） */
export const hoverPreviewState = ref<HoverPreviewState | null>(null);

/* ---------- 开关（「我的」页面里可关闭，存本机） ---------- */

const ENABLED_KEY = "games.hoverPreview.enabled";

function readEnabled(): boolean {
	try {
		return localStorage.getItem(ENABLED_KEY) !== "0";
	} catch {
		return true;
	}
}

/** 是否启用悬浮预览；默认开启 */
export const hoverPreviewEnabled = ref<boolean>(readEnabled());

export function setHoverPreviewEnabled(value: boolean) {
	hoverPreviewEnabled.value = value;
	try {
		localStorage.setItem(ENABLED_KEY, value ? "1" : "0");
	} catch {
		/* 无法写入 localStorage 时仅本次会话生效 */
	}
	if (!value) clearHoverPreview();
}

/** 当前触发预览的元素，用于避免快速划过时旧元素的 leave 清掉新预览 */
let owner: HTMLElement | null = null;

function canHoverPreview(): boolean {
	if (typeof window === "undefined") return false;
	if (!hoverPreviewEnabled.value) return false;
	if (window.innerWidth < 1024) return false;
	return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/** 根据悬停元素在视口中的位置决定预览放在哪一侧 */
function sideFor(el: HTMLElement): HoverPreviewSide {
	const rect = el.getBoundingClientRect();
	const centerX = rect.left + rect.width / 2;
	return centerX < window.innerWidth / 2 ? "right" : "left";
}

/** 传入 el 时只在当前预览仍由该元素触发时才清除 */
export function clearHoverPreview(el?: HTMLElement) {
	if (el && owner && owner !== el) return;
	owner = null;
	hoverPreviewState.value = null;
}

export function showHoverPreview(
	el: HTMLElement,
	src: string | null | undefined,
) {
	if (!src || !canHoverPreview()) return;
	owner = el;
	hoverPreviewState.value = { src, side: sideFor(el) };
}

type HoverPreviewElement = HTMLElement & {
	__hpSrc?: string | null;
	__hpEnter?: () => void;
	__hpLeave?: () => void;
};

/**
 * v-hover-preview="图片地址"：悬浮该元素时在对侧中间预览这张图。
 * 值为空字符串 / null 时不触发（例如不可放大的图片）。
 */
export const vHoverPreview: Directive<
	HoverPreviewElement,
	string | null | undefined
> = {
	mounted(el, binding) {
		el.__hpSrc = binding.value ?? null;
		el.__hpEnter = () => showHoverPreview(el, el.__hpSrc);
		el.__hpLeave = () => clearHoverPreview(el);
		el.addEventListener("pointerenter", el.__hpEnter);
		el.addEventListener("pointerleave", el.__hpLeave);
		el.addEventListener("pointercancel", el.__hpLeave);
	},
	updated(el, binding) {
		el.__hpSrc = binding.value ?? null;
		if (owner !== el) return;
		if (el.__hpSrc)
			hoverPreviewState.value = {
				src: el.__hpSrc,
				side: sideFor(el),
			};
		else clearHoverPreview(el);
	},
	beforeUnmount(el) {
		clearHoverPreview(el);
		if (el.__hpEnter) el.removeEventListener("pointerenter", el.__hpEnter);
		if (el.__hpLeave) {
			el.removeEventListener("pointerleave", el.__hpLeave);
			el.removeEventListener("pointercancel", el.__hpLeave);
		}
	},
};
