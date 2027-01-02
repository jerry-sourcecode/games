<script setup lang="ts">
import { computed } from "vue";
import type { CrystalColor, TerrainType } from "@/mk/data/types";

/**
 * 逐类地形插画：按地形名与移动消耗绘制清晰可辨的图案
 * （平原草地/森林树木/丘陵土坡/山脉雪峰/沼泽水洼芦苇/荒漠沙丘/湖泊波纹/村庄/修道院/矿洞水晶/遗迹石柱/古城）。
 * 以嵌套 svg 形式嵌入 hex-map 的六边形裁剪区内，坐标空间 -72..72。
 */
const props = defineProps<{
	terrain: TerrainType;
	x: number;
	y: number;
	crystal?: CrystalColor;
}>();

const CRYSTAL_FILL: Record<CrystalColor, string> = {
	red: "#E4635A",
	blue: "#62A4E0",
	green: "#69BE74",
	white: "#F2E8CC",
};

const trees = [
	{ x: -28, y: 48, s: 1.02 },
	{ x: 4, y: 40, s: 0.84 },
	{ x: 34, y: 26, s: 0.94 },
	{ x: -6, y: 10, s: 0.7 },
];

const houses = [
	{ x: -30, y: 20, s: 0.95 },
	{ x: 4, y: 34, s: 0.85 },
	{ x: 32, y: 10, s: 0.8 },
];

const crystalFill = computed(() => CRYSTAL_FILL[props.crystal ?? "blue"]);
</script>

