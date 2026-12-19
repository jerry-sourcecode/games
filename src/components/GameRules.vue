<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { marked } from "marked";
import DOMPurify from "dompurify";
import type { GameplaySection } from "@/types/game";

const props = defineProps<{
	title: string;
	markdown?: string;
	sections?: GameplaySection[];
	defaultSectionId?: string;
}>();

const open = ref(false);

const list = computed<GameplaySection[]>(() =>
	props.sections?.length
		? props.sections
		: [{ id: "main", label: "玩法", markdown: props.markdown ?? "" }],
);

const activeId = ref("");

function syncActive() {
	if (list.value.some((section) => section.id === activeId.value)) return;
	const preferred = props.defaultSectionId;
	activeId.value =
		(preferred && list.value.some((section) => section.id === preferred)
			? preferred
			: list.value[0]?.id) ?? "";
}

syncActive();
watch(list, syncActive);
watch(() => props.defaultSectionId, syncActive);

const html = computed(() => {
	const section =
		list.value.find((item) => item.id === activeId.value) ?? list.value[0];
	return DOMPurify.sanitize(
		marked.parse(section?.markdown ?? "", {
			async: false,
			gfm: true,
			breaks: true,
		}),
	);
});

function show() {
	syncActive();
	open.value = true;
}

function onKeydown(event: KeyboardEvent) {
	if (event.key === "Escape") open.value = false;
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
	<Teleport to="body">
		<button
			v-if="!open"
			type="button"
			class="press fixed bottom-4 left-4 z-[55] inline-flex cursor-pointer items-center gap-2 rounded-full border border-brass-300/25 bg-ink-900/90 px-3.5 py-2 text-[calc(12.5px*var(--ui-fs))] font-medium text-brass-100/80 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.9)] backdrop-blur hover:border-brass-300/60 hover:text-brass-50 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
			title="查看规则"
			@click="show">
			<svg
				class="h-3.5 w-3.5"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true">
				<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
				<path d="M4 5.5v16" />
			</svg>
			规则
		</button>

		<div
			v-else
			class="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
			@click.self="open = false">
			<div
				class="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-line bg-ink-900/97 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.95)] backdrop-blur-md">
				<header
					class="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
					<div class="min-w-0">
						<p
							class="eyebrow text-brass-300/70">
							规则速览
						</p>
						<h2
							class="font-display mt-1 truncate text-[calc(17px*var(--ui-fs))] font-semibold tracking-[-0.01em] text-bone">
							{{ title }}
						</h2>
					</div>
					<button
						type="button"
						class="press shrink-0 cursor-pointer rounded-full border border-line bg-white/[0.03] px-3 py-1 text-[calc(12px*var(--ui-fs))] text-bone/55 hover:border-line-strong hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						@click="open = false">
						关闭
					</button>
				</header>

				<div
					v-if="list.length > 1"
					class="flex shrink-0 gap-5 overflow-x-auto border-b border-line px-5">
					<button
						v-for="section in list"
						:key="section.id"
						type="button"
						class="press shrink-0 cursor-pointer border-b-2 pb-2.5 text-[calc(12px*var(--ui-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						:class="
							activeId === section.id
								? 'border-brass-300 text-brass-200'
								: 'border-transparent text-bone/40 hover:text-bone/70'
						"
						@click="activeId = section.id">
						{{ section.label }}
					</button>
				</div>

				<div
					class="game-rules-body min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[calc(13px*var(--ui-fs))] leading-7 text-bone/60"
					v-html="html" />
			</div>
		</div>
	</Teleport>
</template>

<style scoped>
.game-rules-body :deep(h1) {
	margin: 0.2em 0 0.6em;
	font-size: calc(19px * var(--ui-fs));
	font-weight: 600;
	color: rgb(242 239 231 / 0.92);
}

.game-rules-body :deep(h2) {
	margin: 1.3em 0 0.5em;
	padding-bottom: 0.25em;
	border-bottom: 1px solid rgb(242 239 231 / 0.08);
	font-size: calc(15px * var(--ui-fs));
	font-weight: 600;
	color: rgb(238 208 143 / 0.92);
}

.game-rules-body :deep(h3) {
	margin: 1em 0 0.4em;
	font-size: calc(13.5px * var(--ui-fs));
	font-weight: 600;
	color: rgb(242 239 231 / 0.85);
}

.game-rules-body :deep(p) {
	margin: 0.45em 0;
}

.game-rules-body :deep(ul),
.game-rules-body :deep(ol) {
	margin: 0.5em 0;
	padding-left: 1.4em;
}

.game-rules-body :deep(ul) {
	list-style: disc;
}

.game-rules-body :deep(ol) {
	list-style: decimal;
}

.game-rules-body :deep(li) {
	margin: 0.2em 0;
}

.game-rules-body :deep(strong) {
	color: rgb(242 239 231 / 0.88);
	font-weight: 600;
}

.game-rules-body :deep(blockquote) {
	margin: 0.6em 0;
	padding: 0.35em 0.8em;
	border-left: 2px solid rgb(220 181 107 / 0.45);
	background: rgb(220 181 107 / 0.05);
	color: rgb(242 239 231 / 0.5);
}

.game-rules-body :deep(table) {
	width: 100%;
	margin: 0.7em 0;
	border-collapse: collapse;
	font-size: calc(11.5px * var(--ui-fs));
}

.game-rules-body :deep(th),
.game-rules-body :deep(td) {
	padding: 0.35em 0.5em;
	border: 1px solid rgb(242 239 231 / 0.09);
	text-align: left;
	vertical-align: top;
}

.game-rules-body :deep(th) {
	background: rgb(242 239 231 / 0.04);
	color: rgb(242 239 231 / 0.75);
	font-weight: 600;
}

.game-rules-body :deep(code) {
	border-radius: 0.25em;
	background: rgb(242 239 231 / 0.08);
	padding: 0.1em 0.3em;
}

.game-rules-body :deep(a) {
	color: rgb(238 208 143 / 0.9);
	text-decoration: underline;
}
</style>
