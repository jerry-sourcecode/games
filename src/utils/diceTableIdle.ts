import type { Ref } from "vue";

/** 一套 3D 骰盘的可见状态（铁盔 / 20 强各自维护一个模块级实例） */
export interface DiceTableView {
    /** 骰盘是否可见（抛掷中或停稳等待关闭） */
    rolling: Ref<boolean>;
    /** 骰子是否已经停稳 */
    settled: Ref<boolean>;
    /** 直接关闭骰盘 */
    close: () => void;
}

/** 等待骰盘让出时的轮询间隔 */
const POLL_MS = 30;

function wait(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * 等待骰盘让出（不再可见）：已停稳等待关闭的骰盘会被自动关掉，
 * 仍在抛掷则等它停稳后再关。`isCancelled` 返回 true 时放弃等待并返回 false。
 */
export async function waitDiceTableIdle(
    table: DiceTableView,
    isCancelled: () => boolean = () => false,
): Promise<boolean> {
    while (table.rolling.value) {
        if (isCancelled()) return false;
        if (table.settled.value) table.close();
        await wait(POLL_MS);
    }
    return !isCancelled();
}
