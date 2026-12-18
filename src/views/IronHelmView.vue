<script setup lang="ts">
import { computed, ref } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { ironHelmGame } from "@/ironhelm/data/ironhelmGame";
import { useIronHelmRecord } from "@/ironhelm/data/record";
import IronHelmIndex from "@/ironhelm/ironhelm-index.vue";
import { useIronHelmGame } from "@/ironhelm/game/store";

const started = ref(false);
const playing = ref(false);

const game = useIronHelmGame();
const record = useIronHelmRecord();

/** 最新一局排在最前 */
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
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-amber-500/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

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
					v-if="!started"
					:game="ironHelmGame"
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
								<div
									class="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[calc(12.5px*var(--ui-fs))]">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(11.5px*var(--ui-fs))] font-semibold"
										:class="
											item.win
												? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
												: 'border-rose-400/30 bg-rose-500/10 text-rose-200'
										">
										{{ item.win ? "胜" : "负" }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 text-white/60 tabular-nums">
										{{ item.hero }}
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										第 {{ item.level }} 层 · {{ item.kills }} 杀
									</span>
									<span
										class="ml-auto shrink-0 font-semibold tabular-nums"
										:style="{ color: scoreTone(item.score) }">
										{{ item.score }} 分
									</span>
									<span
										class="min-w-0 max-w-[38%] shrink-0 truncate text-[calc(11.5px*var(--ui-fs))] text-white/25">
										{{ item.boss }}
									</span>
								</div>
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
					<IronHelmIndex @playing="playing = $event" @exit="exit" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="ironHelmGame.name"
			:markdown="ironHelmGame.gameplay" />
	</div>
</template>
