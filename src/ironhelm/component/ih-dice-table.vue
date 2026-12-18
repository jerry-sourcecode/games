<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import {
    closeDiceTable,
    diceRolling,
    diceSettled,
    lastValues,
    mountDiceTable,
    unmountDiceTable,
} from "../game/diceTable";

/** 3D 骰盘容器 */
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
            <div class="flex w-[min(94vw,640px)] flex-col items-center gap-3">
                <!-- 桌面：木纹底 + 内阴影，让物理骰子看起来落在桌面上而不是黑箱里 -->
                <div
                    class="relative h-[min(66vh,560px)] w-full overflow-hidden rounded-2xl border border-amber-300/25 [background:linear-gradient(168deg,#7a5731_0%,#5c4025_34%,#3c2a17_66%,#241809_100%)] shadow-[0_40px_100px_-30px_rgba(0,0,0,0.95)]">
                    <!-- 桌沿：一圈内阴影，让骰子看起来是在桌面里滚 -->
                    <div
                        class="pointer-events-none absolute inset-0 [box-shadow:inset_0_30px_50px_-32px_rgba(0,0,0,0.85),inset_0_-40px_60px_-36px_rgba(0,0,0,0.9),inset_0_0_0_1px_rgba(251,191,36,0.1)]" />
                    <div ref="tableRef" class="absolute inset-0" />
                </div>

                <div class="flex h-9 items-center justify-center gap-3">
                    <template v-if="!diceSettled">
                        <p class="text-[calc(12px*var(--ui-fs))] tracking-[0.22em] text-amber-100/50">
                            投掷中…
                        </p>
                    </template>
                    <template v-else>
                        <p class="text-[calc(13px*var(--ui-fs))] tabular-nums text-amber-100/70">
                            点数 {{ lastValues.join(" · ") }}
                        </p>
                        <button
                            type="button"
                            class="rounded-full bg-amber-300 px-5 py-2 text-[calc(13.5px*var(--ui-fs))] font-semibold text-[#14060f] shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
                            @click="closeDiceTable()">
                            收骰，继续
                        </button>
                    </template>
                </div>
            </div>
        </div>
    </Teleport>
</template>
