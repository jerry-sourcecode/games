<script setup lang="ts">
import {
	computed,
	h,
	onBeforeUnmount,
	onMounted,
	ref,
	shallowRef,
	useTemplateRef,
	watch,
} from "vue";
import { useRouter } from "vue-router";
import gsap from "gsap";
import { marked } from "marked";
import DOMPurify from "dompurify";
import type { GameDetail, GameFact, GameplaySection } from "@/types/game";

const props = defineProps<{ game: GameDetail }>();
const emit = defineEmits<{ start: [] }>();

const router = useRouter();

const rootRef = useTemplateRef<HTMLElement>("rootRef");
const setX = shallowRef<(value: number) => void>();
const setY = shallowRef<(value: number) => void>();

const tabs = [
	{ id: "gameplay", label: "游戏玩法" },
	{ id: "author", label: "关于作者" },
	{ id: "record", label: "游戏记录" },
] as const;

type TabId = (typeof tabs)[number]["id"];

const activeTab = ref<TabId>("gameplay");

const accent = computed(() => props.game.accent ?? "#34D399");
const accentGlow = computed(() => `${accent.value}24`);
const accentLine = computed(() => `${accent.value}3d`);
const accentTint = computed(() => `${accent.value}1a`);

const facts = computed<GameFact[]>(() => [
	{ label: "时长", value: props.game.duration },
	{ label: "人数", value: props.game.players },
	{ label: "适合年龄", value: props.game.age },
	{ label: "版本", value: props.game.version },
	{ label: "分类", value: props.game.category },
]);

const gameplaySections = computed<GameplaySection[]>(
	() => props.game.gameplaySections ?? [],
);

/** 分组模式：一级是分组（基础 / 冒险扩展 / 补充扩展 / 粉丝扩展），组内再切子 Tab */
const isGrouped = computed(() =>
	gameplaySections.value.some((section) => Boolean(section.children?.length)),
);

const activeSection = ref(gameplaySections.value[0]?.id ?? "");

const activeGroupId = ref(gameplaySections.value[0]?.id ?? "");
const activeChildByGroup = ref<Record<string, string>>({});

const activeGroup = computed(
	() =>
		gameplaySections.value.find((section) => section.id === activeGroupId.value) ??
		gameplaySections.value[0],
);

const activeChildren = computed<GameplaySection[]>(
	() => activeGroup.value?.children ?? [],
);

const activeChild = computed<GameplaySection | null>(() => {
	const children = activeChildren.value;
	if (!children.length) return null;
	const saved = activeChildByGroup.value[activeGroup.value?.id ?? ""];
	return children.find((child) => child.id === saved) ?? children[0] ?? null;
});

watch(gameplaySections, (list) => {
	if (!list.some((section) => section.id === activeGroupId.value))
		activeGroupId.value = list[0]?.id ?? "";
	if (!list.some((section) => section.id === activeSection.value))
		activeSection.value = list[0]?.id ?? "";
});

function selectGroup(id: string) {
	activeGroupId.value = id;
}

function selectChild(groupId: string, childId: string) {
	activeChildByGroup.value = { ...activeChildByGroup.value, [groupId]: childId };
}

const activeMarkdown = computed(() => {
	if (isGrouped.value) {
		const group = activeGroup.value;
		if (!group) return props.game.gameplay;
		if (activeChildren.value.length)
			return activeChild.value?.markdown ?? "";
		return group.markdown ?? props.game.gameplay;
	}
	return (
		gameplaySections.value.find((section) => section.id === activeSection.value)
			?.markdown ?? props.game.gameplay
	);
});

const renderMarkdown = (text: string) =>
	DOMPurify.sanitize(marked.parse(text, { async: false, gfm: true, breaks: true }));

const gameplayHtml = computed(() => renderMarkdown(activeMarkdown.value));

const authorInitial = computed(
	() =>
		props.game.author?.name
			.trim()
			.replace(/^[^\p{L}\p{N}]+/u, "")
			.charAt(0) || "",
);

const hasAuthor = computed(() => Boolean(props.game.author));

