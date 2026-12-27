import { ref } from "vue";

/**
 * PC 端悬浮大图预览：鼠标停在牌桌任意卡牌上时，
 * 在屏幕另一侧中间显示放大后的卡图（由 MHoverPreview 统一渲染）：
 * 鼠标在屏幕左半 → 预览出现在右边；鼠标在屏幕右半 → 预览出现在左边。
 */
export const hoverCardId = ref<string | null>(null);
/** 预览出现在悬停卡牌的对侧 */
export const hoverSide = ref<"left" | "right">("left");
/** 选择攻击 / 化解目标时暂停悬浮预览，避免大图挡住目标卡与其操作按钮 */
export const hoverPreviewBlocked = ref(false);

/** 记录最近一次鼠标位置（用于判断悬浮卡牌位于屏幕哪半侧） */
let pointerX = 0;
let pointerTracking = false;

function trackPointer(e: PointerEvent) {
	pointerX = e.clientX;
}

function ensurePointerTracking() {
	if (pointerTracking || typeof window === "undefined") return;
	pointerTracking = true;
	window.addEventListener("pointermove", trackPointer, { passive: true });
}

function sideFromPointer(): "left" | "right" {
	if (typeof window === "undefined") return "left";
	return pointerX >= window.innerWidth / 2 ? "left" : "right";
}

export function setHoverPreviewBlocked(blocked: boolean) {
	hoverPreviewBlocked.value = blocked;
	if (blocked) hoverCardId.value = null;
}

/** 仅桌面端（≥1024px）启用悬浮预览，且虚拟爪牙没有卡图不显示 */
export function canHoverPreview(): boolean {
	return typeof window !== "undefined" && window.innerWidth >= 1024;
}

export function setHoverCard(cardId: string | null, el?: HTMLElement | null) {
	if (!cardId || cardId.startsWith("token-")) return;
	if (!canHoverPreview() || hoverPreviewBlocked.value) return;
	ensurePointerTracking();
	if (el) {
		const rect = el.getBoundingClientRect();
		pointerX = rect.left + rect.width / 2;
	}
	hoverSide.value = sideFromPointer();
	hoverCardId.value = cardId;
}

/** 传入 cardId 时只在当前预览仍是这张牌时才清除，避免快速划过时误清掉新牌 */
export function clearHoverCard(cardId?: string) {
	if (cardId && hoverCardId.value !== cardId) return;
	hoverCardId.value = null;
}
