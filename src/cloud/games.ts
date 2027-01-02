import { useHabitsRecord } from "@/habits/data/gameRecord";
import { useMintRecord } from "@/mintworks/data/record";
import { MK_SAVE_KEY, useMkGame } from "@/mk/game/store";
import { useMkRecord } from "@/mk/data/record";
import { MINT_SAVE_KEY, useMintGame } from "@/mintworks/game/store";
import {
    DEFAULT_SETTINGS,
    PALM_SAVE_KEY,
    PALM_SETTINGS_KEY,
    usePalmSave,
    type PalmSaveFile,
    type PalmSettings,
} from "@/palm/data/palmSave";
import { usePalmRecord } from "@/palm/data/palmRecord";
import { useSprawlRecord } from "@/sprawl/data/sprawlRecord";
import { SAVE_KEY as SPRAWL_SAVE_KEY, useSprawlGame } from "@/sprawl/game/store";
import { useStrongRecord } from "@/strong/data/strongRecord";
import { STRONG_SAVE_KEY, useStrongGame } from "@/strong/game/store";
import { useTmbRecord, type TmbRecord } from "@/strong/tmb/data/record";
import { TMB_SAVE_KEY, useTmbGame } from "@/strong/tmb/game/store";
import { useTgtRecord, type TgtRecord } from "@/strong/tgt/data/record";
import { TGT_SAVE_KEY, useTgtGame } from "@/strong/tgt/game/store";

/**
 * 一个游戏在云存档里的接入口。
 * 新增游戏时只要实现并加入 CLOUD_GAMES，就会自动被上传 / 下载覆盖。
 */
export interface CloudGame {
    /** 云端负载里的 key，程序内固定不变 */
    key: string;
    /** 面板上展示的名字 */
    label: string;
    /** 采集本地可序列化数据 */
    collect(): unknown;
    /** 用云端数据覆盖本地 */
    apply(data: unknown): void;
    /** 本地最新时间戳，用来判断新旧；没有数据返回 0 */
    stamp(): number;
    /** 数据过大时的裁剪（可选） */
    shrink?(data: unknown): unknown;
}

interface PalmCloud {
    save: PalmSaveFile | null;
    settings: PalmSettings;
    records: ReturnType<typeof usePalmRecord>["records"];
}

