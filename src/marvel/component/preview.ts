import { ref } from "vue";

/**
 * PC 端悬浮大图预览：鼠标停在牌桌任意卡牌上时，
 * 在屏幕左侧中间显示放大后的卡图（由 MHoverPreview 统一渲染）。
 */
export const hoverCardId = ref<string | null>(null);
/** 选择攻击 / 化解目标时暂停悬浮预览，避免大图挡住目标卡与其操作按钮 */
export const hoverPreviewBlocked = ref(false);

export function setHoverPreviewBlocked(blocked: boolean) {
	hoverPreviewBlocked.value = blocked;
	if (blocked) hoverCardId.value = null;
}

/** 仅桌面端（≥1024px）启用悬浮预览，且虚拟爪牙没有卡图不显示 */
export function canHoverPreview(): boolean {
	return typeof window !== "undefined" && window.innerWidth >= 1024;
}

export function setHoverCard(cardId: string | null) {
	if (!cardId || cardId.startsWith("token-")) return;
	if (!canHoverPreview() || hoverPreviewBlocked.value) return;
	hoverCardId.value = cardId;
}

/** 传入 cardId 时只在当前预览仍是这张牌时才清除，避免快速划过时误清掉新牌 */
export function clearHoverCard(cardId?: string) {
	if (cardId && hoverCardId.value !== cardId) return;
	hoverCardId.value = null;
}
