<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { WEAKNESS_META, type ItemDef } from "../data/cards";
import type { CombatState } from "../game/types";
import IhCard from "./ih-card.vue";

const props = defineProps<{
    combat: CombatState;
    energy: number;
    life: number;
    weapon: string;
    items: ItemDef[];
    canBlock: boolean;
    canFrenzy: boolean;
    /** 食人魔之力腰带：本层还没用过 */
    belt: boolean;
    /** 已装备厄运承负者一类的「以生命代能量」装备 */
    payLife: boolean;
    /** 技能「徒手格斗」：无需武器也能投能量掷骰，徒手底伤 2 */
    unarmedCombat?: boolean;
    /** 宝箱怪等可贿赂避战的费用 */
    bribe?: {
        label: string;
        rations: number;
        gold: number;
        affordable: boolean;
    } | null;
    /** 格拉斯戈之刺：初始伤害前可先射一箭 */
    sting: boolean;
    /** 生命汲取：可花 2 能量造成并回复 1d6 */
    lifeDrain: boolean;
    /** 可花 1 枚祝福标记避战 */
    blessingAvoid: boolean;
    /** 鞭子：可跳过反击立即再攻击一次 */
    extraStrike: boolean;
    /** 巨型蜘蛛：下一次攻击额外消耗的能量 */
    tax?: number;
    /** 汲取之盾：每层一次，初始阶段可完全格挡并回血 */
    drainShield?: boolean;
    /** 邪教徒斗篷：每层一次，可避开基础生命 ≤5 的敌人 */
    cloakAvoid?: boolean;
    /** 背包里有亡灵药水 */
    undeadPotion?: boolean;
    /** 亡灵药水可消灭当前敌人（亡灵且基础生命 ≤5） */
    undeadKillOk?: boolean;
    /** 背包里有魔法橡果且当前不是首领战 */
    magicAcorn?: boolean;
    /** 贪婪双手剑：可花 1 金币多掷 1 颗骰子 */
    greedy?: boolean;
    /** 莫洛克：可弃火把 / 用油灯直接击败 */
    torchKill?: boolean;
    /** 相位移动：可消耗 1 能量闪避这次反击 */
    phaseShift?: boolean;
    /** 狂怒拳：敌人生命 ≤3 时可消耗 1 能量一击击败 */
    rageFist?: boolean;
    reroll: {
        indices: number[];
        reasons: string[];
        full?: boolean;
        cost?: number;
        flip?: boolean;
        farzad?: boolean;
        skull?: boolean;
        lucky?: boolean;
    } | null;
}>();

const emit = defineEmits<{
    initial: [];
    block: [];
    strike: [number, boolean, boolean, boolean, boolean];
    counter: [];
    useItem: [string];
    zoom: [string];
    reroll: [boolean, boolean, boolean, boolean];
    sting: [];
    lifeDrain: [];
    blessingAvoid: [];
    whipAgain: [];
    luckySelf: [];
    torchKill: [];
    phaseShift: [];
    rageFist: [];
    drainShield: [];
    cloakAvoid: [];
    undeadKill: [];
    undeadMark: [];
    magicAcorn: [];
    bribe: [];
}>();

const energyPick = ref(1);
const frenzy = ref(false);
const useBelt = ref(false);
const useLife = ref(false);
const useGreedy = ref(false);
/** 有主手武器或学会「徒手格斗」时都能投入能量掷骰 */
const canRollDice = computed(() => Boolean(props.weapon) || Boolean(props.unarmedCombat));
const bareFlatDamage = computed(() =>
    props.unarmedCombat ? 2 : props.weapon === "拳刃" ? 2 : 1,
);

const lifePct = computed(() =>
    Math.max(0, Math.min(100, Math.round((props.combat.life / props.combat.maxLife) * 100))),
);
const weak = computed(() => WEAKNESS_META[props.combat.weak]);
/** 可投入的最大骰数：用生命代能量时按生命计算，否则按能量（扣除蜘蛛留下的额外耗能） */
const maxEnergy = computed(() => {
    if (useLife.value && props.payLife) {
        return Math.min(3, Math.floor(Math.max(0, props.life - 1) / 2));
    }
    return Math.min(3, Math.max(0, props.energy - (props.tax ?? 0)));
});

