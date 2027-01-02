import { defineStore } from "pinia";
import type { GameSnapshot } from "./types";

export const MK_RECORD_KEY = "mk-records";

export interface MkRecord {
	id: string;
	time: number;
	heroId: string;
	heroName: string;
	outcome: "win" | "lose";
	fame: number;
	level: number;
	rounds: number;
	note: string;
	replay?: GameSnapshot[];
}

function read(): MkRecord[] {
	try {
		const raw = localStorage.getItem(MK_RECORD_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed) ? (parsed as MkRecord[]) : [];
	} catch {
		return [];
	}
}

export const useMkRecord = defineStore("mk-record", {
	state: () => ({ records: read() as MkRecord[] }),
	actions: {
		save() {
			try {
				localStorage.setItem(MK_RECORD_KEY, JSON.stringify(this.records));
			} catch {
				// 忽略存储失败
			}
		},
		add(record: MkRecord) {
			this.records.push(record);
			this.save();
		},
		clear() {
			this.records = [];
			this.save();
		},
	},
});
