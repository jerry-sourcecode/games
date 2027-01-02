<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { cardOf } from "@/mk/data/cards";
import {
	ELEMENT_LABEL,
	KIND_LABEL,
	useMkGame,
	type Ctx,
} from "@/mk/game/store";
import { CRYSTAL_LABEL } from "@/mk/game/store";
import type {
	AttackPart,
	BlockPart,
	CardEffect,
	CrystalColor,
	Element,
	ManaColor,
	SidewaysMode,
} from "@/mk/data/types";

const props = withDefaults(
	defineProps<{
		hand: string[];
		crystals: Record<CrystalColor, number>;
		mana: Record<ManaColor, number>;
		disabled: boolean;
		layout?: "row" | "col";
		/** 当前行动上下文：非战斗 / 远程 / 格挡 / 攻击 */
		ctx?: Ctx;
	}>(),
	{ layout: "row", ctx: "outside" },
);

const emit = defineEmits<{
	play: [cardId: string, enhanced: boolean];
	sideways: [cardId: string, mode: SidewaysMode];
}>();

const game = useMkGame();
const items = computed(() =>
	props.hand.map((id) => ({ id, card: cardOf(id) })),
);

const CRYSTAL_COLOR: Record<CrystalColor, string> = {
	red: "#cf5a4e",
	blue: "#5b93dc",
	green: "#57a866",
	white: "#ddd6c0",
};
function canEnhance(crystal?: CrystalColor): boolean {
	return (
		!!crystal &&
		(props.crystals[crystal] > 0 ||
			props.mana[crystal] > 0 ||
			props.mana.gold >= 1)
	);
}

/* ---------- 效果文案（Popover 内展示） ---------- */
const MANA_NAME: Record<ManaColor, string> = {
	red: "红",
	blue: "蓝",
	green: "绿",
	white: "白",
	gold: "万能",
};
function fmtAttack(p: AttackPart): string {
	const el = p.element === "physical" ? "" : ELEMENT_LABEL[p.element];
	const kind = p.kind === "melee" ? "" : KIND_LABEL[p.kind];
	let txt = `${kind}${el}攻击 +${p.amount}`;
	const k: string[] = [];
	if (p.kill?.fame) k.push(`名望 +${p.kill.fame}`);
	if (p.kill?.reputation) k.push(`声誉 +${p.kill.reputation}`);
	if (p.kill?.crystalOnKill) k.push("按抗性获魔晶");
	if (k.length) txt += `（击杀：${k.join("、")}）`;
	return txt;
}
function fmtBlock(p: BlockPart): string {
	const el = p.element === "physical" ? "" : ELEMENT_LABEL[p.element];
	return `${el}格挡 +${p.amount}`;
}
const SPECIAL_TEXT: Record<string, string> = {
	"extra-source": "本回合可多取 1 颗魔力源骰子",
	"mana-draw":
		"拿取 1 颗魔力源骰子转为指定颜色，获得 2 点该色魔力（回合末不重掷放回）",
	concentration: "配合另一张牌免费发动其强化效果，数值 +3",
	"grail-basic": "每实际治疗 1 张，名望 +1",
	"grail-strong": "每实际治疗 1 张，抽 1 张牌",
	"infinite-red": "本回合无限红魔力",
	"infinite-blue": "本回合无限蓝魔力",
	"infinite-green": "本回合无限绿魔力",
	"infinite-white": "本回合无限白魔力",
	"cold-toughness": "按敌人能力/抗性数量额外寒冰格挡",
	"terrain-block": "格挡值＝所在地形移动消耗",
	"axe-discard": "可额外弃 1 张牌使攻击 +1",
};
function fmtEffect(eff?: CardEffect): string {
	if (!eff) return "—";
	const parts: string[] = [];
	if (eff.attacks?.length) parts.push(...eff.attacks.map(fmtAttack));
	if (eff.blocks?.length) parts.push(...eff.blocks.map(fmtBlock));
	if (eff.move) parts.push(`移动 ${eff.move}`);
	if (eff.influence) parts.push(`影响力 ${eff.influence}`);
	if (eff.reputation)
		parts.push(`声誉 ${eff.reputation > 0 ? "+" : ""}${eff.reputation}`);
	if (eff.fame) parts.push(`名望 ${eff.fame > 0 ? "+" : ""}${eff.fame}`);
	if (eff.draw) parts.push(`抽 ${eff.draw} 张`);
	if (eff.heal) parts.push(`治疗 ${eff.heal} 张创伤`);
	if (eff.crystal) parts.push(`获得 1 颗${CRYSTAL_LABEL[eff.crystal]}魔晶`);
	if (eff.mana) parts.push(`获得 1 点${MANA_NAME[eff.mana]}魔力`);
	if (eff.interactionFame) parts.push(`交涉中名望 +${eff.interactionFame}`);
	if (eff.interactionReputation)
		parts.push(`交涉中声誉 +${eff.interactionReputation}`);
	if (eff.swampCost1) parts.push("本回合沼泽移动消耗降为 1");
	if (eff.waterPassable) parts.push("本回合可穿越湖泊（消耗 1）");
	if (eff.influenceAsBlock)
		parts.push(
			`本回合可用影响力作为${ELEMENT_LABEL[eff.influenceAsBlock]}格挡`,
		);
	if (eff.moveBonusNext) parts.push(`下一张移动牌额外 +${eff.moveBonusNext}`);
	if (eff.moveBonusAll) parts.push(`本回合移动牌额外 +${eff.moveBonusAll}`);
	if (eff.harvest)
		parts.push(
			eff.harvest === 2
				? "本回合每次移动可弃 1 张牌换魔晶"
				: "本回合一次，移动时可弃 1 张牌换魔晶",
		);
	if (eff.reduceEnemyAttack) parts.push(`敌人攻击 -${eff.reduceEnemyAttack}`);
	if (eff.retain) parts.push("回合结束可弃 1 张牌将本牌收回手牌");
	if (eff.unyielding) parts.push("可先弃牌使数值获得加成");
	if (eff.special && SPECIAL_TEXT[eff.special])
		parts.push(SPECIAL_TEXT[eff.special]!);
	if (eff.choice?.length)
		parts.push(`${eff.choice.map((o) => o.label).join(" / ")}`);
	return parts.length ? parts.join(" · ") : "无可用效果";
}

