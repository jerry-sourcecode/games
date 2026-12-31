<script setup lang="ts">
withDefaults(
	defineProps<{
		title: string;
		eyebrow?: string;
		hint?: string;
		maxWidth?: string;
		closable?: boolean;
	}>(),
	{ maxWidth: "560px", closable: true },
);

const show = defineModel<boolean>("show", { default: false });
const emit = defineEmits<{ close: [] }>();

function close() {
	show.value = false;
	emit("close");
}
</script>

<template>
	<Teleport to="body">
		<Transition name="resist-modal">
			<div
				v-if="show"
				class="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/78 px-3 py-6 backdrop-blur-sm sm:items-center"
				role="dialog"
				aria-modal="true"
				@click.self="closable && close()">
				<div
					class="resist-modal-panel my-auto w-[min(94vw,var(--rm-max))] rounded-3xl border border-white/10 bg-[#120d0b] p-5 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.95)]"
					:style="{ '--rm-max': maxWidth }">
					<header class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p
								v-if="eyebrow"
								class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.2em] text-[#f1a66a]/75">
								{{ eyebrow }}
							</p>
							<h2
								class="mt-0.5 text-[calc(16.5px*var(--ui-fs))] leading-6 font-semibold text-white">
								{{ title }}
							</h2>
							<p
								v-if="hint"
								class="mt-1 text-[calc(14px*var(--ui-fs))] leading-5 text-white/50">
								{{ hint }}
							</p>
						</div>
						<button
							v-if="closable"
							type="button"
							class="shrink-0 cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(14px*var(--ui-fs))] text-white/60 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="close">
							关闭
						</button>
					</header>

					<div class="mt-4">
						<slot />
					</div>
				</div>
			</div>
		</Transition>
	</Teleport>
</template>

<style scoped>
.resist-modal-enter-active,
.resist-modal-leave-active {
	transition:
		opacity 180ms ease,
		transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.resist-modal-enter-from,
.resist-modal-leave-to {
	opacity: 0;
	transform: translateY(12px) scale(0.985);
}
@media (prefers-reduced-motion: reduce) {
	.resist-modal-enter-active,
	.resist-modal-leave-active {
		transition: none;
	}
}
</style>
