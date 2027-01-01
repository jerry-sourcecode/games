<script setup lang="ts">
import {
	computed,
	onBeforeUnmount,
	onMounted,
	ref,
	useTemplateRef,
	watch,
} from "vue";
import { useRouter } from "vue-router";
import { marked } from "marked";
import DOMPurify from "dompurify";
import type { GameDetail, GameFact, GameplaySection } from "@/types/game";
import PdfViewer from "@/components/PdfViewer.vue";

const props = defineProps<{ game: GameDetail }>();
const emit = defineEmits<{ start: [] }>();

const router = useRouter();

const coverRef = useTemplateRef<HTMLElement>("coverRef");

const tabs = [
	{ id: "gameplay", label: "游戏玩法" },
	{ id: "author", label: "关于作者" },
	{ id: "record", label: "游戏记录" },
] as const;

type TabId = (typeof tabs)[number]["id"];

const activeTab = ref<TabId>("gameplay");

const accent = computed(() => props.game.accent ?? "#dcb56b");

const facts = computed<GameFact[]>(() => [
	{ label: "时长", value: props.game.duration },
	{ label: "人数", value: props.game.players },
	{ label: "适合年龄", value: props.game.age },
	{ label: "版本", value: props.game.version },
	{ label: "分类", value: props.game.category },
]);

const rulePdfs = computed(() => props.game.rulePdfs ?? []);
const fullscreenPdfOpen = ref(false);
const activePdfId = ref(rulePdfs.value[0]?.id ?? "");

function onKeydown(event: KeyboardEvent) {
	if (event.key === "Escape") fullscreenPdfOpen.value = false;
}
onMounted(() => {
	onViewportChange();
	window.addEventListener("keydown", onKeydown);
	window.addEventListener("resize", onViewportChange);
});
onBeforeUnmount(() => {
	window.removeEventListener("keydown", onKeydown);
	window.removeEventListener("resize", onViewportChange);
});
const activePdf = computed(
	() =>
		rulePdfs.value.find((item) => item.id === activePdfId.value) ??
		rulePdfs.value[0],
);

watch(rulePdfs, (list) => {
	if (!list.some((item) => item.id === activePdfId.value))
		activePdfId.value = list[0]?.id ?? "";
});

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

/* ---------- 移动端长文分节：避免一次铺开上万像素的纵向滚动 ---------- */
const isMobile = ref(false);
function onViewportChange() {
	isMobile.value = window.matchMedia("(max-width: 767px)").matches;
}

interface ProseChapter {
	label: string;
	html: string;
}

const mobileChapters = computed<ProseChapter[]>(() => {
	if (!isMobile.value) return [];
	const doc = new DOMParser().parseFromString(gameplayHtml.value, "text/html");
	const nodes = [...doc.body.children];
	const allHeadings = nodes.filter((el) => ["H2", "H3", "H4"].includes(el.tagName));
	if (allHeadings.length < 2) return [];
	// 优先按 h2 分节；h2 不足 2 个时再退到 h3 / h4
	const level = ["H2", "H3", "H4"].find(
		(tag) => allHeadings.filter((el) => el.tagName === tag).length >= 2,
	);
	if (!level) return [];
	const chapters: ProseChapter[] = [];
	let current: ProseChapter | null = null;
	for (const el of nodes) {
		if (el.tagName === level) {
			current = {
				label: (el.textContent ?? "").trim().slice(0, 14) || `第 ${chapters.length + 1} 节`,
				html: "",
			};
			chapters.push(current);
		}
		if (!current) {
			current = { label: "概述", html: "" };
			chapters.push(current);
		}
		current.html += el.outerHTML;
	}
	return chapters.length > 1 ? chapters : [];
});

const activeChapter = ref(0);
watch(mobileChapters, () => {
	activeChapter.value = 0;
});
const visibleGameplayHtml = computed(() =>
	mobileChapters.value.length
		? (mobileChapters.value[activeChapter.value]?.html ?? "")
		: gameplayHtml.value,
);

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

/* ---------- 封面：指针悬停时轻微倾斜，离开缓回原位 ---------- */

