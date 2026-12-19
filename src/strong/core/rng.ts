/**
 * 《20 强》三个模组共用的随机源。
 *
 * 正常游玩时等价于 Math.random；回放时由各 store 接管：
 * - 录制：把每次随机结果写进当前动作的 rand 序列；
 * - 重放：按录制好的序列依次吐出，保证整局完全可复现。
 */
let randomSource: (() => number) | null = null;
let randomSink: ((value: number) => void) | null = null;

export function strongRandom(): number {
	const value = randomSource ? randomSource() : Math.random();
	if (randomSink) randomSink(value);
	return value;
}

/** 指定随机数来源（null 恢复为 Math.random） */
export function setStrongRandomSource(next: (() => number) | null) {
	randomSource = next;
}

/** 监听随机结果（录制回放用；null 取消监听） */
export function setStrongRandomSink(next: ((value: number) => void) | null) {
	randomSink = next;
}
