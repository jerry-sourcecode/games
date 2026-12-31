<script setup lang="ts">
import { RouterView } from "vue-router";
import {
	NConfigProvider,
	NDialogProvider,
	NMessageProvider,
	NNotificationProvider,
	darkTheme,
	type GlobalThemeOverrides,
} from "naive-ui";
import FontScaleControl from "@/components/FontScaleControl.vue";
import HoverPreview from "@/components/HoverPreview.vue";
import { showFontScaleButton } from "@/utils/uiPrefs";

const themeOverrides: GlobalThemeOverrides = {
	common: {
		primaryColor: "#DCB56B",
		primaryColorHover: "#EED08F",
		primaryColorPressed: "#BF9650",
		primaryColorSuppl: "#EED08F",
		bodyColor: "#07080a",
		modalColor: "#0c0d10",
		popoverColor: "#101216",
		cardColor: "#0b0c10",
		borderColor: "rgba(242, 239, 231, 0.12)",
		dividerColor: "rgba(242, 239, 231, 0.08)",
		textColorBase: "#f2efe7",
		textColor1: "#f2efe7",
		textColor2: "rgba(242, 239, 231, 0.72)",
		textColor3: "rgba(242, 239, 231, 0.48)",
	},
	DataTable: {
		thColor: "rgba(242, 239, 231, 0.03)",
		thTextColor: "rgba(242, 239, 231, 0.42)",
		thFontWeight: "500",
		tdColor: "transparent",
		tdTextColor: "rgba(242, 239, 231, 0.74)",
		tdColorHover: "rgba(242, 239, 231, 0.03)",
		thColorHover: "rgba(242, 239, 231, 0.04)",
		borderColor: "rgba(242, 239, 231, 0.07)",
		borderRadius: "12px",
	},
	Input: {
		color: "rgba(242, 239, 231, 0.04)",
		colorFocus: "rgba(242, 239, 231, 0.05)",
		border: "1px solid rgba(242, 239, 231, 0.12)",
		borderHover: "1px solid rgba(220, 181, 107, 0.45)",
		borderFocus: "1px solid rgba(220, 181, 107, 0.65)",
		boxShadowFocus: "0 0 0 2px rgba(220, 181, 107, 0.16)",
		textColor: "#f2efe7",
		placeholderColor: "rgba(242, 239, 231, 0.28)",
	},
	Button: {
		textColor: "rgba(242, 239, 231, 0.72)",
		border: "1px solid rgba(242, 239, 231, 0.12)",
		borderHover: "1px solid rgba(220, 181, 107, 0.45)",
		textColorHover: "#f2efe7",
	},
};
</script>

<template>
	<n-config-provider :theme="darkTheme" :theme-overrides="themeOverrides">
		<n-message-provider>
			<n-dialog-provider>
				<n-notification-provider :max="4">
					<RouterView v-slot="{ Component }">
						<Transition name="fade" mode="out-in">
							<component :is="Component" />
						</Transition>
					</RouterView>
					<FontScaleControl v-if="showFontScaleButton" />
					<HoverPreview />
				</n-notification-provider>
			</n-dialog-provider>
		</n-message-provider>
	</n-config-provider>
</template>
