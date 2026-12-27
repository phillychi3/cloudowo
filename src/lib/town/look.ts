import { lerp, lerp3, type V3 } from './gl/math';
import type { Look } from './gl/engine';
import { sky, type Weather } from './sky.svelte';

const lin = (hex: string, k = 1): V3 =>
	[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * k) as V3;

const base = {
	moonDir: [0.13, 0.085, -1] as V3,
	moonSize: 0.03,
	glow: [1.03, 1, 0.96] as V3,
	wet: 0,
	rain: 0,
	wind: 0
};

// ── 廢墟：冷色的夜，暖色只來自還有人在的地方 ──
const RUIN_NIGHT: Look = {
	...base,
	skyTop: lin('#0b1a26'),
	skyLow: lin('#3b6a70', 0.62),
	sun: lin('#9fd0e4', 0.5),
	sunDir: [-0.62, 0.72, 0.5],
	ambUp: lin('#4b7690', 0.36),
	ambDown: lin('#273a38', 0.34),
	fog: lin('#34606a', 0.5),
	fogDen: 0.0125,
	stars: 0.9,
	cloud: 0.55,
	moon: lin('#e2efe2', 1.25),
	air: 0.0085,
	shaft: 0.0016,
	exposure: 1.12,
	shade: [0, 0.012, 0.022],
	lamps: 1
};
const RUIN_DAWN: Look = {
	...RUIN_NIGHT,
	skyTop: lin('#4a6078'),
	skyLow: lin('#e8a07c', 0.95),
	sun: lin('#ffb27c', 1.9),
	sunDir: [-0.85, 0.36, 0.5],
	ambUp: lin('#7f8ca0', 0.6),
	ambDown: lin('#6a5148', 0.45),
	fog: lin('#b0918f', 0.7),
	fogDen: 0.016,
	stars: 0.05,
	cloud: 0.75,
	moon: lin('#ffd6a8', 2.2),
	air: 0.006,
	shaft: 0.0022,
	exposure: 1,
	shade: [0.01, 0.004, 0.02],
	lamps: 0.7
};
const RUIN_DAY: Look = {
	...RUIN_NIGHT,
	skyTop: lin('#7fa3ab'),
	skyLow: lin('#cfd6c6', 0.95),
	sun: lin('#fff0d0', 2.3),
	sunDir: [-0.45, 0.85, 0.55],
	ambUp: lin('#a9bcc0', 0.62),
	ambDown: lin('#7c7768', 0.4),
	fog: lin('#b9c4b8', 0.85),
	fogDen: 0.013,
	stars: 0,
	cloud: 0.85,
	moon: lin('#fffbe8', 1.6),
	moonDir: [0.2, 0.22, -1],
	air: 0.002,
	shaft: 0.0007,
	exposure: 0.92,
	shade: [0, 0.006, 0.008],
	lamps: 0.3
};
const RUIN_DUSK: Look = {
	...RUIN_DAWN,
	skyTop: lin('#3b3a5e'),
	skyLow: lin('#ea7a4e', 0.9),
	sun: lin('#ff9a62', 1.5),
	sunDir: [0.85, 0.34, 0.5],
	ambUp: lin('#6a78b4', 0.72),
	ambDown: lin('#4a4468', 0.6),
	fog: lin('#8c6478', 0.6),
	air: 0.004,
	shade: [0.004, 0.006, 0.045],
	moon: lin('#ffb070', 2.6),
	moonDir: [0.13, 0.05, -1],
	stars: 0.15,
	lamps: 0.85
};

// ── 全盛：乾淨、溫暖、燈火通明 ──
const MODERN_NIGHT: Look = {
	...RUIN_NIGHT,
	skyTop: lin('#14123a'),
	skyLow: lin('#5a4a8c', 0.7),
	sun: lin('#aab4ff', 0.6),
	ambUp: lin('#6660a4', 0.42),
	ambDown: lin('#4a3450', 0.4),
	fog: lin('#5a4684', 0.5),
	fogDen: 0.009,
	cloud: 0.35,
	moon: lin('#fff0d0', 1.3),
	shade: [0.012, 0.002, 0.028]
};
const MODERN_DUSK: Look = {
	...RUIN_DUSK,
	skyTop: lin('#3a3478'),
	skyLow: lin('#ff9a6a', 1.05),
	sun: lin('#ffac74', 1.7),
	ambUp: lin('#8878b8', 0.66),
	ambDown: lin('#8a5460', 0.5),
	fog: lin('#b0789a', 0.65),
	fogDen: 0.009,
	cloud: 0.5
};
const MODERN_DAY: Look = {
	...RUIN_DAY,
	skyTop: lin('#3f86cc'),
	skyLow: lin('#bfe2f2', 0.95),
	ambUp: lin('#a8c8ec', 0.66),
	fog: lin('#b4d4e8', 0.85),
	fogDen: 0.007,
	cloud: 0.7,
	shade: [0, 0.004, 0.016]
};
const MODERN_DAWN: Look = {
	...MODERN_DUSK,
	sunDir: [-0.85, 0.36, 0.5],
	skyLow: lin('#ffc09a', 1),
	moon: lin('#ffe0b0', 2.2)
};

