<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import {
	closeDiceTable,
	diceRolling,
	diceSettled,
	mountDiceTable,
	unmountDiceTable,
} from "../data/diceTable";

const tableRef = useTemplateRef<HTMLElement>("tableRef");

onMounted(() => {
	if (tableRef.value) mountDiceTable(tableRef.value);
});

onBeforeUnmount(() => {
	unmountDiceTable();
});
</script>

<template>
	<Teleport to="body">
		<div
			class="fixed inset-0 z-[75] grid place-items-center px-3 transition-opacity duration-300"
			:class="diceRolling ? 'opacity-100' : 'pointer-events-none opacity-0'">
			<div class="flex w-[min(94vw,620px)] flex-col items-center gap-3">
				<div
					ref="tableRef"
					class="h-[min(66vh,560px)] w-full overflow-hidden rounded-2xl border border-amber-300/25 bg-gradient-to-b from-amber-950/60 to-black/85 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.95)]" />

				<div class="flex h-9 items-center justify-center">
					<p
						v-if="!diceSettled"
						class="text-[calc(12px*var(--ui-fs))] tracking-[0.22em] text-white/45">
						投掷中…
					</p>
					<button
						v-else
						type="button"
						class="rounded-full bg-amber-400 px-6 py-2 text-[calc(13.5px*var(--ui-fs))] font-semibold text-[#1a1204] shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
						@click="closeDiceTable()">
						关闭骰盘
					</button>
				</div>
			</div>
		</div>
	</Teleport>
</template>
