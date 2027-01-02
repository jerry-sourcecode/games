<script setup lang="ts">
import { computed } from "vue";
import { isDieDepleted, useMkGame } from "@/mk/game/store";
import type { ManaDieFace } from "@/mk/data/types";

const game = useMkGame();
const view = computed(() => game.visible);

const DIE_COLOR: Record<ManaDieFace, string> = {
	red: "#cf5a4e",
	blue: "#5b93dc",
	green: "#57a866",
	white: "#ddd6c0",
	gold: "#e3be6b",
	black: "#4a4f5e",
};
const DIE_LABEL: Record<ManaDieFace, string> = {
	red: "红", blue: "蓝", green: "绿", white: "白", gold: "金", black: "黑",
};

function depleted(face: ManaDieFace): boolean {
	return isDieDepleted(face, view.value.timeOfDay);
}

const blocked = computed(
	() =>
		game.replayMode ||
		view.value.phase !== "play" ||
		!!game.pendingChoice ||
		!!view.value.pendingPick ||
		(view.value.tacticOffer?.length ?? 0) > 0 ||
		!!view.value.dummyShowcase,
);
const takeLimit = computed(() => 1 + (view.value.extraSourceTake ?? 0));
const sourceExhausted = computed(
	() => (view.value.sourceTakes ?? 0) >= takeLimit.value,
);
const canTake = computed(() => !blocked.value && !sourceExhausted.value);

function dieTitle(face: ManaDieFace): string {
	if (depleted(face)) {
		return `${DIE_LABEL[face]}骰子已枯竭（${view.value.timeOfDay === "day" ? "白昼黑色" : "黑夜金色"}不可用）`;
	}
	const wild = face === "gold" || face === "black";
	return `取用${DIE_LABEL[face]}骰子：获得 1 点${wild ? "万能" : DIE_LABEL[face]}魔力（每回合 1 颗，魔力汲取可 +1）`;
}
</script>

<template>
	<div class="mkx-source">
		<div class="flex items-center justify-between gap-2">
			<span class="mkx-source-k">魔力源</span>
			<span class="mkx-source-hint">{{
				sourceExhausted
					? "本回合已取完"
					: `可取 ${Math.max(0, takeLimit - (view.sourceTakes ?? 0))} 颗`
			}}</span>
		</div>
		<div class="mt-1 grid grid-cols-3 gap-1">
			<button
				v-for="die in view.manaSource ?? []"
				:key="die.id"
				type="button"
				class="mkx-die"
				:class="{
					'is-depleted': depleted(die.face),
					'is-wild': die.face === 'gold' || die.face === 'black',
					'is-used': sourceExhausted,
				}"
				:style="{ '--dc': DIE_COLOR[die.face] }"
				:disabled="!canTake || depleted(die.face)"
				:title="dieTitle(die.face)"
				@click="game.takeSourceDie(die.id)">
				<span class="mkx-die-face">{{ DIE_LABEL[die.face] }}</span>
				<span v-if="depleted(die.face)" class="mkx-die-k"
					>枯竭</span
				>
			</button>
			<span
				v-if="!(view.manaSource ?? []).length"
				class="col-span-3 py-1 text-center text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-dim)]">
				本轮尚未翻开魔力源
			</span>
		</div>
	</div>
</template>

<style scoped>
.mkx-source {
	border: 1px solid rgb(216 178 90 / 0.16);
	border-radius: 6px;
	background: rgb(9 11 17 / 0.5);
	padding: 4px 5px 5px;
}
.mkx-source-k {
	font-size: calc(10.5px * var(--ui-small-fs));
	font-weight: 600;
	color: var(--mk-gold);
	line-height: 1.2;
}
.mkx-source-hint {
	font-size: calc(9.5px * var(--ui-small-fs));
	color: var(--mk-dim);
	line-height: 1.2;
}
.mkx-die {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 1px;
	border: 1px solid color-mix(in srgb, var(--dc) 65%, transparent);
	border-radius: 6px;
	background: linear-gradient(
		180deg,
		color-mix(in srgb, var(--dc) 26%, #12151f),
		rgb(9 11 17 / 0.92)
	);
	padding: 4px 0 3px;
	cursor: pointer;
	transition:
		border-color 140ms ease,
		box-shadow 140ms ease,
		transform 140ms ease;
}
.mkx-die:hover:not(:disabled) {
	border-color: var(--dc);
	box-shadow: 0 0 14px -4px var(--dc);
	transform: translateY(-1px);
}
.mkx-die:disabled {
	cursor: not-allowed;
}
.mkx-die.is-used:not(.is-depleted) {
	opacity: 0.55;
}
.mkx-die.is-depleted {
	opacity: 0.4;
	filter: grayscale(0.85);
}
.mkx-die-face {
	display: grid;
	place-items: center;
	width: 19px;
	height: 19px;
	border-radius: 5px;
	background: var(--dc);
	color: #10131b;
	font-size: calc(11px * var(--ui-small-fs));
	font-weight: 800;
	line-height: 1;
	box-shadow: 0 1px 0 rgb(255 255 255 / 0.25) inset;
}
.mkx-die.is-wild .mkx-die-face {
	border-radius: 999px;
}
.mkx-die-k {
	font-size: calc(9px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.15;
}
</style>
