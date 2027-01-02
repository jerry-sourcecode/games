<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { TERRAIN_META, terrainCost } from "@/mk/data/enemies";
import { areAdjacent, HEX_DIRS } from "@/mk/data/map";
import type { GameSnapshot, HexDef } from "@/mk/data/types";
import TerrainArt from "@/mk/component/terrain-art.vue";

const props = defineProps<{
	view: GameSnapshot;
	interactive: boolean;
	heroPortrait: string;
}>();

const emit = defineEmits<{
	move: [hexId: string];
	inspect: [hexId: string | null];
	explore: [center: { q: number; r: number }];
}>();

const SIZE = 72;
const SQRT3 = Math.sqrt(3);
/** 固定大小的相机取景框（世界坐标单位）：翻板块时只平移、不缩放，避免地图突然放大缩小或跳动 */
const VIEW_W = 1050;
const VIEW_H = 760;
const VIEW_PAD = 26;

function center(q: number, r: number) {
	return { x: SIZE * SQRT3 * (q + r / 2), y: SIZE * 1.5 * r };
}

function corners(cx: number, cy: number, scale = 0.96) {
	return Array.from({ length: 6 }, (_, i) => {
		const angle = ((60 * i - 30) * Math.PI) / 180;
		return { x: cx + SIZE * scale * Math.cos(angle), y: cy + SIZE * scale * Math.sin(angle) };
	});
}

function points(cx: number, cy: number, scale = 0.96) {
	return corners(cx, cy, scale)
		.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
		.join(" ");
}

/** 站在板块边缘时出现的虚线板块（7 格：中心 + 6 环绕），点击花 2 移动力拼接 */
const ghostTiles = computed(() => {
	const gs = props.view.exploreGhosts ?? [];
	return gs.map((g) => {
		const cells = [
			{ q: g.q, r: g.r, center: true },
			...HEX_DIRS.map(([dq, dr]) => ({ q: g.q + dq, r: g.r + dr, center: false })),
		].map((c) => {
			const { x, y } = center(c.q, c.r);
			return { x, y, center: c.center, poly: points(x, y, 0.97) };
		});
		const c0 = center(g.q, g.r);
		return {
			...g,
			x: c0.x,
			y: c0.y,
			cells,
			active: props.interactive && g.affordable,
		};
	});
});

const layout = computed(() => {
	const here = props.view.hexes.find((k) => k.id === props.view.heroHex);
	const items = props.view.hexes.map((h) => {
		const { x, y } = center(h.q, h.r);
		const adjacent = here ? areAdjacent(here, h) : false;
		let cost = terrainCost(h.terrain, props.view.timeOfDay);
		if (cost < 0) {
			if (props.view.waterPassable && h.terrain === "water") cost = props.view.waterFree ? 0 : 1;
		} else {
			if (h.terrain === "swamp" && props.view.swampCost1) cost = 1;
			const td = props.view.terrainDiscount ?? 0;
			if (td > 0 && (h.terrain === "plain" || h.terrain === "desert" || h.terrain === "swamp")) {
				cost = Math.max(0, cost - td);
			}
		}
		const disc = props.view.moveDiscount ?? 0;
		if (cost >= 2 && disc > 0) cost = Math.max(2, cost - disc);
		const canMove = props.interactive && adjacent && cost >= 0 && !h.enemy && props.view.move >= cost;
		const canFight = props.interactive && adjacent && !!h.enemy;
		return { hex: h, x, y, poly: points(x, y), adjacent, cost, canMove, canFight };
	});
	return { items };
});

/** 相机中心（世界坐标）：固定取景框，不随板块增减改变大小 */
const cam = ref({ x: 0, y: 0 });

const heroPos = computed(() => {
	const h = props.view.hexes.find((k) => k.id === props.view.heroHex);
	return h ? center(h.q, h.r) : { x: 0, y: 0 };
});

