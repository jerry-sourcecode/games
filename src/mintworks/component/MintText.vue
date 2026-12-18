<script setup lang="ts">
import { computed } from "vue";
import MintToken from "./MintToken.vue";

const props = withDefaults(
	defineProps<{
		text: string;
		size?: number;
		/** 当前玩家持有的薄荷；传入后会按「够 / 不够」给薄荷前的数字着色 */
		mints?: number | null;
	}>(),
	{
		size: 14,
		mints: null,
	},
);

interface Piece {
	text: string;
	num: string | null;
	/** null = 不判断是否足够；true = 不够（暗）；false = 足够（亮） */
	dim: boolean | null;
}

function splitPart(part: string, beforeToken: boolean): Piece {
	if (!beforeToken) return { text: part, num: null, dim: null };
	// 薄荷图标前的最后一段数字（如「支付 3 薄荷」里的 3）
	const match = /^(.*?)(\d+)\s*$/.exec(part);
	if (!match) {
		return { text: part.replace(/\s+$/, ""), num: null, dim: null };
	}
	const num = match[2]!;
	const dim = props.mints === null ? null : props.mints < Number(num);
	return { text: match[1]!, num, dim };
}

/** 「薄荷」这个词在界面上统一用薄荷指示物图标呈现 */
const pieces = computed<Piece[]>(() => {
	const parts = props.text.split("薄荷");
	return parts.map((part, index) =>
		splitPart(part, index < parts.length - 1),
	);
});
</script>

<template>
	<span
		><template v-for="(piece, index) in pieces" :key="index"
			><span v-if="piece.text">{{ piece.text }}</span
			><span
				v-if="piece.num !== null"
				class="tabular-nums"
				:class="
					piece.dim === null
						? ''
						: piece.dim
							? 'text-white/25'
							: 'text-white/95'
				"
				>{{ piece.num }}</span
			><MintToken v-if="index < pieces.length - 1" :size="size" /></template
	></span>
</template>