/* ---------- 点击卡牌：Popover（基础效果 / 强化效果 / 横置） ---------- */
const activeIndex = ref<number | null>(null);
const activeItem = computed(() =>
	activeIndex.value === null
		? null
		: (items.value[activeIndex.value] ?? null),
);
const popRef = ref<HTMLElement | null>(null);
const popPos = ref({ left: 0, top: 0 });
let anchorRect: DOMRect | null = null;

/** 横置选项：非战斗只有移动/影响力；格挡阶段只有格挡；攻击阶段只有攻击；远程阶段不可横置 */
const SIDEWAYS_BY_CTX: Record<Ctx, { mode: SidewaysMode; label: string }[]> = {
	outside: [
		{ mode: "move", label: "移动 +1" },
		{ mode: "influence", label: "影响力 +1" },
	],
	ranged: [],
	block: [{ mode: "block", label: "格挡 +1" }],
	attack: [{ mode: "attack", label: "攻击 +1" }],
};
const sidewaysChoices = computed(() => SIDEWAYS_BY_CTX[props.ctx]);
/** 当前阶段可用的基础 / 强化效果（经过上下文裁剪） */
const baseEff = computed(() => {
	const c = activeItem.value?.card;
	if (!c) return null;
	return game.sanitizeEffect(c.effect, props.ctx);
});
const enhEff = computed(() => {
	const c = activeItem.value?.card;
	if (!c?.enhanced) return null;
	return game.sanitizeEffect(c.enhanced, props.ctx);
});

function closePopover() {
	activeIndex.value = null;
}
function positionPopover() {
	const el = popRef.value;
	const r = anchorRect;
	if (!el || !r) return;
	const vw = window.innerWidth;
	const vh = window.innerHeight;
	const pw = el.offsetWidth;
	const ph = el.offsetHeight;
	const margin = 10;
	const left = Math.max(
		margin,
		Math.min(vw - pw - margin, r.left + r.width / 2 - pw / 2),
	);
	let top = r.top - ph - 12;
	if (top < margin) top = Math.min(vh - ph - margin, r.bottom + 12);
	popPos.value = { left: Math.round(left), top: Math.round(top) };
}
function openPopover(index: number, anchorEl: HTMLElement) {
	activeIndex.value = index;
	anchorRect = anchorEl.getBoundingClientRect();
	popPos.value = {
		left: Math.round(anchorRect.left),
		top: Math.max(10, Math.round(anchorRect.top - 40)),
	};
	nextTick(positionPopover);
}
function onCardClick(index: number, event: MouseEvent) {
	if (props.disabled) return;
	if (activeIndex.value === index) {
		closePopover();
		return;
	}
	openPopover(index, event.currentTarget as HTMLElement);
}
function onCardKey(index: number, event: KeyboardEvent) {
	if (props.disabled) return;
	if (activeIndex.value === index) {
		closePopover();
		return;
	}
	openPopover(index, event.currentTarget as HTMLElement);
}

