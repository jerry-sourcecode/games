/**
 * 《薄荷工厂》（Mint Works）卡牌数据。
 *
 * 卡面素材位于 /MintWorks，命名规则：
 * - ai-1 ~ ai-4：四位 AI 人格
 * - location-1 ~ location-10：地点
 * - plan-1 ~ plan-21：计划 / 建筑
 */

export const MINT_ART_DIR = "/MintWorks";

export type PlanType = "production" | "culture" | "utility" | "contract";
export type LocationKind = "core" | "contract" | "advanced";
export type AiId = "rachael" | "justin" | "sonic" | "mort";

export interface PlanTypeMeta {
    label: string;
    symbol: string;
    color: string;
}

export const PLAN_TYPE_META: Record<PlanType, PlanTypeMeta> = {
    production: { label: "生产", symbol: "⚙", color: "#f87171" },
    culture: { label: "文化", symbol: "🍃", color: "#a3e635" },
    utility: { label: "效用", symbol: "🔧", color: "#fbbf24" },
    contract: { label: "契约", symbol: "📜", color: "#5eead4" },
};

export const LOCATION_KIND_META: Record<
    LocationKind,
    { label: string; color: string }
> = {
    core: { label: "核心", color: "#34d399" },
    contract: { label: "契约", color: "#5eead4" },
    advanced: { label: "高级", color: "#fbbf24" },
};

export type PlanScoreKind =
    | "buildings"
    | "plans"
    | "culture"
    | "gallery"
    | "landfill";

export interface PlanDef {
    no: number;
    name: string;
    type: PlanType;
    cost: number;
    /** 卡面印刷的固定分数；动态计分卡填 0 或基础值 */
    points: number;
    /**
     * 动态计分方式：
     * buildings = 每栋建筑 1 分；plans = 区域内每张计划卡 2 分；
     * culture = 每栋文化建筑 1 分；gallery = 卡上薄荷数；
     * landfill = 基础 3 分 + 文化建筑中的最低分
     */
    scoreKind?: PlanScoreKind;
    /** 计入文化建筑数量时的倍数（桥梁为 2） */
    cultureCount?: number;
    effect: string;
    quote?: string;
}

export const PLANS: PlanDef[] = [
    {
        no: 1,
        name: "露天矿场",
        type: "production",
        cost: 4,
        points: 0,
        effect: "维护阶段：获得 3 薄荷。",
        quote: "Must... Keep... Digging...",
    },
    {
        no: 2,
        name: "石塔",
        type: "utility",
        cost: 4,
        points: 0,
        scoreKind: "buildings",
        effect: "每有一座自己的建筑，获得 1 分。",
        quote: "A tribute to mints!",
    },
    {
        no: 3,
        name: "大乐透",
        type: "contract",
        cost: 4,
        points: 2,
        effect: "现在，你是大乐透的业主（开启该契约地点）。",
        quote: "Are you feeling lucky?",
    },
    {
        no: 4,
        name: "货车",
        type: "utility",
        cost: 2,
        points: 1,
        effect: "使用供应商时少支付 1 薄荷（至少支付 1）。",
        quote: "Hauling for great savings!",
    },
    {
        no: 5,
        name: "墓穴",
        type: "utility",
        cost: 5,
        points: 0,
        scoreKind: "plans",
        effect: "你玩家区域中的每张计划卡提供 2 分。",
        quote: "I'll just keep that...",
    },
    {
        no: 6,
        name: "装配工",
        type: "utility",
        cost: 5,
        points: 1,
        effect: "从供应商获得的计划卡自动完成建筑（直接翻面）。",
        quote: "Now that's handy.",
    },
    {
        no: 7,
        name: "垃圾填埋场",
        type: "utility",
        cost: 3,
        points: 3,
        scoreKind: "landfill",
        effect: "基础 3 分，再加上你所有【文化】建筑中最低的分数（没有文化建筑则加 0）。",
        quote: "It's a dirty job.",
    },
    {
        no: 8,
        name: "吊车",
        type: "utility",
        cost: 2,
        points: 1,
        effect: "使用建筑工时少支付 1 薄荷。",
        quote: "Assembly required? No problem!",
    },
    {
        no: 9,
        name: "批发商",
        type: "contract",
        cost: 1,
        points: 1,
        effect: "现在，你是批发商的业主（开启该契约地点）。",
        quote: "Will these help?",
    },
    {
        no: 10,
        name: "设备",
        type: "production",
        cost: 5,
        points: 2,
        effect: "维护阶段：获得 2 薄荷。",
        quote: "Time to get back to work.",
    },
    {
        no: 11,
        name: "车间",
        type: "production",
        cost: 3,
        points: 2,
        effect: "维护阶段：获得 1 薄荷。",
        quote: "Tinker. Tinker. Tinker.",
    },
    {
        no: 12,
        name: "博物馆",
        type: "culture",
        cost: 2,
        points: 0,
        scoreKind: "culture",
        effect: "每有一栋自己的【文化】建筑，获得 1 分。",
        quote: "Look at this wonderful piece.",
    },
    {
        no: 13,
        name: "合租公寓",
        type: "production",
        cost: 1,
        points: 1,
        effect: "维护阶段：获得 1 薄荷，并选择一名其他玩家获得 1 薄荷。",
        quote: "One for me. One for you.",
    },
    {
        no: 14,
        name: "工厂",
        type: "production",
        cost: 4,
        points: 3,
        effect: "维护阶段：获得 1 薄荷。",
        quote: "Conveyor belts, everywhere.",
    },
    {
        no: 15,
        name: "画廊",
        type: "culture",
        cost: 4,
        points: 0,
        scoreKind: "gallery",
        effect: "维护阶段：从薄荷供应堆拿取 1 薄荷放在此卡上。此卡的分数等于其上的薄荷数。",
        quote: "Mints! Mints! Galore!",
    },
    {
        no: 16,
        name: "公司总部",
        type: "production",
        cost: 3,
        points: 0,
        effect: "维护阶段：获得等同于你玩家区域建筑数量的薄荷。",
        quote: "Capitalize on abundance.",
    },
    {
        no: 17,
        name: "矿井",
        type: "production",
        cost: 2,
        points: 1,
        effect: "维护阶段：获得 1 薄荷。",
        quote: "Dig 'em up.",
    },
    {
        no: 18,
        name: "风车",
        type: "culture",
        cost: 1,
        points: 1,
        effect: "无额外效果。",
        quote: "Hey, it even works.",
    },
    {
        no: 19,
        name: "花园",
        type: "culture",
        cost: 3,
        points: 3,
        effect: "无额外效果。",
        quote: "Aren't they beautiful?",
    },
    {
        no: 20,
        name: "雕像",
        type: "culture",
        cost: 2,
        points: 2,
        effect: "无额外效果。",
        quote: "Wow, that is nice!",
    },
    {
        no: 21,
        name: "桥梁",
        type: "culture",
        cost: 1,
        points: 0,
        cultureCount: 2,
        effect: "计数时算作 2 栋【文化】建筑。",
        quote: "Woah, déjà vu...",
    },
];

