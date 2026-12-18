import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { randint, shuffle } from "@/utils/utils";
import {
    BOSSES,
    DUNGEON_DECK,
    ENVIRONMENTS,
    FOLLOWERS,
    HEROES,
    ITEM_CATALOG,
    ITEMS,
    SKILLS,
    STORIES,
    WEAKNESS_META,
    findDungeon,
    findEnemy,
    findEnvironment,
    findFollower,
    findHero,
    findItem,
    findSkill,
    findStory,
    type EnemyDef,
    type ItemDef,
    type Weakness,
} from "../data/cards";
import {
    EYES_TO_BOSS,
    MAX_LEVEL,
    TURNS_PER_LEVEL,
    attackPlan,
    rerollOffer,
    type AttackPlan,
    type RerollOffer,
    buildEnemyDeck,
    buildEnvironmentDeck,
    buildLootDeck,
    buildPotionDeck,
    buildRelicDeck,
    buildStoryDeck,
    buildSkillDeck,
    enemyDamage,
    gearItems,
    hasSkill,
    mainWeapon,
    pickBoss,
    playerAttack,
    retirementScore,
    roll,
    weaknessTally,
    weaponDamage,
} from "./engine";
import { EMPTY_GEAR, type CombatState, type GearSlots, type LogEntry, type Phase } from "./types";
import { useIronHelmRecord } from "../data/record";
import { EXPANSIONS, HERO_PACKS, findExpansion } from "../data/expansions";
import type { ExpansionDef } from "../data/expansions";
import { BURDENS, findBurden } from "../data/cards";
import { diceRolling, rollDiceTable, type DieKind } from "./diceTable";

const SAVE_KEY = "ironhelm:save";
const SAVE_VERSION = 1;
/** 开局采购时每件商品的可买数量 */
export const SETUP_STOCK = 3;

export type BlessingKind = "life" | "energy" | "cure";

export const BLESSING_META: Record<BlessingKind, { label: string; text: string }> = {
    life: { label: "生命祝福", text: "恢复 3 点生命" },
    energy: { label: "能量祝福", text: "恢复 3 点能量" },
    cure: { label: "净化祝福", text: "移除全部中毒" },
};

export interface ShopLot {
    id: string;
    sold: boolean;
}

/** 每层重置的「每层一次」计数 */
export interface PerLevelState {
    avoidAmbush: number;
    avoidSkirmish: number;
    peekDungeon: number;
    /** 第六感：每层一次，避开伏击或窥探两张地牢卡共用 */
    sixthSense: number;
    /** 月刃匕首：每层一次，迫使敌人重掷攻击 */
    bladeReroll: number;
    /** 羊毛斗篷：每层一次，敌方初始伤害 -1 */
    woolCloak: number;
    /** 佐加尔印戒：每层一次查看弃牌堆 */
    signet: number;
    /** 翻面骰子（博科 / 磨刀石）：每层各自的次数 */
    flipDie: number;
    /** 食人魔之力腰带：每层一次 */
    ogreBelt: number;
    /** 法尔扎德：每层一次重掷全部攻击骰 */
    farzadReroll: number;
    /** 本层已经结算过的地牢卡张数（判断「本层首张」） */
    resolved: number;
}

const emptyPerLevel = (): PerLevelState => ({
    avoidAmbush: 0,
    avoidSkirmish: 0,
    peekDungeon: 0,
    sixthSense: 0,
    bladeReroll: 0,
    woolCloak: 0,
    signet: 0,
    flipDie: 0,
    ogreBelt: 0,
    farzadReroll: 0,
    resolved: 0,
});

/** 同行随从的当前状态：士气与「可恢复上限」（玛蒂尔达的士气损失会一并扣上限） */
export interface FollowerState {
    id: string;
    morale: number;
    cap: number;
}

