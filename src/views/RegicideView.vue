<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import BattleLog from "@/regicide/component/BattleLog.vue";
import GameModal from "@/regicide/component/GameModal.vue";
import { regicideGame } from "@/regicide/data/regicideGame";
import {
	useRegicideRecord,
	type RegicideRecord,
} from "@/regicide/data/regicideRecord";
import RegicideIndex from "@/regicide/regicide-index.vue";
import { useRegicideGame } from "@/regicide/game/regicideStore";

const started = ref(false);
const resumable = ref(false);

const game = useRegicideGame();
const record = useRegicideRecord();

const logShow = ref(false);
const logRecord = ref<RegicideRecord | null>(null);

onMounted(() => {
	resumable.value = game.hasSave();
});

/** 有未完成的对局时，按钮改成「继续游戏」 */
const introGame = computed(() =>
	resumable.value
		? { ...regicideGame, cta: { label: "继续游戏" } }
		: regicideGame,
);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

const GRADE_META = {
	gold: { label: "金牌", color: "#fbbf24" },
	silver: { label: "银牌", color: "#cbd5e1" },
	bronze: { label: "铜牌", color: "#d97706" },
} as const;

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
	if (!(resumable.value && game.load())) game.newGame();
	started.value = true;
}

function exit() {
	started.value = false;
	resumable.value = game.hasSave();
}

function openLog(item: RegicideRecord) {
	if (!item.log?.length) return;
	logRecord.value = item;
	logShow.value = true;
}

const logSubtitle = computed(() => {
	const item = logRecord.value;
	if (!item) return "";
	const result = item.result === "won" ? "胜利" : "失败";
	return `${formatTime(item.time)} · ${result} · ${item.defeated}/12 · ${item.turns} 回合${
		item.result === "won" ? ` · ${GRADE_META[item.grade].label}` : ""
	}`;
});
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-violet-500/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="
				started ? 'max-w-[1180px]' : 'max-w-5xl px-4 py-3 sm:px-5'
			">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro
					v-if="!started"
					:game="introGame"
					@start="start">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p class="text-[calc(12px*var(--ui-fs))] text-white/35">
								最近 {{ rows.length }} 局 · 按时间倒序
							</p>
							<button
								v-if="rows.length"
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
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
									class="flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[calc(12.5px*var(--ui-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
									:class="
										item.log?.length
											? 'cursor-pointer border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
											: 'cursor-default border-white/[0.05] bg-white/[0.01]'
									"
									:disabled="!item.log?.length"
									:title="
										item.log?.length
											? '查看这一局的战报'
											: '这一局的战报已被清理'
									"
									@click="openLog(item)">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(11.5px*var(--ui-fs))] font-semibold"
										:class="
											item.result === 'won'
												? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
												: 'border-rose-400/30 bg-rose-500/10 text-rose-200'
										">
										{{ item.result === "won" ? "胜" : "负" }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 text-white/60 tabular-nums">
										{{ item.defeated }}/12
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										{{ item.turns }} 回合
									</span>
									<span
										v-if="item.result === 'won'"
										class="shrink-0 text-[calc(11.5px*var(--ui-fs))] font-medium"
										:style="{
											color: GRADE_META[item.grade].color,
										}">
										{{ GRADE_META[item.grade].label }}
									</span>
									<span
										class="ml-auto min-w-0 truncate text-[calc(11.5px*var(--ui-fs))] text-white/25">
										{{ item.boss }}
									</span>
									<span
										v-if="item.log?.length"
										class="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(11px*var(--ui-fs))] text-white/45">
										战报
									</span>
								</button>
							</li>
						</ul>

						<p
							v-else
							class="py-7 text-center text-[calc(12.5px*var(--ui-fs))] text-white/25">
							还没有对局记录，打完一局会出现在这里。
						</p>
					</div>
				</GameIntro>

				<section v-else class="relative">
					<RegicideIndex @exit="exit" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="regicideGame.name"
			:markdown="regicideGame.gameplay" />

		<GameModal
			v-model:show="logShow"
			title="对局战报"
			:subtitle="logSubtitle"
			max-width="560px">
			<BattleLog
				v-if="logRecord?.log?.length"
				class="max-h-[62vh]"
				:entries="logRecord.log" />
			<p v-else class="py-6 text-center text-[calc(13px*var(--ui-fs))] text-white/30">
				这一局的战报已被清理。
			</p>
		</GameModal>
	</div>
</template>
