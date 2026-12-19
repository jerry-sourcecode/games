/** 可复现的伪随机数（Mulberry32），供《铁盔》回放重建使用 */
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

/** 生成新的随机种子 */
export function randomSeed(): number {
    return (Math.random() * 0xffffffff) >>> 0;
}