const handleStart = () => {
	const to = props.game.cta?.to;
	if (to) router.push(to);
	else emit("start");
};

const spotlightStyle = computed(() => ({
	background: `radial-gradient(460px circle at var(--mx) var(--my), ${accentGlow.value}, transparent 68%)`,
}));

const handleMove = (e: PointerEvent) => {
	const el = rootRef.value;
	if (!el) return;
	const rect = el.getBoundingClientRect();
	setX.value?.(e.clientX - rect.left);
	setY.value?.(e.clientY - rect.top);
};

let observer: IntersectionObserver | undefined;

onMounted(() => {
	const el = rootRef.value;
	if (!el) return;

	setX.value = gsap.quickSetter(el, "--mx", "px") as (value: number) => void;
	setY.value = gsap.quickSetter(el, "--my", "px") as (value: number) => void;
	setX.value(el.clientWidth / 2);
	setY.value(el.clientHeight / 3);

	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

	observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				observer?.unobserve(entry.target);
				const target = entry.target as HTMLElement;
				gsap.to(target, {
					opacity: 1,
					y: 0,
					duration: 0.6,
					ease: "power3.out",
					delay: Number(target.dataset.revealIndex ?? 0) * 0.05,
				});
			}
		},
		{ rootMargin: "0px 0px -8% 0px" },
	);

	el.querySelectorAll<HTMLElement>("[data-reveal]").forEach((item) =>
		observer?.observe(item),
	);
});

onBeforeUnmount(() => {
	observer?.disconnect();
	observer = undefined;
});
</script>

