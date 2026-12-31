<script setup lang="ts">
import {
	hoverCardEnter,
	hoverCardLeave,
	openZoom,
} from "./zoom";
import ResistZoomBadge from "./ResistZoomBadge.vue";

withDefaults(
	defineProps<{
		image: string;
		alt: string;
		/** 右上角数值徽标 */
		badge?: string | number;
		badgeTone?: "accent" | "danger" | "good" | "muted";
		/** 底部卡名 */
		caption?: string;
		/** 底部第二行说明 */
		sub?: string;
		selected?: boolean;
		dim?: boolean;
		clickable?: boolean;
		disabled?: boolean;
		/** 可点击时悬停抬升 */
		lift?: boolean;
		/** 强制宽高比（默认按图片原始比例） */
		aspect?: string;
	}>(),
	{
		badgeTone: "accent",
		clickable: false,
		disabled: false,
		lift: false,
		aspect: "auto",
	},
);

const emit = defineEmits<{ click: [] }>();

const BADGE_CLS = {
	accent: "border-[#f2b78a]/45 bg-[#3a1a10]/90 text-[#ffd9b8]",
	danger: "border-rose-300/55 bg-rose-950/90 text-rose-100",
	good: "border-emerald-300/50 bg-emerald-950/90 text-emerald-100",
	muted: "border-white/15 bg-black/65 text-white/75",
} as const;
</script>

<template>
	<component
		:is="clickable ? 'button' : 'div'"
		:type="clickable ? 'button' : undefined"
		:disabled="clickable ? disabled : undefined"
		class="group relative block w-full min-w-0 rounded-[10px] text-left outline-none transition-[transform,box-shadow,filter,opacity] duration-200"
		:class="[
			clickable
				? disabled
					? 'cursor-not-allowed opacity-40 saturate-50'
					: 'cursor-pointer hover:z-10 focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/85'
				: 'cursor-default',
			lift && clickable && !disabled ? 'hover:-translate-y-1' : '',
			selected ? '-translate-y-1' : '',
			dim ? 'opacity-40 saturate-50' : '',
		]"
		:style="{
			boxShadow: selected
				? '0 0 0 2px #f1a66a, 0 16px 30px -16px rgba(241,166,106,.7)'
				: '0 8px 20px -14px rgba(0,0,0,.95)',
		}"
		:aria-pressed="clickable ? selected : undefined"
		@mouseenter="
			hoverCardEnter(
				$event,
				image,
				alt,
				undefined,
			)
		"
		@mouseleave="hoverCardLeave"
		@click="clickable && !disabled && emit('click')">
		<span class="relative block overflow-hidden rounded-[10px]">
			<img
				:src="image"
				:alt="alt"
				draggable="false"
				class="block w-full rounded-[10px] object-cover"
				:style="aspect !== 'auto' ? { aspectRatio: aspect } : undefined" />

			<span
				v-if="badge !== undefined"
				class="pointer-events-none absolute top-1 left-1 rounded-full border px-1.5 text-[calc(12.5px*var(--ui-small-fs))] leading-[17px] font-semibold tabular-nums backdrop-blur-sm"
				:class="BADGE_CLS[badgeTone]">
				{{ badge }}
			</span>

			<ResistZoomBadge compact @zoom="openZoom(image, alt)" />

			<span
				v-if="caption || sub"
				class="pointer-events-none absolute inset-x-0 bottom-0 block bg-gradient-to-t from-black/90 via-black/55 to-transparent px-1.5 pt-4 pb-1">
				<span
					v-if="caption"
					class="block truncate text-[calc(13px*var(--ui-small-fs))] leading-4 font-medium text-white/95">
					{{ caption }}
				</span>
				<span
					v-if="sub"
					class="block truncate text-[calc(12px*var(--ui-small-fs))] leading-4 text-white/60">
					{{ sub }}
				</span>
			</span>

			<span
				v-if="selected"
				class="pointer-events-none absolute inset-0 rounded-[10px] ring-2 ring-[#f1a66a] ring-inset" />
		</span>
	</component>
</template>