const PLAN_MAP = new Map(PLANS.map((plan) => [plan.no, plan]));

export function planDef(no: number): PlanDef {
    const plan = PLAN_MAP.get(no);
    if (!plan) throw new Error(`未知计划卡：${no}`);
    return plan;
}

export function planImage(no: number) {
    return `${MINT_ART_DIR}/plan-${no}.webp`;
}

export function locationImage(no: number) {
    return `${MINT_ART_DIR}/location-${no}.webp`;
}

export interface LocationDef {
    no: number;
    name: string;
    kind: LocationKind;
    /** 固定费用；供应商为 "plan"，团队力量为 "copy" */
    cost: number | "plan" | "copy";
    /** 基础费用，用于显示与团队力量计价 */
    baseCost: number;
    slots: number;
    /** 契约地区被占用时业主的维护收入 */
    income?: number;
    /** 建成哪张契约计划后开启 */
    contractPlan?: number;
    effect: string;
    quote?: string;
}

export const LOCATIONS: LocationDef[] = [
    {
        no: 1,
        name: "大乐透",
        kind: "contract",
        cost: 3,
        baseCost: 3,
        slots: 1,
        income: 2,
        contractPlan: 3,
        effect: "获得计划卡堆顶的计划卡（不必立即翻面）。",
        quote: "Are you feeling lucky?",
    },
    {
        no: 2,
        name: "批发商",
        kind: "contract",
        cost: 1,
        baseCost: 1,
        slots: 1,
        income: 1,
        contractPlan: 9,
        effect: "获得 2 薄荷。",
        quote: "Will these help?",
    },
    {
        no: 3,
        name: "供应商",
        kind: "core",
        cost: "plan",
        baseCost: 0,
        slots: 3,
        effect: "从计划供应堆中获取一个计划，支付该计划的费用。",
        quote: "Come, get your buildings here!",
    },
    {
        no: 4,
        name: "建筑工",
        kind: "core",
        cost: 2,
        baseCost: 2,
        slots: 3,
        effect: "建设一张自己的计划卡。",
        quote: "You bring 'em in, we put 'em up.",
    },
    {
        no: 5,
        name: "农民",
        kind: "core",
        cost: 1,
        baseCost: 1,
        slots: 3,
        effect: "获得 2 薄荷。",
        quote: "There's never enough to go around.",
    },
    {
        no: 6,
        name: "众包服务商",
        kind: "advanced",
        cost: 1,
        baseCost: 1,
        slots: 1,
        effect: "获得 3 薄荷，每位其他玩家获得 1 薄荷。",
        quote: "We can all gain from this!",
    },
    {
        no: 7,
        name: "领导委员会",
        kind: "core",
        cost: 1,
        baseCost: 1,
        slots: 1,
        effect: "拿取起始玩家标记，并获得 1 薄荷。",
        quote: "Hey! Listen!",
    },
    {
        no: 8,
        name: "团队力量",
        kind: "advanced",
        cost: "copy",
        baseCost: 1,
        slots: 1,
        effect: "使用一个已经被使用的地区能力。费用为 1 + 目标地区的费用。",
        quote: "A little help here?",
    },
    {
        no: 9,
        name: "跳蚤市场",
        kind: "advanced",
        cost: 2,
        baseCost: 2,
        slots: 1,
        effect: "将一张自己玩家区域的建筑或计划卡，与计划供应堆中的一张进行交换。",
        quote: "I think I want that instead...",
    },
    {
        no: 10,
        name: "回收站",
        kind: "advanced",
        cost: 1,
        baseCost: 1,
        slots: 1,
        effect: "失去一张计划卡，获得等同于该计划卡费用 + 【分数】数量的薄荷。",
        quote: "Nobody wanted that anyway...",
    },
];

