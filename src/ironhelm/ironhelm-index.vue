<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { ComponentPublicInstance } from "vue";
import { useNotification } from "naive-ui";
import BackHome from "@/components/BackHome.vue";
import FlipCard from "@/components/FlipCard.vue";
import {
	CARD_BACK_ID,
	FOLLOWERS,
	SLOT_META,
	SPECIALTY_META,
	WEAKNESS_META,
	findDungeon,
	findEnemy,
	findItem,
	findStory,
	type ConstellationChoice,
	type ItemDef,
} from "./data/cards";
import { cardImage } from "./data/cards";
import { EXPANSIONS } from "./data/expansions";
import { BLESSING_META, SETUP_STOCK, useIronHelmGame } from "./game/store";
import { EYES_TO_BOSS } from "./game/engine";
import type { GearSlots } from "./game/types";
import IhCard from "./component/ih-card.vue";
import IhCoin from "./component/ih-coin.vue";
import IhCombat from "./component/ih-combat.vue";
import IhDiceTable from "./component/ih-dice-table.vue";
import IhLog from "./component/ih-log.vue";
import IhModal from "./component/ih-modal.vue";
import IhStatus from "./component/ih-status.vue";
import IhTrack from "./component/ih-track.vue";
import IhZoom from "./component/ih-zoom.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";

const props = withDefaults(defineProps<{ replayMode?: boolean }>(), {
	replayMode: false,
});
const game = useIronHelmGame();
const notification = useNotification();
const emit = defineEmits<{ playing: [boolean]; exit: [] }>();

/* ---------------------------------------------------------- 属性变化通知 */
watch(
	() => game.statNotice?.id,
	() => {
		const notice = game.statNotice;
		if (!notice) return;
		const notify =
			notice.tone === "good"
				? notification.success
				: notice.tone === "bad"
					? notification.warning
					: notification.info;
		notify({
			title: "属性变化",
			duration: 2600,
			keepAliveOnHover: true,
			content: () =>
				h(
					"div",
					{
						style: "display:flex;flex-direction:column;gap:2px;font-variant-numeric:tabular-nums;",
					},
					notice.changes.map((change) => {
						const delta = change.to - change.from;
						const better = delta > 0 === change.goodWhenUp;
						const sign = delta > 0 ? "+" : "";
						return h(
							"div",
							{
								style: `font-size:calc(13px * var(--ui-small-fs));line-height:1.55;color:${
									better
										? "rgba(134,239,172,0.95)"
										: "rgba(253,164,175,0.95)"
								};`,
							},
							`${change.label} ${change.from} → ${change.to}（${sign}${delta}）`,
						);
					}),
				),
		});
	},
);

/* ---------------------------------------------------------- 新获得物品特写 */
const showcaseItem = computed(() =>
	game.showcaseItemId ? findItem(game.showcaseItemId) : null,
);
function dismissShowcaseNow() {
	game.dismissShowcase();
}

/** 移动端战报弹层（桌面端右侧栏常驻显示） */
const logShow = ref(false);

/** 结算弹窗里「保存本局回放」是否已点过 */
const saveReplayDone = ref(false);
function saveReplay() {
	if (game.saveReplayToLastRecord()) saveReplayDone.value = true;
}

const zoomId = ref<string | null>(null);
const exitShow = ref(false);
const learnShow = ref(false);
const bagOpen = ref(false);
/** 选人页当前点选的英雄：选中后再点「开始游戏」才真正开局 */
const selectedHero = ref<string | null>(null);

/** 倈儒扩展：是否启用扩展、当前选中的种族、职业可给的初始技能 */
const s5Enabled = computed(() => game.pendingExpansions.includes("s5-liuru"));
const selectedRace = computed(() => {
	if (!selectedHero.value) return null;
	const hero = game.HEROES.find((item) => item.id === selectedHero.value);
	return hero?.race ? hero : null;
});
const creationSkills = computed(() => {
	const cls = game.classes.find((item) => item.id === game.creationClassId);
	return cls?.skills ?? [];
});

/** 星座初始装备悬浮预览：非金币选项悬浮时在屏幕左侧中间显示 1~2 张装备卡 */
const hoverEquipIds = ref<string[]>([]);
const isDesktop = ref(true);
const viewportWidth = ref(
	typeof window === "undefined" ? 1280 : window.innerWidth,
);
const isPhone = computed(() => viewportWidth.value < 768);
/** 手机端默认折叠扩展包列表，减少开局页的纵向滚动 */
const expansionsOpen = ref(false);
function onHoverResize() {
	isDesktop.value = window.innerWidth >= 1024;
	viewportWidth.value = window.innerWidth;
	if (!isDesktop.value) hoverEquipIds.value = [];
}
onMounted(() => {
	isDesktop.value = window.innerWidth >= 1024;
	viewportWidth.value = window.innerWidth;
	window.addEventListener("resize", onHoverResize);
});
onBeforeUnmount(() => window.removeEventListener("resize", onHoverResize));
function showEquipPreview(choice: ConstellationChoice) {
	const ids = game.constellationChoiceItems(choice);
	hoverEquipIds.value = ids.length ? ids : [];
}
function hideEquipPreview() {
	hoverEquipIds.value = [];
}
watch(
	() => game.phase,
	(phase) => {
		if (phase !== "setup") hideEquipPreview();
		if (phase === "setup") logShow.value = false;
	},
);

watch(
	() => game.availableHeroes.map((hero) => hero.id),
	(ids) => {
		if (selectedHero.value && !ids.includes(selectedHero.value)) {
			selectedHero.value = null;
		}
	},
);

/** 背包里的分类页签（装备中的也列在背包里，带「已装备」角标） */
type BagCategory = "all" | "potion" | "PH" | "OH" | "2H" | "HD" | "BD" | "misc";

const BAG_CATS: { id: BagCategory; label: string }[] = [
	{ id: "all", label: "全部" },
	{ id: "potion", label: "药剂" },
	{ id: "PH", label: "主手" },
	{ id: "OH", label: "副手" },
	{ id: "2H", label: "双手" },
	{ id: "HD", label: "头部" },
	{ id: "BD", label: "身体" },
	{ id: "misc", label: "物品" },
];
const GEAR_SLOT_KEYS = ["PH", "OH", "2H", "HD", "BD"] as const;
const bagCat = ref<BagCategory>("all");

type BagEntry = {
	/** 列表 key：按物品 id 合并后的唯一键 */
	key: string;
	id: string;
	name: string;
	weight: number;
	category: BagCategory;
	/** 同名物品总件数（含装备中的） */
	total: number;
	/** 背包里未装备的件数 */
	bagCount: number;
	/** 装备中的件数 */
	equippedCount: number;
	equipped: boolean;
	/** 第一个装备槽（用于卸下） */
	slot: keyof GearSlots | null;
	slotLabel: string;
	/** 该物品是否放入腰包（不计负重） */
	inFannyPack: boolean;
	item: ItemDef;
};

function bagCategoryOf(item: ItemDef): BagCategory {
	if (item.kind === "potion") return "potion";
	if (item.slot === "AS") return "misc";
	return item.slot;
}

const bagEntries = computed<BagEntry[]>(() => {
	const groups = new Map<string, BagEntry>();
	const ensure = (id: string) => {
		const existing = groups.get(id);
		if (existing) return existing;
		const item = findItem(id);
		if (!item) return null;
		const entry: BagEntry = {
			key: `bag-${id}`,
			id,
			name: item.name,
			weight: item.weight,
			category: bagCategoryOf(item),
			total: 0,
			bagCount: 0,
			equippedCount: 0,
			equipped: false,
			slot: null,
			slotLabel: "",
			inFannyPack: false,
			item,
		};
		groups.set(id, entry);
		return entry;
	};
	// 先列已装备的槽位，再把背包里相同的物品并进同一项
	for (const slot of GEAR_SLOT_KEYS) {
		const id = game.gear[slot];
		if (!id) continue;
		const entry = ensure(id);
		if (!entry) continue;
		entry.total += 1;
		entry.equippedCount += 1;
		entry.equipped = true;
		if (!entry.slot) entry.slot = slot;
	}
	// 腰包始终装备，不占装备槽，也不在背包列表里重复出现
	if (game.fannyPack) {
		const entry = ensure(game.fannyPack);
		if (entry) {
			entry.total += 1;
			entry.equippedCount += 1;
			entry.equipped = true;
			entry.slotLabel = "腰包";
		}
	}
	for (const id of game.backpack) {
		if (id === game.fannyPack) continue;
		const entry = ensure(id);
		if (!entry) continue;
		entry.total += 1;
		entry.bagCount += 1;
	}
	const entries = [...groups.values()];
	for (const entry of entries) {
		entry.inFannyPack =
			entry.bagCount > 0 && game.fannyPackedIds.has(entry.id);
	}
	for (const entry of entries) {
		if (!entry.slot) continue;
		const slots: string[] = [];
		for (const slot of GEAR_SLOT_KEYS) {
			if (game.gear[slot] === entry.id) {
				slots.push(SLOT_META[slot].label);
			}
		}
		entry.slotLabel = slots.join(" / ");
	}
	return entries;
});

/** 背包里（含装备中）的物品总件数 */
const bagTotalCount = computed(() =>
	bagEntries.value.reduce((sum, entry) => sum + entry.total, 0),
);

const bagTabs = computed(() => {
	const counts = new Map<BagCategory, number>();
	for (const entry of bagEntries.value) {
		counts.set(
			entry.category,
			(counts.get(entry.category) ?? 0) + entry.total,
		);
	}
	return BAG_CATS.map((cat) => ({
		...cat,
		count:
			cat.id === "all" ? bagTotalCount.value : (counts.get(cat.id) ?? 0),
	})).filter((cat) => cat.id === "all" || cat.count > 0);
});

const filteredBagEntries = computed(() =>
	bagCat.value === "all"
		? bagEntries.value
		: bagEntries.value.filter((entry) => entry.category === bagCat.value),
);

/** 当前分类里已经没有东西时（用掉 / 丢弃 / 卸下后的变化），退回「全部」 */
watch(bagTabs, (tabs) => {
	if (!tabs.some((tab) => tab.id === bagCat.value)) bagCat.value = "all";
});

/** 背包里点开的那张卡：菜单贴着卡片弹出 */
type BagMenu = {
	key: string;
	id: string;
	/** 第一件装备所在的槽；有装备中的同名物品时才能卸下 */
	slot: keyof GearSlots | null;
	/** 背包里未装备的件数 */
	bagCount: number;
	total: number;
	name: string;
	left: number;
	top: number;
	place: "below" | "above";
	useLabel: "使用" | "装备";
};
const bagMenu = ref<BagMenu | null>(null);

/** 背包卡片的 DOM：点卡面弹菜单时用它定位 */
const bagEls = new Map<string, HTMLElement>();
function setBagEl(key: string, el: Element | ComponentPublicInstance | null) {
	if (el instanceof HTMLElement) bagEls.set(key, el);
	else bagEls.delete(key);
}

function openBagMenu(entry: BagEntry) {
	const el = bagEls.get(entry.key);
	const rect = el?.getBoundingClientRect();
	const mixed = entry.equipped && entry.bagCount > 0;
	const menuHeight = mixed ? 190 : 152;
	// 贴在卡片下沿展开；下方放不下就翻到卡片上方
	const below = rect
		? rect.bottom + menuHeight + 12 < window.innerHeight
		: true;
	bagMenu.value = {
		key: entry.key,
		id: entry.id,
		slot: entry.slot,
		bagCount: entry.bagCount,
		total: entry.total,
		name: entry.name,
		left: Math.min(
			Math.max(
				rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
				96,
			),
			window.innerWidth - 96,
		),
		top: rect
			? below
				? rect.bottom + 8
				: rect.top - 8
			: window.innerHeight / 2,
		place: below ? "below" : "above",
		useLabel:
			entry.id === "f1-item-fanny-pack"
				? "使用"
				: entry.item.slot !== "AS" && entry.item.kind !== "potion"
					? "装备"
					: "使用",
	};
}

