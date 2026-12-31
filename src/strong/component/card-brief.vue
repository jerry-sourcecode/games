<script setup lang="ts">
/**
 * 横向的「卡牌摘要」：左侧缩略卡图（右上角放大镜）+ 右侧标题 / 副标题 / 描述。
 * 遭遇、头目、敌人提示等都用它，默认插槽放各自的操作按钮。
 */
import ZoomBadge from "./zoom-badge.vue";

withDefaults(
	defineProps<{
		image: string;
		title: string;
		subtitle?: string;
		text?: string;
		/** 配色：rose 危险 / amber 遭遇 / sky 中性 / emerald 正向 */
		tone?: "rose" | "amber" | "sky" | "emerald";
		/** 描述最多几行，0 表示不限 */
		clamp?: number;
	}>(),
	{ tone: "amber", clamp: 3 },
);

const emit = defineEmits<{ zoom: [] }>();

const TONE: Record<string, string> = {
	rose: "border-rose-400/30 bg-rose-500/[0.08] text-rose-100/85",
	amber: "border-amber-400/30 bg-amber-400/[0.06] text-amber-100/85",
	sky: "border-sky-400/30 bg-sky-400/[0.07] text-sky-100/85",
	emerald: "border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-100/85",
};
</script>

<template>
	<div class="flex gap-2 rounded-xl border p-2" :class="TONE[tone]">
		<div v-hover-preview="image" class="relative w-16 shrink-0 self-start">
			<img
				:src="image"
				alt=""
				class="block w-full rounded border border-white/15" />
			<ZoomBadge compact @zoom="emit('zoom')" />
		</div>
		<div class="flex min-w-0 flex-col gap-1">
			<p class="text-[calc(13.5px*var(--ui-small-fs))]">{{ title }}</p>
			<p v-if="subtitle" class="text-[calc(12.5px*var(--ui-small-fs))] text-white/35">
				{{ subtitle }}
			</p>
			<p
				v-if="text"
				class="text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/45"
				:class="clamp ? 'line-clamp-3' : ''">
				{{ text }}
			</p>
			<slot />
		</div>
	</div>
</template>
