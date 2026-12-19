import { randint, shuffle } from "@/utils/utils";
import {
    BOSSES,
    DUNGEONS,
    DUNGEON_DECK,
    ENEMIES,
    ENVIRONMENTS,
    ITEMS,
    SKILLS,
    STORIES,
    findEnemy,
    findItem,
    findSkill,
    type EnemyDef,
    type ItemDef,
    type Weakness,
} from "../data/cards";
import type { CombatState, GearSlots, RollResult } from "./types";

export const TURNS_PER_LEVEL = 7;
export const MAX_LEVEL = 5;
export const EYES_TO_BOSS = 10;

/** 引擎侧掷骰用的随机源（由 store 在开局时注入可复现的 rng） */
let engineRng: () => number = Math.random;

export function setEngineRng(rng: () => number) {
    engineRng = rng;
}

export const roll = (count: number, sides = 6): number[] =>
    Array.from({ length: count }, () => randint(1, sides, engineRng));

/** 2d6 相减：出对子则完全落空；`preset` 用于把 3D 骰盘落定的点数传进来 */
export function enemyRoll(preset?: number[]): RollResult {
    const dice = preset && preset.length === 2 ? preset : roll(2);
    if (dice[0] === dice[1]) {
        return { dice, total: 0, note: "掷出对子，攻击落空" };
    }
    return {
        dice,
        total: Math.abs(dice[0]! - dice[1]!),
        note: `${Math.max(...dice)} - ${Math.min(...dice)} = ${Math.abs(dice[0]! - dice[1]!)}`,
    };
}

/* ------------------------------------------------------------ 装备与减伤 */

export const gearItems = (gear: GearSlots): ItemDef[] =>
    (["PH", "OH", "2H", "HD", "BD"] as const)
        .map((slot) => (gear[slot] ? findItem(gear[slot]!) : null))
        .filter((item): item is ItemDef => Boolean(item));

export const mainWeapon = (gear: GearSlots): ItemDef | null => {
    if (gear["2H"]) {
        const two = findItem(gear["2H"]);
        if (two) return two;
    }
    return gear.PH ? findItem(gear.PH) : null;
};

export const offDagger = (gear: GearSlots): ItemDef | null => {
    const off = gear.OH ? findItem(gear.OH) : null;
    return off && off.id === "base-item-dagger" ? off : null;
};

export const hasSkill = (skills: string[], id: string) => skills.includes(id);

export const skillOf = (skills: string[], id: string) => {
    if (!skills.includes(id)) return null;
    return findSkill(id);
};

/** 盾牌类提供的初始伤害减免（邪眼会无视） */
export function shieldReduction(gear: GearSlots, skills: string[]): number {
    let value = 0;
    const off = gear.OH ? findItem(gear.OH) : null;
    if (off && (off.id === "base-item-shield" || off.id === "base-item-shield-2" || off.id === "base-item-buckler")) {
        value += 1;
        if (hasSkill(skills, "base-skill-shield-mastery")) value += 1;
    }
    return value;
}

export interface Reduction {
    initial: number;
    counter: number;
}

/** 计算某一类伤害的总减免（不含格挡这种掷骰技能） */
export function reductionOf(
    gear: GearSlots,
    skills: string[],
    enemy: { ignoreShield?: boolean; weak?: Weakness } | null,
    kind: "initial" | "counter",
    noDefense = false,
    morality = 0,
): Reduction {
    if (noDefense) return { initial: 0, counter: 0 };
    let flat = 0;
    for (const item of gearItems(gear)) {
        const value = kind === "initial" ? item.reduceInitial ?? 0 : item.reduceCounter ?? 0;
        if (value > 0) flat += value;
        // 神圣板甲：初始与反击伤害减去「道德值 + N」（下限 0）
        if (item.reduceByMorality) flat += Math.max(0, morality + item.reduceByMorality);
        // 欧鲁姆之护：对冰霜弱点敌人的初始与反击伤害额外 -1
        if (item.reduceVs && enemy?.weak === item.reduceVs.weak) {
            flat += kind === "initial" ? item.reduceVs.initial : item.reduceVs.counter;
        }
    }
    if (!enemy?.ignoreShield) flat += shieldReduction(gear, skills);
    return kind === "initial" ? { initial: flat, counter: flat } : { initial: flat, counter: flat };
}

