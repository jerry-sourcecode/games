<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { ironHelmGame } from "@/ironhelm/data/ironhelmGame";
import { useIronHelmRecord } from "@/ironhelm/data/record";
import type { RecordItem } from "@/ironhelm/game/types";
import IronHelmIndex from "@/ironhelm/ironhelm-index.vue";
import { useIronHelmGame } from "@/ironhelm/game/store";
import { deleteRecordFlow } from "@/utils/recordActions";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";

const started = ref(false);
const playing = ref(false);

const game = useIronHelmGame();
const record = useIronHelmRecord();

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `iron-${item.id}-${item.time}`,
		time: item.time,
		deck: "铁盔",
		hero: item.hero,
		opponent: item.boss,
		win: item.win,
		metric: item.score,
		extraMetric: item.kills,
		detail: `等级 ${item.level} · ${item.turns} 回合 · ${item.score} 分 · ${item.kills} 杀`,
		rank: item.level,
		hasReplay: Boolean(item.replayV2),
		onReplay: () => openReplay(item),
		onDelete: () => onDelete(item),
	})),
);
const archiveKpi4 = (items: ArchiveRow[]) =>
	String(items.reduce((m, r) => Math.max(m, r.metric ?? 0), 0));

/* ---------- 回放 ---------- */

/** 直接读 store 的 replayMode 作为唯一真相源，避免两份状态不同步 */
const replayMode = computed(() => game.replayMode);
const replayCollapsed = ref(false);
const replayCount = computed(() => game.replayFrames.length);
const replayIndex = computed(() => game.replayIndex);
const replayLabel = computed(() => {
	const next = game.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

/** 从记录进入回放（重建是异步的：内部要跑完掷骰/战斗/剧情流程） */
async function openReplay(item: RecordItem) {
	if (!item.replayV2) return;
	const ok = await game.rebuildReplay(item.replayV2);
	if (!ok) return;
	replayCollapsed.value = false;
	started.value = true;
}

function onDelete(item: RecordItem) {
	void deleteRecordFlow(
		record.records,
		item,
		"铁盔",
		`${item.hero} 对阵 ${item.boss} · ${formatTime(item.time)}`,
	);
}

function replayStep(delta: number) {
	game.showReplayFrame(replayIndex.value + delta);
}

function replayGoto(index: number) {
	game.showReplayFrame(index);
}

function closeReplay() {
	game.exitReplay();
	replayCollapsed.value = false;
	playing.value = false;
	started.value = false;
}

const route = useRoute();
const router = useRouter();

// 从「我的」页面点回放进入：按记录时间定位并自动开始回放
onMounted(() => {
	const raw = route.query.replay;
	if (typeof raw !== "string" || !raw) return;
	const target = Number(raw);
	const item = record.records.find((rec) => rec.time === target);
	if (item) void openReplay(item);
	void router.replace({ path: route.path });
});

function pad(value: number) {
	return String(value).padStart(2, "0");
}

function formatTime(ts: number) {
	const date = new Date(ts);
	return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
		date.getHours(),
	)}:${pad(date.getMinutes())}`;
}

function start() {
	// 点「开始游戏」先进入选人/设置页；存档在设置页里选择继续
	game.backToSetup();
	started.value = true;
}

function exit() {
	started.value = false;
}

/** 结算分数用色区分档位 */
function scoreTone(score: number) {
	if (score >= 60) return "#fbbf24";
	if (score >= 35) return "#cbd5e1";
	if (score > 0) return "#d97706";
	return "rgb(255 255 255 / 0.3)";
}
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 245 158 11" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="
				playing ? 'max-w-[1320px]' : started ? 'max-w-[1180px]' : 'max-w-5xl px-4 py-3 sm:px-5'
			">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro
					v-show="!started"
					:game="ironHelmGame"
					@start="start">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按英雄汇总铁盔冒险，支持逐步回放与删除"
						kpi4-label="最高得分"
						:kpi4="archiveKpi4"
						group-label="英雄"
						hero-label="英雄"
						opponent-label="头目"
						metric-label="得分"
						extra-label="击败"
						rank-label="最高通关层级"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<section
					v-show="started"
					class="relative"
					:class="replayMode ? 'cursor-not-allowed' : ''">
					<IronHelmIndex
						:replay-mode="replayMode"
						@playing="playing = $event"
						@exit="replayMode ? closeReplay() : exit()" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#f59e0b"
						@step="replayStep"
						@goto="replayGoto"
						@collapse="replayCollapsed = true"
						@expand="replayCollapsed = false"
						@exit="closeReplay" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="ironHelmGame.name"
			:markdown="ironHelmGame.gameplay" />
	</div>
</template>
