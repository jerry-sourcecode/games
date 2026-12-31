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

const started = ref(false);
const route = useRoute();

const record = useResistRecord();
const game = useResistGame();

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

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
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="started ? 'max-w-[1720px]' : 'max-w-5xl px-4 py-3 sm:px-5'">
			<div
				v-if="!started || game.stage !== 'play'"
				class="mb-2 flex items-center justify-start"
				:class="started ? 'px-4 pt-3 sm:px-5' : ''">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro v-show="!started" :game="resistGame" @start="start">
					<div class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p class="text-[calc(12px*var(--ui-small-fs))] text-white/35">
								最近 {{ rows.length }} 局 · 按时间倒序
							</p>
							<button
								v-if="rows.length"
								type="button"
								class="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="record.clear()">
								清空记录
							</button>
						</div>

						<ul
							v-if="rows.length"
							class="mt-2 flex max-h-[300px] flex-col gap-1 overflow-y-auto pr-1">
							<li
								v-for="item in rows"
								:key="item.id"
								class="flex items-center gap-1">
								<div
									class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[calc(12px*var(--ui-small-fs))]"
									:title="`${item.label}${item.note ? `\n${item.note}` : ''}`">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(11px*var(--ui-small-fs))] font-semibold"
										:class="OUTCOME_META[item.outcome].cls">
										{{ OUTCOME_META[item.outcome].short }}
									</span>
									<span class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span class="shrink-0 font-medium text-white/75">
										{{ OUTCOME_META[item.outcome].text }}
									</span>
									<span
										v-if="item.scenarioId"
										class="shrink-0 rounded-md border border-[#f1a66a]/35 bg-[#f1a66a]/10 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-[#ffd9b8]/85"
										:title="scenarioTitle(item)">
										{{ scenarioCode(item) }}
									</span>
									<span class="shrink-0 text-[#ffd9b8]/80 tabular-nums">
										{{ item.vp }} 分
									</span>
									<span class="shrink-0 text-white/40 tabular-nums">
										{{ item.solved }}/{{ item.totalMissions ?? 10 }} 任务
									</span>
									<span
										v-if="item.failed"
										class="shrink-0 text-rose-200/70 tabular-nums">
										失败 {{ item.failed }}/2
									</span>
									<span
										v-if="item.civilians"
										class="shrink-0 text-rose-200/60 tabular-nums">
										平民 {{ item.civilians }}/5
									</span>
									<span class="shrink-0 text-white/30 tabular-nums">
										{{ item.rounds }} 回合
									</span>
									<span
										class="ml-auto shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-white/40">
										{{ MODE_META[item.mode] ?? item.mode }}
									</span>
								</div>
								<button
									v-if="item.replay"
									type="button"
									class="shrink-0 cursor-pointer rounded-lg border border-[#f1a66a]/40 bg-[#f1a66a]/10 px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-[#ffe3c8] transition-colors hover:border-[#f1a66a]/70 hover:bg-[#f1a66a]/20 focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/60 focus-visible:outline-none"
									title="查看这局的逐帧回放"
									@click="openReplay(item)">
									回放
								</button>
								<button
									type="button"
									class="shrink-0 cursor-pointer rounded-lg border border-white/10 px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-bone/40 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
									title="删除这条记录"
									@click="onDelete(item)">
									删除
								</button>
							</li>
						</ul>

						<p
							v-else
							class="py-7 text-center text-[calc(12.5px*var(--ui-small-fs))] text-white/25">
							还没有对局记录，打完一局会出现在这里。
						</p>
					</div>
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
