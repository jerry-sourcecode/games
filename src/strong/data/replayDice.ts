import {
    closeDiceTable,
    diceRolling,
    diceSettled,
    rollDiceTable,
    type DiceRollRequest,
} from "./diceTable";
import { waitDiceTableIdle, type DiceTableView } from "@/utils/diceTableIdle";

/** 回放帧里记录的一次骰盘投掷：骰子（颜色 + 点数）与当时落定的结果 */
export interface ReplayDiceRoll {
    requests: DiceRollRequest[];
    landed: number[];
}

/** 20 强的骰盘视图：回放切帧时用来等待 / 收起仍在展示的骰盘 */
export const strongDiceTableView: DiceTableView = {
    rolling: diceRolling,
    settled: diceSettled,
    close: closeDiceTable,
};

/**
 * 回放时重放 3D 骰盘：按记录的落点重新滚一遍骰子，只做展示（不改动回放帧里的局面）。
 *
 * 每次投掷都会等玩家点「关闭骰盘」（或超时）后才继续下一次；
 * 全部展示完返回 true；骰盘不可用（无 WebGL / 加载失败）返回 false；
 * `isCancelled` 返回 true 时立即中止（切帧 / 退出回放）并返回 false。
 */
export async function playReplayDiceRolls(
    rolls: ReplayDiceRoll[] | undefined,
    isCancelled: () => boolean = () => false,
): Promise<boolean> {
    if (!rolls?.length) return false;
    for (const roll of rolls) {
        // 上一轮骰盘仍在展示（或还在抛掷）时先等它让出，避免 busy 导致直接失败
        if (!(await waitDiceTableIdle(strongDiceTableView, isCancelled))) return false;
        const requests: DiceRollRequest[] = roll.requests.map((request, index) => ({
            color: request.color,
            // 用当时落定的点数作为骰面，保证回放看到的结果与当步一致
            value: roll.landed[index] ?? request.value,
        }));
        const ok = await rollDiceTable(requests);
        if (isCancelled()) return false;
        if (!ok) return false;
    }
    return !isCancelled();
}
