import { computed, markRaw, ref, shallowRef, watch } from "vue";
import { acceptHMRUpdate, defineStore } from "pinia";
import { randint, shuffle } from "@/utils/utils";
import {
    BOSSES,
    CONSTELLATIONS,
    ENVIRONMENTS, FOLLOWERS,
    HEROES,
    ITEM_CATALOG,
    ITEMS,
    SKILLS,
    S5_CLASSES,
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
    type DungeonDef,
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
    forcedRerollSix,
    type AttackPlan,
    type RerollOffer,
    buildEnemyDeck,
    buildDungeonDeck,
    buildDungeonDeck2,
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
    setEngineRng,
    weaknessTally,
    weaponDamage,
} from "./engine";
import {
    EMPTY_GEAR,
    type CombatState,
    type GearSlots,
    type IronHelmAction,
    type IronHelmReplayV2,
    type LogEntry,
    type Phase,
    type RecordItem,
} from "./types";
import { mulberry32, randomSeed } from "./rng";
import { useIronHelmRecord } from "../data/record";
import { EXPANSIONS, HERO_PACKS, findExpansion } from "../data/expansions";
import type { ExpansionDef } from "../data/expansions";
import { BURDENS, findBurden } from "../data/cards";
import {
    closeDiceTable,
    diceRolling,
    diceSettled,
    dismissDiceTable,
    rollDiceTable,
    type DieKind,
} from "./diceTable";
import { waitDiceTableIdle, type DiceTableView } from "@/utils/diceTableIdle";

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
    /** 头骨（战利品传说）：每层一次重掷全部攻击骰 */
    skullReroll: number;
    /** 疾行（余烬王座）：每层一次规避任意地下城卡 */
    dash: number;
    /** 水壶：每层一次饮用回血 */
    waterskin: number;
    /** 格拉斯戈之刺：每层一次先射一箭 */
    sting: number;
    /** 疾行靴：每层一次遭遇战抢先手 */
    boots: number;
    /** 汲取之盾：每层一次完全格挡初始伤害并回血 */
    drainShield: number;
    /** 邪教徒斗篷：每层一次避开基础生命 ≤5 的敌人 */
    cloak: number;
    /** 本层已经结算过的地牢卡张数（判断「本层首张」） */
    resolved: number;
    /** 相位移动：每层一次 */
    phaseShift: number;
    /** 狂怒拳：每层一次 */
    rageFist: number;
    /** 迅不可视：每层一次移除一张 1 眼剧情卡 */
    blur: number;
    /** 黑暗技艺：每层一次转换药剂 */
    darkArts: number;
    /** 野兽歌词：每层一次避开一场战斗 */
    blindSong: number;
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
    skullReroll: 0,
    dash: 0,
    waterskin: 0,
    sting: 0,
    boots: 0,
    drainShield: 0,
    cloak: 0,
    resolved: 0,
    phaseShift: 0,
    rageFist: 0,
    blur: 0,
    darkArts: 0,
    blindSong: 0,
});

/** 同行随从的当前状态：士气与「可恢复上限」（玛蒂尔达的士气损失会一并扣上限） */
export interface FollowerState {
    id: string;
    morale: number;
    cap: number;
}

/** 一帧回放画面所需的完整局面（captureState 的结构化克隆） */
export interface IronHelmState {
    phase: Phase;
    heroId: string | null;
    expansions: string[];
    burden: string | null;
    life: number;
    maxLife: number;
    energy: number;
    maxEnergy: number;
    rations: number;
    gold: number;
    poison: number;
    morality: number;
    blessings: BlessingKind[];
    level: number;
    turn: number;
    totalTurns: number;
    gear: GearSlots;
    backpack: string[];
    /** 腰包（F1）：始终装备，不占装备槽，无法使用/丢弃/出售 */
    fannyPack?: string | null;
    skills: string[];
    graveyard: string[];
    eyes: number;
    log: LogEntry[];
    enemyDeck: string[];
    lootDeck: string[];
    potionDeck: string[];
    storyDeck: string[];
    dungeonDeck: string[];
    dungeonDeck2?: string[];
    dungeonDiscard: string[];
    drawPair: { a: string; b: string } | null;
    picked: "a" | "b" | null;
    seen: ("a" | "b")[];
    revealed: { id: string; order: 1 | 2 } | null;
    peekAll: boolean;
    combat: CombatState | null;
    story: { id: string; picked: number | null; extra: number } | null;
    interact: { kind: "camp" | "merchant" | "altar"; shop: ShopLot[] } | null;
    pendingBoss: boolean;
    divine: { opened: BlessingKind[]; done: boolean } | null;
    setupCart: Record<string, number>;
    shopCart: Record<string, number>;
    perLevel: PerLevelState;
    enemyPick: { a: string; b: string; kind: "ambush" | "skirmish"; order: 1 | 2 } | null;
    environment: string | null;
    envDeck: string[];
    relicDeck: string[];
    relicMode: boolean;
    followers: FollowerState[];
    storyPick: { a: string; b: string } | null;
    pendingAttack: { plan: AttackPlan; values: number[]; use: number } | null;
    rerollAsk: RerollOffer | null;
    /** 莫特巴尔之球：正在查看的牌堆顶敌人 */
    enemyPeek: string | null;
    /** 命运硬币：抽剧情卡前询问是否弃掉硬币改为抽 2 选 1 */
    coinAsk: boolean;
    /** 险峻陡坡：等待玩家决定是否再攀一次 */
    climbAsk: boolean;
    /** 鞭子：本掷出现对子，可立即再攻击一次 */
    extraStrike: boolean;
    /** 幸运药水：敌方攻击即将命中，等待玩家决定是否弃药水重掷敌方骰子 */
    luckyAsk: { step: "initial" | "counter"; values: number[] } | null;
    /** 先知之刃：击败敌人后查看的敌人牌堆顶（不抽走） */
    seersPeek: string | null;
    /** 魔镜：永久增加的最大负重 */
    carryBonus: number;
}

export interface IronHelmReplayFrame {
    label: string;
    state: IronHelmState;
    /** 该步中掷出的骰子（kind + 点数）；回放时据此重新展示 3D 骰盘 */
    rolls?: { kind: DieKind; values: number[] }[];
}

/** 一项属性变化：生命 / 能量 / 口粮 / 金币 / 毒素 / 道德 / 负重 */
export interface IronHelmStatChange {
    key: string;
    label: string;
    from: number;
    to: number;
    /** 数值上升是否算有益（用于通知配色：绿色 / 黄色 / 蓝色） */
    goodWhenUp: boolean;
}

/** 一次属性变化通知（同一时刻的多项变化合并成 1 条） */
export interface IronHelmStatNotice {
    id: number;
    changes: IronHelmStatChange[];
    tone: "good" | "bad" | "info";
}

