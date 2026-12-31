import { ref } from "vue";

/** 全站显示偏好开关（「我的」页可调整，存本机） */
const FONT_BUTTON_KEY = "games.ui.showFontScaleButton";
const RULES_BUTTON_KEY = "games.ui.showRulesButton";

function read(key: string): boolean {
	try {
		return localStorage.getItem(key) !== "0";
	} catch {
		return true;
	}
}

function write(key: string, value: boolean) {
	try {
		localStorage.setItem(key, value ? "1" : "0");
	} catch {
		/* 无法写入 localStorage 时仅本次会话生效 */
	}
}

/** 是否展示全局右下角「Aa」字号调整按钮 */
export const showFontScaleButton = ref<boolean>(read(FONT_BUTTON_KEY));

export function setShowFontScaleButton(value: boolean) {
	showFontScaleButton.value = value;
	write(FONT_BUTTON_KEY, value);
}

/** 是否展示全局左下角「规则」按钮 */
export const showRulesButton = ref<boolean>(read(RULES_BUTTON_KEY));

export function setShowRulesButton(value: boolean) {
	showRulesButton.value = value;
	write(RULES_BUTTON_KEY, value);
}