<template>
	<svg
		class="mkx-terrain-art"
		:x="x - 73"
		:y="y - 73"
		width="146"
		height="146"
		viewBox="-73 -73 146 146"
		aria-hidden="true">
		<!-- 平原：浅绿草地 + 草丛 + 野花 -->
		<template v-if="terrain === 'plain'">
			<rect x="-74" y="-74" width="148" height="148" fill="#A8BE6E" />
			<ellipse cx="-18" cy="14" rx="58" ry="34" fill="#B9CD80" opacity="0.7" />
			<ellipse cx="30" cy="-22" rx="42" ry="26" fill="#C6D78E" opacity="0.55" />
			<ellipse cx="10" cy="46" rx="56" ry="22" fill="#93AA5C" opacity="0.55" />
			<g stroke="#5F7C3B" stroke-width="3.2" stroke-linecap="round" fill="none">
				<path d="M-36 24 l-6 -11 M-36 24 l0 -14 M-36 24 l6 -11" />
				<path d="M2 -4 l-6 -11 M2 -4 l0 -14 M2 -4 l6 -11" />
				<path d="M30 30 l-5 -9 M30 30 l0 -12 M30 30 l5 -9" />
				<path d="M-10 42 l-4 -7 M-10 42 l0 -10 M-10 42 l4 -7" />
			</g>
			<g fill="#F6ECBE">
				<circle cx="-12" cy="-14" r="2.6" />
				<circle cx="42" cy="8" r="2.4" />
				<circle cx="-44" cy="4" r="2.2" />
				<circle cx="14" cy="36" r="2.2" />
				<circle cx="-22" cy="-34" r="2.2" />
			</g>
		</template>

		<!-- 森林：深绿林地 + 四棵针叶树 -->
		<template v-else-if="terrain === 'forest'">
			<rect x="-74" y="-74" width="148" height="148" fill="#3F6B42" />
			<ellipse cx="0" cy="34" rx="64" ry="34" fill="#355C3A" opacity="0.8" />
			<ellipse cx="-26" cy="-22" rx="46" ry="28" fill="#4A7A4C" opacity="0.45" />
			<g
				v-for="(t, i) in trees"
				:key="i"
				:transform="`translate(${t.x} ${t.y}) scale(${t.s})`">
				<rect x="-4" y="-16" width="8" height="16" rx="2" fill="#4A3323" />
				<path
					d="M0 -60 L-21 -28 L-11 -28 L-29 -3 L29 -3 L11 -28 L21 -28 Z"
					fill="#2E5B37"
					stroke="#224628"
					stroke-width="2.6"
					stroke-linejoin="round" />
				<path d="M0 -54 L-11 -35 L-2 -35 Z" fill="#508552" opacity="0.75" />
			</g>
		</template>

		<!-- 丘陵：土黄坡地 + 圆顶山丘 -->
		<template v-else-if="terrain === 'hills'">
			<rect x="-74" y="-74" width="148" height="148" fill="#A08052" />
			<ellipse cx="0" cy="48" rx="68" ry="26" fill="#8C7044" opacity="0.7" />
			<path d="M-76 46 A 46 46 0 0 1 16 46 Z" fill="#8C7044" stroke="#6B5430" stroke-width="3" />
			<path d="M-20 54 A 41 41 0 0 1 62 54 Z" fill="#B08E5C" stroke="#7C6338" stroke-width="3" />
			<path d="M-52 40 Q -30 10 -8 40" fill="none" stroke="#CDAD76" stroke-width="3" stroke-linecap="round" opacity="0.7" />
			<path d="M0 46 Q 20 22 40 46" fill="none" stroke="#D6B984" stroke-width="3" stroke-linecap="round" opacity="0.65" />
			<path d="M-62 12 l-4 -8 M-62 12 l0 -10 M-62 12 l4 -8" stroke="#6F7E45" stroke-width="2.6" stroke-linecap="round" fill="none" />
		</template>

		<!-- 山脉：灰岩双峰 + 雪顶 -->
		<template v-else-if="terrain === 'mountain'">
			<rect x="-74" y="-74" width="148" height="148" fill="#7C766E" />
			<ellipse cx="0" cy="-40" rx="64" ry="30" fill="#8E8880" opacity="0.6" />
			<path d="M-72 56 L-30 -46 L10 56 Z" fill="#6A655F" stroke="#4B4741" stroke-width="3" stroke-linejoin="round" />
			<path d="M-30 -46 L-45 -10 L-36 -17 L-30 -7 L-24 -18 L-15 -10 Z" fill="#EEF1F4" />
			<path d="M-14 58 L28 -32 L68 58 Z" fill="#8A847B" stroke="#54504A" stroke-width="3" stroke-linejoin="round" />
			<path d="M28 -32 L15 -4 L23 -11 L28 -2 L33 -12 L41 -5 Z" fill="#F3F5F7" />
			<path d="M-30 -46 L-34 54" stroke="#57534D" stroke-width="2" opacity="0.55" />
			<path d="M-58 58 L0 58 L36 58 L66 58" stroke="#54504A" stroke-width="2" opacity="0.4" />
		</template>

		<!-- 沼泽：泥沼水洼 + 芦苇 + 薄雾 -->
		<template v-else-if="terrain === 'swamp'">
			<rect x="-74" y="-74" width="148" height="148" fill="#55634A" />
			<ellipse cx="-14" cy="16" rx="56" ry="38" fill="#4B5A42" />
			<ellipse cx="-16" cy="22" rx="34" ry="20" fill="#3D5A5E" stroke="#2F474B" stroke-width="2.5" />
			<ellipse cx="-16" cy="22" rx="22" ry="11" fill="none" stroke="#729699" stroke-width="2" opacity="0.75" />
			<ellipse cx="28" cy="-4" rx="26" ry="15" fill="#3A5458" stroke="#2F474B" stroke-width="2.5" />
			<ellipse cx="28" cy="-4" rx="15" ry="7.5" fill="none" stroke="#729699" stroke-width="1.8" opacity="0.7" />
			<g stroke="#7C8F4A" stroke-width="3" stroke-linecap="round" fill="none">
				<path d="M-46 -10 v-28 M-36 -4 v-22 M-54 0 v-18" />
				<path d="M42 34 v-24 M50 38 v-18" />
			</g>
			<g fill="#5B3E26">
				<ellipse cx="-46" cy="-40" rx="4" ry="7" />
				<ellipse cx="-36" cy="-28" rx="3.5" ry="6" />
				<ellipse cx="42" cy="8" rx="3.5" ry="6.5" />
			</g>
			<ellipse cx="-2" cy="-26" rx="40" ry="10" fill="#D2E2D4" opacity="0.25" />
		</template>

		<!-- 荒漠：沙丘 + 仙人掌 -->
		<template v-else-if="terrain === 'desert'">
			<rect x="-74" y="-74" width="148" height="148" fill="#C9AC6C" />
			<path d="M-74 42 Q -30 -6 14 26 Q 40 44 74 14 L74 74 L-74 74 Z" fill="#D9BD82" />
			<path d="M-74 42 Q -30 -6 14 26 Q 40 44 74 14" fill="none" stroke="#AD8D50" stroke-width="3" />
			<path d="M-70 -2 Q -34 -34 2 -12 Q 30 4 70 -22" fill="none" stroke="#B7975A" stroke-width="3" opacity="0.85" />
			<path d="M-44 54 q 10 -8 20 0 M 16 56 q 10 -8 20 0" stroke="#B7975A" stroke-width="2.6" fill="none" stroke-linecap="round" />
			<g transform="translate(-34 -22)">
				<rect x="-5" y="-14" width="10" height="34" rx="5" fill="#5E8048" />
				<path d="M-5 2 h-8 a4 4 0 0 1 -4 -4 v-10" fill="none" stroke="#5E8048" stroke-width="7" stroke-linecap="round" />
				<path d="M5 8 h8 a4 4 0 0 0 4 -4 v-9" fill="none" stroke="#5E8048" stroke-width="7" stroke-linecap="round" />
				<path d="M0 -10 v26" stroke="#4A6A38" stroke-width="1.6" opacity="0.6" />
			</g>
		</template>

		<!-- 湖泊：蓝色水面 + 波纹 -->
		<template v-else-if="terrain === 'water'">
			<rect x="-74" y="-74" width="148" height="148" fill="#3F7396" />
			<path d="M-74 -26 Q -38 -46 -4 -28 T 62 -34 L 74 -34 L 74 74 L -74 74 Z" fill="#4A83A8" opacity="0.85" />
			<ellipse cx="-10" cy="10" rx="52" ry="36" fill="#356688" opacity="0.4" />
			<g stroke="#A9D2E6" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.78">
				<path d="M-48 -6 q 10 -9 20 0 t 20 0" />
				<path d="M6 10 q 10 -9 20 0 t 20 0" />
				<path d="M-34 30 q 10 -9 20 0 t 20 0" />
				<path d="M-10 -30 q 10 -9 20 0 t 20 0" />
				<path d="M12 48 q 10 -9 20 0 t 20 0" />
			</g>
		</template>

		<!-- 村庄：草地 + 三座红顶小屋 -->
		<template v-else-if="terrain === 'village'">
			<rect x="-74" y="-74" width="148" height="148" fill="#9CAF66" />
			<ellipse cx="0" cy="42" rx="64" ry="24" fill="#8CA35C" opacity="0.75" />
			<g
				v-for="(h, i) in houses"
				:key="i"
				:transform="`translate(${h.x} ${h.y}) scale(${h.s})`">
				<rect x="-15" y="-4" width="30" height="24" fill="#E8D5B0" stroke="#6B4F2E" stroke-width="2.6" />
				<polygon points="-21,-4 0,-27 21,-4" fill="#B5533C" stroke="#7E3628" stroke-width="2.6" stroke-linejoin="round" />
				<rect x="9" y="-22" width="6" height="11" fill="#7E5A3A" />
				<rect x="-5" y="8" width="10" height="12" rx="1.5" fill="#5C3F26" />
				<rect x="-11" y="2" width="5" height="5" fill="#F4E2A8" opacity="0.85" />
			</g>
		</template>

		<!-- 修道院：草地 + 棕顶主殿 + 钟楼 -->
		<template v-else-if="terrain === 'monastery'">
			<rect x="-74" y="-74" width="148" height="148" fill="#A7B96C" />
			<ellipse cx="0" cy="42" rx="64" ry="24" fill="#94A95E" opacity="0.75" />
			<rect x="-42" y="34" width="84" height="10" rx="2" fill="#CFC4A6" stroke="#6E5A3E" stroke-width="2" />
			<rect x="-38" y="2" width="76" height="34" fill="#E4DAC2" stroke="#6E5A3E" stroke-width="2.6" />
			<polygon points="-46,2 0,-24 46,2" fill="#7A5B3A" stroke="#57402A" stroke-width="2.6" stroke-linejoin="round" />
			<rect x="-11" y="-38" width="22" height="42" fill="#EFE6D0" stroke="#6E5A3E" stroke-width="2.6" />
			<polygon points="-15,-38 0,-56 15,-38" fill="#8C6A44" stroke="#57402A" stroke-width="2.4" stroke-linejoin="round" />
			<circle cx="0" cy="-58" r="3.6" fill="#E9C25C" />
			<path d="M-7 36 v-12 a7 7 0 0 1 14 0 v12 Z" fill="#5C4630" />
			<rect x="-30" y="12" width="10" height="14" rx="5" fill="#6E5A3E" opacity="0.8" />
			<rect x="20" y="12" width="10" height="14" rx="5" fill="#6E5A3E" opacity="0.8" />
		</template>

		<!-- 水晶矿：岩丘 + 矿洞 + 彩色水晶 -->
		<template v-else-if="terrain === 'mine'">
			<rect x="-74" y="-74" width="148" height="148" fill="#8E7C5A" />
			<path d="M-60 52 Q -42 -16 0 -34 Q 44 -18 60 52 Z" fill="#8B8378" stroke="#5F584E" stroke-width="3" stroke-linejoin="round" />
			<path d="M-4 52 v-24 a12 12 0 0 1 24 0 v24 Z" fill="#2F2A26" />
			<g :fill="crystalFill" stroke="#FFF6DC" stroke-width="1.6" stroke-opacity="0.55">
				<polygon transform="translate(-26 22)" points="0,-20 10,0 0,18 -10,0" />
				<polygon transform="translate(28 26) scale(0.82)" points="0,-20 10,0 0,18 -10,0" />
				<polygon transform="translate(2 6) scale(0.7)" points="0,-20 10,0 0,18 -10,0" />
			</g>
			<g stroke="#FFF6DC" stroke-width="1.5" opacity="0.6" fill="none">
				<path d="M-26 22 v-12 M28 26 v-10" />
			</g>
		</template>

		<!-- 遗迹：石柱与断垣 -->
		<template v-else-if="terrain === 'ruin'">
			<rect x="-74" y="-74" width="148" height="148" fill="#8D9366" />
			<ellipse cx="0" cy="42" rx="62" ry="24" fill="#7E855A" opacity="0.8" />
			<g fill="#D8CEB4" stroke="#6F6552" stroke-width="2.4">
				<rect x="-40" y="-34" width="17" height="66" />
				<rect x="-46" y="-42" width="29" height="9" />
				<rect x="-40" y="28" width="17" height="8" />
			</g>
			<g stroke="#9E9378" stroke-width="1.6" opacity="0.8">
				<path d="M-34 -28 v54 M-29 -28 v54" />
			</g>
			<g fill="#CFC4A8" stroke="#6F6552" stroke-width="2.4">
				<rect x="-8" y="-20" width="17" height="52" />
				<rect x="-14" y="-28" width="29" height="9" />
			</g>
			<g stroke="#9E9378" stroke-width="1.6" opacity="0.8">
				<path d="M-2 -14 v40 M3 -14 v40" />
			</g>
			<g fill="#D8CEB4" stroke="#6F6552" stroke-width="2.4">
				<rect x="24" y="6" width="17" height="26" />
				<path d="M24 6 l4 -6 l4 6 l5 -5 l4 5 Z" />
			</g>
			<path d="M-52 36 q 6 -10 12 -2 M36 34 q 8 -8 14 0" stroke="#6E8548" stroke-width="3" fill="none" stroke-linecap="round" />
			<rect x="12" y="36" width="22" height="10" rx="3" fill="#B9AF95" stroke="#6F6552" stroke-width="2.2" transform="rotate(-8 23 41)" />
		</template>

		<!-- 古城：城墙 + 金顶宫殿 + 双塔 -->
		<template v-else-if="terrain === 'city'">
			<rect x="-74" y="-74" width="148" height="148" fill="#A5705C" />
			<circle cx="0" cy="-6" r="56" fill="#F7DE9A" opacity="0.22" />
			<ellipse cx="0" cy="48" rx="66" ry="20" fill="#8D5C4A" opacity="0.7" />
			<rect x="-58" y="16" width="116" height="32" rx="3" fill="#DCC7A8" stroke="#7A5A44" stroke-width="2.6" />
			<g fill="#DCC7A8" stroke="#7A5A44" stroke-width="2">
				<rect x="-54" y="8" width="11" height="10" />
				<rect x="-36" y="8" width="11" height="10" />
				<rect x="25" y="8" width="11" height="10" />
				<rect x="43" y="8" width="11" height="10" />
			</g>
			<rect x="-21" y="-18" width="42" height="40" fill="#EFE0C4" stroke="#7A5A44" stroke-width="2.6" />
			<path d="M-27 -18 Q 0 -50 27 -18 Z" fill="#E9C25C" stroke="#9C7A2C" stroke-width="2.6" stroke-linejoin="round" />
			<path d="M0 -46 v-8" stroke="#9C7A2C" stroke-width="2.4" stroke-linecap="round" />
			<circle cx="0" cy="-56" r="3.4" fill="#F6DE8A" />
			<rect x="-6" y="2" width="12" height="20" rx="6" fill="#6B4A34" />
			<g v-for="(sx, i) in [-46, 38]" :key="i">
				<rect :x="sx" y="-14" width="18" height="32" fill="#EFE0C4" stroke="#7A5A44" stroke-width="2.4" />
				<polygon :points="`${sx - 3},-14 ${sx + 9},-38 ${sx + 21},-14`" fill="#E9C25C" stroke="#9C7A2C" stroke-width="2.4" stroke-linejoin="round" />
				<rect :x="sx + 6" y="2" width="6" height="11" rx="3" fill="#6B4A34" />
			</g>
		</template>

		<!-- 兜底 -->
		<template v-else>
			<rect x="-74" y="-74" width="148" height="148" fill="#8A93B2" />
		</template>
	</svg>
</template>