<template>
	<section
		ref="rootRef"
		class="game-intro relative overflow-hidden rounded-[28px] border border-line bg-ink-900/70 p-5 backdrop-blur-sm sm:p-8 lg:p-10"
		:style="{ '--accent': accent }"
		@pointermove="handleMove">
		<!-- 顶部强调线 -->
		<div
			class="pointer-events-none absolute inset-x-0 top-0 h-px"
			:style="{
				background: `linear-gradient(90deg, transparent, ${accent}99 16%, ${accent}2e 58%, transparent)`,
			}" />
		<!-- 鼠标跟随光斑 -->
		<div
			class="pointer-events-none absolute inset-0 z-0 transition-opacity duration-500"
			:style="spotlightStyle" />
		<span
			class="eyebrow pointer-events-none absolute top-6 right-7 hidden text-bone/20 sm:block"
			aria-hidden="true">
			Rulebook · v{{ game.version }}
		</span>

		<div
			class="relative z-10 grid gap-8 lg:grid-cols-[272px_minmax(0,1fr)] lg:gap-11">
			<!-- 封面：像一盒实体桌游 -->
			<div
				data-reveal
				class="mx-auto w-full max-w-[272px] lg:mx-0">
				<div
					class="relative rounded-[24px] border border-line bg-white/[0.03] p-2"
					:style="{ boxShadow: `0 36px 80px -50px ${accent}` }">
					<div
						class="relative overflow-hidden rounded-[17px]"
						:style="{ background: game.gradient }">
						<img
							:src="game.cover"
							:alt="game.name"
							class="block aspect-[4/5] w-full object-cover" />
						<span
							v-if="game.status"
							class="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-2.5 py-1 font-mono text-[10.5px] tracking-[0.12em] text-bone/80 backdrop-blur">
							<span
								class="h-1 w-1 rounded-full"
								:style="{ background: accent }" />
							{{ game.status }}
						</span>
					</div>
				</div>
				<div
					class="eyebrow mt-3 flex items-center justify-between px-1 text-bone/30">
					<span>Box Art</span>
					<span class="tabular-nums">{{ game.version }}</span>
				</div>
			</div>

			<div class="min-w-0">
				<p
					data-reveal
					data-reveal-index="1"
					class="eyebrow flex items-center gap-2.5"
					:style="{ color: accent }">
					<span
						class="h-px w-6"
						:style="{ background: accent }"
						aria-hidden="true" />
					{{ game.category }}
				</p>

				<h1
					data-reveal
					data-reveal-index="2"
					class="font-display mt-3 text-[2rem] leading-[1.12] font-semibold tracking-[-0.025em] text-bone sm:text-[2.55rem]">
					{{ game.name }}
				</h1>

				<p
					data-reveal
					data-reveal-index="3"
					class="mt-3.5 max-w-xl text-[calc(14.5px*var(--ui-fs))] leading-7 text-bone/50">
					{{ game.tagline }}
				</p>

				<dl
					data-reveal
					data-reveal-index="4"
					class="mt-6 grid grid-cols-2 border-y border-line sm:grid-cols-5">
					<div
						v-for="(fact, i) in facts"
						:key="fact.label"
						class="min-w-0 border-line px-0 py-3 sm:px-4 sm:first:pl-0 sm:last:pr-0"
						:class="[
							i >= 2 ? 'max-sm:border-t' : '',
							i > 0 ? 'sm:border-l' : '',
						]">
						<dt
							class="truncate text-[calc(10.5px*var(--ui-fs))] tracking-[0.14em] text-bone/35">
							{{ fact.label }}
						</dt>
						<dd
							class="mt-1.5 truncate text-[calc(13.5px*var(--ui-fs))] font-medium text-bone/90">
							{{ fact.value }}
						</dd>
					</div>
				</dl>

				<div
					v-if="game.tags?.length"
					data-reveal
					data-reveal-index="5"
					class="mt-4 flex flex-wrap gap-2">
					<span
						v-for="tag in game.tags"
						:key="tag"
						class="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-2.5 py-1 text-[calc(11.5px*var(--ui-fs))] leading-4 text-bone/60">
						<span
							class="h-1 w-1 rounded-full"
							:style="{ background: accent }"
							aria-hidden="true" />
						{{ tag }}
					</span>
				</div>

				<div
					data-reveal
					data-reveal-index="6"
					class="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
					<button
						type="button"
						class="press group inline-flex cursor-pointer items-center gap-2.5 rounded-full px-6 py-3 text-[calc(14px*var(--ui-fs))] font-semibold text-[#14110a] focus-visible:ring-2 focus-visible:ring-brass-200 focus-visible:outline-none"
						:style="{
							background: accent,
							boxShadow: `0 18px 42px -20px ${accent}, inset 0 1px 0 rgba(255,255,255,0.35)`,
						}"
						@click="handleStart">
						<svg
							viewBox="0 0 24 24"
							class="h-3.5 w-3.5"
							fill="currentColor"
							aria-hidden="true">
							<path d="M7 4.5v15l12-7.5z" />
						</svg>
						{{ game.cta?.label ?? "开始游戏" }}
						<span
							aria-hidden="true"
							class="transition-transform duration-300 group-hover:translate-x-0.5">
							→
						</span>
					</button>
					<span
						v-if="game.status"
						class="eyebrow text-bone/30">
						v{{ game.version }} · {{ game.status }}
					</span>
				</div>
			</div>
		</div>

		<div class="relative z-10 mt-9 border-t border-line pt-5">
			<div
				class="-mb-px flex gap-6 overflow-x-auto"
				role="tablist"
				aria-label="游戏信息">
				<button
					v-for="tab in tabs"
					:key="tab.id"
					type="button"
					role="tab"
					:aria-selected="activeTab === tab.id"
					:aria-controls="`panel-${tab.id}`"
					:id="`tab-${tab.id}`"
					class="press shrink-0 cursor-pointer border-b-2 pb-2.5 text-[calc(13.5px*var(--ui-fs))] font-medium tracking-[0.01em] transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
					:class="
						activeTab === tab.id
							? 'text-bone'
							: 'border-transparent text-bone/40 hover:text-bone/75'
					"
					:style="
						activeTab === tab.id
							? { borderColor: accent }
							: undefined
					"
					@click="activeTab = tab.id">
					{{ tab.label }}
				</button>
			</div>

			<div
				v-if="activeTab === 'gameplay'"
				id="panel-gameplay"
				role="tabpanel"
				aria-labelledby="tab-gameplay"
				class="mt-5">
				<!-- 分组模式：一级分组（基础 / 冒险扩展 / 补充扩展 / 粉丝扩展） -->
				<div
					v-if="isGrouped"
					class="-mb-px flex w-fit max-w-full gap-5 overflow-x-auto border-b border-line"
					role="tablist"
					aria-label="玩法分类">
					<button
						v-for="group in gameplaySections"
						:key="group.id"
						type="button"
						role="tab"
						:aria-selected="activeGroup?.id === group.id"
						:aria-controls="`gameplay-group-${group.id}`"
						class="press shrink-0 cursor-pointer border-b-2 pb-2 text-[calc(13px*var(--ui-fs))] font-medium whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						:class="
							activeGroup?.id === group.id
								? 'text-bone'
								: 'border-transparent text-bone/40 hover:text-bone/75'
						"
						:style="
							activeGroup?.id === group.id
								? { borderColor: accent }
								: undefined
						"
						@click="selectGroup(group.id)">
						{{ group.label }}
					</button>
				</div>

				<!-- 分组内的二级 Tab（A1…A7 / S1…S4 / F1） -->
				<div
					v-if="isGrouped && activeGroup"
					:id="`gameplay-group-${activeGroup.id}`"
					class="mt-4">
					<div
						v-if="activeChildren.length"
						class="flex flex-wrap gap-1.5"
						role="tablist"
						:aria-label="`${activeGroup.label}子页`">
						<button
							v-for="child in activeChildren"
							:key="child.id"
							type="button"
							role="tab"
							:aria-selected="activeChild?.id === child.id"
							class="press shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[calc(12px*var(--ui-fs))] whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
							:class="
								activeChild?.id === child.id
									? 'border-transparent font-semibold'
									: 'border-line bg-white/[0.03] text-bone/45 hover:border-line-strong hover:text-bone/75'
							"
							:style="
								activeChild?.id === child.id
									? { background: accent, color: '#14110a' }
									: undefined
							"
							@click="selectChild(activeGroup.id, child.id)">
							{{ child.label }}
						</button>
					</div>
				</div>

				<!-- 单层模式：没有分组时沿用原来的章节 Tab -->
				<div
					v-if="!isGrouped && gameplaySections.length > 1"
					class="-mb-px flex w-fit max-w-full gap-5 overflow-x-auto border-b border-line"
					role="tablist"
					aria-label="玩法章节">
					<button
						v-for="section in gameplaySections"
						:key="section.id"
						type="button"
						role="tab"
						:aria-selected="activeSection === section.id"
						class="press shrink-0 cursor-pointer border-b-2 pb-2 text-[calc(12.5px*var(--ui-fs))] font-medium whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						:class="
							activeSection === section.id
								? 'text-bone/90'
								: 'border-transparent text-bone/35 hover:text-bone/70'
						"
						:style="
							activeSection === section.id
								? { borderColor: accent }
								: undefined
						"
						@click="activeSection = section.id">
						{{ section.label }}
					</button>
				</div>

				<div class="game-prose mt-5" v-html="gameplayHtml" />
			</div>

			<div
				v-if="activeTab === 'author'"
				id="panel-author"
				role="tabpanel"
				aria-labelledby="tab-author"
				class="mt-5">
				<div
					v-if="hasAuthor"
					class="surface flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-5">
					<div
						class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border text-base font-semibold"
						:style="{
							borderColor: accentLine,
							background: accentTint,
							color: accent,
						}"
						aria-hidden="true">
						{{ authorInitial }}
					</div>

					<div class="min-w-0">
						<p class="font-display text-[15px] font-semibold text-bone">
							{{ game.author?.name }}
						</p>
						<p
							v-if="game.author?.role"
							class="eyebrow mt-1 text-bone/35">
							{{ game.author.role }}
						</p>
						<p
							v-if="game.author?.bio"
							class="mt-3 text-[calc(13.5px*var(--ui-fs))] leading-7 whitespace-pre-line text-bone/55">
							{{ game.author.bio }}
						</p>

						<ul
							v-if="game.author?.links?.length"
							class="mt-4 flex flex-wrap gap-2">
							<li
								v-for="link in game.author.links"
								:key="link.href">
								<a
									:href="link.href"
									target="_blank"
									rel="noopener noreferrer"
									class="press inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3 py-1.5 text-[calc(12.5px*var(--ui-fs))] text-bone/60 hover:border-line-strong hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none">
									<span class="font-medium">{{
										link.label
									}}</span>
									<span class="text-bone/30">{{
										link.value
									}}</span>
								</a>
							</li>
						</ul>
					</div>
				</div>

				<p v-else class="text-[calc(13px*var(--ui-fs))] text-bone/35">暂无作者信息。</p>
			</div>

			<div
				v-if="activeTab === 'record'"
				id="panel-record"
				role="tabpanel"
				class="mt-5">
				<slot />
			</div>
		</div>
	</section>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
	.game-intro [data-reveal] {
		opacity: 0;
		transform: translateY(18px);
	}
}

