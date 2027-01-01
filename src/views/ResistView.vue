<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { resistGame } from "@/resist/data/resistGame";
import {
	useResistRecord,
	type ResistRecord,
} from "@/resist/data/record";
import { SCENARIO_BY_ID } from "@/resist/data/scenarios";
import { useResistGame } from "@/resist/game/store";
import type { Outcome } from "@/resist/game/types";
import ResistIndex from "@/resist/resist-index.vue";
import { deleteRecordFlow } from "@/utils/recordActions";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";

const started = ref(false);
const route = useRoute();

const record = useResistRecord();
const game = useResistGame();

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `resist-${item.id}-${item.time}`,
		time: item.time,
		deck: MODE_META[item.mode] ?? item.mode,
		hero: item.scenarioId
			? SCENARIO_BY_ID[item.scenarioId]?.title ?? "剧本对局"
			: "标准对局",
		opponent: `${OUTCOME_META[item.outcome].text} · ${item.vp} 分`,
		win:
			item.outcome === "defeat"
				? false
				: item.outcome === "draw"
					? null
					: true,
		metric: item.vp,
		extraMetric: item.solved,
		detail: `${OUTCOME_META[item.outcome].text} · ${item.vp} 胜利点 · ${item.solved}/${
			item.totalMissions ?? 10
		} 任务 · ${item.rounds} 回合${item.note ? ` · ${item.note}` : ""}`,
		hasReplay: Boolean(item.replay),
		onReplay: () => openReplay(item),
		onDelete: () => onDelete(item),
	})),
);
const archiveKpi4 = (items: ArchiveRow[]) =>
	String(items.reduce((m, r) => Math.max(m, r.metric ?? 0), 0));

const OUTCOME_META: Record<Outcome, { short: string; text: string; cls: string }> = {
	epic: {
		short: "史",
		text: "史诗胜利",
		cls: "border-amber-300/50 bg-amber-300/15 text-amber-100",
	},
	major: {
		short: "重",
		text: "重大胜利",
		cls: "border-emerald-300/45 bg-emerald-400/12 text-emerald-100",
	},
	victory: {
		short: "胜",
		text: "胜利",
		cls: "border-emerald-300/35 bg-emerald-400/10 text-emerald-100/90",
	},
	minor: {
		short: "小",
		text: "小胜",
		cls: "border-sky-300/35 bg-sky-400/10 text-sky-100/85",
	},
	draw: {
		short: "平",
		text: "平局",
		cls: "border-white/20 bg-white/10 text-white/60",
	},
	"scenario-win": {
		short: "通",
		text: "达成剧本胜利",
		cls: "border-amber-300/50 bg-amber-300/15 text-amber-100",
	},
	defeat: {
		short: "败",
		text: "抵抗失败",
		cls: "border-rose-400/30 bg-rose-500/10 text-rose-200",
	},
};

const MODE_META: Record<string, string> = {
	standard: "标准",
	draft: "征召选秀",
	selfpick: "自选组牌",
};

function pad(value: number) {
	return String(value).padStart(2, "0");
}

function formatTime(ts: number) {
	const date = new Date(ts);
	return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
		date.getHours(),
	)}:${pad(date.getMinutes())}`;
}

function scenarioCode(item: ResistRecord): string {
	if (!item.scenarioId) return "";
	return SCENARIO_BY_ID[item.scenarioId]?.code ?? "";
}

function scenarioTitle(item: ResistRecord): string {
	if (!item.scenarioId) return "";
	return SCENARIO_BY_ID[item.scenarioId]?.title ?? "";
}

function onDelete(item: ResistRecord) {
	const outcome = OUTCOME_META[item.outcome].text;
	const scenario = item.scenarioId
		? ` · ${SCENARIO_BY_ID[item.scenarioId]?.code ?? ""}`
		: "";
	void deleteRecordFlow(
		record.records,
		item,
		"抵抗！",
		`${outcome}${scenario} · ${item.vp} 胜利点 · ${formatTime(item.time)}`,
	);
}

function start() {
	started.value = true;
}

function exit() {
	started.value = false;
}

/** 从记录列表进入回放 */
function openReplay(item: ResistRecord) {
	if (!item.replay) return;
	if (!game.startReplay(item.replay)) return;
	started.value = true;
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
		<div class="page-backdrop" style="--lamp: 224 112 90" aria-hidden="true" />

		<div
			class="relative mx-auto flex w-full flex-col"
			:class="
				started && game.stage === 'play'
					? 'h-dvh min-h-0 max-w-[1720px]'
					: started
						? 'min-h-dvh max-w-[1720px]'
						: 'min-h-dvh max-w-5xl px-4 py-3 sm:px-5'
			">
			<div
				v-if="!started || game.stage !== 'play'"
				class="mb-2 flex items-center justify-start"
				:class="started ? 'px-4 pt-3 sm:px-5' : ''">
				<BackHome />
			</div>

			<main
				:class="
					started && game.stage === 'play'
						? 'min-h-0 flex-1'
						: 'flex-1'
				">
				<GameIntro v-show="!started" :game="resistGame" @start="start">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按模式与剧本汇总抵抗！对局，支持逐步回放"
						kpi4-label="最高胜利点"
						:kpi4="archiveKpi4"
						group-label="剧本"
						hero-label="剧本"
						opponent-label="结果"
						metric-label="胜利点"
						extra-label="完成任务"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<section v-show="started" class="relative">
					<ResistIndex @exit="exit" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="resistGame.name"
			:markdown="resistGame.gameplay" />
	</div>
</template>