/**
 * 计算相机目标（状态式最小平移）：
 * - 取景框宽高恒定（永不缩放），只在「英雄」或「虚线板块」将要离开画面时才做最小幅度的平滑平移；
 * - 翻开新板块不会改变英雄与虚线板块的相对位置，因此相机保持不动（地图不会晃）。
 */
let prevHexCount = 0;

function updateCamera() {
	const halfW = VIEW_W / 2;
	const halfH = VIEW_H / 2;
	const hero = heroPos.value;
	const count = props.view.hexes.length;
	// 重新开局（板块数回落）：相机回到初始版图中心
	if (count < prevHexCount || prevHexCount === 0) {
		const xs = props.view.hexes.map((h) => center(h.q, h.r).x);
		const ys = props.view.hexes.map((h) => center(h.q, h.r).y);
		if (xs.length) {
			cam.value = {
				x: (Math.min(...xs) + Math.max(...xs)) / 2,
				y: (Math.min(...ys) + Math.max(...ys)) / 2,
			};
		}
	}
	prevHexCount = count;
	// 各约束对相机中心的允许区间（X / Y 独立）
	let loX = -Infinity;
	let hiX = Infinity;
	let loY = -Infinity;
	let hiY = Infinity;
	/** 把「点 p 距相机不超过 limit」并入可行区间 */
	const constrain = (
		p: { x: number; y: number },
		limX: number,
		limY: number,
	) => {
		loX = Math.max(loX, p.x - limX);
		hiX = Math.min(hiX, p.x + limX);
		loY = Math.max(loY, p.y - limY);
		hiY = Math.min(hiY, p.y + limY);
	};
	// 英雄：保持在画面中央附近（留足边距）
	constrain(hero, halfW - 170, halfH - 120);
	// 虚线板块：整张 7 格板块必须完整可见
	for (const g of ghostTiles.value) {
		for (const c of g.cells) {
			constrain(
				{ x: c.x, y: c.y },
				halfW - SIZE * 1.08,
				halfH - SIZE * 1.12,
			);
		}
	}
	const pick = (cur: number, lo: number, hi: number) => {
		if (lo > hi) return (lo + hi) / 2;
		return Math.min(hi, Math.max(lo, cur));
	};
	const tx = pick(cam.value.x, loX, hiX);
	const ty = pick(cam.value.y, loY, hiY);
	if (Math.abs(tx - cam.value.x) > 0.5 || Math.abs(ty - cam.value.y) > 0.5) {
		cam.value = { x: tx, y: ty };
	}
}

const worldStyle = computed(() => ({
	transform: `translate(${VIEW_W / 2 - cam.value.x}px, ${VIEW_H / 2 - cam.value.y}px)`,
}));

watch(
	() => [
		props.view.hexes.length,
		props.view.heroHex,
		(props.view.exploreGhosts ?? []).map((g) => `${g.q},${g.r}`).join("|"),
	],
	() => updateCamera(),
	{ immediate: true },
);

function clickGhost(g: { q: number; r: number; active: boolean }) {
	if (!props.interactive || !g.active) return;
	emit("explore", { q: g.q, r: g.r });
}

function clickHex(hex: HexDef, adjacent: boolean) {
	emit("inspect", hex.id);
	if (!props.interactive || !adjacent) return;
	emit("move", hex.id);
}

function terrainColor(hex: HexDef): string {
	if (!hex.revealed) return "#1a1d27";
	const color = TERRAIN_META[hex.terrain].color;
	return color;
}

function siteSymbol(hex: HexDef): string {
	if (hex.cleared) return "";
	if (hex.site?.type === "city") return "城";
	if (hex.site?.type === "village") return "村";
	if (hex.site?.type === "monastery") return "修";
	if (hex.site?.type === "mine") return "矿";
	if (hex.site?.type === "ruin") return "迹";
	if (hex.site?.type === "tower") return "塔";
	if (hex.site?.type === "den") return "巢";
	if (hex.site?.type === "dungeon") return "牢";
	if (hex.site?.type === "tomb") return "墓";
	return "";
}

