/**
 * 确定性伪随机数发生器（mulberry32）。
 *
 * 回放只保存 seed + 行动序列，重放时必须用同一个 seed、以完全相同的顺序
 * 消费随机数，才能得到与原局一模一样的牌序和订单需求。
 */

/** 用 seed 创建一个 PRNG，返回 (0, 1) 区间的下一个数 */
export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 新对局用的随机种子（32 位无符号整数） */
export function randomSeed(): number {
    return Math.floor(Math.random() * 0x100000000) >>> 0;
}
