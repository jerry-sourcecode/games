<script setup lang="ts">
import { computed, ref } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import MintLog from "@/mintworks/component/MintLog.vue";
import MintModal from "@/mintworks/component/MintModal.vue";
import { mintworksGame } from "@/mintworks/data/mintworksGame";
import {
	useMintRecord,
	type MintRecord,
} from "@/mintworks/data/record";
import { useMintGame } from "@/mintworks/game/store";
import MintWorksIndex from "@/mintworks/mintworks-index.vue";

const started = ref(false);

const game = useMintGame();
const record = useMintRecord();

const logShow = ref(false);
const logRecord = ref<MintRecord | null>(null);

const rows = computed(() => [...record.records].reverse());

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
	game.resetToSetup();
	started.value = true;
}

function exit() {
	started.value = false;
}

function openLog(item: MintRecord) {
	if (!item.log?.length) return;
	logRecord.value = item;
	logShow.value = true;
}

const logSubtitle = computed(() => {
	const item = logRecord.value;
	if (!item) return "";
	const result =
		item.result === "win"
			? "胜利"
			: item.result === "lose"
				? "失败"
				: "平局";
	return `${formatTime(item.time)} · ${result} · ${item.playerScore}—${item.aiScore} · ${item.rounds} 轮 · ${item.reason}`;
});

const RESULT_META = {
	win: { label: "胜", className: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200" },
	lose: { label: "负", className: "border-rose-400/30 bg-rose-500/10 text-rose-200" },
	draw: { label: "平", className: "border-white/20 bg-white/10 text-white/55" },
} as const;
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-emerald-500/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="started ? 'max-w-[1280px]' : 'max-w-5xl px-4 py-3 sm:px-5'">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro v-if="!started" :game="mintworksGame" @start="start">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p
								class="text-[calc(13.5px*var(--ui-fs))] text-white/35">
								最近 {{ rows.length }} 局 · 按时间倒序
							</p>
							<button
								v-if="rows.length"
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13.5px*var(--ui-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="record.clear()">
								清空记录
							</button>
						</div>

						<ul
							v-if="rows.length"
							class="mt-2 flex max-h-[268px] flex-col gap-1 overflow-y-auto pr-1">
							<li v-for="item in rows" :key="item.id">
								<button
									type="button"
									class="flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[calc(14px*var(--ui-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
									:class="
										item.log?.length
											? 'cursor-pointer border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
											: 'cursor-default border-white/[0.05] bg-white/[0.01]'
									"
									:disabled="!item.log?.length"
									:title="
										item.log?.length
											? '查看这一局的行动记录'
											: '这一局的记录已被清理'
									"
									@click="openLog(item)">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(13px*var(--ui-fs))] font-semibold"
										:class="RESULT_META[item.result].className">
										{{ RESULT_META[item.result].label }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 text-white/60 tabular-nums">
										{{ item.playerScore }}—{{ item.aiScore }}
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										{{ item.rounds }} 轮
									</span>
									<span
										class="ml-auto min-w-0 truncate text-[calc(13px*var(--ui-fs))] text-white/25">
										{{ item.aiName }}
									</span>
									<span
										v-if="item.log?.length"
										class="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-white/45">
										记录
									</span>
								</button>
							</li>
						</ul>

						<p
							v-else
							class="py-7 text-center text-[calc(14px*var(--ui-fs))] text-white/25">
							还没有对局记录，打完一局会出现在这里。
						</p>
					</div>
				</GameIntro>

				<section v-else class="relative">
					<MintWorksIndex @exit="exit" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="mintworksGame.name"
			:markdown="mintworksGame.gameplay" />

		<MintModal
			v-model:show="logShow"
			title="对局记录"
			:subtitle="logSubtitle"
			max-width="560px">
			<MintLog
				v-if="logRecord?.log?.length"
				class="max-h-[62vh]"
				:entries="logRecord.log" />
			<p
				v-else
				class="py-6 text-center text-[calc(14.5px*var(--ui-fs))] text-white/30">
				这一局的记录已被清理。
			</p>
		</MintModal>
	</div>
</template>