/* ------------------------------------------------------------ 攻击结算 */

export interface AttackPlan {
    dice: number;
    bonus: number;
    sixToSeven: boolean;
    oneToSix: boolean;
    rerollSix: boolean;
    rerollLowUndead: boolean;
    /** 斧技精通：所有 1 / 2 点重投 */
    rerollLowAxe: boolean;
    /** 掷出对子时的额外伤害（战矛 / 格鲁布罗特之牙） */
    pairBonus: number;
    /** 对亡灵掷出对子的额外伤害（踩墓者） */
    pairBonusUndead: number;
    /** 掷出特定点数、且敌人有对应弱点时每颗额外 +N 伤害（欧鲁姆之击） */
    highDieVs: ItemDef["highDieVs"];
    weapon: ItemDef | null;
}

export function attackPlan(
    gear: GearSlots,
    skills: string[],
    enemy: { weak: Weakness; name?: string } | null,
    energy: number,
    frenzyDie: boolean,
): AttackPlan {
    const weapon = mainWeapon(gear);
    const isTwoHand = weapon?.slot === "2H";
    const undead = enemy?.weak === "undead";
    let bonus = 0;
    if (weapon?.bonusVs && enemy && weapon.bonusVs.weak === enemy.weak) {
        bonus += weapon.bonusVs.value;
    }
    // 矮人利刃：对哥布林 / 兽人 / 巨魔额外加伤
    if (
        weapon?.bonusVsNames?.some((keyword) => enemy?.name?.includes(keyword)) &&
        weapon.bonusVsValue
    ) {
        bonus += weapon.bonusVsValue;
    }
    if (hasSkill(skills, "base-skill-dual-wield") && offDagger(gear)) bonus += 2;
    if (hasSkill(skills, "base-skill-frenzy") && isTwoHand === false && weapon?.id === "base-item-axe") {
        bonus += 5;
    }
    // 狂人盔（头部）：攻击总和额外 +1
    const head = gear.HD ? findItem(gear.HD) : null;
    // 塔尔霍夫小圆盾（副手）：攻击总和额外 +1（可与双手武器同装）
    const off = gear.OH ? findItem(gear.OH) : null;
    bonus += (weapon?.attackBonus ?? 0) + (head?.attackBonus ?? 0) + (off?.attackBonus ?? 0);
    return {
        dice: energy + (frenzyDie && weapon ? 1 : 0),
        bonus,
        sixToSeven: Boolean(weapon?.sixBecomesSeven),
        oneToSix: Boolean(weapon?.oneBecomesSix),
        rerollSix: Boolean(weapon?.rerollSix),
        rerollLowUndead: Boolean(weapon?.rerollLow && undead),
        rerollLowAxe: Boolean(weapon) && hasSkill(skills, "a1-skill-axe-mastery") && isAxe(weapon),
        pairBonus: weapon?.pairBonus ?? 0,
        pairBonusUndead: weapon?.pairBonusUndead && undead ? weapon.pairBonusUndead : 0,
        highDieVs:
            weapon?.highDieVs && weapon.highDieVs.weak === enemy?.weak
                ? weapon.highDieVs
                : undefined,
        weapon,
    };
}

/** 斧类武器：基础斧、霜斧、战斧……按 id 判断 */
export const isAxe = (item: ItemDef | null): boolean => Boolean(item && /axe/.test(item.id));

/** 按武器特性处理单颗骰面（一次重掷）。noReroll=true 时跳过重掷，由玩家自己决定 */
function settleDie(
    value: number,
    plan: AttackPlan,
    noReroll = false,
): { value: number; note: string } {
    let note = "";
    let current = value;
    if (!noReroll && plan.rerollSix && current === 6) {
        current = randint(1, 6, engineRng);
        note += `匕首重掷 6 → ${current}；`;
    }
    if (!noReroll && plan.rerollLowUndead && (current === 1 || current === 2)) {
        current = randint(1, 6, engineRng);
        note += `钉头锤重掷 ${value} → ${current}；`;
    }
    if (!noReroll && plan.rerollLowAxe && (current === 1 || current === 2)) {
        const before = current;
        current = randint(1, 6, engineRng);
        note += `斧技精通重掷 ${before} → ${current}；`;
    }
    if (plan.oneToSix && current === 1) {
        current = 6;
        note += "斧刃劈中要害：1 点按 6 点计；";
    }
    if (plan.sixToSeven && current === 6) {
        current = 7;
        note += "6 点按 7 计；";
    }
    if (plan.rerollSix && plan.sixToSeven && value === 6 && !plan.rerollSix) {
        current = 7;
    }
    return { value: current, note };
}