const onCoverMove = (e: PointerEvent) => {
	const el = coverRef.value;
	if (!el) return;
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const rect = el.getBoundingClientRect();
	const px = (e.clientX - rect.left) / rect.width;
	const py = (e.clientY - rect.top) / rect.height;
	el.style.transition = "none";
	el.style.transform = `perspective(900px) rotateX(${((0.5 - py) * 7).toFixed(2)}deg) rotateY(${((px - 0.5) * 9).toFixed(2)}deg)`;
};

const onCoverLeave = () => {
	const el = coverRef.value;
	if (!el) return;
	el.style.transition = "";
	el.style.transform = "";
};
</script>

<template>
	<section class="game-intro" :style="{ '--accent': accent }">
		<div class="intro-grid">
			<!-- 封面：像一盒立在桌面上的桌游 -->
			<div class="art">
				<div
					class="art-stack"
					@pointermove="onCoverMove"
					@pointerleave="onCoverLeave">
					<span class="art-plate art-plate--back" aria-hidden="true" />
					<span class="art-plate art-plate--mid" aria-hidden="true" />
					<div ref="coverRef" class="art-cover">
						<img
							class="art-img"
							:src="game.cover"
							:alt="`${game.name} 封面`" />
						<span v-if="game.status" class="art-badge">
							<span class="art-badge-dot" aria-hidden="true" />
							{{ game.status }}
						</span>
					</div>
				</div>
			</div>

			<div class="info">
				<h1 class="title">
					{{ game.name }}
				</h1>

				<p class="lead">
					{{ game.tagline }}
				</p>

				<dl class="facts">
					<div v-for="fact in facts" :key="fact.label" class="fact">
						<dt class="fact-label">{{ fact.label }}</dt>
						<dd class="fact-value">{{ fact.value }}</dd>
					</div>
				</dl>

				<p v-if="game.tags?.length" class="tags">
					<template v-for="(tag, i) in game.tags" :key="tag">
						<span v-if="i > 0" class="tag-sep" aria-hidden="true">·</span>
						<span>{{ tag }}</span>
					</template>
				</p>

				<div class="actions">
					<button type="button" class="start-btn" @click="handleStart">
						{{ game.cta?.label ?? "开始游戏" }}
						<span class="start-arrow" aria-hidden="true">→</span>
					</button>
					<span v-if="game.status" class="meta">
						v{{ game.version }} · {{ game.status }}
					</span>
				</div>
			</div>
		</div>

		<div class="panel">
			<div class="tabs" role="tablist" aria-label="游戏信息">
				<button
					v-for="tab in tabs"
					:id="`tab-${tab.id}`"
					:key="tab.id"
					type="button"
					role="tab"
					:aria-selected="activeTab === tab.id"
					:aria-controls="`panel-${tab.id}`"
					class="tab"
					:class="{ 'is-active': activeTab === tab.id }"
					@click="activeTab = tab.id">
					<span class="tab-mark" aria-hidden="true" />
					{{ tab.label }}
				</button>
			</div>

			<!-- 游戏玩法 -->
			<div
				v-if="activeTab === 'gameplay'"
				id="panel-gameplay"
				role="tabpanel"
				aria-labelledby="tab-gameplay"
				class="tab-panel">
				<template v-if="rulePdfs.length">
					<div
						v-if="rulePdfs.length > 1"
						class="subtabs"
						role="tablist"
						aria-label="规则书">
						<button
							v-for="item in rulePdfs"
							:key="item.id"
							type="button"
							role="tab"
							:aria-selected="activePdf?.id === item.id"
							class="subtab"
							:class="{ 'is-active': activePdf?.id === item.id }"
							@click="activePdfId = item.id">
							<span class="subtab-mark" aria-hidden="true" />
							{{ item.label }}
						</button>
					</div>
					<div class="mt-4 flex items-center justify-between gap-3">
						<p class="text-[calc(13px*var(--ui-small-fs))] text-[var(--mute)]">
							{{ activePdf?.label }} · 中文规则书
						</p>
						<button
							v-if="activePdf"
							type="button"
							class="press cursor-pointer rounded-full border border-line bg-white/[0.03] px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-[var(--soft)] hover:border-line-strong hover:text-[var(--bone)]"
							@click="fullscreenPdfOpen = true">
							全屏阅读
						</button>
					</div>
					<PdfViewer
						v-if="activePdf"
						:load="activePdf.load"
						height="66dvh"
						class="mt-2" />
				</template>

				<template v-else>
				<!-- 分组模式：一级分组（基础 / 冒险扩展 / 补充扩展 / 粉丝扩展） -->
				<div
					v-if="isGrouped"
					class="chips"
					role="tablist"
					aria-label="玩法分类">
					<button
						v-for="group in gameplaySections"
						:key="group.id"
						type="button"
						role="tab"
						:aria-selected="activeGroup?.id === group.id"
						:aria-controls="`gameplay-group-${group.id}`"
						class="chip"
						:class="{ 'is-active': activeGroup?.id === group.id }"
						@click="selectGroup(group.id)">
						{{ group.label }}
					</button>
				</div>

				<!-- 分组内的二级 Tab（A1…A7 / S1…S4 / F1） -->
				<div
					v-if="isGrouped && activeGroup && activeChildren.length"
					:id="`gameplay-group-${activeGroup.id}`"
					class="subtabs"
					role="tablist"
					:aria-label="`${activeGroup.label}子页`">
					<button
						v-for="child in activeChildren"
						:key="child.id"
						type="button"
						role="tab"
						:aria-selected="activeChild?.id === child.id"
						class="subtab"
						:class="{ 'is-active': activeChild?.id === child.id }"
						@click="selectChild(activeGroup.id, child.id)">
						<span class="subtab-mark" aria-hidden="true" />
						{{ child.label }}
					</button>
				</div>

				<!-- 单层模式：章节列表直接列在正文上方 -->
				<div
					v-if="!isGrouped && gameplaySections.length > 1"
					class="subtabs"
					role="tablist"
					aria-label="玩法章节">
					<button
						v-for="section in gameplaySections"
						:key="section.id"
						type="button"
						role="tab"
						:aria-selected="activeSection === section.id"
						class="subtab"
						:class="{ 'is-active': activeSection === section.id }"
						@click="activeSection = section.id">
						<span class="subtab-mark" aria-hidden="true" />
						{{ section.label }}
					</button>
				</div>

				<div v-if="mobileChapters.length > 1" class="chapter-bar" role="tablist" aria-label="玩法章节">
					<button
						v-for="(chapter, i) in mobileChapters"
						:key="chapter.label + i"
						type="button"
						role="tab"
						:aria-selected="activeChapter === i"
						class="chapter-chip"
						:class="{ 'is-active': activeChapter === i }"
						@click="activeChapter = i">
						{{ chapter.label }}
					</button>
				</div>

				<div class="game-prose" v-html="visibleGameplayHtml" />

				<div v-if="mobileChapters.length > 1" class="chapter-nav">
					<button
						type="button"
						class="press cursor-pointer rounded-full border border-line px-4 py-1.5 disabled:opacity-35"
						:disabled="activeChapter === 0"
						@click="activeChapter--">
						上一节
					</button>
					<span class="text-[calc(12.5px*var(--ui-small-fs))] text-[var(--mute)]">
						{{ activeChapter + 1 }} / {{ mobileChapters.length }}
					</span>
					<button
						type="button"
						class="press cursor-pointer rounded-full border border-line px-4 py-1.5 disabled:opacity-35"
						:disabled="activeChapter === mobileChapters.length - 1"
						@click="activeChapter++">
						下一节
					</button>
				</div>
				</template>
			</div>

			<!-- 关于作者 -->
			<div
				v-if="activeTab === 'author'"
				id="panel-author"
				role="tabpanel"
				aria-labelledby="tab-author"
				class="tab-panel">
				<div v-if="hasAuthor" class="author">
					<div class="author-mark" aria-hidden="true">
						{{ authorInitial }}
					</div>
					<div class="author-body">
						<p class="author-name">{{ game.author?.name }}</p>
						<p v-if="game.author?.role" class="author-role">
							{{ game.author.role }}
						</p>
						<p v-if="game.author?.bio" class="author-bio">
							{{ game.author.bio }}
						</p>
						<ul v-if="game.author?.links?.length" class="author-links">
							<li v-for="link in game.author.links" :key="link.href">
								<a
									:href="link.href"
									target="_blank"
									rel="noopener noreferrer"
									class="author-link">
									<span>{{ link.label }}</span>
									<span class="author-link-value">{{ link.value }}</span>
								</a>
							</li>
						</ul>
					</div>
				</div>
				<p v-else class="empty">暂无作者信息。</p>
			</div>

			<!-- 游戏记录（各游戏自己提供列表） -->
			<div
				v-if="activeTab === 'record'"
				id="panel-record"
				role="tabpanel"
				aria-labelledby="tab-record"
				class="tab-panel">
				<slot />
			</div>
		</div>

		<Teleport to="body">
		<div
			v-if="fullscreenPdfOpen && activePdf"
			class="fixed inset-0 z-[85] flex h-dvh flex-col bg-ink-900/98 backdrop-blur-md"
			role="dialog"
			aria-modal="true"
			:aria-label="`${game.name} ${activePdf.label}`">
			<header
				class="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-3">
				<div class="flex min-w-0 items-center gap-5">
					<h2
						class="font-display truncate text-[calc(17px*var(--ui-fs))] font-semibold text-bone">
						{{ game.name }} · {{ activePdf.label }}
					</h2>
					<div v-if="rulePdfs.length > 1" class="flex shrink-0 gap-4">
						<button
							v-for="item in rulePdfs"
							:key="item.id"
							type="button"
							class="press cursor-pointer border-b-2 pb-1 text-[calc(12.5px*var(--ui-small-fs))]"
							:class="
								activePdf?.id === item.id
									? 'border-brass-300 text-brass-200'
									: 'border-transparent text-bone/55 hover:text-bone'
							"
							@click="activePdfId = item.id">
							{{ item.label }}
						</button>
					</div>
				</div>
				<button
					type="button"
					class="press shrink-0 cursor-pointer rounded-full border border-line bg-white/[0.03] px-3 py-1 text-[calc(12px*var(--ui-small-fs))] text-bone/72 hover:border-line-strong hover:text-bone"
					@click="fullscreenPdfOpen = false">
					关闭
				</button>
			</header>
			<div class="flex min-h-0 flex-1 flex-col px-4 pb-3">
				<PdfViewer :load="activePdf.load" />
			</div>
		</div>
		</Teleport>
	</section>
