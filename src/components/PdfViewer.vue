<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const props = withDefaults(
	defineProps<{
		load: () => Promise<string>;
		height?: string;
	}>(),
	{ height: "100%" },
);

const page = ref(1);
const total = ref(0);
const zoom = ref(1);
const loading = ref(true);
const error = ref("");

const viewportRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

let doc: PDFDocumentProxy | null = null;
let loadTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
let loadSeq = 0;

async function renderPage() {
	if (!doc || !canvasRef.value) return;
	renderTask?.cancel();
	renderTask = null;
	try {
		const pdfPage = await doc.getPage(page.value);
		const base = pdfPage.getViewport({ scale: 1 });
		const avail = Math.max(240, (viewportRef.value?.clientWidth ?? 720) - 8);
		const fit = Math.min(avail / base.width, 3.2);
		const output = pdfPage.getViewport({ scale: fit * zoom.value });
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const canvas = canvasRef.value;
		canvas.width = Math.floor(output.width * dpr);
		canvas.height = Math.floor(output.height * dpr);
		canvas.style.width = `${output.width}px`;
		canvas.style.height = `${output.height}px`;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const task = pdfPage.render({
			canvas,
			canvasContext: ctx,
			viewport: output,
		});
		renderTask = task;
		await task.promise;
		renderTask = null;
	} catch (err) {
		if ((err as { name?: string })?.name !== "RenderingCancelledException") {
			console.error("[PdfViewer render]", err);
			error.value = "本页渲染失败";
		}
	}
}

function decodeBase64(b64: string): Uint8Array {
	const bin = atob(b64);
	const bytes = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
	return bytes;
}

async function load(loader: () => Promise<string>) {
	const seq = ++loadSeq;
	renderTask?.cancel();
	renderTask = null;
	loadTask?.destroy();
	loadTask = null;
	doc = null;
	page.value = 1;
	total.value = 0;
	loading.value = true;
	error.value = "";
	try {
		const data = decodeBase64(await loader());
		if (seq !== loadSeq) return;
		const task = pdfjsLib.getDocument({
			data,
			cMapUrl: "/pdfjs/cmaps/",
			cMapPacked: true,
			standardFontDataUrl: "/pdfjs/standard_fonts/",
		});
		loadTask = task;
		const loaded = await task.promise;
		if (seq !== loadSeq) {
			await task.destroy();
			return;
		}
		doc = loaded;
		total.value = loaded.numPages;
		loading.value = false;
		await nextTick();
		await renderPage();
	} catch (err) {
		if (seq !== loadSeq) return;
		console.error("[PdfViewer]", err);
		loading.value = false;
		error.value = "规则书加载失败";
	}
}

function go(delta: number) {
	const next = page.value + delta;
	if (next < 1 || next > total.value) return;
	page.value = next;
	void renderPage();
}

function setZoom(next: number) {
	zoom.value = Math.min(2.2, Math.max(0.6, Math.round(next * 10) / 10));
	void renderPage();
}

function onResize() {
	void renderPage();
}

onMounted(() => {
	window.addEventListener("resize", onResize);
	void load(props.load);
});

onBeforeUnmount(() => {
	loadSeq++;
	window.removeEventListener("resize", onResize);
	renderTask?.cancel();
	loadTask?.destroy();
	loadTask = null;
	doc = null;
});

watch(
	() => props.load,
	(loader) => void load(loader),
);
</script>

<template>
	<div class="pdf-viewer flex h-full min-h-0 flex-col">
		<div
			ref="viewportRef"
			class="pdf-stage min-h-0 overflow-auto rounded-xl border border-line bg-black/35 p-2"
			:class="height === '100%' ? 'flex-1' : ''"
			:style="height === '100%' ? undefined : { height }">
			<p
				v-if="loading"
				class="m-auto text-[calc(13px*var(--ui-small-fs))] text-bone/45">
				正在加载规则书…
			</p>
			<p
				v-else-if="error"
				class="m-auto text-[calc(13px*var(--ui-small-fs))] text-rose-200/80">
				{{ error }}
			</p>
			<canvas
				v-else
				ref="canvasRef"
				class="pdf-canvas mx-auto block rounded bg-white shadow-[0_12px_40px_-20px_rgba(0,0,0,0.9)]" />
		</div>

		<div
			v-if="!loading && !error"
			class="mt-2 flex shrink-0 flex-wrap items-center justify-center gap-2 text-[calc(12px*var(--ui-small-fs))] text-bone/60">
			<button
				type="button"
				class="press cursor-pointer rounded-full border border-line bg-white/[0.03] px-2.5 py-1 hover:border-line-strong hover:text-bone disabled:cursor-not-allowed disabled:opacity-30"
				:disabled="page <= 1"
				@click="go(-1)">
				上一页
			</button>
			<span class="tabular-nums">{{ page }} / {{ total }}</span>
			<button
				type="button"
				class="press cursor-pointer rounded-full border border-line bg-white/[0.03] px-2.5 py-1 hover:border-line-strong hover:text-bone disabled:cursor-not-allowed disabled:opacity-30"
				:disabled="page >= total"
				@click="go(1)">
				下一页
			</button>
			<span class="mx-1 h-3.5 w-px bg-line" aria-hidden="true" />
			<button
				type="button"
				class="press cursor-pointer rounded-full border border-line bg-white/[0.03] px-2.5 py-1 hover:border-line-strong hover:text-bone disabled:cursor-not-allowed disabled:opacity-30"
				:disabled="zoom <= 0.6"
				@click="setZoom(zoom - 0.2)">
				−
			</button>
			<span class="min-w-9 text-center tabular-nums">{{ Math.round(zoom * 100) }}%</span>
			<button
				type="button"
				class="press cursor-pointer rounded-full border border-line bg-white/[0.03] px-2.5 py-1 hover:border-line-strong hover:text-bone disabled:cursor-not-allowed disabled:opacity-30"
				:disabled="zoom >= 2.2"
				@click="setZoom(zoom + 0.2)">
				＋
			</button>
		</div>
	</div>
</template>

<style scoped>
.pdf-stage {
	scrollbar-width: thin;
	scrollbar-color: rgb(242 239 231 / 0.22) transparent;
}
.pdf-stage::-webkit-scrollbar {
	width: 6px;
	height: 6px;
}
.pdf-stage::-webkit-scrollbar-thumb {
	border-radius: 999px;
	background: rgb(242 239 231 / 0.22);
}
.pdf-stage::-webkit-scrollbar-track {
	background: transparent;
}
</style>
