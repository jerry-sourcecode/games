<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";

/** 20 强三模组共用的移动端战报弹层（桌面端右侧栏常驻显示战斗日志） */
const props = withDefaults(
	defineProps<{
		show: boolean;
		title?: string;
		lines: string[];
		/** 与桌面端一致：最新一条在最上面 */
		reversed?: boolean;
		maxWidth?: string;
	}>(),
	{ title: "战报", reversed: false, maxWidth: "560px" },
);

const emit = defineEmits<{ "update:show": [boolean] }>();

const displayLines = computed(() =>
	props.reversed ? [...props.lines].reverse() : props.lines,
);

function close() {
	emit("update:show", false);
}

function onKey(event: KeyboardEvent) {
	if (event.key === "Escape") close();
}

watch(
	() => props.show,
	(value) => {
		if (typeof window === "undefined") return;
		if (value) window.addEventListener("keydown", onKey);
		else window.removeEventListener("keydown", onKey);
	},
);

onBeforeUnmount(() => {
	if (typeof window !== "undefined") window.removeEventListener("keydown", onKey);
});
</script>

<template>
	<Teleport to="body">
		<Transition name="fade">
			<div
				v-if="props.show"
				class="fixed inset-0 z-[86] flex items-center justify-center p-3 sm:p-6"
				role="dialog"
				aria-modal="true"
				:aria-label="props.title">
				<div
					class="absolute inset-0 bg-black/70 backdrop-blur-sm"
					@click="close" />
				<div
					class="relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0b0d13] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]"
					:style="{ maxWidth: props.maxWidth }">
					<header
						class="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3">
						<div class="min-w-0">
							<p
								class="text-[calc(15px*var(--ui-fs))] font-semibold text-white">
								{{ props.title }}
							</p>
							<p
								class="mt-0.5 text-[calc(12px*var(--ui-small-fs))] text-white/35">
								共 {{ props.lines.length }} 条
							</p>
						</div>
						<button
							type="button"
							class="shrink-0 cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="close">
							关闭
						</button>
					</header>
					<ul class="replay-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
						<li
							v-for="(line, index) in displayLines"
							:key="index"
							class="text-[calc(13px*var(--ui-small-fs))] leading-[1.65] text-white/55">
							{{ line }}
						</li>
						<li
							v-if="!displayLines.length"
							class="py-6 text-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
							还没发生什么。
						</li>
					</ul>
				</div>
			</div>
		</Transition>
	</Teleport>
</template>