type Key = [number, Look];
const cycle = (n: Look, dawn: Look, day: Look, dusk: Look): Key[] => [
	[0, n],
	[4.6, n],
	[6.2, dawn],
	[8.5, day],
	[15.8, day],
	[17.8, dusk],
	[19.6, n],
	[24, n]
];
const RUINS = cycle(RUIN_NIGHT, RUIN_DAWN, RUIN_DAY, RUIN_DUSK);
const MODERN = cycle(MODERN_NIGHT, MODERN_DAWN, MODERN_DAY, MODERN_DUSK);

const luma = (c: V3) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
/** 褪色並調暗 */
const pale = (c: V3, k: number, gain = 1): V3 =>
	lerp3(c, [luma(c) * 0.94, luma(c), luma(c) * 1.05], k).map((v) => v * gain) as V3;

/** 把天氣疊到這個時刻的光線上；晴天就是原本的樣子 */
function weathered(l: Look, w: Weather): Look {
	const cover = Math.max(0, (w.cloud - 0.35) / 0.65);
	const g = Math.min(1, cover * 0.55 + w.rain * 0.45 + w.fog * 0.35);
	const low = pale(l.skyLow, g * 0.6, 1 - 0.3 * g);
	return {
		...l,
		// 陰天整片天空差不多亮，太陽和月亮退到雲後面
		skyTop: lerp3(pale(l.skyTop, g * 0.7), low, g * 0.4 + w.fog * 0.3),
		skyLow: low,
		sun: pale(l.sun, g * 0.6, 1 - 0.82 * g),
		ambUp: pale(l.ambUp, g * 0.45, 1 + 0.12 * g),
		ambDown: pale(l.ambDown, g * 0.35),
		fog: pale(l.fog, g * 0.5, 1 - 0.12 * g),
		fogDen: l.fogDen * (1 + 0.7 * g) + w.fog * 0.034 + w.rain * 0.003,
		stars: l.stars * (1 - g) * (1 - cover),
		cloud: lerp(l.cloud, 0.95, cover),
		moon: lerp3(l.moon, low, Math.min(1, g * 1.5)),
		air: l.air * (1 + 0.5 * w.fog + 0.35 * w.rain),
		shaft: l.shaft * (1 - g),
		// 天色暗，路燈提早亮
		lamps: Math.max(l.lamps, 0.3 + 0.45 * g),
		wet: w.wet,
		rain: w.rain,
		wind: w.wind
	};
}

/** 這個時刻、現在天氣的光線 */
export const lookAtHour = (hour: number, restored: boolean): Look =>
	weathered(clearSky(hour, restored), sky.now);

function clearSky(hour: number, restored: boolean): Look {
	const keys = restored ? MODERN : RUINS;
	hour = ((hour % 24) + 24) % 24;
	let i = keys.findIndex(([h]) => h > hour) - 1;
	if (i < 0) i = 0;
	const [h0, a] = keys[i];
	const [h1, b] = keys[i + 1];
	const u = (hour - h0) / (h1 - h0);
	const t = u * u * (3 - 2 * u);
	return Object.fromEntries(
		(Object.keys(a) as (keyof Look)[]).map((k) => {
			const [p, q] = [a[k], b[k]];
			return [k, typeof p === 'number' ? lerp(p, q as number, t) : lerp3(p, q as V3, t)];
		})
	) as Look;
}

/** 室內：月光從窗戶進來，環境光壓到很低 */
export function roomLook(hour: number, restored: boolean): Look {
	const l = lookAtHour(hour, restored);
	const dim = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
	const day = 1 - l.lamps;
	return {
		...l,
		sun: dim(l.sun, 3.6 - 2.4 * day),
		sunDir: [-0.5, 0.62, -0.72],
		ambUp: dim(l.ambUp, restored ? 0.42 : 0.4),
		ambDown: dim(l.ambDown, restored ? 0.4 : 0.34),
		air: 0.0012,
		shaft: 0.04 - 0.024 * day,
		exposure: 1.15,
		lamps: 1,
		wet: 0,
		rain: 0,
		wind: 0
	};
}
