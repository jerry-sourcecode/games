import { computed, ref, watch } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import { createPool, damageOf, DIE_FACES, shuffle } from "../../core/dice";
import type { DieColor, DieState, Phase, SettleStep } from "../../core/types";
import { rollDiceTable, type DiceRollRequest } from "../../data/diceTable";
import {
    DICTATORS,
    ENEMIES_1PT,
    ENEMIES_5PT,
    buildEncounterDeck,
    findTentacle,
    getDictator,
    getHero,
    type TmbDictator,
    type TmbEncounter,
    type TmbEnemy,
    type TmbHero,
} from "../data/cards";
import { useTmbRecord } from "../data/record";

/** 激活区里的一张卡（普通敌人或独裁者） */
export interface TmbCard {
    uid: string;
    no: number;
    name: string;
    pt: 1 | 5;
    life: number;
    maxLife: number;
    damage: number;
    type: string;
    effect?: string;
    reward?: string;
    /** 奖励是物品（【持续】/【一次性】）而不是【即时】奖励 */
    item?: boolean;
    isDictator: boolean;
    /** 藤壶终局里翻面的触手 */
    tentacle?: boolean;
    defeated: boolean;
    colors: DieColor[];
    applied: number;
}

/** 库存里的东西：奖励或未解锁的解锁遭遇 */
export interface TmbItem {
    uid: string;
    kind: "reward" | "unlock";
    name: string;
    text: string;
    /** 解锁遭遇的卡牌编号（用于取卡面图） */
    no?: number;
    /** 解锁遭遇需要的骰子数 */
    need?: number;
    /** 解锁遭遇的骰槽颜色（按卡面顺序，可重复） */
    slotColors?: DieColor[];
    placed: DieColor[];
    unlocked?: boolean;
}

export interface BackupSlot {
    color: DieColor;
    dice: DieState[];
}

/** 需要玩家自己选择的【即时】奖励 */
export interface PendingReward {
    uid: string;
    source: string;
    text: string;
    /** stat = 二选一属性；backup = 挑骰子放备用计划；scout = 自己选侦查哪堆 */
    mode: "stat" | "backup" | "scout";
    options?: { key: "strategy" | "recover"; amount: number }[];
    from?: "spent" | "abolished";
    limit?: number;
}

let uidSeed = 0; function uid(prefix: string) {
    uidSeed += 1;
    return `${prefix}-${uidSeed}`;
}

/** 属性骰范围 1~6：生命的上限是 6，不随英雄初始值封顶 */
export const HP_CAP = 6;

/** 骸骨险境的对局存档 key（本地与云存档共用） */
export const TMB_SAVE_KEY = "strong:tmb:save";

export const SETTLE_LABEL: Record<SettleStep, string> = {
    1: "承受伤害",
    2: "后续效果",
    3: "消耗骰子",
    4: "恢复骰子",
    5: "获得物品奖励",
    6: "清理",
};

const COLOR_CN: Record<DieColor, string> = {
    yellow: "黄",
    green: "绿",
    blue: "蓝",
    purple: "紫",
    red: "红",
};

/** 存档快照（纯数据，方便 JSON 落盘） */
interface TmbSnapshot {
    heroNo: number;
    dictatorNo: number;
    enhanced: boolean;
    bonusStrategy?: number;
    bonusRecover?: number;
    day: number;
    hp: number;
    phase: Phase;
    settleStep: SettleStep;
    throwsUsed: number;
    recoveredThisStep: number;
    appliedThisStep: DieColor[];
    endgame: boolean;
    restPending: boolean;
    battleTarget: number;
    combatNo: number;
    bannedColors: DieColor[];
    banFirstCombat?: boolean;
    one: TmbEnemy[];
    five: TmbEnemy[];
    encounters: TmbEncounter[];
    active: TmbCard[];
    pool: DieState[];
    invested: DieState[];
    spent: DieState[];
    inventory: TmbItem[];
    backup: BackupSlot[];
    pendingEncounter: TmbEncounter | null;
    lastEncounter?: TmbEncounter | null;
    pendingScout?: TmbEncounter | null;
    pendingDart?: boolean;
    pendingAttr?: { reason: string; amount: number; remaining: number; allowItem: boolean } | null;
    investCap?: number | null;
    /** 达兹特「影袭者」：等待选择「战斗序列 +1」或「敌人 Pt -1」 */
    pendingShadow?: boolean;
    /** 影袭者带来的战斗序列修正（开战时生效后清零） */
    battlePtMod?: number;
    /** 待玩家选择的【即时】奖励 */
    pendingRewards?: PendingReward[];
    abolished?: DieState[];
    kills: number;
    dictatorEncounters: number;
    log: string[];
    result: "win" | "lose" | null;
}

