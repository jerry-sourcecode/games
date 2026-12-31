<script setup lang="ts">
import { useRouter } from "vue-router";

const props = withDefaults(
	defineProps<{
		/** 按钮文案，默认「游戏广场」 */
		label?: string;
	}>(),
	{ label: "游戏广场" },
);

const router = useRouter();

function backHome() {
	void router.push("/");
}
</script>

<template>
	<button
		type="button"
		class="press replay-allow cursor-pointer group flex w-fit items-center gap-2 rounded-full border border-line bg-white/[0.03] py-1.5 pr-4 pl-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-bone/55 backdrop-blur hover:border-line-strong hover:bg-white/[0.06] hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
		:title="`回到${props.label}`"
		@click="backHome">
		<span
			class="grid h-6 w-6 place-items-center rounded-full border border-line bg-white/[0.04] transition-transform duration-300 group-hover:-translate-x-0.5"
			aria-hidden="true">
			<svg
				viewBox="0 0 24 24"
				class="h-3 w-3"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round">
				<path d="M15 6l-6 6 6 6" />
			</svg>
		</span>
		{{ props.label }}
	</button>
</template>