@media (hover: none) {
	.game-intro > div:nth-child(3) {
		display: none;
	}
}

.game-prose :deep(h2),
.game-prose :deep(h3),
.game-prose :deep(h4) {
	margin: 1.25rem 0 0.5rem;
	font-family: var(--font-display);
	font-size: calc(13.5px * var(--ui-fs));
	font-weight: 600;
	letter-spacing: 0.01em;
	color: rgb(242 239 231 / 0.88);
}

.game-prose :deep(h2:first-child),
.game-prose :deep(h3:first-child),
.game-prose :deep(h4:first-child) {
	margin-top: 0;
}

.game-prose :deep(p) {
	margin: 0.65rem 0 0;
	font-size: calc(13.5px * var(--ui-fs));
	line-height: 1.85;
	color: rgb(242 239 231 / 0.56);
}

.game-prose :deep(p:first-child) {
	margin-top: 0;
}

.game-prose :deep(ol),
.game-prose :deep(ul) {
	display: grid;
	gap: 0.35rem;
	margin: 0.55rem 0 0;
	padding-left: 1.2rem;
}

.game-prose :deep(ol) {
	list-style: decimal;
}

.game-prose :deep(ul) {
	list-style: disc;
}

.game-prose :deep(li) {
	padding-left: 0.15rem;
	font-size: calc(13px * var(--ui-fs));
	line-height: 1.75;
	color: rgb(242 239 231 / 0.56);
}

