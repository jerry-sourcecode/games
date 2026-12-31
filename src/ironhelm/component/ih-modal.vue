<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";

const props = withDefaults(
    defineProps<{
        show: boolean;
        title?: string;
        subtitle?: string;
        maxWidth?: string;
        closable?: boolean;
        /** 上层还有别的浮层（如卡图灯箱）时，Esc 应该先关那一层 */
        closeOnEsc?: boolean;
    }>(),
    { maxWidth: "640px", closable: true, closeOnEsc: true },
);

const emit = defineEmits<{ "update:show": [boolean]; close: [] }>();

function close() {
    if (!props.closable) return;
    emit("update:show", false);
    emit("close");
}

function onKey(event: KeyboardEvent) {
    if (event.key !== "Escape" || !props.closeOnEsc) return;
    close();
}

watch(
    () => props.show,
    (value) => {
        if (typeof document === "undefined") return;
        document.body.style.overflow = value ? "hidden" : "";
        if (value) window.addEventListener("keydown", onKey);
        else window.removeEventListener("keydown", onKey);
    },
);

onBeforeUnmount(() => {
    if (typeof document !== "undefined") document.body.style.overflow = "";
    window.removeEventListener("keydown", onKey);
});
</script>

<template>
    <Teleport to="body">
        <Transition name="fade">
            <div
                v-if="props.show"
                class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
                role="dialog"
                aria-modal="true">
                <div class="absolute inset-0 bg-black/70 backdrop-blur-sm" @click="close" />
                <div
                    class="relative max-h-[92dvh] w-full overflow-hidden rounded-2xl border border-white/12 bg-[#0b0d13] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]"
                    :style="{ maxWidth: props.maxWidth }">
                    <header
                        v-if="props.title"
                        class="flex items-start justify-between gap-3 border-b border-white/8 px-4 py-3">
                        <div class="min-w-0">
                            <p class="text-[calc(15px*var(--ui-fs))] font-semibold text-white">
                                {{ props.title }}
                            </p>
                            <p
                                v-if="props.subtitle"
                                class="mt-0.5 text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/40">
                                {{ props.subtitle }}
                            </p>
                        </div>
                        <button
                            v-if="props.closable"
                            type="button"
                            class="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
                            @click="close">
                            关闭
                        </button>
                    </header>
                    <div class="max-h-[80dvh] overflow-y-auto px-4 py-3">
                        <slot />
                    </div>
                    <footer v-if="$slots.footer" class="border-t border-white/8 px-4 py-3">
                        <slot name="footer" />
                    </footer>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>
