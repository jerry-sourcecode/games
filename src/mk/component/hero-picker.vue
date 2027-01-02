<script setup lang="ts">
import { computed, ref } from "vue";
import { HEROES } from "@/mk/data/heroes";
import { cardOf } from "@/mk/data/cards";
import { CURRENT_SCENARIO } from "@/mk/data/scenarios";
import type { HeroDef } from "@/mk/data/types";

const emit = defineEmits<{ choose: [heroId: string] }>();

const scenario = CURRENT_SCENARIO;
const selectedId = ref(HEROES[0]!.id);
const selected = computed<HeroDef>(
	() => HEROES.find((h) => h.id === selectedId.value) ?? HEROES[0]!,
);
const specialName = computed(
	() => cardOf(selected.value.specialCards[0] ?? "")?.name ?? "—",
);

function choose(hero: HeroDef) {
	selectedId.value = hero.id;
}

function confirm() {
	emit("choose", selected.value.id);
}
</script>

<template>
	<div class="mkx-picker mk-theme relative min-h-full">
		<div class="mkx-picker-bg" aria-hidden="true" />
		<div class="relative mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
			<!-- 剧本横幅 -->
			<div class="text-center">
				<p class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.32em] text-[color:var(--mk-gold)]/80 uppercase">
					Mage Knight · Ultimate Edition
				</p>
				<div class="mkx-ribbon mt-1 text-[calc(22px*var(--ui-fs))] sm:text-[calc(28px*var(--ui-fs))]">
					{{ scenario.name }} · 选择英雄
				</div>
				<p class="mt-1.5 text-[calc(12px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
					剧本「{{ scenario.name }}」 · {{ scenario.tag }} · {{ scenario.rounds }} 轮 · {{ scenario.players }}
				</p>
			</div>

			<!-- 剧本信息 -->
			<section class="mkx-panel is-ornate mt-4 p-3 sm:p-4">
				<div class="flex flex-wrap items-center gap-2">
					<span class="mkx-pill">{{ scenario.tag }}</span>
					<h2 class="font-[family-name:var(--mk-serif)] text-[calc(17px*var(--ui-fs))] font-bold tracking-wide text-[color:var(--mk-gold-lit)]">
						{{ scenario.name }}
					</h2>
					<span class="text-[calc(11px*var(--ui-small-fs))] tracking-wide text-[color:var(--mk-dim)]">
						{{ scenario.enName }}
					</span>
					<span class="mkx-pill ml-auto">{{ scenario.lengthLabel }}</span>
				</div>
				<p class="mt-2 text-[calc(13px*var(--ui-fs))] leading-relaxed text-[color:var(--mk-text)]">
					<span class="text-[color:var(--mk-gold)]">目标：</span>{{ scenario.goal }}。
					<span class="text-[color:var(--mk-muted)]">{{ scenario.summary }}</span>
				</p>
				<ul class="mt-2.5 grid grid-cols-1 gap-x-5 gap-y-1 sm:grid-cols-2">
					<li
						v-for="(rule, i) in scenario.rules"
						:key="i"
						class="flex gap-1.5 text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
						<span class="text-[color:var(--mk-gold)]">◆</span>
						<span>{{ rule }}</span>
					</li>
				</ul>
			</section>

			<!-- 英雄列表 -->
			<h3 class="mkx-sec mt-5">选择你的魔法骑士</h3>
			<div class="mkx-picker-grid mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
				<button
					v-for="hero in HEROES"
					:key="hero.id"
					type="button"
					class="mkx-hero-card mkx-panel group relative flex min-w-0 flex-col p-2 text-left sm:p-2.5"
					:class="{ 'is-on': hero.id === selectedId }"
					@click="choose(hero)">
					<div class="flex min-w-0 items-center gap-2 sm:gap-2.5">
						<img
							:src="hero.portrait"
							:alt="hero.name"
							class="h-[74px] w-[52px] shrink-0 rounded border border-[color:var(--mk-line)] object-cover object-top sm:h-[88px] sm:w-[62px]" />
						<div class="flex min-w-0 flex-1 flex-col">
							<div class="flex items-center gap-1">
								<span class="truncate font-[family-name:var(--mk-serif)] text-[calc(14px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
									{{ hero.name }}
								</span>
							</div>
							<span class="truncate text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								{{ hero.title }}
							</span>
							<span class="mt-1 hidden truncate text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-dim)] sm:block">
								{{ hero.enName }}
							</span>
						</div>
					</div>
					<div class="mt-2 grid grid-cols-4 gap-1 text-center">
						<span class="mkx-hero-stat"><i>移</i>{{ hero.stats.move }}</span>
						<span class="mkx-hero-stat"><i>手</i>{{ hero.stats.hand }}</span>
						<span class="mkx-hero-stat"><i>甲</i>{{ hero.stats.armor }}</span>
						<span class="mkx-hero-stat is-life"><i>命</i>{{ hero.stats.life }}</span>
					</div>
				</button>
			</div>

			<!-- 选中英雄详情 -->
			<section class="mkx-panel is-ornate mt-4 p-3 sm:p-4">
				<div class="flex items-start gap-3">
					<img
						:src="selected.portrait"
						:alt="selected.name"
						class="h-[96px] w-[68px] shrink-0 rounded border border-[color:var(--mk-line)] object-cover object-top sm:h-[112px] sm:w-[80px]" />
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
							<h4 class="font-[family-name:var(--mk-serif)] text-[calc(16px*var(--ui-fs))] font-bold text-[color:var(--mk-gold-lit)]">
								{{ selected.name }}
							</h4>
							<span class="text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								{{ selected.enName }} · {{ selected.title }}
							</span>
							<span v-if="selected.expansion" class="mkx-pill">扩展</span>
						</div>
						<p class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{ selected.bio }}
						</p>
						<p class="mt-1.5 text-[calc(11.5px*var(--ui-small-fs))] text-[color:var(--mk-text)]">
							<span class="text-[color:var(--mk-gold)]">专属起始牌：</span>{{ specialName }}
							<span class="text-[color:var(--mk-dim)]"> · 生命 {{ selected.stats.life }} · 手牌 {{ selected.stats.hand }}</span>
						</p>
					</div>
				</div>
				<div class="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
					<div
						v-for="skill in selected.skills"
						:key="skill.id"
						class="mkx-panel-soft px-2.5 py-1.5">
						<p class="text-[calc(12px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
							{{ skill.name }}
							<span v-if="skill.only" class="ml-1 text-[calc(10px*var(--ui-small-fs))] font-normal text-[color:var(--mk-dim)]">
								（仅{{ skill.only === "day" ? "白昼" : "黑夜" }}）
							</span>
						</p>
						<p class="mt-0.5 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{ skill.desc }}
						</p>
					</div>
				</div>
				<div class="mt-3 flex items-center justify-between gap-3">
					<p class="hidden text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-dim)] sm:block">
						进入「{{ scenario.name }}」：{{ scenario.goal }}
					</p>
					<button type="button" class="mkx-btn is-gold mkx-go flex-1 px-6 py-2.5 sm:flex-none" @click="confirm">
						开始游戏 · {{ selected.name }} →
					</button>
				</div>
			</section>
		</div>
	</div>
