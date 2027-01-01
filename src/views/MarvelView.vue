<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { MODULAR_SETS } from "@/marvel/data/cards";
import { marvelGame } from "@/marvel/data/marvelGame";
import { useMarvelRecord } from "@/marvel/data/record";
import type { MarvelRecord } from "@/marvel/game/snapshot";
import { useMarvelGame } from "@/marvel/game/store";
import MarvelIndex from "@/marvel/marvel-index.vue";
import { deleteRecordFlow } from "@/utils/recordActions";
import RecordArchive, {
	type ArchiveRow,
	type ArchiveDeck,
} from "@/components/RecordArchive.vue";

const started = ref(false);
const route = useRoute();
const game = useMarvelGame();
const record = useMarvelRecord();

const MODULAR_NAME: Record<string, string> = Object.fromEntries(
	MODULAR_SETS.map((m) => [m.id, m.name]),
);

/** 介绍页「游戏记录」：最近对局（最新在前） */
const recordRows = computed(() =>
	[...record.records].reverse().map((item) => ({
		...item,
		modularName: MODULAR_NAME[item.modular] ?? item.modular,
	})),
);

const MARVEL_DECKS: ArchiveDeck[] = [
	{ key: "标准模式", name: "标准模式" },
	{ key: "专家模式", name: "专家模式" },
];
const archiveRows = computed<ArchiveRow[]>(() =>
	recordRows.value.map((item) => ({
		key: `marvel-${item.id}`,
		time: item.time,
		deck: item.expert ? "专家模式" : "标准模式",
		hero: item.hero,
		opponent: item.villain,
		win: item.win,
		metric: item.rounds,
		extraMetric: null,
		detail: `${item.hero} vs ${item.villain} · ${item.modularName}${
			item.expert ? " · 专家" : ""
		}${item.reason ? ` · ${item.reason}` : ""}`,
		hasReplay: Boolean(item.replay),
		onReplay: () => openReplay(item),
		onDelete: () => onDelete(item),
	})),
);
const archiveKpi4 = (items: ArchiveRow[]) => {
	if (!items.length) return "0";
	return String(
		Math.round(
			(items.reduce((sum, r) => sum + (r.metric ?? 0), 0) / items.length) *
				10,
		) / 10,
	);
};

function pad2(value: number) {
	return String(value).padStart(2, "0");
}

function formatTime(ts: number) {
	const date = new Date(ts);
	return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
		date.getHours(),
	)}:${pad2(date.getMinutes())}`;
}

function start() {
	game.reset();
	started.value = true;
}

/** 从记录进入逐步回放 */
function openReplay(item: MarvelRecord) {
	if (!item.replay) return;
	if (!game.startReplay(item.replay)) return;
	started.value = true;
}

function onDelete(item: MarvelRecord) {
	void deleteRecordFlow(
		record.records,
		item,
		"漫威群英传",
		`${item.hero} vs ${item.villain} · ${formatTime(item.time)}`,
	);
}

function exit() {
	game.reset();
	started.value = false;
}

/** 从「我的」带 ?replay=<记录 id> 进入时直接回放那一局 */
let replayHandled = false;
watch(
	() => record.records,
	(list) => {
		if (replayHandled) return;
		const key =
			typeof route.query.replay === "string" ? route.query.replay : "";
		if (!key) return;
		const item = list.find(
			(row) => row.id === key || String(row.time) === key,
		);
		if (!item?.replay) return;
		replayHandled = true;
		openReplay(item);
	},
	{ immediate: true },
);
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div
			class="page-backdrop"
			style="--lamp: 226 60 60"
			aria-hidden="true" />

		<div
			class="relative mx-auto flex w-full flex-col"
			:class="
				started
					? 'h-dvh min-h-0 max-w-[1360px]'
					: 'min-h-dvh max-w-5xl px-4 py-3 sm:px-5'
			">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main :class="started ? 'min-h-0 flex-1' : 'flex-1'">
				<GameIntro v-show="!started" :game="marvelGame" @start="start">
					<RecordArchive
						:rows="archiveRows"
						:decks="MARVEL_DECKS"
						title="战绩档案"
						note="按模式与英雄汇总漫威群英传对局，支持逐步回放"
						kpi4-label="平均回合"
						:kpi4="archiveKpi4"
						group-label="英雄"
						hero-label="英雄"
						opponent-label="反派"
						metric-label="回合"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<section
					v-show="started"
					class="flex h-dvh flex-col overflow-hidden px-1 pt-3 pb-2 sm:px-3">
					<MarvelIndex @exit="exit" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="marvelGame.name"
			:pdfs="marvelGame.rulePdfs" />
	</div>
</template>