function readLocalPalmSave(): PalmSaveFile | null {
    try {
        const raw = localStorage.getItem(PALM_SAVE_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === "object"
            ? (parsed as PalmSaveFile)
            : null;
    } catch {
        return null;
    }
}

/** 上报前保留的最近步骤数（超过大小限制时裁掉中间历史） */
const KEEP_STEPS = 40;

const palmGame: CloudGame = {
    key: "palm",
    label: "棕榈岛",
    collect(): PalmCloud {
        const palmSave = usePalmSave();
        return {
            save: palmSave.snapshot ?? readLocalPalmSave(),
            settings: {
                ...palmSave.settings,
                achievements: [...palmSave.settings.achievements],
            },
            records: usePalmRecord().records,
        };
    },
    apply(data) {
        if (!data || typeof data !== "object") return;
        const payload = data as Partial<PalmCloud>;
        const save = payload.save ?? null;
        try {
            if (save) {
                localStorage.setItem(
                    PALM_SAVE_KEY,
                    JSON.stringify({
                        ...save,
                        savedAt: save.savedAt ?? Date.now(),
                    }),
                );
            } else {
                localStorage.removeItem(PALM_SAVE_KEY);
            }
            localStorage.setItem(
                PALM_SETTINGS_KEY,
                JSON.stringify({
                    ...DEFAULT_SETTINGS,
                    ...(payload.settings ?? {}),
                }),
            );
        } catch {
            // 忽略写入失败
        }
        usePalmRecord().$patch({
            records: Array.isArray(payload.records) ? payload.records : [],
        });
        const palmSave = usePalmSave();
        palmSave.loadSettings();
        palmSave.load();
    },
    stamp() {
        const save = usePalmSave().snapshot ?? readLocalPalmSave();
        const times = [
            save?.savedAt ?? 0,
            ...usePalmRecord().records.map((item) => item.time ?? 0),
        ];
        return times.reduce((max, time) => (time > max ? time : max), 0);
    },
    shrink(data) {
        if (!data || typeof data !== "object") return data;
        const payload = data as Partial<PalmCloud>;
        const save = payload.save;
        const steps = save?.steps ?? [];
        if (!save || steps.length <= KEEP_STEPS + 1) return data;
        const head = steps.slice(0, 1);
        const tail = steps.slice(-KEEP_STEPS);
        return { ...payload, save: { ...save, steps: [...head, ...tail] } };
    },
};

interface HabitsCloud {
    records: ReturnType<typeof useHabitsRecord>["result"];
}
const habitsGame: CloudGame = {
    key: "habits",
    label: "Habits",
    collect(): HabitsCloud {
        return { records: useHabitsRecord().result };
    },
    apply(data) {
        const payload = (data ?? {}) as Partial<HabitsCloud>;
        useHabitsRecord().$patch({
            result: Array.isArray(payload.records) ? payload.records : [],
        });
    },
    stamp() {
        return useHabitsRecord().result.reduce(
            (max, item) => ((item.time ?? 0) > max ? (item.time ?? 0) : max),
            0,
        );
    },
};

interface SprawlCloud {
    save: unknown;
    records: ReturnType<typeof useSprawlRecord>["records"];
}

function readLocalSprawlSave(): unknown {
    try {
        const raw = localStorage.getItem(SPRAWL_SAVE_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
        return null;
    }
}

const sprawlCloudGame: CloudGame = {
    key: "sprawl",
    label: "无限都市",
    collect(): SprawlCloud {
        return {
            save: readLocalSprawlSave(),
            records: useSprawlRecord().records,
        };
    },
    apply(data) {
        if (!data || typeof data !== "object") return;
        const payload = data as Partial<SprawlCloud>;
        try {
            if (payload.save) {
                localStorage.setItem(SPRAWL_SAVE_KEY, JSON.stringify(payload.save));
            } else {
                localStorage.removeItem(SPRAWL_SAVE_KEY);
            }
        } catch {
            // 忽略写入失败
        }
        useSprawlRecord().$patch({
            records: Array.isArray(payload.records) ? payload.records : [],
        });
        useSprawlGame().load();
    },
    stamp() {
        const save = readLocalSprawlSave() as { savedAt?: number } | null;
        const times = [
            save?.savedAt ?? 0,
            ...useSprawlRecord().records.map((item) => item.time ?? 0),
        ];
        return times.reduce((max, time) => (time > max ? time : max), 0);
    },
};

interface StrongCloud {
    records: ReturnType<typeof useStrongRecord>["records"];
    /** 太阳哨兵的对局存档 */
    save?: unknown;
    /** 骸骨险境的战绩与对局存档（两个模组共用一个云槽） */
    tmbRecords?: TmbRecord[];
    tmbSave?: unknown;
    /** 崇高胜利的战绩与对局存档 */
    tgtRecords?: TgtRecord[];
    tgtSave?: unknown;
}

function readLocalJson(key: string): unknown {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
        return null;
    }
}

interface MintCloud {
    save: unknown;
    records: ReturnType<typeof useMintRecord>["records"];
}

const mintworksCloudGame: CloudGame = {
    key: "mintworks",
    label: "薄荷工厂",
    collect(): MintCloud {
        return {
            save: readLocalJson(MINT_SAVE_KEY),
            records: useMintRecord().records,
        };
    },
    apply(data) {
        if (!data || typeof data !== "object") return;
        const payload = data as Partial<MintCloud>;
        try {
            if (payload.save) {
                localStorage.setItem(
                    MINT_SAVE_KEY,
                    JSON.stringify(payload.save),
                );
            } else {
                localStorage.removeItem(MINT_SAVE_KEY);
            }
        } catch {
            // 忽略写入失败
        }
        useMintRecord().$patch({
            records: Array.isArray(payload.records) ? payload.records : [],
        });
        useMintGame().refreshSave();
    },
    stamp() {
        const save = readLocalJson(MINT_SAVE_KEY) as {
            savedAt?: number;
        } | null;
        const times = [
            save?.savedAt ?? 0,
            ...useMintRecord().records.map((item) => item.time ?? 0),
        ];
        return times.reduce((max, time) => (time > max ? time : max), 0);
    },
};

const strongCloudGame: CloudGame = {
    key: "strong",
    label: "20 强",
    collect(): StrongCloud {
        return {
            records: useStrongRecord().records,
            save: readLocalJson(STRONG_SAVE_KEY),
            tmbRecords: useTmbRecord().records,
            tmbSave: readLocalJson(TMB_SAVE_KEY),
            tgtRecords: useTgtRecord().records,
            tgtSave: readLocalJson(TGT_SAVE_KEY),
        };
    },
    apply(data) {
        const payload = (data ?? {}) as Partial<StrongCloud>;
        useStrongRecord().$patch({
            records: Array.isArray(payload.records) ? payload.records : [],
        });
        useTmbRecord().$patch({
            records: Array.isArray(payload.tmbRecords) ? payload.tmbRecords : [],
        });
        useTgtRecord().$patch({
            records: Array.isArray(payload.tgtRecords) ? payload.tgtRecords : [],
        });
        const writeSave = (key: string, value: unknown) => {
            try {
                if (value) localStorage.setItem(key, JSON.stringify(value));
                else localStorage.removeItem(key);
            } catch {
                // 忽略写入失败
            }
        };
        writeSave(STRONG_SAVE_KEY, payload.save);
        writeSave(TMB_SAVE_KEY, payload.tmbSave);
        writeSave(TGT_SAVE_KEY, payload.tgtSave);
        useStrongGame().refreshSave();
        useTmbGame().refreshSave();
        useTgtGame().refreshSave();
    },
    stamp() {
        const solarSave = readLocalJson(STRONG_SAVE_KEY) as { at?: number } | null;
        const tmbSave = readLocalJson(TMB_SAVE_KEY) as { at?: number } | null;
        const tgtSave = readLocalJson(TGT_SAVE_KEY) as { at?: number } | null;
        const times = [
            solarSave?.at ?? 0,
            tmbSave?.at ?? 0,
            tgtSave?.at ?? 0,
            ...useStrongRecord().records.map((item) => item.time ?? 0),
            ...useTmbRecord().records.map((item) => item.time ?? 0),
            ...useTgtRecord().records.map((item) => item.time ?? 0),
        ];
        return times.reduce((max, time) => (time > max ? time : max), 0);
    },
};

interface MkCloud {
    save: unknown;
    records: ReturnType<typeof useMkRecord>["records"];
}

const mkCloudGame: CloudGame = {
    key: "mk",
    label: "MK",
    collect(): MkCloud {
        return {
            save: readLocalJson(MK_SAVE_KEY),
            records: useMkRecord().records,
        };
    },
    apply(data) {
        if (!data || typeof data !== "object") return;
        const payload = data as Partial<MkCloud>;
        try {
            if (payload.save) localStorage.setItem(MK_SAVE_KEY, JSON.stringify(payload.save));
            else localStorage.removeItem(MK_SAVE_KEY);
        } catch {
            // 忽略写入失败
        }
        useMkRecord().$patch({
            records: Array.isArray(payload.records) ? payload.records : [],
        });
        useMkGame().loadSave();
    },
    stamp() {
        const save = readLocalJson(MK_SAVE_KEY) as { at?: number } | null;
        const times = [
            save?.at ?? 0,
            ...useMkRecord().records.map((item) => item.time ?? 0),
        ];
        return times.reduce((max, time) => (time > max ? time : max), 0);
    },
};

/** 参与云存档的全部游戏；新游戏加在这里即可 */
export const CLOUD_GAMES: CloudGame[] = [
    palmGame,
    habitsGame,
    sprawlCloudGame,
    mintworksCloudGame,
    strongCloudGame,
    mkCloudGame,
];
