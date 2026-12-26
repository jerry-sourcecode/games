import { ref } from "vue";

/** 当前放大查看的卡牌 id（null 表示未打开）；由 MZoom 统一渲染弹层 */
export const zoomCardId = ref<string | null>(null);

export function openZoom(cardId: string) {
	zoomCardId.value = cardId;
}

export function closeZoom() {
	zoomCardId.value = null;
}