</template>

<style scoped>
.mkx-picker {
	background: var(--mk-bg-0);
}
.mkx-picker-bg {
	position: absolute;
	inset: 0;
	background:
		radial-gradient(90% 60% at 50% 0%, rgb(216 178 90 / 0.14), transparent 60%),
		linear-gradient(180deg, rgb(7 9 13 / 0.82), rgb(7 9 13 / 0.96)),
		url("/mk/maps/map-08.jpg") center / cover no-repeat;
	pointer-events: none;
}
.mkx-hero-card {
	cursor: pointer;
	transition: border-color 150ms ease, box-shadow 150ms ease, transform 120ms ease;
}
.mkx-hero-card:hover {
	border-color: rgb(244 226 168 / 0.65);
	transform: translateY(-2px);
}
.mkx-hero-card.is-on {
	border-color: #f4e2a8;
	box-shadow:
		inset 0 1px 0 rgb(244 226 168 / 0.14),
		0 0 0 1px rgb(244 226 168 / 0.35),
		0 0 26px -8px rgb(216 178 90 / 0.75);
}
.mkx-hero-card.is-on::after {
	content: "已选";
	position: absolute;
	top: -1px;
	right: -1px;
	padding: 2px 7px;
	border-bottom-left-radius: 7px;
	background: linear-gradient(180deg, #f7e8b8, #d4ae5a);
	color: #22180a;
	font-size: 10px;
	font-weight: 700;
	letter-spacing: 0.08em;
}
.mkx-hero-stat {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 2px;
	border: 1px solid rgb(216 178 90 / 0.18);
	border-radius: 4px;
	background: rgb(9 11 17 / 0.55);
	padding: 1px 0;
	font-size: calc(11.5px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-text);
	font-variant-numeric: tabular-nums;
}
.mkx-hero-stat i {
	font-style: normal;
	font-weight: 400;
	font-size: calc(10px * var(--ui-small-fs));
	color: var(--mk-muted);
}
.mkx-hero-stat.is-life {
	color: #ffc9c0;
}
</style>