/** 点卡面：开菜单；再点同一张就收起；回放时只读，直接看大图 */
function toggleBagMenu(entry: BagEntry) {
	if (props.replayMode) {
		bagMenu.value = null;
		zoomId.value = entry.id;
		return;
	}
	if (bagMenu.value?.key === entry.key) {
		bagMenu.value = null;
		return;
	}
	openBagMenu(entry);
}

function bagAction(kind: "use" | "unequip" | "drop") {
	const menu = bagMenu.value;
	if (!menu) return;
	bagMenu.value = null;
	if (kind === "drop") {
		game.dropItem(menu.id);
		return;
	}
	if (kind === "unequip") {
		if (menu.slot) game.unequip(menu.slot);
		return;
	}
	useBagItem(menu.id);
}

function pickBagCat(cat: BagCategory) {
	bagCat.value = cat;
	bagMenu.value = null;
}

watch(bagOpen, (open) => {
	if (!open) bagMenu.value = null;
});

function onZoomKey(event: KeyboardEvent) {
	if (event.key === "Escape") zoomId.value = null;
}

watch(zoomId, (value) => {
	if (value) {
		bagMenu.value = null;
		window.addEventListener("keydown", onZoomKey);
	} else window.removeEventListener("keydown", onZoomKey);
});

onBeforeUnmount(() => {
	window.removeEventListener("keydown", onZoomKey);
});

// 进入 / 退出回放时复位界面浮动层，避免旧弹窗挡住回放画面
watch(
	() => props.replayMode,
	(active) => {
		selectedHero.value = null;
		exitShow.value = false;
		learnShow.value = false;
		bagOpen.value = false;
		bagMenu.value = null;
		zoomId.value = null;
		logShow.value = false;
		if (active) saveReplayDone.value = false;
	},
);

watch(
	() => game.phase,
	(value) => emit("playing", value !== "setup"),
	{ immediate: true },
);

/* ------------------------------------------------------------ 抽牌 */

/** 商店货架缩略卡宽度（开局采购与商人共用） */
const SHOP_CARD_W = 92;

/** 抽牌阶段两张场景（地牢）卡的尺寸：移动端收窄，保证两张并排不溢出 */
const PAIR_W = computed(() =>
	viewportWidth.value < 640
		? Math.max(
				132,
				Math.min(160, Math.floor((viewportWidth.value - 60) / 2)),
			)
		: 250,
);
const PAIR_H = computed(() => Math.round(PAIR_W.value * 1.399));
/** 翻开后的场景卡宽度 */
const REVEAL_W = computed(() => (viewportWidth.value < 640 ? 150 : 224));
/** 第 index 张在牌对里的代号 */
const sideOf = (index: number): "a" | "b" => (index === 0 ? "a" : "b");

/* ------------------------------------------------------------ 回合区文案 */

const revealedDef = computed(() =>
	game.revealed ? findDungeon(game.revealed.id) : null,
);
const revealedText = computed(() => {
	if (!revealedDef.value || !game.revealed) return "";
	return game.revealed.order === 1
		? revealedDef.value.one
		: revealedDef.value.two;
});

const storyDef = computed(() => (game.story ? findStory(game.story.id) : null));

/** 亡者墓穴：抽到的两张剧情牌二选一 */
const storyPickView = computed(() => {
	const pick = game.storyPick;
	if (!pick) return null;
	const detail = (id: string) => {
		const def = findStory(id);
		return {
			id,
			name: def?.name ?? id,
			text: def?.text ?? "",
			eyes: def?.eyes ?? 0,
		};
	};
	return { a: detail(pick.a), b: detail(pick.b) };
});

/** 莫特巴尔之球：正在查看的敌人牌堆顶（不抽走） */
const enemyPeekCard = computed(() => {
	const id = game.enemyPeek;
	if (!id) return null;
	const def = findEnemy(id);
	return {
		id,
		name: def?.name ?? id,
		life: def?.life ?? 0,
		damage: def?.damage ?? 0,
		armor: def?.armor ?? 0,
		weak: def ? WEAKNESS_META[def.weak].label : "",
	};
});

/** 先知之刃（A7）：击败敌人后查看的敌人牌堆顶 */
const seersPeekCard = computed(() => {
	const id = game.seersPeek;
	if (!id) return null;
	const def = findEnemy(id);
	return {
		id,
		name: def?.name ?? id,
		life: def?.life ?? 0,
		damage: def?.damage ?? 0,
		armor: def?.armor ?? 0,
		weak: def ? WEAKNESS_META[def.weak].label : "",
	};
});

/** 汲取之盾（A7）：初始阶段可完全格挡 */
const drainShieldReady = computed(
	() =>
		game.combat?.step === "initial" &&
		game.allItems.includes("a7-item-shield-of-drain") &&
		game.perLevel.drainShield < 1,
);

/** 邪教徒斗篷（A7）：可避开基础生命 ≤5 的敌人 */
const cloakReady = computed(() => {
	const c = game.combat;
	if (!c) return false;
	if (
		!game.allItems.includes("a7-item-cultist-cloak") ||
		game.perLevel.cloak >= 1
	)
		return false;
	const def = findEnemy(c.enemyId);
	return Boolean(def && def.life <= 5);
});

/** 贪婪双手剑（F1）：有金币时可在攻击时多掷 1 骰 */
const greedyReady = computed(
	() => Boolean(game.weapon?.greedyStrike) && game.gold >= 1,
);
/** 相位移动（倈儒扩展）：敌人反击前可消耗 1 能量尝试闪避 */
const phaseShiftReady = computed(
	() =>
		game.skills.includes("s5-liuru-skill-phase-shift") &&
		game.perLevel.phaseShift < 1 &&
		game.combat?.step === "counter",
);
/** 狂怒拳（倈儒扩展）：敌人生命 ≤3 时可消耗 1 能量一击击败 */
const rageFistReady = computed(
	() =>
		game.skills.includes("s5-liuru-skill-rage-fist") &&
		game.perLevel.rageFist < 1 &&
		Boolean(game.combat) &&
		(game.combat?.life ?? 99) <= 3,
);
/** 莫洛克（腰包扩展）：弃火把 / 用油灯可直接击败 */
const torchKillReady = computed(() => {
	const c = game.combat;
	if (!c) return false;
	const def = game.findEnemy(c.enemyId);
	if (!def?.torchKill) return false;
	return (
		game.backpack.includes("base-item-torch") ||
		game.allItems.includes("base-item-oil-lamp")
	);
});

/** 亡灵药水（F1）：背包里有时可在战斗中弃掉 */
const undeadPotionReady = computed(() =>
	Boolean(game.combat && game.backpack.includes("f1-item-undead-potion")),
);

/** 亡灵药水的「消灭」分支是否可用：亡灵且基础生命 ≤5 */
const undeadKillOk = computed(() => {
	const c = game.combat;
	if (!c) return false;
	const def = findEnemy(c.enemyId);
	return Boolean(def && def.weak === "undead" && def.life <= 5);
});

/** 魔法橡果（F1）：非首领战时可在战斗中弃掉 */
const magicAcornReady = computed(() =>
	Boolean(
		game.combat &&
		!game.combat.boss &&
		game.backpack.includes("f1-item-magic-acorn"),
	),
);

/** 基础包封面卡 id（基础包常驻，无需勾选，仅作展示） */
const BASE_PACK_COVER = "base-separator-cover";

/** 选人页的扩展分类：基础（常驻）+ 冒险 / 补充 / 粉丝，共四类 */
const expansionGroups = computed(() => [
	{
		id: "adventure",
		label: "冒险扩展",
		note: "整套地牢",
		packs: EXPANSIONS.filter((pack) => pack.kind === "adventure"),
	},
	{
		id: "supplement",
		label: "补充扩展",
		note: "往牌堆里加料",
		packs: EXPANSIONS.filter((pack) => pack.kind === "supplement"),
	},
	{
		id: "fan",
		label: "粉丝扩展",
		note: "玩家创作合集",
		packs: EXPANSIONS.filter((pack) => pack.kind === "fan"),
	},
]);

/** 翡翠（战利品传说）：背包里有翡翠时，商人处可免费换购一件商品 */
const hasEmerald = computed(() => game.backpack.includes("s1-item-emerald"));

/** 酒馆里还能雇佣的随从（只显示已启用扩展包的随从） */
const hireableFollowers = computed(() =>
	FOLLOWERS.filter(
		(def) =>
			(!def.pack || game.expansions.includes(def.pack)) &&
			!game.followers.some((own) => own.id === def.id),
	),
);

/** 已装备「以生命代能量」类武器（厄运承负者） */
const equippedPayLife = computed(() =>
	Object.values(game.gear).some((id) =>
		Boolean(id && findItem(id)?.lifeForEnergy),
	),
);

const canPeek = computed(() => {
	const torch = game.backpack.includes("base-item-torch");
	const lamp =
		game.allItems.includes("base-item-oil-lamp") &&
		game.perLevel.peekDungeon < 1;
	const sixth =
		game.skills.includes("a3-skill-sixth-sense") &&
		game.perLevel.sixthSense < 1;
	return game.phase === "draw" && (torch || lamp || sixth);
});

/** 窥探按钮文案：用得起哪种就说哪种 */
const peekLabel = computed(() => {
	if (game.backpack.includes("base-item-torch")) return "使用火把";
	if (
		game.allItems.includes("base-item-oil-lamp") &&
		game.perLevel.peekDungeon < 1
	)
		return "使用油灯";
	return "使用第六感";
});

/** 权杖选择敌人时的两张卡资料 */
const enemyPickView = computed(() => {
	const pick = game.enemyPick;
	if (!pick) return null;
	const detail = (id: string) => {
		const def = findEnemy(id);
		return {
			id,
			name: def?.name ?? id,
			life: def?.life ?? 0,
			damage: def?.damage ?? 0,
			armor: def?.armor ?? 0,
			weak: def ? WEAKNESS_META[def.weak].label : "",
		};
	};
	return { a: detail(pick.a), b: detail(pick.b) };
});

const pairCards = computed(() => {
	if (!game.drawPair) return [];
	return [game.drawPair.a, game.drawPair.b];
});

const combatItems = computed(() =>
	game.backpack
		.map((id) => findItem(id))
		.filter((item): item is NonNullable<typeof item> => Boolean(item)),
);

/** 商人出售栏：背包里的相同物品合并显示（卖出时一次卖 1 件） */
const bagItems = computed(() => {
	const counts = new Map<string, number>();
	for (const id of game.backpack) {
		counts.set(id, (counts.get(id) ?? 0) + 1);
	}
	const items: { id: string; name: string; count: number }[] = [];
	for (const [id, count] of counts) {
		const item = findItem(id);
		if (!item) continue;
		items.push({ id, name: item.name, count });
	}
	return items;
});

/** 商人货架：把商品和卡面资料拼在一起，模板里直接读 */
const shopLots = computed(() => {
	const current = game.interact;
	if (!current || current.kind !== "merchant") return [];
	return current.shop.map((lot, index) => {
		const item = findItem(lot.id);
		return {
			key: `${lot.id}-${index}`,
			id: lot.id,
			sold: lot.sold,
			name: item?.name ?? lot.id,
			text: item?.text ?? "",
			slotLabel: item ? SLOT_META[item.slot].label : "",
			weight: item?.weight ?? 0,
			price: game.priceOfId(lot.id),
		};
	});
});