</template>

<style scoped>
.game-intro {
	--bone: #f2efe7;
	--soft: rgb(242 239 231 / 0.72);
	--mute: rgb(242 239 231 / 0.55);
	--tone: rgb(255 255 255 / 0.04);
	--tone-strong: rgb(255 255 255 / 0.09);
	--ease: cubic-bezier(0.22, 0.8, 0.24, 1);

	padding: 8px 0 56px;
	color: var(--bone);
}

.intro-grid {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 30px;
	align-items: start;
}

/* ---------- 左：封面盒体 ---------- */

.art {
	width: 100%;
	max-width: 264px;
	margin: 0 auto;
}

.art-stack {
	position: relative;
	aspect-ratio: 4 / 5;
}

.art-plate {
	position: absolute;
	inset: 0;
	border-radius: 20px;
	pointer-events: none;
}

.art-plate--back {
	transform: translate(11px, 13px) rotate(2.4deg);
	background: rgb(255 255 255 / 0.045);
}

.art-plate--mid {
	transform: translate(-7px, 5px) rotate(-1.6deg);
	background: rgb(255 255 255 / 0.075);
}

.art-cover {
	position: relative;
	width: 100%;
	height: 100%;
	padding: 10px;
	border-radius: 20px;
	background: #14161c;
	transition: transform 0.7s var(--ease);
	will-change: transform;
}