function clipId(id: string) {
	return `mkx-hex-${id.replace(",", "-").replace("-", "n")}`;
}
</script>

<template>
	<div class="mkx-map w-full">
		<svg
			class="mkx-map-svg block h-auto w-full select-none"
			:viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
			role="img"
			aria-label="MK 六边形地图">
			<defs>
				<clipPath v-for="item in layout.items" :id="clipId(item.hex.id)" :key="item.hex.id">
					<polygon :points="item.poly" />
				</clipPath>
				<radialGradient id="mkxHexShade" cx="50%" cy="42%" r="68%">
					<stop offset="0%" stop-color="#ffffff" stop-opacity="0.12" />
					<stop offset="62%" stop-color="#000000" stop-opacity="0.08" />
					<stop offset="100%" stop-color="#000000" stop-opacity="0.55" />
				</radialGradient>
				<linearGradient id="mkxHiddenFill" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color="#242a3a" />
					<stop offset="100%" stop-color="#10131c" />
				</linearGradient>
				<filter id="mkxHeroGlow" x="-60%" y="-60%" width="220%" height="220%">
					<feGaussianBlur stdDeviation="5" result="blur" />
					<feMerge>
						<feMergeNode in="blur" />
						<feMergeNode in="SourceGraphic" />
					</feMerge>
				</filter>
			</defs>

			<g class="mkx-world" :style="worldStyle">
			<!-- 可探索的虚线板块：与已有板块无缝拼接，点击花 2 移动力翻开 -->
			<g
				v-for="g in ghostTiles"
				:key="`ghost-${g.q},${g.r}`"
				class="mkx-ghost"
				:class="{ 'is-active': g.active }"
				:data-ghost="`${g.q},${g.r}`"
				@click.stop="clickGhost(g)">
				<polygon
					v-for="(c, ci) in g.cells"
					:key="ci"
					:points="c.poly"
					:fill="c.center ? 'rgba(244,226,168,0.10)' : 'rgba(18,22,32,0.55)'"
					stroke="#f4e2a8"
					stroke-width="1.8"
					stroke-dasharray="7 5"
					stroke-opacity="0.72" />
				<text
					:x="g.x"
					:y="g.y - 2"
					text-anchor="middle"
					fill="#f4e2a8"
					font-size="13"
					font-weight="700"
					style="paint-order: stroke; stroke: #10121a; stroke-width: 3.4px">
					{{ g.active ? "探索板块" : "移动力不足" }}
				</text>
				<text
					:x="g.x"
					:y="g.y + 14"
					text-anchor="middle"
					fill="#cfc4a6"
					font-size="10.5"
					style="paint-order: stroke; stroke: #10121a; stroke-width: 3.2px">
					{{ g.active ? "2 移动 · 名望 +1" : "需 2 点移动力" }}
				</text>
			</g>

			<g
				v-for="item in layout.items"
				:key="item.hex.id"
				class="mkx-hex"
				:data-id="item.hex.id"
				:data-adjacent="item.adjacent ? '1' : '0'"
				:data-revealed="item.hex.revealed ? '1' : '0'"
				:class="{
					'is-move': item.canMove,
					'is-fight': item.canFight,
					'is-here': item.hex.id === view.heroHex,
					'is-hidden': !item.hex.revealed,
					'is-city': item.hex.terrain === 'city',
				}"
				@mouseenter="emit('inspect', item.hex.id)"
				@mouseleave="emit('inspect', null)"
				@click="clickHex(item.hex, item.adjacent)">
				<!-- 底 -->
				<polygon
					:points="item.poly"
					:fill="item.hex.revealed ? terrainColor(item.hex) : 'url(#mkxHiddenFill)'"
					stroke="#0a0c12"
					stroke-width="5" />
				<!-- 地形插画 -->
				<g v-if="item.hex.revealed" :clip-path="`url(#${clipId(item.hex.id)})`">
					<TerrainArt
						:terrain="item.hex.terrain"
						:crystal="item.hex.site?.crystal"
						:x="item.x"
						:y="item.y" />
				</g>
				<!-- 明暗与内阴影 -->
				<polygon :points="item.poly" fill="url(#mkxHexShade)" />
				<!-- 金线描边 -->
				<polygon
					:points="points(item.x, item.y, 0.95)"
					fill="none"
					:stroke="item.hex.revealed ? '#d8b25a' : 'rgba(216,178,90,0.35)'"
					:stroke-opacity="item.hex.revealed ? 0.62 : 0.5"
					stroke-width="1.6"
					:stroke-dasharray="item.hex.revealed ? undefined : '5 4'" />

				<!-- 未揭示迷雾 -->
				<template v-if="!item.hex.revealed">
					<text
						:x="item.x"
						:y="item.y + 6"
						text-anchor="middle"
						fill="#d8b25a"
						opacity="0.75"
						font-size="30"
						font-weight="700"
						font-family="Georgia, 'Songti SC', serif">?</text>
					<text
						:x="item.x"
						:y="item.y + 27"
						text-anchor="middle"
						fill="#b3ab95"
						font-size="11.5"
						letter-spacing="0.5">探索 +2</text>
				</template>

				<template v-else>
					<!-- 地形名 -->
					<text
						:x="item.x"
						:y="item.y - 30"
						text-anchor="middle"
						fill="#f8f2e2"
						font-size="12.5"
						font-weight="700"
						letter-spacing="0.5"
						style="paint-order: stroke; stroke: #10121a; stroke-width: 3.4px">
						{{ TERRAIN_META[item.hex.terrain].name }}
					</text>

					<!-- 敌人 token -->
					<g v-if="item.hex.enemy">
						<circle :cx="item.x" :cy="item.y - 3" r="28" fill="#0c0e14" opacity="0.72" />
						<image
							:href="item.hex.enemy.token"
							:x="item.x - 26"
							:y="item.y - 29"
							width="52"
							height="52"
							clip-path="circle(26px at 26px 26px)" />
						<circle
							:cx="item.x"
							:cy="item.y - 3"
							r="26"
							fill="none"
							stroke="#cf5a4e"
							stroke-width="2.2"
							opacity="0.9" />
						<text
							:x="item.x"
							:y="item.y + 41"
							text-anchor="middle"
							fill="#ffe1d6"
							font-size="11.5"
							font-weight="700"
							style="paint-order: stroke; stroke: #10121a; stroke-width: 3.4px">
							{{ item.hex.enemy.name }}
						</text>
					</g>

					<!-- 站点 token -->
					<g v-else-if="item.hex.site && !item.hex.cleared">
						<circle :cx="item.x" :cy="item.y - 3" r="26" fill="#0c0e14" opacity="0.72" />
						<image
							:href="item.hex.site.token"
							:x="item.x - 24"
							:y="item.y - 27"
							width="48"
							height="48"
							clip-path="circle(24px at 24px 24px)" />
						<circle
							:cx="item.x"
							:cy="item.y - 3"
							r="24"
							fill="none"
							:stroke="item.hex.terrain === 'city' ? '#f4e2a8' : '#d8b25a'"
							stroke-width="2.2"
							opacity="0.9" />
						<text
							:x="item.x"
							:y="item.y + 40"
							text-anchor="middle"
							:fill="item.hex.terrain === 'city' ? '#ffe9a8' : '#f2dca6'"
							font-size="12"
							font-weight="700"
							style="paint-order: stroke; stroke: #10121a; stroke-width: 3.4px">
							{{ item.hex.site.name }}
						</text>
					</g>

					<!-- 已清理 -->
					<g v-else-if="item.hex.cleared">
						<circle :cx="item.x" :cy="item.y - 2" r="13" fill="#0d1017" stroke="#d8b25a" stroke-width="1.5" opacity="0.9" />
						<text :x="item.x" :y="item.y + 3" text-anchor="middle" fill="#f4e2a8" font-size="13">✓</text>
						<text
							v-if="item.hex.site"
							:x="item.x"
							:y="item.y + 30"
							text-anchor="middle"
							fill="#cfc4a6"
							font-size="10"
							style="paint-order: stroke; stroke: #10121a; stroke-width: 3px">
							{{ item.hex.site.name }}
						</text>
					</g>
					<!-- 普通地形小图标 -->
					<g v-else>
						<circle :cx="item.x" :cy="item.y - 2" r="14" fill="#0c0e14" opacity="0.5" stroke="rgba(216,178,90,0.45)" stroke-width="1" />
						<text
							:x="item.x"
							:y="item.y + 3"
							text-anchor="middle"
							fill="#e9dcb8"
							font-size="13.5"
							font-weight="700">
							{{ item.cost >= 0 ? item.cost : "×" }}
						</text>
					</g>
				</template>

				<!-- 可移动 / 可战斗高亮 -->
				<polygon
					v-if="item.canMove || item.canFight"
					:points="points(item.x, item.y, 0.86)"
					fill="none"
					:stroke="item.canFight ? '#e27564' : '#f4e2a8'"
					stroke-width="2.2"
					stroke-dasharray="6 4"
					opacity="0.95" />
				<!-- 移动力消耗角标 -->
				<g v-if="item.adjacent && item.hex.id !== view.heroHex && (item.canMove || item.canFight)">
					<circle
						:cx="item.x + 38"
						:cy="item.y - 30"
						r="12"
						:fill="item.canFight ? '#7a2a22' : '#c79a3e'"
						stroke="#f4e2a8"
						stroke-width="1.6" />
					<text
						:x="item.x + 38"
						:y="item.y - 26"
						text-anchor="middle"
						fill="#fff6dc"
						font-size="12"
						font-weight="700">
						{{ item.canFight ? "战" : item.cost }}
					</text>
				</g>

				<!-- 英雄圆章 -->
				<g v-if="item.hex.id === view.heroHex" filter="url(#mkxHeroGlow)">
					<circle :cx="item.x" :cy="item.y - 2" r="27" fill="#11141c" stroke="#f4e2a8" stroke-width="3" />
					<image
						:href="heroPortrait"
						:x="item.x - 23"
						:y="item.y - 25"
						width="46"
						height="46"
						preserveAspectRatio="xMidYMin slice"
						clip-path="circle(23px at 23px 23px)" />
					<circle :cx="item.x" :cy="item.y - 2" r="23" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="1" />
				</g>
			</g>
			</g>
		</svg>
	</div>
