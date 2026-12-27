import type { Persona } from "@/resist/data/cards";
import type { ScenarioId } from "@/resist/data/scenarios";

export type Step = "plan" | "attack" | "targets" | "aftermath" | "over";

export type Stage = "setup" | "draft" | "pick" | "play";

export type GameMode = "standard" | "draft" | "selfpick";

export interface EnemyInst {
	uid: string;
	typeId: string;
	faceUp: boolean;
	/** 贝尼尼奥：−1 防御值 */
	benigno?: boolean;
}

export interface MissionInst {
	uid: string;
	cardId: string;
	enemies: EnemyInst[];
	/** 本轮已被解决（等待后果阶段移入已解决任务堆） */
	defeated?: boolean;
}

export type BonusKind = "per-revealed" | "per-graveyard" | "per-other" | null;

export interface PlayedCard {
	uid: string;
	cardId: string;
	persona: Persona;
	actionDone: boolean;
	bonusKind: BonusKind;
	bonus: number;
}

export interface PromptOption {
	key: string;
	label: string;
	detail?: string;
	image?: string;
	disabled?: boolean;
}

export interface PromptReq {
	id: number;
	eyebrow?: string;
	title: string;
	hint?: string;
	options: PromptOption[];
}

export type TopLookMode =
	| "discard-return"
	| "discard-return-enemy"
	| "pick-one-hidden"
	| "send-bottom";

export interface TopLookCard {
	key: string;
	id: string;
	image: string;
	label: string;
	sub?: string;
}

export interface TopLookReq {
	id: number;
	title: string;
	hint?: string;
	mode: TopLookMode;
	cards: TopLookCard[];
}

export type Outcome =
	| "epic"
	| "major"
	| "victory"
	| "minor"
	| "draw"
	| "scenario-win"
	| "defeat";

export type LoseReason =
	| "civilians"
	| "missions"
	| "spies"
	| "designated"
	| "exhausted"
	| "scenario";

export interface GameResult {
	outcome: Outcome;
	label: string;
	vp: number;
	solved: number;
	rounds: number;
	totalMissions: number;
	reason?: LoseReason;
	/** 剧本 / 历史剧本模式：对应剧本 id */
	scenarioId?: ScenarioId;
	/** 剧本模式：是否达成剧本胜利条件 */
	win?: boolean;
	/** 结算补充说明（剧本胜利条件 / 战役进度等） */
	note?: string;
}

export type LogTone = "info" | "good" | "bad" | "warn";

export interface LogEntry {
	text: string;
	tone: LogTone;
}

export interface TargetView {
	kind: "mission" | "enemy";
	uid: string;
	name: string;
	defense: number;
	eligible: boolean;
	block?: string;
	image?: string;
	sub?: string;
}

/* ---------------------------------------------------------- 存档 / 回放 */

export interface DraftState {
	pairs: string[][];
	index: number;
	hidden: string[];
	recruit: string[];
}

export interface PickState {
	phase: "hidden" | "recruit";
	/** 尚可选择（未被移出）的游击队员卡池 */
	pool: string[];
	hidden: string[];
	recruit: string[];
}

/** 剧本专属计数（s2 / s4 / s5 / s6 / s7 / s8 等） */
export interface ScenarioStats {
	/** 因剧本规则被「移出游戏」（而非进入敌人弃牌堆）的敌人卡面 id 列表 */
	purgedEnemies: string[];
	/** 敌人牌库被洗混重建的次数（剧本 4） */
	enemyReshuffles: number;
	/** 从招募牌库加入隐匿牌库 / 隐匿弃牌堆 / 手牌的游击队员数（剧本 6） */
	recruitToHidden: number;
}

export interface ResistState {
	stage: Stage;
	mode: GameMode;
	scenarioId: ScenarioId | null;
	draft: DraftState | null;
	pick: PickState | null;
	round: number;
	step: Step;
	hiddenDeck: string[];
	hiddenDiscard: string[];
	recruitDeck: string[];
	exile: string[];
	hand: string[];
	playArea: PlayedCard[];
	spyReserve: string[];
	missions: MissionInst[];
	solvedMissions: string[];
	failedMissions: string[];
	missionDeck: string[];
	enemyDeck: string[];
	enemyDiscard: string[];
	civilianDeck: string[];
	graveyard: string[];
	selectedUid: string | null;
	ignoreMissionCard: boolean;
	missionDefHalved: boolean;
	attackRevealedUsed: number;
	recoveryDrawMod: number;
	attackRemaining: number;
	result: GameResult | null;
	totalMissions: number;
	scenarioStats: ScenarioStats;
	rngSeed: number;
	rngState: number;
	uidSeq: number;
	log: LogEntry[];
}

/** 回放帧中的状态快照：不重复保存逐帧增长的日志 */
export type ResistFrameState = Omit<ResistState, "log">;

export interface ResistReplayFrame {
	label: string;
	state: ResistFrameState;
	/** 该帧时日志已写入的条数（对应 ResistReplay.log 前缀） */
	logLen: number;
}

export interface ResistReplay {
	version: 1;
	savedAt: number;
	scenarioId: ScenarioId | null;
	log: LogEntry[];
	frames: ResistReplayFrame[];
}
