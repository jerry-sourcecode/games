import { ref } from "vue";

/** ------------------------------------------------------------------
 * 卡图放大（右上角放大镜）：任意卡牌点击放大镜后全屏查看大图
 * ------------------------------------------------------------------ */
export const zoomSrc = ref<string | null>(null);
export const zoomAlt = ref("");

export function openZoom(src: string, alt = "") {
	clearHoverPreview();
	zoomAlt.value = alt;
	zoomSrc.value = src;
}

export function closeZoom() {
	zoomSrc.value = null;
}

/** 各素材宽高比 */
export const CARD_ASPECT = {
	maquis: 960 / 631,
	spy: 520 / 342,
	mission: 640 / 421,
	enemy: 340 / 478,
} as const;

/** 根据卡图路径推断宽高比（用于弹窗内卡牌的悬浮预览尺寸） */
export function aspectFromSrc(src: string): number {
	if (src.includes("/maquis/")) return CARD_ASPECT.maquis;
	if (src.includes("/missions/")) return CARD_ASPECT.mission;
	if (src.includes("/enemies/") || src.includes("back-enemy"))
		return CARD_ASPECT.enemy;
	if (src.includes("/spies/")) return CARD_ASPECT.spy;
	return CARD_ASPECT.maquis;
}

/** ------------------------------------------------------------------
 * PC 端悬浮预览：鼠标停在牌桌/弹窗卡牌上时，在屏幕另一侧显示放大卡图。
 * 仅桌面端（≥1024px）启用；放大层打开时不显示。
 * ------------------------------------------------------------------ */
export interface HoverPreview {
	src: string;
	alt: string;
	/** 预览出现在悬停卡牌的另一侧，避免挡住卡牌本身 */
	side: "left" | "right";
	width: number;
	aspect: number;
}

export const hoverPreview = ref<HoverPreview | null>(null);

let hoverTimer: ReturnType<typeof setTimeout> | null = null;

export function canHoverPreview(): boolean {
	return typeof window !== "undefined" && window.innerWidth >= 1024;
}

export function clearHoverPreview() {
	if (hoverTimer) {
		clearTimeout(hoverTimer);
		hoverTimer = null;
	}
	hoverPreview.value = null;
}

/**
 * 悬停某张卡牌时触发。
 * @param e 鼠标事件（用于读取卡牌位置决定预览放在哪一侧）
 * @param src 卡图地址
 * @param alt 卡名
 * @param aspect 宽 / 高
 */
export function hoverCardEnter(
	e: MouseEvent,
	src: string,
	alt: string,
	aspect: number = aspectFromSrc(src),
) {
	if (!canHoverPreview()) return;
	if (zoomSrc.value) return;
	const el = e.currentTarget as HTMLElement | null;
	const rect = el?.getBoundingClientRect();
	const vw = window.innerWidth;
	const vh = window.innerHeight;
	const maxW = Math.min(vw * 0.46, 920);
	const maxH = Math.min(vh * 0.88, 920);
	const width = Math.round(Math.min(maxW, maxH * aspect));
	const side: "left" | "right" =
		rect && rect.left + rect.width / 2 < vw / 2 ? "right" : "left";
	if (hoverTimer) clearTimeout(hoverTimer);
	hoverTimer = setTimeout(() => {
		hoverTimer = null;
		if (!canHoverPreview() || zoomSrc.value) return;
		hoverPreview.value = { src, alt, side, width, aspect };
	}, 130);
}

export function hoverCardLeave() {
	if (hoverTimer) {
		clearTimeout(hoverTimer);
		hoverTimer = null;
	}
	hoverPreview.value = null;
}