</template>

<style scoped>
.mkx-hex {
	transition: filter 150ms ease;
}
.mkx-hex.is-move,
.mkx-hex.is-fight {
	cursor: pointer;
}
.mkx-hex.is-move:hover,
.mkx-hex.is-fight:hover {
	filter: brightness(1.18) drop-shadow(0 0 6px rgb(244 226 168 / 0.35));
}
.mkx-hex.is-hidden {
	filter: saturate(0.8);
}
.mkx-hex.is-city:not(.is-hidden) {
	filter: drop-shadow(0 0 10px rgb(244 226 168 / 0.35));
}
.mkx-ghost {
	filter: drop-shadow(0 0 8px rgb(244 226 168 / 0.25));
}
.mkx-ghost.is-active {
	cursor: pointer;
}
.mkx-ghost.is-active:hover {
	filter: drop-shadow(0 0 12px rgb(244 226 168 / 0.55)) brightness(1.12);
}
.mkx-map-svg {
	overflow: visible;
}
/* 相机平移平滑过渡：翻开新板块时只做顺滑平移，绝不改变缩放 */
.mkx-world {
	transition: transform 320ms cubic-bezier(0.22, 0.61, 0.36, 1);
	will-change: transform;
}
@media (prefers-reduced-motion: reduce) {
	.mkx-world {
		transition: none;
	}
}
</style>
