<script setup lang="ts">
/**
 * 两个模组共用的英雄信息卡：卡图（右上角放大镜）+ 名字 + 三条属性。
 * 备注位与默认插槽留给各自模组追加内容（强化标记、备用计划槽等）。
 */
import ZoomBadge from "./zoom-badge.vue";

withDefaults(
	defineProps<{
		image: string;
		name: string;
		hp: number;
		hpCap: number;
		strategy: number;
		recover: number;
		/** 名字后面的小标记，例如「（强化）」 */
		note?: string;
		/** 骸骨险境用稍小的字号 */
		compact?: boolean;
	}>(),
	{ compact: false },
);

const emit = defineEmits<{ zoom: [] }>();
</script>

<template>
	<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3">
		<div
			v-hover-preview="image"
			class="relative mx-auto w-full max-w-[200px] overflow-hidden rounded-lg border border-white/10 lg:max-w-none">
			<img :src="image" alt="" class="block w-full" />
			<ZoomBadge @zoom="emit('zoom')" />
		</div>
		<p
			class="mt-2 font-semibold"
			:class="
				compact
					? 'text-[calc(15px*var(--ui-fs))]'
					: 'text-[calc(16px*var(--ui-fs))]'
			">
			{{ name }}
			<span
				v-if="note"
				class="text-[calc(13px*var(--ui-small-fs))] text-amber-300">
				{{ note }}
			</span>
		</p>
		<div
			class="mt-1 flex items-center gap-3"
			:class="
				compact
					? 'text-[calc(14.5px*var(--ui-fs))]'
					: 'text-[calc(15px*var(--ui-fs))]'
			">
			<span class="text-rose-300">♥ {{ hp }}/{{ hpCap }}</span>
			<span class="text-fuchsia-300">策略 {{ strategy }}</span>
			<span class="text-emerald-300">恢复 {{ recover }}</span>
		</div>
		<slot />
	</div>
</template>