export const useTmbGame = defineStore("tmbGame", () => {
    /* ---------- 设置 ---------- */
    const heroNo = ref(1);
    const dictatorNo = ref(1);
    const hero = computed<TmbHero>(() => getHero(heroNo.value));
    const dictator = computed<TmbDictator>(() => getDictator(dictatorNo.value));
    /** 是否已翻到强化天赋面 */
    const enhanced = ref(false);
    /** 卡面效果造成的属性修正（【策略】/【恢复】） */
    const bonusStrategy = ref(0);
    const bonusRecover = ref(0);

    const strategyRate = computed(() => {
        const base = hero.value.strategy + (enhanced.value ? 1 : 0) + bonusStrategy.value;
        return Math.max(1, Math.min(6, base));
    });
    const recoverRate = computed(() => {
        const base = hero.value.recover + (enhanced.value ? 1 : 0) + bonusRecover.value;
        return Math.max(1, Math.min(6, base));
    });
    /** 猎宝者（纳格特强化面）让库存 +2 */
    const inventoryCap = computed(
        () => strategyRate.value + (enhanced.value && hero.value.no === 4 ? 2 : 0),
    );

    /* ---------- 对局 ---------- */
    const day = ref(1);
    const hp = ref(0);
    const phase = ref<Phase>("setup");
    const settleStep = ref<SettleStep>(1);
    const throwsUsed = ref(0);
    const recoveredThisStep = ref(0);
    const appliedThisStep = ref<DieColor[]>([]);
    const endgame = ref(false);
    /** 本场战斗需要凑出的 Pt（= 当天天数 + 遭遇修正） */
    const battleTarget = ref(0);
    /** 本次战斗第几场交战 */
    const combatNo = ref(0);
    /** 敌人全灭、等待选择休息 / 侦查 */
    const restPending = ref(false);
    /** 本场战斗禁止投入的颜色（独裁者遭遇） */
    const bannedColors = ref<DieColor[]>([]);
    /** 禁投只作用于本场战斗的首场交战（传奇半身人） */
    const banFirstCombat = ref(false);
    /** 正在结算的遭遇（莫尔诺需要玩家二选一） */
    const pendingEncounter = ref<TmbEncounter | null>(null);
    /** 最近抽到 / 侦查弃置的遭遇，用于在牌堆上方展示卡图 */
    const lastEncounter = ref<TmbEncounter | null>(null);
    /** 侦查莫尔诺遭遇后待结算的惩罚 */
    const pendingScout = ref<TmbEncounter | null>(null);
    /** 危险的飞镖：等待玩家选择投入几颗骰子 */
    const pendingDart = ref(false);
    /** 已废除的骰子（离开本局，不参与恢复） */
    const abolished = ref<DieState[]>([]);
    /** 「和大恶棍说拜拜」选中的敌人：消耗环节废除应用于它的命中 */
    const noCritTargetUid = ref<string | null>(null);
    /** 等待玩家选择要减少的属性（辛德、藤壶等「任意一种属性」效果） */
    const pendingAttr = ref<{
        reason: string;
        amount: number;
        remaining: number;
        allowItem: boolean;
    } | null>(null);
    /** 本场交战的投入上限（尼姆投出未命中时 = 【策略】） */
    const investCap = ref<number | null>(null);

    const one = ref<TmbEnemy[]>([]);
    const five = ref<TmbEnemy[]>([]);
    const encounters = ref<TmbEncounter[]>([]);
    const active = ref<TmbCard[]>([]);
    const pool = ref<DieState[]>([]);
    const invested = ref<DieState[]>([]);
    const spent = ref<DieState[]>([]);
    const inventory = ref<TmbItem[]>([]);
    /** 备用计划的 4 个骰槽 */
    const backup = ref<BackupSlot[]>([]);
    /** 达兹特「影袭者」：等待选择战斗序列修正 */
    const pendingShadow = ref(false);
    /** 影袭者给出的战斗序列修正（开战时用掉后清零） */
    const battlePtMod = ref(0);
    /** 待玩家选择的【即时】奖励 */
    const pendingRewards = ref<PendingReward[]>([]);

    const kills = ref(0);
    /** 已完成的独裁者遭遇数 */
    const dictatorEncounters = ref(0);
    const log = ref<string[]>([]);
    const result = ref<"win" | "lose" | null>(null);
    const notice = ref<{ id: number; text: string } | null>(null);

    /* ---------- 派生 ---------- */
    const throwsLeft = computed(() => Math.max(0, strategyRate.value - throwsUsed.value));
    const aliveCards = computed(() => active.value.filter((card) => !card.defeated));
    const pileTops = computed(() => ({
        one: one.value[0] ?? null,
        five: five.value[0] ?? null,
        encounter: encounters.value[0] ?? null,
    }));
    const endgameDue = computed(() => day.value >= dictator.value.minDays);
    const backupCharged = computed(() =>
        backup.value.reduce((sum, slot) => sum + slot.dice.length, 0),
    );
    const canFlip = computed(
        () => !enhanced.value && backup.value.every((slot) => slot.dice.length > 0),
    );
    const unlockCards = computed(() =>
        inventory.value.filter((item) => item.kind === "unlock"),
    );
    const rewards = computed(() => inventory.value.filter((item) => item.kind === "reward"));
    /** 激活区里仍存活的触手 */
    const aliveTentacles = computed(() => aliveCards.value.filter((card) => card.tentacle));
    const tentacleAlive = (no: number) => aliveTentacles.value.some((card) => card.no === no);
    /** 敌人里是否有指定名字的存活者（用于卡面效果） */
    const enemyAlive = (name: string) => aliveCards.value.some((card) => card.name === name);

    function say(text: string) {
        log.value = [...log.value, text];
    }

    let noticeSeed = 0;
    function notify(text: string) {
        noticeSeed += 1;
        notice.value = { id: noticeSeed, text };
    }

    /* ---------- 开局 ---------- */
    function newGame(pick?: { hero?: number; dictator?: number }) {
        if (pick?.hero) heroNo.value = pick.hero;
        if (pick?.dictator) dictatorNo.value = pick.dictator;

        enhanced.value = false;
        bonusStrategy.value = 0;
        bonusRecover.value = 0;
        day.value = 1;
        hp.value = hero.value.hp;
        phase.value = "activate";
        settleStep.value = 1;
        throwsUsed.value = 0;
        recoveredThisStep.value = 0;
        appliedThisStep.value = [];
        endgame.value = false;
        restPending.value = false;
        battleTarget.value = 0;
        combatNo.value = 0;
        bannedColors.value = [];
        banFirstCombat.value = false;
        pendingEncounter.value = null;
        lastEncounter.value = null;
        pendingScout.value = null;
        pendingDart.value = false;
        pendingAttr.value = null;
        investCap.value = null;
        pendingShadow.value = false;
        battlePtMod.value = 0;
        pendingRewards.value = [];
        abolished.value = [];
        one.value = shuffle(ENEMIES_1PT).map((item) => ({ ...item }));
        five.value = shuffle(ENEMIES_5PT).map((item) => ({ ...item }));
        encounters.value = buildEncounterDeck(1);
        active.value = [];
        pool.value = createPool();
        invested.value = [];
        spent.value = [];
        inventory.value = [];
        backup.value = hero.value.slots.map((color) => ({ color, dice: [] }));
        kills.value = 0;
        dictatorEncounters.value = 0;
        log.value = [];
        result.value = null;

        say(
            `${hero.value.name} 对阵独裁者「${dictator.value.name}」，最小天数 ${dictator.value.minDays}`,
        );
        say(
            `牌堆：1Pt ${one.value.length} 张 · 5Pt ${five.value.length} 张 · 遭遇 ${encounters.value.length} 张`,
        );
    }

    function snapshot(): TmbSnapshot {
        return {
            heroNo: heroNo.value,
            dictatorNo: dictatorNo.value,
            enhanced: enhanced.value,
            bonusStrategy: bonusStrategy.value,
            bonusRecover: bonusRecover.value,
            day: day.value,
            hp: hp.value,
            phase: phase.value,
            settleStep: settleStep.value,
            throwsUsed: throwsUsed.value,
            recoveredThisStep: recoveredThisStep.value,
            appliedThisStep: [...appliedThisStep.value],
            endgame: endgame.value,
            restPending: restPending.value,
            battleTarget: battleTarget.value,
            combatNo: combatNo.value,
            bannedColors: [...bannedColors.value],
            banFirstCombat: banFirstCombat.value,
            one: one.value.map((item) => ({ ...item })),
            five: five.value.map((item) => ({ ...item })),
            encounters: encounters.value.map((item) => ({ ...item })),
            active: active.value.map((card) => ({ ...card, colors: [...card.colors] })),
            pool: pool.value.map((die) => ({ ...die })),
            invested: invested.value.map((die) => ({ ...die })),
            spent: spent.value.map((die) => ({ ...die })),
            inventory: inventory.value.map((item) => ({ ...item, placed: [...item.placed] })),
            backup: backup.value.map((slot) => ({
                color: slot.color,
                dice: slot.dice.map((die) => ({ ...die })),
            })),
            pendingEncounter: pendingEncounter.value ? { ...pendingEncounter.value } : null,
            lastEncounter: lastEncounter.value ? { ...lastEncounter.value } : null,
            pendingScout: pendingScout.value ? { ...pendingScout.value } : null,
            pendingDart: pendingDart.value,
            pendingAttr: pendingAttr.value ? { ...pendingAttr.value } : null,
            investCap: investCap.value,
            pendingShadow: pendingShadow.value,
            battlePtMod: battlePtMod.value,
            pendingRewards: pendingRewards.value.map((reward) => ({
                ...reward,
                options: reward.options?.map((option) => ({ ...option })),
            })),
            abolished: abolished.value.map((die) => ({ ...die })),
            kills: kills.value,
            dictatorEncounters: dictatorEncounters.value,
            log: [...log.value],
            result: result.value,
        };
    }

    function restore(state: TmbSnapshot) {
        heroNo.value = state.heroNo;
        dictatorNo.value = state.dictatorNo;
        enhanced.value = state.enhanced;
        bonusStrategy.value = state.bonusStrategy ?? 0;
        bonusRecover.value = state.bonusRecover ?? 0;
        day.value = state.day;
        hp.value = state.hp;
        phase.value = state.phase;
        settleStep.value = state.settleStep;
        throwsUsed.value = state.throwsUsed;
        recoveredThisStep.value = state.recoveredThisStep;
        appliedThisStep.value = [...state.appliedThisStep];
        endgame.value = state.endgame;
        restPending.value = state.restPending;
        battleTarget.value = state.battleTarget;
        combatNo.value = state.combatNo;
        bannedColors.value = [...state.bannedColors];
        banFirstCombat.value = state.banFirstCombat ?? false;
        one.value = state.one.map((item) => ({ ...item }));
        five.value = state.five.map((item) => ({ ...item }));
        encounters.value = state.encounters.map((item) => ({ ...item }));
        active.value = state.active.map((card) => ({ ...card, colors: [...card.colors] }));
        pool.value = state.pool.map((die) => ({ ...die }));
        invested.value = state.invested.map((die) => ({ ...die }));
        spent.value = state.spent.map((die) => ({ ...die }));
        inventory.value = state.inventory.map((item) => ({ ...item, placed: [...item.placed] }));
        backup.value = state.backup.map((slot) => ({
            color: slot.color,
            dice: slot.dice.map((die) => ({ ...die })),
        }));
        pendingEncounter.value = state.pendingEncounter ? { ...state.pendingEncounter } : null;
        lastEncounter.value = state.lastEncounter ? { ...state.lastEncounter } : null;
        pendingScout.value = state.pendingScout ? { ...state.pendingScout } : null;
        pendingDart.value = state.pendingDart ?? false;
        pendingAttr.value = state.pendingAttr ? { ...state.pendingAttr } : null;
        investCap.value = state.investCap ?? null;
        pendingShadow.value = state.pendingShadow ?? false;
        battlePtMod.value = state.battlePtMod ?? 0;
        pendingRewards.value = (state.pendingRewards ?? []).map((reward) => ({
            ...reward,
            options: reward.options?.map((option) => ({ ...option })),
        }));
        abolished.value = (state.abolished ?? []).map((die) => ({ ...die }));
        kills.value = state.kills;
        dictatorEncounters.value = state.dictatorEncounters;
        log.value = [...state.log];
        result.value = state.result;
    }

    /* ---------- 存档 ---------- */
    const SAVE_VERSION = 1;
    const SAVE_KEY = TMB_SAVE_KEY;
    const savedInfo = ref<{
        at: number;
        hero: string;
        day: number;
        hp: number;
    } | null>(null);

    function storage(): Storage | null {
        try {
            return typeof localStorage === "undefined" ? null : localStorage;
        } catch {
            return null;
        }
    }

    function writeSave() {
        const store = storage();
        if (!store || phase.value === "setup" || result.value) return;
        try {
            const at = Date.now();
            store.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, at, state: snapshot() }));
            savedInfo.value = { at, hero: hero.value.name, day: day.value, hp: hp.value };
        } catch {
            // 隐私模式 / 配额不足时静默失败
        }
    }

    function clearSave() {
        try {
            storage()?.removeItem(SAVE_KEY);
        } catch {
            // 忽略
        }
        savedInfo.value = null;
    }

    function refreshSave() {
        const store = storage();
        if (!store) return;
        try {
            const raw = store.getItem(SAVE_KEY);
            if (!raw) {
                savedInfo.value = null;
                return;
            }
            const file = JSON.parse(raw) as { v: number; at: number; state: TmbSnapshot };
            if (file?.v !== SAVE_VERSION || !file.state) {
                clearSave();
                return;
            }
            savedInfo.value = {
                at: file.at,
                hero: getHero(file.state.heroNo).name,
                day: file.state.day,
                hp: file.state.hp,
            };
        } catch {
            savedInfo.value = null;
        }
    }

    function resumeGame() {
        const store = storage();
        if (!store) return false;
        try {
            const raw = store.getItem(SAVE_KEY);
            if (!raw) return false;
            const file = JSON.parse(raw) as { v: number; state: TmbSnapshot };
            if (file?.v !== SAVE_VERSION || !file.state) return false;
            restore(file.state);
            notify("已读取存档，继续上局");
            return true;
        } catch {
            return false;
        }
    }

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    watch(
        () => snapshot(),
        () => {
            if (saveTimer) clearTimeout(saveTimer);
            saveTimer = setTimeout(() => {
                saveTimer = null;
                writeSave();
            }, 400);
        },
    );

    /* ---------- 激活 / 遭遇 ---------- */
    function spawn(enemy: TmbEnemy): TmbCard {
        return {
            uid: uid("card"),
            no: enemy.no,
            name: enemy.name,
            pt: enemy.pt,
            life: enemy.life,
            maxLife: enemy.life,
            damage: enemy.damage,
            type: enemy.type,
            effect: enemy.effect,
            reward: enemy.reward,
            item: enemy.item,
            isDictator: false,
            defeated: false,
            colors: [],
            applied: 0,
        };
    }

    /** 按修正后的 Pt 凑出战斗序列：⌊N/5⌋ 张 5Pt + 余数张 1Pt */
    function startBattle(
        extra: { ptDelta?: number; extraFive?: number; extraOne?: number } = {},
    ) {
        if (phase.value !== "activate" || result.value) return;
        if (restPending.value) {
            notify("先选择休息或侦查，结束这场战斗");
            return;
        }
        if (endgameDue.value) {
            startDictatorBattle();
            return;
        }
        const need = Math.max(1, day.value + (extra.ptDelta ?? 0) + battlePtMod.value);
        const wantFive = Math.floor(need / 5);
        const useFive = Math.min(wantFive, five.value.length);
        const needOne = need - useFive * 5 + (extra.extraOne ?? 0);
        if (needOne > one.value.length) {
            notify(`牌堆不够凑出 ${need} Pt（还需要 ${needOne} 张 1Pt 敌人）`);
            return;
        }
        const picked: TmbCard[] = [];
        for (let i = 0; i < useFive; i += 1) {
            const enemy = five.value.shift();
            if (enemy) picked.push(spawn(enemy));
        }
        for (let i = 0; i < (extra.extraFive ?? 0); i += 1) {
            const enemy = five.value.shift();
            if (enemy) picked.push(spawn(enemy));
        }
        for (let i = 0; i < needOne; i += 1) {
            const enemy = one.value.shift();
            if (enemy) picked.push(spawn(enemy));
        }
        active.value = picked;
        battleTarget.value = need;
        if (battlePtMod.value !== 0) {
            say(
                `影袭者：战斗序列修正 ${battlePtMod.value > 0 ? "+" : ""}${battlePtMod.value} Pt（本场 ${need} Pt）`,
            );
            battlePtMod.value = 0;
        }
        combatNo.value = 1;
        const fives = picked.filter((card) => card.pt === 5).length;
        const ones = picked.filter((card) => card.pt === 1).length;
        say(`第 ${day.value} 天战斗序列 ${need} Pt：${fives} 名 5Pt + ${ones} 名 1Pt`);
        for (const card of picked) {
            say(`激活 ${card.name}（${card.pt}Pt · 【生命】${card.life} · 【攻击】${card.damage} · ${card.type}）`);
        }
        startStrategy();
    }

    /** 终局：按独裁者的 a 面设置激活敌人 */
    function startDictatorBattle() {
        const boss: TmbCard = {
            uid: uid("boss"),
            no: dictator.value.no,
            name: dictator.value.name,
            pt: 5,
            life: dictator.value.life,
            maxLife: dictator.value.life,
            damage: dictator.value.damage,
            type: dictator.value.type,
            effect: dictator.value.effect,
            isDictator: true,
            defeated: false,
            colors: [],
            applied: 0,
        };
        const remainingCards = encounters.value.filter((item) => item.kind === "dictator");
        const remaining = remainingCards.length;
        const picked: TmbCard[] = [boss];

        if (dictator.value.no === 1) {
            // 藤壶：把剩余的独裁者遭遇全部翻到触手面，和藤壶一起放进激活区
            encounters.value = encounters.value.filter((item) => item.kind !== "dictator");
            for (const card of remainingCards) {
                const tentacle = findTentacle(card.no);
                if (tentacle) picked.push({ ...spawn(tentacle), tentacle: true });
            }
            say(`终局：独裁者「${boss.name}」登场，${remainingCards.length} 张独裁者遭遇翻至触手面`);
        } else if (dictator.value.no === 2) {
            // 辛德：筹码 = 8 - 剩余独裁者遭遇；激活辛德 + 1 名 5Pt + 1 名 1Pt
            say(`终局：筹码设置为 ${Math.max(0, 8 - remaining)}（不再用作日期计数器）`);
            const fiveCard = five.value.shift();
            if (fiveCard) picked.push(spawn(fiveCard));
            const oneCard = one.value.shift();
            if (oneCard) picked.push(spawn(oneCard));
        } else if (dictator.value.no === 3) {
            // 尼姆：每张剩余独裁者遭遇 +2 生命；激活尼姆 + 1 名 5Pt
            const bonus = remaining * 2;
            boss.life += bonus;
            boss.maxLife += bonus;
            const fiveCard = five.value.shift();
            if (fiveCard) picked.push(spawn(fiveCard));
            say(`终局：独裁者「${boss.name}」+${bonus}【敌人生命】（剩余 ${remaining} 张独裁者遭遇）`);
        } else {
            // 氧化：消耗等量骰子，再激活氧化 + 1 名 5Pt + 1 名 1Pt
            const consumed = Math.min(remaining, pool.value.length);
            if (consumed > 0) {
                const dice = pool.value.slice(0, consumed);
                pool.value = pool.value.slice(consumed);
                spent.value = [
                    ...spent.value,
                    ...dice.map((die) => ({ ...die, face: null, used: false })),
                ];
                say(`终局：从骰池消耗 ${consumed} 颗骰子`);
            }
            const skills = Math.max(1, Math.min(5, remaining));
            say(`终局：氧化启用 ${skills} 项技能（电触 / 电掣 / 电击 / 自我修复 / 生物技术），按卡面人工结算`);
            const fiveCard = five.value.shift();
            if (fiveCard) picked.push(spawn(fiveCard));
            const oneCard = one.value.shift();
            if (oneCard) picked.push(spawn(oneCard));
        }

        endgame.value = true;
        active.value = picked;
        battleTarget.value = 0;
        combatNo.value = 1;
        say(`终局：独裁者「${boss.name}」登场（生命 ${boss.life} / 攻击 ${boss.damage}）`);
        startStrategy();
    }

    function startStrategy() {
        phase.value = "strategy";
        throwsUsed.value = 0;
        appliedThisStep.value = [];
        // 传奇半身人：禁投只在本场战斗的首场交战生效
        if (banFirstCombat.value && combatNo.value > 1 && bannedColors.value.length) {
            bannedColors.value = [];
            say("禁投只作用于首场交战，本场交战解除");
        }
        active.value.forEach((card) => {
            card.applied = 0;
        });
        say(`交战 ${combatNo.value}：策略阶段，可投掷 ${strategyRate.value} 次`);
        // 交战开始时的敌人效果（自动结算）
        combatStartEffects();
    }

    /** 抽一张遭遇，按类型处理 */
    function drawEncounter() {
        if (phase.value !== "activate" || result.value || restPending.value) return;
        const card = encounters.value.shift();
        if (!card) {
            notify("遭遇牌堆已经空了");
            return;
        }
        lastEncounter.value = card;
        say(`遭遇：${card.name} — ${card.text}`);
        if (card.kind === "unlock") {
            const need = card.need ?? card.slotColors?.length ?? 3;
            inventory.value = [
                ...inventory.value,
                {
                    uid: uid("unlock"),
                    kind: "unlock",
                    name: card.name,
                    no: card.no,
                    text: card.text,
                    need,
                    slotColors: [...(card.slotColors ?? [])],
                    placed: [],
                    unlocked: false,
                },
            ];
            const colors = card.slotColors?.length
                ? `（${card.slotColors.map((c) => COLOR_CN[c]).join(" / ")}）`
                : "";
            say(`解锁遭遇翻面放入库存（需要 ${need} 颗骰子${colors}解锁），本天跳过战斗`);
            nextDay();
            return;
        }
        if (card.kind === "morno") {
            pendingEncounter.value = card;
            return;
        }
        // 独裁者遭遇：应用修正后进入战斗
        dictatorEncounters.value += 1;
        bannedColors.value = [...(card.banColors ?? [])];
        banFirstCombat.value = Boolean(card.banFirstCombat);
        if (card.banColors?.length) {
            const scope = card.banFirstCombat ? "首场交战" : "本次战斗";
            say(`${scope}不可投入：${card.banColors.map((c) => COLOR_CN[c]).join(" / ")}色骰子`);
        }
        if (card.no === 7) {
            for (const slot of backup.value) slot.dice = [];
            say("战斗开始时消耗了备用计划中的所有骰子");
        }
        if (card.no === 3) {
            // 1 名随机的未使用独裁者登场，忽略其文本，不视为与独裁者对峙
            const others = DICTATORS.filter((item) => item.no !== dictator.value.no);
            const impostor = others[Math.floor(Math.random() * others.length)] ?? others[0];
            if (!impostor) {
                startBattle();
                return;
            }
            if (restPending.value) {
                notify("先选择休息或侦查，结束这场战斗");
                return;
            }
            const card2: TmbCard = {
                uid: uid("impostor"),
                no: impostor.no,
                name: impostor.name,
                pt: 5,
                life: impostor.life,
                maxLife: impostor.life,
                damage: impostor.damage,
                type: impostor.type,
                effect: undefined,
                isDictator: false,
                defeated: false,
                colors: [],
                applied: 0,
            };
            active.value = [card2];
            battleTarget.value = 0;
            combatNo.value = 1;
            say(`「${impostor.name}」作为普通敌人登场（忽略文本，不视为与独裁者对峙）`);
            say(`激活 ${card2.name}（生命 ${card2.life} / 攻击 ${card2.damage} · ${card2.type}）`);
            startStrategy();
            return;
        }
        startBattle({
            ptDelta: card.ptDelta,
            extraFive: card.extraFive,
            extraOne: card.extraOne,
        });
        if (card.no === 4 || card.no === 8) {
            // 选择【敌人生命】最高的敌人
            const target = [...active.value].sort((a, b) => b.life - a.life)[0];
            if (!target) return;
            if (card.no === 4) {
                target.life += 4;
                target.maxLife += 4;
                say(`「${target.name}」+4【敌人生命】（现在 ${target.life}）`);
            } else {
                noCritTargetUid.value = target.uid;
                say(`「${target.name}」被视为目标：消耗环节将废除应用于它的【暴击】`);
            }
        }
    }

    /** 莫尔诺遭遇：1 = 开战，2 = 支付代价后跳过战斗 */
    function chooseMorno(option: 1 | 2) {
        const card = pendingEncounter.value;
        if (!card) return;
        if (option === 1) {
            pendingEncounter.value = null;
            say(`莫尔诺遭遇「${card.name}」：选择战斗`);
            startBattle({ extraOne: card.extraOne ?? 1 });
            return;
        }
        say(`莫尔诺遭遇「${card.name}」：选择跳过战斗`);
        if (card.no === 13) {
            const charged = backupCharged.value;
            if (charged < 1) {
                notify("备用计划里没有骰子，无法支付这个代价");
                return;
            }
            for (const slot of backup.value) slot.dice = [];
            let recovered = 0;
            for (let i = 0; i < 2; i += 1) {
                const die = spent.value.shift();
                if (!die) break;
                pool.value = [...pool.value, { ...die, face: null, used: false }];
                recovered += 1;
            }
            say(`消耗备用计划的 ${charged} 颗骰子，恢复 ${recovered} 颗骰子`);
        } else if (card.no === 14) {
            const item = inventory.value.find((entry) => entry.kind === "reward");
            if (item) {
                inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
                say(`弃置物品「${item.name}」`);
            } else {
                say("　没有可弃置的物品");
            }
        } else if (card.no === 15) {
            pendingDart.value = true;
            pendingEncounter.value = null;
            return;
        } else {
            const back = encounters.value[0];
            if (back) {
                encounters.value = [...encounters.value.slice(1), card];
                say("　把这张独裁者遭遇放回遭遇牌堆底部");
            }
        }
        pendingEncounter.value = null;
        if (!result.value) nextDay();
    }

    /* ---------- 卡面效果 / 惩罚 ---------- */

    /** 废除 n 颗骰子：优先从骰池，其次激活区、消耗区 */
    function abolishDice(n: number) {
        let left = n;
        const take = (list: typeof pool.value) => {
            const count = Math.min(left, list.length);
            const picked = list.slice(0, count);
            left -= count;
            return { rest: list.slice(count), picked };
        };
        const fromPool = take(pool.value);
        pool.value = fromPool.rest;
        const fromInvested = take(invested.value);
        invested.value = fromInvested.rest;
        const fromSpent = take(spent.value);
        spent.value = fromSpent.rest;
        const picked = [...fromPool.picked, ...fromInvested.picked, ...fromSpent.picked];
        abolished.value = [
            ...abolished.value,
            ...picked.map((die) => ({ ...die, face: null, used: false })),
        ];
        return picked.length;
    }

    /** 直接改属性（卡面效果自动结算）：生命 0~6，策略 / 恢复钳制 1~6 */
    function applyAttr(kind: "hp" | "strategy" | "recover", delta: number) {
        if (kind === "hp") {
            const before = hp.value;
            hp.value = Math.max(0, Math.min(6, hp.value + delta));
            if (hp.value !== before) {
                say(`【生命】${delta > 0 ? "+" : ""}${delta}（${before} → ${hp.value}）`);
            }
            if (hp.value < 1) finish("lose");
            return;
        }
        if (kind === "strategy") {
            bonusStrategy.value += delta;
            say(`【策略】${delta > 0 ? "+" : ""}${delta}（现在 ${strategyRate.value}）`);
            return;
        }
        bonusRecover.value += delta;
        say(`【恢复】${delta > 0 ? "+" : ""}${delta}（现在 ${recoverRate.value}）`);
    }

    /** 需要玩家选属性的效果先挂起，等界面点选 */
    function requestAttrLoss(
        reason: string,
        amount: number,
        opts: { allowItem?: boolean; times?: number } = {},
    ) {
        pendingAttr.value = {
            reason,
            amount,
            remaining: opts.times ?? 1,
            allowItem: Boolean(opts.allowItem),
        };
    }

    /** 界面点选：减少哪一种属性 */
    function chooseAttrLoss(kind: "hp" | "strategy" | "recover") {
        const pending = pendingAttr.value;
        if (!pending) return;
        if (kind !== "hp") {
            const current = kind === "strategy" ? strategyRate.value : recoverRate.value;
            if (current - pending.amount < 1) {
                notify(`${kind === "strategy" ? "【策略】" : "【恢复】"}无法再减少`);
                return;
            }
        }
        applyAttr(kind, -pending.amount);
        pending.remaining -= 1;
        if (pending.remaining <= 0) {
            pendingAttr.value = null;
            if (phase.value === "settle" && !result.value) runSettlement();
        }
    }

    /** 界面点选：用「弃置 1 个物品」代替属性 -1 */
    function chooseItemLoss() {
        const pending = pendingAttr.value;
        if (!pending || !pending.allowItem) return;
        const item =
            inventory.value.find((entry) => entry.kind === "reward") ??
            inventory.value.find((entry) => entry.kind === "unlock" && !entry.unlocked);
        if (!item) {
            notify("库存里没有可弃置的物品");
            return;
        }
        inventory.value = inventory.value.filter((entry) => entry.uid !== item.uid);
        say(`弃置物品「${item.name}」`);
        pending.remaining -= 1;
        if (pending.remaining <= 0) {
            pendingAttr.value = null;
            if (phase.value === "settle" && !result.value) runSettlement();
        }
    }

    /** 每场交战开始时的敌人效果 */
    function combatStartEffects() {
        const melee = aliveCards.value.filter((card) => card.type === "类人").length;
        if (enemyAlive("穴居疾行者") && melee >= 2) {
            say("穴居疾行者：有其他【类人】在场");
            applyAttr("recover", -1);
        }
        if (enemyAlive("手足缝合者") && melee >= 2) {
            say("手足缝合者：有其他【类人】在场");
            applyAttr("recover", -1);
        }
        if (enemyAlive("毁灭实验")) {
            const charged = backupCharged.value;
            if (charged) {
                for (const slot of backup.value) slot.dice = [];
                say(`毁灭实验：消耗备用计划中的 ${charged} 颗骰子`);
            }
        } else if (enemyAlive("逃脱的实验品")) {
            for (const slot of backup.value) {
                if (!slot.dice.length) continue;
                slot.dice = slot.dice.slice(1);
                say("逃脱的实验品：从备用计划消耗 1 颗骰子");
                break;
            }
        }
        if (enemyAlive("哥布林发明家") && pool.value.length) {
            const die = pool.value[0]!;
            const faces = DIE_FACES[die.color];
            const face = faces[Math.floor(Math.random() * faces.length)] ?? "miss";
            pool.value = pool.value.slice(1);
            spent.value = [...spent.value, { ...die, face: null, used: false }];
            if (face === "miss") {
                say("哥布林发明家：投出未命中");
                applyAttr("hp", -1);
            } else {
                say("哥布林发明家：投出命中，无事发生");
            }
        }
        // 尼姆：每场交战开始时投 1 颗骰子并消耗；未命中则该场交战投入上限 = 【策略】
        investCap.value = null;
        if (endgame.value && dictator.value.no === 3 && pool.value.length) {
            const die = pool.value[0]!;
            const faces = DIE_FACES[die.color];
            const face = faces[Math.floor(Math.random() * faces.length)] ?? "miss";
            pool.value = pool.value.slice(1);
            spent.value = [...spent.value, { ...die, face: null, used: false }];
            if (face === "miss") {
                investCap.value = strategyRate.value;
                say(`尼姆：投出未命中，本场交战投入上限为 ${investCap.value} 颗`);
            } else {
                say("尼姆：投出命中");
            }
        }
        // 藤壶：若为唯一激活的敌人，执行 3 次「弃置物品 / 属性 -1」
        if (
            endgame.value &&
            dictator.value.no === 1 &&
            aliveCards.value.length === 1 &&
            aliveCards.value[0]?.isDictator
        ) {
            requestAttrLoss("藤壶【特殊】", 1, { allowItem: true, times: 3 });
        }
    }

    /** 危险的飞镖：投掷指定数量的骰子 */
    function throwDarts(count: number) {
        if (!pendingDart.value) return;
        const dice = pool.value.slice(0, Math.max(1, Math.min(count, pool.value.length)));
        if (!dice.length) {
            say("　骰池里没有骰子，无法投掷");
            pendingDart.value = false;
            nextDay();
            return;
        }
        let damage = 0;
        const misses: DieState[] = [];
        for (const die of dice) {
            const faces = DIE_FACES[die.color];
            const face = faces[Math.floor(Math.random() * faces.length)] ?? "miss";
            damage += damageOf(face);
            if (face === "miss") misses.push(die);
        }
        pool.value = pool.value.filter((die) => !dice.includes(die));

        // 未命中可以放进备用计划（只放同色空槽）
        const toBackup: DieState[] = [];
        for (const die of misses) {
            const slot = backup.value.find(
                (item) => item.color === die.color && item.dice.length === 0,
            );
            if (!slot) continue;
            slot.dice = [...slot.dice, { ...die, face: null, used: false }];
            toBackup.push(die);
        }
        const consumed = dice.filter((die) => !toBackup.includes(die));
        spent.value = [
            ...spent.value,
            ...consumed.map((die) => ({ ...die, face: null, used: false })),
        ];

        const diff = 6 - strategyRate.value;
        say(`投入 ${dice.length} 颗骰子，投出 ${damage} 点（需要大于 ${diff}）`);
        if (toBackup.length) say(`${toBackup.length} 颗未命中放入备用计划`);
        if (damage > diff) {
            bonusStrategy.value += 1;
            say(`成功：+1【策略】（现在 ${strategyRate.value}）`);
        } else {
            hp.value -= 1;
            say(`失败：-1【生命】（❤ ${Math.max(0, hp.value)}）`);
            if (hp.value < 1) {
                pendingDart.value = false;
                finish("lose");
                return;
            }
        }
        pendingDart.value = false;
        nextDay();
    }

    /** 侦查莫尔诺遭遇的惩罚：lose = -1 生命，abolish = 废除 1 颗骰子，spend = 消耗 2 颗骰子 */
    function resolveScout(kind: "lose" | "abolish" | "spend") {
        const card = pendingScout.value;
        if (!card) return;
        if (kind === "lose") {
            hp.value -= 1;
            say(`侦查惩罚：-1【生命】（❤ ${Math.max(0, hp.value)}）`);
            if (hp.value < 1) {
                pendingScout.value = null;
                finish("lose");
                return;
            }
        } else if (kind === "abolish") {
            const n = abolishDice(1);
            say(`侦查惩罚：废除 ${n} 颗骰子`);
        } else {
            const n = Math.min(2, pool.value.length);
            const dice = pool.value.slice(0, n);
            pool.value = pool.value.slice(n);
            spent.value = [
                ...spent.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`侦查惩罚：从骰池消耗 ${n} 颗骰子`);
        }
        pendingScout.value = null;
        nextDay();
    }

    /* ---------- 策略阶段 ---------- */
    function toggleInvest(dieId: string) {
        if (phase.value !== "strategy") return;
        if (pendingAttr.value) {
            notify("先结算卡面带来的属性变化");
            return;
        }
        const inPool = pool.value.find((die) => die.id === dieId);
        if (inPool) {
            if (bannedColors.value.includes(inPool.color)) {
                notify(`本场战斗不可投入${COLOR_CN[inPool.color]}色骰子`);
                return;
            }
            // 触手 1：每场交战至多投入 4 颗骰子
            if (tentacleAlive(1) && invested.value.length >= 4) {
                notify("触手 1：每场交战至多投入 4 颗骰子");
                return;
            }
            // 尼姆：投出未命中时投入上限 = 【策略】
            if (investCap.value !== null && invested.value.length >= investCap.value) {
                notify(`本场交战投入上限为 ${investCap.value} 颗`);
                return;
            }
            pool.value = pool.value.filter((die) => die.id !== dieId);
            invested.value = [...invested.value, inPool];
            return;
        }
        const inInvested = invested.value.find((die) => die.id === dieId);
        if (inInvested && !inInvested.used) {
            invested.value = invested.value.filter((die) => die.id !== dieId);
            pool.value = [...pool.value, { ...inInvested, face: null, used: false }];
        }
    }

    /** 掷出激活区里尚未应用的骰子（占用 1 次投掷，走 3D 骰盘） */
    async function rollInvested() {
        if (phase.value !== "strategy") return;
        if (pendingAttr.value) return;
        if (throwsLeft.value <= 0) return;
        const dice = invested.value.filter((die) => !die.used);
        if (!dice.length) {
            notify("激活区里没有可掷的骰子");
            return;
        }
        throwsUsed.value += 1;
        const ids = dice.map((die) => die.id);
        const requests: DiceRollRequest[] = dice.map((die) => ({
            color: die.color,
            value: Math.floor(Math.random() * 6) + 1,
        }));
        const done = await rollDiceTable(requests, (landed) => {
            ids.forEach((id, index) => {
                const die = invested.value.find((item) => item.id === id);
                if (!die) return;
                const face = landed[index] ?? 1;
                die.face = DIE_FACES[die.color][face - 1] ?? "miss";
                die.used = false;
            });
        });
        if (!done) {
            // 骰盘不可用时退回直接出结果
            for (const die of dice) {
                const faces = DIE_FACES[die.color];
                die.face = faces[Math.floor(Math.random() * faces.length)] ?? "miss";
                die.used = false;
            }
        }
        const hits = dice.filter((die) => damageOf(die.face) > 0).length;
        say(`第 ${throwsUsed.value} 次投掷：${hits} 个命中`);
        // 触手 3：每个掷骰环节中废除 1 颗已投掷的骰子
        if (tentacleAlive(3)) {
            const victims = invested.value.filter((die) => !die.used);
            const victim = victims[Math.floor(Math.random() * victims.length)];
            if (victim) {
                invested.value = invested.value.filter((die) => die.id !== victim.id);
                abolished.value = [
                    ...abolished.value,
                    { ...victim, face: null, used: false },
                ];
                say("　触手 3：废除 1 颗已投掷的骰子");
            }
        }
    }

    /** 把一批骰子应用到某张卡上 */
    function applyDice(dieIds: string[], targetUid: string) {
        if (phase.value !== "strategy") return 0;
        if (pendingAttr.value) return 0;
        const target = active.value.find((card) => card.uid === targetUid);
        if (!target) return 0;
        if (target.defeated) {
            notify("这张卡已经被击败了");
            return 0;
        }
        // 藤壶：触手没清完之前命中不可应用于藤壶
        if (target.isDictator && aliveTentacles.value.length) {
            notify("藤壶：先击败所有触手");
            return 0;
        }
        let applied = 0;
        for (const id of dieIds) {
            const die = invested.value.find((item) => item.id === id);
            if (!die || die.used) continue;
            // 触手 8：骰子只能应用于它
            const mustTarget = aliveCards.value.find(
                (card) => card.tentacle && card.no === 8,
            );
            if (mustTarget && target.uid !== mustTarget.uid) {
                notify("触手 8：骰子不可应用于其他敌人");
                break;
            }
            // 触手 7：普通命中不可应用
            if (tentacleAlive(7) && die.face === "hit") {
                notify("触手 7：普通命中不可应用于敌人");
                continue;
            }
            const damage = damageOf(die.face);
            if (damage <= 0) continue;
            die.used = true;
            target.applied += 1;
            if (!target.colors.includes(die.color)) target.colors.push(die.color);
            target.life = Math.max(0, target.life - damage);
            say(`命中 → ${target.name} 受到 ${damage} 点伤害（剩余 ${target.life}）`);
            applied += 1;
            if (target.life <= 0 && !target.defeated) defeat(target);
        }
        return applied;
    }

    /** 击败后立即结算的【即时】奖励：机械可判的自动结算，需要取舍的挂起等玩家选 */
    function applyInstantReward(card: TmbCard) {
        const body = (card.reward ?? "").replace(/^【即时】\s*[:：]?\s*/, "").trim();
        // 「+1【策略】或 +1【恢复】」这类二选一交给玩家
        const statOptions = [...body.matchAll(/\+(\d+)【(策略|恢复)】/g)].map((match) => ({
            key: (match[2] === "策略" ? "strategy" : "recover") as "strategy" | "recover",
            amount: Number(match[1]),
        }));
        if (body.includes("或") && statOptions.length >= 2) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source: card.name,
                    text: body,
                    mode: "stat",
                    options: statOptions,
                },
            ];
            say(`即时奖励（${card.name}）：${body} → 请选择其中一项`);
            return;
        }
        const option = body.split("或")[0]!.trim();
        say(`即时奖励（${card.name}）：${option}`);
        if (option.includes("侦查")) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source: card.name,
                    text: body,
                    mode: "scout",
                },
            ];
            say("　请自行选择侦查哪个牌堆");
            return;
        }
        const heal = option.match(/\+(\d+)【生命】/);
        if (heal) {
            hp.value = Math.min(HP_CAP, hp.value + Number(heal[1]));
            say(`生命 +${heal[1]}（❤ ${hp.value}）`);
            return;
        }
        const strategy = option.match(/\+(\d+)【策略】/);
        if (strategy) {
            bonusStrategy.value += Number(strategy[1]);
            say(`策略 +${strategy[1]}（现在 ${strategyRate.value}）`);
            return;
        }
        const recover = option.match(/\+(\d+)【恢复】/);
        if (recover) {
            bonusRecover.value += Number(recover[1]);
            say(`恢复 +${recover[1]}（现在 ${recoverRate.value}）`);
            return;
        }
        const restore = option.match(/恢复(?:至多)?\s*(\d+)\s*颗骰子/);
        if (restore) {
            const dice = spent.value.slice(0, Number(restore[1]));
            if (!dice.length) {
                say("　消耗区没有骰子可恢复");
                return;
            }
            const ids = new Set(dice.map((die) => die.id));
            spent.value = spent.value.filter((die) => !ids.has(die.id));
            pool.value = [
                ...pool.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`${dice.length} 颗骰子回到骰池`);
            return;
        }
        const abolishBack = option.match(/将\s*(\d+)\s*颗已废除的骰子放回骰池/);
        if (abolishBack) {
            const dice = abolished.value.slice(0, Number(abolishBack[1]));
            if (!dice.length) {
                say("　没有已废除的骰子");
                return;
            }
            const ids = new Set(dice.map((die) => die.id));
            abolished.value = abolished.value.filter((die) => !ids.has(die.id));
            pool.value = [
                ...pool.value,
                ...dice.map((die) => ({ ...die, face: null, used: false })),
            ];
            say(`${dice.length} 颗已废除的骰子回到骰池`);
            return;
        }
        const toBackup = option.match(
            /往备用计划槽放入(?:至多)?\s*(\d+)?\s*颗已(消耗|废除)的骰子/,
        );
        if (toBackup) {
            pendingRewards.value = [
                ...pendingRewards.value,
                {
                    uid: uid("rewardPick"),
                    source: card.name,
                    text: body,
                    mode: "backup",
                    from: toBackup[2] === "消耗" ? "spent" : "abolished",
                    limit: Number(toBackup[1] ?? 1),
                },
            ];
            say("　请自行选择要放入备用计划的骰子");
            return;
        }
        say("　这条即时奖励请按卡面手动结算");
    }

    /** 待选即时奖励：+1 策略 / +1 恢复 二选一 */
    function gainRewardStat(rewardUid: string, key: "strategy" | "recover") {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        const option = reward?.options?.find((item) => item.key === key);
        if (!reward || !option) return;
        if (key === "strategy") bonusStrategy.value += option.amount;
        else bonusRecover.value += option.amount;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        say(
            key === "strategy"
                ? `即时奖励：策略 +${option.amount}（现在 ${strategyRate.value}）`
                : `即时奖励：恢复 +${option.amount}（现在 ${recoverRate.value}）`,
        );
    }

    /** 待选即时奖励：玩家挑好的骰子放进备用计划 */
    function gainRewardBackup(rewardUid: string, dieIds: string[]) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        const fromAbolished = reward.from === "abolished";
        const source = fromAbolished ? abolished.value : spent.value;
        const limit = reward.limit ?? 1;
        const wanted = new Set(dieIds);
        const moved = new Set<string>();
        for (const die of source) {
            if (moved.size >= limit) break;
            if (!wanted.has(die.id)) continue;
            const slot = backup.value.find((entry) => entry.color === die.color);
            if (!slot) continue;
            slot.dice = [...slot.dice, { ...die, face: null, used: false }];
            moved.add(die.id);
        }
        if (!moved.size) {
            notify("选中的骰子没有匹配的备用计划骰槽");
            return;
        }
        if (fromAbolished) abolished.value = abolished.value.filter((die) => !moved.has(die.id));
        else spent.value = spent.value.filter((die) => !moved.has(die.id));
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        say(`即时奖励：${moved.size} 颗骰子放入备用计划（${backupCharged.value}/4）`);
    }

    /** 待选即时奖励：玩家自己选择侦查哪一堆 */
    function scoutReward(rewardUid: string, which: "one" | "five" | "encounter") {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        scout(which);
    }

    /** 放弃一条待选即时奖励 */
    function dropReward(rewardUid: string) {
        const reward = pendingRewards.value.find((item) => item.uid === rewardUid);
        if (!reward) return;
        pendingRewards.value = pendingRewards.value.filter((item) => item.uid !== rewardUid);
        say(`放弃即时奖励：${reward.text}`);
    }

    function defeat(target: TmbCard) {
        target.defeated = true;
        kills.value += 1;
        const rewardNote = target.reward && target.item ? `（物品奖励：${target.reward}）` : "";
        say(`击败 ${target.name}${rewardNote}`);
        if (target.isDictator) {
            say("独裁者倒下，胜利！");
            finish("win");
            return;
        }
        // 【即时】奖励立刻结算，不进库存；【持续】/【一次性】才是物品
        if (target.reward && !target.item) applyInstantReward(target);
    }

    /* ---------- 备用计划 ---------- */
    /** 把激活区里一颗未应用的未命中骰放进对应颜色的骰槽 */
    function chargeBackup(slotIndex: number, dieId: string) {
        const slot = backup.value[slotIndex];
        if (!slot) return;
        const die = invested.value.find((item) => item.id === dieId);
        if (!die || die.used) return;
        if (die.face !== "miss") {
            notify("只有未命中的骰子能放进备用计划");
            return;
        }
        if (die.color !== slot.color) {
            notify(`这个骰槽只能放${COLOR_CN[slot.color]}色骰子`);
            return;
        }
        invested.value = invested.value.filter((item) => item.id !== dieId);
        slot.dice = [...slot.dice, { ...die, face: null, used: false }];
        say(`备用计划：${COLOR_CN[die.color]}骰放入骰槽（${backupCharged.value}/4）`);
        // 邪恶蘑菇：每往备用计划槽放入 1 颗骰子，-1 生命
        if (enemyAlive("邪恶蘑菇")) {
            hp.value -= 1;
            say("　邪恶蘑菇：-1【生命】");
            if (hp.value < 1) finish("lose");
        }
    }

    /** 4 个骰槽都满了，可翻到强化天赋面（每局 1 次） */
    function flipHero() {
        if (!canFlip.value) {
            notify("需要 4 个骰槽都放入骰子才能翻面");
            return;
        }
        for (const slot of backup.value) slot.dice = [];
        enhanced.value = true;
        say(`翻至强化天赋面：策略与恢复各 +1（现在 ${strategyRate.value} / ${recoverRate.value}）`);
        notify("已翻到强化天赋面");
    }

    /** 使用备用计划技能：消耗 1 颗已放入的骰子 */
    function useBackup() {
        const slot = backup.value.find((item) => item.dice.length > 0);
        if (!slot) {
            notify("备用计划里没有骰子");
            return;
        }
        // 达兹特「影袭者」只在激活阶段可用
        if (hero.value.no === 1 && phase.value !== "activate") {
            notify("「影袭者」只能在激活阶段（开战前）使用");
            return;
        }
        slot.dice = slot.dice.slice(1);
        say(`使用备用计划「${hero.value.backup}」：${hero.value.backupText}`);
        // 在场敌人的「使用备用计划」惩罚
        let penalty = 0;
        if (enemyAlive("沼泽呱呱")) penalty += 1;
        if (enemyAlive("巨蝎")) penalty += 2;
        if (tentacleAlive(2)) penalty += 1;
        if (penalty > 0) {
            hp.value -= penalty;
            say(`敌人效果：-${penalty}【生命】（❤ ${Math.max(0, hp.value)}）`);
            if (hp.value < 1) {
                finish("lose");
                return;
            }
        }
        if (hero.value.no === 1) {
            pendingShadow.value = true;
            notify("影袭者：选择「战斗序列 +1」或「敌人 Pt -1」");
            return;
        }
        notify(`按卡面执行：${hero.value.backup}`);
    }

    /** 达兹特「影袭者」：+1 战斗序列 / -1 敌人 Pt，开战时生效 */
    function chooseShadow(mode: "plus" | "minus") {
        if (!pendingShadow.value) return;
        pendingShadow.value = false;
        battlePtMod.value += mode === "plus" ? 1 : -1;
        say(
            mode === "plus"
                ? `影袭者：本次战斗序列 +1 Pt（当前修正 ${battlePtMod.value > 0 ? "+" : ""}${battlePtMod.value}）`
                : `影袭者：本次战斗序列 -1 Pt（当前修正 ${battlePtMod.value > 0 ? "+" : ""}${battlePtMod.value}）`,
        );
    }

    /** 使用背包里的物品：能自动判断的效果自动结算，一次性物品用完弃置 */
    function useItem(itemUid: string) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item || item.kind !== "reward") return;
        const body = item.text;
        say(`使用物品「${item.name}」：${body}`);
        let handled = false;
        const heal = body.match(/\+(\d+)【生命】/);
        if (heal) {
            hp.value = Math.min(HP_CAP, hp.value + Number(heal[1]));
            say(`生命 +${heal[1]}（❤ ${hp.value}）`);
            handled = true;
        }
        if (!handled) {
            const restore = body.match(/恢复(?:至多)?\s*(\d+)\s*颗骰子/);
            if (restore) {
                const dice = spent.value.slice(0, Number(restore[1]));
                if (dice.length) {
                    const ids = new Set(dice.map((die) => die.id));
                    spent.value = spent.value.filter((die) => !ids.has(die.id));
                    pool.value = [
                        ...pool.value,
                        ...dice.map((die) => ({ ...die, face: null, used: false })),
                    ];
                    say(`${dice.length} 颗骰子回到骰池`);
                } else say("　消耗区没有骰子");
                handled = true;
            }
        }
        if (!handled) {
            const toBackup = body.match(
                /往备用计划槽放入(?:至多)?\s*(\d+)?\s*颗已(?:废除或已)?(消耗|废除)的骰子/,
            );
            if (toBackup) {
                const want = Number(toBackup[1] ?? 1);
                const source = toBackup[2] === "消耗" ? spent.value : abolished.value;
                const moved = new Set<string>();
                for (const die of [...source]) {
                    if (moved.size >= want) break;
                    const slot = backup.value.find((entry) => entry.color === die.color);
                    if (!slot) continue;
                    slot.dice = [...slot.dice, { ...die, face: null, used: false }];
                    moved.add(die.id);
                }
                if (moved.size) {
                    if (toBackup[2] === "消耗") {
                        spent.value = spent.value.filter((die) => !moved.has(die.id));
                    } else {
                        abolished.value = abolished.value.filter((die) => !moved.has(die.id));
                    }
                    say(`${moved.size} 颗骰子放入备用计划（${backupCharged.value}/4）`);
                } else say("　没有可放入备用计划的骰子");
                handled = true;
            }
        }
        if (!handled) say("　这条效果请按卡面手动结算");
        if (/【一次性】/.test(body)) {
            inventory.value = inventory.value.filter((entry) => entry.uid !== itemUid);
            say(`「${item.name}」是一次性物品，已弃置`);
        }
    }

    /** 丢弃背包里的物品 */
    function discardItem(itemUid: string) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item) return;
        inventory.value = inventory.value.filter((entry) => entry.uid !== itemUid);
        say(`丢弃「${item.name}」`);
    }

    /** 把已选骰子放到解锁遭遇上，攒够就解锁；骰槽有颜色，只能放同色骰子 */
    function claimUnlock(itemUid: string, dieIds: string[]) {
        const item = inventory.value.find((entry) => entry.uid === itemUid);
        if (!item || item.kind !== "unlock" || item.unlocked) return;
        const need = item.need ?? item.slotColors?.length ?? 3;
        const slots = item.slotColors ?? [];
        // 剩余空槽的颜色（把已放的骰子按顺序冲掉）
        const open = [...slots];
        for (const color of item.placed) {
            const index = open.indexOf(color);
            if (index >= 0) open.splice(index, 1);
        }
        const picked: DieState[] = [];
        for (const id of dieIds) {
            const die = invested.value.find((entry) => entry.id === id);
            if (!die || die.used) continue;
            if (slots.length) {
                const index = open.indexOf(die.color);
                if (index < 0) continue;
                open.splice(index, 1);
            }
            picked.push(die);
            if (item.placed.length + picked.length >= need) break;
        }
        if (!picked.length) {
            notify(
                slots.length
                    ? `这里还缺${open.map((c) => COLOR_CN[c]).join(" / ")}色骰子`
                    : "先在激活区选中若干骰子",
            );
            return;
        }
        invested.value = invested.value.filter((die) => !picked.includes(die));
        spent.value = [...spent.value, ...picked.map((die) => ({ ...die, face: null, used: false }))];
        item.placed = [...item.placed, ...picked.map((die) => die.color)];
        say(`解锁遭遇「${item.name}」：放置 ${item.placed.length}/${need} 颗骰子`);
        if (item.placed.length >= need) {
            item.unlocked = true;
            say(`「${item.name}」已解锁：${item.text}`);
            notify(`解锁成功：${item.name}`);
        }
    }

    /* ---------- 结算 ---------- */
    function toSettlement() {
        if (phase.value !== "strategy" || result.value) return;
        if (pendingAttr.value) return;
        phase.value = "settle";
        settleStep.value = 1;
        runSettlement();
    }

    function damageHero(amount: number, why: string) {
        hp.value -= amount;
        say(`${why}：承受 ${amount} 点伤害（❤ ${Math.max(0, hp.value)}）`);
        if (hp.value < 1) finish("lose");
    }

    function runSettlement() {
        while (phase.value === "settle" && !result.value) {
            const step = settleStep.value;
            if (step === 1) {
                // 首个应用骰子环节结束时的敌人效果
                if (combatNo.value === 1) {
                    if (enemyAlive("怨恨幼崽")) {
                        say("怨恨幼崽：首个应用骰子环节结束");
                        applyAttr("hp", -1);
                        if (result.value) return;
                    }
                    if (enemyAlive("恐狼")) {
                        say("恐狼：首个应用骰子环节结束");
                        applyAttr("hp", -2);
                        if (result.value) return;
                    }
                }
                // 触手 5：所有【深海生物】的【敌人伤害】+1
                const deepSeaBuff = tentacleAlive(5) ? 1 : 0;
                const total = aliveCards.value.reduce(
                    (sum, card) =>
                        sum + card.damage + (deepSeaBuff && card.type === "深海生物" ? 1 : 0),
                    0,
                );
                if (total > 0) damageHero(total, "承受伤害环节");
                else say("承受伤害环节：没有未击败的卡");
                if (result.value) return;
                // 触手 4：承受伤害环节后被击败
                for (const card of aliveCards.value.filter(
                    (item) => item.tentacle && item.no === 4,
                )) {
                    card.life = 0;
                    defeat(card);
                    say("　触手 4：承受伤害环节后被击败");
                }
                if (result.value) return;
                // 辛德：每个应用骰子的环节结束时，任意一种属性 -2
                if (endgame.value && dictator.value.no === 2) {
                    settleStep.value = 2;
                    requestAttrLoss("辛德", 2);
                    return;
                }
                settleStep.value = 2;
                continue;
            }
            if (step === 2) {
                const followups = active.value.filter((card) => card.effect?.includes("【后续】"));
                for (const card of followups) say(`后续效果 · ${card.name}：${card.effect}`);
                if (!followups.length) say("后续效果：无");
                settleStep.value = 3;
                continue;
            }
            if (step === 3) {
                // 和大恶棍说拜拜：废除应用于目标的暴击
                if (noCritTargetUid.value) {
                    const target = active.value.find((card) => card.uid === noCritTargetUid.value);
                    const quota = target?.applied ?? 0;
                    if (quota > 0) {
                        const victims = invested.value
                            .filter((die) => die.face === "crit")
                            .slice(0, quota);
                        if (victims.length) {
                            invested.value = invested.value.filter((die) => !victims.includes(die));
                            abolished.value = [
                                ...abolished.value,
                                ...victims.map((die) => ({ ...die, face: null, used: false })),
                            ];
                            say(
                                `　和大恶棍说拜拜：废除应用于「${target?.name}」的 ${victims.length} 个暴击`,
                            );
                        }
                    }
                    noCritTargetUid.value = null;
                }
                spent.value = [
                    ...spent.value,
                    ...invested.value.map((die) => ({ ...die, used: false })),
                ];
                say(`消耗 ${invested.value.length} 颗骰子`);
                invested.value = [];
                if (!spent.value.length || recoverRate.value <= 0) {
                    settleStep.value = 5;
                    continue;
                }
                recoveredThisStep.value = 0;
                settleStep.value = 4;
                say(`恢复环节：点击消耗区的骰子恢复，至多 ${recoverRate.value} 颗`);
                return;
            }
            if (step === 4) {
                settleStep.value = 5;
                continue;
            }
            if (step === 5) {
                // 只有物品奖励（【持续】/【一次性】）才进库存；【即时】奖励在击败时已经结算
                for (const card of active.value.filter((c) => c.defeated && c.reward && c.item)) {
                    inventory.value = [
                        ...inventory.value,
                        {
                            uid: uid("reward"),
                            kind: "reward",
                            name: card.name,
                            text: card.reward!,
                            placed: [],
                        },
                    ];
                    say(`收下物品奖励：${card.reward}`);
                }
                settleStep.value = 6;
                continue;
            }
            // 第 6 步：清理
            const defeated = active.value.filter((card) => card.defeated && !card.isDictator);
            // 交战结束时的敌人效果
            const firstCombatOver = combatNo.value === 1;
            if (firstCombatOver) {
                for (const name of ["幼龙", "迷你龙"]) {
                    if (!enemyAlive(name)) continue;
                    say(`${name}：首场交战结束`);
                    applyAttr("strategy", -1);
                }
            }
            const lieutenant = defeated.find((card) => card.name === "狗头人中尉");
            if (
                lieutenant &&
                aliveCards.value.some((card) => card.uid !== lieutenant.uid && !card.defeated)
            ) {
                say("狗头人中尉：已击败它但战斗未结束");
                applyAttr("hp", -1);
                if (result.value) return;
            }
            active.value = active.value.filter((card) => !card.defeated || card.isDictator);
            if (defeated.length) say(`清理：弃置 ${defeated.length} 张已被击败的敌人`);

            if (endgame.value) {
                if (aliveCards.value.length) {
                    combatNo.value += 1;
                    settleStep.value = 1;
                    startStrategy();
                }
                return;
            }
            if (!aliveCards.value.length) {
                restPending.value = true;
                bannedColors.value = [];
                banFirstCombat.value = false;
                phase.value = "activate";
                say("所有敌人已被击败：请选择休息或侦查（本场战斗结束）");
                return;
            }
            combatNo.value += 1;
            settleStep.value = 1;
            startStrategy();
            return;
        }
    }

    function recoverPick(dieId: string) {
        if (phase.value !== "settle" || settleStep.value !== 4) return;
        if (recoveredThisStep.value >= recoverRate.value) return;
        const die = spent.value.find((item) => item.id === dieId);
        if (!die) return;
        spent.value = spent.value.filter((item) => item.id !== dieId);
        pool.value = [...pool.value, { ...die, face: null, used: false }];
        recoveredThisStep.value += 1;
        say(
            `恢复 1 颗${COLOR_CN[die.color]}骰（${recoveredThisStep.value}/${recoverRate.value}）`,
        );
        // 恢复值已用满，或消耗区已空，都自动继续
        if (
            recoveredThisStep.value >= recoverRate.value ||
            !spent.value.length
        ) {
            settleStep.value = 5;
            runSettlement();
        }
    }

    function settleNext() {
        if (phase.value !== "settle" || result.value) return;
        if (settleStep.value === 4) {
            settleStep.value = 5;
            runSettlement();
        }
    }

    /* ---------- 休息 / 侦查 / 下一天 ---------- */
    function rest() {
        if (!restPending.value) return;
        const before = hp.value;
        hp.value = Math.min(HP_CAP, hp.value + 1);
        say(`休息：生命 ${before} → ${hp.value}`);
        nextDay();
    }

    function scout(which: "one" | "five" | "encounter") {
        if (!restPending.value) return;
        if (which === "one") {
            const card = one.value.shift();
            if (!card) {
                notify("1Pt 牌堆已经空了");
                return;
            }
            say(`侦查：弃置 1Pt 堆顶部「${card.name}」`);
            const moved = five.value.shift() ?? null;
            if (moved) {
                one.value.unshift(moved);
                say(`把 5Pt 堆顶部「${moved.name}」移过来补位`);
            }
        } else if (which === "five") {
            const card = five.value.shift();
            if (!card) {
                notify("5Pt 牌堆已经空了");
                return;
            }
            say(`侦查：弃置 5Pt 堆顶部「${card.name}」`);
            const moved = one.value.shift() ?? null;
            if (moved) {
                five.value.unshift(moved);
                say(`把 1Pt 堆顶部「${moved.name}」移过来补位`);
            }
        } else {
            const card = encounters.value.shift();
            if (!card) {
                notify("遭遇牌堆已经空了");
                return;
            }
            say(`侦查：弃置遭遇堆顶部「${card.name}」`);
            lastEncounter.value = card;
            // 侦查莫尔诺遭遇要结算惩罚；小型观测镜 / 时间领主可以免疫
            const immune =
                unlockCards.value.some((item) => item.no === 12 && item.unlocked) ||
                (enhanced.value && hero.value.no === 2);
            if (card.kind === "morno" && card.scoutPenalty && !immune) {
                pendingScout.value = card;
                notify("侦查惩罚：先选择如何支付");
                return;
            }
            if (card.kind === "morno" && card.scoutPenalty) {
                say("　小型观测镜 / 时间领主：忽略莫尔诺遭遇的侦查惩罚");
            }
        }
        nextDay();
    }

    function nextDay() {
        if (result.value) return;
        restPending.value = false;
        bannedColors.value = [];
        banFirstCombat.value = false;
        pendingEncounter.value = null;
        pendingScout.value = null;
        pendingDart.value = false;
        pendingAttr.value = null;
        investCap.value = null;
        lastEncounter.value = null;
        day.value += 1;
        settleStep.value = 1;
        battleTarget.value = 0;
        combatNo.value = 0;
        active.value = [];
        throwsUsed.value = 0;
        phase.value = "activate";
        say(
            `第 ${day.value} 天：请选择遭遇或战斗${endgameDue.value ? "（已达独裁者最小天数，必须开战）" : ""}`,
        );
    }

    function finish(outcome: "win" | "lose") {
        if (result.value) return;
        result.value = outcome;
        phase.value = "over";
        say(outcome === "win" ? "击败独裁者，胜利！" : "❤ 低于 1，失败");
        clearSave();
        useTmbRecord().add({
            time: Date.now(),
            hero: hero.value.name,
            dictator: dictator.value.name,
            days: day.value,
            kills: kills.value,
            win: outcome === "win",
            dictatorEncounters: dictatorEncounters.value,
        });
    }

    return {
        heroNo,
        dictatorNo,
        hero,
        dictator,
        enhanced,
        strategyRate,
        recoverRate,
        inventoryCap,
        day,
        hp,
        phase,
        settleStep,
        throwsUsed,
        throwsLeft,
        recoveredThisStep,
        endgame,
        battleTarget,
        combatNo,
        restPending,
        bannedColors,
        pendingEncounter,
        lastEncounter,
        one,
        five,
        encounters,
        active,
        pool,
        invested,
        spent,
        abolished,
        inventory,
        backup,
        kills,
        dictatorEncounters,
        log,
        result,
        notice,
        aliveCards,
        pileTops,
        endgameDue,
        backupCharged,
        canFlip,
        unlockCards,
        rewards,
        aliveTentacles,
        pendingScout,
        pendingDart,
        pendingAttr,
        investCap,
        pendingShadow,
        battlePtMod,
        pendingRewards,
        bonusStrategy,
        bonusRecover,
        savedInfo,
        newGame,
        drawEncounter,
        chooseMorno,
        startBattle,
        toggleInvest,
        rollInvested,
        applyDice,
        chargeBackup,
        flipHero,
        useBackup,
        useItem,
        discardItem,
        chooseShadow,
        gainRewardStat,
        gainRewardBackup,
        scoutReward,
        dropReward,
        claimUnlock,
        toSettlement,
        recoverPick,
        settleNext,
        rest,
        scout,
        nextDay,
        resolveScout,
        throwDarts,
        chooseAttrLoss,
        chooseItemLoss,
        refreshSave,
        resumeGame,
        clearSave,
    };
});

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useTmbGame, import.meta.hot));
}