export function playerAttack(
    plan: AttackPlan,
    preset?: number[],
    options: { noReroll?: boolean } = {},
): RollResult {
    const raw =
        preset && preset.length === Math.max(1, plan.dice)
            ? preset
            : roll(Math.max(1, plan.dice));
    const notes: string[] = [];
    let total = 0;
    const dice = raw.map((value) => {
        const settled = settleDie(value, plan, options.noReroll);
        if (settled.note) notes.push(settled.note);
        total += settled.value;
        return settled.value;
    });
    total += plan.bonus;
    if (plan.bonus > 0) notes.push(`武器加成 +${plan.bonus}`);
    // 对子加伤：任意两颗骰子同点
    const pairs = dice.filter((value, index) => dice.indexOf(value) !== index).length > 0;
    const pairBonus = pairs ? plan.pairBonus + plan.pairBonusUndead : 0;
    if (pairBonus > 0) {
        total += pairBonus;
        notes.push(`对子加伤 +${pairBonus}`);
    }
    // 欧鲁姆之击：掷出 5 或 6 的每颗骰子，对火焰弱点敌人额外 +3 伤害
    if (plan.highDieVs) {
        const hits = dice.filter((value) => plan.highDieVs!.faces.includes(value)).length;
        const extra = hits * plan.highDieVs.value;
        if (extra > 0) {
            total += extra;
            notes.push(`${plan.highDieVs.faces.join("/")} 点共 ${hits} 颗，弱点加伤 +${extra}`);
        }
    }
    return { dice, total, note: notes.join(" ") };
}

export interface RerollOffer {
    /** 可选重掷的骰子下标 */
    indices: number[];
    /** 触发来源（用于按钮文案） */
    reasons: string[];
    /** 重掷全部骰子并必须接受新结果（战术），可附带能量消耗 */
    full?: boolean;
    cost?: number;
    /** 本掷还可以翻面一颗骰子（博科 / 磨刀石） */
    flip?: boolean;
    /** 本掷还可以免费重掷全部骰子（法尔扎德，每层一次） */
    farzad?: boolean;
    /** 本掷还可以用头骨重掷全部骰子（每层一次） */
    skull?: boolean;
    /** 本掷还可以弃掉幸运药水重掷全部骰子 */
    lucky?: boolean;
}

/** 这一掷有哪些骰子可以（由玩家选择是否）重掷 */
export const rerollOffer = (
    plan: AttackPlan,
    dice: number[],
    extra: { rerollOnes?: boolean } = {},
): RerollOffer | null => {
    const indices: number[] = [];
    const reasons: string[] = [];
    dice.forEach((value, index) => {
        // 「掷出 6 点必须重掷」（匕首 / 短弓 / 朝圣者之杖）不是可选重掷，
        // 由 forcedRerollSix 在结算前自动执行，不进本提示。
        if (plan.rerollLowAxe && (value === 1 || value === 2)) {
            indices.push(index);
            if (!reasons.includes("斧技精通")) reasons.push("斧技精通");
        } else if (plan.rerollLowUndead && (value === 1 || value === 2)) {
            indices.push(index);
            if (!reasons.includes("钉头锤")) reasons.push("钉头锤");
        } else if (extra.rerollOnes && value === 1) {
            indices.push(index);
            if (!reasons.includes("弯刀")) reasons.push("弯刀");
        }
    });
    if (!indices.length) return null;
    return { indices, reasons };
};

/**
 * 「掷出 6 点必须重掷」的骰子下标（匕首 / 短弓 / 朝圣者之杖）。
 * 这类重掷是强制的，不需要玩家确认；只重掷一次，重掷后又出 6 点按新点数结算。
 */