/** 能量 / 生命变少后，选中的骰数要跟着回退，否则会发出用不出来的骰数 */
watch(maxEnergy, (value) => {
    if (energyPick.value > value) energyPick.value = Math.max(1, value);
});
watch(
    () => props.payLife,
    (value) => {
        if (!value) useLife.value = false;
    },
);
watch(
    () => props.belt,
    (value) => {
        if (!value) useBelt.value = false;
    },
);
watch(
    () => props.greedy,
    (value) => {
        if (!value) useGreedy.value = false;
    },
);
const combatItems = computed(() =>
    props.items.filter(
        (item) =>
            item.heal ||
            item.energyGain ||
            item.discardDamage ||
            item.avoidFight ||
            item.avoidUndeadAttack ||
            item.refillableHeal ||
            item.witchesBread ||
            item.holyGrenade ||
            item.lifeCapsule,
    ),
);

const stepText = computed(() => {
    switch (props.combat.step) {
        case "initial":
            return props.combat.ignoreInitial ? "伏击先手：敌人的初始伤害被无视，直接轮到你攻击" : "敌人准备攻击：先掷 2d6 承受初始伤害";
        case "player":
            return "轮到你攻击：投入能量换骰子";
        case "counter":
            return "敌人反击：掷 2d6";
        default:
            return "";
    }
});
</script>

