<script lang="ts">
/**
 * 两个模组共用的「背包」面板：点物品行使用、右侧按钮丢弃。
 * 只负责展示与派发事件，具体结算由各自 store 处理。
 */
export interface PanelItem {
	/** 唯一键，回传给父组件 */
	key: string;
	name: string;
	text: string;
	tag?: string;
	/** 不可点击使用（例如还没解锁的卡） */
	usable?: boolean;
}
</script>

<script setup lang="ts">
const props = withDefaults(
	defineProps<{
		items: PanelItem[];
		count?: number;
		cap?: number;
		empty?: string;
		/** 骸骨险境用更紧凑的字号 */
		compact?: boolean;
	}>(),
	{ empty: "还没有物品", compact: false },
);

const emit = defineEmits<{ use: [key: string]; discard: [key: string] }>();

function onUse(item: PanelItem) {
	if (item.usable === false) return;
	emit("use", item.key);
}
</script>

<template>
	<div class="shrink-0 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] p-3">
		<div class="flex items-center justify-between">
			<p
				class="tracking-wide text-emerald-200/70"
				:class="
					compact
						? 'text-[calc(14px*var(--ui-fs))]'
						: 'text-[calc(14.5px*var(--ui-fs))]'
				">
				背包
			</p>
			<span
				class="text-white/35"
				:class="
					compact
						? 'text-[calc(13px*var(--ui-small-fs))]'
						: 'text-[calc(13.5px*var(--ui-small-fs))]'
				">
				{{ count ?? items.length }}/{{ cap ?? "-" }}
			</span>
		</div>
		<p
			v-if="!items.length"
			class="mt-1 text-white/25"
			:class="
				compact
					? 'text-[calc(13px*var(--ui-small-fs))]'
					: 'text-[calc(13.5px*var(--ui-small-fs))]'
			">
			{{ empty }}
		</p>
		<ul class="mt-1 flex flex-col gap-1">
			<li
				v-for="item in items"
				:key="item.key"
				class="rounded-lg border border-white/10 bg-black/25 px-2 py-1 transition-colors"
				:class="
					item.usable === false
						? ''
						: 'cursor-pointer hover:border-emerald-300/40 hover:bg-emerald-400/[0.06]'
				"
				@click="onUse(item)">
				<div class="flex items-center justify-between gap-1">
					<span
						class="text-white/70"
						:class="
							compact
								? 'text-[calc(13px*var(--ui-small-fs))]'
								: 'text-[calc(14px*var(--ui-fs))]'
						">
						{{ item.name }}
						<span
							v-if="item.tag"
							class="text-white/35"
							:class="
								compact
									? 'text-[calc(12px*var(--ui-small-fs))]'
									: 'text-[calc(12.5px*var(--ui-small-fs))]'
							">
							{{ item.tag }}
						</span>
					</span>
					<button
						type="button"
						class="shrink-0 rounded border border-white/15 px-1.5 py-0.5 text-white/45 transition-colors hover:border-rose-300/50 hover:text-rose-200"
						:class="
							compact
								? 'text-[calc(12px*var(--ui-small-fs))]'
								: 'text-[calc(12.5px*var(--ui-small-fs))]'
						"
						title="丢弃这个物品"
						@click.stop="emit('discard', item.key)">
						丢弃
					</button>
				</div>
				<p class="mt-0.5 text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/35">
					{{ item.text }}
				</p>
			</li>
		</ul>
		<slot />
	</div>
</template>