const isSpell = computed(() => activeItem.value?.card?.kind === "spell");
/** 基础效果是否可用（法术需有对应颜色魔力，魔晶不可代替） */
const baseOk = computed(() => {
	const c = activeItem.value?.card;
	if (!c || !baseEff.value) return false;
	if (c.kind === "spell") return !!c.crystal && game.spellCastable(c.crystal);
	return true;
});
/** 强化效果是否可支付：法术仅黑夜，需对应颜色魔力 + 1 点黑 / 万能魔力 */
const enhOk = computed(() => {
	const c = activeItem.value?.card;
	if (!c?.enhanced || !c.crystal || !enhEff.value) return false;
	if (c.kind === "spell") return game.spellStrongCastable(c.crystal);
	return canEnhance(c.crystal);
});
const enhanceBlocked = computed(() => {
	const c = activeItem.value?.card;
	if (!c || !c.enhanced || !c.crystal) return false;
	if (c.kind === "spell") return !game.spellStrongCastable(c.crystal);
	return !canEnhance(c.crystal);
});

function chooseBase() {
	const it = activeItem.value;
	if (!it?.card || props.disabled || !baseEff.value || !baseOk.value) return;
	const id = it.id;
	closePopover();
	emit("play", id, false);
}
function chooseEnhanced() {
	const c = activeItem.value?.card;
	if (
		!activeItem.value ||
		!c?.enhanced ||
		!c.crystal ||
		!enhOk.value ||
		props.disabled ||
		!enhEff.value
	)
		return;
	const id = activeItem.value.id;
	closePopover();
	emit("play", id, true);
}
function chooseSideways(mode: SidewaysMode) {
	const it = activeItem.value;
	if (!it?.card || props.disabled) return;
	const id = it.id;
	closePopover();
	emit("sideways", id, mode);
}

/* ---------- 放大镜：全屏大图预览（点击任意处或 Esc 关闭） ---------- */
const zoomedId = ref<string | null>(null);
const zoomedItem = computed(() =>
	zoomedId.value
		? (items.value.find((it) => it.id === zoomedId.value) ?? null)
		: null,
);
function openZoom(cardId: string) {
	closePopover();
	zoomedId.value = cardId;
}
function closeZoom() {
	zoomedId.value = null;
}

function onKey(event: KeyboardEvent) {
	if (event.key !== "Escape") return;
	if (zoomedId.value) closeZoom();
	else if (activeIndex.value !== null) closePopover();
}
function onDocPointerDown(event: PointerEvent) {
	if (activeIndex.value === null) return;
	const t = event.target as HTMLElement | null;
	if (!t) return;
	if (t.closest(".mkx-pop")) return;
	if (t.closest(".mkx-card")) return;
	closePopover();
}
function onScroll() {
	if (activeIndex.value !== null) closePopover();
}
function onResize() {
	if (activeIndex.value !== null) closePopover();
}
onMounted(() => {
	window.addEventListener("keydown", onKey);
	document.addEventListener("pointerdown", onDocPointerDown, true);
	window.addEventListener("scroll", onScroll, true);
	window.addEventListener("resize", onResize);
});
onBeforeUnmount(() => {
	window.removeEventListener("keydown", onKey);
	document.removeEventListener("pointerdown", onDocPointerDown, true);
	window.removeEventListener("scroll", onScroll, true);
	window.removeEventListener("resize", onResize);
});
</script>