.art-img {
	display: block;
	width: 100%;
	height: 100%;
	object-fit: cover;
	border-radius: 12px;
	background: rgb(255 255 255 / 0.04);
}

.art-badge {
	position: absolute;
	top: 22px;
	left: 22px;
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 5px 10px;
	border-radius: 999px;
	background: rgb(7 8 10 / 0.76);
	font-size: calc(13px * var(--ui-small-fs));
	line-height: 1.3;
	font-weight: 500;
	color: var(--bone);
}

.art-badge-dot {
	width: 6px;
	height: 6px;
	border-radius: 999px;
	background: var(--accent);
}

/* ---------- 右：标题与规格 ---------- */

.info {
	min-width: 0;
}

.title {
	margin: 0;
	font-family: var(--font-display);
	font-size: calc(clamp(2.4rem, 4.6vw, 4.05rem) * var(--ui-fs));
	line-height: 1.08;
	font-weight: 700;
	letter-spacing: -0.025em;
	color: var(--bone);
	text-wrap: balance;
}

.lead {
	margin: 18px 0 0;
	max-width: 42ch;
	font-size: calc(18px * var(--ui-fs));
	line-height: 1.75;
	color: var(--soft);
	text-wrap: pretty;
}

.facts {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 18px 24px;
	margin: 28px 0 0;
	padding: 20px 22px;
	border-radius: 18px;
	background: var(--tone);
}