export const useIronHelmGame = defineStore("ironHelmGame", () => {
    /* ------------------------------------------------------------ 基础状态 */
    const phase = ref<Phase>("setup");
    const heroId = ref<string | null>(null);
    const life = ref(0);
    /** 英雄卡面上的基础最大生命（另有「生命胶囊」等加成时由 maxLife 计算） */
    const baseMaxLife = ref(0);
    const maxEnergy = ref(0);
    const energy = ref(0);
    const rations = ref(0);
    const gold = ref(0);
    const poison = ref(0);
    /** 基础道德值（另有「纪念品」等加成时由 morality 计算） */
    const baseMorality = ref(0);
    const blessings = ref<BlessingKind[]>([]);
    /** 倈儒扩展：选中的星座与初始装备 */
    const constellationId = ref<string | null>(null);
    const constellationItemId = ref<string | null>(null);
    /** 倈儒扩展：职业（种族卡翻面）与初始技能 */
    const creationClassId = ref<string | null>(null);
    const creationSkillId = ref<string | null>(null);
    /** 失忆症：本层被翻面（无法使用）的技能 */
    const blindedSkill = ref<string | null>(null);
    /** 淘金热：击败敌人只给金币，不给战利品 */
    const goldRush = ref(false);
    /** 魅魔莉姆的好感度与「已挡下一次致命一击」 */
    const rimHearts = ref(0);
    const rimUsed = ref(false);
    /** 职业提供的负重上限（覆盖英雄卡数值） */
    const classEncumbrance = ref<number | null>(null);
    /** 当前正在结算的地下城卡（供战斗分支读取层数加值等参数） */
    const activeDungeonDef = ref<DungeonDef | null>(null);
    const level = ref(1);
    const turn = ref(1);
    const totalTurns = ref(0);
    const gear = ref<GearSlots>({ ...EMPTY_GEAR });
    const backpack = ref<string[]>([]);
    const skills = ref<string[]>([]);
    /** 技能当前是否可用（失忆症：被翻面的技能本层无法使用） */
    const isSkillActive = (id: string) =>
        skills.value.includes(id) && blindedSkill.value !== id;
    const graveyard = ref<string[]>([]);
    const eyes = ref(0);
    const log = ref<LogEntry[]>([]);

    /* ------------------------------------------------------------ 牌堆 */
    const enemyDeck = ref<string[]>([]);
    const lootDeck = ref<string[]>([]);
    const potionDeck = ref<string[]>([]);
    const storyDeck = ref<string[]>([]);
    const dungeonDeck = ref<string[]>([]);
    /** 地下城牌组 #2（哀嚎深渊）：主牌堆用完后接续使用 */
    const dungeonDeck2 = ref<string[]>([]);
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
    /** 莫特巴尔之球（焦黑深窟）：查看敌人牌堆顶（不抽走） */
    const enemyPeek = ref<string | null>(null);
    /** 命运硬币（战利品传说）：抽剧情卡前询问是否弃掉硬币改为抽 2 选 1 */
    const coinAsk = ref(false);
    /** 险峻陡坡（玛莉西亚的藏身处）：攀爬中，等待玩家决定是否继续 */
    const climbAsk = ref(false);
    /** 鞭子：掷出对子后可立即再攻击一次 */
    const extraStrike = ref(false);
    /** 幸运药水：敌方攻击掷完、即将命中时询问是否重掷敌方骰子 */
    const luckyAsk = ref<{ step: "initial" | "counter"; values: number[] } | null>(null);
    /** 先知之刃：击败敌人后查看的敌人牌堆顶（不抽走） */
    const seersPeek = ref<string | null>(null);
    /** 魔镜：永久增加的最大负重 */
    const carryBonus = ref(0);
    const startedAt = ref(0);

    let logId = 0;

    /* ------------------------------------------------------------ 回放状态 */
    const seed = ref(0);
    const actions = ref<IronHelmAction[]>([]);
    const rollLog = ref<number[][]>([]);
    const replayMode = ref(false);
    const replayFrames = shallowRef<IronHelmReplayFrame[]>([]);
    const replayIndex = ref(0);
    const lastRecord = shallowRef<RecordItem | null>(null);
    let rng: () => number = Math.random;
    let rngCore: () => number = Math.random;
    let rngStep = 0;
    let applyingReplay = false;
    let replayValid = true;
    let replayRollQueue: number[][] = [];
    /** 正在重建的那一帧里掷出的骰子（类型 + 点数），供回放时重放 3D 骰盘 */
    let replayFrameRolls: { kind: DieKind; values: number[] }[] = [];
    /** 回放切帧令牌：每次切帧 / 退出回放自增，作废尚未完成的「先播骰盘、后改局面」流程 */
    let replayRollToken = 0;
    /** 铁盔骰盘视图：回放切帧时用来等待 / 收起仍在展示的骰盘 */
    const replayDiceView: DiceTableView = {
        rolling: diceRolling,
        settled: diceSettled,
        close: closeDiceTable,
    };

    /** 作废进行中的回放掷骰流程并收起骰盘（退出回放 / 复位 / 读档时用） */
    function cancelReplayRolls() {
        replayRollToken += 1;
        dismissDiceTable();
    }

    const rawActions: Record<string, (...args: never[]) => unknown> = {};
    const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

    /** 用种子初始化的 rng；rngStep 记录已消耗次数，供存档续玩时恢复进度 */
    function makeSeededRng(s: number) {
        seed.value = s;
        rngCore = mulberry32(s);
        rngStep = 0;
        rng = () => {
            rngStep += 1;
            return rngCore();
        };
        setEngineRng(rng);
    }

    const hero = computed(() => (heroId.value ? findHero(heroId.value) : null));
    /** 倈儒扩展：当前星座 */
    const constellation = computed(
        () => CONSTELLATIONS.find((item) => item.id === constellationId.value) ?? null,
    );
    /** 熟练度：选了星座就按星座的熟练度，否则按英雄卡 */
    const heroSpecialty = computed(
        () => constellation.value?.specialty ?? hero.value?.specialty ?? "mind",
    );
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

    /** 倈儒扩展：选择星座与初始装备（选人页创建角色时使用） */
    function chooseConstellation(id: string, itemId: string | null) {
        const found = CONSTELLATIONS.find((item) => item.id === id);
        if (!found) return;
        constellationId.value = found.id;
        constellationItemId.value =
            itemId && found.items.some((item) => item.id === itemId) ? itemId : null;
    }

    /** 星座初始装备选项包含的实际装备 id（金币选项为空） */
    function constellationChoiceItems(choice: {
        id: string;
        itemIds?: string[];
    } | null): string[] {
        if (!choice) return [];
        if (choice.itemIds) return choice.itemIds;
        return choice.id.startsWith("gold:") ? [] : [choice.id];
    }

    /** 星座初始装备选项的金币数 */
    function constellationChoiceGold(choice: {
        id: string;
        gold?: number;
    } | null): number {
        if (!choice) return 0;
        return choice.gold ?? (choice.id.startsWith("gold:") ? Number(choice.id.slice(5)) || 0 : 0);
    }

    /** 倈儒扩展：选择职业（种族卡翻面）与初始技能 */
    function chooseClass(id: string) {
        const found = S5_CLASSES.find((item) => item.id === id);
        if (!found) return;
        creationClassId.value = found.id;
        creationSkillId.value = found.skills.includes(creationSkillId.value ?? "")
            ? creationSkillId.value
            : null;
    }

    function chooseCreationSkill(id: string) {
        const cls = S5_CLASSES.find((item) => item.id === creationClassId.value);
        if (!cls) return;
        creationSkillId.value = cls.skills.includes(id) ? id : null;
    }

    function clearConstellation() {
        constellationId.value = null;
        constellationItemId.value = null;
    }

    function togglePendingExpansion(id: string) {
        const list = pendingExpansions.value;
        pendingExpansions.value = list.includes(id)
            ? list.filter((entry) => entry !== id)
            : [...list, id];
    }
    const finished = computed(() => phase.value === "over");
    const defeatedEnemies = computed(() => graveyard.value.map((id) => findEnemy(id)!));
    /** 腰包（F1）：始终装备，不占任何装备槽 */
    const fannyPack = ref<string | null>(null);
    const FANNY_PACK_ID = "f1-item-fanny-pack";
    /** 默认放入腰包的背包下标：当前负重最大的 3 件物品 */
    const fannyPackedIndices = computed<number[]>(() => {
        if (!fannyPack.value) return [];
        return backpack.value
            .map((id, index) => ({ id, index, weight: findItem(id)?.weight ?? 0 }))
            .filter((entry) => entry.weight > 0 && entry.id !== FANNY_PACK_ID)
            .sort((a, b) => b.weight - a.weight || a.index - b.index)
            .slice(0, 3)
            .map((entry) => entry.index);
    });
    const fannyPackedIds = computed<Set<string>>(
        () =>
            new Set(
                fannyPackedIndices.value
                    .map((index) => backpack.value[index])
                    .filter((id): id is string => Boolean(id)),
            ),
    );
    const allItems = computed(() => [
        ...gearItems(gear.value).map((item) => item.id),
        ...backpack.value,
        ...(fannyPack.value ? [fannyPack.value] : []),
    ]);
    /** 腰包（F1）：背包里最多 3 张牌不计负重 */
    const freeWeightCount = computed(() =>
        [...new Set(allItems.value)].reduce(
            (max, itemId) => Math.max(max, findItem(itemId)?.freeItemWeight ?? 0),
            0,
        ),
    );
    const weight = computed(() => {
        const noPotion = allItems.value.includes("a2-item-alchemy-pouch");
        const weigh = (item: ItemDef | null) =>
            !item ? 0 : noPotion && item.kind === "potion" ? 0 : item.weight;
        const gearWeight = gearItems(gear.value).reduce((sum, item) => sum + weigh(item), 0);
        const bagWeights = backpack.value.map((id) => weigh(findItem(id)));
        if (fannyPack.value) {
            const packed = new Set(fannyPackedIndices.value);
            return gearWeight + bagWeights.reduce(
                (sum, value, index) => sum + (packed.has(index) ? 0 : value),
                0,
            );
        }
        let bagWeight = bagWeights.reduce((sum, value) => sum + value, 0);
        const free = freeWeightCount.value;
        if (free > 0 && bagWeight > 0) {
            const waived = bagWeights
                .filter((value) => value > 0)
                .sort((a, b) => b - a)
                .slice(0, free)
                .reduce((sum, value) => sum + value, 0);
            bagWeight = Math.max(0, bagWeight - waived);
        }
        return gearWeight + bagWeight;
    });
    const encumbrance = computed(() => {
        const bonus = [...new Set(allItems.value)].reduce(
            (sum, id) => sum + (findItem(id)?.encumbranceBonus ?? 0),
            0,
        );
        return (
            (classEncumbrance.value ?? hero.value?.encumbrance ?? 0) +
            bonus -
            (burdenDef.value?.effect === "weakness" ? 2 : 0) +
            // 亚克：最大负重 +4
            (hasFollower("s4-follower-yark") ? 4 : 0) +
            // 魔镜（F1）：永久最大负重 +1
            carryBonus.value
        );
    });
    /** 有效最大生命：生命胶囊（F1）在物品栏中时额外 +2 */
    const capsuleBonus = computed(() =>
        allItems.value.includes("f1-item-life-capsule") ? 2 : 0,
    );
    const maxLife = computed(() => baseMaxLife.value + capsuleBonus.value);
    /** 有效道德值：纪念品（F1）在物品栏中时额外 +2 */
    const souvenirBonus = computed(() =>
        allItems.value.includes("f1-item-souvenir") ? 2 : 0,
    );
    const morality = computed(() => baseMorality.value + souvenirBonus.value);
    const overweight = computed(() => weight.value > encumbrance.value);
    const weapon = computed(() => mainWeapon(gear.value));
    const poisonDeadly = computed(() => poison.value > 0 && poison.value >= life.value);
    const bossPreview = computed(() => (pendingBoss.value || eyes.value >= EYES_TO_BOSS ? pickBoss(graveyard.value) : null));
    const tally = computed(() => weaknessTally(graveyard.value));

    /* ------------------------------------------------ 属性变化通知 / 新获得物品特写 */

    interface StatValues {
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
    }

    const currentStats = computed<StatValues>(() => ({
        life: life.value,
        maxLife: maxLife.value,
        energy: energy.value,
        maxEnergy: maxEnergy.value,
        rations: rations.value,
        gold: gold.value,
        poison: poison.value,
        morality: morality.value,
        weight: weight.value,
        encumbrance: encumbrance.value,
    }));

    const STAT_META: { key: keyof StatValues; label: string; goodWhenUp: boolean }[] = [
        { key: "life", label: "生命", goodWhenUp: true },
        { key: "maxLife", label: "最大生命", goodWhenUp: true },
        { key: "energy", label: "能量", goodWhenUp: true },
        { key: "maxEnergy", label: "最大能量", goodWhenUp: true },
        { key: "rations", label: "口粮", goodWhenUp: true },
        { key: "gold", label: "金币", goodWhenUp: true },
        { key: "poison", label: "毒素", goodWhenUp: false },
        { key: "morality", label: "道德", goodWhenUp: true },
        { key: "weight", label: "负重", goodWhenUp: false },
        { key: "encumbrance", label: "负重上限", goodWhenUp: true },
    ];

    /** 上一次已对齐的属性快照：开局 / 读档 / 回放跳帧后重置，避免误报 */
    let statBaseline: StatValues | null = null;
    let statNoticeSeq = 0;
    /** 最近一次属性变化通知（界面 watch id 弹出 Notification） */
    const statNotice = ref<IronHelmStatNotice | null>(null);

    function syncStatBaseline() {
        statBaseline = { ...currentStats.value };
    }

    /** 「获得新物品」特写队列：按获得顺序依次展示 */
    const gainedShowcase = ref<string[]>([]);
    const showcaseItemId = computed(() => gainedShowcase.value[0] ?? null);

    function announceGain(id: string) {
        if (replayMode.value || applyingReplay) return;
        if (phase.value === "setup" || phase.value === "over") return;
        if (!heroId.value || !findItem(id)) return;
        gainedShowcase.value = [...gainedShowcase.value, id];
    }

    /** 关闭当前这张物品特写，队列里还有就接着展示下一张 */
    function dismissShowcase() {
        if (!gainedShowcase.value.length) return;
        gainedShowcase.value = gainedShowcase.value.slice(1);
    }

    watch(currentStats, (next) => {
        const prev = statBaseline;
        statBaseline = { ...next };
        if (!prev) return;
        if (!heroId.value || phase.value === "setup" || phase.value === "over") return;
        if (replayMode.value || applyingReplay) return;
        const changes: IronHelmStatChange[] = [];
        for (const meta of STAT_META) {
            const from = prev[meta.key];
            const to = next[meta.key];
            if (from === to) continue;
            changes.push({
                key: meta.key,
                label: meta.label,
                from,
                to,
                goodWhenUp: meta.goodWhenUp,
            });
        }
        if (!changes.length) return;
        const good = changes.filter((c) => (c.to > c.from) === c.goodWhenUp).length;
        const tone: IronHelmStatNotice["tone"] =
            good === changes.length ? "good" : good === 0 ? "bad" : "info";
        statNotice.value = { id: ++statNoticeSeq, changes, tone };
    });

    /** 生命汲取（玛莉西亚的藏身处）：整局无法获得祝福标记 */
    function blessingBlocked(reason: string) {
        if (isSkillActive("s5-liuru-skill-dark-arts")) {
            pushLog(`黑暗技艺：无法获得祝福标记（${reason}）`, "bad");
            return true;
        }
        if (!hasSkill(skills.value, "a6-skill-life-drain")) return false;
        pushLog(`生命汲取：无法获得祝福标记（${reason}）`, "bad");
        return true;
    }
    /** 乌鸦法杖：即将获得中毒时改为失去等量生命；其余情况照常中毒 */
    function gainPoison(count: number, reason = "") {
        if (count <= 0) return;
        const prefix = reason ? `${reason}：` : "";
        // 毒血（倈儒扩展）：免疫中毒，中毒标记视为额外生命
        if (isSkillActive("s5-liuru-skill-poison-blood")) {
            const before = life.value;
            life.value += count;
            pushLog(`${prefix}毒血：中毒化为额外生命 +${life.value - before}`, "good");
            return;
        }
        if (allItems.value.includes("a6-item-raven-staff")) {
            life.value = Math.max(0, life.value - count);
            pushLog(
                `${prefix}乌鸦法杖把 ${count} 层中毒改为失去 ${count} 点生命（剩余 ${life.value}）`,
                "hurt",
            );
            checkDeath();
            return;
        }
        poison.value += count;
        pushLog(`${prefix}中毒 +${count}（共 ${poison.value} 层）`, "bad");
    }

    function pushLog(text: string, tone: LogEntry["tone"] = "info") {
        log.value.push({ id: logId++, turn: turn.value, level: level.value, tone, text });
        if (log.value.length > 240) log.value.splice(0, log.value.length - 240);
    }

    /* ------------------------------------------------------------ 牌堆操作 */

    function drawFrom(pile: string[], discard: string[] = []): string | null {
        if (!pile.length && discard.length) {
            pile.push(...shuffle(discard.splice(0, discard.length), rng));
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
            const index = randint(0, relicDeck.value.length - 1, rng);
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
        if (blessingBlocked(reason)) return;
        const kinds: BlessingKind[] = ["life", "energy", "cure"];
        for (let i = 0; i < count; i += 1) blessings.value.push(kinds[randint(1, 3, rng) - 1]!);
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
        const picked = pool[randint(0, pool.length - 1, rng)]!;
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
        // 失忆症：每层开始重新翻掉一项技能
        if (blindedSkill.value !== null && skills.value.length) {
            const picked = skills.value[randint(0, skills.value.length - 1, rng)]!;
            blindedSkill.value = picked;
            pushLog(
                `失忆症：这一层你无法使用「${findSkill(picked)?.name ?? picked}」`,
                "bad",
            );
        }
        if (!expansions.value.includes("s3-realms-ruins")) return;
        if (!envDeck.value.length) envDeck.value = buildEnvironmentDeck(expansions.value, rng);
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
        if (!expansions.value.includes("s4-troll-tavern") && !expansions.value.includes("s5-liuru"))
            return;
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

    function newGame(id: string, fixedSeed?: number) {
        const def = findHero(id);
        if (!def) return;
        if (applyingReplay) {
            if (fixedSeed !== undefined) makeSeededRng(fixedSeed);
        } else {
            actions.value = [];
            rollLog.value = [];
            lastRecord.value = null;
            replayFrames.value = [];
            replayIndex.value = 0;
            replayValid = true;
            makeSeededRng(fixedSeed ?? randomSeed());
        }
        // 英雄若属于某个扩展包，自动启用该包（其余按选人页勾选叠加）
        const owner = HERO_PACKS[id];
        const packs = [...new Set([...(owner ? [owner] : []), ...pendingExpansions.value])];
        expansions.value = packs;
        pendingExpansions.value = packs;
        heroId.value = id;
        life.value = def.life;
        baseMaxLife.value = def.life;
        energy.value = def.energy;
        maxEnergy.value = def.energy;
        rations.value = def.rations;
        gold.value = def.wealth;
        poison.value = 0;
        baseMorality.value = 0;
        blessings.value = [];
        // 倈儒扩展：星座决定初始道德值（日志与金币奖励在日志清空、职业金币设定之后结算）
        if (constellation.value) baseMorality.value = constellation.value.morality;
        // 种族能力（倈儒扩展）：开局自选药剂 / 多拿 1 件 1 金物品
        if (def.raceAbility === "startPotion") {
            const potion = drawPotion();
            if (potion) gainItem(potion);
            pushLog("倈儒：冒险开始时自选 1 瓶药剂携带", "good");
        } else if (def.raceAbility === "extraGoldItem") {
            gold.value += 1;
            pushLog("人类：创建角色时多拿 1 枚金币（本作用 1 金币代替 1 件装备）", "good");
        }
        level.value = 1;
        turn.value = 1;
        totalTurns.value = 0;
        gear.value = { ...EMPTY_GEAR };
        backpack.value = [];
        fannyPack.value = null;
        const startSkills = [...(def.skill ? [def.skill] : []), ...(def.extraSkills ?? [])];
        skills.value = startSkills;
        // 倈儒扩展：职业（种族卡翻面）提供生命 / 能量加成与初始口粮、金币，并可带一项初始技能
        const chosenClass = S5_CLASSES.find((item) => item.id === creationClassId.value);
        if (chosenClass) {
            life.value += chosenClass.life;
            baseMaxLife.value += chosenClass.life;
            energy.value += chosenClass.energy;
            maxEnergy.value += chosenClass.energy;
            classEncumbrance.value = chosenClass.encumbrance;
            rations.value = chosenClass.rations;
            gold.value = chosenClass.gold;
            if (creationSkillId.value) {
                skills.value = [...skills.value, creationSkillId.value];
                pushLog(`初始技能：${findSkill(creationSkillId.value)?.name ?? creationSkillId.value}`, "info");
            }
            pushLog(`职业：${chosenClass.name}（${chosenClass.blurb}）`, "info");
        }
        graveyard.value = [];
        eyes.value = 0;
        log.value = [];
        logId = 0;
        // 倈儒扩展：星座日志与金币奖励（职业金币已设定，避免被覆盖或随日志清空丢失）
        if (constellation.value) {
            pushLog(`星座：${constellation.value.name} · ${constellation.value.text}`, "info");
            const choice =
                constellation.value.items.find(
                    (item) => item.id === constellationItemId.value,
                ) ?? null;
            const coins = constellationChoiceGold(choice);
            if (coins > 0) {
                gold.value += coins;
                pushLog(`星座初始奖励：${coins} 枚金币`, "good");
            }
        }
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
        enemyPeek.value = null;
        seersPeek.value = null;
        coinAsk.value = false;
        climbAsk.value = false;
        extraStrike.value = false;
        luckyAsk.value = null;
        carryBonus.value = 0;
        startedAt.value = Date.now();

        enemyDeck.value = buildEnemyDeck(packs, rng);
        lootDeck.value = buildLootDeck(packs, rng);
        potionDeck.value = buildPotionDeck(rng);
        storyDeck.value = buildStoryDeck(packs, rng);
        dungeonDeck.value = buildDungeonDeck(packs, rng);
        dungeonDeck2.value = buildDungeonDeck2(packs, rng);
        dungeonDiscard.value = [];
        envDeck.value = buildEnvironmentDeck(packs, rng);
        relicDeck.value = buildRelicDeck(packs, rng);
        burden.value = pickBurden(packs);

        // 起始装备：按卡面「装备」栏逐件穿上
        for (const itemId of def.trappings) {
            equip(itemId, true);
        }
        // 星座初始装备（背包清空之后再放，避免被 newGame 重置；一个选项可含 1~2 件装备）
        if (constellation.value) {
            const choice =
                constellation.value.items.find(
                    (item) => item.id === constellationItemId.value,
                ) ?? null;
            const gained = constellationChoiceItems(choice)
                .map((id) => findItem(id))
                .filter((item): item is ItemDef => !!item);
            for (const item of gained) gainItem(item.id);
            if (gained.length) {
                pushLog(
                    `星座初始装备：${gained.map((item) => item.name).join("、")}`,
                    "good",
                );
            }
        }
        pushLog(`${def.name} 进入地下城：生命 ${def.life}、能量 ${def.energy}、负重 ${def.encumbrance}`, "info");
        pushLog(
            `起始技能：${startSkills.length ? startSkills.map((skillId) => findSkill(skillId)?.name ?? "—").join(" + ") : "无"}`,
            "info",
        );
        if (def.clearBonus) {
            pushLog(`${def.name}：若能活着完成冒险，结算时额外 +${def.clearBonus} 分`, "info");
        }
        drawEnvironment();

        // 开局采购：花起始金币买额外装备
        phase.value = "market";
        if (!applyingReplay) gainedShowcase.value = [];
        syncStatBaseline();
        pushLog(`出发前先在装备摊挑一挑：手里 ${gold.value} 金币`, "info");
        save();
    }

    function equip(itemId: string, silent = false) {
        const item = findItem(itemId);
        if (!item) return;
        if (itemId === FANNY_PACK_ID) {
            fannyPack.value = itemId;
            if (!silent) pushLog(`装备 ${item.name}（始终装备，背包里最重的 3 件物品不计负重）`, "good");
            return;
        }
        if (item.kind === "potion" || item.slot === "AS") {
            backpack.value.push(itemId);
            if (!silent) pushLog(`收进背包：${item.name}`, "good");
            return;
        }
        const slot = item.slot as keyof GearSlots;
        // 双手与单手持武互斥：拿了双手就把主/副手收回背包，反之亦然
        // 例外：塔尔霍夫小圆盾（withTwoHanded）可以留在副手与双手武器并存
        if (slot === "2H") {
            if (gear.value.PH) backpack.value.push(gear.value.PH);
            if (gear.value.OH) {
                const off = findItem(gear.value.OH);
                if (off?.withTwoHanded) {
                    // 小圆盾留在副手
                } else {
                    backpack.value.push(gear.value.OH);
                    gear.value.OH = null;
                }
            }
            gear.value.PH = null;
        } else if ((slot === "PH" || slot === "OH") && gear.value["2H"]) {
            if (slot === "OH" && item.withTwoHanded) {
                // 小圆盾可直接装进双手武器旁边的副手槽
            } else {
                const two = findItem(gear.value["2H"]);
                backpack.value.push(gear.value["2H"]);
                gear.value["2H"] = null;
                if (!silent) pushLog(`收起双手武器 ${two?.name ?? ""}`, "info");
            }
        }
        if (gear.value[slot]) backpack.value.push(gear.value[slot]!);
        gear.value[slot] = itemId;
        if (!silent) pushLog(`装备 ${item.name}（${item.text}）`, "good");
    }

    /* ------------------------------------------------------------ 回合：抽牌 */

    function beginTurn() {
        if (phase.value === "over") return;
        // 主地牢牌堆用完后，接续使用地下城牌组 #2（哀嚎深渊）
        const drawCard = () =>
            drawFrom(dungeonDeck.value, dungeonDiscard.value) ??
            drawFrom(dungeonDeck2.value, dungeonDiscard.value);
        const a = drawCard();
        const b = drawCard();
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
        enemyPeek.value = null;
        const { id, order } = revealed.value;
        // 第 1 段：没被翻开的那张直接弃掉（第 2 段时上一张已在执行时弃掉）
        if (order === 1 && drawPair.value) {
            dungeonDiscard.value.push(drawPair.value.a === id ? drawPair.value.b : drawPair.value.a);
        }
        resolveDungeon(id, order);
    }

    /* ------------------------------------------------------------ 地牢结算 */

    async function resolveDungeon(id: string, order: 1 | 2) {
        const def = findDungeon(id);
        activeDungeonDef.value = def ?? null;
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
            case "brutalEncounter": {
                const count = order === 1 ? (def.brutalPick ?? 2) : 4;
                const picks: string[] = [];
                for (let i = 0; i < count; i += 1) {
                    const enemy = drawEnemy();
                    if (enemy) picks.push(enemy);
                }
                if (!picks.length) {
                    pushLog("凶残遭遇：敌人牌堆空了，这场遭遇不了了之", "info");
                    finishCard(id);
                    return;
                }
                const best = picks.reduce((a, b) =>
                    (findEnemy(b)?.life ?? 0) >= (findEnemy(a)?.life ?? 0) ? b : a,
                );
                pushLog(
                    `凶残遭遇：抽取 ${picks.length} 张敌人卡，与生命最高的「${findEnemy(best)?.name ?? "未知"}」战斗`,
                    "bad",
                );
                await launchDungeonCombat(best, "skirmish", order);
                return;
            }
            case "poisonCloud": {
                if (order === 1) {
                    pushLog("毒气云：第一张翻开时看穿了它，避开陷阱", "info");
                    finishCard(id);
                    return;
                }
                const a = (await rollOnTable(1, "neutral"))[0] ?? 1;
                const b = (await rollOnTable(1, "neutral"))[0] ?? 1;
                const diff = Math.abs(a - b);
                gainPoison(diff, "毒气云");
                pushLog(`毒气云：两颗 d6 的差值 ${diff} → 获得 ${diff} 层中毒`, "bad");
                checkDeath();
                if (phase.value !== "over") finishCard(id);
                return;
            }
            case "quicksand": {
                if (order === 1) {
                    pushLog("流沙：第一张翻开时避开陷阱", "info");
                    finishCard(id);
                    return;
                }
                for (let attempt = 0; attempt < 12; attempt += 1) {
                    const face = (await rollOnTable(1, "neutral"))[0]!;
                    if (face >= 5) {
                        pushLog(`流沙：连续挣扎后终于脱出（掷出 ${face}）`, "good");
                        break;
                    }
                    if (energy.value > 0) {
                        energy.value -= 1;
                        pushLog(`流沙：掷出 ${face}，消耗 1 点能量继续挣扎`, "bad");
                    } else {
                        life.value = Math.max(0, life.value - 1);
                        pushLog("流沙：能量耗尽，你失去 1 点生命", "hurt");
                    }
                }
                checkDeath();
                if (phase.value !== "over") finishCard(id);
                return;
            }
            case "acidPool": {
                if (order === 1) {
                    pushLog("酸液池：第一张翻开时避开陷阱", "info");
                    finishCard(id);
                    return;
                }
                const dropped = backpack.value.filter((itemId) => findItem(itemId)?.kind !== "potion");
                for (const itemId of dropped) {
                    const index = backpack.value.indexOf(itemId);
                    if (index >= 0) backpack.value.splice(index, 1);
                }
                pushLog(`酸液池：失去 ${dropped.length} 件非药剂物品`, "bad");
                finishCard(id);
                return;
            }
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
                gainPoison(gain, `箭矢陷阱${dodge ? "（闪避 -1）" : ""}`);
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
            case "trapTrap": {
                // 陷阱陷阱（F1）：第一张翻开时看穿并避开；否则按两颗 d6 的差值失去生命
                if (order === 1) {
                    pushLog("陷阱陷阱：第一张翻开时看穿了它，避开陷阱，无事发生", "info");
                    finishCard(id);
                    return;
                }
                const dice = await rollOnTable(2, "neutral");
                if (revealed.value?.id !== id) return;
                const damage = Math.abs(dice[0]! - dice[1]!);
                if (damage > 0) life.value = Math.max(0, life.value - damage);
                pushLog(
                    `陷阱陷阱：|${dice[0]} − ${dice[1]}| → 失去 ${damage} 点生命`,
                    damage > 0 ? "hurt" : "info",
                );
                checkDeath();
                if (!isOver()) finishCard(id);
                return;
            }
            case "ambush":
            case "skirmish":
                void startDungeonCombat(def.kind, order);
                return;
        }
    }

    function finishCard(id: string) {
        dungeonDiscard.value.push(id);
        enemyPeek.value = null;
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
        const dungeonDef = activeDungeonDef.value;
        const dmgBonus =
            (kind === "ambush" && order === 2 ? level.value : 0) +
            (order === 2 ? (dungeonDef?.addLevelToDamage ?? 0) : 0);
        const addLife =
            order === 1
                ? (dungeonDef?.addLevelToLifeOne ?? dungeonDef?.addLevelToLife ?? 0)
                : (dungeonDef?.addLevelToLifeTwo ?? dungeonDef?.addLevelToLife ?? 0);
        if (kind === "skirmish") {
            pushLog(`遭遇战：${def.name}（生命 +${order === 1 ? level.value + 2 : level.value + 4}）`, "bad");
        } else {
            pushLog(`伏击：${def.name}（${order === 1 ? "你先手" : "敌人占优"}）`, "bad");
        }
        // 疾行靴（玛莉西亚的藏身处）：每层一次，遭遇战抢先手
        const bootsReady =
            kind === "skirmish" &&
            allItems.value.includes("a6-item-boots-of-speed") &&
            perLevel.value.boots < 1;
        if (bootsReady) {
            perLevel.value.boots += 1;
            pushLog("疾行靴：这场遭遇战抢到先手，敌人的初始伤害被无视", "good");
        }
        await beginCombat(def, {
            lifeBonus:
                (kind === "skirmish" ? level.value + (order === 1 ? 2 : 4) : lifeBonus) +
                addLife,
            dmgBonus,
            opener: (kind === "ambush" && order === 1) || bootsReady ? "player" : "enemy",
            ignoreInitial: (kind === "ambush" && order === 1) || bootsReady,
            boss: false,
            // 刺客（F1）：作为伏击第二张时造成两次初始伤害
            doubleInitial: kind === "ambush" && order === 2 && Boolean(def.doubleInitialOnAmbush2),
            firstAttackBonus: dungeonDef?.firstAttackBonus ?? 0,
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
        options: {
            lifeBonus?: number;
            dmgBonus?: number;
            opener?: "player" | "enemy";
            ignoreInitial?: boolean;
            boss?: boolean;
            doubleInitial?: boolean;
            bonusLoot?: number;
            bonusGold?: number;
            firstAttackBonus?: number;
        } = {},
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
        const maxLife = def.energyTrack
            ? Math.ceil((roll(1)[0]! + 10) / 2) * 2
            : def.life + (options.lifeBonus ?? 0);
        const envDmg = envEnemyDamageBonus(def.weak);
        // 玛莉西亚：道德值越负，造成的伤害越高
        const moralityBonus = def.moralityScaled ? Math.max(0, -morality.value) : 0;
        combat.value = {
            enemyId: def.id,
            name: def.name,
            code: def.code,
            life: maxLife,
            maxLife,
            damage: def.damage + (options.dmgBonus ?? 0) + envDmg + moralityBonus,
            armor: def.armor,
            weak: def.weak,
            gold: def.gold,
            loot: def.loot,
            opener: options.opener ?? "enemy",
            ignoreInitial: options.ignoreInitial ?? false,
            firstAttackBonus: options.firstAttackBonus ?? 0,
            firstAttackUsed: false,
            step: options.opener === "player" ? "player" : "initial",
            round: 1,
            energy: 0,
            dice: [],
            total: 0,
            note: "",
            lines: [],
            boss: Boolean(options.boss),
            tax: 0,
            doubleInitial: Boolean(options.doubleInitial),
            bonusLoot: options.bonusLoot ?? 0,
            bonusGold: options.bonusGold ?? 0,
        };
        phase.value = "combat";
        if (def.immuneFireIce) {
            pushLog(`${def.name}：免疫火焰与冰霜攻击，弱点为「无」`, "bad");
        }
        if (def.doubleInitialOnAmbush2 && options.doubleInitial) {
            pushLog(`刺客：作为第二张伏击卡现身，初始伤害结算两次！`, "bad");
        }
        if (envDmg > 0) {
            pushLog(`${envDef.value?.name}：${def.name} 的战斗伤害额外 +${envDmg}`, "bad");
        }
        if (moralityBonus > 0) {
            pushLog(`玛莉西亚：道德值 ${morality.value}，伤害额外 +${moralityBonus}`, "bad");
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
        { id: "robe" | "ring" | "wedge" | "sixth" | "dash" | "song"; label: string }[]
    >(() => {
        const r = revealed.value;
        if (!r) return [];
        const def = findDungeon(r.id);
        if (!def) return [];
        if (burdenDef.value?.effect === "noAvoid") return [];
        const out: {
            id: "robe" | "ring" | "wedge" | "sixth" | "dash" | "song";
            label: string;
        }[] = [];
        // 野兽歌词（倈儒扩展）：每层一次避开一场战斗
        if (
            isSkillActive("s5-liuru-skill-beast-lyrics") &&
            perLevel.value.blindSong < 1
        ) {
            out.push({ id: "song", label: "野兽歌词：唱起死亡金属，避开这场战斗（每层一次）" });
        }
        // 疾行（余烬王座）：每层一次，掷 1d6 决定能量消耗，可规避任意一张地下城卡
        if (
            hasSkill(skills.value, "a5-skill-dash") &&
            perLevel.value.dash < 1 &&
            energy.value > 0
        )
            out.push({ id: "dash", label: "疾行：掷 1d6 规避这张地下城卡（每层一次）" });
        if (def.kind !== "ambush" && def.kind !== "skirmish") return out;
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

    async function avoidEncounter(
        kind: "robe" | "ring" | "wedge" | "sixth" | "dash" | "song",
    ) {
        const r = revealed.value;
        if (!r) return;
        enemyPeek.value = null;
        if (kind === "dash") {
            if (!hasSkill(skills.value, "a5-skill-dash") || perLevel.value.dash >= 1) return;
            perLevel.value.dash += 1;
            const face = (await rollOnTable(1, "neutral"))[0]!;
            const cost = face <= 2 ? Math.floor(energy.value / 2) : face <= 4 ? 1 : 0;
            energy.value = Math.max(0, energy.value - cost);
            pushLog(
                `疾行 d6 → ${face}：规避「${findDungeon(r.id)?.name ?? "这张卡"}」，消耗 ${cost} 点能量`,
                "good",
            );
        } else if (kind === "wedge") {
            const index = backpack.value.indexOf("base-item-door-wedge");
            if (index < 0) return;
            backpack.value.splice(index, 1);
            pushLog("门楔：卡住门板，避开这场战斗", "good");
        } else if (kind === "robe") {
            perLevel.value.avoidSkirmish += 1;
            pushLog("长袍：避开了这场遭遇战", "good");
        } else if (kind === "song") {
            perLevel.value.blindSong += 1;
            pushLog("野兽歌词：你嘶吼起最黑暗的死亡金属，敌人掉头就走", "good");
        } else if (kind === "ring") {
            perLevel.value.avoidAmbush += 1;
            pushLog("魔法戒指：避开了这场伏击", "good");
        } else {
            perLevel.value.sixthSense += 1;
            pushLog("第六感：提前预知了伏击，从容绕开", "good");
        }
        finishCard(r.id);
    }

    /** 莫特巴尔之球（焦黑深窟）：翻出遭遇战卡后、决定处理方式前查看敌人牌堆顶 */
    function peekEnemyTop() {
        const r = revealed.value;
        if (!r) return;
        const def = findDungeon(r.id);
        if (!def || def.kind !== "skirmish") return;
        if (!allItems.value.includes("a2-item-mortelba-orb")) return;
        if (enemyPeek.value) return;
        const top = enemyDeck.value[0] ?? null;
        enemyPeek.value = top;
        if (top) {
            pushLog(`莫特巴尔之球：牌堆顶的敌人是「${findEnemy(top)?.name ?? "未知"}」`, "info");
        } else {
            pushLog("莫特巴尔之球：敌人牌堆已经空了", "info");
        }
        save();
    }

    /** 掷敌人 2d6 并结算（含月刃匕首的每层一次强制重掷）；presetValues 为幸运药水重掷 / 沿用的骰面 */
    async function enemyAttackResult(
        c: CombatState,
        def: EnemyDef | null,
        step: "initial" | "counter",
        presetValues?: number[],
    ) {
        const options = {
            ignoreInitial: step === "initial" && c.ignoreInitial,
            noDefense: def?.noDefense,
            ignoreShield: def?.ignoreShield,
            pairMode: def?.pairDamageMode,
            morality: morality.value,
        };
        let values = presetValues ? presetValues.slice() : await rollOnTable(2, "enemy");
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
        // 死神（倈儒扩展）：掷出对子则重掷这两颗骰子
        if (
            def?.pairReroll &&
            !c.silenced &&
            values.length === 2 &&
            values[0] === values[1]
        ) {
            const fresh = await rollOnTable(2, "enemy");
            if (combat.value !== c) return null;
            c.lines.push(
                `${def.name}：掷出对子，重掷两颗骰 [${values.join(" ")}] → [${fresh.join(" ")}]`,
            );
            pushLog(`${def.name}：掷出对子，重掷了攻击骰`, "bad");
            values = fresh;
            result = enemyDamage(c, gear.value, skills.value, step, options, values);
        }
        // 冰霜巨人（倈儒扩展）：你徒手攻击时，它的攻击骰数值翻倍
        if (def?.doubleVsUnarmed && !c.silenced && !mainWeapon(gear.value)) {
            values = values.map((value) => Math.min(6, value * 2));
            result = enemyDamage(c, gear.value, skills.value, step, options, values);
            c.lines.push(`${def.name}：你徒手应战，攻击骰翻倍 [${values.join(" ")}]`);
            pushLog(`${def.name}：你徒手攻击，它的攻击骰数值翻倍`, "bad");
        }
        return result;
    }

    /** 幸运药水（F1）：敌方即将命中时，背包里有药水就先询问是否重掷敌方骰子 */
    const canAskLucky = (def: EnemyDef | null) => {
        const c = combat.value;
        if (!c || !def) return false;
        if (c.step === "initial" && c.ignoreInitial) return false;
        if (def.potionImmune) return false;
        return backpack.value.includes("f1-item-lucky-potion");
    };

    /** 佐加尔（A7）：每当它掷出对子，你失去 2 点能量（即使这次攻击落空） */
    function applyPairEnergyPenalty(def: EnemyDef | null, dice: number[]) {
        const loss = def?.pairEnergyLoss ?? 0;
        if (loss <= 0 || dice.length < 2 || dice[0] !== dice[1]) return;
        const actual = Math.min(energy.value, loss);
        energy.value = Math.max(0, energy.value - actual);
        const c = combat.value;
        if (c) c.lines.push(`${def!.name}：掷出对子，你失去 ${actual} 点能量`);
        pushLog(`${def!.name}：掷出对子，你失去 ${actual} 点能量（剩余 ${energy.value}）`, "bad");
    }

    /** 敌人初始攻击 */
    async function enemyInitial() {
        const c = combat.value;
        if (!c || c.step !== "initial" || diceRolling.value || luckyAsk.value) return;
        // 魅魔（倈儒扩展）：开战前掷 1d6 的魅惑判定
        const charmDef = findEnemy(c.enemyId);
        if (charmDef?.charmD6 && !c.charmResolved && !c.silenced) {
            c.charmResolved = true;
            const face = (await rollOnTable(1, "enemy"))[0]!;
            if (face >= 5) {
                pushLog(`${charmDef.name}：魅惑成功，但你已看穿它——直接获胜`, "good");
                c.life = 0;
                defeatEnemy();
                return;
            }
            if (face >= 3) {
                pushLog(`${charmDef.name}：你识破了魅惑，它失去了初始攻击`, "good");
                c.ignoreInitial = true;
                c.step = "player";
                c.energy = 0;
                c.round = 1;
                save();
                return;
            }
            energy.value = Math.max(0, energy.value - 2);
            life.value = Math.max(0, life.value - 1);
            pushLog(`${charmDef.name}：你被魅惑，能量 -2、生命 -1`, "bad");
        }
        const def = findEnemy(c.enemyId);
        if (canAskLucky(def)) {
            const values = await rollOnTable(2, "enemy");
            if (combat.value !== c || c.step !== "initial") return;
            if (values[0] !== values[1]) {
                luckyAsk.value = { step: "initial", values };
                pushLog(
                    `幸运药水：${def?.name ?? "敌人"} 掷出 [${values.join(" ")}]，可弃药水重掷它的攻击骰`,
                    "info",
                );
                save();
                return;
            }
            await finishEnemyInitial(c, def, values);
            return;
        }
        await finishEnemyInitial(c, def);
    }

    async function finishEnemyInitial(c: CombatState, def: EnemyDef | null, presetValues?: number[]) {
        // 大卫·加拉哈德（S5 随从）：敌人初始攻击前，他的弹弓造成 1 点伤害
        if (hasFollower("s5-follower-david") && !c.davidShot) {
            c.davidShot = true;
            c.life = Math.max(0, c.life - 1);
            c.lines.push("大卫·加拉哈德：弹弓射向敌人，造成 1 点伤害");
            pushLog("大卫·加拉哈德：弹弓造成 1 点伤害", "good");
            if (c.life <= 0) {
                pushLog(`${c.name} 被大卫的弹弓击倒`, "good");
                defeatEnemy();
                return;
            }
        }
        // 猪人（倈儒扩展）：偷走 1 份口粮，代替初始攻击
        if (def?.stealRationOnInitial && rations.value > 0) {
            rations.value -= 1;
            c.lines.push("猪人偷走了你 1 份口粮，代替初始攻击");
            pushLog("猪人：偷走 1 份口粮（代替初始攻击）", "bad");
            c.step = "player";
            c.energy = 0;
            c.round = 1;
            save();
            return;
        }
        const result = await enemyAttackResult(c, def, "initial", presetValues);
        if (!result || combat.value !== c || c.step !== "initial") return;
        let taken = result.taken;
        // 马尔诺克（倈儒扩展）：掷出对子时伤害 +1
        if (
            def?.pairDamagePlusOne &&
            !c.silenced &&
            result.roll.dice.length === 2 &&
            result.roll.dice[0] === result.roll.dice[1]
        ) {
            taken += 1;
            c.lines.push(`${def.name}：掷出对子，伤害 +1`);
        }
        // 相位移动（倈儒扩展）：5/6 闪避，1 则伤害 +1
        if (typeof c.phaseShift === "number") {
            if (c.phaseShift >= 5) {
                taken = 0;
                c.lines.push("相位移动：成功闪避这次攻击");
                pushLog("相位移动：闪避成功", "good");
            } else if (c.phaseShift === 1) {
                taken += 1;
                c.lines.push("相位移动：失败，伤害 +1");
            }
            c.phaseShift = undefined;
        }
        // 潜能能量 / 吸收药水（倈儒扩展）：每躲过一次攻击触发
        if (taken === 0) {
            if (c.dodgeEnergy) {
                energy.value += c.dodgeEnergy;
                c.lines.push(`潜能能量：躲过攻击，回复 ${c.dodgeEnergy} 点能量`);
                pushLog(`潜能能量：回复 ${c.dodgeEnergy} 点能量`, "good");
                c.dodgeEnergy = 0;
            }
            if (c.dodgeAttackBonus) {
                c.attackBonus = (c.attackBonus ?? 0) + c.dodgeAttackBonus;
                c.lines.push(`吸收药水：躲过攻击，攻击 +${c.dodgeAttackBonus} 点`);
                pushLog(`吸收药水：攻击 +${c.dodgeAttackBonus} 点`, "good");
                c.dodgeAttackBonus = 0;
            }
        }
        // 艾迪斯：敌人攻击总和 -1 点伤害
        if (taken > 0 && hasFollower("s4-follower-edith")) {
            taken = Math.max(0, taken - 1);
            c.lines.push("艾迪斯：敌人攻击 -1 点伤害");
        }
        // 堕落祭司：初始伤害额外加上玩家持有的祝福标记数
        if (taken > 0 && def?.extraInitialPerBlessing && blessings.value.length > 0) {
            const extra = blessings.value.length;
            taken += extra;
            c.lines.push(`堕落祭司：你持有 ${extra} 枚祝福标记，初始伤害 +${extra}`);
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
        applyPairEnergyPenalty(def, result.roll.dice);
        c.lines.push(`敌人 2d6 [${result.roll.dice.join(" ")}] → ${result.note}，你受到 ${taken} 点伤害`);
        applyEnemyHit(taken, def, "initial");
        // 特泽菲特（倈儒扩展）：每次攻击消耗 2 点能量，能量耗尽即被击败
        if (def?.energyTrack && !c.silenced) {
            c.life = Math.max(0, c.life - 2);
            c.lines.push(`${def.name}：攻击消耗 2 点能量，剩余 ${c.life}`);
            if (c.life <= 0) {
                pushLog(`${def.name} 的能量耗尽，你撑住了`, "good");
                defeatEnemy();
                return;
            }
        }
        // 刺客（F1）：作为伏击第二张时，初始伤害结算两次
        if (c.doubleInitial && phase.value !== "over") {
            c.lines.push("刺客：第二次初始伤害");
            pushLog("刺客：第二击接踵而至，再承受一次初始伤害", "bad");
            applyEnemyHit(taken, def, "initial");
        }
        if (phase.value === "over") return;
        c.step = "player";
        c.energy = 0;
        c.round = 1;
        save();
    }

    /** 幸运药水（敌方）：决定是否弃掉药水重掷敌人刚才的骰子 */
    async function resolveLuckyEnemy(use: boolean) {
        const ask = luckyAsk.value;
        const c = combat.value;
        if (!ask || !c) return;
        luckyAsk.value = null;
        const def = findEnemy(c.enemyId);
        let values = ask.values;
        if (use) {
            const index = backpack.value.indexOf("f1-item-lucky-potion");
            if (index >= 0) {
                backpack.value.splice(index, 1);
                const fresh = await rollOnTable(2, "enemy");
                if (combat.value !== c) return;
                pushLog(
                    `幸运药水：重掷 ${def?.name ?? "敌人"} 的攻击骰 [${ask.values.join(" ")}] → [${fresh.join(" ")}]`,
                    "good",
                );
                values = fresh;
            }
        }
        if (ask.step === "initial") {
            if (c.step !== "initial") return;
            await finishEnemyInitial(c, def, values);
        } else {
            if (c.step !== "counter") return;
            await finishEnemyCounter(c, def, values);
        }
    }

    /**
     * 先随机定点数，再交给 3D 骰盘滚出来；骰盘不可用时沿用原值。
     * 正常对局把实际结果按顺序记入 rollLog；回放时从记录里取结果并跳过骰盘动画，
     * 同时仍消耗一次 roll(count)，让引擎 rng 的推进与原局一致。
     */
    async function rollOnTable(count: number, kind: DieKind): Promise<number[]> {
        const values = roll(count);
        if (replayMode.value) {
            const recorded = replayRollQueue.shift();
            if (recorded) replayFrameRolls.push({ kind, values: [...recorded] });
            return recorded ? recorded.slice() : values;
        }
        const landed = await rollDiceTable(values.map((value) => ({ value, kind })));
        const result = landed ?? values;
        rollLog.value.push([...result]);
        return result;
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
        const c0 = combat.value;
        // 食人魔（倈儒扩展）：你避开了它的伤害，它下次攻击 +1
        if (def?.escalateIfAvoided && taken === 0 && c0 && !c0.silenced) {
            c0.damage += 1;
            c0.lines.push(`${def.name}：你避开了伤害，它下次攻击 +1`);
            pushLog(`${def.name}：你避开了伤害，它的下次攻击 +1 点`, "bad");
        }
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
        // 沉默药水（倈儒扩展）：封锁敌人的特殊能力
        if (combat.value?.silenced) {
            if (taken > 0) {
                combat.value.lines.push(`${def?.name ?? "敌人"} 的特殊能力被沉默药水封锁`);
                pushLog(`${def?.name ?? "敌人"} 的特殊能力被沉默药水封锁`, "good");
            }
            return;
        }
        // 骨噬者（倈儒扩展）：命中后附着你身上
        if (def?.attachOnHit && taken > 0 && c0) {
            c0.attached = true;
            c0.lines.push(`${def.name} 附在了你身上`);
            pushLog(`${def.name}：附着在你身上，你的攻击回合会受到 1 点伤害`, "bad");
        }
        // 大卫·加拉哈德（S5 随从）：你受到 6 点以上伤害时，他失去 1 点士气
        if (taken >= 6 && hasFollower("s5-follower-david")) {
            changeFollowerMorale("s5-follower-david", -1, "你受到 6 点或更多伤害", { lock: true });
        }
        // 巨型蜘蛛（F1）：成功命中后，你的下一次攻击额外消耗能量
        if (def?.attackTaxOnHit && taken > 0) {
            const c = combat.value;
            if (c) {
                c.tax = (c.tax ?? 0) + def.attackTaxOnHit;
                c.lines.push(`${def.name}：你的下一次攻击额外消耗 ${def.attackTaxOnHit} 点能量`);
                pushLog(
                    `${def.name} 命中：下一次攻击额外消耗 ${def.attackTaxOnHit} 点能量`,
                    "bad",
                );
            }
        }
        if (def?.poisonOnHit && taken > 0) gainPoison(def.poisonOnHit, `${def.name} 命中`);
        if (def?.poisonOnInitial && kind === "initial" && taken > 0)
            gainPoison(def.poisonOnInitial, `${def.name} 的初始伤害`);
        // 火蝠：成功反击时获得 2 层中毒
        if (def?.poisonOnCounter && kind === "counter" && taken > 0)
            gainPoison(def.poisonOnCounter, `${def.name} 反击`);
        // 巢母：初始伤害命中则中毒层数翻倍
        if (def?.doublePoisonOnInitial && kind === "initial" && taken > 0 && poison.value > 0) {
            gainPoison(poison.value, "巢母的毒液翻涌");
        }
        // 灰软泥怪：初始伤害后获得灾厄（本作按 1 层中毒计）
        if (def?.calamityOnInitial && kind === "initial" && taken > 0) {
            gainPoison(def.calamityOnInitial, "灾厄缠身");
        }
        if (def?.stealBlessing && taken > 0 && blessings.value.length) {
            blessings.value.pop();
            pushLog("祝福被夺走 1 枚", "bad");
        }
        // 冰霜怪：单次造成 3 点或更多伤害 → 1 层中毒
        if (def?.poisonIfDamageAt && taken >= def.poisonIfDamageAt) {
            gainPoison(1, "冰霜怪：寒气入体");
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
        // 火元素：单次造成 8 点或更多伤害时摧毁身体部位所穿戴的装备
        if (def?.destroyBodyAt && taken >= def.destroyBodyAt && gear.value.BD) {
            const victim = findItem(gear.value.BD);
            gear.value.BD = null;
            pushLog(`${def.name} 的烈焰摧毁了身体装备「${victim?.name ?? ""}」`, "bad");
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
        opts: { belt?: boolean; payLife?: boolean; greedy?: boolean } = {},
    ) {
        const c = combat.value;
        if (!c || c.step !== "player" || diceRolling.value) return;
        // 和事佬（倈儒扩展）：攻击时改为掷 1d6，5/6 可与它和平分手（无战利品）
        if (isSkillActive("s5-liuru-skill-peacemaker") && !c.boss) {
            const face = roll(1)[0]!;
            pushLog(`和事佬 d6 → ${face}：5 或 6 可与它和平分手`, "info");
            if (face >= 5) {
                c.peaceful = true;
                c.life = 0;
                defeatEnemy();
                return;
            }
        }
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
        /** 巨型蜘蛛（F1）：上一次被命中留下的「下一次攻击额外耗能」 */
        const tax = c.tax ?? 0;
        /** 贪婪双手剑（F1）：花 1 金币，本次攻击额外掷 1 颗骰子 */
        if (opts.greedy && w?.greedyStrike && gold.value < 1) {
            pushLog("贪婪双手剑：没有金币，无法多掷骰子", "bad");
            return;
        }
        const greedyOn = Boolean(opts.greedy) && Boolean(w?.greedyStrike) && gold.value >= 1;
        /** 非掷骰的徒手/平砍：照常扣掉蜘蛛留下的耗能并清零 */
        const consumeFlatTax = () => {
            const value = c.tax ?? 0;
            if (value > 0) {
                const paid = Math.min(energy.value, value);
                energy.value -= paid;
                c.tax = 0;
                c.lines.push(`巨型蜘蛛：本次攻击额外消耗 ${paid} 点能量`);
            }
        };
        /** 同行随从 / 环境 / 火焰法典带来的攻击总和加成 */
        const extras =
            followerAttackBonus(c) +
            (allItems.value.includes("s4-item-tome-of-flame") && c.weak === "fire" ? 1 : 0) +
            (allItems.value.includes("s4-item-tome-of-ice") && c.weak === "ice" ? 1 : 0) +
            (c.boss && envIs(ENV.plateau) ? 2 : 0) +
            (beltOn ? use * 2 : 0);
        if (!w) {
            // 徒手：无「徒手格斗」时 1 点伤害；学会后可以投入能量掷骰，空手也有 2 点底伤
            const skilled = hasSkill(skills.value, "s1-skill-unarmed-combat");
            if (!skilled || use === 0) {
                consumeFlatTax();
                const flat = skilled ? 2 : 1;
                pushLog(`徒手一击：${flat} 点伤害`, "info");
                c.lines.push(`徒手一击 ${flat} 点`);
                c.life = Math.max(0, c.life - flat);
                afterPlayerAttack(c);
                return;
            }
            if (energy.value < use + tax) {
                pushLog(
                    tax > 0 ? `能量不足（巨型蜘蛛：本次攻击额外消耗 ${tax} 点能量）` : "能量不足",
                    "bad",
                );
                return;
            }
            const bare = await rollOnTable(use, "player");
            if (combat.value !== c || c.step !== "player") return;
            energy.value -= use + tax;
            if (tax > 0) {
                c.tax = 0;
                c.lines.push(`巨型蜘蛛：本次攻击额外消耗 ${tax} 点能量`);
            }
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
                if (energy.value < tax) {
                    pushLog(`能量不足（巨型蜘蛛：本次攻击额外消耗 ${tax} 点能量）`, "bad");
                    return;
                }
            } else if (energy.value < use + tax) {
                pushLog(
                    tax > 0 ? `能量不足（巨型蜘蛛：本次攻击额外消耗 ${tax} 点能量）` : "能量不足",
                    "bad",
                );
                return;
            }
        }
        if (use === 0) {
            consumeFlatTax();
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
        const enemyDef = findEnemy(c.enemyId);
        // 亡灵犬：你的攻击掷骰 -N
        if (enemyDef?.reduceAttackDice && plan.dice > 1) {
            const cut = Math.min(plan.dice - 1, enemyDef.reduceAttackDice);
            if (cut > 0) {
                plan.dice -= cut;
                c.lines.push(`亡灵犬：你的攻击骰 -${cut}`);
            }
        }
        // 亡者之王：对亡灵的额外伤害减半
        if (enemyDef?.halveUndeadBonus && c.weak === "undead" && plan.bonus > 0) {
            plan.bonus = Math.floor(plan.bonus / 2);
            c.lines.push("亡者之王：对亡灵的额外伤害减半");
        }
        // 吸收药水（倈儒扩展）：躲过攻击累积的攻击加成
        if (c.attackBonus) {
            plan.bonus += c.attackBonus;
            c.lines.push(`吸收药水：攻击 +${c.attackBonus} 点`);
            c.attackBonus = 0;
        }
        // 首次攻击加成（哀嚎深渊的伏击 / 凶残遭遇）
        if (c.firstAttackBonus && !c.firstAttackUsed) {
            plan.bonus += c.firstAttackBonus;
            c.firstAttackUsed = true;
            c.lines.push(`首次攻击 +${c.firstAttackBonus}`);
        }
        if (extras > 0) {
            plan.bonus += extras;
            c.lines.push(
                `加成：攻击总和 +${extras}${beltOn ? "（食人魔之力腰带）" : ""}`,
            );
        }
        if (greedyOn) {
            plan.dice += 1;
            gold.value -= 1;
            c.lines.push("贪婪双手剑：花费 1 枚金币，攻击额外掷 1 颗骰子");
            pushLog("贪婪双手剑：花费 1 枚金币，本次攻击多掷 1 颗骰子", "good");
        }
        const values = await rollOnTable(Math.max(1, plan.dice), "player");
        if (combat.value !== c || c.step !== "player") return;
        // 暗影武士：必须掷出足够高的点数才能命中，否则闪避并立刻反击
        if (enemyDef?.dodgeUnlessHigh && Math.max(...values) < enemyDef.dodgeUnlessHigh) {
            pushLog(`暗影武士：闪避了你的攻击（需掷出 ${enemyDef.dodgeUnlessHigh} 或 6）`, "bad");
            c.lines.push("暗影武士闪避了你的攻击，并立即反击");
            c.dice = values;
            c.total = values.reduce((sum, value) => sum + value, 0);
            c.energy = 0;
            c.step = "counter";
            c.round += 1;
            save();
            return;
        }
        if (payLife) {
            life.value = Math.max(0, life.value - use * 2);
            if (tax > 0) energy.value -= tax;
            pushLog(`厄运承负者：以 ${use * 2} 点生命代替 ${use} 点能量攻击`, "info");
        } else {
            energy.value -= use + tax;
        }
        if (tax > 0) {
            c.tax = 0;
            c.lines.push(`巨型蜘蛛：本次攻击额外消耗 ${tax} 点能量`);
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
        // 翻面骰子（博科 / 磨刀石）与法尔扎德 / 头骨重掷：每层各自的次数
        const canFlip = values.length > 0 && perLevel.value.flipDie < flipDieMax.value;
        const farzadReady =
            hasFollower("s4-follower-farzad") && perLevel.value.farzadReroll < 1;
        const skullReady =
            values.length > 0 &&
            allItems.value.includes("s1-item-skull") &&
            perLevel.value.skullReroll < 1;
        // 幸运药水（F1）：掷完攻击骰后可弃掉，重掷全部骰子
        const luckyReady = values.length > 0 && backpack.value.includes("f1-item-lucky-potion");
        if (offer || canFlip || farzadReady || skullReady || luckyReady) {
            // 有可重掷的骰子：先问玩家，重掷时再走一次 3D 骰盘
            c.dice = values;
            c.total = values.reduce((sum, value) => sum + value, 0);
            c.energy = use;
            pendingAttack.value = { plan, values, use };
            rerollAsk.value = offer
                ? { ...offer, flip: canFlip, farzad: farzadReady, skull: skullReady, lucky: luckyReady }
                : { indices: [], reasons: [], flip: canFlip, farzad: farzadReady, skull: skullReady, lucky: luckyReady };
            save();
            return;
        }
        await resolveAttack(c, plan, values, use);
        // 时间之主（倈儒扩展）：你每次攻击后掷 2d6，对子则击晕它（跳过它的反击）
        const timeDef = findEnemy(c.enemyId);
        if (
            timeDef?.stunOnPairAfterAttack &&
            combat.value === c &&
            (c.step as string) === "counter"
        ) {
            const pair = await rollOnTable(2, "neutral");
            if (pair[0] === pair[1]) {
                c.step = "player";
                c.energy = 0;
                c.lines.push(`${timeDef.name}：掷出对子，被你击晕，跳过反击`);
                pushLog(`${timeDef.name}：被击晕，你获得一次额外攻击`, "good");
                save();
            }
        }
    }

    /** 幸运药水（F1 · 己方）：弃掉药水，重掷本次攻击的全部骰子 */
    async function useLuckySelf() {
        const c = combat.value;
        const pending = pendingAttack.value;
        if (!c || !pending || !rerollAsk.value) return;
        const index = backpack.value.indexOf("f1-item-lucky-potion");
        if (index < 0) return;
        backpack.value.splice(index, 1);
        rerollAsk.value = null;
        pendingAttack.value = null;
        const fresh = await rollOnTable(pending.values.length, "player");
        if (combat.value !== c) return;
        pushLog(
            `幸运药水：重掷己方全部攻击骰 [${pending.values.join("、")}] → [${fresh.join("、")}]`,
            "good",
        );
        c.dice = fresh;
        c.total = fresh.reduce((sum, value) => sum + value, 0);
        await resolveAttack(c, pending.plan, fresh, pending.use);
    }

    /** 玩家选择是否重掷（flip=true 翻面最低的一颗骰子；farzad=true 法尔扎德免费重掷全部；skull=true 头骨重掷全部） */
    async function resolveReroll(accept: boolean, flip = false, farzad = false, skull = false) {
        const c = combat.value;
        const pending = pendingAttack.value;
        const ask = rerollAsk.value;
        rerollAsk.value = null;
        pendingAttack.value = null;
        if (!c || !pending) return;
        if (skull) {
            if (perLevel.value.skullReroll >= 1 || !allItems.value.includes("s1-item-skull")) {
                await resolveAttack(c, pending.plan, pending.values, pending.use);
                return;
            }
            perLevel.value.skullReroll += 1;
            const fresh = await rollOnTable(pending.values.length, "player");
            if (combat.value !== c) return;
            pushLog(
                `头骨：重掷全部攻击骰子 [${pending.values.join("、")}] → [${fresh.join("、")}]`,
                "good",
            );
            c.dice = fresh;
            c.total = fresh.reduce((sum, value) => sum + value, 0);
            await resolveAttack(c, pending.plan, fresh, pending.use);
            return;
        }
        if (farzad) {
            if (perLevel.value.farzadReroll >= 1) {
                await resolveAttack(c, pending.plan, pending.values, pending.use);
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
            await resolveAttack(c, pending.plan, fresh, pending.use);
            return;
        }
        if (flip) {
            if (perLevel.value.flipDie >= flipDieMax.value) {
                pushLog("本层翻面骰子的次数已经用完了", "info");
                await resolveAttack(c, pending.plan, pending.values, pending.use);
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
            await resolveAttack(c, pending.plan, values, pending.use);
            return;
        }
        if (!accept || !ask) {
            await resolveAttack(c, pending.plan, pending.values, pending.use);
            return;
        }
        if (ask.full) {
            const cost = ask.cost ?? 1;
            if (energy.value < cost) {
                pushLog("能量不足，无法战术重掷", "bad");
                await resolveAttack(c, pending.plan, pending.values, pending.use);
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
            await resolveAttack(c, pending.plan, fresh, pending.use);
            return;
        }
        if (!ask.indices.length) {
            await resolveAttack(c, pending.plan, pending.values, pending.use);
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
        await resolveAttack(c, pending.plan, values, pending.use);
    }

    /**
     * 「掷出 6 点必须重掷」（匕首 / 短弓 / 朝圣者之杖）是强制的，无需玩家确认。
     * 结算前统一执行：把所有 6 点换成一次新掷骰（记录进回放），再交给 finishStrike。
     */
    async function resolveAttack(
        c: CombatState,
        plan: AttackPlan,
        values: number[],
        use: number,
    ) {
        const sixes = forcedRerollSix(plan, values);
        let finalValues = values;
        if (sixes.length) {
            const label = plan.weapon?.id === "a5-item-pilgrim-staff" ? "朝圣者之杖" : "匕首";
            const fresh = await rollOnTable(sixes.length, "player");
            if (combat.value !== c) return;
            finalValues = [...values];
            sixes.forEach((index, slot) => {
                finalValues[index] = fresh[slot]!;
            });
            pushLog(
                `${label}：掷出 6 点必须重掷 [${sixes.map((i) => values[i]).join("、")}] → [${fresh.join("、")}]`,
                "info",
            );
            c.dice = finalValues;
            c.total = finalValues.reduce((sum, value) => sum + value, 0);
        }
        finishStrike(c, plan, finalValues, use);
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
        const enemyDef = findEnemy(c.enemyId);
        // 特泽菲特（倈儒扩展）：你无法对它造成伤害，只能等它耗尽能量
        if (enemyDef?.energyTrack) {
            damage = 0;
            c.lines.push(`${c.name}：你无法对它造成伤害`);
        }
        // 狼人（倈儒扩展）：被指定武器一击即死（月刃匕首等）
        if (enemyDef?.diesToItems?.includes(weaponDef?.id ?? "")) {
            damage = c.life;
            c.lines.push(`${c.name} 被${weaponDef!.name}一击消灭`);
        }
        // 武士刀（倈儒扩展）：伤害使其生命降至 1 时直接死亡
        if (weaponDef?.executeAtOne && damage > 0 && c.life - damage <= 1) {
            damage = c.life;
            c.lines.push(`${weaponDef.name}：敌人生命降至 1，直接死亡`);
        }
        // 爬行者（倈儒扩展）：武器造成的伤害少于该值时失去武器
        if (
            enemyDef?.destroyWeaponIfDamageBelow &&
            damage < enemyDef.destroyWeaponIfDamageBelow &&
            weaponDef
        ) {
            c.lines.push(`${c.name}：伤害不足，${weaponDef.name} 被夺走`);
            pushLog(`${c.name}：你的武器被夺走了`, "bad");
            dropWeapon();
        }
        c.life = Math.max(0, c.life - damage);
        // 暗影刺客（倈儒扩展）：生命降至 1 或更低时化为液体并洗回牌堆
        if (enemyDef?.returnToDeckAtLife && c.life <= enemyDef.returnToDeckAtLife) {
            c.escaped = true;
            c.life = 0;
            c.lines.push(`${c.name} 化为液体，从裂缝渗入`);
        }
        c.dice = result.dice;
        c.total = result.total;
        c.note = result.note;
        c.energy = use;
        c.lines.push(
            `你掷 ${result.dice.join(" + ")}${result.note ? `（${result.note}）` : ""} = ${result.total}，护甲 ${c.armor} → 造成 ${damage} 点`,
        );
        pushLog(`攻击 ${result.total}（护甲 ${c.armor}）→ ${damage} 点伤害，敌人剩余 ${c.life}`, "good");
        // 鞭子：掷出对子，可立即再攻击一次（跳过敌人反击）
        if (mainWeapon(gear.value)?.whipExtraAttack && hasPair && c.life > 0) {
            extraStrike.value = true;
            c.lines.push("鞭子：掷出对子，可立即再攻击一次（跳过敌人反击）");
        }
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
        // 骨噬者（倈儒扩展）：附着的骨噬者在你的攻击回合咬你一口
        if (c.attached) {
            c.attached = false;
            life.value = Math.max(0, life.value - 1);
            c.lines.push("骨噬者：附在你身上，咬了你 1 点");
            pushLog("骨噬者：你的攻击回合被咬掉 1 点生命", "hurt");
            checkDeath();
            if (phase.value === "over") return;
        }
        if (c.life <= 0) {
            if (c.escaped) {
                // 暗影刺客：化为液体并洗回牌堆，本场战斗没有奖励
                enemyDeck.value.push(c.enemyId);
                pushLog(`${c.name} 化为液体，从裂缝渗回牌堆`, "info");
                combat.value = null;
                extraStrike.value = false;
                if (revealed.value) finishCard(revealed.value.id);
                else endTurn();
                return;
            }
            defeatEnemy();
            return;
        }
        c.step = "counter";
        save();
    }

    /** 敌人反击 */
    async function enemyCounter() {
        const c = combat.value;
        if (!c || c.step !== "counter" || diceRolling.value || luckyAsk.value) return;
        extraStrike.value = false;
        const def = findEnemy(c.enemyId);
        if (canAskLucky(def)) {
            const values = await rollOnTable(2, "enemy");
            if (!combat.value || combat.value !== c || c.step !== "counter") return;
            if (values[0] !== values[1]) {
                luckyAsk.value = { step: "counter", values };
                pushLog(
                    `幸运药水：${def?.name ?? "敌人"} 反击掷出 [${values.join(" ")}]，可弃药水重掷它的攻击骰`,
                    "info",
                );
                save();
                return;
            }
            await finishEnemyCounter(c, def, values);
            return;
        }
        await finishEnemyCounter(c, def);
    }

    async function finishEnemyCounter(c: CombatState, def: EnemyDef | null, presetValues?: number[]) {
        const result = await enemyAttackResult(c, def, "counter", presetValues);
        if (!result || combat.value !== c || c.step !== "counter") return;
        let taken = result.taken;
        // 马尔诺克（倈儒扩展）：掷出对子时伤害 +1
        if (
            def?.pairDamagePlusOne &&
            !c.silenced &&
            result.roll.dice.length === 2 &&
            result.roll.dice[0] === result.roll.dice[1]
        ) {
            taken += 1;
            c.lines.push(`${def.name}：掷出对子，伤害 +1`);
        }
        // 相位移动（倈儒扩展）：5/6 闪避，1 则伤害 +1
        if (typeof c.phaseShift === "number") {
            if (c.phaseShift >= 5) {
                taken = 0;
                c.lines.push("相位移动：成功闪避这次攻击");
                pushLog("相位移动：闪避成功", "good");
            } else if (c.phaseShift === 1) {
                taken += 1;
                c.lines.push("相位移动：失败，伤害 +1");
            }
            c.phaseShift = undefined;
        }
        // 潜能能量 / 吸收药水（倈儒扩展）：每躲过一次攻击触发
        if (taken === 0) {
            if (c.dodgeEnergy) {
                energy.value += c.dodgeEnergy;
                c.lines.push(`潜能能量：躲过攻击，回复 ${c.dodgeEnergy} 点能量`);
                pushLog(`潜能能量：回复 ${c.dodgeEnergy} 点能量`, "good");
                c.dodgeEnergy = 0;
            }
            if (c.dodgeAttackBonus) {
                c.attackBonus = (c.attackBonus ?? 0) + c.dodgeAttackBonus;
                c.lines.push(`吸收药水：躲过攻击，攻击 +${c.dodgeAttackBonus} 点`);
                pushLog(`吸收药水：攻击 +${c.dodgeAttackBonus} 点`, "good");
                c.dodgeAttackBonus = 0;
            }
        }
        if (taken > 0 && hasFollower("s4-follower-edith")) {
            taken = Math.max(0, taken - 1);
            c.lines.push("艾迪斯：敌人攻击 -1 点伤害");
        }
        applyPairEnergyPenalty(def, result.roll.dice);
        c.lines.push(`敌人反击 2d6 [${result.roll.dice.join(" ")}] → ${result.note}，你受到 ${taken} 点伤害`);
        applyEnemyHit(taken, def, "counter");
        // 特泽菲特（倈儒扩展）：每次攻击消耗 2 点能量，能量耗尽即被击败
        if (def?.energyTrack && !c.silenced) {
            c.life = Math.max(0, c.life - 2);
            c.lines.push(`${def.name}：攻击消耗 2 点能量，剩余 ${c.life}`);
            if (c.life <= 0) {
                pushLog(`${def.name} 的能量耗尽，你撑住了`, "good");
                defeatEnemy();
                return;
            }
        }
        if (phase.value === "over") return;
        c.round += 1;
        c.step = "player";
        c.energy = 0;
        save();
    }

    function defeatEnemy() {
        const c = combat.value;
        if (!c) return;
        extraStrike.value = false;
        const def = findEnemy(c.enemyId);
        graveyard.value.push(c.enemyId);
        // 狼血药剂（倈儒扩展）：战斗结束后裁剪超出的生命 / 能量
        if (c.overflow) {
            const overLife = Math.max(0, life.value - maxLife.value);
            const overEnergy = Math.max(0, energy.value - maxEnergy.value);
            life.value = Math.min(maxLife.value, life.value);
            energy.value = Math.min(maxEnergy.value, energy.value);
            c.overflow = false;
            if (overLife || overEnergy) {
                pushLog(
                    `狼血药剂：战斗结束，裁剪 ${overLife} 点生命与 ${overEnergy} 点能量`,
                    "info",
                );
            }
        }
        // 和事佬（倈儒扩展）：和平结束战斗，没有战利品
        if (c.peaceful) {
            pushLog(`${c.name} 与你和平分手（没有战利品）`, "info");
            c.peaceful = false;
            graveyard.value.pop();
            combat.value = null;
            extraStrike.value = false;
            if (revealed.value) finishCard(revealed.value.id);
            else endTurn();
            return;
        }
        pushLog(`击败 ${c.name}！墓园 ${graveyard.value.length} 张`, "good");
        if (def) {
            if (def.gold > 0) {
                gold.value += def.gold;
                pushLog(`拾取 ${def.gold} 枚金币`, "good");
            }
            if (goldRush.value) {
                gold.value += 1;
                pushLog("淘金热：你只顾着捡钱，只拿到 1 枚金币", "bad");
            } else if (def.loot === 1) {
                const loot = drawLootLucky();
                if (loot) gainItem(loot);
            } else if (def.loot === 2) {
                const loot = drawLootLucky();
                if (loot) gainItem(loot);
                const potion = drawPotion();
                if (potion) gainItem(potion);
            }
            if (def.blessingOnKill && !blessingBlocked(`击败 ${def.name} 的奖励`)) {
                for (let i = 0; i < def.blessingOnKill; i++) blessings.value.push("life");
                pushLog(`击败奖励：获得 ${def.blessingOnKill} 枚祝福标记`, "good");
            }
            // 骸骨领主（A7）：击败后获得等同于当前道德值的祝福标记
            if (def.blessingOnKillByMorality) {
                const count = Math.max(0, morality.value);
                if (count > 0 && !blessingBlocked(`击败 ${def.name} 的奖励`)) {
                    for (let i = 0; i < count; i++) blessings.value.push("life");
                    pushLog(
                        `骸骨领主：按当前道德值 ${morality.value}，获得 ${count} 枚祝福标记`,
                        "good",
                    );
                } else if (count <= 0) {
                    pushLog("骸骨领主：道德值不大于 0，没有祝福可得", "info");
                }
            }
            // 简陋小屋（A7）：剧情战斗胜利后的额外奖励
            if (c.bonusLoot) {
                for (let i = 0; i < c.bonusLoot; i += 1) {
                    const bonus = drawLootLucky();
                    if (bonus) gainItem(bonus);
                }
                pushLog(`小屋搜刮：额外获得 ${c.bonusLoot} 张战利品`, "good");
            }
            if (c.bonusGold) {
                gold.value += c.bonusGold;
                pushLog(`小屋搜刮：额外获得 ${c.bonusGold} 枚金币`, "good");
            }
            // 先知之刃（A7）：用主手先知之刃击败敌人后，查看敌人牌堆下一张
            if (mainWeapon(gear.value)?.seersBladePeek) {
                const top = enemyDeck.value[0] ?? null;
                seersPeek.value = top;
                pushLog(
                    top
                        ? `先知之刃：敌人牌堆下一张是「${findEnemy(top)?.name ?? "未知"}」`
                        : "先知之刃：敌人牌堆已经空了",
                    "info",
                );
            }
            if (def.moralityOnKill) {
                baseMorality.value += def.moralityOnKill;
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
        // 魅魔莉姆（S5 随从）：好感度满时替你挡下一次致命一击
        if (
            life.value <= 0 &&
            rimHearts.value >= 3 &&
            !rimUsed.value &&
            hasFollower("s5-follower-rim")
        ) {
            rimHearts.value = 0;
            rimUsed.value = true;
            life.value = 1;
            const state = followerOf("s5-follower-rim");
            if (state) {
                state.morale = 0;
                state.cap = 0;
            }
            pushLog("魅魔莉姆：挡下了致命一击，她为你而死", "bad");
            return;
        }
        if (life.value <= 0) lose("生命归零");
    }

    function checkPoison() {
        if (poison.value > 0 && poison.value >= life.value) lose("毒素超过生命");
    }

    /** 包一层，避免 TS 在 ref 收窄后认为 phase 不可能是 over */
    const isOver = () => phase.value === "over";

    /* ------------------------------------------------------------ 剧情 */

    /** 抽剧情卡前：若背包里有命运硬币，先询问是否弃掉硬币改为抽 2 选 1 */
    function pickStorySource(skipCoin = false): string | null {
        if (!skipCoin && backpack.value.includes("s1-item-coin-of-fate")) {
            coinAsk.value = true;
            phase.value = "story";
            pushLog("命运硬币：可弃掉它，改为抽 2 张剧情卡保留 1 张", "info");
            save();
            return null;
        }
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
        if (storyPick.value || coinAsk.value) return;
        if (!id) {
            pushLog("剧情牌堆已空", "info");
            if (revealed.value) finishCard(revealed.value.id);
            return;
        }
        startStory(id);
    }

    /** 剧情牌堆空了 / 硬币结算后仍没抽到卡：接着走原来的流程 */
    function resumeEmptyStory() {
        pushLog("剧情牌堆已空", "info");
        if (revealed.value) finishCard(revealed.value.id);
        else {
            phase.value = "draw";
            beginTurn();
        }
    }

    /** 命运硬币（战利品传说）：弃掉硬币，改为抽 2 张剧情卡保留 1 张 */
    function useCoinOfFate() {
        if (!coinAsk.value) return;
        const index = backpack.value.indexOf("s1-item-coin-of-fate");
        coinAsk.value = false;
        if (index < 0) {
            const id = pickStorySource(true);
            if (storyPick.value) return;
            if (id) startStory(id);
            else resumeEmptyStory();
            return;
        }
        backpack.value.splice(index, 1);
        pushLog("弃掉命运硬币：抽取 2 张剧情卡，保留其中 1 张", "story");
        const a = drawStory();
        const b = drawStory();
        if (a && b) {
            storyPick.value = { a, b };
            phase.value = "story";
            save();
            return;
        }
        const only = a ?? b;
        if (only) startStory(only);
        else resumeEmptyStory();
    }

    /** 命运硬币：保留硬币，按正常流程抽 1 张剧情卡 */
    function declineCoinOfFate() {
        if (!coinAsk.value) return;
        coinAsk.value = false;
        pushLog("保留命运硬币", "info");
        const id = pickStorySource(true);
        if (storyPick.value || coinAsk.value) return;
        if (id) startStory(id);
        else resumeEmptyStory();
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
        if (climbAsk.value) return;
        // 密道：再抽一张
        if (def.id === "base-story-secret-passage") {
            drawStoryCard();
            return;
        }
        afterStory();
    }

    /**
     * 通用剧情效果：按卡面文字里的关键数值结算。
     * 倈儒扩展 / 哀嚎深渊的剧情卡数量多且多为一次性数值效果，这里统一按文字近似实现，
     * 未能识别的描述只写进日志、不改变状态。
     */
    function applyEffectText(text: string) {
        const t = text.replace(/\s+/g, "");
        const num = (re: RegExp) => {
            const m = t.match(re);
            return m ? Number(m[1]) : 0;
        };
        let applied = 0;
        const loseLife = num(/失去(\d+)点生命/);
        if (loseLife) {
            life.value = Math.max(0, life.value - loseLife);
            applied += 1;
        }
        const heal = num(/恢复(\d+)点生命/);
        if (heal) {
            life.value = Math.min(maxLife.value, life.value + heal);
            applied += 1;
        }
        const gain = num(/获得(\d+)点?能量/);
        if (gain) {
            energy.value = Math.min(maxEnergy.value, energy.value + gain);
            applied += 1;
        }
        const spend = num(/消耗(\d+)点?能量/);
        if (spend) {
            energy.value = Math.max(0, energy.value - spend);
            applied += 1;
        }
        const healByGain = num(/获得(\d+)点生命/);
        if (healByGain) {
            life.value = Math.min(maxLife.value, life.value + healByGain);
            applied += 1;
        }
        const cure = num(/移除(\d+)(?:层|个)中毒/);
        if (cure) {
            poison.value = Math.max(0, poison.value - cure);
            applied += 1;
        }
        const coins = num(/获得(\d+)枚金币/);
        if (coins) {
            gold.value += coins;
            applied += 1;
        }
        const food = num(/获得(\d+)份口粮/);
        if (food) {
            rations.value += food;
            applied += 1;
        }
        const loseFood = num(/失去(\d+)份口粮/);
        if (loseFood) {
            rations.value = Math.max(0, rations.value - loseFood);
            applied += 1;
        }
        const pois = num(/获得(\d+)(?:层|个)中毒/);
        if (pois) {
            gainPoison(pois, "剧情");
            applied += 1;
        }
        const up = num(/道德值上升(\d+)格/);
        if (up) {
            baseMorality.value += up;
            applied += 1;
        }
        const down = num(/道德值下降(\d+)格/);
        if (down) {
            baseMorality.value -= down;
            applied += 1;
        }
        const bless = num(/获得(\d+)枚祝福/);
        if (bless) {
            gainBlessingMark(bless, "剧情");
            applied += 1;
        }
        const loseBless = num(/失去(\d+)枚祝福/);
        if (loseBless) {
            for (let i = 0; i < loseBless; i += 1) blessings.value.pop();
            applied += 1;
        }
        const loot = num(/获得(\d+)张战利品/);
        if (loot) {
            for (let i = 0; i < loot; i += 1) {
                const card = drawLoot();
                if (card) gainItem(card);
            }
            applied += 1;
        }
        const potion = num(/获得(\d+)瓶药剂/);
        if (potion) {
            for (let i = 0; i < potion; i += 1) {
                const card = drawPotion();
                if (card) gainItem(card);
            }
            applied += 1;
        }
        const skill = num(/获得(?:任意)?(\d+)个技能/);
        if (skill) {
            for (let i = 0; i < skill; i += 1) {
                const pool = SKILLS.filter(
                    (item) =>
                        !skills.value.includes(item.id) &&
                        (!item.pack || expansions.value.includes(item.pack)),
                );
                if (!pool.length) break;
                skills.value.push(pool[randint(0, pool.length - 1, rng)]!.id);
            }
            applied += 1;
        }
        pushLog(
            applied ? `剧情效果：${text}` : `剧情效果（本作近似处理）：${text}`,
            applied ? "good" : "info",
        );
    }

    async function applyStory(id: string, index: number) {
        const changeMorality = (delta: number) => {
            baseMorality.value += delta;
            pushLog(`道德值 ${delta > 0 ? "+" : ""}${delta} → ${morality.value}`, delta > 0 ? "good" : "bad");
            // 戈弗雷：无法容忍任何降低道德值的剧情行动
            if (delta < 0 && hasFollower("s4-follower-godfrey")) {
                dismissFollower("s4-follower-godfrey", "你执行了降低道德值的剧情行动");
            }
        };
        const gainBlessing = (count = 1) => {
            if (blessingBlocked(findStory(id)?.name ?? "剧情")) return;
            for (let i = 0; i < count; i++) {
                const kinds: BlessingKind[] = ["life", "energy", "cure"];
                blessings.value.push(kinds[randint(1, 3, rng) - 1]!);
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
            const picked = pool[randint(0, pool.length - 1, rng)]!;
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
                            rng,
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
                        pushLog(`蘑菇汤 d6 → ${value}：能量 +1`, "bad");
                        gainPoison(1, "蘑菇汤");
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
            /* ------------------------------------------------ 冒险扩展 #2 · 焦黑深窟 */
            case "a2-story-ancient-treant": {
                if (index === 0) {
                    energy.value = Math.min(maxEnergy.value, energy.value + 3);
                    pushLog("古榆树下小憩：能量 +3", "good");
                } else {
                    rations.value += 2;
                    pushLog("在树下寻到羊肚菌：口粮 +2", "good");
                }
                break;
            }
            case "a2-story-wandering-elder": {
                if (index === 0) {
                    if (rations.value > 0) {
                        rations.value -= 1;
                        changeMorality(1);
                        pushLog("把口粮分给老者：口粮 -1，道德值 +1", "good");
                    } else {
                        pushLog("身上没有口粮可以分", "bad");
                    }
                } else {
                    gold.value += 1;
                    changeMorality(-1);
                    pushLog("夺走老者的金币：金币 +1，道德值 -1", "bad");
                }
                break;
            }
            /* ------------------------------------------------ 补充扩展 · 战利品传说 */
            case "s1-story-abyss-rift": {
                if (index === 0) {
                    energy.value = Math.max(0, energy.value - 1);
                    gainBlessing(1);
                    changeMorality(1);
                    pushLog("把背包抛向对面：能量 -1，换得善报", "good");
                } else {
                    rations.value += 1;
                    changeMorality(-1);
                    gainLoot();
                    pushLog("搜刮陌生人的背包：口粮 +1，并获得 1 张战利品", "bad");
                }
                break;
            }
            case "s1-story-critical-moment": {
                if (index === 0) {
                    life.value = Math.max(0, life.value - 3);
                    gainPoison(1, "灰蛇咬伤");
                    changeMorality(2);
                    pushLog("救下猪人却被灰蛇咬中：生命 -3，中毒 +1", "hurt");
                } else {
                    changeMorality(-1);
                    pushLog("袖手旁观：道德值 -1", "bad");
                }
                break;
            }
            case "s1-story-old-well": {
                if (index === 0) {
                    const value = (await rollOnTable(1, "neutral"))[0]!;
                    if (value === 1) {
                        pushLog("古井 d6 → 1：井水有毒", "bad");
                        gainPoison(2, "古井");
                    } else if (value === 2) {
                        pushLog("古井 d6 → 2：井水微苦", "bad");
                        gainPoison(1, "古井");
                    } else if (value === 3) {
                        gainBlessing(1);
                        pushLog("古井 d6 → 3：井底微光，获得 1 枚祝福标记", "good");
                    } else if (value === 4) {
                        life.value = Math.min(maxLife.value, life.value + 2);
                        pushLog("古井 d6 → 4：清冽甘甜，生命 +2", "good");
                    } else if (value === 5) {
                        energy.value = Math.min(maxEnergy.value, energy.value + 2);
                        pushLog("古井 d6 → 5：精神一振，能量 +2", "good");
                    } else {
                        poison.value = 0;
                        pushLog("古井 d6 → 6：百毒尽解，移除全部中毒", "good");
                    }
                } else {
                    pushLog("不喝井水，继续上路", "info");
                }
                break;
            }
            /* ------------------------------------------------ 冒险扩展 #5 · 余烬王座 */
            case "a5-story-madman": {
                if (index === 0) {
                    const value = (await rollOnTable(1, "neutral"))[0]!;
                    if (value <= 2) {
                        pushLog(`疯人 d6 → ${value}：他化作烟雾，原地出现一名敌人`, "bad");
                        const enemyId = drawEnemy();
                        const def = enemyId ? findEnemy(enemyId) : null;
                        if (def) {
                            story.value = null;
                            await beginCombat(def, { lifeBonus: level.value, opener: "enemy" });
                        } else {
                            pushLog("敌人牌堆已空，什么也没出现", "info");
                        }
                    } else if (value <= 4) {
                        energy.value = Math.min(maxEnergy.value, energy.value + 2);
                        pushLog(`疯人 d6 → ${value}：瞥见物件，获得 2 点能量`, "good");
                    } else {
                        pushLog(`疯人 d6 → ${value}：他递来一件物品后遁入阴影`, "good");
                        gainLoot();
                    }
                } else {
                    pushLog("不招惹疯人，悄悄绕过", "info");
                }
                break;
            }
            case "a5-story-old-goblin": {
                if (index === 0) {
                    gainPotion();
                    energy.value = Math.max(0, energy.value - 2);
                    changeMorality(2);
                    pushLog("帮老哥布林打水：失去 2 点能量", "info");
                } else {
                    gainPotion();
                    gold.value += 2;
                    changeMorality(-2);
                    pushLog("搜走老哥布林的财物：获得 2 枚金币", "bad");
                }
                break;
            }
            case "a5-story-pillar-of-flame": {
                if (index === 0) {
                    let best = -1;
                    let bestGold = 0;
                    graveyard.value.forEach((enemyId, i) => {
                        const value = findEnemy(enemyId)?.gold ?? 0;
                        if (value > bestGold) {
                            bestGold = value;
                            best = i;
                        }
                    });
                    if (best < 0) {
                        pushLog("墓园里没有可投祭的敌人尸体", "info");
                    } else {
                        const [offered] = graveyard.value.splice(best, 1);
                        const def = findEnemy(offered ?? "");
                        energy.value = Math.max(0, energy.value - 1);
                        pushLog(
                            `火焰之柱：投祭「${def?.name ?? "敌人"}」，失去 1 点能量，抽取 ${bestGold} 张战利品`,
                            "good",
                        );
                        for (let i = 0; i < bestGold; i += 1) gainLoot();
                    }
                } else {
                    pushLog("不理会火焰之柱的声音，径直离去", "info");
                }
                break;
            }
            /* ------------------------------------------------ 冒险扩展 #6 · 玛莉西亚的藏身处 */
            case "a6-story-caged-man": {
                if (index === 0) {
                    energy.value = Math.max(0, energy.value - 2);
                    changeMorality(2);
                    pushLog("打开笼子放走老人：失去 2 点能量", "info");
                } else {
                    gainPotion();
                    changeMorality(-2);
                }
                break;
            }
            case "a6-story-steep-slope": {
                if (index === 0) {
                    climbAsk.value = true;
                    const done = await climbRoll();
                    if (done || phase.value === "over") climbAsk.value = false;
                } else {
                    pushLog("转身离开，放弃攀登", "info");
                }
                break;
            }
            case "a6-story-winged-statue": {
                const m = Math.max(-5, Math.min(5, morality.value));
                if (m <= -4) {
                    blessings.value = [];
                    life.value = Math.max(0, life.value - level.value);
                    pushLog(`展翼雕像（道德 ${m}）：失去所有祝福标记与 ${level.value} 点生命`, "bad");
                } else if (m <= -2) {
                    const candidates = backpack.value.filter((id) => !findItem(id)?.unsellable);
                    if (candidates.length) {
                        const victim = candidates.reduce((a, b) =>
                            (findItem(a)?.cost ?? 0) <= (findItem(b)?.cost ?? 0) ? a : b,
                        );
                        backpack.value.splice(backpack.value.indexOf(victim), 1);
                        pushLog(`展翼雕像（道德 ${m}）：弃掉「${findItem(victim)?.name ?? "物品"}」`, "bad");
                    }
                    energy.value = Math.max(0, energy.value - 1);
                    pushLog("展翼雕像：失去 1 点能量", "bad");
                } else if (m <= 1) {
                    pushLog(`展翼雕像（道德 ${m}）：无事发生`, "info");
                } else if (m <= 3) {
                    gainBlessing(level.value);
                    energy.value = Math.min(maxEnergy.value, energy.value + 1);
                    pushLog(`展翼雕像（道德 ${m}）：获得 ${level.value} 枚祝福标记与 1 点能量`, "good");
                } else {
                    let best = -1;
                    let bestCost = -1;
                    lootDeck.value.forEach((id, i) => {
                        const cost = findItem(id)?.cost ?? 0;
                        if (cost > bestCost) {
                            bestCost = cost;
                            best = i;
                        }
                    });
                    if (best >= 0) {
                        const [picked] = lootDeck.value.splice(best, 1);
                        gainItem(picked ?? "");
                        lootDeck.value = shuffle(lootDeck.value, rng);
                        pushLog("展翼雕像：从战利品牌堆任选 1 张，然后重洗牌堆", "good");
                    } else {
                        pushLog("战利品牌堆已空", "bad");
                    }
                }
                break;
            }
            /* ------------------------------------------------ 冒险扩展 #7 · 佐加尔之塔 */
            case "a7-story-trapped-white-deer": {
                if (index === 0) {
                    changeMorality(2);
                    gainBlessing(1);
                    pushLog("放走白鹿：道德值上升，获得 1 枚祝福标记", "good");
                } else {
                    const before = life.value;
                    life.value = Math.min(maxLife.value, life.value + 3);
                    energy.value = Math.min(maxEnergy.value, energy.value + 2);
                    pushLog(
                        `宰鹿开宴：生命 +${life.value - before}，能量 +2`,
                        "good",
                    );
                    changeMorality(-2);
                }
                break;
            }
            case "a7-story-the-wicked": {
                const sellBlessings = (need: number) => {
                    if (blessings.value.length < need) {
                        pushLog(`祝福标记不足 ${need} 枚，交易作罢`, "bad");
                        return false;
                    }
                    for (let i = 0; i < need; i += 1) blessings.value.pop();
                    return true;
                };
                if (index === 0) {
                    if (sellBlessings(1)) {
                        gold.value += 2;
                        pushLog("出售 1 枚祝福，换取 2 枚金币", "good");
                    }
                } else if (index === 1) {
                    if (sellBlessings(1)) {
                        rations.value += 1;
                        pushLog("出售 1 枚祝福，换取 1 份口粮", "good");
                    }
                } else if (index === 2) {
                    if (sellBlessings(2)) {
                        pushLog("出售 2 枚祝福，换取 1 瓶药剂", "good");
                        gainPotion();
                    }
                } else {
                    pushLog("转身离去，不与黑暗存在交易", "info");
                }
                break;
            }
            case "a7-story-humble-hut": {
                if (index === 0) {
                    const enemyId = drawEnemy();
                    const def = enemyId ? findEnemy(enemyId) : null;
                    if (def) {
                        story.value = null;
                        pushLog(`突袭小屋：${def.name} 从屋内冲出！`, "bad");
                        await beginCombat(def, {
                            lifeBonus: level.value,
                            opener: "player",
                            ignoreInitial: true,
                            bonusLoot: 1,
                            bonusGold: 3,
                        });
                    } else {
                        pushLog("敌人牌堆已空，小屋里空无一人", "info");
                    }
                } else {
                    energy.value = Math.max(0, energy.value - 1);
                    pushLog("悄悄绕行：失去 1 点能量", "info");
                }
                break;
            }
            case "a7-story-old-rope-bridge": {
                if (index === 0) {
                    const discarded: string[] = [];
                    while (weight.value > 8) {
                        const removable = backpack.value
                            .map((itemId, i) => ({ id: itemId, i, item: findItem(itemId) }))
                            .filter((entry) => entry.item && !entry.item.unsellable)
                            .sort(
                                (a, b) =>
                                    (a.item!.cost ?? 0) - (b.item!.cost ?? 0) || a.i - b.i,
                            );
                        const victim = removable[0];
                        if (!victim) break;
                        backpack.value.splice(backpack.value.indexOf(victim.id), 1);
                        discarded.push(victim.id);
                    }
                    if (discarded.length) {
                        pushLog(
                            `轻装过桥：弃置 ${discarded.map((itemId) => findItem(itemId)?.name ?? itemId).join("、")}，负重 ${weight.value}`,
                            "good",
                        );
                    } else {
                        pushLog(`轻装过桥：负重 ${weight.value} 已在 8 点以内，顺利过桥`, "good");
                    }
                    if (weight.value > 8) {
                        pushLog("背包里已没有可弃置的物品，只能硬着头皮过桥", "bad");
                    }
                } else {
                    life.value = Math.max(0, life.value - 2);
                    energy.value = Math.max(0, energy.value - 1);
                    pushLog("强行试探：绳索断裂，失去 2 点生命与 1 点能量", "hurt");
                }
                break;
            }
            case "a7-story-bone-pile": {
                if (index === 0) {
                    gainPotion();
                    gold.value += 2;
                    energy.value = Math.max(0, energy.value - 1);
                    pushLog("翻找骨堆：获得 1 瓶药剂与 2 枚金币，失去 1 点能量", "good");
                    changeMorality(-1);
                } else {
                    changeMorality(2);
                    pushLog("无视骨堆：道德值上升 2 格", "good");
                }
                break;
            }
            /* ------------------------------------------------ 粉丝扩展 · 腰包扩展 */
            case "f1-boss-goblin-king": {
                const king = BOSSES.find((boss) => boss.id === "f1-boss-goblin-king") ?? null;
                if (!king) break;
                if (index === 0) {
                    story.value = null;
                    pushLog("迎战哥布林王！", "bad");
                    await beginCombat(king, { opener: "enemy" });
                    break;
                }
                // 献上买路财：从背包与已装备中自动挑出总价值 ≥4 的战利品与装备牌弃掉
                type Candidate = { key: string; id: string; cost: number; slot?: keyof GearSlots; bagIndex?: number };
                const candidates: Candidate[] = [];
                for (const slot of ["PH", "OH", "2H", "HD", "BD"] as const) {
                    const itemId = gear.value[slot];
                    const item = itemId ? findItem(itemId) : null;
                    if (itemId && item && item.kind !== "potion" && !item.unsellable) {
                        candidates.push({ key: slot, id: itemId, cost: item.cost ?? 0, slot });
                    }
                }
                backpack.value.forEach((itemId, bagIndex) => {
                    const item = findItem(itemId);
                    if (item && item.kind !== "potion" && !item.unsellable) {
                        candidates.push({
                            key: `bag-${bagIndex}`,
                            id: itemId,
                            cost: item.cost ?? 0,
                            bagIndex,
                        });
                    }
                });
                const dp: { sum: number; picks: Candidate[] }[] = Array.from(
                    { length: 5 },
                    () => ({ sum: Infinity, picks: [] }),
                );
                dp[0] = { sum: 0, picks: [] };
                for (const cand of candidates) {
                    const value = Math.max(0, cand.cost);
                    if (value <= 0) continue;
                    for (let s = 4; s >= 0; s -= 1) {
                        const cur = dp[s]!;
                        if (cur.sum === Infinity) continue;
                        const ns = Math.min(4, s + value);
                        const nextSum = cur.sum + value;
                        if (nextSum < dp[ns]!.sum) {
                            dp[ns] = { sum: nextSum, picks: [...cur.picks, cand] };
                        }
                    }
                }
                const plan = dp[4]!;
                if (plan.sum === Infinity) {
                    pushLog("凑不出总价值 ≥4 的战利品与装备，无法避战！", "bad");
                    story.value = null;
                    await beginCombat(king, { opener: "enemy" });
                    break;
                }
                const bagIndexes: number[] = [];
                for (const pick of plan.picks) {
                    if (pick.slot) {
                        if (gear.value[pick.slot] === pick.id) gear.value[pick.slot] = null;
                    } else if (pick.bagIndex !== undefined) {
                        bagIndexes.push(pick.bagIndex);
                    }
                }
                bagIndexes.sort((a, b) => b - a).forEach((bagIndex) => backpack.value.splice(bagIndex, 1));
                pushLog(
                    `献上买路财：${plan.picks
                        .map((pick) => `${findItem(pick.id)?.name ?? pick.id}（${pick.cost} 金）`)
                        .join("、")}，共 ${plan.sum} 金，哥布林王放你通行`,
                    "good",
                );
                break;
            }
            case "f1-story-magic-mirror": {
                if (index === 0) {
                    const value = (await rollOnTable(1, "neutral"))[0]!;
                    if (value <= 2) {
                        pushLog(`魔镜 d6 → ${value}：踏入镜面后与敌人对峙`, "bad");
                        const enemyId = drawEnemy();
                        const def = enemyId ? findEnemy(enemyId) : null;
                        if (def) {
                            story.value = null;
                            await beginCombat(def, { lifeBonus: level.value, opener: "enemy" });
                        } else {
                            pushLog("敌人牌堆已空，镜中空无一人", "info");
                        }
                    } else if (value <= 4) {
                        carryBonus.value += 1;
                        pushLog(
                            `魔镜 d6 → ${value}：身体稍变大，永久最大负重 +1（现为 ${encumbrance.value}）`,
                            "good",
                        );
                    } else {
                        const removed = dungeonDeck.value.splice(0, 4);
                        dungeonDiscard.value.push(...removed);
                        pushLog(
                            `魔镜 d6 → ${value}：弃置地下城牌堆接下来的 ${removed.length} 张牌（不可查看）`,
                            "info",
                        );
                    }
                } else {
                    energy.value = Math.max(0, energy.value - 1);
                    pushLog("无视镜面：失去 1 点能量", "info");
                }
                break;
            }
            case "s5-liuru-story-amnesia": {
                // 失忆症：随机翻掉一项技能，本层无法使用
                if (!skills.value.length) {
                    pushLog("失忆症：你没有技能可以遗忘", "info");
                    break;
                }
                const picked = skills.value[randint(0, skills.value.length - 1, rng)]!;
                blindedSkill.value = picked;
                pushLog(
                    `失忆症：本层无法使用「${findSkill(picked)?.name ?? picked}」，进入下一层后换成另一项`,
                    "bad",
                );
                break;
            }
            case "s5-liuru-story-gold-rush": {
                goldRush.value = true;
                pushLog("淘金热：之后击败敌人只获得 1 枚金币，不再获得战利品卡", "bad");
                break;
            }
            default:
                applyEffectText(findStory(id)?.choices[index]?.effect ?? ""); break;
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
        // 海盗格拉尔（S5 随从）：带着 11 枚以上金币抵达营地要掷 1d6
        if (hasFollower("s5-follower-grall") && gold.value >= 11) {
            const face = roll(1)[0]!;
            pushLog(
                `格拉尔：看你带着 ${gold.value} 枚金币，掷出 ${face}`,
                face === 1 ? "bad" : "info",
            );
            if (face === 1) {
                gold.value = 0;
                pushLog("格拉尔抢走了你所有的金币（本作近似：他只劫财，不与你交战）", "bad");
                changeFollowerMorale("s5-follower-grall", -1, "他抢走了你的金币", { lock: true });
            }
        }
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
            if (blessingBlocked("祭坛祈祷")) return;
            const kinds: BlessingKind[] = ["life", "energy", "cure"];
            for (let i = 0; i < count; i++) blessings.value.push(kinds[randint(1, 3, rng) - 1]!);
            pushLog(
                `祈祷：获得 ${count} 枚祝福标记${brooch ? "（忏悔胸针 +1）" : ""}${envBonus ? "（焦热荒地 +2）" : ""}`,
                "good",
            );
        } else {
            const pair = await rollOnTable(2, "neutral");
            const d1 = pair[0]!;
            const d2 = pair[1]!;
            // 1d6-1d6 表示两骰差值（恒不为负）
            const cure = Math.abs(d1 - d2);
            poison.value = Math.max(0, poison.value - cure);
            pushLog(`治疗：|${d1}-${d2}| = ${cure}，移除 ${cure} 层中毒`, "good");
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
        if (item.slot === "2H") {
            const off = gear.value.OH ? findItem(gear.value.OH) : null;
            return !gear.value["2H"] && !gear.value.PH && (!gear.value.OH || Boolean(off?.withTwoHanded));
        }
        if (item.slot === "OH" && item.withTwoHanded) return !gear.value.OH;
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
        if (spent > 0) {
            changeFollowerMorale("s5-follower-grall", -1, "你花费了金币", { lock: true });
        }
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
        if (spent > 0) {
            changeFollowerMorale("s5-follower-grall", -1, "你花费了金币", { lock: true });
        }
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
        if (id === FANNY_PACK_ID) {
            pushLog("腰包已始终装备，不能出售", "bad");
            return;
        }
        if (findItem(id)?.unsellable) {
            pushLog(`「${findItem(id)?.name ?? "物品"}」必须保留，不能出售`, "bad");
            return;
        }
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

    /** 翡翠（战利品传说）：在商人处弃掉翡翠，免费拿走货架上一件商品 */
    function takeWithEmerald(id: string) {
        const current = interact.value;
        if (!current || current.kind !== "merchant") return;
        const emeraldIndex = backpack.value.indexOf("s1-item-emerald");
        if (emeraldIndex < 0) return;
        const lot = current.shop.find((entry) => entry.id === id && !entry.sold);
        if (!lot) return;
        backpack.value.splice(emeraldIndex, 1);
        lot.sold = true;
        // 已经放进购物车的同款一起清掉，避免结账时重复购买
        delete shopCart.value[id];
        gainItem(id);
        pushLog(`翡翠：弃掉翡翠，免费获得「${findItem(id)?.name ?? "物品"}」`, "good");
        save();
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
        if (id === FANNY_PACK_ID) {
            fannyPack.value = id;
            pushLog(`获得 ${item.name}（始终装备，背包里最重的 3 件物品不计负重）`, "good");
            announceGain(id);
            return;
        }
        if (item.kind === "potion" || item.slot === "AS") {
            backpack.value.push(id);
            pushLog(`获得 ${item.name}（放入背包）`, "good");
        } else {
            equip(id);
        }
        if (weight.value > encumbrance.value) {
            pushLog(`负重 ${weight.value}/${encumbrance.value}，已超重，需要丢弃或卖东西`, "bad");
        }
        announceGain(id);
    }

    /** 从背包装备一件物品 */
    function equipFromBag(id: string) {
        if (id === FANNY_PACK_ID) return;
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
        if (id === FANNY_PACK_ID) {
            pushLog("腰包已始终装备，不能丢弃", "bad");
            return;
        }
        const index = backpack.value.indexOf(id);
        if (index < 0) return;
        if (findItem(id)?.unsellable) {
            pushLog(`「${findItem(id)?.name ?? "物品"}」必须保留，不能丢弃`, "bad");
            save();
            return;
        }
        backpack.value.splice(index, 1);
        pushLog(`丢弃 ${findItem(id)?.name ?? "物品"}`, "bad");
        save();
    }

    /** 学习某技能需要的墓园敌人卡数量：与角色专长相符 3 张，跨专长 5 张 */
    function skillLearnCost(id: string): number {
        const skill = findSkill(id);
        if (!skill) return 3;
        return skill.specialty === heroSpecialty.value ? 3 : 5;
    }

    const learnable = computed(() => {
        if (graveyard.value.length < 3 || skills.value.length >= 5) return [];
        return SKILLS.filter(
            (skill) =>
                !skills.value.includes(skill.id) &&
                (!skill.pack || expansions.value.includes(skill.pack)),
        );
    });

    /** 学习技能：专长相符消耗 3 张敌人卡，跨专长消耗 5 张 */
    function learnSkill(id: string) {
        if (skills.value.includes(id)) return;
        const skill = findSkill(id);
        if (!skill) return;
        const cost = skillLearnCost(id);
        if (graveyard.value.length < cost) {
            pushLog(
                `学习「${skill.name}」需要 ${cost} 张敌人卡（墓园现有 ${graveyard.value.length} 张）`,
                "bad",
            );
            return;
        }
        graveyard.value.splice(0, cost);
        skills.value.push(id);
        pushLog(
            `用 ${cost} 张敌人卡学会「${skill.name}」（${cost === 3 ? "专长相符" : "跨专长"
            }）：${skill.text}`,
            "good",
        );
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
            item.avoidUndeadAttack ||
            item.refillableHeal ||
            item.witchesBread ||
            item.holyGrenade ||
            item.lifeCapsule,
        );

    async function useItem(id: string) {
        const index = backpack.value.indexOf(id);
        if (index < 0) return;
        const item = findItem(id);
        if (!item) return;

        // 水壶（余烬王座）：每层一次饮用回血，卡牌不消耗
        if (item.refillableHeal) {
            if (perLevel.value.waterskin >= 1) {
                pushLog("水壶：本层已经喝空了，可在营地重新灌满", "info");
                return;
            }
            perLevel.value.waterskin += 1;
            const before = life.value;
            life.value = Math.min(maxLife.value, life.value + item.refillableHeal);
            pushLog(`水壶：恢复 ${life.value - before} 点生命（本层已用，不消耗此牌）`, "good");
            save();
            return;
        }
        // 女巫面包（玛莉西亚的藏身处）：弃掉所有祝福换能量
        if (item.witchesBread) {
            const count = blessings.value.length;
            blessings.value = [];
            energy.value = Math.min(maxEnergy.value, energy.value + count);
            backpack.value.splice(index, 1);
            pushLog(`女巫面包：弃掉 ${count} 枚祝福标记，获得 ${count} 点能量`, "good");
            save();
            return;
        }
        // 狼血药剂（倈儒扩展）：+3 生命 +3 能量，可超过上限；战斗结束后裁剪并道德 −1
        if (item.overshoot) {
            backpack.value.splice(index, 1);
            life.value += item.overshoot.life;
            energy.value += item.overshoot.energy;
            if (item.overshoot.morality) baseMorality.value += item.overshoot.morality;
            const c = combat.value;
            if (c) {
                c.overflow = true;
                pushLog(
                    `狼血药剂：生命 +${item.overshoot.life}、能量 +${item.overshoot.energy}（可超上限，战斗结束后裁剪）`,
                    "good",
                );
            } else {
                life.value = Math.min(maxLife.value, life.value);
                energy.value = Math.min(maxEnergy.value, energy.value);
                pushLog(
                    `狼血药剂：生命 +${item.overshoot.life}、能量 +${item.overshoot.energy}，道德值 ${item.overshoot.morality ?? 0} 格`,
                    "good",
                );
            }
            save();
            return;
        }
        // 潜能能量 / 吸收药水（倈儒扩展）：战斗中弃掉，每躲过一次攻击触发
        if (item.dodgeEnergy || item.dodgeAttackBonus) {
            const c = combat.value;
            if (!c) {
                pushLog(`${item.name}：只能在战斗中使用`, "bad");
                return;
            }
            backpack.value.splice(index, 1);
            if (item.dodgeEnergy) c.dodgeEnergy = item.dodgeEnergy;
            if (item.dodgeAttackBonus) c.dodgeAttackBonus = item.dodgeAttackBonus;
            pushLog(
                `${item.name}：每躲过一次攻击，${item.dodgeEnergy ? `回复 ${item.dodgeEnergy} 点能量` : `攻击 +${item.dodgeAttackBonus} 点伤害`
                }`,
                "good",
            );
            save();
            return;
        }
        // 神之炸弹（倈儒扩展）：使用即死亡，但消灭当前敌人
        if (item.suicideBomb) {
            const c = combat.value;
            backpack.value.splice(index, 1);
            if (c) {
                c.life = 0;
                pushLog("神之炸弹：轰的一声，眼前的敌人被消灭", "bad");
                defeatEnemy();
            } else {
                pushLog("神之炸弹：没有敌人可炸，你只是死了", "bad");
            }
            life.value = 0;
            checkDeath();
            save();
            return;
        }
        // 沉默药水（倈儒扩展）：战斗中弃掉，封锁敌人的特殊能力
        if (item.silenceEnemyAbility) {
            const c = combat.value;
            if (!c) {
                pushLog("沉默药水：只能在战斗中使用", "bad");
                return;
            }
            if (c.boss) {
                pushLog("沉默药水：对最终首领无效", "bad");
                return;
            }
            backpack.value.splice(index, 1);
            c.silenced = true;
            pushLog(`沉默药水：${c.name} 的特殊能力被封锁`, "good");
            save();
            return;
        }
        // 生命胶囊（F1）：弃掉此牌，掷 2d6 并恢复等量的生命（装备期间最大生命 +2 由 maxLife 计算）
        if (item.lifeCapsule) {
            const dice = await rollOnTable(2, "neutral");
            backpack.value.splice(index, 1);
            const roll = dice[0]! + dice[1]!;
            life.value = Math.min(maxLife.value, life.value + roll);
            pushLog(
                `生命胶囊：弃掉此牌，2d6 [${dice[0]} + ${dice[1]}] → 恢复至 ${life.value}/${maxLife.value} 生命（最大生命加成随牌移除）`,
                "good",
            );
            save();
            return;
        }
        // 圣手雷：立刻击败基础生命 ≤6 的敌人
        if (item.holyGrenade) {
            const c = combat.value;
            const enemy = c ? findEnemy(c.enemyId) : null;
            if (!c || !enemy || enemy.life > item.holyGrenade) {
                pushLog(`圣手雷：只对基础生命 ≤${item.holyGrenade} 的敌人有效`, "bad");
                return;
            }
            backpack.value.splice(index, 1);
            c.life = 0;
            pushLog(`圣手雷：立即击败「${enemy.name}」`, "good");
            defeatEnemy();
            return;
        }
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
            // 爆炎弹 / 冰霜碎片 / 圣水：对相应弱点的敌人额外伤害
            const weaknessDef = findEnemy(c.enemyId);
            if (item.bonusVs && item.bonusVs.weak === c.weak) {
                let bonus = item.bonusVs.value;
                // 亡者之王：对亡灵的额外伤害减半
                if (weaknessDef?.halveUndeadBonus && c.weak === "undead") {
                    bonus = Math.floor(bonus / 2);
                    extraNote += "（亡者之王：额外伤害减半）";
                }
                damage += bonus;
                extraNote += `（弱点 +${bonus}）`;
            }
            // 寒冰法典：使用「冰霜碎片」时伤害翻倍
            if (item.frostShardDouble && item.id === "base-item-frost-shard") {
                damage *= 2;
                extraNote += "（寒冰法典：伤害翻倍）";
            }
            // 狼人（倈儒扩展）：被月刃匕首或命运硬币一击即死
            const wolfDef = findEnemy(c.enemyId);
            if (wolfDef?.diesToItems?.includes(item.id)) {
                damage = c.life;
                extraNote += `（${wolfDef.name} 被一击消灭）`;
            }
            // 佐加尔（A7）：免疫火焰与冰霜属性的攻击（寒冰斧、余烬长剑等）
            const targetDef = findEnemy(c.enemyId);
            if (targetDef?.immuneFireIce) {
                const element = /frost|寒冰|冰霜/.test(`${item.id} ${item.name}`)
                    ? "冰霜"
                    : /ember|flame|fire|余烬|火焰/.test(`${item.id} ${item.name}`)
                        ? "火焰"
                        : null;
                if (element) {
                    damage = 0;
                    extraNote += `（${targetDef.name} 免疫${element}攻击）`;
                }
            }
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
        // 消耗品：回血 / 回能量 / 中毒 / 解毒可能同时出现在同一张牌上（温娜的解药、荧光蘑菇）
        if (item.heal || item.energyGain || item.curePoison || item.poisonGain) {
            const parts: string[] = [];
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
                parts.push(`恢复 ${item.heal + bonus} 点生命`);
            }
            if (item.energyGain) {
                energy.value = Math.min(maxEnergy.value, energy.value + item.energyGain);
                parts.push(`能量 +${item.energyGain}`);
            }
            if (item.curePoison) {
                const cure = hasSkill(skills.value, "base-skill-herbalism")
                    ? poison.value
                    : Math.min(poison.value, item.curePoison);
                poison.value = Math.max(0, poison.value - cure);
                parts.push(`移除 ${cure} 层中毒`);
            }
            if (item.poisonGain) {
                gainPoison(item.poisonGain, item.name);
                parts.push(`中毒副作用 +${item.poisonGain}`);
            }
            backpack.value.splice(index, 1);
            pushLog(`使用 ${item.name}：${parts.join("，")}`, item.poisonGain ? "bad" : "good");
            checkDeath();
            checkPoison();
            save();
            return;
        }
        if (item.id === "s1-item-coin-of-fate") {
            pushLog("命运硬币：需要在抽取剧情卡时使用", "info");
            return;
        }
        if (item.id === "s1-item-emerald") {
            pushLog("翡翠：只能在商人处换取商品", "info");
            return;
        }
        if (item.id === "a2-item-mortelba-orb") {
            pushLog("莫特巴尔之球：翻出遭遇战卡后，可在处理前查看牌堆顶的敌人", "info");
            return;
        }
        if (item.id === "s1-item-skull") {
            pushLog("头骨：战斗中掷完攻击骰后可选择重掷全部骰子（每层一次）", "info");
            return;
        }
        if (item.preShotPerLevel) {
            pushLog("格拉斯戈之刺：敌人初始攻击前可射出一箭（每层一次）", "info");
            return;
        }
        if (item.bootsOfHaste) {
            pushLog("疾行靴：遭遇战时自动抢先手（每层一次）", "info");
            return;
        }
        if (item.drainBlockPerLevel) {
            pushLog("汲取之盾：战斗中承受初始伤害前可用（每层一次）", "info");
            return;
        }
        if (item.cloakAvoidLife) {
            pushLog(
                `邪教徒斗篷：面对基础生命 ≤${item.cloakAvoidLife} 的敌人时，可在战斗面板避开战斗（每层一次）`,
                "info",
            );
            return;
        }
        if (item.undeadPotion) {
            pushLog("亡灵药水：只能在战斗中弃掉使用", "info");
            return;
        }
        if (item.luckyPotion) {
            pushLog("幸运药水：掷完骰子后可选择弃掉，重掷己方或敌方的全部骰子", "info");
            return;
        }
        if (item.magicAcorn) {
            pushLog("魔法橡果：只能在战斗中弃掉，击败除首领外的任何敌人", "info");
            return;
        }
        if (item.lifeCapsule) {
            pushLog("生命胶囊：弃掉后掷 2d6 恢复等量生命", "info");
            return;
        }
        if (item.freeItemWeight) {
            pushLog(
                `腰包：已始终装备，背包里最重的 ${item.freeItemWeight} 件物品不计负重（无法使用或卸下）`,
                "info",
            );
            return;
        }
        if (item.greedyStrike) {
            pushLog("贪婪双手剑：攻击时可花 1 金币多掷 1 颗骰子", "info");
            return;
        }
        if (item.withTwoHanded) {
            pushLog("塔尔霍夫小圆盾：可装备在副手，与双手武器同时使用", "info");
            return;
        }
        if (item.seersBladePeek) {
            pushLog("先知之刃：装备在主手时，击败敌人后自动查看敌人牌堆下一张", "info");
            return;
        }
        if (item.unsellable) {
            pushLog(`「${item.name}」必须保留，不能丢弃或出售`, "info");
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


    /* ------------------------------------------------ A5 / A6 的战斗与攀爬交互 */

    /** 格拉斯戈之刺：每层一次，承受初始伤害前先射一箭造成 1d6 伤害 */
    async function fireSting() {
        const c = combat.value;
        if (!c || c.step !== "initial" || diceRolling.value) return;
        if (!allItems.value.includes("a5-item-glasgow-thorn") || perLevel.value.sting >= 1) return;
        perLevel.value.sting += 1;
        const hit = (await rollOnTable(1, "player"))[0]!;
        if (combat.value !== c) return;
        c.life = Math.max(0, c.life - hit);
        c.lines.push(`格拉斯戈之刺：先射一箭 d6 → ${hit}，造成 ${hit} 点伤害`);
        pushLog(`格拉斯戈之刺：初始伤害前射出一箭，造成 ${hit} 点`, "good");
        if (c.life <= 0) defeatEnemy();
        else save();
    }

    /** 生命汲取：战斗开始前花 2 能量，1d6 伤害并回复 1d6 生命 */
    async function useLifeDrain() {
        const c = combat.value;
        if (!c || diceRolling.value) return;
        if (c.step !== "initial" && c.step !== "player") return;
        if (!hasSkill(skills.value, "a6-skill-life-drain") || energy.value < 2) return;
        energy.value -= 2;
        const value = (await rollOnTable(1, "player"))[0]!;
        if (combat.value !== c) return;
        c.life = Math.max(0, c.life - value);
        const before = life.value;
        life.value = Math.min(maxLife.value, life.value + value);
        c.lines.push(`生命汲取 d6 → ${value}：敌人 -${value} 生命，你 +${life.value - before} 生命`);
        pushLog(
            `生命汲取：消耗 2 点能量，造成 ${value} 点伤害并恢复 ${life.value - before} 点生命`,
            "good",
        );
        if (c.life <= 0) defeatEnemy();
        else save();
    }

    /** 堕落战士 / 亡灵宝箱怪：花 1 枚祝福标记避战，并把敌人卡洗回牌库 */
    function avoidWithBlessing() {
        const c = combat.value;
        if (!c || !blessings.value.length) return;
        const def = findEnemy(c.enemyId);
        if (!def?.blessingAvoid) return;
        blessings.value.pop();
        enemyDeck.value.push(c.enemyId);
        extraStrike.value = false;
        combat.value = null;
        pushLog(`花费 1 枚祝福标记避开「${def.name}」，该敌人卡洗回牌库`, "good");
        if (revealed.value) finishCard(revealed.value.id);
        else endTurn();
    }

    /** 宝箱怪等：花费口粮 / 金币贿赂避战，并把敌人卡洗回牌库 */
    function bribeEnemy() {
        const c = combat.value;
        if (!c) return;
        const def = findEnemy(c.enemyId);
        const cost = def?.bribe;
        if (!cost) return;
        const needRations = cost.rations ?? 0;
        const needGold = cost.gold ?? 0;
        if (rations.value < needRations || gold.value < needGold) {
            pushLog("口粮或金币不足，无法贿赂", "bad");
            return;
        }
        rations.value -= needRations;
        gold.value -= needGold;
        enemyDeck.value.push(c.enemyId);
        extraStrike.value = false;
        combat.value = null;
        const paid = [
            ...(needRations ? [`${needRations} 份口粮`] : []),
            ...(needGold ? [`${needGold} 枚金币`] : []),
        ].join("和");
        pushLog(`花费 ${paid}贿赂「${def!.name}」，避开战斗并将其洗回牌库`, "good");
        if (revealed.value) finishCard(revealed.value.id);
        else endTurn();
    }

    /** 魅魔莉姆（S5 随从）：送礼物提升好感 */
    function giftRim() {
        if (!hasFollower("s5-follower-rim")) return;
        if (rimHearts.value >= 3) {
            pushLog("魅魔莉姆：好感度已经满了", "info");
            return;
        }
        if (gold.value < 2) {
            pushLog("魅魔莉姆：送礼需要 2 金币", "bad");
            return;
        }
        gold.value -= 2;
        rimHearts.value += 1;
        const state = followerOf("s5-follower-rim");
        if (state) {
            state.morale = rimHearts.value;
            state.cap = 3;
        }
        pushLog(`魅魔莉姆：收下礼物，好感度 ${rimHearts.value}/3`, "good");
        save();
    }

    /** 魅魔莉姆（S5 随从）：营地消耗 1 点体力恢复 2 点生命 */
    function rimHeal() {
        if (!hasFollower("s5-follower-rim")) return;
        if (energy.value < 1) {
            pushLog("魅魔莉姆：需要 1 点体力", "bad");
            return;
        }
        energy.value -= 1;
        const before = life.value;
        life.value = Math.min(maxLife.value, life.value + 2);
        pushLog(`魅魔莉姆：在营地为你恢复 ${life.value - before} 点生命`, "good");
        save();
    }

    /** 相位移动（倈儒扩展）：每层一次，消耗 1 点能量，在敌人反击时尝试闪避 */
    function usePhaseShift() {
        const c = combat.value;
        if (!c || c.step !== "counter") return;
        if (!isSkillActive("s5-liuru-skill-phase-shift")) return;
        if (perLevel.value.phaseShift >= 1) return;
        if (energy.value < 1) {
            pushLog("相位移动：能量不足", "bad");
            return;
        }
        perLevel.value.phaseShift += 1;
        energy.value -= 1;
        const face = roll(1)[0]!;
        c.phaseShift = face;
        pushLog(`相位移动 d6 → ${face}：5 或 6 可闪避这次反击`, "info");
        save();
    }

    /** 狂怒拳（倈儒扩展）：每层一次，消耗 1 点能量打出 3 点伤害 */
    function useRageFist() {
        const c = combat.value;
        if (!c || c.step !== "player") return;
        if (!isSkillActive("s5-liuru-skill-rage-fist")) return;
        if (perLevel.value.rageFist >= 1) return;
        if (energy.value < 1) {
            pushLog("狂怒拳：能量不足", "bad");
            return;
        }
        if (c.life > 3) {
            pushLog("狂怒拳：敌人生命高于 3 点，无法一击击败", "bad");
            return;
        }
        perLevel.value.rageFist += 1;
        energy.value -= 1;
        pushLog("狂怒拳：消耗 1 点能量，造成 3 点伤害", "good");
        c.life = 0;
        defeatEnemy();
    }

    /** 迅不可视（倈儒扩展）：每层一次移除一张只有 1 只眼睛的剧情卡 */
    function useBlur() {
        if (!isSkillActive("s5-liuru-skill-blur")) return;
        if (perLevel.value.blur >= 1) return;
        const index = storyDeck.value.findIndex((id) => (findStory(id)?.eyes ?? 0) === 1);
        if (index < 0) {
            pushLog("迅不可视：剧情牌堆里没有 1 只眼睛的剧情卡", "info");
            return;
        }
        const [removed] = storyDeck.value.splice(index, 1);
        perLevel.value.blur += 1;
        pushLog(`迅不可视：移除了剧情卡「${findStory(removed!)?.name ?? removed}」`, "good");
        save();
    }

    /** 黑暗技艺（倈儒扩展）：每层一次，道德值 −1，把一瓶药剂换成另一瓶 */
    function useDarkArts() {
        if (!isSkillActive("s5-liuru-skill-dark-arts")) return;
        if (perLevel.value.darkArts >= 1) return;
        const index = backpack.value.findIndex((id) => findItem(id)?.kind === "potion");
        if (index < 0) {
            pushLog("黑暗技艺：背包里没有药剂", "bad");
            return;
        }
        perLevel.value.darkArts += 1;
        baseMorality.value -= 1;
        const replaced = drawPotion();
        if (replaced) {
            backpack.value.splice(index, 1, replaced);
            pushLog(
                `黑暗技艺：把药剂转换成「${findItem(replaced)?.name ?? replaced}」（道德值 −1 格）`,
                "good",
            );
        }
        save();
    }

    /** 莫洛克（腰包扩展）：弃掉一张火把或消耗一次油灯，直接击败它 */
    function useTorchKill() {
        const c = combat.value;
        if (!c) return;
        const def = findEnemy(c.enemyId);
        if (!def?.torchKill || c.boss) return;
        const torch = backpack.value.indexOf("base-item-torch");
        if (torch >= 0) {
            backpack.value.splice(torch, 1);
            pushLog("弃掉火把，直接击败莫洛克", "good");
            c.life = 0;
            defeatEnemy();
            return;
        }
        if (allItems.value.includes("base-item-oil-lamp") && perLevel.value.peekDungeon < 1) {
            perLevel.value.peekDungeon += 1;
            pushLog("消耗一次油灯，直接击败莫洛克", "good");
            c.life = 0;
            defeatEnemy();
            return;
        }
        pushLog("没有火把，也没有可用的油灯", "bad");
    }

    /** 汲取之盾（A7）：每层一次，完全格挡一次初始伤害并恢复 3 点生命 */
    function drainBlock() {
        const c = combat.value;
        if (!c || c.step !== "initial" || diceRolling.value) return;
        if (!allItems.value.includes("a7-item-shield-of-drain") || perLevel.value.drainShield >= 1) return;
        perLevel.value.drainShield += 1;
        const before = life.value;
        life.value = Math.min(maxLife.value, life.value + 3);
        c.lines.push(`汲取之盾：完全格挡了这次初始伤害，并恢复 ${life.value - before} 点生命`);
        pushLog(
            `汲取之盾：完全格挡初始伤害并恢复 ${life.value - before} 点生命（每层一次）`,
            "good",
        );
        c.step = "player";
        c.energy = 0;
        c.round = 1;
        save();
    }

    /** 邪教徒斗篷（A7）：每层一次，避开与基础生命 ≤5 的敌人的任何战斗 */
    function avoidWithCloak() {
        const c = combat.value;
        if (!c) return;
        const def = findEnemy(c.enemyId);
        const limit = findItem("a7-item-cultist-cloak")?.cloakAvoidLife ?? 0;
        if (!def || !limit || def.life > limit) return;
        if (!allItems.value.includes("a7-item-cultist-cloak") || perLevel.value.cloak >= 1) return;
        perLevel.value.cloak += 1;
        enemyDeck.value.push(c.enemyId);
        extraStrike.value = false;
        combat.value = null;
        pushLog(
            `邪教徒斗篷：避开与「${def.name}」的战斗，该敌人卡洗回牌库（每层一次）`,
            "good",
        );
        if (revealed.value) finishCard(revealed.value.id);
        else endTurn();
    }

    /** 亡灵药水（F1）：弃掉此牌——消灭基础生命 ≤5 的亡灵，或把任意敌人变成亡灵弱点 */
    function useUndeadPotion(mode: "kill" | "mark") {
        const c = combat.value;
        if (!c) return;
        const def = findEnemy(c.enemyId);
        const index = backpack.value.indexOf("f1-item-undead-potion");
        if (!def || index < 0) return;
        if (mode === "kill") {
            if (def.weak !== "undead" || def.life > 5) {
                pushLog("亡灵药水：只能消灭基础生命 ≤5 的亡灵敌人", "bad");
                return;
            }
            backpack.value.splice(index, 1);
            c.life = 0;
            pushLog(`亡灵药水：弃掉药水，立刻消灭「${def.name}」`, "good");
            defeatEnemy();
            return;
        }
        backpack.value.splice(index, 1);
        c.weak = "undead";
        c.lines.push("亡灵药水：当前敌人的弱点变为亡灵");
        pushLog(`亡灵药水：弃掉药水，「${def.name}」的弱点变为亡灵`, "good");
        save();
    }

    /** 魔法橡果（F1）：弃掉此牌，击败除首领外的任何敌人 */
    function useMagicAcorn() {
        const c = combat.value;
        if (!c) return;
        const index = backpack.value.indexOf("f1-item-magic-acorn");
        if (index < 0) return;
        if (c.boss) {
            pushLog("魔法橡果：对首领无效", "bad");
            return;
        }
        backpack.value.splice(index, 1);
        c.life = 0;
        pushLog(`魔法橡果：弃掉此牌，直接击败「${c.name}」`, "good");
        defeatEnemy();
    }

    /** 鞭子：跳过敌人反击，立即再攻击一次 */
    function whipAgain() {
        const c = combat.value;
        if (!c || !extraStrike.value) return;
        extraStrike.value = false;
        c.energy = 0;
        c.step = "player";
        c.lines.push("鞭子：立即再攻击一次");
        pushLog("鞭子：跳过敌人反击，立即再攻击一次", "good");
        save();
    }

    /** 险峻陡坡：一次攀爬掷骰；返回是否登顶（或已经无法继续） */
    async function climbRoll(): Promise<boolean> {
        const value = (await rollOnTable(1, "neutral"))[0]!;
        if (value === 1) {
            const hurt = level.value + 2;
            life.value = Math.max(0, life.value - hurt);
            pushLog(`险峻陡坡 d6 → 1：滑落重伤，失去 ${hurt} 点生命`, "hurt");
        } else if (value <= 3) {
            energy.value = Math.max(0, energy.value - 1);
            pushLog("险峻陡坡 d6 → 2/3：险些坠落，失去 1 点能量", "bad");
        } else if (value <= 5) {
            gold.value += 1;
            pushLog("险峻陡坡 d6 → 4/5：未登顶，但发现 1 枚金币", "good");
        } else {
            gold.value += level.value;
            pushLog(
                `险峻陡坡 d6 → 6：成功登顶！获得 ${level.value} 枚金币、1 张战利品与 1 瓶药剂`,
                "good",
            );
            const loot = drawLootLucky();
            if (loot) gainItem(loot);
            const potion = drawPotion();
            if (potion) gainItem(potion);
        }
        checkDeath();
        checkPoison();
        return value === 6 || phase.value === "over";
    }

    /** 险峻陡坡：再攀一次 */
    async function climbAgain() {
        if (!climbAsk.value) return;
        const done = await climbRoll();
        if (done || phase.value === "over") {
            climbAsk.value = false;
            afterStory();
        }
        save();
    }

    /** 险峻陡坡：收手离开 */
    function stopClimb() {
        if (!climbAsk.value) return;
        climbAsk.value = false;
        pushLog("险峻陡坡：收手转身离开", "info");
        afterStory();
        save();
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
        dungeonDeck.value = shuffle([...dungeonDeck.value, ...dungeonDiscard.value], rng);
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
        // 毒素：瘟疫缠身时按现有层数再获得一倍；坚韧：进入新层级时毒素不再扩散
        if (burdenDef.value?.effect === "plague" && poison.value > 0) {
            gainPoison(poison.value, "瘟疫发作");
        } else if (hasSkill(skills.value, "s1-skill-resilience")) {
            if (poison.value > 0) pushLog("坚韧：进入新的层级，毒素不再扩散", "good");
        } else if (poison.value >= 2) {
            gainPoison(Math.floor(poison.value / 2), "毒素扩散");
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

        // 层级结束抽一张剧情卡（亡者墓穴 / 命运硬币会抽 2 选 1，或先询问硬币）
        const id = pickStorySource();
        if (storyPick.value || coinAsk.value) return;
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
        pushLog(`击败 ${combat.value?.name ?? "BOSS"}，得分 ${score.total} 分`, "good");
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
        if (replayMode.value) return;
        const boss = pickBoss(graveyard.value);
        const added = useIronHelmRecord().add({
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
        lastRecord.value = added;
    }

    /* ------------------------------------------------------------ 存档 */

    function snapshot() {
        return {
            version: SAVE_VERSION,
            savedAt: Date.now(),
            seed: seed.value,
            rngStep,
            actions: clone(actions.value),
            rolls: clone(rollLog.value),
            phase: phase.value,
            heroId: heroId.value,
            expansions: expansions.value,
            burden: burden.value,
            life: life.value,
            maxLife: baseMaxLife.value,
            energy: energy.value,
            maxEnergy: maxEnergy.value,
            rations: rations.value,
            gold: gold.value,
            poison: poison.value,
            morality: baseMorality.value,
            blessings: blessings.value,
            level: level.value,
            turn: turn.value,
            totalTurns: totalTurns.value,
            gear: gear.value,
            backpack: backpack.value,
            fannyPack: fannyPack.value,
            skills: skills.value,
            graveyard: graveyard.value,
            eyes: eyes.value,
            enemyDeck: enemyDeck.value,
            lootDeck: lootDeck.value,
            potionDeck: potionDeck.value,
            storyDeck: storyDeck.value,
            dungeonDeck: dungeonDeck.value,
            dungeonDeck2: dungeonDeck2.value,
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
            enemyPeek: enemyPeek.value,
            coinAsk: coinAsk.value,
            climbAsk: climbAsk.value,
            extraStrike: extraStrike.value,
            seersPeek: seersPeek.value,
            carryBonus: carryBonus.value,
        };
    }

    function save() {
        if (replayMode.value) return;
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
            cancelReplayRolls();
            replayMode.value = false;
            applyingReplay = false;
            replayFrames.value = [];
            replayIndex.value = 0;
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
            baseMaxLife.value = data.maxLife;
            energy.value = data.energy;
            maxEnergy.value = data.maxEnergy;
            rations.value = data.rations;
            gold.value = data.gold;
            poison.value = data.poison;
            baseMorality.value = data.morality ?? 0;
            blessings.value = data.blessings ?? [];
            level.value = data.level;
            turn.value = data.turn;
            totalTurns.value = data.totalTurns ?? 0;
            gear.value = data.gear ?? { ...EMPTY_GEAR };
            backpack.value = ((data.backpack ?? []) as string[]).filter(
                (id) => id !== FANNY_PACK_ID,
            );
            fannyPack.value = data.fannyPack ?? (data.backpack?.includes(FANNY_PACK_ID) ? FANNY_PACK_ID : null);
            skills.value = data.skills ?? [];
            graveyard.value = data.graveyard ?? [];
            eyes.value = data.eyes ?? 0;
            enemyDeck.value = data.enemyDeck ?? buildEnemyDeck(expansions.value);
            lootDeck.value = data.lootDeck ?? buildLootDeck(expansions.value);
            potionDeck.value = data.potionDeck ?? buildPotionDeck();
            storyDeck.value = data.storyDeck ?? buildStoryDeck(expansions.value);
            dungeonDeck.value = data.dungeonDeck ?? buildDungeonDeck(expansions.value);
            dungeonDeck2.value = data.dungeonDeck2 ?? buildDungeonDeck2(expansions.value);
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
            enemyPeek.value = data.enemyPeek ?? null;
            coinAsk.value = Boolean(data.coinAsk);
            climbAsk.value = Boolean(data.climbAsk);
            extraStrike.value = Boolean(data.extraStrike);
            luckyAsk.value = null;
            seersPeek.value = data.seersPeek ?? null;
            carryBonus.value = Number(data.carryBonus) || 0;
            log.value = [];
            logId = 0;
            if (typeof data.seed === "number" && Array.isArray(data.actions)) {
                replayValid = true;
                actions.value = data.actions;
                rollLog.value = Array.isArray(data.rolls) ? data.rolls : [];
                makeSeededRng(data.seed);
                const step = typeof data.rngStep === "number" ? Math.max(0, data.rngStep) : 0;
                for (let i = 0; i < step; i += 1) rng();
            } else {
                // 老存档没有 seed / 行动记录：无法从头重建回放
                replayValid = false;
                actions.value = [];
                rollLog.value = [];
                makeSeededRng(randomSeed());
            }
            pushLog("读取存档，继续上次的探险", "info");
            gainedShowcase.value = [];
            syncStatBaseline();
            return true;
        } catch {
            return false;
        }
    }

    function clearSave() {
        if (replayMode.value) return;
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
        gainedShowcase.value = [];
        statNotice.value = null;
        syncStatBaseline();
    }

    function reset() {
        cancelReplayRolls();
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
        enemyPeek.value = null;
        coinAsk.value = false;
        climbAsk.value = false;
        extraStrike.value = false;
        luckyAsk.value = null;
        seersPeek.value = null;
        carryBonus.value = 0;
        log.value = [];
        logId = 0;
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        actions.value = [];
        rollLog.value = [];
        lastRecord.value = null;
        gainedShowcase.value = [];
        statNotice.value = null;
        syncStatBaseline();
        clearSave();
    }

    /* ------------------------------------------------------------ 回放 */

    function captureState(): IronHelmState {
        return clone({
            phase: phase.value,
            heroId: heroId.value,
            expansions: expansions.value,
            burden: burden.value,
            life: life.value,
            maxLife: baseMaxLife.value,
            energy: energy.value,
            maxEnergy: maxEnergy.value,
            rations: rations.value,
            gold: gold.value,
            poison: poison.value,
            morality: baseMorality.value,
            blessings: blessings.value,
            level: level.value,
            turn: turn.value,
            totalTurns: totalTurns.value,
            gear: gear.value,
            backpack: backpack.value,
            fannyPack: fannyPack.value,
            skills: skills.value,
            graveyard: graveyard.value,
            eyes: eyes.value,
            log: log.value,
            enemyDeck: enemyDeck.value,
            lootDeck: lootDeck.value,
            potionDeck: potionDeck.value,
            storyDeck: storyDeck.value,
            dungeonDeck: dungeonDeck.value,
            dungeonDeck2: dungeonDeck2.value,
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
            pendingAttack: pendingAttack.value,
            rerollAsk: rerollAsk.value,
            enemyPeek: enemyPeek.value,
            coinAsk: coinAsk.value,
            climbAsk: climbAsk.value,
            extraStrike: extraStrike.value,
            luckyAsk: luckyAsk.value,
            seersPeek: seersPeek.value,
            carryBonus: carryBonus.value,
        });
    }

    function applyState(state: IronHelmState) {
        const s = clone(state);
        phase.value = s.phase;
        heroId.value = s.heroId;
        expansions.value = s.expansions;
        burden.value = s.burden;
        life.value = s.life;
        baseMaxLife.value = s.maxLife;
        energy.value = s.energy;
        maxEnergy.value = s.maxEnergy;
        rations.value = s.rations;
        gold.value = s.gold;
        poison.value = s.poison;
        baseMorality.value = s.morality;
        blessings.value = s.blessings;
        level.value = s.level;
        turn.value = s.turn;
        totalTurns.value = s.totalTurns;
        gear.value = s.gear;
        backpack.value = (s.backpack ?? []).filter((id) => id !== FANNY_PACK_ID);
        fannyPack.value = s.fannyPack ?? (s.backpack?.includes(FANNY_PACK_ID) ? FANNY_PACK_ID : null);
        skills.value = s.skills;
        graveyard.value = s.graveyard;
        eyes.value = s.eyes;
        log.value = s.log;
        enemyDeck.value = s.enemyDeck;
        lootDeck.value = s.lootDeck;
        potionDeck.value = s.potionDeck;
        storyDeck.value = s.storyDeck;
        dungeonDeck.value = s.dungeonDeck;
        dungeonDeck2.value = s.dungeonDeck2 ?? [];
        dungeonDiscard.value = s.dungeonDiscard;
        drawPair.value = s.drawPair;
        picked.value = s.picked;
        seen.value = s.seen;
        revealed.value = s.revealed;
        peekAll.value = s.peekAll;
        combat.value = s.combat;
        story.value = s.story;
        interact.value = s.interact;
        pendingBoss.value = s.pendingBoss;
        divine.value = s.divine;
        setupCart.value = s.setupCart;
        shopCart.value = s.shopCart;
        perLevel.value = s.perLevel;
        enemyPick.value = s.enemyPick;
        environment.value = s.environment;
        envDeck.value = s.envDeck;
        relicDeck.value = s.relicDeck;
        relicMode.value = s.relicMode;
        followers.value = s.followers;
        storyPick.value = s.storyPick;
        pendingAttack.value = s.pendingAttack;
        rerollAsk.value = s.rerollAsk;
        enemyPeek.value = s.enemyPeek ?? null;
        coinAsk.value = Boolean(s.coinAsk);
        climbAsk.value = Boolean(s.climbAsk);
        extraStrike.value = Boolean(s.extraStrike);
        luckyAsk.value = s.luckyAsk ?? null;
        seersPeek.value = s.seersPeek ?? null;
        carryBonus.value = Number(s.carryBonus) || 0;
        logId = s.log.reduce((max, entry) => Math.max(max, entry.id + 1), 0);
        syncStatBaseline();
    }

    const ACTION_LABELS: Record<string, string> = {
        cartChange: "调整出发装备",
        clearCart: "清空购物车",
        checkout: "出发探险",
        resolveRevealed: "结算地牢卡",
        usePeek: "偷看两张地牢卡",
        toggleRelic: "切换神器模式",
        avoidEncounter: "避开遭遇",
        enemyInitial: "敌人先攻",
        blockInitial: "格挡",
        enemyCounter: "敌人反击",
        openBlessings: "翻开祝福",
        beginBossFight: "迎战 BOSS",
        chooseStory: "做出剧情选择",
        chooseStoryPick: "选择剧情卡",
        eatGoldenMorel: "吃下金羊肚菌",
        hireFollower: "雇佣随从",
        restoreFollowerMorale: "鼓舞随从",
        dismissFollower: "遣散随从",
        shopCartChange: "挑选商品",
        clearShopCart: "清空购物车",
        checkoutShop: "商店结账",
        sell: "卖出物品",
        leaveShop: "离开商店",
        useItem: "使用物品",
        equipFromBag: "装备物品",
        unequip: "卸下装备",
        dropItem: "丢弃物品",
        learnSkill: "学习技能",
        chooseEnemyPick: "权杖选敌",
        useCoinOfFate: "命运硬币：抽 2 选 1",
        declineCoinOfFate: "命运硬币：保留硬币",
        peekEnemyTop: "莫特巴尔之球：查看牌堆顶敌人",
        takeWithEmerald: "翡翠：免费换购商品",
        fireSting: "格拉斯戈之刺：先射一箭",
        useLifeDrain: "生命汲取",
        avoidWithBlessing: "花祝福避开战斗",
        bribeEnemy: "贿赂避开战斗",
        whipAgain: "鞭子：再攻击一次",
        climbAgain: "险峻陡坡：再攀一次",
        stopClimb: "险峻陡坡：收手",
        avoidEncounter_dash: "疾行：规避地牢卡",
        drainBlock: "汲取之盾：格挡初始伤害",
        avoidWithCloak: "邪教徒斗篷：避开战斗",
        useMagicAcorn: "魔法橡果：击败敌人",
        useLuckySelf: "幸运药水：重掷己方骰子",
    };

    function replayActionLabel(act: IronHelmAction): string {
        const a = act.args ?? [];
        if (act.fn === "pickCard") {
            return a[0] === "b" ? "翻开第二张地牢卡" : "翻开第一张地牢卡";
        }
        if (act.fn === "executePick") return "执行翻开的地牢卡";
        if (act.fn === "strike") return `你发起攻击（投入 ${a[0] ?? 0} 点能量）`;
        if (act.fn === "useUndeadPotion") {
            return a[0] === "kill" ? "亡灵药水：消灭亡灵" : "亡灵药水：变为亡灵弱点";
        }
        if (act.fn === "resolveLuckyEnemy") {
            return a[0] ? "幸运药水：重掷敌方攻击骰" : "幸运药水：保留，不重掷敌方";
        }
        if (act.fn === "avoidEncounter" && a[0] === "dash") return "疾行：规避地牢卡";
        if (act.fn === "takeWithEmerald") {
            return `翡翠换购：${findItem(String(a[0] ?? ""))?.name ?? "商品"}`;
        }
        if (act.fn === "resolveReroll") {
            if (a[3]) return "头骨：重掷全部骰子";
            if (a[2]) return "重掷全部骰子";
            if (a[1]) return "翻转一颗骰子";
            return a[0] ? "重掷可重掷的骰子" : "保留骰子结果";
        }
        if (act.fn === "campAction") {
            return a[0] === "cook" ? "营地：烹饪" : a[0] === "search" ? "营地：搜索" : "营地：休息";
        }
        if (act.fn === "altarAction") return a[0] === "bless" ? "祭坛：祈祷" : "祭坛：治疗";
        if (act.fn === "chooseStory") {
            const index = Number(a[0] ?? 0);
            const current = story.value;
            const def = current ? findStory(current.id) : undefined;
            const choice = def?.choices[index];
            if (def && choice) return `剧情选择：${def.name} · ${choice.label}`;
            return `剧情选择：第 ${index + 1} 项`;
        }
        if (act.fn === "chooseStoryPick") {
            const side = a[0] === "b" ? "b" : "a";
            const pick = storyPick.value;
            const id = pick ? (side === "a" ? pick.a : pick.b) : null;
            const def = id ? findStory(id) : undefined;
            return def
                ? `选择剧情卡：${def.name}（${side.toUpperCase()}）`
                : `选择剧情卡 ${side.toUpperCase()}`;
        }
        return ACTION_LABELS[act.fn] ?? "行动";
    }

    async function flushAsync() {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    /** 包装一个玩家操作：正常对局记录调用，重建回放时直接执行 */
    function asAction<A extends unknown[], R>(name: string, fn: (...args: A) => R): (...args: A) => R {
        rawActions[name] = fn as (...args: never[]) => unknown;
        return ((...args: A) => {
            if (!applyingReplay && !replayMode.value) {
                actions.value.push({ fn: name, args: clone(args) });
            }
            return fn(...args);
        }) as (...args: A) => R;
    }

    /** 从一份回放数据重建所有帧（异步：让内部 void 触发的战斗/剧情流程跑完） */
    async function rebuildReplay(replay: IronHelmReplayV2): Promise<boolean> {
        if (!replay || replay.version !== 1) return false;
        cancelReplayRolls();
        replayMode.value = true;
        applyingReplay = true;
        replayFrames.value = [];
        replayIndex.value = 0;
        replayRollQueue = (replay.rolls ?? []).map((values) => [...values]);
        pendingExpansions.value = [...(replay.expansions ?? [])];
        newGame(replay.heroId, replay.seed);
        if (!heroId.value) {
            applyingReplay = false;
            replayMode.value = false;
            return false;
        }
        const frames: IronHelmReplayFrame[] = [
            markRaw({ label: "开局", state: captureState() }),
        ];
        for (const act of replay.actions ?? []) {
            const fn = rawActions[act.fn];
            if (!fn) break;
            // 标签在动作执行前生成：剧情选择的卡牌 / 选项还在局面上
            const label = replayActionLabel(act);
            replayFrameRolls = [];
            try {
                const result = fn(...((act.args ?? []) as never[]));
                if (result && typeof (result as Promise<unknown>).then === "function") {
                    await result;
                }
                await flushAsync();
            } catch {
                break;
            }
            frames.push(
                markRaw({
                    label,
                    state: captureState(),
                    rolls: replayFrameRolls.length ? replayFrameRolls : undefined,
                }),
            );
        }
        applyingReplay = false;
        replayFrames.value = frames;
        // 回放从第一帧（开局）开始展示，而不是直接跳到终局帧
        if (frames.length) {
            replayIndex.value = 0;
            applyState(frames[0]!.state);
        }
        return frames.length > 0;
    }

    /** 回放时把该步掷出的骰子重新滚出来（只做展示，不改局面） */
    async function playReplayRolls(
        rolls: { kind: DieKind; values: number[] }[],
        isCancelled: () => boolean,
    ): Promise<boolean> {
        for (const roll of rolls) {
            // 上一轮骰盘仍在展示（或还在抛掷）时先等它让出，避免直接失败
            if (!(await waitDiceTableIdle(replayDiceView, isCancelled))) return false;
            const landed = await rollDiceTable(
                roll.values.map((value) => ({ value, kind: roll.kind })),
            );
            if (isCancelled()) return false;
            if (!landed) return false;
        }
        return !isCancelled();
    }

    /**
     * 跳到回放某一帧。
     * 该步掷过骰子时，先把记录的骰盘动画播完（等玩家点「关闭骰盘」），
     * 再把这一帧的局面改动应用到界面，而不是同时发生。
     */
    function showReplayFrame(index: number) {
        const frames = replayFrames.value;
        if (!frames.length) return;
        const i = Math.max(0, Math.min(index, frames.length - 1));
        const frame = frames[i]!;
        replayIndex.value = i;
        if (!replayMode.value) {
            applyState(frame.state);
            return;
        }
        const token = ++replayRollToken;
        const cancelled = () => token !== replayRollToken || !replayMode.value;
        const rolls = frame.rolls;
        if (rolls?.length) {
            void (async () => {
                // 骰盘不可用（无 WebGL / 加载失败）时直接应用该帧局面
                await playReplayRolls(rolls, cancelled);
                if (cancelled()) return;
                applyState(frame.state);
            })();
            return;
        }
        // 不掷骰的步骤：若上一步的骰盘还在展示，先收起再改动界面
        if (diceRolling.value) {
            dismissDiceTable();
            void (async () => {
                if (!(await waitDiceTableIdle(replayDiceView, cancelled))) return;
                if (cancelled()) return;
                applyState(frame.state);
            })();
            return;
        }
        applyState(frame.state);
    }

    function exitReplay() {
        cancelReplayRolls();
        replayMode.value = false;
        applyingReplay = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        replayRollQueue = [];
        enemyPeek.value = null;
        seersPeek.value = null;
        coinAsk.value = false;
        climbAsk.value = false;
        extraStrike.value = false;
        luckyAsk.value = null;
        storyPick.value = null;
        replayFrameRolls = [];
        gainedShowcase.value = [];
        statNotice.value = null;
        phase.value = "setup";
        log.value = [];
        logId = 0;
        syncStatBaseline();
    }

    function exportReplay(): IronHelmReplayV2 | null {
        if (!replayValid || !heroId.value) return null;
        return {
            version: 1,
            seed: seed.value,
            heroId: heroId.value,
            expansions: [...expansions.value],
            actions: clone(actions.value),
            rolls: clone(rollLog.value),
        };
    }

    function saveReplayToLastRecord(): boolean {
        const target = lastRecord.value;
        if (!target || !actions.value.length) return false;
        const replay = exportReplay();
        if (!replay) return false;
        target.replayV2 = replay;
        return true;
    }

    return {
        // 回放
        seed,
        actions,
        replayMode,
        replayFrames,
        replayIndex,
        lastRecord,
        // 属性变化通知 / 新获得物品特写
        statNotice,
        showcaseItemId,
        dismissShowcase,
        rebuildReplay,
        showReplayFrame,
        exitReplay,
        exportReplay,
        saveReplayToLastRecord,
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
        fannyPack,
        fannyPackedIds,
        skills,
        graveyard,
        eyes,
        log,
        enemyDeck,
        lootDeck,
        potionDeck,
        storyDeck,
        dungeonDeck,
        dungeonDeck2,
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
        enemyPeek,
        coinAsk,
        climbAsk,
        extraStrike,
        luckyAsk,
        seersPeek,
        carryBonus,
        flipDieMax,
        toggleRelic: asAction("toggleRelic", toggleRelic),
        hireFollower: asAction("hireFollower", hireFollower),
        restoreFollowerMorale: asAction("restoreFollowerMorale", restoreFollowerMorale),
        dismissFollower: asAction("dismissFollower", dismissFollower),
        eatGoldenMorel: asAction("eatGoldenMorel", eatGoldenMorel),
        chooseStoryPick: asAction("chooseStoryPick", chooseStoryPick),
        useCoinOfFate: asAction("useCoinOfFate", useCoinOfFate),
        declineCoinOfFate: asAction("declineCoinOfFate", declineCoinOfFate),
        peekEnemyTop: asAction("peekEnemyTop", peekEnemyTop),
        takeWithEmerald: asAction("takeWithEmerald", takeWithEmerald),
        fireSting: asAction("fireSting", fireSting),
        useLifeDrain: asAction("useLifeDrain", useLifeDrain),
        avoidWithBlessing: asAction("avoidWithBlessing", avoidWithBlessing),
        bribeEnemy: asAction("bribeEnemy", bribeEnemy),
        whipAgain: asAction("whipAgain", whipAgain),
        climbAgain: asAction("climbAgain", climbAgain),
        stopClimb: asAction("stopClimb", stopClimb),
        drainBlock: asAction("drainBlock", drainBlock),
        useTorchKill: asAction("useTorchKill", useTorchKill),
        usePhaseShift: asAction("usePhaseShift", usePhaseShift),
        useRageFist: asAction("useRageFist", useRageFist),
        useBlur: asAction("useBlur", useBlur),
        useDarkArts: asAction("useDarkArts", useDarkArts),
        giftRim: asAction("giftRim", giftRim),
        rimHeal: asAction("rimHeal", rimHeal),
        // 倈儒扩展：诅咒与随从状态
        blindedSkill,
        goldRush,
        rimHearts,
        avoidWithCloak: asAction("avoidWithCloak", avoidWithCloak),
        useUndeadPotion: asAction("useUndeadPotion", useUndeadPotion),
        useMagicAcorn: asAction("useMagicAcorn", useMagicAcorn),
        resolveLuckyEnemy: asAction("resolveLuckyEnemy", resolveLuckyEnemy),
        useLuckySelf: asAction("useLuckySelf", useLuckySelf),

        togglePendingExpansion,
        // 倈儒扩展：星座（熟练度 / 初始道德值 / 初始装备）
        constellations: CONSTELLATIONS,
        constellation,
        constellationId,
        constellationItemId,
        chooseConstellation,
        constellationChoiceItems,
        constellationChoiceGold,
        clearConstellation,
        heroSpecialty,
        // 倈儒扩展：职业与初始技能
        classes: S5_CLASSES,
        creationClassId,
        creationSkillId,
        chooseClass,
        chooseCreationSkill,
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
        pickCard: asAction("pickCard", pickCard),
        executePick: asAction("executePick", executePick),
        resolveRevealed: asAction("resolveRevealed", resolveRevealed),
        enemyInitial: asAction("enemyInitial", enemyInitial),
        blockInitial: asAction("blockInitial", blockInitial),
        strike: asAction("strike", strike),
        rerollAsk,
        resolveReroll: asAction("resolveReroll", resolveReroll),
        enemyCounter: asAction("enemyCounter", enemyCounter),
        enemyPick,
        chooseEnemyPick: asAction("chooseEnemyPick", chooseEnemyPick),
        chooseStory: asAction("chooseStory", chooseStory),
        campAction: asAction("campAction", campAction),
        altarAction: asAction("altarAction", altarAction),
        shopCartChange: asAction("shopCartChange", shopCartChange),
        shopQty,
        shopMaxQty,
        shopCartCount,
        shopCartTotal,
        clearShopCart: asAction("clearShopCart", clearShopCart),
        checkoutShop: asAction("checkoutShop", checkoutShop),
        sellValue,
        setupCatalog,
        setupCart,
        setupQty,
        setupCartCount,
        setupCartTotal,
        cartChange: asAction("cartChange", cartChange),
        clearCart: asAction("clearCart", clearCart),
        checkout: asAction("checkout", checkout),
        priceOfId,
        sell: asAction("sell", sell),
        leaveShop: asAction("leaveShop", leaveShop),
        useItem: asAction("useItem", useItem),
        gainPoison,
        usePeek: asAction("usePeek", usePeek),
        priceOf,
        openBlessings: asAction("openBlessings", openBlessings),
        beginBossFight: asAction("beginBossFight", beginBossFight),
        hasSave,
        load,
        save,
        clearSave,
        reset,
        gainItem,
        equip,
        equipFromBag: asAction("equipFromBag", equipFromBag),
        unequip: asAction("unequip", unequip),
        dropItem: asAction("dropItem", dropItem),
        learnSkill: asAction("learnSkill", learnSkill),
        learnable,
        skillLearnCost,
        avoidOptions,
        avoidEncounter: asAction("avoidEncounter", avoidEncounter),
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

if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useIronHelmGame, import.meta.hot));
}
