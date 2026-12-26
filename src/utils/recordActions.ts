import { createVNode, render } from "vue";
import RecordDeleteDialog from "@/components/RecordDeleteDialog.vue";
import { useCloudSave } from "@/cloud/store";

export type DeleteAction = "replay" | "record" | null;

interface ReplayCarrier {
	time: number;
	replayV2?: unknown;
	replay?: unknown;
	log?: unknown;
}

/** 弹出确认框，让用户选择「仅删除回放」或「删除整条记录」 */
export function askRecordDelete(options: {
	game: string;
	title: string;
	hasReplay: boolean;
}): Promise<DeleteAction> {
	return new Promise((resolve) => {
		const host = document.createElement("div");
		document.body.appendChild(host);
		const vnode = createVNode(RecordDeleteDialog, {
			...options,
			onDone: (action: DeleteAction) => {
				render(null, host);
				host.remove();
				resolve(action);
			},
		});
		render(vnode, host);
	});
}

function locate<T extends { time: number }>(list: T[], item: T): number {
	const byRef = list.findIndex((row) => row === item);
	return byRef >= 0 ? byRef : list.findIndex((row) => row.time === item.time);
}

/** 仅清除回放数据（含旧版复盘 / 战报），保留战绩统计 */
export function removeReplay<T extends ReplayCarrier>(list: T[], item: T): boolean {
	const index = locate(list, item);
	if (index < 0) return false;
	const target = list[index]!;
	delete target.replayV2;
	delete target.replay;
	delete target.log;
	useCloudSave().markDirty();
	return true;
}

/** 删除整条对局记录（含回放），统计会同步更新 */
export function removeRecord<T extends { time: number }>(list: T[], item: T): boolean {
	const index = locate(list, item);
	if (index < 0) return false;
	list.splice(index, 1);
	useCloudSave().markDirty();
	return true;
}

/** 统一删除流程：确认 → 仅删回放或删整条记录 */
export async function deleteRecordFlow<T extends ReplayCarrier>(
	list: T[],
	item: T,
	game: string,
	title: string,
): Promise<boolean> {
	const hasReplay = Boolean(item.replayV2 || item.replay || item.log);
	const action = await askRecordDelete({ game, title, hasReplay });
	if (action === "replay") return removeReplay(list, item);
	if (action === "record") return removeRecord(list, item);
	return false;
}