<template>
    <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-start gap-3">
            <IhCard
                :id="props.combat.enemyId"
                :width="168"
                :badge="props.combat.boss ? 'BOSS' : props.combat.code"
                tone="#f43f5e"
                @zoom="emit('zoom', $event)" />

            <div class="min-w-[190px] flex-1 space-y-2">
                <div class="flex items-baseline justify-between gap-2">
                    <p class="text-[calc(17px*var(--ui-fs))] font-semibold text-white">
                        {{ props.combat.name }}
                    </p>
                    <p class="text-[calc(12px*var(--ui-small-fs))] text-white/35 tabular-nums">
                        第 {{ props.combat.round }} 轮
                    </p>
                </div>

                <div>
                    <div class="flex items-center justify-between text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
                        <span>生命</span>
                        <span class="tabular-nums">{{ props.combat.life }} / {{ props.combat.maxLife }}</span>
                    </div>
                    <div class="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                        <div
                            class="h-full rounded-full bg-gradient-to-r from-rose-500 to-rose-400 transition-all"
                            :style="{ width: `${lifePct}%` }" />
                    </div>
                </div>

                <div class="flex flex-wrap gap-1.5 text-[calc(11.5px*var(--ui-small-fs))]">
                    <span class="rounded-md bg-sky-500/12 px-2 py-0.5 text-sky-200/85">伤害 {{ props.combat.damage }}</span>
                    <span class="rounded-md bg-emerald-500/12 px-2 py-0.5 text-emerald-200/85">护甲 {{ props.combat.armor }}</span>
                    <span
                        class="rounded-md px-2 py-0.5"
                        :style="{ background: `${weak.color}22`, color: weak.color }">
                        弱点 {{ weak.label }}
                    </span>
                    <span v-if="props.combat.gold" class="rounded-md bg-amber-400/12 px-2 py-0.5 text-amber-200/85">
                        金币 {{ props.combat.gold }}
                    </span>
                </div>

                <div
                    v-if="props.combat.dice.length"
                    class="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5">
                    <span
                        v-for="(die, index) in props.combat.dice"
                        :key="index"
                        class="grid h-6 w-6 place-items-center rounded-[5px] bg-white text-[calc(12px*var(--ui-small-fs))] font-bold text-black tabular-nums">
                        {{ die }}
                    </span>
                    <span class="text-[calc(12px*var(--ui-small-fs))] text-white/55 tabular-nums">
                        合计 {{ props.combat.total }}
                    </span>
                </div>

                <div
                    v-if="props.combat.lines.length"
                    class="replay-scroll ih-scroll max-h-24 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-white/8 bg-black/20 px-2.5 py-1.5">
                    <p
                        v-for="(line, index) in props.combat.lines"
                        :key="index"
                        class="text-[calc(11px*var(--ui-small-fs))] leading-4 text-white/40">
                        {{ line }}
                    </p>
                </div>
            </div>
        </div>

        <div class="rounded-2xl border border-white/10 bg-white/[0.025] px-3 py-2.5">
            <p class="text-[calc(12px*var(--ui-small-fs))] text-white/45">{{ stepText }}</p>
            <p
                v-if="(props.tax ?? 0) > 0"
                class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-rose-300/85">
                巨型蜘蛛的毒牙：你的下一次攻击额外消耗 {{ props.tax }} 点能量
            </p>

            <div v-if="props.combat.step === 'initial'" class="mt-2 flex flex-wrap gap-2">
                <button
                    type="button"
                    class="rounded-full bg-rose-400 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#1c0509] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    @click="emit('initial')">
                    承受初始攻击
                </button>
				<button
					v-if="props.drainShield"
					type="button"
					class="rounded-full border border-teal-300/45 bg-teal-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-teal-100 transition-colors hover:border-teal-200/70 focus-visible:outline-none"
					@click="emit('drainShield')">
					汲取之盾：完全格挡并恢复 3 点生命（每层一次）
				</button>
				<button
					v-if="props.torchKill"
					type="button"
					class="rounded-full border border-amber-300/45 bg-amber-300/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-amber-100 transition-colors hover:border-amber-200/70 focus-visible:outline-none"
					@click="emit('torchKill')">
					弃掉火把（或用一次油灯）直接击败它
				</button>
                <button
                    v-if="props.sting"
                    type="button"
                    class="rounded-full border border-amber-300/45 bg-amber-300/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-amber-100 transition-colors hover:border-amber-200/70 focus-visible:outline-none"
                    @click="emit('sting')">
                    格拉斯戈之刺：先射一箭（每层一次）
                </button>
                <button
                    v-if="props.lifeDrain"
                    type="button"
                    class="rounded-full border border-violet-300/45 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-100 transition-colors hover:border-violet-200/70 focus-visible:outline-none"
                    @click="emit('lifeDrain')">
                    生命汲取：花 2 能量，1d6 伤害并回血
                </button>
                <button
                    v-if="props.blessingAvoid"
                    type="button"
                    class="rounded-full border border-emerald-300/45 bg-emerald-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-100 transition-colors hover:border-emerald-200/70 focus-visible:outline-none"
                    @click="emit('blessingAvoid')">
                    花 1 枚祝福避开这场战斗
                </button>
                <button
                    v-if="props.bribe"
                    type="button"
                    class="rounded-full border border-amber-300/45 bg-amber-300/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-amber-100 transition-colors hover:border-amber-200/70 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none"
                    :disabled="!props.bribe.affordable"
                    @click="emit('bribe')">
                    {{ props.bribe.label }}（避免战斗并洗回牌库）
                </button>
                <button
                    v-if="props.canBlock"
                    type="button"
                    class="rounded-full border border-white/12 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/70 transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
                    @click="emit('block')">
                    格挡（1d6 试挡）
                </button>
            </div>

            <div
                v-if="props.reroll"
                class="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-2.5 py-2">
                <span class="text-[calc(12px*var(--ui-small-fs))] text-amber-100/85">
                    <template v-if="props.reroll.full">
                        {{ props.reroll.reasons.join(" + ") }}：可再消耗
                        {{ props.reroll.cost ?? 1 }} 点能量重掷全部
                        {{ props.reroll.indices.length }} 颗骰子（必须接受新结果）
                    </template>
                    <template v-else-if="props.reroll.indices.length">
                        {{ props.reroll.reasons.join(" + ") }}：这一掷有
                        {{ props.reroll.indices.length }} 颗骰子可以重掷
                    </template>
                    <template v-else>
                        这一掷可以翻面一颗骰子{{
                            props.reroll.farzad ? "，或让法尔扎德重掷全部" : ""
                        }}{{ props.reroll.skull ? "，或用头骨重掷全部" : "" }}{{
                            props.reroll.lucky ? "，或弃幸运药水重掷全部" : ""
                        }}
                    </template>
                </span>
                <button
                    v-if="props.reroll.indices.length && !props.reroll.full"
                    type="button"
                    class="rounded-full bg-amber-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    @click="emit('reroll', true, false, false, false)">
                    重掷 {{ props.reroll.indices.length }} 颗
                </button>
                <button
                    v-if="props.reroll.full"
                    type="button"
                    class="rounded-full bg-amber-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    @click="emit('reroll', true, false, false, false)">
                    重掷全部（-{{ props.reroll.cost ?? 1 }} 能量）
                </button>
                <button
                    v-if="props.reroll.flip"
                    type="button"
                    class="rounded-full border border-sky-300/45 bg-sky-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-100 transition-colors hover:border-sky-200/70 focus-visible:outline-none"
                    @click="emit('reroll', true, true, false, false)">
                    翻面最低骰（1↔6，每层一次）
                </button>
                <button
                    v-if="props.reroll.farzad"
                    type="button"
                    class="rounded-full border border-violet-300/45 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-100 transition-colors hover:border-violet-200/70 focus-visible:outline-none"
                    @click="emit('reroll', true, false, true, false)">
                    法尔扎德：重掷全部（每层一次）
                </button>
                <button
                    v-if="props.reroll.skull"
                    type="button"
                    class="rounded-full border border-emerald-300/45 bg-emerald-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-100 transition-colors hover:border-emerald-200/70 focus-visible:outline-none"
                    @click="emit('reroll', true, false, false, true)">
                    头骨：重掷全部（每层一次）
                </button>
                <button
                    v-if="props.reroll.lucky"
                    type="button"
                    class="rounded-full border border-fuchsia-300/45 bg-fuchsia-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-fuchsia-100 transition-colors hover:border-fuchsia-200/70 focus-visible:outline-none"
                    @click="emit('luckySelf')">
                    幸运药水：重掷全部己方骰子（弃牌）
                </button>
                <button
                    type="button"
                    class="rounded-full border border-white/12 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none"
                    @click="emit('reroll', false, false, false, false)">
                    就这样
                </button>
            </div>

            <div
                v-if="props.combat.step === 'player' && !props.reroll"
                class="mt-2 flex flex-wrap items-center gap-2">
                <div
                    v-if="canRollDice"
                    class="flex items-center gap-1 rounded-full border border-white/10 bg-black/30 p-1">
                    <button
                        v-for="n in 3"
                        :key="n"
                        type="button"
                        class="rounded-full px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] tabular-nums transition-colors focus-visible:outline-none"
                        :class="
                            energyPick === n
                                ? 'bg-amber-300 font-semibold text-[#14060f]'
                                : n <= maxEnergy
                                  ? 'text-white/60 hover:text-white'
                                  : 'text-white/20'
                        "
                        :disabled="n > maxEnergy"
                        @click="energyPick = n">
                        {{ n }} 骰
                    </button>
                </div>

                <button
                    v-if="props.canFrenzy && canRollDice"
                    type="button"
                    class="rounded-full border px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
                    :class="
                        frenzy
                            ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                            : 'border-white/10 bg-white/5 text-white/45 hover:text-white'
                    "
                    @click="frenzy = !frenzy">
                    狂暴 +1 骰（-2 生命）
                </button>

                <button
                    v-if="props.belt && canRollDice && energyPick > 0"
                    type="button"
                    class="rounded-full border px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
                    :class="
                        useBelt
                            ? 'border-amber-300/60 bg-amber-300/15 text-amber-200'
                            : 'border-white/10 bg-white/5 text-white/45 hover:text-white'
                    "
                    @click="useBelt = !useBelt">
                    食人魔之力腰带：每骰 +2 伤害（每层一次）
                </button>

                <button
                    v-if="props.payLife && canRollDice && energyPick > 0"
                    type="button"
                    class="rounded-full border px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
                    :class="
                        useLife
                            ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                            : 'border-white/10 bg-white/5 text-white/45 hover:text-white'
                    "
                    @click="useLife = !useLife">
                    厄运承负者：以生命代能量（每骰 2 生命）
                </button>

                <button
                    v-if="props.greedy && canRollDice && energyPick > 0"
                    type="button"
                    class="rounded-full border px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
                    :class="
                        useGreedy
                            ? 'border-amber-300/60 bg-amber-300/15 text-amber-200'
                            : 'border-white/10 bg-white/5 text-white/45 hover:text-white'
                    "
                    @click="useGreedy = !useGreedy">
                    贪婪双手剑：花 1 金币多掷 1 骰
                </button>

                <button
                    v-if="canRollDice"
                    type="button"
                    class="rounded-full bg-amber-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    :disabled="maxEnergy < 1"
                    @click="emit('strike', Math.min(energyPick, maxEnergy), frenzy, useBelt, useLife, useGreedy)">
                    {{ props.weapon ? `用${props.weapon}攻击` : "徒手格斗：掷骰攻击" }}
                </button>

				<button
					v-if="props.rageFist"
					type="button"
					class="rounded-full border border-orange-300/45 bg-orange-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-orange-100 transition-colors hover:border-orange-200/70 focus-visible:outline-none"
					@click="emit('rageFist')">
					狂怒拳：消耗 1 点能量打出 3 点伤害（每层一次）
				</button>

				<button
					type="button"
					class="rounded-full px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    :class="
                        canRollDice
                            ? 'border border-white/12 bg-white/5 text-white/55 hover:border-white/25 hover:text-white'
                            : 'bg-amber-300 text-[#14060f]'
                    "
                    @click="emit('strike', 0, false, false, false, false)">
                    徒手一击（{{ bareFlatDamage }} 点）
                </button>
            </div>

            <p
                v-if="props.combat.step === 'player' && !canRollDice"
                class="mt-1.5 text-[calc(11px*var(--ui-small-fs))] text-white/30">
                手上没有主手武器，投入能量也没有骰子可掷，只能徒手打 1 点。
            </p>

            <div v-if="props.combat.step === 'counter'" class="mt-2 flex flex-wrap gap-2">
                <button
                    v-if="props.extraStrike"
                    type="button"
                    class="rounded-full bg-amber-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    @click="emit('whipAgain')">
                    鞭子：立即再攻击一次
                </button>
				<button
					v-if="props.phaseShift"
					type="button"
					class="rounded-full border border-sky-300/45 bg-sky-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-100 transition-colors hover:border-sky-200/70 focus-visible:outline-none"
					@click="emit('phaseShift')">
					相位移动：消耗 1 点能量闪避这次反击（每层一次）
				</button>
				<button
					type="button"
					class="rounded-full bg-rose-400 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#1c0509] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
					@click="emit('counter')">
					敌人反击
				</button>
            </div>

            <div
                v-if="props.cloakAvoid || props.undeadPotion || props.magicAcorn"
                class="mt-2 flex flex-wrap gap-2 border-t border-white/8 pt-2">
                <button
                    v-if="props.cloakAvoid"
                    type="button"
                    class="rounded-full border border-indigo-300/45 bg-indigo-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-indigo-100 transition-colors hover:border-indigo-200/70 focus-visible:outline-none"
                    @click="emit('cloakAvoid')">
                    邪教徒斗篷：避开这场战斗（每层一次）
                </button>
                <template v-if="props.undeadPotion">
                    <button
                        type="button"
                        class="rounded-full border border-violet-300/45 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-100 transition-colors hover:border-violet-200/70 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none"
                        :disabled="!props.undeadKillOk"
                        @click="emit('undeadKill')">
                        亡灵药水：消灭亡灵（基础生命 ≤5）
                    </button>
                    <button
                        type="button"
                        class="rounded-full border border-violet-300/45 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-100 transition-colors hover:border-violet-200/70 focus-visible:outline-none"
                        @click="emit('undeadMark')">
                        亡灵药水：敌人弱点变为亡灵
                    </button>
                </template>
                <button
                    v-if="props.magicAcorn"
                    type="button"
                    class="rounded-full border border-emerald-300/45 bg-emerald-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-100 transition-colors hover:border-emerald-200/70 focus-visible:outline-none"
                    @click="emit('magicAcorn')">
                    魔法橡果：直接击败当前敌人
                </button>
            </div>

            <div v-if="combatItems.length" class="mt-2 flex flex-wrap items-center gap-1.5">
                <span class="text-[calc(11px*var(--ui-small-fs))] text-white/25">可用：</span>
                <button
                    v-for="item in combatItems"
                    :key="item.id"
                    type="button"
                    class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(11.5px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none"
                    @click="emit('useItem', item.id)">
                    {{ item.name }}
                </button>
            </div>
        </div>
    </div>
</template>