.game-prose :deep(li::marker) {
	color: var(--accent);
}

.game-prose :deep(strong) {
	font-weight: 600;
	color: rgb(242 239 231 / 0.9);
}

.game-prose :deep(em) {
	color: rgb(242 239 231 / 0.72);
}

.game-prose :deep(code) {
	border-radius: 0.35rem;
	background: rgb(242 239 231 / 0.07);
	padding: 0.1rem 0.32rem;
	font-family: var(--font-mono);
	font-size: calc(11.5px * var(--ui-fs));
	color: var(--accent);
}

.game-prose :deep(blockquote) {
	margin: 0.7rem 0 0;
	border-left: 2px solid var(--accent);
	padding: 0.1rem 0 0.1rem 0.8rem;
	font-size: calc(13px * var(--ui-fs));
	line-height: 1.75;
	color: rgb(242 239 231 / 0.48);
}

.game-prose :deep(blockquote p) {
	margin: 0;
	color: inherit;
}

.game-prose :deep(a) {
	color: var(--accent);
	text-decoration: underline;
	text-underline-offset: 2px;
}

.game-prose :deep(hr) {
	margin: 1.1rem 0;
	border: 0;
	border-top: 1px solid rgb(242 239 231 / 0.1);
}

.game-prose :deep(table) {
	width: 100%;
	margin-top: 0.65rem;
	border-collapse: collapse;
	font-size: calc(12.5px * var(--ui-fs));
}

.game-prose :deep(th),
.game-prose :deep(td) {
	border: 1px solid rgb(242 239 231 / 0.1);
	padding: 0.4rem 0.55rem;
	text-align: left;
	color: rgb(242 239 231 / 0.56);
}

.game-prose :deep(th) {
	font-weight: 600;
	color: rgb(242 239 231 / 0.78);
}
</style>
