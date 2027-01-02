<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";
import { useMkRecord, type MkRecord } from "@/mk/data/record";
import { mkGame } from "@/mk/data/mkGame";
import { useMkGame } from "@/mk/game/store";
import MkIndex from "@/mk/mk-index.vue";
import { deleteRecordFlow } from "@/utils/recordActions";

const started = ref(false);
const route = useRoute();
const record = useMkRecord();
const game = useMkGame();
/** MkIndex 常驻实例：从介绍页进入时复位到设置页 */
const mkIndexRef = ref<InstanceType<typeof MkIndex> | null>(null);

const rows = computed(() => [...record.records].reverse());

function formatTime(ts: number) {
	const d = new Date(ts);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `mk-${item.id}-${item.time}`,
		time: item.time,
		deck: item.heroName,
		hero: item.heroName,
		opponent: item.outcome === "win" ? "传奇胜利" : "远征失败",
		win: item.outcome === "win",
		metric: item.fame,
		extraMetric: item.level,
		detail: `${item.outcome === "win" ? "传奇胜利" : "远征失败"} · 名望 ${item.fame} · Lv.${item.level} · ${item.rounds} 轮 · ${item.note}`,
		hasReplay: Boolean(item.replay?.length),
		onReplay: () => openReplay(item),
		onDelete: () => onDelete(item),
	})),
);

const archiveKpi4 = (items: ArchiveRow[]) =>
	String(items.reduce((max, r) => Math.max(max, r.metric ?? 0), 0));

function onDelete(item: MkRecord) {
	void deleteRecordFlow(
		record.records,
		item,
		"MK",
		`${item.heroName} · ${item.outcome === "win" ? "传奇胜利" : "远征失败"} · 名望 ${item.fame} · ${formatTime(item.time)}`,
	);
}

function start() {
	// 点「开始游戏」先进入设置页；存档在设置页里选择继续游戏或开新局
	mkIndexRef.value?.resetToSetup();
	started.value = true;
}

function exit() {
	started.value = false;
}

function openReplay(item: MkRecord) {
	if (!game.startReplay(item.replay ?? [])) return;
	started.value = true;
}

let replayHandled = false;
watch(
	() => record.records,
	(list) => {
		if (replayHandled) return;
		const key = typeof route.query.replay === "string" ? route.query.replay : "";
		if (!key) return;
		const item = list.find((row) => row.id === key || String(row.time) === key);
		if (!item?.replay?.length) return;
		replayHandled = true;
		openReplay(item);
	},
	{ immediate: true },
);
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 212 168 75" aria-hidden="true" />

		<div
			class="relative mx-auto flex w-full flex-col"
			:class="started ? 'h-dvh min-h-0' : 'min-h-dvh max-w-5xl px-4 py-3 sm:px-5'">
			<div
				v-if="!started"
				class="mb-2 flex items-center justify-start">
				<BackHome />
			</div>

			<main :class="started ? 'min-h-0 flex-1' : 'flex-1'">
				<GameIntro v-show="!started" :game="mkGame" @start="start">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按英雄汇总《MK》对局，支持逐步回放"
						kpi4-label="最高名望"
						:kpi4="archiveKpi4"
						group-label="英雄"
						hero-label="英雄"
						opponent-label="结果"
						metric-label="名望"
						extra-label="等级"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<section v-show="started" class="relative">
					<MkIndex ref="mkIndexRef" @exit="exit" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="mkGame.name"
			:markdown="mkGame.gameplay" />
	</div>
</template>