<template>
	<div
		class="mk-hand mkx-scroll flex gap-2.5 pb-2"
		:class="
			layout === 'col'
				? 'min-h-0 flex-col overflow-y-auto'
				: 'flex-row overflow-x-auto px-1 pt-2'
		">
		<div
			v-for="(item, i) in items"
			:key="`${item.id}-${i}`"
			v-hover-preview="item.card?.image ?? null"
			class="mk-card mkx-card"
			:class="[
				item.card
					? `tone-${item.card.crystal ?? 'none'}`
					: 'tone-wound',
				layout === 'col' ? 'is-col' : '',
				item.card?.image ? 'has-art' : '',
				activeIndex === i ? 'is-active' : '',
				item.card && !disabled ? 'is-clickable' : '',
			]"
			role="button"
			:tabindex="item.card && !disabled ? 0 : -1"
			:aria-label="`${item.card?.name ?? '创伤卡'}：点击选择基础效果 / 强化效果 / 横置`"
			:title="
				item.card
					? '点击选择：基础效果 / 强化效果 / 横置'
					: '创伤卡无法使用'
			"
			@click="onCardClick(i, $event)"
			@keydown.enter.prevent="onCardKey(i, $event)"
			@keydown.space.prevent="onCardKey(i, $event)">
			<!-- 常驻放大镜角标（与站内其他游戏一致） -->
			<button
				v-if="item.card"
				type="button"
				class="mkx-card-zoom"
				:title="`放大查看 ${item.card.name}`"
				:aria-label="`放大查看 ${item.card.name}`"
				@click.stop="openZoom(item.id)">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					aria-hidden="true">
					<circle cx="10.5" cy="10.5" r="6.5" />
					<path d="M15.5 15.5 21 21" />
				</svg>
			</button>
			<div class="mkx-card-inner">
				<template v-if="item.card">
					<!-- 原画卡面：整张卡图铺满 -->
					<template v-if="item.card.image">
						<img
							:src="item.card.image"
							:alt="item.card.name"
							class="mkx-card-art"
							draggable="false"
							loading="lazy" />
						<span class="mkx-card-sheen" aria-hidden="true" />
					</template>
					<template v-else>
						<header class="mkx-card-head">
							<span class="mkx-card-name">{{
								item.card.name
							}}</span>
							<span
								v-if="item.card.crystal"
								class="mkx-gem"
								:title="`${CRYSTAL_LABEL[item.card.crystal]}属性`">
								{{ CRYSTAL_LABEL[item.card.crystal] }}
							</span>
						</header>
						<div class="mkx-card-rule" />
						<div class="mkx-card-body">
							<p class="mkx-card-desc">{{ item.card.desc }}</p>
						</div>
					</template>
				</template>
				<template v-else>
					<div class="mkx-card-wound">
						<span class="mkx-card-wound-t">创伤卡</span>
						<p>无法打出，占据手牌上限。</p>
					</div>
				</template>
			</div>
		</div>
		<p
			v-if="!items.length"
			class="py-5 text-[calc(12px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
			手牌已空，结束回合后补牌。
		</p>

		<!-- 点击卡牌后的 Popover：基础效果 / 强化效果 / 横置 -->
		<Teleport to="body">
			<div
				v-if="activeItem && !zoomedId"
				ref="popRef"
				class="mkx-pop"
				:style="{ left: `${popPos.left}px`, top: `${popPos.top}px` }"
				role="dialog"
				:aria-label="`${activeItem.card?.name ?? '创伤卡'} · 选择行动`"
				@click.stop>
				<template v-if="activeItem.card">
					<p class="mkx-pop-h">
						<span class="mkx-pop-name">{{
							activeItem.card.name
						}}</span>
						<span
							v-if="activeItem.card.crystal"
							class="mkx-gem"
							:title="`${CRYSTAL_LABEL[activeItem.card.crystal]}属性`"
							>{{ CRYSTAL_LABEL[activeItem.card.crystal] }}</span
						>
					</p>
					<div class="mkx-pop-opts">
						<button
							type="button"
							class="mkx-pop-opt is-base"
							:disabled="!baseEff || !baseOk"
							@click="chooseBase()">
							<span class="k">
								{{ isSpell ? "施放" : "基础效果" }}
								<span
									v-if="isSpell && activeItem.card.crystal"
									class="mkx-enh-dot"
									:style="{
										background:
											CRYSTAL_COLOR[
												activeItem.card.crystal
											],
									}"
									:title="`施放需支付 1 点${CRYSTAL_LABEL[activeItem.card.crystal]}魔力`" />
							</span>
							<span class="d">{{
								baseEff
									? fmtEffect(baseEff)
									: fmtEffect(activeItem.card.effect)
							}}</span>
							<span v-if="!baseEff" class="warn">
								{{
									ctx === "ranged"
										? "远程/攻城阶段无法使用此牌"
										: ctx === "block"
											? "格挡阶段无法使用此牌"
											: ctx === "attack"
												? "攻击阶段无法使用此牌"
												: "战斗之外无法使用攻击/格挡（可横置）"
								}}
							</span>
							<span
								v-else-if="isSpell && !baseOk"
								class="warn">
								需要 1 点{{
									CRYSTAL_LABEL[
										activeItem.card.crystal!
									]
								}}魔力（魔晶不能代替施放）
							</span>
						</button>
						<button
							type="button"
							class="mkx-pop-opt is-enh"
							:disabled="
								!activeItem.card.enhanced ||
								!activeItem.card.crystal ||
								enhanceBlocked ||
								!enhEff ||
								!enhOk
							"
							@click="chooseEnhanced()">
							<span class="k">
								{{ isSpell ? "强化施放" : "强化效果" }}
								<span
									v-if="activeItem.card.crystal"
									class="mkx-enh-dot"
									:style="{
										background:
											CRYSTAL_COLOR[
												activeItem.card.crystal
											],
									}"
									:title="
										isSpell
											? `黑夜：${CRYSTAL_LABEL[activeItem.card.crystal]}魔力 + 1 点黑/万能魔力`
											: `消耗${CRYSTAL_LABEL[activeItem.card.crystal]}魔晶 / 魔力`
									" />
							</span>
							<span class="d">{{
								activeItem.card.enhanced
									? enhEff
										? fmtEffect(enhEff)
										: fmtEffect(activeItem.card.enhanced)
									: "此牌无强化效果"
							}}</span>
							<span
								v-if="activeItem.card.enhanced && !enhEff"
								class="warn">
								当前阶段无法使用强化效果
							</span>
							<span
								v-else-if="isSpell && enhanceBlocked"
								class="warn">
								{{
									game.timeOfDay !== "night"
										? "法术强化仅限黑夜（需额外 1 点黑 / 万能魔力）"
										: `需要 1 点${CRYSTAL_LABEL[activeItem.card.crystal!]}魔力 + 1 点黑 / 万能魔力`
								}}
							</span>
							<span v-else-if="enhanceBlocked" class="warn">
								当前缺少{{
									CRYSTAL_LABEL[activeItem.card.crystal!]
								}}魔晶或魔力
							</span>
						</button>
						<div v-if="sidewaysChoices.length" class="mkx-pop-side">
							<span class="k">
								横置
								<i>放弃原效果，改为 +1</i>
							</span>
							<div class="mkx-pop-side-row">
								<button
									v-for="m in sidewaysChoices"
									:key="m.mode"
									type="button"
									@click="chooseSideways(m.mode)">
									{{ m.label }}
								</button>
							</div>
						</div>
						<p
							v-else-if="ctx === 'ranged'"
							class="mkx-pop-side-hint">
							远程/攻城阶段不能横置出牌。
						</p>
					</div>
				</template>
				<template v-else>
					<p class="mkx-pop-h">
						<span class="mkx-pop-name">创伤卡</span>
					</p>
					<p class="mkx-pop-sub">
						创伤卡无法打出、强化或横置，只会占据手牌上限；回合结束时保留在手中，需通过治疗移除。
					</p>
				</template>
			</div>
		</Teleport>

		<Teleport to="body">
			<div
				v-if="zoomedItem"
				class="mkx-zoom-mask"
				role="dialog"
				aria-modal="true"
				:aria-label="`卡牌预览：${zoomedItem.card?.name ?? '创伤卡'}`"
				@click="closeZoom">
				<template v-if="zoomedItem.card">
					<img
						v-if="zoomedItem.card.image"
						:src="zoomedItem.card.image"
						:alt="zoomedItem.card.name"
						class="mkx-zoom-img"
						draggable="false" />
					<div
						v-else
						class="mkx-zoom-textcard"
						:class="`tone-${zoomedItem.card.crystal ?? 'none'}`">
						<p class="mkx-zoom-textcard-name">
							{{ zoomedItem.card.name }}
							<span
								v-if="zoomedItem.card.crystal"
								class="mkx-gem"
								>{{
									CRYSTAL_LABEL[zoomedItem.card.crystal]
								}}</span
							>
						</p>
						<div class="mkx-card-rule" />
						<p class="mkx-zoom-textcard-desc">
							{{ zoomedItem.card.desc }}
						</p>
					</div>
				</template>
				<div v-else class="mkx-zoom-textcard is-wound">
					<p class="mkx-zoom-textcard-name">创伤卡</p>
					<div class="mkx-card-rule" />
					<p class="mkx-zoom-textcard-desc">
						无法打出，占据手牌上限。
					</p>
				</div>
			</div>
		</Teleport>
	</div>