export const forcedRerollSix = (plan: AttackPlan, dice: number[]): number[] =>
    plan.rerollSix ? dice.flatMap((value, index) => (value === 6 ? [index] : [])) : [];

export const weaponDamage = (total: number, armor: number) => Math.max(0, total - armor);

/* ------------------------------------------------------------ 敌方伤害 */

export interface EnemyDamageOptions {
    /** 伏击第一阶段：直接忽略初始伤害 */
    ignoreInitial?: boolean;
    /** 无法防御（僵尸、骷髅弓箭手） */
    noDefense?: boolean;
    ignoreShield?: boolean;
    /** 掷出对子时的特殊处理（加尔诺克 / 冰史莱姆） */
    pairMode?: "die" | "base";
    /** 当前道德值（神圣板甲等按道德值减伤） */
    morality?: number;
}

export function enemyDamage(
    combat: Pick<CombatState, "damage" | "weak">,
    gear: GearSlots,
    skills: string[],
    kind: "initial" | "counter",
    options: EnemyDamageOptions = {},
    preset?: number[],
): { roll: RollResult; raw: number; taken: number; reduction: number; note: string } {
    const result = enemyRoll(preset);
    if (kind === "initial" && options.ignoreInitial) {
        return { roll: result, raw: 0, taken: 0, reduction: 0, note: "伏击先手：敌人的初始伤害被无视" };
    }
    const isPair = result.dice[0] === result.dice[1];
    let raw: number;
    let note: string;
    if (isPair && options.pairMode === "die") {
        raw = result.dice[0]!;
        note = `掷出对子（${result.dice[0]} ${result.dice[1]}）：伤害改为骰面 ${raw}`;
    } else if (isPair && options.pairMode === "base") {
        raw = combat.damage;
        note = `掷出对子仍必定命中：按基础伤害 ${raw} 计`;
    } else {
        raw = result.total === 0 ? 0 : combat.damage + result.total;
        note = result.note;
    }
    const red = options.noDefense
        ? 0
        : reductionOf(gear, skills, { ignoreShield: options.ignoreShield, weak: combat.weak }, kind, false, options.morality ?? 0).initial;
    const taken = Math.max(0, raw - red);
    return {
        roll: result,
        raw,
        taken,
        reduction: red,
        note:
            raw === 0
                ? "攻击落空"
                : `${note} → ${raw}${red > 0 ? `，减免 ${red}` : ""}`,
    };
}

/* ------------------------------------------------------------ 终局 BOSS */

/** 击败敌人中出现最多的弱点决定 BOSS；并列时冰 > 亡灵 > 火焰 */
export function pickBoss(defeated: string[]): EnemyDef {
    const count: Record<Weakness, number> = { undead: 0, fire: 0, ice: 0, none: 0 };
    for (const id of defeated) {
        const def = findEnemy(id);
        if (def) count[def.weak] += 1;
    }
    const order: Weakness[] = ["ice", "undead", "fire"];
    const best = order.reduce((acc, weak) => (count[weak] > count[acc] ? weak : acc), "ice");
    const map: Record<Weakness, string> = {
        ice: "base-boss-evil-eye",
        fire: "base-boss-naga",
        undead: "base-boss-lich",
        none: "base-boss-evil-eye",
    };
    return BOSSES.find((boss) => boss.id === map[best])!;
}

export function weaknessTally(defeated: string[]): Record<Weakness, number> {
    const count: Record<Weakness, number> = { undead: 0, fire: 0, ice: 0, none: 0 };
    for (const id of defeated) {
        const def = findEnemy(id);
        if (def) count[def.weak] += 1;
    }
    return count;
}

/* ------------------------------------------------------------ 计分 */

export interface ScoreInput {
    life: number;
    energy: number;
    gold: number;
    kills: number;
    items: string[];
    level: number;
    morality: number;
}

