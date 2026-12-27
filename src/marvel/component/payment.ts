/**
 * 支付资源弹窗的请求描述：玩家主动发起的花费资源行动，
 * 由详情面板 / 牌桌抛给根组件，让玩家自行挑选要弃置的手牌。
 */
import type { ResourceType } from "../game/types";

export interface PayRequest {
	/** 动作描述，如「打出【钢铁侠】」 */
	action: string;
	/** 动作类型：决定确认后调用哪个 store 方法 */
	type:
		| "play"
		| "ability"
		| "hero-ability"
		| "ally-ability"
		| "dismiss"
		/** 紧急联络：支付弃牌堆盟友的印刷费用（确认后继续被暂停的结算） */
		| "revive";
	/** 本次行动总费用 */
	cost: number;
	/** 还需从其它手牌弃置的资源点数 */
	need: number;
	/** 费用中必须包含的资源图标（如惊奇队长能力需含 1 点能量） */
	icons?: ResourceType[];
	/** 打出的牌自身（不作为可弃置资源） */
	excludeId?: string;
	/** 打出的手牌 / 能力来源牌 / 附属牌 id */
	cardId: string;
	/** 卡牌或盟友能力 id */
	abilityId?: string;
	/** 盟友 uid（盟友能力） */
	uid?: string;
	/** 完成后是否关闭详情面板（打出 / 拆除附属会消耗手牌） */
	closeOnDone: boolean;
	/** 隐藏取消入口（强制二选一后的支付步骤：取消会放弃整个结算） */
	hideCancel?: boolean;
}