export const useIronHelmGame = defineStore("ironHelmGame", () => {
    /* ------------------------------------------------------------ 基础状态 */
    const phase = ref<Phase>("setup");
    const heroId = ref<string | null>(null);
    const life = ref(0);
    const maxLife = ref(0);
    const maxEnergy = ref(0);
    const energy = ref(0);
    const rations = ref(0);
    const gold = ref(0);
    const poison = ref(0);
    const morality = ref(0);
    const blessings = ref<BlessingKind[]>([]);
    const level = ref(1);
    const turn = ref(1);
    const totalTurns = ref(0);
    const gear = ref<GearSlots>({ ...EMPTY_GEAR });
    const backpack = ref<string[]>([]);
    const skills = ref<string[]>([]);
    const graveyard = ref<string[]>([]);
    const eyes = ref(0);
    const log = ref<LogEntry[]>([]);

    /* ------------------------------------------------------------ 牌堆 */
    const enemyDeck = ref<string[]>([]);
    const lootDeck = ref<string[]>([]);
    const potionDeck = ref<string[]>([]);
    const storyDeck = ref<string[]>([]);
    const dungeonDeck = ref<string[]>([]);
    const dungeonDiscard = ref<string[]>([]);

    /* ------------------------------------------------------------ 回合状态 */
    const drawPair = ref<{ a: string; b: string } | null>(null);
    /** 抽牌阶段当前翻开的那张（可以反复改选） */
    const picked = ref<"a" | "b" | null>(null);
    /** 抽牌阶段翻过的顺序，决定「1」段还是「2」段 */
    const seen = ref<("a" | "b")[]>([]);
    const revealed = ref<{ id: string; order: 1 | 2 } | null>(null);
    const peekAll = ref(false);
    const combat = ref<CombatState | null>(null);
    const story = ref<{ id: string; picked: number | null; extra: number } | null>(null);
    const interact = ref<{ kind: "camp" | "merchant" | "altar"; shop: ShopLot[] } | null>(null);
    const pendingBoss = ref(false);
    const divine = ref<{ opened: BlessingKind[]; done: boolean } | null>(null);
    /** 开局采购的购物车：itemId → 数量 */
    const setupCart = ref<Record<string, number>>({});
    /** 商人货架的购物车：itemId → 数量（每个货位只有 1 件） */
    const shopCart = ref<Record<string, number>>({});
    const perLevel = ref<PerLevelState>(emptyPerLevel());
    /** 权杖：抽 2 张敌人卡后，等待玩家选 1 张面对 */
    const enemyPick = ref<{ a: string; b: string; kind: "ambush" | "skirmish"; order: 1 | 2 } | null>(null);
    /** 本局启用的扩展包（开局时选定，中途不变；冒险包与补充包可叠加） */
    const expansions = ref<string[]>([]);
    /** 选人页上预备启用的扩展包 */
    const pendingExpansions = ref<string[]>([]);
    /** 重担（仅「野兽与重担」扩展会发） */
    const burden = ref<string | null>(null);
    /** 本层环境牌（仅「领域与遗迹」扩展会抽） */
    const environment = ref<string | null>(null);
    const envDeck = ref<string[]>([]);
    /** 神器牌库（仅「领域与遗迹」扩展）：支付祝福抽取 */
    const relicDeck = ref<string[]>([]);
    /** 抽到战利品牌时是否改用祝福换神器（可选开关，用一次后自动关闭） */
    const relicMode = ref(false);
    /** 随从（仅「孤独巨魔酒馆」扩展） */
    const followers = ref<FollowerState[]>([]);
    /** 亡者墓穴环境：剧情卡抽 2 选 1 */
    const storyPick = ref<{ a: string; b: string } | null>(null);
    /** 等待玩家决定是否重掷的攻击 */
    const pendingAttack = ref<{ plan: AttackPlan; values: number[]; use: number } | null>(null);
    const rerollAsk = ref<RerollOffer | null>(null);
    const startedAt = ref(0);

    let logId = 0;

    const hero = computed(() => (heroId.value ? findHero(heroId.value) : null));
    /** 选人页可选的英雄：基础英雄常驻，扩展英雄随扩展一起出现 */
    const availableHeroes = computed(() =>
        HEROES.filter((item) => {
            const owner = HERO_PACKS[item.id];
            return !owner || pendingExpansions.value.includes(owner);
        }),
    );
    const activePacks = computed(() =>
        expansions.value.map((id) => findExpansion(id)).filter((pack): pack is ExpansionDef => Boolean(pack)),
    );
    const pendingPacks = computed(() =>
        pendingExpansions.value
            .map((id) => findExpansion(id))
            .filter((pack): pack is ExpansionDef => Boolean(pack)),
    );
    const burdenDef = computed(() => findBurden(burden.value));
    const envDef = computed(() => findEnvironment(environment.value));
    /** 同行随从（带定义），界面与规则判断共用 */
    const followerList = computed(() =>
        followers.value
            .map((item) => ({ ...item, def: findFollower(item.id)! }))
            .filter((item) => Boolean(item.def)),
    );
    const hasFollower = (id: string) => followers.value.some((item) => item.id === id);
    const followerOf = (id: string) => followers.value.find((item) => item.id === id) ?? null;
    /** 场景助手：当前环境是否为指定某张（或几张） */
    const envIs = (...ids: string[]) => ids.includes(environment.value ?? "");
    /** 神器价格：第 N 件需要 N 枚祝福 */
    const relicCost = computed(() =>
        relicDeck.value.length ? ITEMS.filter((item) => item.relic).length - relicDeck.value.length + 1 : 0,
    );
    /** 现在是否能花祝福换神器 */
    const relicReady = computed(
        () =>
            expansions.value.includes("s3-realms-ruins") &&
            relicDeck.value.length > 0 &&
            blessings.value.length >= relicCost.value,
    );

    /** 切换「下次抽战利品时改用祝福换神器」 */
    function toggleRelic() {
        if (!relicReady.value) {
            if (!relicDeck.value.length) pushLog("神器牌库已经空了", "info");
            else pushLog(`祝福不足：下一件神器需要 ${relicCost.value} 枚祝福标记`, "bad");
            relicMode.value = false;
            return;
        }
        relicMode.value = !relicMode.value;
        pushLog(
            relicMode.value
                ? `神器模式：下次抽到战利品时，支付 ${relicCost.value} 枚祝福标记改抽神器`
                : "已关闭神器模式",
            "info",
        );
        save();
    }

    function togglePendingExpansion(id: string) {
        const list = pendingExpansions.value;
        pendingExpansions.value = list.includes(id)
            ? list.filter((entry) => entry !== id)
            : [...list, id];
    }
    const finished = computed(() => phase.value === "over");
    const defeatedEnemies = computed(() => graveyard.value.map((id) => findEnemy(id)!));
    const weight = computed(() => {
        const noPotion = allItems.value.includes("a2-item-alchemy-pouch");
        const weigh = (item: ItemDef | null) =>
            !item ? 0 : noPotion && item.kind === "potion" ? 0 : item.weight;
        return (
            gearItems(gear.value).reduce((sum, item) => sum + weigh(item), 0) +
            backpack.value.reduce((sum, id) => sum + weigh(findItem(id)), 0)
        );
    });
    const encumbrance = computed(() => {
        const bonus = [...new Set(allItems.value)].reduce(
            (sum, id) => sum + (findItem(id)?.encumbranceBonus ?? 0),
            0,
        );
        return (
            (hero.value?.encumbrance ?? 0) +
            bonus -
            (burdenDef.value?.effect === "weakness" ? 2 : 0) +
            // 亚克：最大负重 +4
            (hasFollower("s4-follower-yark") ? 4 : 0)
        );
    });
    const overweight = computed(() => weight.value > encumbrance.value);
    const weapon = computed(() => mainWeapon(gear.value));
    const allItems = computed(() => [...gearItems(gear.value).map((item) => item.id), ...backpack.value]);
    const poisonDeadly = computed(() => poison.value > 0 && poison.value >= life.value);
    const bossPreview = computed(() => (pendingBoss.value || eyes.value >= EYES_TO_BOSS ? pickBoss(graveyard.value) : null));
    const tally = computed(() => weaknessTally(graveyard.value));

    function pushLog(text: string, tone: LogEntry["tone"] = "info") {
        log.value.push({ id: logId++, turn: turn.value, level: level.value, tone, text });
        if (log.value.length > 240) log.value.splice(0, log.value.length - 240);
    }

    /* ------------------------------------------------------------ 牌堆操作 */

    function drawFrom(pile: string[], discard: string[] = []): string | null {
        if (!pile.length && discard.length) {
            pile.push(...shuffle(discard.splice(0, discard.length)));
            pushLog("牌堆耗尽，弃牌洗回牌堆", "info");
        }
        return pile.shift() ?? null;
    }

    const drawEnemy = () => drawFrom(enemyDeck.value);
    /** 抽战利品：若开启了「祝福换神器」且有足够祝福，改为从神器牌库随机抽 1 件（用一次后自动关闭） */
    function drawLoot(): string | null {
        if (relicMode.value && relicReady.value) {
            const cost = relicCost.value;
            for (let i = 0; i < cost; i += 1) blessings.value.pop();
            relicMode.value = false;
            const index = randint(0, relicDeck.value.length - 1);
            const relic = relicDeck.value.splice(index, 1)[0]!;
            pushLog(
                `支付 ${cost} 枚祝福标记，从神器牌库抽到「${findItem(relic)?.name ?? "神器"}」`,
                "good",
            );
            save();
            return relic;
        }
        return drawFrom(lootDeck.value);
    }
    const drawPotion = () => drawFrom(potionDeck.value);
    const drawStory = () => drawFrom(storyDeck.value);

    /** 随机获得若干枚祝福标记（背面朝上） */
    function gainBlessingMark(count = 1, reason = "祝福") {
        const kinds: BlessingKind[] = ["life", "energy", "cure"];
        for (let i = 0; i < count; i += 1) blessings.value.push(kinds[randint(1, 3) - 1]!);
        if (count > 0) pushLog(`${reason}：获得 ${count} 枚祝福标记`, "good");
    }

    /** 获得眼睛（法尔扎德会因此失去士气） */
    function gainEyes(count: number) {
        if (count <= 0) return;
        eyes.value += count;
        if (hasFollower("s4-follower-farzad")) {
            changeFollowerMorale("s4-follower-farzad", -count, `获得 ${count} 点眼睛`);
        }
    }


    /** 幸运护符：抽 2 张战利品保留价值更高的一张，另一张回牌堆底部 */
    function drawLootLucky(): string | null {
        if (!allItems.value.includes("a1-item-lucky-charm")) return drawLoot();
        const first = drawLoot();
        const second = drawLoot();
        if (!first && !second) return null;
        if (!first || !second) return first ?? second;
        const keep = (findItem(first)?.cost ?? 0) >= (findItem(second)?.cost ?? 0) ? first : second;
        const drop = keep === first ? second : first;
        lootDeck.value.push(drop);
        pushLog(
            `幸运护符：翻出「${findItem(first)?.name}」与「${findItem(second)?.name}」，留下「${findItem(keep)?.name}」`,
            "good",
        );
        return keep;
    }

    /** 开局抽重担：只在启用「野兽与重担」时发生，抽到即刻生效 */
    function pickBurden(packs: string[]): string | null {
        if (!packs.includes("s2-beasts-burdens")) return null;
        const pool = BURDENS.filter((item) => !item.pack || packs.includes(item.pack));
        if (!pool.length) return null;
        const picked = pool[randint(0, pool.length - 1)]!;
        pushLog(`重担：${picked.name} —— ${picked.text}`, "bad");
        if (picked.effect === "plague") {
            poison.value = 1;
            pushLog("瘟疫缠身：开局即带 1 层中毒", "bad");
        }
        return picked.id;
    }

    /* ------------------------------------------------------------ S3：环境牌 / 神器 / S4：随从 */

    const ENV = {
        swamp: "s3-env-swampland",
        scorched: "s3-env-scorched-waste",
        shadow: "s3-env-shadow-lands",
        frost: "s3-env-frost-valley",
        tomb: "s3-env-tomb-of-the-dead",
        mine: "s3-env-abandoned-mine",
        sacred: "s3-env-sacred-grove",
        peeping: "s3-env-peeping-wetland",
        plateau: "s3-env-wind-eroded-plateau",
    } as const;

    /** 每层开始抽一张环境牌（仅启用「领域与遗迹」时） */
    function drawEnvironment() {
        environment.value = null;
        if (!expansions.value.includes("s3-realms-ruins")) return;
        if (!envDeck.value.length) envDeck.value = buildEnvironmentDeck(expansions.value);
        const id = envDeck.value.shift() ?? null;
        if (!id) return;
        environment.value = id;
        const def = findEnvironment(id);
        if (!def) return;
        pushLog(
            `环境牌「${def.name}」：${def.red ? `${def.red} ` : ""}${def.white}`,
            "story",
        );
        // 立即效果：圣林 +1 祝福 / 窥视湿地 +1 眼睛
        if (id === ENV.sacred) gainBlessingMark(1, "圣林");
        if (id === ENV.peeping) {
            gainEyes(1);
            pushLog(`窥视湿地：立即获得 1 点眼睛（共 ${eyes.value}）`, "info");
        }
    }

    /** 环境牌给敌人战斗伤害带来的加成 */
    function envEnemyDamageBonus(weak: Weakness): number {
        if (envIs(ENV.swamp)) return 1;
        if (envIs(ENV.scorched) && weak === "ice") return 2;
        if (envIs(ENV.frost) && weak === "fire") return 2;
        if (envIs(ENV.tomb) && weak === "undead") return 2;
        return 0;
    }

    /** 调整随从士气；lock=true 时同时扣掉 1 点可恢复上限（玛蒂尔达） */
    function changeFollowerMorale(
        id: string,
        delta: number,
        reason: string,
        opts: { lock?: boolean } = {},
    ) {
        const state = followerOf(id);
        if (!state) return;
        const def = findFollower(id);
        const before = state.morale;
        if (opts.lock) state.cap = Math.max(0, state.cap - 1);
        state.morale = Math.max(0, Math.min(state.cap, before + delta));
        pushLog(
            `${def?.name ?? id}：${reason}，士气 ${before} → ${state.morale}${opts.lock ? "（此点士气无法用金币恢复）" : ""}`,
            "bad",
        );
        if (state.morale <= 0) dismissFollower(id, "士气归零");
        save();
    }

    function dismissFollower(id: string, reason: string) {
        const index = followers.value.findIndex((item) => item.id === id);
        if (index < 0) return;
        const def = findFollower(id);
        followers.value.splice(index, 1);
        pushLog(`${def?.name ?? id} 离开了队伍（${reason}）`, "bad");
        save();
    }

    /** 营地（酒馆）雇佣随从 */
    function hireFollower(id: string) {
        const current = interact.value;
        if (!current || current.kind !== "camp") return;
        if (!expansions.value.includes("s4-troll-tavern")) return;
        const def = findFollower(id);
        if (!def) return;
        if (hasFollower(id)) {
            pushLog(`${def.name} 已经在队伍里了`, "info");
            return;
        }
        if (gold.value < def.cost) {
            pushLog(`金币不够：雇佣 ${def.name} 需要 ${def.cost} 金币`, "bad");
            return;
        }
        gold.value -= def.cost;
        followers.value.push({ id, morale: def.morale, cap: def.morale });
        pushLog(`在酒馆花 ${def.cost} 金币雇佣了 ${def.name}（初始士气 ${def.morale}）`, "good");
        save();
    }

    /** 营地花 1 金币为随从恢复 1 点士气（不超过上限） */
    function restoreFollowerMorale(id: string) {
        const current = interact.value;
        if (!current || current.kind !== "camp") return;
        const state = followerOf(id);
        const def = findFollower(id);
        if (!state || !def) return;
        if (state.morale >= state.cap) {
            pushLog(`${def.name} 的士气已满`, "info");
            return;
        }
        if (gold.value < 1) {
            pushLog("没有金币，无法为随从打气", "bad");
            return;
        }
        gold.value -= 1;
        state.morale += 1;
        pushLog(`花 1 金币为 ${def.name} 打气：士气 ${state.morale - 1} → ${state.morale}`, "good");
        save();
    }

    /** 营地卡翻开时随从自动执行的行动（不占用玩家的行动） */
    function followerCampAuto() {
        if (!followers.value.length) return;
        if (hasFollower("s4-follower-boko")) {
            rations.value += 1;
            pushLog("博科自动搜索：额外获得 1 份口粮", "good");
        }
        if (hasFollower("s4-follower-matilda")) {
            energy.value = Math.min(maxEnergy.value, energy.value + 1);
            life.value = Math.min(maxLife.value, life.value + 1);
            pushLog("玛蒂尔达自动烹饪：能量 +1，生命 +1", "good");
        }
        if (hasFollower("s4-follower-edith")) {
            rations.value += 1;
            pushLog("艾迪斯自动搜索：额外获得 1 份口粮", "good");
        }
        if (hasFollower("s4-follower-bogdana")) {
            energy.value = Math.min(maxEnergy.value, energy.value + 3);
            pushLog("博格丹娜自动烹饪：额外恢复 3 点能量", "good");
        }
        if (hasFollower("s4-follower-olive")) {
            if (poison.value > 0) {
                pushLog(`奥利芙为你疗伤：移除全部 ${poison.value} 层中毒`, "good");
                poison.value = 0;
            } else {
                pushLog("奥利芙检查了你的伤口：没有中毒", "info");
            }
        }
    }

    /** 每层结束时随从的进食 / 付薪 */
    function followerLevelEnd() {
        if (hasFollower("s4-follower-boko")) {
            if (rations.value > 0) {
                rations.value -= 1;
                pushLog("博科进食：消耗 1 份口粮", "info");
            } else {
                changeFollowerMorale("s4-follower-boko", -1, "没有口粮可吃");
            }
        }
        if (hasFollower("s4-follower-farzad")) {
            // 法尔扎德只是休息，无额外收益
        }
        if (hasFollower("s4-follower-edith")) {
            if (gold.value >= 1) {
                gold.value -= 1;
                pushLog("支付艾迪斯 1 金币", "info");
            } else {
                dismissFollower("s4-follower-edith", "付不起每层结束的 1 金币");
            }
        }
    }

    /** 随从给玩家攻击总和的加成（艾迪斯 +1；戈弗雷对亡灵 +2） */
    function followerAttackBonus(enemy: { weak: Weakness }): number {
        let bonus = 0;
        if (hasFollower("s4-follower-edith")) bonus += 1;
        if (hasFollower("s4-follower-godfrey") && enemy.weak === "undead") bonus += 2;
        return bonus;
    }

    /** 可翻面骰子的剩余次数（博科与磨刀石各每层一次） */
    const flipDieMax = computed(
        () =>
            (hasFollower("s4-follower-boko") ? 1 : 0) +
            (allItems.value.includes("s4-item-whetstone") ? 1 : 0),
    );

    /* ------------------------------------------------------------ 开局 */

    function newGame(id: string) {
        const def = findHero(id);
        if (!def) return;
        // 英雄若属于某个扩展包，自动启用该包（其余按选人页勾选叠加）
        const owner = HERO_PACKS[id];
        const packs = [...new Set([...(owner ? [owner] : []), ...pendingExpansions.value])];
        expansions.value = packs;
        pendingExpansions.value = packs;
        heroId.value = id;
        life.value = def.life;
        maxLife.value = def.life;
        energy.value = def.energy;
        maxEnergy.value = def.energy;
        rations.value = def.rations;
        gold.value = def.wealth;
        poison.value = 0;
        morality.value = 0;
        blessings.value = [];
        level.value = 1;
        turn.value = 1;
        totalTurns.value = 0;
        gear.value = { ...EMPTY_GEAR };
        backpack.value = [];
        skills.value = def.skill ? [def.skill] : [];
        graveyard.value = [];
        eyes.value = 0;
        log.value = [];
        logId = 0;
        drawPair.value = null;
        picked.value = null;
        seen.value = [];
        revealed.value = null;
        peekAll.value = false;
        combat.value = null;
        story.value = null;
        interact.value = null;
        pendingBoss.value = false;
        divine.value = null;
        setupCart.value = {};
        perLevel.value = emptyPerLevel();
        enemyPick.value = null;
        environment.value = null;
        envDeck.value = [];
        relicDeck.value = [];
        relicMode.value = false;
        followers.value = [];
        storyPick.value = null;
        startedAt.value = Date.now();

        enemyDeck.value = buildEnemyDeck(packs);
        lootDeck.value = buildLootDeck(packs);
        potionDeck.value = buildPotionDeck();
        storyDeck.value = buildStoryDeck(packs);
        dungeonDeck.value = shuffle([...DUNGEON_DECK]);
        dungeonDiscard.value = [];
        envDeck.value = buildEnvironmentDeck(packs);
        relicDeck.value = buildRelicDeck(packs);
        burden.value = pickBurden(packs);

        // 起始装备：按卡面「装备」栏逐件穿上
        for (const itemId of def.trappings) {
            equip(itemId, true);
        }
        pushLog(`${def.name} 进入地下城：生命 ${def.life}、能量 ${def.energy}、负重 ${def.encumbrance}`, "info");
        pushLog(
            `起始技能：${def.skill ? (findSkill(def.skill)?.name ?? "—") : "无"}`,
            "info",
        );
        if (def.clearBonus) {
            pushLog(`${def.name}：若能活着完成冒险，结算时额外 +${def.clearBonus} 分`, "info");
        }
        drawEnvironment();

        // 开局采购：花起始金币买额外装备
        phase.value = "market";
        pushLog(`出发前先在装备摊挑一挑：手里 ${gold.value} 金币`, "info");
        save();
    }

    function equip(itemId: string, silent = false) {
        const item = findItem(itemId);
        if (!item) return;
        if (item.kind === "potion" || item.slot === "AS") {
            backpack.value.push(itemId);
            if (!silent) pushLog(`收进背包：${item.name}`, "good");
            return;
        }
        const slot = item.slot as keyof GearSlots;
        // 双手与单手持武互斥：拿了双手就把主/副手收回背包，反之亦然
        if (slot === "2H") {
            if (gear.value.PH) backpack.value.push(gear.value.PH);
            if (gear.value.OH) backpack.value.push(gear.value.OH);
            gear.value.PH = null;
            gear.value.OH = null;
        } else if ((slot === "PH" || slot === "OH") && gear.value["2H"]) {
            const two = findItem(gear.value["2H"]);
            backpack.value.push(gear.value["2H"]);
            gear.value["2H"] = null;
            if (!silent) pushLog(`收起双手武器 ${two?.name ?? ""}`, "info");
        }
        if (gear.value[slot]) backpack.value.push(gear.value[slot]!);
        gear.value[slot] = itemId;
        if (!silent) pushLog(`装备 ${item.name}（${item.text}）`, "good");
    }

    /* ------------------------------------------------------------ 回合：抽牌 */

    function beginTurn() {
        if (phase.value === "over") return;
        const a = drawFrom(dungeonDeck.value, dungeonDiscard.value);
        const b = drawFrom(dungeonDeck.value, dungeonDiscard.value);
        if (!a) {
            levelEnd();
            return;
        }
        drawPair.value = { a, b: b ?? a };
        picked.value = null;
        seen.value = [];
        revealed.value = null;
        peekAll.value = false;
        phase.value = "draw";
    }

    /** 当前这张按「1」段还是「2」段结算 */
    const pickedOrder = computed<1 | 2>(() => {
        if (!picked.value) return 1;
        return seen.value.indexOf(picked.value) >= 1 ? 2 : 1;
    });

    /** 已经作废的那一张：翻过第二张后，第一张就再也回不来了 */
    const deadSide = computed<"a" | "b" | null>(() => (seen.value.length >= 2 ? seen.value[0]! : null));

    /** 点开一张地牢卡（不立即结算；点另一张会让前一张作废） */
    function pickCard(which: "a" | "b") {
        if (phase.value !== "draw" || !drawPair.value) return;
        if (picked.value === which) return;
        if (deadSide.value === which) return;
        picked.value = which;
        if (!seen.value.includes(which)) {
            seen.value.push(which);
            const def = findDungeon(drawPair.value[which]);
            const order = seen.value.length;
            pushLog(
                order === 1
                    ? `翻开地牢卡：${def?.name ?? "未知"}（按「1」段结算）`
                    : `再看一张：${def?.name ?? "未知"}（按「2」段结算，上一张作废）`,
                "story",
            );
        }
    }

    /** 执行手上这张，进入结算 */
    function executePick() {
        if (phase.value !== "draw" || !drawPair.value || !picked.value) return;
        const which = picked.value;
        const order = pickedOrder.value;
        const other = which === "a" ? "b" : "a";
        if (order === 2) {
            // 翻过第一张又改看第二张：第一张直接进弃牌堆
            dungeonDiscard.value.push(drawPair.value[other]);
        }
        revealed.value = { id: drawPair.value[which], order };
        picked.value = null;
        seen.value = [];
        peekAll.value = false;
        phase.value = "reveal";
        save();
    }

    /** 处理掉手头这张（按当前 order 结算） */
    function resolveRevealed() {
        if (!revealed.value) return;
        const { id, order } = revealed.value;
        // 第 1 段：没被翻开的那张直接弃掉（第 2 段时上一张已在执行时弃掉）
        if (order === 1 && drawPair.value) {
            dungeonDiscard.value.push(drawPair.value.a === id ? drawPair.value.b : drawPair.value.a);
        }
        resolveDungeon(id, order);
    }

    /* ------------------------------------------------------------ 地牢结算 */

    function resolveDungeon(id: string, order: 1 | 2) {
        const def = findDungeon(id);
        if (!def) {
            endTurn();
            return;
        }
        // 暗影之地：本层首张地牢卡若是伏击，强制按「第二条」结算
        const firstThisLevel = perLevel.value.resolved === 0;
        perLevel.value.resolved += 1;
        if (firstThisLevel && envIs(ENV.shadow) && def.kind === "ambush" && order === 1) {
            order = 2;
            pushLog("暗影之地：本层首张地牢卡是伏击，强制按「第二条」结算", "bad");
        }
        switch (def.kind) {
            case "treasure": {
                if (order === 1) {
                    gold.value += 1;
                    pushLog("搜刮残箱：获得 1 枚金币", "good");
                } else {
                    const loot = drawLoot();
                    if (loot) gainItem(loot);
                    const potion = drawPotion();
                    if (potion && hasSkill(skills.value, "base-skill-alchemy")) {
                        const extra = drawPotion();
                        if (extra) gainItem(extra);
                        pushLog("炼金术：额外抽取 1 瓶药剂，取其一", "good");
                    }
                    if (potion) gainItem(potion);
                }
                // 环境牌：宝藏卡的额外奖励
                if (envIs(ENV.shadow)) {
                    gold.value += 2;
                    pushLog("暗影之地：结算宝藏卡额外获得 2 枚金币", "good");
                }
                if (envIs(ENV.mine)) {
                    gold.value += 1;
                    pushLog("废弃矿坑：结算宝藏卡额外获得 1 枚金币", "good");
                }
                if (envIs(ENV.frost) || envIs(ENV.sacred)) {
                    const bonusPotion = drawPotion();
                    if (bonusPotion) gainItem(bonusPotion);
                    pushLog(`${envDef.value?.name}：结算宝藏卡额外获得 1 瓶随机药剂`, "good");
                }
                if (envIs(ENV.peeping)) gainBlessingMark(1, "窥视湿地");
                finishCard(id);
                return;
            }
            case "maze": {
                // 法尔扎德：快速穿越迷宫，无需消耗口粮
                if (hasFollower("s4-follower-farzad")) {
                    pushLog("法尔扎德带路：无需口粮便走出了迷宫", "good");
                    finishCard(id);
                    return;
                }
                const extraNeed = envIs(ENV.plateau) ? 1 : 0;
                if (extraNeed) pushLog("风蚀高台：迷宫需额外弃掉 1 份口粮才能逃脱", "bad");
                const need = (order === 1 ? 1 : 2) + extraNeed;
                const discount = allItems.value.includes("base-item-explorer-map") ? 1 : 0;
                let lost = 0;
                for (let i = 0; i < need; i++) {
                    if (rations.value > 0) {
                        rations.value -= 1;
                        lost += 1;
                    }
                }
                const shortage = need - lost;
                if (shortage > 0) {
                    const damage = shortage * 3 - discount;
                    life.value = Math.max(0, life.value - Math.max(0, damage));
                    pushLog(`口粮不足：失去 ${shortage} 份口粮对应的 ${Math.max(0, damage)} 点生命`, "hurt");
                } else {
                    pushLog(`丢弃 ${lost} 份口粮，走出迷宫`, "hurt");
                }
                checkDeath();
                if (phase.value !== "over") finishCard(id);
                return;
            }
            case "mushrooms": {
                // 焦热荒地 / 霜冻山谷：蘑菇小径不再提供口粮
                if (envIs(ENV.scorched) || envIs(ENV.frost)) {
                    pushLog(`${envDef.value?.name}：蘑菇小径不再提供口粮`, "bad");
                    finishCard(id);
                    return;
                }
                let extra = allItems.value.includes("base-item-field-guide") ? 1 : 0;
                if (envIs(ENV.swamp)) extra += 1;
                if (hasFollower("s4-follower-bogdana")) extra += 1;
                const gain = (order === 1 ? 1 : 2) + extra;
                rations.value += gain;
                pushLog(`获得 ${gain} 份口粮${extra ? `（额外 +${extra}）` : ""}`, "good");
                finishCard(id);
                return;
            }
            case "arrowTrap": {
                const dodge = hasSkill(skills.value, "base-skill-dodge") ? 1 : 0;
                let gain = Math.max(0, (order === 1 ? 1 : 2) - dodge);
                if (envIs(ENV.mine)) {
                    gain += 1;
                    life.value = Math.max(0, life.value - 2);
                    pushLog("废弃矿坑：箭矢陷阱额外造成 2 点伤害并附带 1 层中毒", "hurt");
                }
                poison.value += gain;
                pushLog(`获得 ${gain} 层中毒标记${dodge ? "（闪避 -1）" : ""}`, "bad");
                checkDeath();
                if (isOver()) return;
                checkPoison();
                if (!isOver()) finishCard(id);
                return;
            }
            case "camp": {
                // 窥视湿地：结算营地卡再获得 1 个眼睛
                if (envIs(ENV.peeping)) {
                    gainEyes(1);
                    pushLog(`窥视湿地：结算营地卡再获得 1 点眼睛（共 ${eyes.value}）`, "info");
                }
                // 同行随从在营地的自动行动
                followerCampAuto();
                phase.value = "interact";
                interact.value = { kind: "camp", shop: [] };
                return;
            }
            case "merchant": {
                // 废弃矿坑：商人卡视为伏击卡处理
                if (envIs(ENV.mine)) {
                    pushLog("废弃矿坑：商人卡视为伏击卡处理！", "bad");
                    void startDungeonCombat("ambush", order);
                    return;
                }
                phase.value = "interact";
                shopCart.value = {};
                interact.value = { kind: "merchant", shop: buildShop() };
                pushLog("商人支起了摊子", "info");
                return;
            }
            case "altar":
                // 亡者墓穴：本层无法结算祭坛卡
                if (envIs(ENV.tomb)) {
                    pushLog("亡者墓穴：祭坛在死寂中毫无回应，无法结算", "bad");
                    finishCard(id);
                    return;
                }
                phase.value = "interact";
                interact.value = { kind: "altar", shop: [] };
                return;
            case "clearing":
                pushLog("空地：抽取 1 张剧情卡", "story");
                drawStoryCard();
                return;
            case "ambush":
            case "skirmish":
                void startDungeonCombat(def.kind, order);
                return;
        }
    }

    function finishCard(id: string) {
        dungeonDiscard.value.push(id);
        revealed.value = null;
        drawPair.value = null;
        endTurn();
    }

    /* ------------------------------------------------------------ 战斗 */

    /** 真正把抽到的敌人摆上战斗台（含米兹拉克面具的自动避战） */
    async function launchDungeonCombat(
        enemyId: string,
        kind: "ambush" | "skirmish",
        order: 1 | 2,
    ) {
        const def = findEnemy(enemyId);
        if (!def) {
            pushLog("敌人牌堆里没有这张卡，这一场不了了之", "info");
            finishCard(revealed.value?.id ?? "");
            return;
        }
        if (
            allItems.value.includes("a3-item-mizraks-mask") &&
            def.weak === "undead" &&
            def.life <= 4
        ) {
            pushLog(
                `米兹拉克面具：看破了基础生命 ≤4 的亡灵「${def.name}」，直接避开这场战斗`,
                "good",
            );
            finishCard(revealed.value?.id ?? "");
            return;
        }
        const lifeBonus = order === 1 ? level.value : level.value + 4;
        const dmgBonus = kind === "ambush" && order === 2 ? level.value : 0;
        if (kind === "skirmish") {
            pushLog(`遭遇战：${def.name}（生命 +${order === 1 ? level.value + 2 : level.value + 4}）`, "bad");
        } else {
            pushLog(`伏击：${def.name}（${order === 1 ? "你先手" : "敌人占优"}）`, "bad");
        }
        await beginCombat(def, {
            lifeBonus: kind === "skirmish" ? level.value + (order === 1 ? 2 : 4) : lifeBonus,
            dmgBonus,
            opener: kind === "ambush" && order === 1 ? "player" : "enemy",
            ignoreInitial: kind === "ambush" && order === 1,
            boss: false,
        });
    }

    async function startDungeonCombat(kind: "ambush" | "skirmish", order: 1 | 2) {
        const first = drawEnemy();
        if (!first) {
            pushLog("敌人牌堆已空，这一场不了了之", "info");
            finishCard(revealed.value!.id);
            return;
        }
        // 权杖：抽 2 张敌人卡，任选 1 张，另 1 张弃掉
        if (allItems.value.includes("a4-item-scepter")) {
            const second = drawEnemy();
            if (second) {
                enemyPick.value = { a: first, b: second, kind, order };
                pushLog("权杖：抽 2 张敌人卡，任选 1 张面对", "info");
                save();
                return;
            }
        }
        await launchDungeonCombat(first, kind, order);
    }

    /** 权杖：从两张敌人卡里选一张，另一张放到敌人牌堆底（弃掉） */
    async function chooseEnemyPick(which: "a" | "b") {
        const pick = enemyPick.value;
        if (!pick) return;
        enemyPick.value = null;
        const chosen = which === "a" ? pick.a : pick.b;
        const other = which === "a" ? pick.b : pick.a;
        enemyDeck.value.push(other);
        pushLog(
            `权杖：留下「${findEnemy(chosen)?.name ?? "敌人"}」，弃掉「${findEnemy(other)?.name ?? "敌人"}」`,
            "info",
        );
        await launchDungeonCombat(chosen, pick.kind, pick.order);
    }

    async function beginCombat(
        def: EnemyDef,
        options: { lifeBonus?: number; dmgBonus?: number; opener?: "player" | "enemy"; ignoreInitial?: boolean; boss?: boolean } = {},
    ) {
        // 恐血症：怕亡灵的会直接逃跑，并承受「基础伤害 + 层级」的伤
        if (
            burdenDef.value?.effect === "hemophobia" &&
            def.weak === "undead" &&
            !options.boss
        ) {
            const hurt = def.damage + level.value;
            life.value = Math.max(0, life.value - hurt);
            pushLog(`恐血症发作：你逃开了${def.name}，却挨了 ${hurt} 点伤`, "hurt");
            checkDeath();
            if (phase.value === "over") return;
            checkPoison();
            if (isOver()) return;
            finishCard(revealed.value?.id ?? "");
            return;
        }
        const maxLife = def.life + (options.lifeBonus ?? 0);
        const envDmg = envEnemyDamageBonus(def.weak);
        combat.value = {
            enemyId: def.id,
            name: def.name,
            code: def.code,
            life: maxLife,
            maxLife,
            damage: def.damage + (options.dmgBonus ?? 0) + envDmg,
            armor: def.armor,
            weak: def.weak,
            gold: def.gold,
            loot: def.loot,
            opener: options.opener ?? "enemy",
            ignoreInitial: options.ignoreInitial ?? false,
            step: options.opener === "player" ? "player" : "initial",
            round: 1,
            energy: 0,
            dice: [],
            total: 0,
            note: "",
            lines: [],
            boss: Boolean(options.boss),
        };
        phase.value = "combat";
        if (envDmg > 0) {
            pushLog(`${envDef.value?.name}：${def.name} 的战斗伤害额外 +${envDmg}`, "bad");
        }
        // 随从：遭遇敌人 / 面对强敌时士气下降
        if (hasFollower("s4-follower-yark") && def.weak === "undead") {
            changeFollowerMorale("s4-follower-yark", -1, `遭遇亡灵敌人「${def.name}」`);
        }
        if (hasFollower("s4-follower-bogdana") && maxLife >= 5) {
            changeFollowerMorale(
                "s4-follower-bogdana",
                -1,
                `面对生命值 ≥5 的「${def.name}」`,
            );
        }

        // 战斗前先手伤害（弓）
        const w = mainWeapon(gear.value);
        if (w?.preStrike) {
            combat.value.life = Math.max(0, combat.value.life - w.preStrike);
            pushLog(`${w.name}：战斗前先造成 ${w.preStrike} 点伤害`, "good");
        }
        // 暗影突袭（1d6 也走同一块 3D 骰盘，和战斗中的其他掷骰保持一致）
        if (
            options.ignoreInitial &&
            hasSkill(skills.value, "base-skill-shadow-assault") &&
            gear.value.PH === "base-item-dagger" &&
            !allItems.value.includes("base-item-scale-armor")
        ) {
            const hit = (await rollOnTable(1, "player"))[0]!;
            const c = combat.value;
            if (c) {
                c.life = Math.max(0, c.life - hit);
                c.lines.push(`暗影突袭 d6 → ${hit}：战斗前造成 ${hit} 点伤害`);
                pushLog(`暗影突袭：匕首命中 ${hit} 点`, "good");
            }
        }
        if (combat.value && combat.value.life <= 0) defeatEnemy();
        save();
    }

    /** 翻开的牌是遭遇/伏击时，玩家可选的避战手段（长袍 / 魔法戒指 / 门楔 / 第六感） */
    const avoidOptions = computed<
        { id: "robe" | "ring" | "wedge" | "sixth"; label: string }[]
    >(() => {
        const r = revealed.value;
        if (!r) return [];
        const def = findDungeon(r.id);
        if (!def || (def.kind !== "ambush" && def.kind !== "skirmish")) return [];
        if (burdenDef.value?.effect === "noAvoid") return [];
        const out: { id: "robe" | "ring" | "wedge" | "sixth"; label: string }[] = [];
        if (
            def.kind === "skirmish" &&
            allItems.value.includes("base-item-robe") &&
            perLevel.value.avoidSkirmish < 1
        )
            out.push({ id: "robe", label: "用长袍避开这场遭遇战" });
        if (
            def.kind === "ambush" &&
            allItems.value.includes("base-item-magic-ring") &&
            perLevel.value.avoidAmbush < 1
        )
            out.push({ id: "ring", label: "用魔法戒指避开这场伏击" });
        if (backpack.value.includes("base-item-door-wedge"))
            out.push({ id: "wedge", label: "用门楔卡住门板（消耗）" });
        if (
            def.kind === "ambush" &&
            hasSkill(skills.value, "a3-skill-sixth-sense") &&
            perLevel.value.sixthSense < 1
        )
            out.push({ id: "sixth", label: "第六感：预知伏击并避开" });
        return out;
    });

    function avoidEncounter(kind: "robe" | "ring" | "wedge" | "sixth") {
        const r = revealed.value;
        if (!r) return;
        if (kind === "wedge") {
            const index = backpack.value.indexOf("base-item-door-wedge");
            if (index < 0) return;
            backpack.value.splice(index, 1);
            pushLog("门楔：卡住门板，避开这场战斗", "good");
        } else if (kind === "robe") {
            perLevel.value.avoidSkirmish += 1;
            pushLog("长袍：避开了这场遭遇战", "good");
        } else if (kind === "ring") {
            perLevel.value.avoidAmbush += 1;
            pushLog("魔法戒指：避开了这场伏击", "good");
        } else {
            perLevel.value.sixthSense += 1;
            pushLog("第六感：提前预知了伏击，从容绕开", "good");
        }
        finishCard(r.id);
    }

    /** 掷敌人 2d6 并结算（含月刃匕首的每层一次强制重掷） */
    async function enemyAttackResult(
        c: CombatState,
        def: EnemyDef | null,
        step: "initial" | "counter",
    ) {
        const options = {
            ignoreInitial: step === "initial" && c.ignoreInitial,
            noDefense: def?.noDefense,
            ignoreShield: def?.ignoreShield,
            pairMode: def?.pairDamageMode,
            morality: morality.value,
        };
        let values = await rollOnTable(2, "enemy");
        if (combat.value !== c) return null;
        let result = enemyDamage(c, gear.value, skills.value, step, options, values);
        // 月刃匕首：每层一次，敌人的一次攻击结果必须全部重掷
        if (
            result.raw > 0 &&
            def &&
            allItems.value.includes("a3-item-moon-blade-dagger") &&
            perLevel.value.bladeReroll < 1
        ) {
            const fresh = await rollOnTable(2, "enemy");
            if (combat.value !== c) return null;
            perLevel.value.bladeReroll += 1;
            const before = values.join(" ");
            const rerolled = enemyDamage(c, gear.value, skills.value, step, options, fresh);
            c.lines.push(
                `月刃匕首：${def.name} 的 2d6 [${before}] 被迫全部重掷 → [${fresh.join(" ")}]`,
            );
            pushLog(
                `月刃匕首：迫使 ${def.name} 重掷攻击 [${before}] → [${fresh.join(" ")}]`,
                "good",
            );
            values = fresh;
            result = rerolled;
        }
        return result;
    }

    /** 敌人初始攻击 */
    async function enemyInitial() {
        const c = combat.value;
        if (!c || c.step !== "initial" || diceRolling.value) return;
        const def = findEnemy(c.enemyId);
        const result = await enemyAttackResult(c, def, "initial");
        if (!result || combat.value !== c || c.step !== "initial") return;
        let taken = result.taken;
        // 艾迪斯：敌人攻击总和 -1 点伤害
        if (taken > 0 && hasFollower("s4-follower-edith")) {
            taken = Math.max(0, taken - 1);
            c.lines.push("艾迪斯：敌人攻击 -1 点伤害");
        }
        // 羊毛斗篷：每层一次，敌方初始伤害 -1
        if (
            taken > 0 &&
            allItems.value.includes("a4-item-wool-cloak") &&
            perLevel.value.woolCloak < 1
        ) {
            perLevel.value.woolCloak += 1;
            taken = Math.max(0, taken - 1);
            c.lines.push("羊毛斗篷：挡下 1 点初始伤害");
            pushLog("羊毛斗篷：敌方初始伤害 -1", "good");
        }
        c.lines.push(`敌人 2d6 [${result.roll.dice.join(" ")}] → ${result.note}，你受到 ${taken} 点伤害`);
        applyEnemyHit(taken, def, "initial");
        if (phase.value === "over") return;
        c.step = "player";
        c.energy = 0;
        c.round = 1;
        save();
    }

    /** 先随机定点数，再交给 3D 骰盘滚出来；骰盘不可用时沿用原值 */
    async function rollOnTable(count: number, kind: DieKind): Promise<number[]> {
        const values = roll(count);
        const landed = await rollDiceTable(values.map((value) => ({ value, kind })));
        return landed ?? values;
    }

    /** 用「格挡」技能尝试挡下初始伤害 */
    async function blockInitial() {
        const c = combat.value;
        if (!c || c.step !== "initial" || diceRolling.value) return;
        if (!hasSkill(skills.value, "base-skill-block")) return;
        const def = findEnemy(c.enemyId);
        if (def?.noDefense) {
            pushLog("这类攻击无法被防御", "bad");
            return;
        }
        const w = mainWeapon(gear.value);
        if (!w) {
            pushLog("没有主手武器，无法格挡", "bad");
            return;
        }
        const face = (await rollOnTable(1, "player"))[0]!;
        if (combat.value !== c || c.step !== "initial") return;
        if (face === 6) {
            c.lines.push(`格挡 d6 → 6：完全挡下初始伤害`);
            pushLog("格挡成功：完全避免初始伤害", "good");
            c.step = "player";
            return;
        }
        if (face === 1) {
            dropWeapon();
            pushLog(`格挡 d6 → 1：${w.name} 损毁`, "bad");
        } else {
            pushLog(`格挡 d6 → ${face}：仍然承受伤害`, "bad");
        }
        void enemyInitial();
    }

    function applyEnemyHit(taken: number, def: EnemyDef | null, kind: "initial" | "counter") {
        if (taken > 0) {
            life.value = Math.max(0, life.value - taken);
            const c = combat.value!;
            c.lines.push(`你失去 ${taken} 点生命（剩余 ${life.value}）`);
            pushLog(`受到 ${taken} 点伤害（剩余生命 ${life.value}）`, "hurt");
            // 易碎装备损毁（小圆盾 / 铆接兜帽）：单次受到 4 点以上伤害
            if (taken >= 4) {
                for (const slot of ["PH", "OH", "2H", "HD", "BD"] as const) {
                    const equippedId = gear.value[slot];
                    if (!equippedId) continue;
                    const equipped = findItem(equippedId);
                    if (!equipped?.fragile) continue;
                    // 盾技精通保护小圆盾
                    if (slot === "OH" && hasSkill(skills.value, "base-skill-shield-mastery")) continue;
                    gear.value[slot] = null;
                    pushLog(
                        equipped.id === "base-item-buckler"
                            ? "小圆盾被击碎"
                            : `${equipped.name}被击毁`,
                        "bad",
                    );
                }
            }
            // 玛蒂尔达：一次受到 ≥3 点伤害会失去 1 点士气（无法用金币恢复）
            if (taken >= 3 && hasFollower("s4-follower-matilda")) {
                changeFollowerMorale(
                    "s4-follower-matilda",
                    -1,
                    `你一次受到 ${taken} 点伤害`,
                    { lock: true },
                );
            }
        }
        if (def?.poisonOnHit && taken > 0) {
            poison.value += def.poisonOnHit;
            pushLog(`中毒 +${def.poisonOnHit}（共 ${poison.value} 层）`, "bad");
        }
        if (def?.poisonOnInitial && kind === "initial" && taken > 0) {
            poison.value += def.poisonOnInitial;
            pushLog(`中毒 +${def.poisonOnInitial}（共 ${poison.value} 层）`, "bad");
        }
        // 巢母：初始伤害命中则中毒层数翻倍
        if (def?.doublePoisonOnInitial && kind === "initial" && taken > 0 && poison.value > 0) {
            poison.value += poison.value;
            pushLog(`巢母的毒液翻涌：中毒翻倍至 ${poison.value} 层`, "bad");
        }
        // 灰软泥怪：初始伤害后获得灾厄（本作按 1 层中毒计）
        if (def?.calamityOnInitial && kind === "initial" && taken > 0) {
            poison.value += def.calamityOnInitial;
            pushLog(`灾厄缠身（按 1 层中毒计，共 ${poison.value} 层）`, "bad");
        }
        if (def?.stealBlessing && taken > 0 && blessings.value.length) {
            blessings.value.pop();
            pushLog("祝福被夺走 1 枚", "bad");
        }
        // 冰霜怪：单次造成 3 点或更多伤害 → 1 层中毒
        if (def?.poisonIfDamageAt && taken >= def.poisonIfDamageAt) {
            poison.value += 1;
            pushLog(`冰霜怪：寒气入体，中毒 +1（共 ${poison.value} 层）`, "bad");
        }
        // 水晶龙：单次造成 8 点或更多伤害 → 摧毁一件已穿戴的装备（自动选价值最低的）
        if (def?.destroyGearAt && taken >= def.destroyGearAt) {
            const worn = gearItems(gear.value);
            if (worn.length) {
                const victim = worn.reduce((low, item) =>
                    (item.cost ?? 0) <= (low.cost ?? 0) ? item : low,
                );
                const slot = (["PH", "OH", "2H", "HD", "BD"] as const).find(
                    (key) => gear.value[key] === victim.id,
                );
                if (slot) {
                    gear.value[slot] = null;
                    pushLog(
                        `${def.name} 的冲击摧毁了你的「${victim.name}」（自动选择价值最低的装备）`,
                        "bad",
                    );
                }
            }
        }
        if (def?.loseBlessing && taken > 0 && blessings.value.length) {
            blessings.value.pop();
            pushLog("失去 1 个祝福", "bad");
        }
        if (def?.stealEnergy && taken > 0) {
            const stolen = Math.min(energy.value, def.stealEnergy);
            energy.value -= stolen;
            pushLog(`能量被窃取 ${stolen} 点`, "bad");
        }
        // 独眼巨人：一击打够分量就把主手武器砸了（双手武器同样算主手）
        if (def?.destroyMainWeaponAt && taken >= def.destroyMainWeaponAt) {
            const slot = gear.value.PH ? "PH" : gear.value["2H"] ? "2H" : null;
            if (slot) {
                const broken = findItem(gear.value[slot]!);
                gear.value[slot] = null;
                pushLog(`主手武器「${broken?.name ?? "武器"}」被砸毁`, "bad");
            }
        }
        checkDeath();
        checkPoison();
    }

    /** 玩家攻击 */
    async function strike(
        energySpend: number,
        frenzy = false,
        opts: { belt?: boolean; payLife?: boolean } = {},
    ) {
        const c = combat.value;
        if (!c || c.step !== "player" || diceRolling.value) return;
        const w = mainWeapon(gear.value);
        const use = Math.max(0, Math.min(3, energySpend));
        /** 厄运承负者：可用生命代替能量（每点能量 2 点生命） */
        const payLife =
            Boolean(opts.payLife) && gearItems(gear.value).some((item) => item.lifeForEnergy) && use > 0;
        /** 食人魔之力腰带：每层一次，本次攻击每点能量额外 +2 伤害 */
        const beltOn =
            Boolean(opts.belt) &&
            use > 0 &&
            allItems.value.includes("s3-item-ogre-strength-belt") &&
            perLevel.value.ogreBelt < 1;
        /** 同行随从 / 环境 / 火焰法典带来的攻击总和加成 */
        const extras =
            followerAttackBonus(c) +
            (allItems.value.includes("s4-item-tome-of-flame") && c.weak === "fire" ? 1 : 0) +
            (c.boss && envIs(ENV.plateau) ? 2 : 0) +
            (beltOn ? use * 2 : 0);
        if (!w) {
            // 徒手：无「徒手格斗」时 1 点伤害；学会后可以投入能量掷骰，空手也有 2 点底伤
            const skilled = hasSkill(skills.value, "s1-skill-unarmed-combat");
            if (!skilled || use === 0) {
                const flat = skilled ? 2 : 1;
                pushLog(`徒手一击：${flat} 点伤害`, "info");
                c.lines.push(`徒手一击 ${flat} 点`);
                c.life = Math.max(0, c.life - flat);
                afterPlayerAttack(c);
                return;
            }
            if (energy.value < use) {
                pushLog("能量不足", "bad");
                return;
            }
            const bare = await rollOnTable(use, "player");
            if (combat.value !== c || c.step !== "player") return;
            energy.value -= use;
            const total = bare.reduce((sum, value) => sum + value, 0) + 2 + extras;
            const damage = weaponDamage(total, c.armor);
            c.life = Math.max(0, c.life - damage);
            c.dice = bare;
            c.total = total;
            c.note = "徒手格斗 +2";
            c.energy = use;
            c.lines.push(
                `徒手 ${bare.join(" + ")} + 2 = ${total}，护甲 ${c.armor} → 造成 ${damage} 点`,
            );
            pushLog(`徒手攻击 ${total} → ${damage} 点伤害，敌人剩余 ${c.life}`, "good");
            afterPlayerAttack(c);
            return;
        }
        if (use > 0) {
            if (payLife) {
                if (life.value <= use * 2) {
                    pushLog("生命不足，无法以生命代能量", "bad");
                    return;
                }
            } else if (energy.value < use) {
                pushLog("能量不足", "bad");
                return;
            }
        }
        if (use === 0) {
            const flat = w.bareStrike ?? 1;
            pushLog(`徒手一击：${flat} 点伤害${w.bareStrike ? "（拳刃）" : ""}`, "info");
            c.lines.push(`徒手一击 ${flat} 点`);
            c.life = Math.max(0, c.life - flat);
            afterPlayerAttack(c);
            return;
        }
        if (frenzy && hasSkill(skills.value, "base-skill-frenzy")) {
            if (life.value <= 2) {
                pushLog("生命不足，无法狂暴", "bad");
                return;
            }
            life.value -= 2;
        }
        const plan = attackPlan(gear.value, skills.value, { weak: c.weak, name: c.name }, use, frenzy);
        if (extras > 0) {
            plan.bonus += extras;
            c.lines.push(
                `加成：攻击总和 +${extras}${beltOn ? "（食人魔之力腰带）" : ""}`,
            );
        }
        const values = await rollOnTable(Math.max(1, plan.dice), "player");
        if (combat.value !== c || c.step !== "player") return;
        if (payLife) {
            life.value = Math.max(0, life.value - use * 2);
            pushLog(`厄运承负者：以 ${use * 2} 点生命代替 ${use} 点能量攻击`, "info");
        } else {
            energy.value -= use;
        }
        if (beltOn) perLevel.value.ogreBelt += 1;
        const weapon = mainWeapon(gear.value);
        let offer: RerollOffer | null = rerollOffer(plan, values, {
            rerollOnes: Boolean(weapon?.rerollOnes),
        });
        // 战术：可再花 1 点能量重掷全部骰子（必须接受新结果）
        if (
            !offer &&
            hasSkill(skills.value, "a4-skill-tactics") &&
            energy.value >= 1
        ) {
            offer = {
                indices: values.map((_, index) => index),
                reasons: ["战术"],
                full: true,
                cost: 1,
            };
        }
        // 翻面骰子（博科 / 磨刀石）与法尔扎德重掷：每层各自的次数
        const canFlip = values.length > 0 && perLevel.value.flipDie < flipDieMax.value;
        const farzadReady =
            hasFollower("s4-follower-farzad") && perLevel.value.farzadReroll < 1;
        if (offer || canFlip || farzadReady) {
            // 有可重掷的骰子：先问玩家，重掷时再走一次 3D 骰盘
            c.dice = values;
            c.total = values.reduce((sum, value) => sum + value, 0);
            c.energy = use;
            pendingAttack.value = { plan, values, use };
            rerollAsk.value = offer
                ? { ...offer, flip: canFlip, farzad: farzadReady }
                : { indices: [], reasons: [], flip: canFlip, farzad: farzadReady };
            save();
            return;
        }
        finishStrike(c, plan, values, use);
    }

    /** 玩家选择是否重掷（flip=true 翻面最低的一颗骰子；farzad=true 法尔扎德免费重掷全部） */
    async function resolveReroll(accept: boolean, flip = false, farzad = false) {
        const c = combat.value;
        const pending = pendingAttack.value;
        const ask = rerollAsk.value;
        rerollAsk.value = null;
        pendingAttack.value = null;
        if (!c || !pending) return;
        if (farzad) {
            if (perLevel.value.farzadReroll >= 1) {
                finishStrike(c, pending.plan, pending.values, pending.use);
                return;
            }
            perLevel.value.farzadReroll += 1;
            const fresh = await rollOnTable(pending.values.length, "player");
            if (combat.value !== c) return;
            pushLog(
                `法尔扎德：重掷全部攻击骰子 [${pending.values.join("、")}] → [${fresh.join("、")}]`,
                "good",
            );
            c.dice = fresh;
            c.total = fresh.reduce((sum, value) => sum + value, 0);
            finishStrike(c, pending.plan, fresh, pending.use);
            return;
        }
        if (flip) {
            if (perLevel.value.flipDie >= flipDieMax.value) {
                pushLog("本层翻面骰子的次数已经用完了", "info");
                finishStrike(c, pending.plan, pending.values, pending.use);
                return;
            }
            perLevel.value.flipDie += 1;
            const values = [...pending.values];
            let target = 0;
            values.forEach((value, index) => {
                if (value < values[target]!) target = index;
            });
            const before = values[target]!;
            values[target] = 7 - before;
            pushLog(
                `翻面骰子：${before} → ${values[target]}（${hasFollower("s4-follower-boko") ? "博科" : "磨刀石"}）`,
                "good",
            );
            c.dice = values;
            c.total = values.reduce((sum, value) => sum + value, 0);
            finishStrike(c, pending.plan, values, pending.use);
            return;
        }
        if (!accept || !ask) {
            finishStrike(c, pending.plan, pending.values, pending.use);
            return;
        }
        if (ask.full) {
            const cost = ask.cost ?? 1;
            if (energy.value < cost) {
                pushLog("能量不足，无法战术重掷", "bad");
                finishStrike(c, pending.plan, pending.values, pending.use);
                return;
            }
            energy.value -= cost;
            const fresh = await rollOnTable(pending.values.length, "player");
            if (combat.value !== c) return;
            pushLog(
                `战术：消耗 ${cost} 点能量，重掷全部骰子 [${pending.values.join("、")}] → [${fresh.join("、")}]`,
                "info",
            );
            c.dice = fresh;
            c.total = fresh.reduce((sum, value) => sum + value, 0);
            finishStrike(c, pending.plan, fresh, pending.use);
            return;
        }
        if (!ask.indices.length) {
            finishStrike(c, pending.plan, pending.values, pending.use);
            return;
        }
        // 法尔扎德：每层一次免费重掷全部骰子（当没有可重掷项时由战术式入口提供）
        const fresh = await rollOnTable(ask.indices.length, "player");
        if (combat.value !== c) return;
        const values = [...pending.values];
        ask.indices.forEach((index, slot) => {
            values[index] = fresh[slot]!;
        });
        pushLog(
            `${ask.reasons.join(" + ")}：重掷 ${ask.indices.map((index) => pending.values[index]).join("、")} → ${fresh.join("、")}`,
            "info",
        );
        c.dice = values;
        c.total = values.reduce((sum, value) => sum + value, 0);
        // 重掷后可能又掷出低点，但同一颗骰子只重掷一次，直接结算
        finishStrike(c, pending.plan, values, pending.use);
    }

    function finishStrike(c: CombatState, plan: AttackPlan, values: number[], use: number) {
        const result = playerAttack(plan, values, { noReroll: true });
        let damage = weaponDamage(result.total, c.armor);
        if (burdenDef.value?.effect === "goldLust" && c.gold > 0 && use > 0) {
            damage += use;
            pushLog(`黄金渴求：对着金币红了眼，额外 +${use} 点伤害`, "info");
        }
        const sixes = result.dice.filter((value) => value === 6).length;
        const weaponDef = mainWeapon(gear.value);
        // 血祭巨刃：每掷出 1 个 6 点，额外造成等同于层数的伤害
        if (weaponDef?.sixBonusLevel && sixes > 0) {
            const extra = sixes * level.value;
            damage += extra;
            c.lines.push(`血祭巨刃：${sixes} 个 6 点，额外 +${extra} 点伤害`);
        }
        // 梵天之星：掷出对子立即造成 5 点伤害
        const hasPair = result.dice.some(
            (value, index) => result.dice.indexOf(value) !== index,
        );
        const armorItem = gear.value.HD ? findItem(gear.value.HD) : null;
        if (armorItem?.pairDamage && hasPair) {
            damage += armorItem.pairDamage;
            c.lines.push(`${armorItem.name}：掷出对子，立即 +${armorItem.pairDamage} 点伤害`);
        }
        // 复仇短剑：每掷出 1 个 6 点恢复 1 点生命
        if (weaponDef?.healPerSix && sixes > 0) {
            const before = life.value;
            life.value = Math.min(maxLife.value, life.value + sixes * weaponDef.healPerSix);
            const healed = life.value - before;
            if (healed > 0) {
                c.lines.push(`复仇短剑：${sixes} 个 6 点，恢复 ${healed} 点生命`);
                pushLog(`复仇短剑：恢复 ${healed} 点生命`, "good");
            }
        }
        c.life = Math.max(0, c.life - damage);
        c.dice = result.dice;
        c.total = result.total;
        c.note = result.note;
        c.energy = use;
        c.lines.push(
            `你掷 ${result.dice.join(" + ")}${result.note ? `（${result.note}）` : ""} = ${result.total}，护甲 ${c.armor} → 造成 ${damage} 点`,
        );
        pushLog(`攻击 ${result.total}（护甲 ${c.armor}）→ ${damage} 点伤害，敌人剩余 ${c.life}`, "good");
        // 巨型史莱姆：三个以上 1 点会失去武器
        if (result.dice.filter((value) => value === 1).length >= 3) {
            dropWeapon();
        }
        afterPlayerAttack(c);
    }

    function dropWeapon() {
        const w = mainWeapon(gear.value);
        if (!w) return;
        const slot = w.slot === "2H" ? "2H" : "PH";
        gear.value[slot as keyof GearSlots] = null;
        pushLog(`${w.name} 脱手损毁`, "bad");
    }

    function afterPlayerAttack(c: CombatState) {
        if (c.life <= 0) {
            defeatEnemy();
            return;
        }
        c.step = "counter";
        save();
    }

    /** 敌人反击 */
    async function enemyCounter() {
        const c = combat.value;
        if (!c || c.step !== "counter" || diceRolling.value) return;
        const def = findEnemy(c.enemyId);
        const result = await enemyAttackResult(c, def, "counter");
        if (!result || combat.value !== c || c.step !== "counter") return;
        let taken = result.taken;
        if (taken > 0 && hasFollower("s4-follower-edith")) {
            taken = Math.max(0, taken - 1);
            c.lines.push("艾迪斯：敌人攻击 -1 点伤害");
        }
        c.lines.push(`敌人反击 2d6 [${result.roll.dice.join(" ")}] → ${result.note}，你受到 ${taken} 点伤害`);
        applyEnemyHit(taken, def, "counter");
        if (phase.value === "over") return;
        c.round += 1;
        c.step = "player";
        c.energy = 0;
        save();
    }

    function defeatEnemy() {
        const c = combat.value;
        if (!c) return;
        const def = findEnemy(c.enemyId);
        graveyard.value.push(c.enemyId);
        pushLog(`击败 ${c.name}！墓园 ${graveyard.value.length} 张`, "good");
        if (def) {
            if (def.gold > 0) {
                gold.value += def.gold;
                pushLog(`拾取 ${def.gold} 枚金币`, "good");
            }
            if (def.loot === 1) {
                const loot = drawLootLucky();
                if (loot) gainItem(loot);
            } else if (def.loot === 2) {
                const loot = drawLootLucky();
                if (loot) gainItem(loot);
                const potion = drawPotion();
                if (potion) gainItem(potion);
            }
            if (def.blessingOnKill) {
                for (let i = 0; i < def.blessingOnKill; i++) blessings.value.push("life");
                pushLog(`击败奖励：获得 ${def.blessingOnKill} 枚祝福标记`, "good");
            }
            if (def.moralityOnKill) {
                morality.value += def.moralityOnKill;
                pushLog(`道德值 ${def.moralityOnKill > 0 ? "+" : ""}${def.moralityOnKill}`, "info");
            }
            if (def.gold > 0 && hasSkill(skills.value, "s1-skill-treasure-hunter")) {
                energy.value = Math.min(maxEnergy.value + 3, energy.value + 1);
                pushLog("寻宝者：捡到金币，能量 +1", "good");
            }
            if (def.rationOnKill) {
                rations.value += def.rationOnKill;
                pushLog(`获得 ${def.rationOnKill} 份口粮`, "good");
            }
            if (def.eyeOnKill) {
                gainEyes(def.eyeOnKill);
                pushLog(`获得 ${def.eyeOnKill} 点眼睛（共 ${eyes.value}）`, "info");
            }
            // 环境牌：击败敌人的额外奖励
            if (envIs(ENV.shadow)) {
                const bonusPotion = drawPotion();
                if (bonusPotion) gainItem(bonusPotion);
                pushLog("暗影之地：击败敌人额外获得 1 瓶随机药剂", "good");
            }
            if (envIs(ENV.sacred)) gainBlessingMark(1, "圣林");
            if (envIs(ENV.mine)) {
                gold.value += 1;
                pushLog("废弃矿坑：击败本层敌人额外 +1 金币", "good");
            }
            if (
                (envIs(ENV.scorched) && def.weak === "ice") ||
                (envIs(ENV.frost) && def.weak === "fire") ||
                (envIs(ENV.tomb) && def.weak === "undead")
            ) {
                gold.value += 1;
                pushLog(`${envDef.value?.name}：击败${WEAKNESS_META[def.weak].label}弱点敌人额外 +1 金币`, "good");
            }
            // 随从：击败敌人后的士气变化
            if (hasFollower("s4-follower-olive") && def.life >= 6) {
                changeFollowerMorale("s4-follower-olive", -1, `击败生命 ≥6 的「${def.name}」`);
            }
            if (hasFollower("s4-follower-godfrey") && def.weak !== "undead") {
                changeFollowerMorale("s4-follower-godfrey", -1, `击败非亡灵敌人「${def.name}」`);
            }
        }
        combat.value = null;
        if (c.boss) {
            win();
            return;
        }
        if (revealed.value) finishCard(revealed.value.id);
        else endTurn();
    }

    function checkDeath() {
        if (life.value <= 0) lose("生命归零");
    }

    function checkPoison() {
        if (poison.value > 0 && poison.value >= life.value) lose("毒素超过生命");
    }

    /** 包一层，避免 TS 在 ref 收窄后认为 phase 不可能是 over */
    const isOver = () => phase.value === "over";

    /* ------------------------------------------------------------ 剧情 */

    /** 亡者墓穴：剧情卡抽 2 选 1；若需要选择则置 storyPick 并返回 null */
    function pickStorySource(): string | null {
        if (envIs(ENV.tomb)) {
            const a = drawStory();
            const b = drawStory();
            if (a && b) {
                storyPick.value = { a, b };
                phase.value = "story";
                pushLog("亡者墓穴：抽取 2 张剧情卡，选择其中 1 张", "story");
                save();
                return null;
            }
            return a ?? b;
        }
        return drawStory();
    }

    function startStory(id: string) {
        story.value = { id, picked: null, extra: 0 };
        phase.value = "story";
        const def = findStory(id);
        pushLog(`剧情：${def?.name ?? "未知"}（${def?.eyes ?? 0} 只眼睛）`, "story");
        save();
    }

    /** 亡者墓穴：从抽到的 2 张剧情卡中选 1 张，另 1 张放回牌堆底 */
    function chooseStoryPick(side: "a" | "b") {
        const pick = storyPick.value;
        if (!pick) return;
        storyPick.value = null;
        const chosen = side === "a" ? pick.a : pick.b;
        const other = side === "a" ? pick.b : pick.a;
        storyDeck.value.push(other);
        startStory(chosen);
    }

    function drawStoryCard() {
        const id = pickStorySource();
        if (storyPick.value) return;
        if (!id) {
            pushLog("剧情牌堆已空", "info");
            if (revealed.value) finishCard(revealed.value.id);
            return;
        }
        startStory(id);
    }

    async function chooseStory(index: number) {
        const current = story.value;
        if (!current) return;
        const def = findStory(current.id);
        if (!def) return;
        const choice = def.choices[index];
        if (!choice) return;
        current.picked = index;
        current.extra += def.eyes;
        gainEyes(def.eyes);
        pushLog(`${def.name} · ${choice.label}：${choice.effect}`, "story");
        await applyStory(def.id, index);
        if (phase.value === "over" || phase.value === "combat" || !story.value) return;
        // 密道：再抽一张
        if (def.id === "base-story-secret-passage") {
            drawStoryCard();
            return;
        }
        afterStory();
    }

    async function applyStory(id: string, index: number) {
        const changeMorality = (delta: number) => {
            morality.value += delta;
            pushLog(`道德值 ${delta > 0 ? "+" : ""}${delta} → ${morality.value}`, delta > 0 ? "good" : "bad");
            // 戈弗雷：无法容忍任何降低道德值的剧情行动
            if (delta < 0 && hasFollower("s4-follower-godfrey")) {
                dismissFollower("s4-follower-godfrey", "你执行了降低道德值的剧情行动");
            }
        };
        const gainBlessing = (count = 1) => {
            for (let i = 0; i < count; i++) {
                const kinds: BlessingKind[] = ["life", "energy", "cure"];
                blessings.value.push(kinds[randint(1, 3) - 1]!);
            }
            if (count > 0) pushLog(`获得 ${count} 枚祝福标记（背面朝上）`, "good");
        };
        const gainLoot = () => {
            const loot = drawLootLucky();
            if (loot) gainItem(loot);
        };
        /** 从药剂牌堆取一瓶（随机） */
        const gainPotion = () => {
            const potion = drawPotion();
            if (potion) gainItem(potion);
            else pushLog("药剂牌堆空了", "bad");
        };
        /** 抽三张战利品，留下价值最高的一张 */
        const keepBestOfThree = () => {
            const picks: string[] = [];
            for (let i = 0; i < 3; i++) {
                const id = drawLoot();
                if (id) picks.push(id);
            }
            if (!picks.length) {
                pushLog("牌堆里没有战利品了", "bad");
                return;
            }
            const best = picks.reduce((a, b) =>
                (findItem(a)?.cost ?? 0) >= (findItem(b)?.cost ?? 0) ? a : b,
            );
            for (const id of picks) if (id !== best) lootDeck.value.push(id);
            pushLog(
                `三张战利品：${picks.map((id) => findItem(id)?.name).join("、")} → 留下「${findItem(best)?.name}」`,
                "good",
            );
            gainItem(best);
        };
        /** 随机学会一项尚未掌握的技能（古书） */
        const gainRandomSkill = () => {
            const pool = SKILLS.filter(
                (skill) =>
                    !skills.value.includes(skill.id) &&
                    (!skill.pack || expansions.value.includes(skill.pack)),
            );
            if (!pool.length) {
                pushLog("已经没有可学的新技能", "info");
                return;
            }
            const picked = pool[randint(0, pool.length - 1)]!;
            skills.value.push(picked.id);
            pushLog(`古书灌顶：随机学会「${picked.name}」`, "good");
        };

        switch (id) {
            case "base-story-old-woman":
                if (index === 0) {
                    if (rations.value > 0) rations.value -= 1;
                    energy.value = Math.max(0, energy.value - 1);
                    gainBlessing(1);
                    changeMorality(1);
                } else {
                    changeMorality(-1);
                    gainLoot();
                }
                break;
            case "base-story-hunter":
                if (index === 0) changeMorality(1);
                else {
                    changeMorality(-1);
                    energy.value += 3;
                    pushLog("饱餐一顿：能量 +3", "good");
                }
                break;
            case "base-story-shrine": {
                const count = Math.max(0, morality.value);
                if (count > 0) gainBlessing(count);
                else pushLog("道德值不足，圣坛毫无回应", "info");
                break;
            }
            case "base-story-traveler": {
                const amount = Math.max(0, morality.value);
                if (amount > 0) {
                    // 卡面允许在生命与能量间选择，这里生命溢出的部分自动转为能量
                    const before = life.value;
                    life.value = Math.min(maxLife.value, life.value + amount);
                    const healed = life.value - before;
                    const spill = amount - healed;
                    if (spill > 0) energy.value = Math.min(maxEnergy.value, energy.value + spill);
                    pushLog(
                        `牧师祈祷：生命 +${healed}${spill > 0 ? `，能量 +${spill}` : ""}`,
                        "good",
                    );
                } else {
                    pushLog("道德值为负，祈祷没有回应", "info");
                }
                break;
            }
            case "base-story-hidden-tavern":
                if (index === 0) {
                    if (gold.value >= 1) {
                        gold.value -= 1;
                        life.value = Math.min(maxLife.value, life.value + 2);
                        energy.value = Math.min(maxEnergy.value, energy.value + 1);
                        pushLog("一餐热饭：生命 +2，能量 +1", "good");
                    } else {
                        pushLog("没有金币，只能闻闻香味", "bad");
                    }
                } else {
                    await gamble();
                }
                break;
            case "base-story-wolf":
                if (index === 0) {
                    if (rations.value > 0) rations.value -= 1;
                    life.value = Math.max(0, life.value - 2);
                    changeMorality(1);
                } else {
                    changeMorality(-1);
                }
                break;
            case "base-story-prisoner":
                if (index === 0) {
                    energy.value = Math.max(0, energy.value - 1);
                    life.value = Math.max(0, life.value - 3);
                    changeMorality(1);
                    gold.value += 2;
                    gainLoot();
                } else {
                    changeMorality(-1);
                    gold.value += 2;
                }
                break;
            case "base-story-corpse":
                if (index === 0) {
                    energy.value = Math.max(0, energy.value - 1);
                    changeMorality(1);
                } else {
                    changeMorality(-1);
                    gainLoot();
                }
                break;
            /* ------------------------------------------------ 冒险扩展 #1 · 绝望巢穴 */
            case "a1-story-alchemist":
                if (index === 0) {
                    if (gold.value >= 1) {
                        gold.value -= 1;
                        gainPotion();
                        pushLog("把 1 枚金币投进陶碗，取走一瓶药剂", "good");
                    } else {
                        pushLog("身上一枚金币也没有，老人摇了摇头", "bad");
                    }
                } else {
                    changeMorality(-1);
                    gold.value += 1;
                    gainPotion();
                }
                break;
            case "a1-story-golden-urn": {
                if (index === 0) {
                    // 每两张可弃的牌换 1 枚祝福：这里自动挑背包里最不值钱的两张
                    const pool = [...backpack.value]
                        .filter((itemId) => !gearItems(gear.value).some((gear) => gear.id === itemId))
                        .sort((a, b) => (findItem(a)?.cost ?? 0) - (findItem(b)?.cost ?? 0));
                    const rounds = Math.floor(pool.length / 2);
                    if (rounds <= 0) {
                        pushLog("背包里凑不出 2 张可弃的牌，供品只能空放", "info");
                    } else {
                        const spent = pool.slice(0, rounds * 2);
                        for (const itemId of spent) {
                            backpack.value.splice(backpack.value.indexOf(itemId), 1);
                        }
                        pushLog(
                            `献上 ${spent.map((itemId) => findItem(itemId)?.name).join("、")}`,
                            "info",
                        );
                        gainBlessing(rounds);
                    }
                    changeMorality(1);
                } else {
                    changeMorality(-1);
                    keepBestOfThree();
                }
                break;
            }
            case "a1-story-church-monk": {
                const cure = Math.max(0, morality.value);
                if (cure > 0 && poison.value > 0) {
                    const removed = Math.min(cure, poison.value);
                    poison.value -= removed;
                    pushLog(`修士为你拔除 ${removed} 层中毒`, "good");
                }
                const hasBrooch = allItems.value.includes("a1-item-penitent-brooch");
                if (hasBrooch) {
                    gainPotion();
                    gainBlessing(1);
                } else if (morality.value >= 3) {
                    gainItem("a1-item-penitent-brooch");
                    pushLog("修士解下胸针赠予你", "good");
                } else {
                    pushLog("道德值不足 3 点，修士只是为你祈祷", "info");
                }
                break;
            }
            /* ------------------------------------------------ 冒险扩展 #3 · 加尔诺克的迷宫 */
            case "a3-story-raider": {
                life.value = Math.max(0, life.value - 1);
                pushLog("突袭者：后脑挨了一下，生命 -1", "hurt");
                if (index === 0) {
                    gold.value += 2;
                    pushLog("搜出 2 枚金币", "good");
                } else {
                    gainBlessing(1);
                    changeMorality(1);
                }
                break;
            }
            case "a3-story-revenge": {
                if (index === 0) {
                    if (gold.value >= 2) {
                        gold.value -= 2;
                        const before = lootDeck.value.length;
                        lootDeck.value = shuffle(
                            lootDeck.value.filter(
                                (cardId) => !(findItem(cardId)?.name ?? "").includes("宝箱怪"),
                            ),
                        );
                        const removed = before - lootDeck.value.length;
                        pushLog(
                            removed > 0
                                ? `付出 2 枚金币，移除战利品牌堆里的 ${removed} 张宝箱怪卡并重洗`
                                : "付出 2 枚金币，可战利品牌堆里并没有宝箱怪卡",
                            "info",
                        );
                    } else {
                        pushLog("金币不足 2 枚，学不起辨认技巧", "bad");
                    }
                } else if (index === 2) {
                    const killed = graveyard.value.some((enemyId) =>
                        (findEnemy(enemyId)?.name ?? "").includes("宝箱怪"),
                    );
                    if (killed) {
                        gold.value += 2;
                        pushLog("告知猎杀宝箱怪的经过，获得 2 枚金币", "good");
                    } else {
                        pushLog("墓园里没有宝箱怪的记录", "info");
                    }
                }
                break;
            }
            case "a3-story-stewpot": {
                if (index === 1) {
                    const value = (await rollOnTable(1, "neutral"))[0]!;
                    if (value % 2 === 0) {
                        energy.value = Math.min(maxEnergy.value, energy.value + 2);
                        pushLog(`蘑菇汤 d6 → ${value}：恢复 2 点能量`, "good");
                    } else {
                        energy.value = Math.min(maxEnergy.value, energy.value + 1);
                        poison.value += 1;
                        pushLog(`蘑菇汤 d6 → ${value}：能量 +1，中毒 +1（共 ${poison.value} 层）`, "bad");
                    }
                } else if (index === 2) {
                    if (rations.value > 0) {
                        rations.value -= 1;
                        gainBlessing(1);
                        changeMorality(1);
                    } else {
                        pushLog("没有口粮可给", "bad");
                    }
                }
                break;
            }
            /* ------------------------------------------------ 冒险扩展 #4 · 水晶洞窟 */
            case "a4-story-hothead": {
                if (index === 0) {
                    if (rations.value > 0) {
                        rations.value -= 1;
                        changeMorality(1);
                    } else {
                        pushLog("没有口粮可以分享", "bad");
                    }
                } else if (index === 2) {
                    gainPotion();
                    changeMorality(-1);
                }
                break;
            }
            case "a4-story-ivory-spire": {
                if (morality.value > 0) {
                    gainBlessing(morality.value);
                } else if (morality.value < 0) {
                    pushLog("道德值为负：魔法门开启，敌人从中踏出！", "bad");
                    const enemyId = drawEnemy();
                    const rawDef = enemyId ? findEnemy(enemyId) : null;
                    if (rawDef) {
                        story.value = null;
                        await beginCombat(rawDef, {
                            lifeBonus: 6,
                            dmgBonus: 3,
                            opener: "enemy",
                        });
                    } else {
                        pushLog("敌人牌堆已空，魔法门后空无一人", "info");
                    }
                } else {
                    pushLog("道德值为零：无形之力把你推开，什么也没有发生", "info");
                }
                break;
            }
            case "a4-story-ancient-tome": {
                if (index === 0) {
                    life.value = Math.max(0, life.value - 2);
                    pushLog("巨刃摆锤袭来：生命 -2", "hurt");
                    checkDeath();
                    if (phase.value !== "over") gainRandomSkill();
                }
                break;
            }
            default:
                break;
        }
        checkDeath();
        checkPoison();
    }

    async function gamble() {
        if (gold.value < 1) {
            pushLog("没有金币可以下注", "bad");
            return;
        }
        gold.value -= 1;
        const dice = await rollOnTable(2, "neutral");
        const total = dice[0]! + dice[1]!;
        if (total <= 6) {
            pushLog(`赌局 2d6 = ${total}：输掉金币`, "bad");
        } else if (total <= 9) {
            gold.value += 1;
            pushLog(`赌局 2d6 = ${total}：赢得 1 枚金币`, "good");
        } else {
            gold.value += 2;
            pushLog(`赌局 2d6 = ${total}：赢得 2 枚金币`, "good");
        }
    }

    function afterStory() {
        // 眼睛累计到 10 → 进入决战
        if (eyes.value >= EYES_TO_BOSS && !divine.value) {
            story.value = null;
            startBoss();
            return;
        }
        story.value = null;
        if (revealed.value) finishCard(revealed.value.id);
        else endTurn();
    }

    /* ------------------------------------------------------------ 交互：营地 / 商人 / 祭坛 */

    function buildShop(): ShopLot[] {
        const table: Record<number, [number, number]> = {
            1: [1, 1],
            2: [2, 1],
            3: [2, 2],
            4: [3, 2],
            5: [3, 3],
        };
        const [lootCount, potionCount] = table[Math.min(5, level.value)] ?? [3, 3];
        const lots: ShopLot[] = [];
        for (let i = 0; i < lootCount; i++) {
            // 商人的货架直接从战利品牌堆抽（不经过「祝福换神器」）
            const id = drawFrom(lootDeck.value);
            if (id) lots.push({ id, sold: false });
        }
        for (let i = 0; i < potionCount; i++) {
            const id = drawPotion();
            if (id) lots.push({ id, sold: false });
        }
        return lots;
    }

    function campAction(action: "cook" | "search" | "rest") {
        const current = interact.value;
        if (!current || current.kind !== "camp") return;
        if (action === "search" && (envIs(ENV.scorched) || envIs(ENV.frost))) {
            pushLog(`${envDef.value?.name}：在营地无法「搜索」食物`, "bad");
            return;
        }
        if (action !== "search" && rations.value < 1) {
            pushLog("没有口粮，做不了这件事", "bad");
            return;
        }
        if (action === "cook") {
            rations.value -= 1;
            let gain = 3;
            if (allItems.value.includes("base-item-recipe")) gain += 1;
            if (hasSkill(skills.value, "base-skill-herbalism")) gain += 1;
            energy.value = Math.min(maxEnergy.value, energy.value + gain);
            pushLog(`烹饪：能量 +${gain}`, "good");
        } else if (action === "search") {
            let gain = 1;
            if (envIs(ENV.swamp)) gain += 1;
            rations.value += gain;
            pushLog(
                `搜索：口粮 +${gain}${envIs(ENV.swamp) ? "（沼泽地 +1）" : ""}`,
                "good",
            );
        } else {
            const restBonus = [...new Set(allItems.value)].reduce(
                (sum, itemId) => sum + (findItem(itemId)?.restHealBonus ?? 0),
                0,
            );
            rations.value -= 1;
            const healed = 2 + restBonus;
            life.value = Math.min(maxLife.value, life.value + healed);
            poison.value = Math.max(0, poison.value - 1);
            pushLog(
                `休息：生命 +${healed}${restBonus ? `（大背包 +${restBonus}）` : ""}，移除 1 层中毒`,
                "good",
            );
            // 亚克：你选择休息时守夜，额外 +1 能量
            if (hasFollower("s4-follower-yark")) {
                energy.value = Math.min(maxEnergy.value, energy.value + 1);
                pushLog("亚克守夜：额外获得 1 点能量", "good");
            }
        }
        interact.value = null;
        finishCard(revealed.value!.id);
    }

    /** 金羊肚菌：营地烹饪时弃掉，直接回满生命（不消耗营地行动） */
    function eatGoldenMorel() {
        const current = interact.value;
        if (!current || current.kind !== "camp") return;
        const index = backpack.value.indexOf("s3-item-golden-morel");
        if (index < 0) return;
        backpack.value.splice(index, 1);
        life.value = maxLife.value;
        pushLog("金羊肚菌：回满所有生命", "good");
        save();
    }

    async function altarAction(action: "bless" | "heal") {
        const current = interact.value;
        if (!current || current.kind !== "altar") return;
        if (action === "bless") {
            const brooch = allItems.value.includes("a1-item-penitent-brooch") ? 1 : 0;
            const envBonus = envIs(ENV.scorched) ? 2 : 0;
            const count =
                1 + (hasSkill(skills.value, "base-skill-chosen-one") ? 2 : 0) + brooch + envBonus;
            const kinds: BlessingKind[] = ["life", "energy", "cure"];
            for (let i = 0; i < count; i++) blessings.value.push(kinds[randint(1, 3) - 1]!);
            pushLog(
                `祈祷：获得 ${count} 枚祝福标记${brooch ? "（忏悔胸针 +1）" : ""}${envBonus ? "（焦热荒地 +2）" : ""}`,
                "good",
            );
        } else {
            const pair = await rollOnTable(2, "neutral");
            const d1 = pair[0]!;
            const d2 = pair[1]!;
            const cure = Math.max(0, d1 - d2);
            poison.value = Math.max(0, poison.value - cure);
            pushLog(`治疗：1d6-1d6 = ${d1}-${d2}，移除 ${cure} 层中毒`, "good");
        }
        // 戈弗雷：在祭坛为你祈祷，额外获得 2 点能量
        if (hasFollower("s4-follower-godfrey")) {
            energy.value = Math.min(maxEnergy.value, energy.value + 2);
            pushLog("戈弗雷为你祈祷：能量 +2", "good");
        }
        // 信仰念珠：祭坛祈祷额外 +2 生命
        if (allItems.value.includes("s4-item-faith-rosary")) {
            const before = life.value;
            life.value = Math.min(maxLife.value, life.value + 2);
            if (life.value > before) pushLog(`信仰念珠：生命 +${life.value - before}`, "good");
        }
        // 环境牌：祭坛额外效果
        if (envIs(ENV.sacred)) {
            const before = life.value;
            life.value = Math.min(maxLife.value, life.value + 3);
            pushLog(`圣林：祭坛额外恢复 ${life.value - before} 点生命`, "good");
        }
        if (envIs(ENV.mine)) {
            gold.value += 1;
            pushLog("废弃矿坑：结算祭坛卡额外再得 1 金币", "good");
        }
        if (envIs(ENV.plateau)) {
            const amount = Math.max(0, morality.value);
            const before = life.value;
            life.value = Math.min(maxLife.value, life.value + amount);
            pushLog(
                `风蚀高台：祭坛额外恢复等同于道德值的生命（+${life.value - before}）`,
                "good",
            );
        }
        interact.value = null;
        finishCard(revealed.value!.id);
    }

    const priceOf = (item: ItemDef) =>
        hasSkill(skills.value, "base-skill-haggle")
            ? Math.ceil(item.cost / 2)
            : item.cost;

    /* ------------------------------------------------------------ 开局采购（购物车） */

    /** 货架：基础物品常驻，扩展装备只在启用对应扩展时上架（同一卡名只列一次） */
    const setupCatalog = computed(() =>
        ITEM_CATALOG.filter(
            (item) => !item.pack || expansions.value.includes(item.pack),
        ),
    );

    /** 单件单价（考虑议价技能） */
    function priceOfId(id: string): number {
        const item = findItem(id);
        return item ? priceOf(item) : 0;
    }

    /** 购物车里某件的数量 */
    const setupQty = (id: string) => setupCart.value[id] ?? 0;

    const setupCartCount = computed(() => Object.values(setupCart.value).reduce((sum, n) => sum + n, 0));

    const setupCartTotal = computed(() =>
        Object.entries(setupCart.value).reduce((sum, [id, n]) => sum + priceOfId(id) * n, 0),
    );

    /** 加减购物车：每件最多 SETUP_STOCK 件，且总价不能超过手上的金币 */
    function cartChange(id: string, delta: number) {
        if (phase.value !== "market") return;
        const item = findItem(id);
        if (!item) return;
        const now = setupQty(id);
        const next = Math.max(0, Math.min(SETUP_STOCK, now + delta));
        if (next === now) return;
        if (next > now && setupCartTotal.value + priceOf(item) > gold.value) {
            pushLog(`金币不够：${item.name} 要 ${priceOf(item)} 金，购物车已 ${setupCartTotal.value} 金`, "bad");
            return;
        }
        if (next <= 0) delete setupCart.value[id];
        else setupCart.value[id] = next;
        save();
    }

    /** 这个位置现在能不能直接穿上 */
    function wearableNow(id: string): boolean {
        const item = findItem(id);
        if (!item || item.kind === "potion" || item.slot === "AS") return false;
        if (item.slot === "2H") return !gear.value["2H"] && !gear.value.PH && !gear.value.OH;
        return !gear.value[item.slot];
    }

    /** 清空购物车 */
    function clearCart() {
        setupCart.value = {};
        save();
    }

    /** 提交订单：扣金币、能穿的穿上、其余进背包，然后出发 */    function checkout() {
        if (phase.value !== "market") return;
        if (setupCartTotal.value > gold.value) {
            pushLog("购物车总额超过手上的金币", "bad");
            return;
        }
        const spent = setupCartTotal.value;
        gold.value -= spent;
        for (const [id, n] of Object.entries(setupCart.value)) {
            const item = findItem(id);
            if (!item) continue;
            for (let i = 0; i < n; i += 1) {
                if (i === 0 && wearableNow(id)) equip(id, true);
                else backpack.value.push(id);
            }
            pushLog(`买下 ${item.name} × ${n}，花掉 ${priceOf(item) * n} 金币`, "good");
        }
        if (spent === 0) pushLog("什么都没买，直接出发", "info");
        setupCart.value = {};
        if (weight.value > encumbrance.value) {
            pushLog(`负重 ${weight.value}/${encumbrance.value}，已超重，需要先丢掉点东西`, "bad");
        }
        beginTurn();
        save();
    }

    /* ------------------------------------------------ 商人货架（与开局商店同一套购物车） */

    /** 这件商品在货架上还剩几件（同一件物品可能抽到两次） */
    function shopMaxQty(id: string): number {
        const current = interact.value;
        if (!current || current.kind !== "merchant") return 0;
        return current.shop.filter((lot) => lot.id === id && !lot.sold).length;
    }

    const shopQty = (id: string) => shopCart.value[id] ?? 0;

    const shopCartCount = computed(() => Object.values(shopCart.value).reduce((sum, n) => sum + n, 0));

    const shopCartTotal = computed(() =>
        Object.entries(shopCart.value).reduce((sum, [id, n]) => sum + priceOfId(id) * n, 0),
    );

    /** 加减商人购物车：不能超过货架存量，总价也不能超过手上的金币 */
    function shopCartChange(id: string, delta: number) {
        const max = shopMaxQty(id);
        const now = shopQty(id);
        const next = Math.max(0, Math.min(max, now + delta));
        if (next === now) return;
        if (next > now) {
            const item = findItem(id);
            if (!item) return;
            if (shopCartTotal.value + priceOf(item) > gold.value) {
                pushLog(`金币不够：${item.name} 要 ${priceOf(item)} 金，购物车已 ${shopCartTotal.value} 金`, "bad");
                return;
            }
        }
        if (next <= 0) delete shopCart.value[id];
        else shopCart.value[id] = next;
    }

    function clearShopCart() {
        shopCart.value = {};
    }

    /** 卖一件能拿多少金币（议价技能翻倍） */
    const sellValue = computed(() => (hasSkill(skills.value, "base-skill-haggle") ? 2 : 1));

    /** 结账：扣金币、拿货（能穿的直接穿上），然后离开商店 */
    function checkoutShop() {
        const current = interact.value;
        if (!current || current.kind !== "merchant") return;
        const spent = shopCartTotal.value;
        if (spent > gold.value) {
            pushLog("金币不够，结不了账", "bad");
            return;
        }
        if (spent === 0) {
            leaveShop();
            return;
        }
        gold.value -= spent;
        for (const [id, n] of Object.entries(shopCart.value)) {
            let left = n;
            for (const lot of current.shop) {
                if (left <= 0) break;
                if (lot.id !== id || lot.sold) continue;
                lot.sold = true;
                left -= 1;
                gainItem(id);
            }
        }
        pushLog(`在商人这里花掉 ${spent} 金币`, "good");
        shopCart.value = {};
        leaveShop();
    }

    function sell(id: string) {
        const current = interact.value;
        if (!current || current.kind !== "merchant") return;
        const value = sellValue.value;
        if (backpack.value.includes(id)) {
            backpack.value.splice(backpack.value.indexOf(id), 1);
        } else {
            const slot = (["PH", "OH", "2H", "HD", "BD"] as const).find((key) => gear.value[key] === id);
            if (!slot) return;
            gear.value[slot] = null;
        }
        gold.value += value;
        pushLog(`卖出 1 件物品，获得 ${value} 金币`, "good");
    }

    function leaveShop() {
        const current = interact.value;
        if (!current) return;
        // 没卖掉/买走的商品回到牌堆底部
        for (const lot of current.shop) {
            if (lot.sold) continue;
            const item = findItem(lot.id);
            if (item?.kind === "potion") potionDeck.value.push(lot.id);
            else lootDeck.value.push(lot.id);
        }
        shopCart.value = {};
        interact.value = null;
        finishCard(revealed.value!.id);
    }

    function gainItem(id: string) {
        const item = findItem(id);
        if (!item) return;
        if (item.kind === "potion" || item.slot === "AS") {
            backpack.value.push(id);
            pushLog(`获得 ${item.name}（放入背包）`, "good");
        } else {
            equip(id);
        }
        if (weight.value > encumbrance.value) {
            pushLog(`负重 ${weight.value}/${encumbrance.value}，已超重，需要丢弃或卖东西`, "bad");
        }
    }

    /** 从背包装备一件物品 */
    function equipFromBag(id: string) {
        const index = backpack.value.indexOf(id);
        const item = findItem(id);
        if (index < 0 || !item || item.slot === "AS" || item.kind === "potion") return;
        backpack.value.splice(index, 1);
        equip(id);
        save();
    }

    /** 卸下装备，收回背包 */
    function unequip(slot: keyof GearSlots) {
        const id = gear.value[slot];
        if (!id) return;
        const item = findItem(id);
        if (item?.cursed) {
            pushLog(`「${item.name}」已经摘不下来了`, "bad");
            save();
            return;
        }
        gear.value[slot] = null;
        backpack.value.push(id);
        pushLog(`卸下 ${item?.name ?? "装备"}`, "info");
        save();
    }

    /** 弃掉背包里的东西（超重时用） */
    function dropItem(id: string) {
        const index = backpack.value.indexOf(id);
        if (index < 0) return;
        backpack.value.splice(index, 1);
        pushLog(`丢弃 ${findItem(id)?.name ?? "物品"}`, "bad");
        save();
    }

    const learnable = computed(() => {
        if (graveyard.value.length < 3 || skills.value.length >= 5) return [];
        return SKILLS.filter(
            (skill) =>
                !skills.value.includes(skill.id) &&
                (!skill.pack || expansions.value.includes(skill.pack)),
        );
    });

    /** 用墓园里的 3 张敌人卡学 1 项技能；同专长更便宜，但本作统一消耗 3 张 */
    function learnSkill(id: string) {
        if (graveyard.value.length < 3) return;
        if (skills.value.includes(id)) return;
        const skill = findSkill(id);
        if (!skill) return;
        graveyard.value.splice(0, 3);
        skills.value.push(id);
        pushLog(`用 3 张敌人卡学会「${skill.name}」：${skill.text}`, "good");
        save();
    }


    /* ------------------------------------------------------------ 使用物品 */

    const usableInCombat = (item: ItemDef) =>
        Boolean(
            item.heal ||
                item.energyGain ||
                item.curePoison ||
                item.discardDamage ||
                item.avoidFight ||
                item.avoidUndeadAttack,
        );

    async function useItem(id: string) {
        const index = backpack.value.indexOf(id);
        if (index < 0) return;
        const item = findItem(id);
        if (!item) return;

        // 死亡先知：免疫所有药剂效果
        if (item.kind === "potion" && combat.value) {
            const enemy = findEnemy(combat.value.enemyId);
            if (enemy?.potionImmune) {
                pushLog(`${enemy.name} 免疫所有药剂效果，${item.name} 毫无作用`, "bad");
                return;
            }
        }
        // 米兹拉克日志：翻开战利品牌库顶 5 张，弃掉价值最低的若干张，其余按价值放回牌堆顶
        if (item.filterLootTop) {
            const seenIds: string[] = [];
            for (let i = 0; i < item.filterLootTop; i += 1) {
                const drawn = drawLoot();
                if (!drawn) break;
                seenIds.push(drawn);
            }
            backpack.value.splice(index, 1);
            if (!seenIds.length) {
                pushLog("战利品牌堆已经空了", "bad");
                save();
                return;
            }
            // 价值 ≤1 的战利品视为不想要，直接弃掉；其余按价值从高到低压回牌堆顶
            const dropped = seenIds.filter((lootId) => (findItem(lootId)?.cost ?? 0) <= 1);
            const kept = seenIds
                .filter((lootId) => (findItem(lootId)?.cost ?? 0) > 1)
                .sort((a, b) => (findItem(b)?.cost ?? 0) - (findItem(a)?.cost ?? 0));
            lootDeck.value.unshift(...kept);
            const names = (list: string[]) =>
                list.map((lootId) => findItem(lootId)?.name ?? lootId).join("、");
            pushLog(
                `米兹拉克日志：翻开 ${names(seenIds)}；弃掉 ${dropped.length ? names(dropped) : "无"}，其余压回牌堆顶`,
                "good",
            );
            save();
            return;
        }
        // 米兹拉克的宝藏：弃牌二选一，本作按第一种「战利品 + 药剂 + 口粮」结算
        if (item.treasureChoice) {
            backpack.value.splice(index, 1);
            const loot = drawLootLucky();
            if (loot) gainItem(loot);
            const potion = drawPotion();
            if (potion) gainItem(potion);
            rations.value += 1;
            pushLog("米兹拉克的宝藏：选择「1 张战利品 + 1 瓶药剂 + 1 份口粮」", "good");
            save();
            return;
        }

        // 龙粪：弃掉此牌，掷 1d6 获得等量金币
        if (item.goldByD6) {
            const value = (await rollOnTable(1, "neutral"))[0]!;
            backpack.value.splice(index, 1);
            gold.value += value;
            pushLog(`${item.name}：翻出一枚 d6 → ${value}，获得 ${value} 枚金币`, "good");
            save();
            return;
        }
        // 大蒜：弃掉此牌，免受一次来自亡灵敌人的攻击
        if (item.avoidUndeadAttack) {
            const c = combat.value;
            if (!c || (c.step !== "initial" && c.step !== "counter")) {
                pushLog("大蒜只能在亡灵敌人出手时使用", "bad");
                return;
            }
            const enemy = findEnemy(c.enemyId);
            if (!enemy || enemy.weak !== "undead") {
                pushLog("大蒜只对亡灵敌人的攻击有效", "bad");
                return;
            }
            backpack.value.splice(index, 1);
            c.lines.push(`弃掉${item.name}：免受了这一次来自 ${c.name} 的攻击`);
            pushLog(`弃掉大蒜：${c.name} 的这一击被大蒜挡开`, "good");
            if (c.step === "counter") c.round += 1;
            c.energy = 0;
            c.step = "player";
            save();
            return;
        }
        if (item.discardDamage) {
            const c = combat.value;
            if (!c || c.step !== "player") {
                pushLog("只能在战斗中用来攻击", "bad");
                return;
            }
            const dice = await rollOnTable(item.discardDamage, "player");
            if (combat.value !== c) return;
            let damage = weaponDamage(dice.reduce((a, b) => a + b, 0), c.armor);
            let extraNote = "";
            // 玛蒂尔达：攻击性药剂额外 +1 伤害
            if (item.kind === "potion" && hasFollower("s4-follower-matilda")) {
                damage += 1;
                extraNote += "（玛蒂尔达 +1）";
            }
            // 火焰法典：使用「爆炎弹」时伤害翻倍
            if (
                allItems.value.includes("s4-item-tome-of-flame") &&
                item.name.includes("爆炎弹")
            ) {
                damage *= 2;
                extraNote += "（火焰法典翻倍）";
            }
            c.life = Math.max(0, c.life - damage);
            c.lines.push(`弃掉 ${item.name}：${dice.join(" + ")} → ${damage} 点${extraNote}`);
            pushLog(`弃掉 ${item.name}：造成 ${damage} 点伤害${extraNote}`, "good");
            backpack.value.splice(index, 1);
            if (c.life <= 0) defeatEnemy();
            return;
        }
        if (item.avoidFight) {
            if (!combat.value) {
                pushLog("现在不在战斗中", "bad");
                return;
            }
            backpack.value.splice(index, 1);
            pushLog("弃掉门楔：直接避开这场战斗", "good");
            combat.value = null;
            finishCard(revealed.value?.id ?? "");
            return;
        }
        if (item.heal) {
            const mortar =
                item.kind === "potion"
                    ? [...new Set(allItems.value)].reduce(
                          (sum, itemId) => sum + (findItem(itemId)?.potionHealBonus ?? 0),
                          0,
                      )
                    : 0;
            const bonus =
                (allItems.value.includes("base-item-circlet") ? 2 : 0) +
                (item.kind === "potion" && hasSkill(skills.value, "s1-skill-resilience") ? 1 : 0) +
                (item.kind === "potion" && hasFollower("s4-follower-matilda") ? 1 : 0) +
                mortar;
            life.value = Math.min(maxLife.value, life.value + item.heal + bonus);
            backpack.value.splice(index, 1);
            pushLog(`使用 ${item.name}：恢复 ${item.heal + bonus} 点生命`, "good");
            return;
        }
        if (item.poisonGain) {
            poison.value += item.poisonGain;
            pushLog(`${item.name}的副作用：中毒 +${item.poisonGain}（共 ${poison.value} 层）`, "bad");
        }
        if (item.energyGain) {
            energy.value = Math.min(maxEnergy.value, energy.value + item.energyGain);
            backpack.value.splice(index, 1);
            pushLog(`使用 ${item.name}：能量 +${item.energyGain}`, "good");
            return;
        }
        if (item.curePoison) {
            const cure = hasSkill(skills.value, "base-skill-herbalism") ? poison.value : Math.min(poison.value, item.curePoison);
            poison.value = Math.max(0, poison.value - cure);
            backpack.value.splice(index, 1);
            pushLog(`使用 ${item.name}：移除 ${cure} 层中毒`, "good");
            return;
        }
        if (item.viewDungeonDiscard) {
            if (perLevel.value.signet >= 1) {
                pushLog("佐加尔印戒：本层已经查看过了", "info");
                return;
            }
            perLevel.value.signet += 1;
            const names = dungeonDiscard.value.map((cardId) => findDungeon(cardId)?.name ?? cardId);
            pushLog(
                `佐加尔印戒：本层地下城弃牌堆共 ${names.length} 张${names.length ? ` —— ${names.join("、")}` : ""}`,
                "info",
            );
            save();
            return;
        }
        if (item.peekDungeon) {
            pushLog("火把只能在抽牌阶段使用", "info");
        }
    }

    /** 火把 / 油灯 / 第六感：翻开两张，选一张处理 */
    function usePeek() {
        const hasTorch = backpack.value.includes("base-item-torch");
        const hasLamp = allItems.value.includes("base-item-oil-lamp") && perLevel.value.peekDungeon < 1;
        const hasSixth =
            hasSkill(skills.value, "a3-skill-sixth-sense") && perLevel.value.sixthSense < 1;
        if (!hasTorch && !hasLamp && !hasSixth) return;
        if (phase.value !== "draw" || !drawPair.value) return;
        peekAll.value = true;
        if (hasTorch) {
            backpack.value.splice(backpack.value.indexOf("base-item-torch"), 1);
            pushLog("火把：照亮两张地牢卡，二选一", "good");
        } else if (hasLamp) {
            perLevel.value.peekDungeon += 1;
            pushLog("油灯：照亮两张地牢卡，二选一", "good");
        } else {
            perLevel.value.sixthSense += 1;
            pushLog("第六感：预知两张地牢卡，二选一", "good");
        }
    }

    /* ------------------------------------------------------------ 回合结束 / 层级 */

    function endTurn() {
        if (phase.value === "over") return;
        revealed.value = null;
        drawPair.value = null;
        picked.value = null;
        seen.value = [];
        peekAll.value = false;
        totalTurns.value += 1;
        if (turn.value >= TURNS_PER_LEVEL) {
            levelEnd();
            return;
        }
        turn.value += 1;
        phase.value = "draw";
        beginTurn();
        save();
    }

    function levelEnd() {
        pushLog(`第 ${level.value} 层结束`, "info");
        dungeonDeck.value = shuffle([...dungeonDeck.value, ...dungeonDiscard.value]);
        dungeonDiscard.value = [];
        perLevel.value = emptyPerLevel();

        // 喂食（暴食：每层要吃 2 份，缺 1 份掉 3 点生命）
        const need = burdenDef.value?.effect === "gluttony" ? 2 : 1;
        for (let i = 0; i < need; i++) {
            if (rations.value > 0) {
                rations.value -= 1;
                pushLog(`喂食：消耗 1 份口粮（本层共 ${need} 份）`, "info");
            } else {
                life.value = Math.max(0, life.value - 3);
                pushLog("没有口粮，生命 -3", "hurt");
            }
        }
        // 随从：每层结束时的进食 / 付薪
        followerLevelEnd();
        // 毒素：瘟疫缠身时按现有层数再获得一倍
        if (burdenDef.value?.effect === "plague" && poison.value > 0) {
            const extra = poison.value;
            poison.value += extra;
            pushLog(`瘟疫发作：中毒 +${extra} 层（共 ${poison.value}）`, "bad");
        } else if (poison.value >= 2) {
            const extra = Math.floor(poison.value / 2);
            poison.value += extra;
            pushLog(`毒素扩散：+${extra} 层（共 ${poison.value}）`, "bad");
        }
        checkDeath();
        if (phase.value === "over") return;
        checkPoison();
        if (isOver()) return;

        level.value = Math.min(MAX_LEVEL, level.value + 1);
        turn.value = 1;
        pushLog(`深入第 ${level.value} 层`, "story");

        // 驯鹰：每层开始时掷 1d6
        if (hasSkill(skills.value, "a2-skill-falconry")) {
            const value = roll(1)[0]!;
            if (value <= 2) {
                pushLog(`驯鹰：掷出 ${value}，猎鹰一无所获`, "info");
            } else if (value <= 4) {
                gold.value += 1;
                pushLog(`驯鹰：掷出 ${value}，猎鹰叼回 1 枚金币`, "good");
            } else {
                rations.value += 1;
                pushLog(`驯鹰：掷出 ${value}，猎鹰叼回 1 份口粮`, "good");
            }
        }

        // 新的一层：抽取环境牌（领域与遗迹）
        drawEnvironment();

        // 层级结束抽一张剧情卡（亡者墓穴会抽 2 选 1）
        const id = pickStorySource();
        if (storyPick.value) return;
        if (id) {
            startStory(id);
            return;
        }
        phase.value = "draw";
        beginTurn();
    }

    /* ------------------------------------------------------------ 决战 */

    function startBoss() {
        pendingBoss.value = true;
        const boss = pickBoss(graveyard.value);
        divine.value = { opened: [], done: false };
        phase.value = "story";
        story.value = null;
        pushLog(`眼睛数达到 ${EYES_TO_BOSS}，最终决战开始`, "story");
        pushLog(
            `击败的敌人中${WEAKNESS_META[boss.weak].label}最多，最终 BOSS 是「${boss.name}」`,
            "story",
        );
        save();
    }

    /** 神圣探访：翻开全部祝福 */
    function openBlessings() {
        if (!divine.value) return;
        const opened = [...blessings.value];
        for (const kind of opened) {
            if (kind === "life") life.value = Math.min(maxLife.value, life.value + 3);
            if (kind === "energy") energy.value = Math.min(maxEnergy.value, energy.value + 3);
            if (kind === "cure") poison.value = 0;
        }
        divine.value = { opened, done: true };
        blessings.value = [];
        pushLog(`神圣探访：翻开 ${opened.length} 枚祝福并领取奖励`, "good");
        save();
    }

    function beginBossFight() {
        if (!pendingBoss.value) return;
        const boss = pickBoss(graveyard.value);
        pushLog(`你回过身，${boss.name} 已在身后`, "story");
        divine.value = null;
        void beginCombat(boss, { boss: true, opener: "enemy" });
    }

    /* ------------------------------------------------------------ 结束 */

    function win() {
        phase.value = "over";
        const score = scoreBreakdown.value;
        pushLog(`击败 ${combat.value?.name ?? "BOSS"}，退休基金 ${score.total} 分`, "good");
        recordResult(true, score.total);
        clearSave();
    }

    function lose(reason: string) {
        if (phase.value === "over") return;
        phase.value = "over";
        pushLog(`你倒在了地下城：${reason}`, "bad");
        recordResult(false, 0);
        clearSave();
    }

    const scoreBreakdown = computed(() => {
        const base = retirementScore({
            life: life.value,
            energy: energy.value,
            gold: gold.value,
            kills: graveyard.value.length,
            items: allItems.value,
            level: level.value,
            morality: morality.value,
        });
        const rows = [...base.rows];
        // 英雄专属奖励分：乞丏米兹拉克存活完成冒险额外 +10
        if (hero.value?.clearBonus) {
            rows.push({
                label: `${hero.value.name}（存活完成冒险）`,
                value: hero.value.clearBonus,
            });
        }
        return { total: rows.reduce((sum, row) => sum + row.value, 0), rows };
    });

    function recordResult(winFlag: boolean, score: number) {
        const boss = pickBoss(graveyard.value);
        useIronHelmRecord().add({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            time: Date.now(),
            hero: hero.value?.name ?? "—",
            boss: boss.name,
            win: winFlag,
            level: level.value,
            turns: totalTurns.value,
            kills: graveyard.value.length,
            gold: gold.value,
            score,
            morality: morality.value,
        });
    }

    /* ------------------------------------------------------------ 存档 */

    function snapshot() {
        return {
            version: SAVE_VERSION,
            savedAt: Date.now(),
            phase: phase.value,
            heroId: heroId.value,
            expansions: expansions.value,
            burden: burden.value,
            life: life.value,
            maxLife: maxLife.value,
            energy: energy.value,
            maxEnergy: maxEnergy.value,
            rations: rations.value,
            gold: gold.value,
            poison: poison.value,
            morality: morality.value,
            blessings: blessings.value,
            level: level.value,
            turn: turn.value,
            totalTurns: totalTurns.value,
            gear: gear.value,
            backpack: backpack.value,
            skills: skills.value,
            graveyard: graveyard.value,
            eyes: eyes.value,
            enemyDeck: enemyDeck.value,
            lootDeck: lootDeck.value,
            potionDeck: potionDeck.value,
            storyDeck: storyDeck.value,
            dungeonDeck: dungeonDeck.value,
            dungeonDiscard: dungeonDiscard.value,
            drawPair: drawPair.value,
            picked: picked.value,
            seen: seen.value,
            revealed: revealed.value,
            peekAll: peekAll.value,
            combat: combat.value,
            story: story.value,
            interact: interact.value,
            pendingBoss: pendingBoss.value,
            divine: divine.value,
            setupCart: setupCart.value,
            shopCart: shopCart.value,
            perLevel: perLevel.value,
            enemyPick: enemyPick.value,
            environment: environment.value,
            envDeck: envDeck.value,
            relicDeck: relicDeck.value,
            relicMode: relicMode.value,
            followers: followers.value,
            storyPick: storyPick.value,
        };
    }

    function save() {
        if (phase.value === "setup" || phase.value === "over") return;
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot()));
        } catch {
            /* 忽略 */
        }
    }

    function hasSave(): boolean {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return false;
            const data = JSON.parse(raw);
            return data.version === SAVE_VERSION && data.phase !== "setup" && Boolean(data.heroId);
        } catch {
            return false;
        }
    }

    function load(): boolean {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return false;
            const data = JSON.parse(raw);
            if (data.version !== SAVE_VERSION || !data.heroId) return false;
            phase.value = data.phase === "over" ? "draw" : data.phase;
            heroId.value = data.heroId;
            // 老存档没有 expansions 字段：按英雄归属推断
            const ownerPack = HERO_PACKS[data.heroId];
            const savedPacks: string[] = Array.isArray(data.expansions)
                ? data.expansions
                : data.expansion
                  ? [data.expansion]
                  : [];
            expansions.value = savedPacks.length
                ? savedPacks
                : ownerPack
                  ? [ownerPack]
                  : [];
            pendingExpansions.value = expansions.value;
            burden.value = data.burden ?? null;
            life.value = data.life;
            maxLife.value = data.maxLife;
            energy.value = data.energy;
            maxEnergy.value = data.maxEnergy;
            rations.value = data.rations;
            gold.value = data.gold;
            poison.value = data.poison;
            morality.value = data.morality;
            blessings.value = data.blessings ?? [];
            level.value = data.level;
            turn.value = data.turn;
            totalTurns.value = data.totalTurns ?? 0;
            gear.value = data.gear ?? { ...EMPTY_GEAR };
            backpack.value = data.backpack ?? [];
            skills.value = data.skills ?? [];
            graveyard.value = data.graveyard ?? [];
            eyes.value = data.eyes ?? 0;
            enemyDeck.value = data.enemyDeck ?? buildEnemyDeck(expansions.value);
            lootDeck.value = data.lootDeck ?? buildLootDeck(expansions.value);
            potionDeck.value = data.potionDeck ?? buildPotionDeck();
            storyDeck.value = data.storyDeck ?? buildStoryDeck(expansions.value);
            dungeonDeck.value = data.dungeonDeck ?? shuffle([...DUNGEON_DECK]);
            dungeonDiscard.value = data.dungeonDiscard ?? [];
            drawPair.value = data.drawPair ?? null;
            picked.value = data.picked === "a" || data.picked === "b" ? data.picked : null;
            seen.value = Array.isArray(data.seen) ? data.seen : [];
            revealed.value = data.revealed ?? null;
            peekAll.value = data.peekAll ?? false;
            combat.value = data.combat ?? null;
            story.value = data.story ?? null;
            interact.value = data.interact ?? null;
            pendingBoss.value = data.pendingBoss ?? false;
            divine.value = data.divine ?? null;
            setupCart.value = data.setupCart ?? {};
            shopCart.value = data.shopCart ?? {};
            perLevel.value = { ...emptyPerLevel(), ...(data.perLevel ?? {}) };
            enemyPick.value = data.enemyPick ?? null;
            environment.value = data.environment ?? null;
            envDeck.value = Array.isArray(data.envDeck) ? data.envDeck : [];
            relicDeck.value = Array.isArray(data.relicDeck) ? data.relicDeck : [];
            relicMode.value = Boolean(data.relicMode);
            followers.value = Array.isArray(data.followers) ? data.followers : [];
            storyPick.value = data.storyPick ?? null;
            log.value = [];
            logId = 0;
            pushLog("读取存档，继续上次的探险", "info");
            return true;
        } catch {
            return false;
        }
    }

    function clearSave() {
        try {
            localStorage.removeItem(SAVE_KEY);
        } catch {
            /* 忽略 */
        }
    }

    /** 退出到选人页：保留当前存档，之后可在选人页「继续上次存档」 */
    function backToSetup() {
        if (phase.value !== "setup" && phase.value !== "over") save();
        phase.value = "setup";
        log.value = [];
        logId = 0;
    }

    function reset() {
        phase.value = "setup";
        heroId.value = null;
        expansions.value = [];
        pendingExpansions.value = [];
        burden.value = null;
        enemyPick.value = null;
        perLevel.value = emptyPerLevel();
        environment.value = null;
        envDeck.value = [];
        relicDeck.value = [];
        relicMode.value = false;
        followers.value = [];
        storyPick.value = null;
        log.value = [];
        logId = 0;
        clearSave();
    }

    return {
        phase,
        heroId,
        life,
        maxLife,
        energy,
        maxEnergy,
        rations,
        gold,
        poison,
        morality,
        blessings,
        level,
        turn,
        totalTurns,
        gear,
        backpack,
        skills,
        graveyard,
        eyes,
        log,
        enemyDeck,
        lootDeck,
        potionDeck,
        storyDeck,
        dungeonDeck,
        dungeonDiscard,
        drawPair,
        revealed,
        peekAll,
        combat,
        story,
        interact,
        pendingBoss,
        divine,
        perLevel,
        startedAt,
        hero,
        availableHeroes,
        expansions,
        pendingExpansions,
        activePacks,
        pendingPacks,
        burden,
        burdenDef,
        environment,
        envDef,
        envDeck,
        relicDeck,
        relicMode,
        relicCost,
        relicReady,
        followers,
        followerList,
        storyPick,
        flipDieMax,
        toggleRelic,
        hireFollower,
        restoreFollowerMorale,
        dismissFollower,
        eatGoldenMorel,
        chooseStoryPick,

        togglePendingExpansion,
        finished,
        defeatedEnemies,
        weight,
        encumbrance,
        overweight,
        weapon,
        allItems,
        poisonDeadly,
        bossPreview,
        tally,
        scoreBreakdown,
        usableInCombat,
        newGame,
        backToSetup,
        picked,
        seen,
        pickedOrder,
        deadSide,
        pickCard,
        executePick,
        resolveRevealed,
        enemyInitial,
        blockInitial,
        strike,
        rerollAsk,
        resolveReroll,
        enemyCounter,
        enemyPick,
        chooseEnemyPick,
        chooseStory,
        campAction,
        altarAction,
        shopCartChange,
        shopQty,
        shopMaxQty,
        shopCartCount,
        shopCartTotal,
        clearShopCart,
        checkoutShop,
        sellValue,
        setupCatalog,
        setupCart,
        setupQty,
        setupCartCount,
        setupCartTotal,
        cartChange,
        clearCart,
        checkout,
        priceOfId,
        sell,
        leaveShop,
        useItem,
        usePeek,
        priceOf,
        openBlessings,
        beginBossFight,
        hasSave,
        load,
        save,
        clearSave,
        reset,
        gainItem,
        equip,
        equipFromBag,
        unequip,
        dropItem,
        learnSkill,
        learnable,
        avoidOptions,
        avoidEncounter,
        HEROES,
        BOSSES,
        ITEMS,
        FOLLOWERS,
        ENVIRONMENTS,
        findItem,
        findSkill,
        findEnemy,
        findStory,
        findDungeon,
    };
});
