import { defineStore } from "pinia";
import { ref } from "vue";
import type {
    PalmAction,
    PalmArea,
    PalmCardSource,
    PalmCondition,
} from "../game/palmStore";
import type { PalmSettings } from "./palmSave";

/** 评价等级 */
export type PalmGrade = "S" | "A" | "B" | "C" | "D" | "—";

/** 复盘里的一步：玩家做了什么 + 做完之后的关键状态 */
export interface PalmReplayStep {
    /** 玩家做了什么，例如「第 3 号牌旋转」 */
    label: string;
    /** 第几轮（1–8） */
    round: number;
    /** 第几回合 */
    turn: number;
    score: number;
    upgrades: number;
    /** 这一步之后的牌库顶 2 张（用于缩略图） */
    top: { cardNo: number; source: PalmCardSource; area: PalmArea }[];
    /** 这一步之后的已储存资源 */
    stored: { name: string; gain: PalmCondition; wild?: number }[];
}

/**
 * 精简回放数据：只存 seed + 开局设置 + 操作序列。
 * 回放时据此重建每一步局面，避免把完整快照写进 localStorage。
 */
export interface PalmReplayV2 {
    version: 1;
    seed: number;
    settings: PalmSettings;
    actions: PalmAction[];
}

export interface PalmRecord {
    time: number;
    score: number;
    /** 升级次数：执行旋转 / 翻面的累计次数 */
    upgrades: number;
    grade: PalmGrade;
    turns: number;
    /** 旧版精简复盘（文字 + 缩略图），老记录只读兼容 */
    replay?: PalmReplayStep[];
    /** 新版可交互回放；旧记录没有这个字段 */
    replayV2?: PalmReplayV2;
}

/** 10–19 C、20–29 B、30–39 A、40+ S */
export function gradeOf(score: number): PalmGrade {
    if (score >= 40) return "S";
    if (score >= 30) return "A";
    if (score >= 20) return "B";
    if (score >= 10) return "C";
    return "D";
}

export const usePalmRecord = defineStore(
    "palmRecord",
    () => {
        /** 最多保留多少条记录 */
        const MAX_RECORDS = 50;
        /** 只有最近这么多局保留旧版复盘，避免 localStorage 被撑爆 */
        const MAX_REPLAYS = 10;
        /** 可交互回放额度：每局约 1–3KB，与记录总量上限一致，不再额外裁剪 */
        const MAX_REPLAY_V2 = 50;

        const records = ref<PalmRecord[]>([]);

        function add(record: PalmRecord): PalmRecord {
            records.value.push(record);
            if (records.value.length > MAX_RECORDS) {
            	records.value.splice(0, records.value.length - MAX_RECORDS);
            }
            trimReplays();
            // 返回数组里的响应式引用，供「是否保存回放」弹窗后续补写 replayV2
            return records.value[records.value.length - 1]!;
        }

        /** 裁剪旧复盘与旧回放；只清除回放数据本身，不删除战绩 */
        function trimReplays() {
            const withOld = records.value.filter(
            	(item) => item.replay && item.replay.length,
            );
            if (withOld.length > MAX_REPLAYS) {
            	for (const old of withOld.slice(
            		0,
            		withOld.length - MAX_REPLAYS,
            	)) {
            		old.replay = undefined;
            	}
            }
            const withV2 = records.value.filter((item) => item.replayV2);
            if (withV2.length > MAX_REPLAY_V2) {
            	for (const old of withV2.slice(
            		0,
            		withV2.length - MAX_REPLAY_V2,
            	)) {
            		old.replayV2 = undefined;
            	}
            }
        }

        return { records, add, trimReplays };
    },
    { persist: true },
);