const canBlock = computed(
	() =>
		game.skills.includes("base-skill-block") &&
		game.combat?.step === "initial",
);
const canFrenzy = computed(
	() =>
		game.skills.includes("base-skill-frenzy") &&
		game.combat?.step === "player",
);
const bribeInfo = computed(() => {
	const def = game.combat ? findEnemy(game.combat.enemyId) : null;
	if (!def?.bribe) return null;
	const rations = def.bribe.rations ?? 0;
	const gold = def.bribe.gold ?? 0;
	const parts = [
		...(rations ? [`${rations} 份口粮`] : []),
		...(gold ? [`${gold} 枚金币`] : []),
	];
	return {
		label: `用${parts.join("和")}贿赂`,
		rations,
		gold,
		affordable: game.rations >= rations && game.gold >= gold,
	};
});

const bossInfo = computed(() => game.bossPreview);

const scoreRows = computed(() => game.scoreBreakdown.rows);

function start(heroId: string) {
	saveReplayDone.value = false;
	game.newGame(heroId);
}

function startSelected() {
	if (!selectedHero.value) return;
	start(selectedHero.value);
}

function resume() {
	saveReplayDone.value = false;
	game.load();
}

function restart() {
	saveReplayDone.value = false;
	game.reset();
}

/** 退出弹窗：返回设置（选人页，保留存档） */
function backToSetup() {
	exitShow.value = false;
	selectedHero.value = null;
	game.backToSetup();
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function goHome() {
	exitShow.value = false;
	emit("exit");
}

function useBagItem(id: string) {
	const item = findItem(id);
	if (!item) return;
	if (item.slot !== "AS" && item.kind !== "potion") {
		game.equipFromBag(id);
		return;
	}
	game.useItem(id);
}
</script>

<template>
	<div
		class="relative flex min-h-dvh flex-col overflow-hidden lg:h-dvh"
		:class="replayMode ? 'pointer-events-none replay-zoom-allowed' : ''">
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[520px] w-[860px] -translate-x-1/2 rounded-full bg-amber-500/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<div
			class="relative mx-auto flex w-full max-w-[1280px] min-h-0 flex-1 flex-col gap-2.5 px-3 py-3 sm:px-5 sm:py-4">
			<header class="flex flex-wrap items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<BackHome />
				</div>

				<div
					v-if="game.phase !== 'setup'"
					class="flex flex-wrap items-center gap-1.5">
					<button
						v-if="game.envDef"
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-sky-400/35 bg-sky-400/10 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-sky-200/85 transition-colors hover:border-sky-300/60 hover:text-sky-100 focus-visible:outline-none"
						:title="`${game.envDef.red} ${game.envDef.white}`"
						@click="zoomId = game.envDef.id">
						环境 {{ game.envDef.name }}
					</button>
					<button
						v-for="f in game.followerList"
						:key="f.id"
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-violet-400/30 bg-violet-400/10 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-violet-200/85 transition-colors hover:border-violet-300/60 hover:text-violet-100 focus-visible:outline-none"
						:title="`${f.def.text} ${f.def.penalty}`"
						@click="zoomId = f.id">
						{{ f.def.name }} {{ f.morale }}/{{ f.cap }}
					</button>
					<button
						v-if="game.burdenDef"
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-rose-400/35 bg-rose-500/10 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-rose-200/85 transition-colors hover:border-rose-300/60 hover:text-rose-100 focus-visible:outline-none"
						:title="game.burdenDef.text"
						@click="zoomId = game.burdenDef.id">
						重担 {{ game.burdenDef.name }}
					</button>
					<button
						v-if="game.learnable.length"
						type="button"
						class="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-emerald-200/85 transition-colors hover:border-emerald-300/50"
						@click="learnShow = true">
						学技能
					</button>
					<button
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/25 hover:text-white lg:hidden"
						title="查看本局战报"
						@click="logShow = true">
						战报
					</button>
					<button
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/25 hover:text-white"
						title="查看背包（回放中只读）"
						@click="bagOpen = true">
						背包 {{ bagTotalCount }}
					</button>
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200"
						@click="exitShow = true">
						退出
					</button>
				</div>
			</header>

			<!-- 选英雄 -->
			<section
				v-if="game.phase === 'setup'"
				class="min-h-0 flex-1 overflow-y-auto pr-1 pb-2">
				<div
					class="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
					<h1
						class="text-[calc(19px*var(--ui-fs))] font-semibold text-white">
						选择你的冒险家
					</h1>

					<!-- 倈儒扩展：职业（种族卡翻面）与初始技能 -->
					<div
						v-if="s5Enabled && selectedRace"
						class="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
						<div
							class="flex flex-wrap items-baseline justify-between gap-2">
							<p
								class="text-[calc(12.5px*var(--ui-small-fs))] text-white/55">
								职业
							</p>
							<p
								class="text-[calc(11.5px*var(--ui-small-fs))] text-white/30">
								{{ selectedRace.name }} · 翻到职业面
							</p>
						</div>
						<div
							class="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
							<button
								v-for="cls in game.classes"
								:key="cls.id"
								type="button"
								class="rounded-lg border p-2 text-left transition-colors focus-visible:outline-none"
								:class="
									game.creationClassId === cls.id
										? 'border-amber-300/50 bg-amber-300/[0.08]'
										: 'border-white/10 bg-white/[0.02] hover:border-white/25'
								"
								@click="game.chooseClass(cls.id)">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] font-medium"
									:class="
										game.creationClassId === cls.id
											? 'text-amber-200'
											: 'text-white/70'
									">
									{{ cls.name }}
								</p>
								<p
									class="mt-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-white/35">
									{{ cls.code }} · 生命 +{{ cls.life }} / 能量
									+{{ cls.energy }} · 负重
									{{ cls.encumbrance }} · 口粮
									{{ cls.rations }} · 金币
									{{ cls.gold }}
								</p>
							</button>
						</div>
						<div v-if="creationSkills.length" class="mt-2">
							<p
								class="text-[calc(11.5px*var(--ui-small-fs))] text-white/45">
								初始技能四选一：
							</p>
							<div class="mt-1 flex flex-wrap gap-2">
								<button
									v-for="sid in creationSkills"
									:key="sid"
									type="button"
									class="rounded-full border px-2.5 py-1 text-[calc(11px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
									:class="
										game.creationSkillId === sid
											? 'border-amber-300/50 bg-amber-300/10 text-amber-200'
											: 'border-white/10 bg-white/[0.02] text-white/50 hover:text-white/75'
									"
									@click="game.chooseCreationSkill(sid)">
									{{ game.findSkill(sid)?.name ?? sid }}
								</button>
							</div>
						</div>
					</div>

					<!-- 倈儒扩展：星座（熟练度 / 初始道德值 / 初始装备） -->
					<div
						v-if="game.pendingExpansions.includes('s5-liuru')"
						class="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
						<div
							class="flex flex-wrap items-baseline justify-between gap-2">
							<p
								class="text-[calc(12.5px*var(--ui-small-fs))] text-white/55">
								星座
							</p>
							<p
								class="text-[calc(11.5px*var(--ui-small-fs))] text-white/30">
								决定熟练度、初始道德值与初始装备
							</p>
						</div>
						<div
							class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
							<button
								v-for="c in game.constellations"
								:key="c.id"
								type="button"
								class="group flex flex-col items-center rounded-lg border p-1.5 transition-colors focus-visible:outline-none"
								:class="
									game.constellationId === c.id
										? 'border-amber-300/70 bg-amber-300/[0.08] ring-2 ring-amber-300/40'
										: 'border-white/10 bg-white/[0.02] hover:border-amber-300/50'
								"
								:aria-pressed="game.constellationId === c.id"
								:title="`${c.name} · ${c.text}`"
								@click="game.chooseConstellation(c.id, null)">
								<div
									v-hover-preview="cardImage(c.id)"
									class="relative w-full">
									<img
										:src="cardImage(c.id)"
										:alt="c.name"
										class="w-full rounded border border-white/10"
										draggable="false" />
									<IhZoom compact @zoom="zoomId = c.id" />
								</div>
								<p
									class="mt-1 text-center text-[calc(11.5px*var(--ui-small-fs))] font-medium"
									:class="
										game.constellationId === c.id
											? 'text-amber-200'
											: 'text-white/70'
									">
									{{ c.name }}
								</p>
							</button>
						</div>
						<div
							v-if="game.constellation"
							class="mt-2.5 border-t border-white/10 pt-2.5">
							<p
								class="text-[calc(11.5px*var(--ui-small-fs))] text-white/45">
								初始装备三选一（悬浮可预览装备）：
							</p>
							<div class="mt-1 flex flex-wrap gap-2">
								<button
									v-for="item in game.constellation.items"
									:key="item.id"
									type="button"
									class="rounded-full border px-2.5 py-1 text-[calc(11px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
									:class="
										game.constellationItemId === item.id
											? 'border-amber-300/50 bg-amber-300/10 text-amber-200'
											: 'border-white/10 bg-white/[0.02] text-white/50 hover:text-white/75'
									"
									@mouseenter="showEquipPreview(item)"
									@mouseleave="hideEquipPreview"
									@focus="showEquipPreview(item)"
									@blur="hideEquipPreview"
									@click="
										game.chooseConstellation(
											game.constellation?.id ?? '',
											item.id,
										)
									">
									{{ item.name }}
								</button>
							</div>
						</div>
					</div>

					<!-- 扩展：勾选后包内卡牌并入牌堆，专属英雄可上场；冒险包与补充包可叠加 -->
					<div
						class="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
						<div
							class="flex flex-wrap items-baseline justify-between gap-2">
							<p
								class="text-[calc(12.5px*var(--ui-small-fs))] text-white/55">
								扩展包
							</p>
							<div class="flex items-center gap-3">
								<p
									v-if="game.pendingExpansions.length"
									class="text-[calc(11.5px*var(--ui-small-fs))] text-amber-200/80 tabular-nums">
									已启用 {{ game.pendingExpansions.length }}
								</p>
								<button
									v-if="isPhone"
									type="button"
									class="cursor-pointer rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/70"
									@click="expansionsOpen = !expansionsOpen">
									{{ expansionsOpen ? "收起" : "选择扩展" }}
								</button>
							</div>
						</div>
						<template v-if="!isPhone || expansionsOpen">
						<div
							v-for="(group, groupIndex) in expansionGroups"
							:key="group.id"
							:class="
								groupIndex > 0
									? 'mt-2.5 border-t border-white/10 pt-2.5'
									: 'mt-2'
							">
							<div class="flex flex-wrap items-baseline gap-2">
								<p
									class="text-[calc(11.5px*var(--ui-small-fs))] font-medium tracking-wide text-white/55">
									{{ group.label }}
								</p>
								<span
									class="text-[calc(10.5px*var(--ui-small-fs))] text-white/30">
									{{ group.note }}
								</span>
							</div>

							<div class="mt-1.5 flex flex-wrap gap-2">
								<button
									v-for="pack in group.packs"
									:key="pack.id"
									type="button"
									class="relative flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors focus-visible:outline-none"
									:class="
										game.pendingExpansions.includes(pack.id)
											? 'border-amber-300/50 bg-amber-300/[0.08]'
											: 'border-white/10 bg-white/[0.02] hover:border-white/25'
									"
									@click="
										game.togglePendingExpansion(pack.id)
									">
									<!-- 已选中的角标（替代原来的「启用」标签） -->
									<span
										v-if="
											game.pendingExpansions.includes(
												pack.id,
											)
										"
										class="absolute -top-1.5 -right-1.5 z-10 grid h-5 w-5 place-items-center rounded-full bg-amber-300 text-[#14060f] shadow-[0_2px_8px_rgba(0,0,0,0.6)] ring-2 ring-[#0b0d13]"
										title="已启用"
										aria-label="已启用">
										<svg
											viewBox="0 0 24 24"
											class="h-3 w-3"
											fill="none"
											stroke="currentColor"
											stroke-width="3.4"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true">
											<path d="m5 12.5 4.5 4.5L19 7" />
										</svg>
									</span>
									<img
										:src="cardImage(pack.cover)"
										:alt="pack.name"
										class="w-[58px] shrink-0 rounded border border-white/10"
										draggable="false" />
									<span class="min-w-0">
										<span
											class="block text-[calc(12.5px*var(--ui-small-fs))] font-medium"
											:class="
												game.pendingExpansions.includes(
													pack.id,
												)
													? 'text-amber-200'
													: 'text-white/70'
											">
											{{ pack.name }}
										</span>
										<span
											class="mt-0.5 block text-[calc(10.5px*var(--ui-small-fs))] text-white/35">
											{{ pack.pack
											}}{{
												pack.level
													? ` · 等级 ${pack.level}`
													: ""
											}}
										</span>
									</span>
								</button>
							</div>
						</div>
						</template>
					</div>

					<div class="mt-4 flex flex-wrap justify-center gap-3">
						<button
							v-for="hero in game.availableHeroes"
							:key="hero.id"
							type="button"
							class="group flex w-[calc((100%-0.75rem)/2)] max-w-[400px] flex-col items-center rounded-xl border p-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-amber-300/60 focus-visible:outline-none sm:w-[calc((100%-1.5rem)/3)] xl:w-[calc((100%-2.25rem)/4)]"
							:class="
								selectedHero === hero.id
									? 'border-amber-300/70 bg-amber-300/[0.08] ring-2 ring-amber-300/50'
									: 'border-white/10 bg-white/[0.03] hover:border-amber-300/50'
							"
							:aria-pressed="selectedHero === hero.id"
							:title="`${hero.name} · 生命 ${hero.life} · 能量 ${hero.energy} · 负重 ${hero.encumbrance}`"
							@click="selectedHero = hero.id">
							<div
								v-hover-preview="cardImage(hero.id)"
								class="relative w-full">
								<img
									:src="cardImage(hero.id)"
									:alt="hero.name"
									class="w-full rounded-lg border border-white/10"
									draggable="false" />
								<IhZoom compact @zoom="zoomId = hero.id" />
							</div>
							<p
								class="mt-2 text-center text-[calc(15px*var(--ui-fs))] font-semibold"
								:class="
									selectedHero === hero.id
										? 'text-amber-100'
										: 'text-amber-200'
								">
								{{ hero.name }}
							</p>
						</button>
					</div>

					<div
						class="ih-setup-start mt-4 flex flex-wrap items-center justify-center gap-2">
						<button
							type="button"
							class="rounded-full bg-amber-300 px-6 py-2 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0"
							:disabled="!selectedHero"
							@click="startSelected">
							开始游戏
						</button>
					</div>

					<div class="mt-4 flex flex-wrap items-center gap-2">
						<button
							v-if="game.hasSave()"
							type="button"
							class="rounded-full border border-white/12 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-white/30 hover:text-white"
							@click="resume">
							继续上次存档
						</button>
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40 transition-colors hover:border-white/25 hover:text-white"
							@click="goHome">
							返回游戏主页
						</button>
					</div>
				</div>
			</section>

			<!-- 对局 -->
			<div
				v-else
				class="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_282px] lg:grid-rows-[minmax(0,1fr)]">
				<section class="flex min-h-0 flex-col gap-2.5">
					<IhTrack
						class="shrink-0"
						:level="game.level"
						:turn="game.turn"
						:eyes="game.eyes" />

					<!-- 中段滚动区：战斗时敌人面板在最上面（敌方在顶部、玩家在底部） -->
					<!-- 开局采购时由商店面板自己占满高度，只有货架列表内部滚动，避免内外两条滚动条 -->
					<div
						class="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5"
						:class="
							game.phase === 'market'
								? 'lg:flex lg:flex-col lg:overflow-hidden'
								: ''
						">
						<!-- 开局采购：网店式货架 -->
						<div
							v-if="game.phase === 'market'"
							class="flex min-h-0 flex-1 flex-col rounded-2xl border border-amber-300/25 bg-amber-300/[0.04] p-3">
							<div
								class="flex shrink-0 flex-wrap items-start justify-between gap-2">
								<div>
									<p
										class="text-[calc(16px*var(--ui-fs))] font-semibold text-amber-200">
										出发前的装备商店
									</p>
								</div>
								<div class="flex items-center gap-2">
									<span
										class="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-amber-200 tabular-nums">
										金币 {{ game.gold }}
									</span>
									<span
										class="rounded-full border px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] tabular-nums"
										:class="
											game.weight > game.encumbrance
												? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
												: 'border-white/12 bg-white/5 text-white/45'
										">
										负重 {{ game.weight }}/{{
											game.encumbrance
										}}
									</span>
								</div>
							</div>

							<div
								class="mt-3 grid min-h-0 grid-cols-1 gap-2 overflow-y-auto pr-1 max-lg:max-h-[46dvh] sm:grid-cols-2 lg:flex-1 xl:grid-cols-3">
								<div
									v-for="item in game.setupCatalog"
									:key="item.id"
									class="flex items-stretch gap-3 rounded-xl border p-2 transition-colors"
									:class="
										game.setupQty(item.id) > 0
											? 'border-amber-300/35 bg-amber-300/[0.06]'
											: 'border-white/8 bg-white/[0.02]'
									">
									<IhCard
										:id="item.id"
										:width="SHOP_CARD_W"
										@zoom="zoomId = $event" />
									<div
										class="flex min-w-0 flex-1 flex-col justify-between">
										<div
											class="flex items-start justify-between gap-2">
											<p
												class="min-w-0 flex-1 truncate text-[calc(12.5px*var(--ui-small-fs))] font-medium text-white/85">
												{{ item.name }}
											</p>
											<span
												class="shrink-0 text-[calc(11.5px*var(--ui-small-fs))] tabular-nums"
												:class="
													game.priceOfId(item.id) <=
													game.gold
														? 'text-amber-200/90'
														: 'text-white/30'
												">
												{{ game.priceOfId(item.id)
												}}<IhCoin
													class="ml-1"
													:size="1.05" />
											</span>
										</div>
										<p
											class="mt-0.5 line-clamp-3 text-[calc(11.5px*var(--ui-small-fs))] leading-4 text-white/35">
											{{ item.text }}
										</p>
										<div
											class="mt-1.5 flex items-center justify-between gap-2">
											<span
												class="rounded bg-white/6 px-1.5 py-0.5 text-[calc(10px*var(--ui-small-fs))] text-white/40">
												{{ SLOT_META[item.slot].label }}
												· 负重 {{ item.weight }}
											</span>
											<div
												class="flex items-center gap-1">
												<button
													type="button"
													class="grid h-5 w-5 place-items-center rounded-full border border-white/12 bg-white/5 text-[calc(12px*var(--ui-small-fs))] leading-none text-white/60 transition-colors hover:border-white/30 hover:text-white disabled:opacity-25 disabled:hover:border-white/12 focus-visible:outline-none"
													:disabled="
														game.setupQty(
															item.id,
														) === 0
													"
													@click="
														game.cartChange(
															item.id,
															-1,
														)
													">
													−
												</button>
												<span
													class="w-4 text-center text-[calc(12px*var(--ui-small-fs))] tabular-nums text-white/70">
													{{ game.setupQty(item.id) }}
												</span>
												<button
													type="button"
													class="grid h-5 w-5 place-items-center rounded-full border border-white/12 bg-white/5 text-[calc(12px*var(--ui-small-fs))] leading-none text-white/60 transition-colors hover:border-amber-300/50 hover:text-amber-200 disabled:opacity-25 disabled:hover:border-white/12 focus-visible:outline-none"
													:disabled="
														game.setupQty(
															item.id,
														) >= SETUP_STOCK ||
														game.setupCartTotal +
															game.priceOfId(
																item.id,
															) >
															game.gold
													"
													@click="
														game.cartChange(
															item.id,
															1,
														)
													">
													+
												</button>
											</div>
										</div>
									</div>
								</div>
							</div>

							<div
								class="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
								<div
									class="text-[calc(12px*var(--ui-small-fs))] text-white/55">
									合计
									<span
										class="font-semibold text-amber-200 tabular-nums"
										>{{ game.setupCartTotal }}</span
									>
									<IhCoin class="ml-1" :size="1.05" />
								</div>
								<div class="flex items-center gap-2">
									<button
										type="button"
										class="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/30 hover:text-white disabled:opacity-30 focus-visible:outline-none"
										:disabled="game.setupCartCount === 0"
										@click="game.clearCart()">
										清空
									</button>
									<button
										type="button"
										class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
										@click="game.checkout()">
										进入地牢
									</button>
								</div>
							</div>
						</div>

						<!-- 先知之刃（A7）：击败敌人后查看的敌人牌堆顶 -->
						<div
							v-if="
								seersPeekCard &&
								game.phase !== 'combat' &&
								game.phase !== 'over'
							"
							class="mb-2.5 flex items-center gap-2.5 rounded-xl border border-sky-400/25 bg-sky-400/[0.06] px-2.5 py-2">
							<img
								:src="cardImage(seersPeekCard.id)"
								:alt="seersPeekCard.name"
								class="w-[52px] shrink-0 rounded-lg border border-white/10"
								draggable="false" />
							<div
								class="min-w-0 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/55">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] font-medium text-sky-200">
									先知之刃 · 敌人牌堆下一张：{{
										seersPeekCard.name
									}}
								</p>
								<p class="mt-0.5">
									生命 {{ seersPeekCard.life }} · 伤害
									{{ seersPeekCard.damage }} · 护甲
									{{ seersPeekCard.armor }} · 弱点
									{{ seersPeekCard.weak }}（只是查看，不抽走）
								</p>
							</div>
						</div>

						<!-- 抽牌阶段：两张背面朝上，点开一张再执行 -->
						<div
							v-if="game.phase === 'draw'"
							class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
							<div
								class="mt-3 flex flex-wrap items-start justify-center gap-3 sm:gap-5">
								<div
									v-for="(id, index) in pairCards"
									:key="index"
									class="flex flex-col items-center gap-1.5">
									<div
										v-if="game.deadSide === sideOf(index)"
										class="relative overflow-hidden rounded-[12px]"
										:style="{
											width: `${PAIR_W}px`,
											height: `${PAIR_H}px`,
										}">
										<!-- 偷看时两张都亮过，弃掉的那张压暗留着；不然就只剩一个空位 -->
										<template v-if="game.peekAll">
											<img
												:src="cardImage(id)"
												alt="已弃掉的地牢卡"
												class="h-full w-full rounded-[12px] object-cover opacity-25 grayscale"
												draggable="false" />
											<div
												class="absolute inset-0 grid place-items-center rounded-[12px] bg-black/55">
												<span
													class="rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-white/45">
													已弃掉
												</span>
											</div>
										</template>
										<div
											v-else
											class="grid h-full w-full place-items-center rounded-[12px] border border-dashed border-white/15 bg-white/[0.018]">
											<div class="text-center">
												<svg
													viewBox="0 0 24 24"
													class="mx-auto h-10 w-10 text-white/15"
													aria-hidden="true">
													<path
														d="M4 7h16M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7m-8 0 1 12.5A1.5 1.5 0 0 0 9.5 21h5a1.5 1.5 0 0 0 1.5-1.5L17 7"
														fill="none"
														stroke="currentColor"
														stroke-width="1.4"
														stroke-linecap="round" />
												</svg>
												<p
													class="mt-2 text-[calc(11.5px*var(--ui-small-fs))] text-white/25">
													已弃掉
												</p>
											</div>
										</div>
									</div>
									<div
										v-else
										v-hover-preview="
											game.peekAll ||
											game.picked === sideOf(index)
												? cardImage(id)
												: null
										"
										class="relative">
										<FlipCard
											:flipped="
												game.peekAll ||
												game.picked === sideOf(index)
											"
											:flip-on-click="false"
											:draggable="false"
											axis="y"
											:width="PAIR_W"
											:height="PAIR_H"
											:radius="12"
											:tilt-max="6"
											:hover-scale="1.025"
											:glare-opacity="0.16"
											:shadow-opacity="0.5"
											background="#17131c"
											color="#f6f3ee"
											aria-label="地牢卡，点开看一看"
											@click="
												game.pickCard(sideOf(index))
											">
											<template #front>
												<img
													:src="
														cardImage(CARD_BACK_ID)
													"
													alt="地牢牌堆背面"
													class="h-full w-full rounded-[12px] object-cover"
													draggable="false" />
											</template>
											<template #back>
												<img
													:src="cardImage(id)"
													alt="地牢卡"
													class="h-full w-full object-cover"
													draggable="false" />
											</template>
										</FlipCard>
										<!-- 放大镜放在 FlipCard 外面：它按下指针时会 setPointerCapture，放里面点不到 -->
										<IhZoom
											v-if="
												game.peekAll ||
												game.picked === sideOf(index)
											"
											compact
											@zoom="zoomId = id" />
										<span
											v-if="game.picked === sideOf(index)"
											aria-hidden="true"
											class="pointer-events-none absolute -inset-1 rounded-[15px] ring-2 ring-amber-300/80 shadow-[0_0_28px_-6px_rgba(251,191,36,0.85)]" />
									</div>

									<span
										v-if="game.deadSide === sideOf(index)"
										class="h-[18px] text-[calc(10.5px*var(--ui-small-fs))] text-white/18">
										已弃掉
									</span>
								</div>
							</div>

							<div
								class="mt-3 flex flex-wrap items-center justify-center gap-2">
								<button
									v-if="game.picked"
									type="button"
									class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
									@click="game.executePick()">
									执行这张
								</button>
								<button
									v-if="
										canPeek && !game.picked && !game.peekAll
									"
									type="button"
									class="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-white/30 hover:text-white"
									@click="game.usePeek()">
									{{ peekLabel }}
								</button>
								<button
									v-if="game.relicDeck.length"
									type="button"
									class="rounded-full border px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
									:class="
										game.relicMode
											? 'border-amber-300/60 bg-amber-300/15 text-amber-100'
											: game.relicReady
												? 'border-white/12 bg-white/5 text-white/60 hover:border-amber-300/50 hover:text-amber-100'
												: 'border-white/10 bg-white/5 text-white/30 hover:text-white/50'
									"
									:title="`下一件神器需要 ${game.relicCost} 枚祝福标记（当前 ${game.blessings.length} 枚）`"
									@click="game.toggleRelic()">
									神器抽取：{{
										game.relicMode ? "开" : "关"
									}}（祝福 {{ game.blessings.length }}/{{
										game.relicCost
									}}）
								</button>
							</div>
						</div>

						<!-- 翻牌后 -->
						<div
							v-else-if="game.phase === 'reveal' && game.revealed"
							class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
							<div class="flex flex-wrap items-start gap-3">
								<IhCard
									:id="game.revealed.id"
									:width="REVEAL_W"
									:badge="`${revealedDef?.code ?? ''} · 第${game.revealed.order}张`"
									@zoom="zoomId = $event" />
								<div
									class="min-w-0 flex-1 space-y-2 sm:min-w-[220px]">
									<p
										class="text-[calc(16px*var(--ui-fs))] font-semibold text-amber-200">
										{{ revealedDef?.name }}
									</p>
									<p
										class="text-[calc(12.5px*var(--ui-small-fs))] leading-6 text-white/55">
										<span
											class="mr-1 rounded bg-white/10 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/70">
											{{ game.revealed.order }}
										</span>
										{{ revealedText }}
									</p>
									<div class="flex flex-wrap gap-2 pt-1">
										<button
											type="button"
											class="rounded-full bg-amber-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
											@click="game.resolveRevealed()">
											处理这张
										</button>
										<button
											v-for="option in game.avoidOptions"
											:key="option.id"
											type="button"
											class="rounded-full border border-sky-400/35 bg-sky-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-200/85 transition-colors hover:border-sky-300/60 focus-visible:outline-none"
											@click="
												game.avoidEncounter(option.id)
											">
											{{ option.label }}
										</button>
										<button
											v-if="
												revealedDef?.kind ===
													'skirmish' &&
												game.allItems.includes(
													'a2-item-mortelba-orb',
												) &&
												!game.enemyPeek
											"
											type="button"
											class="rounded-full border border-violet-400/40 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-200/90 transition-colors hover:border-violet-300/70 focus-visible:outline-none"
											@click="game.peekEnemyTop()">
											莫特巴尔之球：查看牌堆顶敌人
										</button>
									</div>
									<div
										v-if="enemyPeekCard"
										class="mt-2 flex items-start gap-2.5 rounded-xl border border-violet-400/25 bg-violet-400/[0.06] p-2">
										<img
											:src="cardImage(enemyPeekCard.id)"
											:alt="enemyPeekCard.name"
											class="w-[72px] shrink-0 rounded-lg border border-white/10"
											draggable="false" />
										<div
											class="text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/60">
											<p
												class="text-[calc(12.5px*var(--ui-small-fs))] font-medium text-violet-200">
												牌堆顶：{{ enemyPeekCard.name }}
											</p>
											<p class="mt-0.5">
												生命 {{ enemyPeekCard.life }}
												· 伤害
												{{ enemyPeekCard.damage }} ·
												护甲 {{ enemyPeekCard.armor }} ·
												弱点
												{{ enemyPeekCard.weak }}
											</p>
											<p class="mt-0.5 text-white/35">
												只是查看，不抽走这张敌人卡
											</p>
										</div>
									</div>
								</div>
							</div>
						</div>

						<!-- 战斗 -->
						<div
							v-else-if="game.phase === 'combat' && game.combat"
							class="rounded-2xl border border-rose-400/25 bg-rose-500/[0.04] p-3">
							<IhCombat
								:combat="game.combat"
								:energy="game.energy"
								:life="game.life"
								:weapon="game.weapon?.name ?? ''"
								:items="combatItems"
								:can-block="canBlock"
								:can-frenzy="canFrenzy"
								:belt="
									game.allItems.includes(
										's3-item-ogre-strength-belt',
									) && game.perLevel.ogreBelt < 1
								"
								:pay-life="equippedPayLife"
								:unarmed-combat="
									game.skills.includes(
										's1-skill-unarmed-combat',
									)
								"
								:bribe="bribeInfo"
								:sting="
									game.combat?.step === 'initial' &&
									game.allItems.includes(
										'a5-item-glasgow-thorn',
									) &&
									game.perLevel.sting < 1
								"
								:life-drain="
									game.combat?.step === 'initial' &&
									game.skills.includes(
										'a6-skill-life-drain',
									) &&
									game.energy >= 2
								"
								:blessing-avoid="
									game.blessings.length > 0 &&
									Boolean(
										game.findEnemy(
											game.combat?.enemyId ?? '',
										)?.blessingAvoid,
									)
								"
								:extra-strike="game.extraStrike"
								:tax="game.combat?.tax ?? 0"
								:drain-shield="drainShieldReady"
								:cloak-avoid="cloakReady"
								:undead-potion="undeadPotionReady"
								:undead-kill-ok="undeadKillOk"
								:magic-acorn="magicAcornReady"
								:greedy="greedyReady"
								:torch-kill="torchKillReady"
								:phase-shift="phaseShiftReady"
								:rage-fist="rageFistReady"
								@sting="game.fireSting()"
								@life-drain="game.useLifeDrain()"
								@blessing-avoid="game.avoidWithBlessing()"
								@whip-again="game.whipAgain()"
								@drain-shield="game.drainBlock()"
								@torch-kill="game.useTorchKill()"
								@phase-shift="game.usePhaseShift()"
								@rage-fist="game.useRageFist()"
								@cloak-avoid="game.avoidWithCloak()"
								@undead-kill="game.useUndeadPotion('kill')"
								@undead-mark="game.useUndeadPotion('mark')"
								@magic-acorn="game.useMagicAcorn()"
								@lucky-self="game.useLuckySelf()"
								@bribe="game.bribeEnemy()"
								@initial="game.enemyInitial()"
								@block="game.blockInitial()"
								@strike="
									(n, f, belt, life, greedy) =>
										game.strike(n, f, {
											belt,
											payLife: life,
											greedy,
										})
								"
								:reroll="game.rerollAsk"
								@reroll="
									(again, flip, farzad, skull) =>
										game.resolveReroll(
											again,
											flip,
											farzad,
											skull,
										)
								"
								@counter="game.enemyCounter()"
								@use-item="game.useItem"
								@zoom="zoomId = $event" />
							<div
								v-if="game.luckyAsk"
								class="mt-2.5 rounded-xl border border-fuchsia-300/35 bg-fuchsia-400/[0.08] px-3 py-2.5">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-fuchsia-100">
									幸运药水
								</p>
								<p
									class="mt-0.5 text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/55">
									{{
										game.luckyAsk.step === "initial"
											? "敌人的初始攻击"
											: "敌人的反击"
									}}掷出 [{{
										game.luckyAsk.values.join(" ")
									}}]，预计命中。可以弃掉背包里的幸运药水，重掷它的全部攻击骰；也可以保留药水照常结算。
								</p>
								<div class="mt-2 flex flex-wrap gap-2">
									<button
										type="button"
										class="rounded-full bg-fuchsia-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#1a0c25] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
										@click="game.resolveLuckyEnemy(true)">
										弃掉幸运药水 · 重掷敌方骰子
									</button>
									<button
										type="button"
										class="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/70 transition-colors hover:border-white/35 hover:text-white focus-visible:outline-none"
										@click="game.resolveLuckyEnemy(false)">
										保留药水 · 照常结算
									</button>
								</div>
							</div>
						</div>

						<!-- 剧情 -->
						<div
							v-else-if="game.phase === 'story'"
							class="rounded-2xl border border-violet-400/25 bg-violet-500/[0.05] p-3">
							<div
								v-if="
									game.skills.includes(
										's5-liuru-skill-blur',
									) && game.perLevel.blur < 1
								"
								class="mb-2">
								<button
									type="button"
									class="rounded-full border border-sky-300/40 bg-sky-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-100 transition-colors hover:border-sky-200/70 focus-visible:outline-none"
									@click="game.useBlur()">
									迅不可视：移除一张只有 1
									只眼睛的剧情卡（每层一次）
								</button>
							</div>
							<template v-if="game.coinAsk">
								<p
									class="text-[calc(16px*var(--ui-fs))] font-semibold text-violet-200">
									命运硬币
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-6 text-white/55">
									即将抽取剧情卡。可以弃掉背包里的命运硬币，改为抽
									2 张剧情卡并保留其中 1
									张；也可以留着硬币，按正常流程抽 1 张。
								</p>
								<div
									class="mt-3 flex flex-wrap items-center gap-2">
									<button
										type="button"
										class="rounded-full bg-violet-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#1a0c25] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
										@click="game.useCoinOfFate()">
										弃掉硬币 · 抽 2 选 1
									</button>
									<button
										type="button"
										class="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/70 transition-colors hover:border-white/35 hover:text-white focus-visible:outline-none"
										@click="game.declineCoinOfFate()">
										保留硬币 · 抽 1 张
									</button>
								</div>
							</template>

							<template v-else-if="game.climbAsk">
								<p
									class="text-[calc(16px*var(--ui-fs))] font-semibold text-violet-200">
									险峻陡坡 · 攀爬中
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-6 text-white/55">
									再掷 1d6 尝试攀爬：1 失去「层数
									+2」生命；2/3 失去 1 点能量；4/5 获得 1
									枚金币；6 登顶获得等同层数的金币、1
									张战利品与 1 瓶药剂。可随时收手离开。
								</p>
								<div
									class="mt-3 flex flex-wrap items-center gap-2">
									<button
										type="button"
										class="rounded-full bg-violet-300 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#1a0c25] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
										@click="game.climbAgain()">
										再攀一次（掷 1d6）
									</button>
									<button
										type="button"
										class="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/70 transition-colors hover:border-white/35 hover:text-white focus-visible:outline-none"
										@click="game.stopClimb()">
										收手离开
									</button>
								</div>
							</template>

							<template v-else-if="bossInfo && game.pendingBoss">
								<p
									class="text-[calc(16px*var(--ui-fs))] font-semibold text-violet-200">
									最终决战
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-6 text-white/55">
									眼睛数已达 {{ EYES_TO_BOSS }}。击败的敌人中
									<b class="text-violet-200">
										{{
											WEAKNESS_META[bossInfo.weak].label
										}}</b
									>
									最多，所以挡在你面前的是「{{
										bossInfo.name
									}}」。
								</p>
								<div
									class="mt-3 flex flex-wrap items-center gap-2">
									<button
										v-if="!game.divine?.done"
										type="button"
										class="rounded-full border border-violet-400/40 bg-violet-400/15 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-200 transition-colors hover:border-violet-300/60"
										@click="game.openBlessings()">
										神圣探访：翻开祝福（{{
											game.blessings.length
										}}）
									</button>
									<button
										type="button"
										class="rounded-full bg-rose-400 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#1c0509] transition-transform hover:-translate-y-0.5"
										@click="game.beginBossFight()">
										迎战
									</button>
								</div>
								<div
									v-if="game.divine?.done"
									class="mt-3 flex flex-wrap gap-1.5">
									<span
										v-for="(kind, index) in game.divine
											.opened"
										:key="index"
										class="rounded-md border border-violet-400/25 bg-violet-400/10 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-violet-200/80">
										{{ BLESSING_META[kind].label }} ·
										{{ BLESSING_META[kind].text }}
									</span>
								</div>
							</template>

							<template v-else-if="storyDef && game.story">
								<div class="flex flex-wrap items-start gap-3">
									<IhCard
										:id="storyDef.id"
										:width="176"
										:badge="`${storyDef.code} · ${storyDef.eyes} 眼`"
										@zoom="zoomId = $event" />
									<div class="min-w-[220px] flex-1">
										<p
											class="text-[calc(16px*var(--ui-fs))] font-semibold text-violet-200">
											{{ storyDef.name }}
										</p>
										<p
											class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-6 text-white/55">
											{{ storyDef.text }}
										</p>
										<div class="mt-2 space-y-1.5">
											<button
												v-for="(
													choice, index
												) in storyDef.choices"
												:key="index"
												type="button"
												class="block w-full rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left transition-colors hover:border-violet-300/50 hover:bg-violet-400/[0.07] focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
												@click="
													game.chooseStory(index)
												">
												<p
													class="text-[calc(12.5px*var(--ui-small-fs))] font-medium text-white/85">
													{{ choice.label }}
												</p>
												<p
													class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/40">
													{{ choice.desc }}
												</p>
												<p
													class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-amber-200/75">
													{{ choice.effect }}
												</p>
											</button>
										</div>
									</div>
								</div>
							</template>

							<template v-else-if="storyPickView">
								<p
									class="text-[calc(16px*var(--ui-fs))] font-semibold text-violet-200">
									抽取 2 张剧情卡 · 选择 1 张
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-6 text-white/50">
									抽取了 2 张剧情卡：任选 1 张执行，另 1
									张放回牌堆底。
								</p>
								<div class="mt-3 grid gap-3 sm:grid-cols-2">
									<button
										v-for="side in ['a', 'b'] as const"
										:key="side"
										type="button"
										class="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-left transition-colors hover:border-violet-300/60 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
										@click="game.chooseStoryPick(side)">
										<img
											:src="
												cardImage(
													storyPickView[side].id,
												)
											"
											:alt="storyPickView[side].name"
											class="w-[92px] shrink-0 rounded-lg border border-white/10"
											draggable="false" />
										<div class="min-w-0">
											<p
												class="text-[calc(13px*var(--ui-small-fs))] font-semibold text-violet-200">
												{{ storyPickView[side].name }}
											</p>
											<p
												class="mt-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/35">
												{{ storyPickView[side].eyes }}
												眼
											</p>
											<p
												class="mt-0.5 line-clamp-4 text-[calc(11.5px*var(--ui-small-fs))] leading-4 text-white/45">
												{{ storyPickView[side].text }}
											</p>
										</div>
									</button>
								</div>
							</template>
						</div>

						<!-- 营地 / 商人 / 祭坛 -->
						<div
							v-else-if="
								game.phase === 'interact' && game.interact
							"
							class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
							<template v-if="game.interact.kind === 'camp'">
								<p
									class="text-[calc(16px*var(--ui-fs))] font-semibold text-emerald-200">
									营地
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/50">
									选择一项行动：
								</p>
								<div class="mt-2 grid gap-2 sm:grid-cols-3">
									<button
										type="button"
										class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-emerald-300/50"
										@click="game.campAction('cook')">
										<p
											class="text-[calc(13px*var(--ui-small-fs))] font-medium text-white/85">
											烹饪
										</p>
										<p
											class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
											消耗 1 份口粮，恢复 3 点能量
										</p>
									</button>
									<button
										type="button"
										class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-emerald-300/50"
										@click="game.campAction('search')">
										<p
											class="text-[calc(13px*var(--ui-small-fs))] font-medium text-white/85">
											搜索
										</p>
										<p
											class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
											获得 1 份口粮
										</p>
									</button>
									<button
										type="button"
										class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-emerald-300/50"
										@click="game.campAction('rest')">
										<p
											class="text-[calc(13px*var(--ui-small-fs))] font-medium text-white/85">
											休息
										</p>
										<p
											class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
											消耗 1 份口粮，恢复 2 点生命并解 1
											层毒
										</p>
									</button>
								</div>
								<button
									v-if="
										game.backpack.includes(
											's3-item-golden-morel',
										)
									"
									type="button"
									class="mt-2 rounded-full border border-emerald-300/40 bg-emerald-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-200 transition-colors hover:border-emerald-200/70 focus-visible:outline-none"
									@click="game.eatGoldenMorel()">
									吃金羊肚菌：不耗行动，回满生命
								</button>
								<div class="mt-2 flex flex-wrap gap-2">
									<button
										v-if="
											game.skills.includes(
												's5-liuru-skill-dark-arts',
											) && game.perLevel.darkArts < 1
										"
										type="button"
										class="rounded-full border border-violet-300/40 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-200 transition-colors hover:border-violet-200/70 focus-visible:outline-none"
										@click="game.useDarkArts()">
										黑暗技艺：把一瓶药剂换成另一瓶（道德
										−1，每层一次）
									</button>
									<button
										v-if="
											game.followers.some(
												(f) =>
													f.id === 's5-follower-rim',
											)
										"
										type="button"
										class="rounded-full border border-rose-300/40 bg-rose-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-rose-200 transition-colors hover:border-rose-200/70 focus-visible:outline-none"
										@click="game.giftRim()">
										给魅魔莉姆送礼物（2 金币，好感
										{{ game.rimHearts }}/3）
									</button>
									<button
										v-if="
											game.followers.some(
												(f) =>
													f.id === 's5-follower-rim',
											)
										"
										type="button"
										class="rounded-full border border-rose-300/40 bg-rose-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-rose-200 transition-colors hover:border-rose-200/70 focus-visible:outline-none"
										@click="game.rimHeal()">
										魅魔莉姆：在营地消耗 1 点体力回 2 点生命
									</button>
								</div>
								<div
									v-if="
										game.expansions.includes(
											's4-troll-tavern',
										) ||
										game.expansions.includes('s5-liuru')
									"
									class="mt-2.5 rounded-xl border border-amber-300/20 bg-amber-300/[0.03] p-2.5">
									<p
										class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-amber-200/85">
										酒馆 · 随从
									</p>
									<div
										v-if="game.followerList.length"
										class="mt-1.5 space-y-1">
										<div
											v-for="f in game.followerList"
											:key="f.id"
											class="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-white/[0.03] px-2 py-1">
											<button
												type="button"
												class="replay-zoom text-left text-[calc(12px*var(--ui-small-fs))] text-white/75 hover:text-amber-200 focus-visible:outline-none"
												@click="zoomId = f.id">
												{{ f.def.name }}
												<span
													class="text-white/45 tabular-nums"
													>士气 {{ f.morale }}/{{
														f.cap
													}}</span
												>
											</button>
											<div
												class="flex items-center gap-1">
												<button
													type="button"
													class="rounded-full border border-white/12 bg-white/5 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-amber-300/50 hover:text-amber-200 disabled:opacity-30 focus-visible:outline-none"
													:disabled="
														f.morale >= f.cap ||
														game.gold < 1
													"
													@click="
														game.restoreFollowerMorale(
															f.id,
														)
													">
													打气（1 金）
												</button>
												<button
													type="button"
													class="rounded-full border border-white/12 bg-white/5 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/50 hover:text-rose-200 focus-visible:outline-none"
													@click="
														game.dismissFollower(
															f.id,
															'被解雇',
														)
													">
													解雇
												</button>
											</div>
										</div>
									</div>
									<p
										v-else
										class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-white/35">
										队伍里还没有随从。
									</p>
									<div
										v-if="hireableFollowers.length"
										class="mt-2 flex flex-wrap gap-1.5">
										<button
											v-for="f in hireableFollowers"
											:key="f.id"
											type="button"
											class="rounded-full border px-2.5 py-1 text-[calc(11.5px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
											:class="
												game.gold >= f.cost
													? 'border-amber-300/35 bg-amber-300/10 text-amber-100 hover:border-amber-200/70'
													: 'border-white/10 bg-white/5 text-white/30'
											"
											:title="`${f.text} ${f.penalty}`"
											:disabled="game.gold < f.cost"
											@click="game.hireFollower(f.id)">
											雇佣 {{ f.name }} · {{ f.cost }} 金
											· 士气 {{ f.morale }}
										</button>
									</div>
								</div>
							</template>

							<template
								v-else-if="game.interact.kind === 'altar'">
								<p
									class="text-[calc(16px*var(--ui-fs))] font-semibold text-sky-200">
									祭坛
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/50">
									跪在祭坛前，选择一种祈祷：
								</p>
								<div class="mt-2 grid gap-2 sm:grid-cols-2">
									<button
										type="button"
										class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-sky-300/50"
										@click="game.altarAction('bless')">
										<p
											class="text-[calc(13px*var(--ui-small-fs))] font-medium text-white/85">
											祝福
										</p>
										<p
											class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
											获得 1 枚祝福标记
										</p>
									</button>
									<button
										type="button"
										class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-sky-300/50"
										@click="game.altarAction('heal')">
										<p
											class="text-[calc(13px*var(--ui-small-fs))] font-medium text-white/85">
											治疗
										</p>
										<p
											class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
											掷 1d6-1d6（两骰差值），移除等量中毒
										</p>
									</button>
								</div>
							</template>

							<template
								v-else-if="game.interact.kind === 'merchant'">
								<div
									class="flex flex-wrap items-start justify-between gap-2">
									<p
										class="text-[calc(16px*var(--ui-fs))] font-semibold text-amber-200">
										商人
									</p>
									<div class="flex items-center gap-2">
										<span
											class="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-amber-200 tabular-nums">
											金币 {{ game.gold }}
										</span>
										<span
											class="rounded-full border px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] tabular-nums"
											:class="
												game.weight > game.encumbrance
													? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
													: 'border-white/12 bg-white/5 text-white/45'
											">
											负重 {{ game.weight }}/{{
												game.encumbrance
											}}
										</span>
									</div>
								</div>

								<div
									class="mt-3 grid max-h-[38dvh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:max-h-[48dvh] xl:grid-cols-3">
									<div
										v-for="lot in shopLots"
										:key="lot.key"
										class="flex items-stretch gap-3 rounded-xl border p-2 transition-colors"
										:class="
											lot.sold
												? 'border-white/8 bg-white/[0.01] opacity-40'
												: game.shopQty(lot.id) > 0
													? 'border-amber-300/35 bg-amber-300/[0.06]'
													: 'border-white/8 bg-white/[0.02]'
										">
										<IhCard
											:id="lot.id"
											:width="SHOP_CARD_W"
											:dim="lot.sold"
											@zoom="zoomId = $event" />
										<div
											class="flex min-w-0 flex-1 flex-col justify-between">
											<div
												class="flex items-start justify-between gap-2">
												<p
													class="min-w-0 flex-1 truncate text-[calc(12.5px*var(--ui-small-fs))] font-medium text-white/85">
													{{ lot.name }}
												</p>
												<span
													class="shrink-0 text-[calc(11.5px*var(--ui-small-fs))] tabular-nums"
													:class="
														lot.sold
															? 'text-white/25'
															: lot.price <=
																  game.gold
																? 'text-amber-200/90'
																: 'text-white/30'
													">
													<template v-if="lot.sold"
														>已买下</template
													>
													<template v-else
														>{{ lot.price
														}}<IhCoin
															class="ml-1"
															:size="1.05"
													/></template>
												</span>
											</div>
											<p
												class="mt-0.5 line-clamp-3 text-[calc(11.5px*var(--ui-small-fs))] leading-4 text-white/35">
												{{ lot.text }}
											</p>
											<div
												class="mt-1.5 flex items-center justify-between gap-2">
												<span
													class="rounded bg-white/6 px-1.5 py-0.5 text-[calc(10px*var(--ui-small-fs))] text-white/40">
													{{ lot.slotLabel }} · 负重
													{{ lot.weight }}
												</span>
												<div
													v-if="!lot.sold"
													class="flex items-center gap-1">
													<button
														v-if="hasEmerald"
														type="button"
														class="rounded-full border border-emerald-300/45 bg-emerald-400/10 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-emerald-100 transition-colors hover:border-emerald-200/80 focus-visible:outline-none"
														:title="`弃掉翡翠，免费获得「${lot.name}」`"
														@click="
															game.takeWithEmerald(
																lot.id,
															)
														">
														翡翠兑换
													</button>
													<button
														type="button"
														class="grid h-5 w-5 place-items-center rounded-full border border-white/12 bg-white/5 text-[calc(12px*var(--ui-small-fs))] leading-none text-white/60 transition-colors hover:border-white/30 hover:text-white disabled:opacity-25 disabled:hover:border-white/12 focus-visible:outline-none"
														:disabled="
															game.shopQty(
																lot.id,
															) === 0
														"
														@click="
															game.shopCartChange(
																lot.id,
																-1,
															)
														">
														−
													</button>
													<span
														class="w-4 text-center text-[calc(12px*var(--ui-small-fs))] tabular-nums text-white/70">
														{{
															game.shopQty(lot.id)
														}}
													</span>
													<button
														type="button"
														class="grid h-5 w-5 place-items-center rounded-full border border-white/12 bg-white/5 text-[calc(12px*var(--ui-small-fs))] leading-none text-white/60 transition-colors hover:border-amber-300/50 hover:text-amber-200 disabled:opacity-25 disabled:hover:border-white/12 focus-visible:outline-none"
														:disabled="
															game.shopQty(
																lot.id,
															) >=
																game.shopMaxQty(
																	lot.id,
																) ||
															game.shopCartTotal +
																lot.price >
																game.gold
														"
														@click="
															game.shopCartChange(
																lot.id,
																1,
															)
														">
														+
													</button>
												</div>
											</div>
										</div>
									</div>
								</div>

								<div
									class="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-black/20 px-2.5 py-2">
									<span
										class="text-[calc(11px*var(--ui-small-fs))] text-white/30"
										>出售：</span
									>
									<button
										v-for="item in bagItems"
										:key="item.id"
										type="button"
										class="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-amber-300/50 hover:text-white"
										@click="game.sell(item.id)">
										{{ item.name
										}}<template v-if="item.count > 1"
											>×{{ item.count }}</template
										>
										+{{ game.sellValue
										}}<IhCoin class="ml-1" :size="1" />
									</button>
									<span
										v-if="!bagItems.length"
										class="text-[calc(11px*var(--ui-small-fs))] text-white/20">
										背包里没有可卖的东西
									</span>
								</div>

								<div
									class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
									<div
										class="text-[calc(12px*var(--ui-small-fs))] text-white/55">
										合计
										<span
											class="font-semibold text-amber-200 tabular-nums"
											>{{ game.shopCartTotal }}</span
										>
										<IhCoin class="ml-1" :size="1.05" />
									</div>
									<div class="flex items-center gap-2">
										<button
											type="button"
											class="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/30 hover:text-white disabled:opacity-30 focus-visible:outline-none"
											:disabled="game.shopCartCount === 0"
											@click="game.clearShopCart()">
											清空
										</button>
										<button
											type="button"
											class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
											@click="game.checkoutShop()">
											{{
												game.shopCartCount === 0
													? "离开商店"
													: "结账，离开商店"
											}}
										</button>
									</div>
								</div>
							</template>
						</div>
					</div>

					<!-- 玩家面板固定在下部 -->
					<IhStatus
						v-if="game.hero"
						class="shrink-0"
						:class="
							replayMode
								? 'pointer-events-auto cursor-default'
								: ''
						"
						:hero-id="game.hero.id"
						:hero-name="game.hero.name"
						:specialty="game.hero.specialty"
						:life="game.life"
						:max-life="game.maxLife"
						:energy="game.energy"
						:max-energy="game.maxEnergy"
						:rations="game.rations"
						:gold="game.gold"
						:poison="game.poison"
						:morality="game.morality"
						:weight="game.weight"
						:encumbrance="game.encumbrance"
						:gear="game.gear"
						:skills="game.skills"
						:blessings="game.blessings.length"
						:fanny-pack="
							game.fannyPack ? findItem(game.fannyPack) : null
						"
						@zoom="zoomId = $event"
						@unequip="game.unequip" />
				</section>

				<IhLog
					class="hidden max-h-full min-h-0 lg:flex"
					:entries="game.log" />
			</div>
		</div>

		<!-- 星座初始装备悬浮预览：桌面端悬浮非金币选项时，屏幕左侧中间展示 1~2 张装备卡 -->
		<Teleport to="body">
			<Transition name="fade">
				<div
					v-if="hoverEquipIds.length && isDesktop && !zoomId"
					class="pointer-events-none fixed top-1/2 left-[clamp(10px,2vw,34px)] z-[80] flex -translate-y-1/2 items-center gap-3">
					<img
						v-for="id in hoverEquipIds"
						:key="id"
						:src="cardImage(id)"
						:alt="findItem(id)?.name ?? ''"
						class="max-h-[min(74dvh,660px)] rounded-xl object-contain shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] ring-1 ring-white/15"
						:style="
							hoverEquipIds.length > 1
								? 'width: min(24vw, 260px)'
								: 'width: min(34vw, 330px)'
						"
						draggable="false" />
				</div>
			</Transition>
		</Teleport>

		<!-- 卡牌放大：只有图片本身，点一下或按 Esc 关闭 -->
		<Teleport to="body">
			<Transition name="fade">
				<div
					v-if="zoomId"
					class="fixed inset-0 z-[70] cursor-zoom-out bg-black/70 p-3 sm:p-5"
					role="dialog"
					aria-modal="true"
					@click="zoomId = null">
					<img
						:src="cardImage(zoomId)"
						alt="卡牌"
						class="mx-auto block h-[min(92dvh,100%)] w-auto max-w-full rounded-lg object-contain shadow-[0_30px_90px_-30px_rgba(0,0,0,0.9)]"
						draggable="false" />
				</div>
			</Transition>
		</Teleport>

		<!-- 背包：悬浮窗口，每件物品一张大卡；点卡面弹菜单，点放大镜看大图 -->
		<IhModal
			v-model:show="bagOpen"
			title="背包"
			:subtitle="`负重 ${game.weight}/${game.encumbrance} · 共 ${bagTotalCount} 件`"
			:close-on-esc="!zoomId"
			max-width="680px">
			<template v-if="bagEntries.length">
				<!-- 分类页签：全部 / 药剂 / 各装备槽 / 物品 -->
				<div class="mb-3 flex flex-wrap gap-1.5">
					<button
						v-for="tab in bagTabs"
						:key="tab.id"
						type="button"
						class="rounded-full border px-2.5 py-1 text-[calc(11.5px*var(--ui-small-fs))] transition-colors focus-visible:outline-none"
						:class="
							bagCat === tab.id
								? 'border-amber-300/60 bg-amber-300/15 text-amber-200'
								: 'border-white/10 bg-white/[0.03] text-white/50 hover:border-white/25 hover:text-white'
						"
						@click="pickBagCat(tab.id)">
						{{ tab.label }}
						<span class="ml-0.5 tabular-nums opacity-60">{{
							tab.count
						}}</span>
					</button>
				</div>

				<div
					v-if="filteredBagEntries.length"
					class="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
					<div
						v-for="entry in filteredBagEntries"
						:key="entry.key"
						class="flex flex-col items-center">
						<div
							:ref="(el) => setBagEl(entry.key, el)"
							class="relative cursor-pointer rounded-xl"
							:class="
								bagMenu?.key === entry.key
									? 'ring-2 ring-amber-300/80 ring-offset-2 ring-offset-[#0b0d13]'
									: ''
							"
							@click="toggleBagMenu(entry)">
							<!-- 已装备的同名物品：左上角「已装备」角标；重复物品合并并标数量 -->
							<IhCard
								:id="entry.id"
								:width="172"
								:clickable="false"
								:badge="
									entry.id === 'f1-item-fanny-pack'
										? '腰包 · 始终装备'
										: entry.inFannyPack
											? entry.total > 1
												? `腰包内 ×${entry.total}`
												: '腰包内'
											: entry.equipped
												? entry.total > 1
													? `已装备 ×${entry.total}`
													: '已装备'
												: entry.total > 1
													? `×${entry.total}`
													: undefined
								"
								:tone="entry.equipped ? '#fbbf24' : '#f59e0b'"
								@zoom="zoomId = $event" />
						</div>
						<p
							class="mt-1.5 text-center text-[calc(10.5px*var(--ui-small-fs))] text-white/30 tabular-nums">
							<template v-if="entry.id === 'f1-item-fanny-pack'">
								始终装备 · 背包最重 3 件不计负重
							</template>
							<template v-else-if="entry.inFannyPack">
								腰包内 · 不计负重<template
									v-if="entry.bagCount > 1">
									· 共 {{ entry.bagCount }} 件</template
								>
							</template>
							<template v-else-if="entry.equipped">
								装备中 · {{ entry.slotLabel }}槽
								<template v-if="entry.bagCount > 0">
									· 背包 {{ entry.bagCount }} 件
								</template>
							</template>
							<template v-else>
								{{
									entry.item.slot === "AS" ||
									entry.item.kind === "potion"
										? "可使用"
										: "可装备"
								}}
							</template>
							· 负重 {{ entry.weight
							}}<template v-if="entry.total > 1">
								· 共 {{ entry.total }} 件
							</template>
						</p>
					</div>
				</div>
				<p
					v-else
					class="py-8 text-center text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
					这个分类里还没有东西。
				</p>
			</template>
			<p
				v-else
				class="py-8 text-center text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
				背包是空的。
			</p>
		</IhModal>

		<!-- 背包里点放大镜弹出的使用 / 丢弃菜单 -->
		<Teleport to="body">
			<div
				v-if="bagMenu"
				class="fixed z-[80] w-[150px] rounded-xl border border-white/15 bg-[#12141b] p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.95)]"
				:style="{
					left: `${bagMenu.left}px`,
					top: `${bagMenu.top}px`,
					transform:
						bagMenu.place === 'above'
							? 'translate(-50%, -100%)'
							: 'translate(-50%, 0)',
				}">
				<p
					class="truncate px-1.5 pb-1 text-[calc(11px*var(--ui-small-fs))] text-white/35">
					{{ bagMenu.name
					}}<template v-if="bagMenu.total > 1">
						×{{ bagMenu.total }}</template
					>
				</p>
				<button
					v-if="bagMenu.slot"
					type="button"
					class="w-full rounded-lg bg-amber-300 px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] font-semibold text-[#14060f] hover:bg-amber-200 focus-visible:outline-none"
					@click="bagAction('unequip')">
					卸下
				</button>
				<button
					v-if="
						bagMenu.bagCount > 0 &&
						bagMenu.id !== 'f1-item-fanny-pack'
					"
					type="button"
					class="w-full rounded-lg px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] focus-visible:outline-none"
					:class="
						bagMenu.slot
							? 'mt-1 border border-white/10 text-white/55 hover:border-amber-300/40 hover:text-amber-200'
							: 'bg-amber-300 font-semibold text-[#14060f] hover:bg-amber-200'
					"
					@click="bagAction('use')">
					{{ bagMenu.useLabel
					}}<span v-if="bagMenu.bagCount > 1"
						>×{{ bagMenu.bagCount }}</span
					>
				</button>
				<button
					v-if="
						bagMenu.bagCount > 0 &&
						bagMenu.id !== 'f1-item-fanny-pack'
					"
					type="button"
					class="mt-1 w-full rounded-lg border border-white/10 px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-white/55 hover:border-rose-400/40 hover:text-rose-200 focus-visible:outline-none"
					@click="bagAction('drop')">
					丢弃<template v-if="bagMenu.bagCount > 1"> 1 件</template>
				</button>
				<button
					type="button"
					class="mt-1 w-full rounded-lg px-2 py-1 text-[calc(11.5px*var(--ui-small-fs))] text-white/30 hover:text-white/60 focus-visible:outline-none"
					@click="bagMenu = null">
					取消
				</button>
			</div>
		</Teleport>

		<!-- 权杖：抽 2 张敌人卡，任选 1 张面对，另 1 张弃掉 -->
		<IhModal
			:show="Boolean(game.enemyPick)"
			:closable="false"
			title="权杖 · 选择敌人"
			subtitle="抽取 2 张敌人卡：任选 1 张面对，另 1 张弃掉放回牌堆底。"
			max-width="560px">
			<div v-if="enemyPickView" class="grid grid-cols-2 gap-3">
				<button
					v-for="side in ['a', 'b'] as const"
					:key="side"
					type="button"
					class="flex flex-col items-center rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition-colors hover:border-amber-300/60 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
					@click="game.chooseEnemyPick(side)">
					<img
						:src="cardImage(enemyPickView[side].id)"
						:alt="enemyPickView[side].name"
						class="w-full rounded-lg border border-white/10"
						draggable="false" />
					<p
						class="mt-2 text-center text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-amber-200">
						{{ enemyPickView[side].name }}
					</p>
					<p
						class="mt-0.5 text-center text-[calc(11px*var(--ui-small-fs))] text-white/45 tabular-nums">
						生命 {{ enemyPickView[side].life }} · 伤害
						{{ enemyPickView[side].damage }} · 护甲
						{{ enemyPickView[side].armor }} · 弱点
						{{ enemyPickView[side].weak }}
					</p>
				</button>
			</div>
		</IhModal>

		<!-- 学技能 -->
		<IhModal
			v-model:show="learnShow"
			title="学习技能"
			:subtitle="`消耗墓园里的敌人卡学 1 项新技能：与你的专长（${SPECIALTY_META[game.heroSpecialty]}）相符消耗 3 张，跨专长消耗 5 张。墓园现有 ${game.graveyard.length} 张。`"
			max-width="620px">
			<div class="grid gap-2 sm:grid-cols-2">
				<button
					v-for="skill in game.learnable"
					:key="skill.id"
					type="button"
					class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left transition-colors hover:border-emerald-300/50 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-white/10"
					:disabled="
						game.graveyard.length < game.skillLearnCost(skill.id)
					"
					@click="
						game.learnSkill(skill.id);
						learnShow = false;
					">
					<p
						class="flex flex-wrap items-center gap-1 text-[calc(13px*var(--ui-small-fs))] font-medium text-white/85">
						{{ skill.name }}
						<span
							class="text-[calc(10.5px*var(--ui-small-fs))] font-normal text-white/35"
							>{{ SPECIALTY_META[skill.specialty] }}</span
						>
						<span
							class="ml-auto rounded-full border px-1.5 py-0.5 text-[calc(10px*var(--ui-small-fs))] font-normal tabular-nums"
							:class="
								skill.specialty === game.heroSpecialty
									? 'border-emerald-300/40 bg-emerald-400/10 text-emerald-200'
									: 'border-amber-300/30 bg-amber-400/10 text-amber-200/80'
							">
							{{ game.skillLearnCost(skill.id) }} 张{{
								skill.specialty === game.heroSpecialty
									? " · 专长相符"
									: " · 跨专长"
							}}
						</span>
					</p>
					<p
						class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/40">
						{{ skill.text }}
					</p>
				</button>
			</div>
			<p
				v-if="!game.learnable.length"
				class="text-[calc(12px*var(--ui-small-fs))] text-white/35">
				墓园里的敌人卡还不够 3 张，或者能学的技能已经学完了。
			</p>
			<p
				v-else-if="
					!game.learnable.some(
						(s) =>
							game.graveyard.length >= game.skillLearnCost(s.id),
					)
				"
				class="text-[calc(12px*var(--ui-small-fs))] text-white/35">
				墓园里的敌人卡还不够 5 张，暂时只能学习与专长相符的技能（需要 3
				张）。
			</p>
		</IhModal>

		<!-- 结算 -->
		<IhModal
			:show="!replayMode && game.phase === 'over'"
			:closable="false"
			max-width="520px"
			:title="game.life > 0 ? '退休' : '倒在地下城'"
			:subtitle="
				game.life > 0
					? '你活着走出了铁盔地牢，得分如下。'
					: '这一次，地下城留下了你。'
			">
			<div class="space-y-2">
				<div
					v-for="row in scoreRows"
					:key="row.label"
					class="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-1.5">
					<span
						class="text-[calc(12px*var(--ui-small-fs))] text-white/50"
						>{{ row.label }}</span
					>
					<span
						class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-white/85 tabular-nums"
						>{{ row.value }}</span
					>
				</div>
				<div
					class="flex items-center justify-between rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2">
					<span
						class="text-[calc(13px*var(--ui-small-fs))] font-medium text-amber-200"
						>得分</span
					>
					<span
						class="text-[calc(18px*var(--ui-fs))] font-semibold text-amber-200 tabular-nums"
						>{{ game.scoreBreakdown.total }}</span
					>
				</div>
			</div>
			<template #footer>
				<div class="flex items-center justify-between gap-2">
					<div class="flex items-center gap-2">
						<button
							v-if="
								game.lastRecord &&
								game.actions.length &&
								!saveReplayDone
							"
							type="button"
							class="rounded-full border border-amber-300/35 bg-amber-300/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-amber-200/85 transition-colors hover:border-amber-200/70 hover:text-amber-100 focus-visible:outline-none"
							@click="saveReplay">
							保存本局回放
						</button>
						<span
							v-else-if="saveReplayDone"
							class="text-[calc(12px*var(--ui-small-fs))] text-emerald-300/70">
							回放已保存
						</span>
					</div>
					<div class="flex items-center gap-2">
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] text-white/55 hover:border-white/25 hover:text-white"
							@click="restart">
							返回选人
						</button>
						<button
							type="button"
							class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#14060f] hover:-translate-y-0.5"
							@click="restart">
							再来一局
						</button>
					</div>
				</div>
			</template>
		</IhModal>

		<!-- 退出确认 -->
		<GameExitDialog
			:show="exitShow && !replayMode"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时从设置页继续。"
			@cancel="exitShow = false"
			@setup="backToSetup"
			@home="goHome" />

		<!-- 移动端战报 -->
		<IhModal v-model:show="logShow" title="战报" max-width="560px">
			<IhLog class="h-[58dvh]" :entries="game.log" />
		</IhModal>

		<!-- 新获得物品特写：居中大图，点击任意处继续 -->
		<Teleport to="body">
			<Transition name="item-showcase">
				<div
					v-if="showcaseItem && !replayMode"
					class="fixed inset-0 z-[86] grid cursor-pointer place-items-center overflow-hidden bg-black/80 p-4 backdrop-blur-md"
					role="dialog"
					aria-modal="true"
					:aria-label="`获得物品：${showcaseItem.name}`"
					@click="dismissShowcaseNow">
					<div
						class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(251,191,36,0.2),transparent_58%)]" />
					<div
						class="relative flex flex-col items-center gap-3 text-center">
						<p
							class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.34em] text-amber-200/80 uppercase">
							获得物品
						</p>
						<div class="relative">
							<div
								class="absolute -inset-6 rounded-3xl bg-amber-300/15 blur-3xl" />
							<img
								:src="cardImage(game.showcaseItemId ?? '')"
								:alt="showcaseItem.name"
								class="relative max-h-[min(70dvh,620px)] w-auto max-w-[min(86vw,440px)] rounded-2xl object-contain shadow-[0_36px_90px_-24px_rgba(0,0,0,0.95)] ring-1 ring-amber-200/35"
								draggable="false" />
						</div>
						<div class="space-y-1">
							<p
								class="text-[calc(20px*var(--ui-fs))] font-semibold tracking-wide text-amber-100">
								{{ showcaseItem.name }}
							</p>
							<p
								class="text-[calc(12px*var(--ui-small-fs))] text-white/40">
								点击任意处继续
							</p>
						</div>
					</div>
				</div>
			</Transition>
		</Teleport>

		<!-- 3D 骰盘：每次掷骰都铺在屏幕中央，停稳后收骰继续 -->
		<IhDiceTable />
	</div>
</template>

<style scoped>
.item-showcase-enter-active {
	transition: opacity 220ms ease;
}
.item-showcase-leave-active {
	transition: opacity 260ms ease;
}
.item-showcase-enter-from,
.item-showcase-leave-to {
	opacity: 0;
}
.item-showcase-enter-active img {
	animation: item-showcase-pop 320ms cubic-bezier(0.32, 0.72, 0, 1) both;
}
@keyframes item-showcase-pop {
	from {
		opacity: 0;
		transform: scale(0.92) translateY(10px);
	}
	to {
		opacity: 1;
		transform: none;
	}
}
@media (prefers-reduced-motion: reduce) {
	.item-showcase-enter-active img {
		animation: none;
	}
}
@media (max-width: 767px) {
	.ih-setup-start {
		position: sticky;
		bottom: 0;
		z-index: 20;
		padding: 0.6rem 0;
		background: linear-gradient(180deg, rgb(16 18 22 / 0), rgb(16 18 22 / 0.96) 24%);
		backdrop-filter: blur(6px);
	}
}
</style>