export function retirementScore(input: ScoreInput): { total: number; rows: { label: string; value: number }[] } {
    const rows = [
        { label: "剩余生命", value: input.life },
        { label: "剩余能量", value: input.energy },
        { label: `金币 ${input.gold} × 3`, value: input.gold * 3 },
        { label: `击败敌人 ${input.kills} × 1`, value: input.kills },
        {
            label: "物品价值",
            value: input.items.reduce((sum, id) => sum + (findItem(id)?.cost ?? 0), 0),
        },
        { label: `抵达层级 ${input.level}`, value: input.level },
        { label: `道德值 ${input.morality}`, value: input.morality },
    ];
    return { total: rows.reduce((sum, row) => sum + row.value, 0), rows };
}

/* ------------------------------------------------------------ 牌堆 */

/** 基础包敌人固定双份的那几张 */
const BASE_DOUBLE = [
    "base-enemy-goblin",
    "base-enemy-zombie",
    "base-enemy-lizardling",
    "base-enemy-winged-serpent",
    "base-enemy-skeleton-archer",
];

const inPacks = (pack: string | undefined, packs: string[]) =>
    !pack || packs.includes(pack);

/**
 * 敌人牌堆：基础敌人常驻，扩展敌人按启用包并入（卡面 copies 决定份数）。
 * 冒险包的敌人（含关卡 Boss 卡）登记在 BOSSES 数组里，也要一起并入；
 * BOSSES 中无 pack 的三张基础 Boss 由 pickBoss 决定，不进牌堆。
 */
const ENEMY_POOL: EnemyDef[] = [
    ...ENEMIES,
    ...BOSSES.filter((enemy) => enemy.pack && !enemy.miniBoss),
];
export const buildEnemyDeck = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        ENEMY_POOL.filter((enemy) => inPacks(enemy.pack, packs)).flatMap((enemy) => {
            const copies = enemy.copies ?? (BASE_DOUBLE.includes(enemy.id) ? 2 : 1);
            return Array.from({ length: copies }, () => enemy.id);
        }),
        rng,
    );

export const buildSkillDeck = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        SKILLS.filter((skill) => inPacks(skill.pack, packs)).map((skill) => skill.id),
        rng,
    );

export const buildLootDeck = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        ITEMS.filter(
            (item) => item.kind === "loot" && !item.relic && inPacks(item.pack, packs),
        ).flatMap((item) =>
            Array.from({ length: item.copies ?? 1 }, () => item.id),
        ),
        rng,
    );
export const buildPotionDeck = (rng: () => number = Math.random) =>
    shuffle(
        ITEMS.filter((item) => item.kind === "potion").map((item) => item.id),
        rng,
    );

export const buildStoryDeck = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        STORIES.filter((story) => inPacks(story.pack, packs)).map((story) => story.id),
        rng,
    );

/** 神器牌库（S3 领域与遗迹）：只能支付祝福抽取，不进入普通战利品牌堆 */
export const buildRelicDeck = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        ITEMS.filter((item) => item.relic && inPacks(item.pack, packs)).map((item) => item.id),
        rng,
    );

/** 地牢牌堆：基础 14 张 + 扩展包追加的地牢卡（如腰包扩展的陷阱陷阱 ×2） */
export const buildDungeonDeck = (packs: string[] = [], rng: () => number = Math.random) => {
    const extra = DUNGEONS.filter((dungeon) => dungeon.pack && packs.includes(dungeon.pack)).flatMap(
        (dungeon) => Array.from({ length: dungeon.copies ?? 1 }, () => dungeon.id),
    );
    return shuffle([...DUNGEON_DECK, ...extra], rng);
};

/** 地下城牌组 #2（哀嚎深渊）：独立牌堆，主地牢牌堆洗空后接续使用 */
export const buildDungeonDeck2 = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        DUNGEONS.filter(
            (dungeon) => dungeon.pack === "d2-howling-abyss" && packs.includes("d2-howling-abyss"),
        ).flatMap((dungeon) => Array.from({ length: dungeon.copies ?? 1 }, () => dungeon.id)),
        rng,
    );

/** 环境牌库（S3 领域与遗迹）：每层开始抽一张 */
export const buildEnvironmentDeck = (packs: string[] = [], rng: () => number = Math.random) =>
    shuffle(
        ENVIRONMENTS.filter((env) => inPacks(env.pack, packs)).map((env) => env.id),
        rng,
    );
