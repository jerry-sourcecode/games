/** 可复现的 32 位伪随机数生成器（mulberry32） */
export type Rng = () => number;

export interface StatefulRng {
	next(): number;
	getState(): number;
	setState(state: number): void;
}

export function makeStatefulRng(seed: number): StatefulRng {
	let a = seed >>> 0;
	return {
		next() {
			a = (a + 0x6d2b79f5) >>> 0;
			let t = a;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		},
		getState() {
			return a >>> 0;
		},
		setState(state: number) {
			a = state >>> 0;
		},
	};
}

export function makeRng(seed: number): Rng {
	const gen = makeStatefulRng(seed);
	return () => gen.next();
}

export function shuffleWith<T>(list: readonly T[], rng: Rng): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		const tmp = out[i]!;
		out[i] = out[j]!;
		out[j] = tmp;
	}
	return out;
}
