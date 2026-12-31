<script setup lang="ts">
import { computed } from "vue";
import { DIE_META, dieFaceImage } from "../core/dice";
import type { DieColor, DieState } from "../core/types";

/**
 * 两个模组共用的骰子区：上方「骰池」（按颜色分组，点击投入），
 * 下方「投入区」（已投入骰子，可多选，显示骰面）。默认插槽放各模组的操作按钮。
 */
const props = withDefaults(
	defineProps<{
		pool: DieState[];
		invested: DieState[];
		/** 投入区里已选中的骰子 id */
		selected?: string[];
		/** 骰盘正在滚动，投入区不显示骰面 */
		rolling?: boolean;
		compact?: boolean;
		/** 骰池是否可点（阶段限制） */
		poolEnabled?: boolean;
		/** 某颗骰子为什么不能投入，返回文字则禁用 */
		poolBlocked?: (die: DieState) => string | null;
		/** 这些颜色的骰子本场不可投入 */
		poolDisabledColors?: DieColor[];
		investedTitle?: string;
		idleHint?: string;
		showApplied?: boolean;
	}>(),
	{
		selected: () => [],
		rolling: false,
		compact: false,
		poolEnabled: true,
		poolDisabledColors: () => [],
		investedTitle: "投入区骰子",
		idleHint: "点击上方骰池投入骰子",
		showApplied: false,
	},
);

const emit = defineEmits<{
	"pool-click": [die: DieState];
	"invested-click": [die: DieState];
}>();

const small = computed(() => (props.compact ? "13.5px" : "14px"));
const appliedCount = computed(
	() => props.invested.filter((die) => die.used).length,
);

/** 骰池按颜色分组；固定按 黄/绿/蓝/紫/红 的顺序渲染，某色全部投入后行也不会消失 */
const DIE_COLORS: DieColor[] = ["yellow", "green", "blue", "purple", "red"];

const poolByColor = computed(() => {
	const groups = new Map<DieColor, DieState[]>();
	for (const color of DIE_COLORS) groups.set(color, []);
	for (const die of props.pool) {
		groups.get(die.color)?.push(die);
	}
	return groups;
});

function blockedReason(die: DieState) {
	if (!props.poolEnabled) return "当前阶段不能投入骰子";
	if (props.poolDisabledColors.includes(die.color)) {
		return `本场不可投入${DIE_META[die.color].label}色骰子`;
	}
	return props.poolBlocked?.(die) ?? null;
}
</script>

<template>
	<div class="bo-panel p-3">
		<p
			class="tracking-wide text-white/45"
			:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
			骰池
		</p>
		<div class="mt-2 flex flex-col gap-1.5">
			<div
				v-for="[color, dice] in poolByColor"
				:key="color"
				class="flex items-center gap-1.5">
				<span
					class="w-4 text-white/40"
					:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
					{{ DIE_META[color].label }}
				</span>
				<div class="flex flex-wrap items-center gap-1">
					<button
						v-for="die in dice"
						:key="die.id"
						type="button"
						class="bo-die grid h-7 w-7 place-items-center overflow-hidden rounded border disabled:opacity-40"
						:class="DIE_META[color].border"
						:style="{ backgroundColor: DIE_META[color].bg }"
						:disabled="!!blockedReason(die)"
						:title="
							blockedReason(die) ||
							`${DIE_META[color].label}骰 · ${DIE_META[color].hits} 个命中面`
						"
						@click="emit('pool-click', die)">
						<img
							:src="dieFaceImage(color, 'hit')"
							alt=""
							class="h-7 w-7 object-cover" />
					</button>
					<span
						v-if="!dice.length"
						class="text-white/20"
						:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
						—
					</span>
				</div>
			</div>
		</div>
		<p
			v-if="!pool.length"
			class="mt-1.5 text-white/30"
			:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
			骰池已全部投入
		</p>
	</div>

	<div class="bo-panel p-3">
		<p
			class="tracking-wide text-white/45"
			:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
			{{ investedTitle }}
		</p>
		<div v-if="invested.length" class="mt-2 flex flex-wrap gap-1">
			<button
				v-for="die in invested"
				:key="die.id"
				type="button"
				class="bo-die relative grid h-7 w-7 place-items-center overflow-hidden rounded border"
				:class="[
					selected.includes(die.id)
						? 'ring-2 ring-amber-300'
						: DIE_META[die.color].border,
					die.used ? 'opacity-75' : '',
				]"
				:style="{ backgroundColor: DIE_META[die.color].bg }"
				:title="die.used ? '已经应用过了' : DIE_META[die.color].label"
				@click="emit('invested-click', die)">
				<img
					v-if="die.face && !rolling"
					:src="dieFaceImage(die.color, die.face)"
					alt=""
					class="h-7 w-7 object-cover" />
				<span
					v-else-if="rolling"
					class="text-white/50"
					:style="{ fontSize: `calc(14.5px*var(--ui-fs))` }">
					?
				</span>
				<span
					v-else
					class="text-white/70"
					:style="{ fontSize: `calc(13px*var(--ui-small-fs))` }">
					{{ DIE_META[die.color].label }}
				</span>
				<span
					v-if="die.used && !rolling"
					class="absolute inset-0 grid place-items-center bg-black/50 font-bold text-emerald-300"
					:style="{ fontSize: `calc(14px*var(--ui-fs))` }">
					✓
				</span>
			</button>
		</div>
		<p
			v-else
			class="mt-1 leading-6 text-white/25"
			:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
			{{ idleHint }}
		</p>
		<p
			v-if="showApplied"
			class="mt-1.5 text-white/30"
			:style="{ fontSize: `calc(${small}*var(--ui-fs))` }">
			已应用 {{ appliedCount }} 颗
		</p>
		<slot />
	</div>
</template>
