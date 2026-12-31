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
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="started ? 'max-w-[1360px]' : 'max-w-5xl px-4 py-3 sm:px-5'">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro v-show="!started" :game="marvelGame" @start="start">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p
								class="text-[calc(13px*var(--ui-small-fs))] text-bone/35">
								最近 {{ recordRows.length }} 局
							</p>
							<button
								v-if="recordRows.length"
								type="button"
								class="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-bone/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
								@click="record.clear()">
								清空记录
							</button>
						</div>

						<ul
							v-if="recordRows.length"
							class="mt-2.5 flex max-h-[320px] flex-col gap-1.5 overflow-y-auto pr-1">
							<li
								v-for="item in recordRows"
								:key="item.id"
								class="flex items-center gap-1.5">
								<div
									class="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[calc(14px*var(--ui-fs))]">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(12.5px*var(--ui-small-fs))] font-semibold"
										:class="
											item.win
												? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
												: 'border-rose-400/30 bg-rose-500/10 text-rose-200'
										">
										{{ item.win ? "胜" : "负" }}
									</span>
									<span
										class="shrink-0 text-bone/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span class="min-w-0 truncate text-bone/70">
										{{ item.hero }}
										<span class="mx-1 text-bone/30"
											>vs</span
										>
										{{ item.villain }}
									</span>
									<span
										class="hidden shrink-0 text-bone/30 sm:inline">
										第 {{ item.rounds }} 回合
									</span>
									<span
										v-if="item.modularName"
										class="hidden shrink-0 text-bone/30 md:inline">
										{{ item.modularName
										}}{{ item.expert ? " · 专家" : "" }}
									</span>
								</div>
								<button
									type="button"
									class="shrink-0 rounded-lg border px-2 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
									:class="
										item.replay
											? 'cursor-pointer border-brass-300/40 bg-brass-300/[0.10] text-brass-100 hover:bg-brass-300/20'
											: 'cursor-not-allowed border-white/10 bg-white/[0.02] text-bone/25'
									"
									:disabled="!item.replay"
									:title="
										item.replay
											? '逐步回放这一局'
											: '结算时未保存回放'
									"
									@click="openReplay(item)">
									回放
								</button>
								<button
									type="button"
									class="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-bone/40 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
									title="删除回放或这条记录"
									@click="onDelete(item)">
									删除
								</button>
							</li>
						</ul>

						<p
							v-else
							class="py-7 text-center text-[calc(14px*var(--ui-fs))] text-bone/25">
							还没有对局记录，打完一局会出现在这里（结算时可保存回放）。
						</p>
					</div>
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
