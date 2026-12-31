<script setup lang="ts">
import { computed } from "vue";
import { SPECIALTY_META, SLOT_META, findItem, findSkill, type ItemDef } from "../data/cards";
import type { GearSlots } from "../game/types";
import IhCard from "./ih-card.vue";

const props = defineProps<{
    heroId: string;
    heroName: string;
    specialty: keyof typeof SPECIALTY_META;
    life: number;
    maxLife: number;
    energy: number;
    maxEnergy: number;
    rations: number;
    gold: number;
    poison: number;
    morality: number;
    weight: number;
    encumbrance: number;
    gear: GearSlots;
    skills: string[];
    blessings: number;
    fannyPack?: ItemDef | null;
}>();

const emit = defineEmits<{ zoom: [string]; unequip: [keyof GearSlots] }>();

const SLOTS: (keyof GearSlots)[] = ["PH", "OH", "2H", "HD", "BD"];

/** 拿着双手武器时只显示双手槽，否则显示主手 / 副手两槽 */
const twoHanded = computed(() => Boolean(props.gear["2H"]));

const slotItems = computed(() =>
    SLOTS.filter((slot) =>
        slot === "2H" ? twoHanded.value : slot === "PH" || slot === "OH" ? !twoHanded.value : true,
    ).map((slot) => ({ slot, item: props.gear[slot] ? findItem(props.gear[slot]!) : null })),
);

const skillTags = computed(() =>
    props.skills.map((id) => ({ id, name: findSkill(id)?.name ?? id })),
);

const stats = computed(() => [
    { label: "生命", value: `${props.life}/${props.maxLife}`, tone: "text-rose-200", bg: "bg-rose-500/12" },
    { label: "能量", value: `${props.energy}/${props.maxEnergy}`, tone: "text-fuchsia-200", bg: "bg-fuchsia-500/12" },
    { label: "口粮", value: String(props.rations), tone: "text-orange-200", bg: "bg-orange-500/12" },
    { label: "金币", value: String(props.gold), tone: "text-amber-200", bg: "bg-amber-500/12" },
    { label: "毒素", value: String(props.poison), tone: "text-lime-200", bg: "bg-lime-500/12" },
    { label: "道德", value: String(props.morality), tone: "text-sky-200", bg: "bg-sky-500/12" },
]);
</script>

<template>
    <div class="flex flex-wrap items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.025] p-2.5">
        <IhCard :id="props.heroId" :width="128" :badge="SPECIALTY_META[props.specialty]" tone="#f59e0b" @zoom="emit('zoom', $event)" />

        <div class="min-w-[210px] flex-1 space-y-2">
            <div class="flex items-baseline justify-between gap-2">
                <p class="text-[calc(15px*var(--ui-fs))] font-semibold text-white">{{ props.heroName }}</p>
                <p class="text-[calc(11.5px*var(--ui-small-fs))] text-white/35 tabular-nums">
                    负重 {{ props.weight }}/{{ props.encumbrance }}
                    <span
                        v-if="props.weight > props.encumbrance"
                        class="ml-1 text-rose-300">超重</span>
                </p>
            </div>

            <div class="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                <div
                    v-for="stat in stats"
                    :key="stat.label"
                    class="rounded-lg px-2 py-1"
                    :class="stat.bg">
                    <p class="text-[calc(10px*var(--ui-small-fs))] text-white/35">{{ stat.label }}</p>
                    <p class="text-[calc(13px*var(--ui-small-fs))] font-semibold tabular-nums" :class="stat.tone">
                        {{ stat.value }}
                    </p>
                </div>
            </div>

            <div
                class="grid grid-cols-2 gap-x-2 gap-y-1"
                :class="twoHanded ? 'sm:grid-cols-3' : 'sm:grid-cols-5'">
                <div
                    v-for="row in slotItems"
                    :key="row.slot"
                    class="rounded-lg border px-2 py-1 transition-colors"
                    :class="row.item ? 'border-white/15 bg-white/[0.05]' : 'border-white/8 bg-white/[0.02]'">
                    <p class="text-[calc(10px*var(--ui-small-fs))] text-white/30">
                        {{ SLOT_META[row.slot].label }}
                    </p>
                    <button
                        v-if="row.item"
                        type="button"
                        class="block w-full cursor-pointer truncate text-left text-[calc(11.5px*var(--ui-small-fs))] text-white/75 hover:text-white"
                        :title="row.item.text"
                        @click="emit('zoom', row.item.id)">
                        {{ row.item.name }}
                    </button>
                    <p v-else class="text-[calc(11.5px*var(--ui-small-fs))] text-white/20">空</p>
                </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
                <button
                    v-for="skill in skillTags"
                    :key="skill.id"
                    type="button"
                    class="cursor-pointer rounded-md border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-emerald-200/80 transition-colors hover:border-emerald-300/50 hover:text-emerald-100 focus-visible:outline-none"
                    :title="`查看 ${skill.name} 技能卡`"
                    @click="emit('zoom', skill.id)">
                    {{ skill.name }}
                </button>
                <span
                    v-if="props.blessings > 0"
                    class="rounded-md border border-violet-400/25 bg-violet-400/10 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-violet-200/80">
                    祝福 ×{{ props.blessings }}
                </span>
                <button
                    v-if="props.fannyPack"
                    type="button"
                    class="cursor-pointer rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-amber-200/85 transition-colors hover:border-amber-300/60 focus-visible:outline-none"
                    :title="`${props.fannyPack.name}：始终装备，背包里最重的 3 件物品不计负重`"
                    @click="emit('zoom', props.fannyPack.id)">
                    {{ props.fannyPack.name }} · 最重 3 件
                </button>
            </div>
        </div>
    </div>
</template>
