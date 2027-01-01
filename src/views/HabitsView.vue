<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { habitGame, useHabits } from "@/habits/data/habitData";
import HabitsIndex from "@/habits/habits-index.vue";
import { useHabitsRecord } from "@/habits/data/gameRecord";
import { useCloudSave } from "@/cloud/store";
import { formatDateTime } from "@/utils/utils";
import { deleteRecordFlow } from "@/utils/recordActions";
import type { HabitsResultRecord } from "@/habits/modal/habitModal";

const archiveRows = computed<ArchiveRow[]>(() =>
	[...habitsRecord.result].reverse().map((item): ArchiveRow => {
		const skills = item.skills ?? [];
		return {
			key: `habit-${item.time}`,
			time: item.time,
			deck: "习惯对局",
			hero:
				item.result === "win"
					? "胜利"
					: item.result === "lose"
						? "失败"
						: "平局",
			opponent: skills.length
				? skills.map((s) => `${s.name} ${"I".repeat(s.level)}`).join(" · ")
				: "未选择技能",
			win:
				item.result === "win"
					? true
					: item.result === "lose"
						? false
						: null,
			metric: item.round,
			extraMetric: skills.length,
			detail: `第 ${item.round} 轮 · ${skills.map((s) => s.name).join("、") || "无技能"}`,
			hasReplay: Boolean(item.replay),
			onReplay: () => openReplay(item),
			onDelete: () =>
				void deleteRecordFlow(
					habitsRecord.result,
					item,
					"习惯",
					`${item.result === "win" ? "胜利" : "失败"} · ${formatDateTime(item.time)}`,
				),
		};
	}),
);
const archiveKpi4 = (rows: ArchiveRow[]) => {
	const withRound = rows.filter((r) => r.metric !== null);
	if (!withRound.length) return "0";
	return String(
		Math.round(
			(withRound.reduce((sum, r) => sum + (r.metric ?? 0), 0) /
				withRound.length) *
				10,
		) / 10,
	);
};

const started = ref(false);
const habitsRecord = useHabitsRecord();
const game = useHabits();
const cloud = useCloudSave();

// 进游戏前先拉一次云存档，记录列表才是最新的
void cloud.ready();

/* ---------- 回放 ---------- */
const replayMode = computed(() => game.replayMode);
const replayCollapsed = ref(false);
const replayCount = computed(() => game.replayFrames.length);
const replayIndex = computed(() => game.replayIndex);
const replayLabel = computed(() => {
	const next = game.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

/** 从记录进入回放 */
function openReplay(item: HabitsResultRecord) {
	if (!item.replay || !game.startReplay(item.replay)) return;
	replayCollapsed.value = false;
	started.value = true;
}

function closeReplay() {
	game.exitReplay();
	replayCollapsed.value = false;
	started.value = false;
}

const route = useRoute();
const router = useRouter();

// 从「我的」页面点回放进入：按记录时间定位并自动开始回放
onMounted(() => {
	const raw = route.query.replay;
	if (typeof raw !== "string" || !raw) return;
	const target = Number(raw);
	const item = habitsRecord.result.find((rec) => rec.time === target);
	if (item) void openReplay(item);
	void router.replace({ path: route.path });
});
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 52 211 153" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col px-5 py-3 sm:px-6"
			:class="started ? 'max-w-6xl' : 'max-w-5xl'">
			<div class="mb-2 flex items-center">
				<BackHome />
			</div>
			<main class="flex-1">
				<GameIntro
					v-if="!started"
					:game="habitGame"
					@start="started = true">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按结果汇总习惯对局，支持逐步回放与删除"
						kpi4-label="平均轮次"
						:kpi4="archiveKpi4"
						group-label="结果"
						hero-label="结果"
						opponent-label="选择技能"
						metric-label="使用轮次"
						extra-label="技能数"
						rank-label="最佳轮次" />
				</GameIntro>

				<section v-else class="relative">
					<HabitsIndex
						@exit="replayMode ? closeReplay() : (started = false)" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#34d399"
						@step="game.stepReplay($event)"
						@goto="game.showReplayFrame($event)"
						@collapse="replayCollapsed = true"
						@expand="replayCollapsed = false"
						@exit="closeReplay" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="habitGame.name"
			:markdown="habitGame.gameplay" />
	</div>
</template>
