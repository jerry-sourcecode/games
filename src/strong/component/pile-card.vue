<script setup lang="ts">
import ZoomBadge from "./zoom-badge.vue";

const props = defineProps<{
	/** 例：1Pt 牌堆 / 侦查后 1Pt */
	label: string;
	count: number;
	/** 顶部卡的图片；为空表示这一堆已经空了 */
	image?: string;
	name?: string;
	meta?: string;
	/** 侦查后堆用紫色调区分 */
	scouted?: boolean;
	/** 当前需要从这里取牌：高亮并可点击 */
	pickable?: boolean;
	/** 空堆时的提示文字 */
	emptyHint?: string;
}>();

const emit = defineEmits<{ pick: []; zoom: [] }>();

function onClick() {
	if (props.pickable) emit("pick");
}
</script>

<template>
	<div class="flex flex-col gap-1">
		<p
			class="text-[calc(13px*var(--ui-small-fs))]"
			:class="scouted ? 'text-violet-200/70' : 'text-white/35'">
			{{ label }} · {{ count }} 张
		</p>
		<div v-if="image" v-hover-preview="image" class="relative">
			<button
				type="button"
				class="w-full overflow-hidden rounded-lg border p-1.5 text-left transition-colors"
				:class="
					pickable
						? 'cursor-pointer border-amber-300/70 bg-amber-300/[0.10] ring-2 ring-amber-300/50 hover:bg-amber-300/[0.18]'
						: 'border-white/10 bg-white/[0.03]'
				"
				@click="onClick">
				<img
					:src="image"
					alt=""
					class="block w-full rounded border border-white/10" />
				<p
					class="mt-1.5 truncate text-[calc(13px*var(--ui-small-fs))] text-white/70">
					{{ name }}
				</p>
				<p
					v-if="meta"
					class="text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
					{{ meta }}
				</p>
				<p
					v-if="pickable"
					class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] font-medium text-amber-200">
					点这里取走这张
				</p>
			</button>
			<ZoomBadge compact @zoom="emit('zoom')" />
		</div>
		<div
			v-else
			class="rounded-lg border border-dashed border-white/10 px-1.5 py-4 text-center text-[calc(12.5px*var(--ui-small-fs))] text-white/25">
			{{ emptyHint ?? "已清空" }}
		</div>
	</div>
</template>
