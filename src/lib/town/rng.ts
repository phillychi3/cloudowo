import { mulberry32 } from '$lib/ruins/city';

export type Rng = ReturnType<typeof createRng>;

export function createRng(seed: number) {
	const r = mulberry32(seed);
	const f = (a = 0, b = 1) => a + r() * (b - a);
	return {
		f,
		i: (a: number, b: number) => Math.floor(f(a, b + 1)),
		p: (chance: number) => r() < chance,
		pick: <T>(list: readonly T[]) => list[Math.floor(r() * list.length)]
	};
}