.fact {
	min-width: 0;
}

.fact:last-child:nth-child(odd) {
	grid-column: span 2;
}

.fact-label {
	margin: 0;
	font-size: calc(14px * var(--ui-fs));
	line-height: 1.4;
	color: var(--mute);
}

.fact-value {
	margin: 5px 0 0;
	font-size: calc(17px * var(--ui-fs));
	line-height: 1.45;
	font-weight: 600;
	color: var(--bone);
	overflow-wrap: anywhere;
}

.tags {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 10px;
	margin: 18px 0 0;
	font-size: calc(15px * var(--ui-fs));
	line-height: 1.6;
	color: var(--mute);
}

.tag-sep {
	color: rgb(242 239 231 / 0.32);
}

.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 14px 22px;
	margin-top: 28px;
}

.start-btn {
	display: inline-flex;
	align-items: center;
	gap: 10px;
	min-height: 50px;
	padding: 12px 24px;
	border: 0;
	background: var(--accent);
	color: #14110a;
	font: inherit;
	font-size: calc(17px * var(--ui-fs));
	font-weight: 650;
	letter-spacing: 0.01em;
	cursor: pointer;
	transition:
		background-color 0.2s ease,
		transform 0.16s var(--ease);
}

.start-btn:hover {
	background: color-mix(in srgb, var(--accent) 84%, #ffffff);
}

.start-btn:active {
	transform: scale(0.97);
}

.start-arrow {
	transition: transform 0.25s var(--ease);
}

.start-btn:hover .start-arrow {
	transform: translateX(4px);
}

.meta {
	font-size: calc(14px * var(--ui-fs));
	line-height: 1.5;
	color: var(--mute);
}

/* ---------- 下：玩法 / 作者 / 记录 ---------- */

.panel {
	margin-top: 40px;
	padding: 20px 18px 22px;
	border-radius: 24px;
	background: var(--tone);
}

.tabs {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px 28px;
}

.tab {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	padding: 4px 0;
	border: 0;
	background: none;
	font: inherit;
	font-size: calc(17px * var(--ui-fs));
	line-height: 1.4;
	font-weight: 500;
	color: var(--mute);
	cursor: pointer;
	transition: color 0.2s ease;
}

.tab:hover {
	color: var(--bone);
}

.tab.is-active {
	color: var(--bone);
	font-weight: 650;
}

.tab-mark,
.subtab-mark {
	flex: none;
	border-radius: 999px;
	background: var(--accent);
	opacity: 0;
	transition:
		opacity 0.2s ease,
		transform 0.25s var(--ease);
}

.tab-mark {
	width: 6px;
	height: 6px;
	transform: scale(0.4);
}

.tab.is-active .tab-mark {
	opacity: 1;
	transform: none;
}

.tab-panel {
	margin-top: 22px;
}

.chips {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.chip {
	padding: 7px 14px;
	border: 0;
	border-radius: 999px;
	background: transparent;
	color: var(--soft);
	font: inherit;
	font-size: calc(15px * var(--ui-fs));
	line-height: 1.3;
	font-weight: 500;
	cursor: pointer;
	transition:
		background-color 0.2s ease,
		color 0.2s ease;
}

.chip:hover {
	background: rgb(255 255 255 / 0.05);
	color: var(--bone);
}

.chip.is-active {
	background: var(--tone-strong);
	color: var(--bone);
	font-weight: 600;
}

.subtabs {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 22px;
	margin-top: 16px;
}

.chips + .subtabs {
	margin-top: 14px;
}

.subtab {
	display: inline-flex;
	align-items: center;
	gap: 7px;
	padding: 3px 0;
	border: 0;
	background: none;
	font: inherit;
	font-size: calc(15px * var(--ui-fs));
	line-height: 1.5;
	font-weight: 500;
	color: var(--mute);
	cursor: pointer;
	transition: color 0.2s ease;
}

.subtab:hover {
	color: var(--bone);
}

.subtab.is-active {
	color: var(--bone);
	font-weight: 650;
}

.subtab-mark {
	width: 5px;
	height: 5px;
}

.subtab.is-active .subtab-mark {
	opacity: 1;
}

/* ---------- 作者 ---------- */

.author {
	display: flex;
	flex-direction: column;
	gap: 18px;
}

.author-mark {
	flex: none;
	display: grid;
	place-items: center;
	width: 56px;
	height: 56px;
	border-radius: 16px;
	background: color-mix(in srgb, var(--accent) 18%, #14161c);
	color: var(--accent);
	font-size: calc(22px * var(--ui-fs));
	line-height: 1;
	font-weight: 650;
}

.author-body {
	min-width: 0;
}

.author-name {
	margin: 0;
	font-family: var(--font-display);
	font-size: calc(20px * var(--ui-fs));
	line-height: 1.4;
	font-weight: 650;
	color: var(--bone);
}

.author-role {
	margin: 4px 0 0;
	font-size: calc(15px * var(--ui-fs));
	line-height: 1.5;
	color: var(--mute);
}

.author-bio {
	margin: 12px 0 0;
	font-size: calc(16px * var(--ui-fs));
	line-height: 1.85;
	color: var(--soft);
	white-space: pre-line;
}

.author-links {
	display: flex;
	flex-wrap: wrap;
	gap: 8px 24px;
	margin: 14px 0 0;
	padding: 0;
	list-style: none;
}

.author-link {
	display: inline-flex;
	align-items: baseline;
	gap: 8px;
	color: var(--bone);
	font-size: calc(15px * var(--ui-fs));
	line-height: 1.5;
	font-weight: 500;
	text-decoration: none;
	transition: color 0.2s ease;
}

.author-link:hover {
	color: var(--accent);
}

.author-link-value {
	font-size: calc(14px * var(--ui-fs));
	font-weight: 400;
	color: var(--mute);
}

.empty {
	margin: 0;
	font-size: calc(15px * var(--ui-fs));
	line-height: 1.6;
	color: var(--mute);
}

/* ---------- 移动端长文分节导航 ---------- */

.chapter-bar {
	display: flex;
	gap: 8px;
	margin-top: 20px;
	padding-bottom: 4px;
	overflow-x: auto;
	scrollbar-width: none;
}
.chapter-bar::-webkit-scrollbar {
	display: none;
}
.chapter-chip {
	flex: none;
	padding: 6px 13px;
	border: 1px solid var(--tone-line, rgb(242 239 231 / 0.12));
	border-radius: 999px;
	background: rgb(255 255 255 / 0.03);
	color: var(--mute);
	font: inherit;
	font-size: calc(13.5px * var(--ui-small-fs));
	line-height: 1.5;
	white-space: nowrap;
	cursor: pointer;
}
.chapter-chip.is-active {
	border-color: var(--accent);
	background: var(--tone-strong);
	color: var(--bone);
	font-weight: 600;
}
.chapter-nav {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	margin-top: 20px;
	padding-top: 14px;
	border-top: 1px solid rgb(242 239 231 / 0.1);
	color: var(--soft);
	font-size: calc(13.5px * var(--ui-small-fs));
}

/* ---------- 正文（Markdown 渲染） ---------- */

.game-prose {
	margin-top: 24px;
}

.game-prose :deep(h2),
.game-prose :deep(h3),
.game-prose :deep(h4) {
	margin: 1.5rem 0 0.5rem;
	font-family: var(--font-display);
	font-size: calc(20px * var(--ui-fs));
	line-height: 1.4;
	font-weight: 650;
	letter-spacing: -0.01em;
	color: var(--bone);
}

.game-prose :deep(h2:first-child),
.game-prose :deep(h3:first-child),
.game-prose :deep(h4:first-child) {
	margin-top: 0;
}

.game-prose :deep(p) {
	margin: 0.75rem 0 0;
	font-size: calc(16px * var(--ui-fs));
	line-height: 1.85;
	color: var(--soft);
}

.game-prose :deep(p:first-child) {
	margin-top: 0;
}

.game-prose :deep(ol),
.game-prose :deep(ul) {
	display: grid;
	gap: 0.4rem;
	margin: 0.6rem 0 0;
	padding-left: 1.25rem;
}

.game-prose :deep(ol) {
	list-style: decimal;
}

.game-prose :deep(ul) {
	list-style: disc;
}

.game-prose :deep(li) {
	padding-left: 0.15rem;
	font-size: calc(16px * var(--ui-fs));
	line-height: 1.8;
	color: var(--soft);
}

.game-prose :deep(li::marker) {
	color: var(--accent);
}

.game-prose :deep(strong) {
	font-weight: 600;
	color: var(--bone);
}

.game-prose :deep(em) {
	font-style: italic;
	color: var(--bone);
}

.game-prose :deep(code) {
	border-radius: 0.35rem;
	background: rgb(255 255 255 / 0.08);
	padding: 0.1rem 0.35rem;
	font-family: var(--font-mono);
	font-size: calc(14px * var(--ui-fs));
	color: var(--bone);
}

.game-prose :deep(blockquote) {
	margin: 0.8rem 0 0;
	padding: 12px 16px;
	border-radius: 12px;
	background: color-mix(in srgb, var(--accent) 10%, transparent);
	font-size: calc(16px * var(--ui-fs));
	line-height: 1.8;
	color: var(--soft);
}

.game-prose :deep(blockquote p) {
	margin: 0;
	color: inherit;
}

.game-prose :deep(a) {
	color: var(--bone);
	text-decoration: underline;
	text-underline-offset: 3px;
	transition: color 0.2s ease;
}

.game-prose :deep(a:hover) {
	color: var(--accent);
}

.game-prose :deep(hr) {
	margin: 1.2rem 0;
	border: 0;
	height: 0;
}

.game-prose :deep(table) {
	width: 100%;
	margin-top: 0.75rem;
	border-collapse: collapse;
	font-size: calc(15px * var(--ui-fs));
}

.game-prose :deep(th),
.game-prose :deep(td) {
	border: 1px solid rgb(242 239 231 / 0.12);
	padding: 0.5rem 0.7rem;
	text-align: left;
	color: var(--soft);
}

.game-prose :deep(th) {
	font-weight: 600;
	color: var(--bone);
	background: rgb(242 239 231 / 0.04);
}

/* ---------- 焦点 ---------- */

.game-intro button:focus-visible,
.game-intro a:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: 3px;
}

/* ---------- 平板 / 桌面 ---------- */

@media (min-width: 640px) {
	.facts {
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 16px;
		padding: 22px 26px;
	}

	.fact:last-child:nth-child(odd) {
		grid-column: auto;
	}

	.author {
		flex-direction: row;
		gap: 20px;
	}

	.panel {
		margin-top: 48px;
		padding: 24px 30px 30px;
	}
}

@media (min-width: 768px) {
	.intro-grid {
		grid-template-columns: 248px minmax(0, 1fr);
		gap: 44px;
	}

	.art {
		max-width: 248px;
		margin: 0;
		padding-top: 6px;
	}

	.facts {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
}

@media (min-width: 1024px) {
	.intro-grid {
		grid-template-columns: 300px minmax(0, 1fr);
		gap: 64px;
	}

	.art {
		max-width: 300px;
	}

	.facts {
		grid-template-columns: repeat(5, minmax(0, 1fr));
	}

	.lead {
		max-width: 46ch;
	}

	.panel {
		display: grid;
		grid-template-columns: 176px minmax(0, 1fr);
		column-gap: 40px;
		margin-top: 56px;
		padding: 30px;
	}

	.tabs {
		flex-direction: column;
		align-items: stretch;
		flex-wrap: nowrap;
		gap: 6px;
		padding-top: 2px;
	}

	.tab {
		padding: 7px 0;
	}

	.tab-panel {
		margin-top: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.art-cover,
	.start-arrow,
	.tab-mark,
	.subtab-mark {
		transition: none;
	}

	.start-btn:active {
		transform: none;
	}
}
</style>