const LOCATION_MAP = new Map(LOCATIONS.map((loc) => [loc.no, loc]));

export function locationDef(no: number): LocationDef {
    const loc = LOCATION_MAP.get(no);
    if (!loc) throw new Error(`未知地点：${no}`);
    return loc;
}

/** 单人模式固定地点线：农民 / 批发商 / 建筑工 / 供应商 / 领导委员会 / 大乐透 */
export const SOLO_LOCATION_LINE = [5, 2, 4, 3, 7, 1];

/** 可选放在大乐透之后的高级地点 */
export const ADVANCED_LOCATION_CHOICES = [6, 8, 9, 10];

export interface AiDef {
    id: AiId;
    no: number;
    name: string;
    title: string;
    /** 起始薄荷；null 表示无限 */
    mints: number | null;
    /** 供应商费用优先级：high = 贵优先，low = 便宜优先 */
    costOrder: "high" | "low";
    /** 供应商类型优先级，未列出的类型（含契约）排最后 */
    typeOrder: PlanType[];
    /** 不购买的类型 */
    exclude?: PlanType[];
    /** 每回合行动次数（索尼克为 2 次行动） */
    actionsPerTurn?: number;
    /** 开局持有起始玩家标记 */
    startsFirst?: boolean;
    /** 使用地区时占据所有剩余空位 */
    fillsSlots?: boolean;
    /** 回合开始没有计划卡时只使用供应商 */
    supplierOnlyWithoutPlan?: boolean;
    /** 薄荷供应堆为空时立即获胜 */
    bankEmptyWins?: boolean;
    /** 在供应商支付的薄荷直接移出游戏 */
    supplierBurnsMints?: boolean;
    traits: string[];
}

export const AI_PERSONAS: AiDef[] = [
    {
        id: "rachael",
        no: 1,
        name: "瑞切尔",
        title: "负责人",
        mints: 5,
        costOrder: "high",
        typeOrder: ["production", "culture", "utility"],
        bankEmptyWins: true,
        supplierBurnsMints: true,
        traits: [
            "在供应商使用的薄荷直接移出游戏。",
            "当薄荷供应堆没有薄荷时，瑞切尔立即获胜。",
        ],
    },
    {
        id: "justin",
        no: 2,
        name: "贾斯汀",
        title: "游戏设计师",
        mints: 3,
        costOrder: "low",
        typeOrder: ["utility", "production", "culture"],
        startsFirst: true,
        fillsSlots: true,
        traits: [
            "开局拥有起始玩家标记。",
            "使用地区时，直接占据该地区所有剩余空位（费用只支付一次）。",
        ],
    },
    {
        id: "sonic",
        no: 3,
        name: "索尼克",
        title: "小可爱",
        mints: 5,
        costOrder: "high",
        typeOrder: ["culture", "production", "utility"],
        actionsPerTurn: 2,
        supplierOnlyWithoutPlan: true,
        traits: [
            "每回合 2 次行动。",
            "回合开始时如果没有计划卡，就只使用供应商。",
        ],
    },
    {
        id: "mort",
        no: 4,
        name: "莫特",
        title: "薄荷大亨",
        mints: null,
        costOrder: "high",
        typeOrder: ["utility", "culture"],
        exclude: ["production"],
        traits: [
            "拥有无限的薄荷指示物。",
            "不能在供应商购买【生产】类型计划。",
        ],
    },
];

const AI_MAP = new Map(AI_PERSONAS.map((ai) => [ai.id, ai]));

export function aiDef(id: AiId): AiDef {
    const ai = AI_MAP.get(id);
    if (!ai) throw new Error(`未知 AI：${id}`);
    return ai;
}

export function aiImage(no: number) {
    return `${MINT_ART_DIR}/ai-${no}.webp`;
}

/** 供应商优先级的可读描述 */
export function aiPriorityText(ai: AiDef): string {
    const cost = ai.costOrder === "high" ? "费用高优先" : "费用低优先";
    const types = ai.typeOrder.map((type) => PLAN_TYPE_META[type].label);
    if (ai.exclude?.includes("production")) types.push("（不买生产）");
    return `${cost}；${types.join(" > ")}`;
}
