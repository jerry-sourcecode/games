import { ref } from "vue";

/** 全局卡图放大：任意卡牌右上角的放大镜都写入这里，由对局根组件统一渲染。 */
export const zoomImage = ref<string | null>(null);

export function openZoom(src: string) {
    zoomImage.value = src;
}

export function closeZoom() {
    zoomImage.value = null;
}
