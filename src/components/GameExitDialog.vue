<script setup lang="ts">
withDefaults(
	defineProps<{
		show: boolean;
		title?: string;
		subtitle?: string;
	}>(),
	{
		title: "退出游戏",
		subtitle: "当前进度会自动保存，之后可在设置页面继续。",
	},
);

const emit = defineEmits<{ cancel: []; setup: []; home: [] }>();
</script>

<template>
	<Teleport to="body">
		<Transition
			enter-active-class="transition-opacity duration-150"
			leave-active-class="transition-opacity duration-150"
			enter-from-class="opacity-0"
			leave-to-class="opacity-0">
			<div
				v-if="show"
				class="fixed inset-0 z-[100] grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
				role="dialog"
				aria-modal="true"
				@click.self="emit('cancel')">
				<div
					class="w-full max-w-[420px] rounded-2xl border border-white/10 bg-[#0c0f18] p-4 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.95)]">
					<p
						class="text-[calc(16px*var(--ui-fs))] font-semibold text-white">
						{{ title }}
					</p>
					<p
						class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/45">
						{{ subtitle }}
					</p>
					<div class="mt-4 flex flex-wrap items-center justify-end gap-2">
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="emit('cancel')">
							取消
						</button>
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] text-white/70 transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="emit('setup')">
							返回设置
						</button>
						<button
							type="button"
							class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
							@click="emit('home')">
							返回游戏主页
						</button>
					</div>
				</div>
			</div>
		</Transition>
	</Teleport>
</template>