</template>

<style scoped>
.mkx-card {
	--tint-a: #39435c;
	--tint-b: #131722;
	--gem: #c9a24e;
	position: relative;
	display: flex;
	flex-direction: column;
	flex: 0 0 auto;
	width: 128px;
	min-height: 186px;
	padding: 3px;
	border-radius: 10px;
	border: 1px solid rgb(216 178 90 / 0.55);
	background: linear-gradient(180deg, #2b3142, #10131b);
	box-shadow:
		0 12px 24px -16px rgb(0 0 0 / 0.95),
		inset 0 0 0 1px rgb(0 0 0 / 0.65);
	transition:
		transform 160ms ease,
		box-shadow 160ms ease,
		border-color 160ms ease;
}
.mkx-card:hover {
	transform: translateY(-8px);
	border-color: #f4e2a8;
	box-shadow:
		0 18px 36px -16px rgb(0 0 0 / 0.98),
		0 0 24px -6px rgb(216 178 90 / 0.55);
	z-index: 30;
}
.mkx-card.is-col {
	width: 100%;
	min-height: 0;
}
.mkx-card.is-col:hover {
	transform: none;
}
.tone-red {
	--tint-a: #5e2823;
	--gem: #cf5a4e;
}
.tone-blue {
	--tint-a: #233f6b;
	--gem: #5b93dc;
}
.tone-green {
	--tint-a: #274a30;
	--gem: #57a866;
}
.tone-white {
	--tint-a: #4a4636;
	--gem: #ded7bf;
}
.tone-none {
	--tint-a: #3a3424;
	--gem: #d8b25a;
}
.tone-wound {
	--tint-a: #5a1f1c;
	--gem: #cf5a4e;
	border-color: rgb(207 90 78 / 0.6);
}

/* 常驻放大镜角标（与站内其他游戏同款胶囊方块） */
.mkx-card-zoom {
	position: absolute;
	top: 6px;
	right: 6px;
	z-index: 10;
	display: grid;
	place-items: center;
	width: 24px;
	height: 24px;
	padding: 0;
	border: 0;
	border-radius: 6px;
	background: rgb(0 0 0 / 0.62);
	color: rgb(255 255 255 / 0.86);
	backdrop-filter: blur(4px);
	cursor: zoom-in;
	transition:
		background 140ms ease,
		color 140ms ease;
}
.mkx-card-zoom:hover {
	background: rgb(0 0 0 / 0.86);
	color: #fff;
}
.mkx-card-zoom svg {
	width: 17px;
	height: 17px;
}

.mkx-card-inner {
	position: relative;
	display: flex;
	flex: 1;
	flex-direction: column;
	overflow: hidden;
	border-radius: 7px;
	border: 1px solid rgb(216 178 90 / 0.35);
	background:
		radial-gradient(
			120% 70% at 50% 0%,
			rgb(244 226 168 / 0.16),
			transparent 62%
		),
		linear-gradient(168deg, var(--tint-a), var(--tint-b) 72%);
}

/* ---------- 原画卡面 ---------- */
.mkx-card.has-art {
	width: 128px;
	min-height: 0;
}
.mkx-card.has-art .mkx-card-inner {
	aspect-ratio: 811 / 1132;
	border-color: rgb(20 14 6 / 0.65);
	background: #10131b;
}
.mkx-card.has-art.is-col .mkx-card-inner {
	aspect-ratio: 811 / 1132;
}
.mkx-card-art {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	user-select: none;
	pointer-events: none;
}
.mkx-card-sheen {
	position: absolute;
	inset: 0;
	pointer-events: none;
	border-radius: 6px;
	box-shadow:
		inset 0 0 0 1px rgb(244 226 168 / 0.14),
		inset 0 -28px 22px -12px rgb(4 6 10 / 0.55);
}
.mkx-card.is-clickable {
	cursor: pointer;
}
.mkx-card.is-active {
	transform: translateY(-8px);
	border-color: #f4e2a8;
	box-shadow:
		0 18px 36px -16px rgb(0 0 0 / 0.98),
		0 0 0 1px rgb(244 226 168 / 0.5),
		0 0 26px -6px rgb(216 178 90 / 0.7);
	z-index: 31;
}

/* ---------- 点击卡牌后的 Popover ---------- */
.mkx-pop {
	position: fixed;
	z-index: 116;
	width: min(280px, calc(100vw - 20px));
	padding: 10px;
	border-radius: 10px;
	border: 1px solid rgb(216 178 90 / 0.62);
	background: linear-gradient(180deg, #242b3c, #11141e);
	box-shadow:
		0 18px 40px -12px rgb(0 0 0 / 0.95),
		0 0 24px -8px rgb(216 178 90 / 0.45);
	animation: mkxPopIn 140ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.mkx-pop-h {
	display: flex;
	align-items: center;
	gap: 6px;
	font-family: var(--mk-serif);
	font-size: calc(15px * var(--ui-small-fs));
	font-weight: 700;
	letter-spacing: 0.06em;
	color: var(--mk-gold-lit);
	line-height: 1.2;
}
.mkx-pop-sub {
	margin-top: 4px;
	font-size: calc(11px * var(--ui-small-fs));
	line-height: 1.5;
	color: var(--mk-muted);
}
.mkx-pop-opts {
	display: flex;
	flex-direction: column;
	gap: 6px;
	margin-top: 8px;
	padding-top: 8px;
	border-top: 1px solid var(--mk-line-soft);
}
.mkx-pop-opt {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 2px;
	width: 100%;
	padding: 7px 9px;
	border-radius: 8px;
	border: 1px solid rgb(216 178 90 / 0.38);
	background: linear-gradient(180deg, #232a3a, #131722);
	text-align: left;
	cursor: pointer;
	transition:
		border-color 130ms ease,
		box-shadow 130ms ease,
		transform 130ms ease;
}
.mkx-pop-opt:hover:not(:disabled) {
	border-color: #f4e2a8;
	box-shadow: 0 0 16px -5px rgb(216 178 90 / 0.65);
	transform: translateY(-1px);
}
.mkx-pop-opt:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
.mkx-pop-opt .k {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: 5px;
	font-size: calc(12px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.25;
}
.mkx-pop-opt.is-base .k {
	color: #f4e2a8;
}
.mkx-pop-opt .d {
	font-size: calc(10.5px * var(--ui-small-fs));
	line-height: 1.4;
	color: var(--mk-text);
}
.mkx-pop-cost {
	font-size: calc(9.5px * var(--ui-small-fs));
	font-weight: 400;
	color: var(--mk-dim);
}
.mkx-pop-opt .warn {
	font-size: calc(10px * var(--ui-small-fs));
	line-height: 1.3;
	color: #ffb4a8;
}
.mkx-enh-dot {
	display: inline-block;
	width: 9px;
	height: 9px;
	border-radius: 999px;
	border: 1px solid rgb(0 0 0 / 0.5);
	box-shadow: 0 0 6px rgb(255 255 255 / 0.25);
	flex: 0 0 auto;
	vertical-align: middle;
}
.mkx-pop-side-hint {
	font-size: calc(10px * var(--ui-small-fs));
	color: var(--mk-dim);
	line-height: 1.4;
}
.mkx-pop-side {
	padding: 7px 9px;
	border-radius: 8px;
	border: 1px solid rgb(216 178 90 / 0.26);
	background: rgb(9 11 17 / 0.5);
}
.mkx-pop-side .k {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: 5px;
	font-size: calc(12px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.25;
}
.mkx-pop-side .k i {
	font-style: normal;
	font-size: calc(9.5px * var(--ui-small-fs));
	font-weight: 400;
	color: var(--mk-dim);
}
.mkx-pop-side-row {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 4px;
	margin-top: 6px;
}
.mkx-pop-side-row button {
	padding: 5px 4px;
	border-radius: 6px;
	border: 1px solid rgb(216 178 90 / 0.35);
	background: linear-gradient(180deg, #262d3e, #151a25);
	font-size: calc(11px * var(--ui-small-fs));
	font-weight: 600;
	color: var(--mk-text);
	line-height: 1.2;
	white-space: nowrap;
	cursor: pointer;
	transition:
		border-color 130ms ease,
		background 130ms ease;
}
.mkx-pop-side-row button:hover {
	border-color: #f4e2a8;
	background: linear-gradient(180deg, #343c52, #1b2130);
}
@keyframes mkxPopIn {
	from {
		opacity: 0;
		transform: translateY(4px) scale(0.98);
	}
	to {
		opacity: 1;
		transform: translateY(0) scale(1);
	}
}

/* ---------- 全屏大图预览 ---------- */
.mkx-zoom-mask {
	position: fixed;
	inset: 0;
	z-index: 130;
	display: grid;
	place-items: center;
	padding: 6px;
	background: rgb(4 6 10 / 0.94);
	backdrop-filter: blur(8px);
	cursor: zoom-out;
	animation: mkxFadeIn 150ms ease;
}
@keyframes mkxFadeIn {
	from {
		opacity: 0;
	}
	to {
		opacity: 1;
	}
}
.mkx-zoom-img {
	display: block;
	max-height: 94dvh;
	max-width: 96vw;
	border-radius: 16px;
	box-shadow: 0 30px 70px -20px rgb(0 0 0 / 0.95);
	outline: 1px solid rgb(216 178 90 / 0.35);
	user-select: none;
}
.mkx-zoom-textcard {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 10px;
	width: min(320px, 84vw);
	aspect-ratio: 811 / 1132;
	max-height: 90dvh;
	padding: 22px;
	border-radius: 14px;
	border: 1px solid rgb(216 178 90 / 0.45);
	background:
		radial-gradient(
			120% 70% at 50% 0%,
			rgb(244 226 168 / 0.18),
			transparent 62%
		),
		linear-gradient(
			168deg,
			var(--tint-a, #3a3424),
			var(--tint-b, #131722) 78%
		);
	text-align: center;
	box-shadow: 0 30px 70px -20px rgb(0 0 0 / 0.95);
}
.mkx-zoom-textcard-name {
	display: flex;
	align-items: center;
	gap: 8px;
	font-family: var(--mk-serif);
	font-size: 24px;
	font-weight: 700;
	letter-spacing: 0.08em;
	color: var(--mk-gold-lit);
}
.mkx-zoom-textcard .mkx-card-rule {
	width: 100%;
	margin: 0;
}
.mkx-zoom-textcard-desc {
	font-size: 15px;
	line-height: 1.6;
	color: var(--mk-text);
}

/* ---------- 文字卡（无原画时的兜底） ---------- */
.mkx-card-head {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	padding: 8px 6px 5px;
}
.mkx-card-name {
	font-family: var(--mk-serif);
	font-size: calc(15px * var(--ui-small-fs));
	font-weight: 700;
	letter-spacing: 0.08em;
	color: var(--mk-gold-lit);
	text-shadow: 0 1px 0 rgb(0 0 0 / 0.8);
	line-height: 1.2;
}
.mkx-gem {
	display: inline-flex;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
	width: 19px;
	height: 19px;
	border-radius: 999px;
	background:
		radial-gradient(circle at 35% 28%, #fff8, transparent 42%), var(--gem);
	border: 1px solid rgb(0 0 0 / 0.45);
	box-shadow: 0 0 8px color-mix(in srgb, var(--gem) 60%, transparent);
	color: #12100a;
	font-size: 10px;
	font-weight: 800;
	line-height: 1;
}
.mkx-card-rule {
	height: 1px;
	margin: 0 10px;
	background: linear-gradient(
		90deg,
		transparent,
		rgb(216 178 90 / 0.65),
		transparent
	);
}
.mkx-card-body {
	display: flex;
	flex: 1;
	flex-direction: column;
	justify-content: center;
	gap: 4px;
	padding: 8px 9px;
	text-align: center;
}
.mkx-card-desc {
	font-size: calc(10.5px * var(--ui-small-fs));
	line-height: 1.5;
	color: var(--mk-text);
	text-shadow: 0 1px 1px rgb(0 0 0 / 0.6);
}
.mkx-card-foot {
	display: flex;
	gap: 3px;
	padding: 0 4px 4px;
}

/* ---------- 创伤卡 ---------- */
.mkx-card-wound {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 6px;
	padding: 10px;
	text-align: center;
	background:
		radial-gradient(
			90% 60% at 50% 0%,
			rgb(207 90 78 / 0.35),
			transparent 70%
		),
		linear-gradient(170deg, #3a1614, #120c0c);
}
.mkx-card-wound-t {
	font-family: var(--mk-serif);
	font-size: calc(15px * var(--ui-small-fs));
	font-weight: 700;
	color: #ffc9c0;
	letter-spacing: 0.1em;
}
.mkx-card-wound p {
	font-size: calc(11px * var(--ui-small-fs));
	line-height: 1.5;
	color: rgb(255 220 212 / 0.75);
}
</style>
