import type { Camera, Engine, Frame, Mesh, Sprite } from './gl/engine';
import { Geo, K, mat } from './gl/geo';
import { chain, lerp, rotZ, translate, type V3 } from './gl/math';
import * as T from './kit';
import { M, type Ctx } from './kit';
import { LANDMARKS } from './landmarks';
import { lookAtHour } from './look';
import { PLACES } from './places';
import { createRng } from './rng';
import { createSigns } from './signs';
import { boltTime, sky } from './sky.svelte';

const SEED = 20261219;
/** 角色走動的深度 */
export const LANE = 0.2;
const X0 = -90;
const X1 = 118;

/** 閃爍頻道：0 恆亮、1 壞掉的路燈、2 接觸不良、3 螢幕、4 ON AIR、5 警示燈、6/7 跑馬燈（7 兼火光） */
export function flickers(t: number, still: boolean): number[] {
	if (still) return [1, 1, 1, 1, 1, 1, 1, 0.8];
	const n = (k: number) =>
		Math.sin(t * k) * 0.5 + Math.sin(t * k * 2.7 + 1) * 0.3 + Math.sin(t * k * 5.3 + 2) * 0.2;
	const cut = Math.sin(t * 0.7) + Math.sin(t * 1.9 + 2);
	return [
		1,
		cut > 0.9 ? (Math.sin(t * 47) > 0 ? 0.9 : 0.12) : 1,
		0.86 + 0.14 * n(9),
		0.86 + 0.12 * n(6),
		0.93 + 0.07 * n(3),
		0.12 + 0.88 * Math.max(0, Math.sin(t * 2.1)) ** 3,
		Math.floor(t * 3.2) % 2 ? 1 : 0.22,
		Math.floor(t * 3.2) % 2 ? 0.3 : 0.92 + 0.08 * n(13)
	];
}

function skyline(c: Ctx) {
	const { g, r, restored } = c;
	const paint = (dark: string, bright: string) => mat(restored ? bright : dark, K.farWindows);
	// 中景：退後兩個街區，有窗有屋頂設備
	for (let x = X0 - 10; x < X1 + 10;) {
		const w = r.f(5, 10);
		const h = r.f(4.5, 10);
		const z = r.f(-19, -26);
		const m = paint(
			r.pick(['#59655f', '#64635a', '#4f5d60']),
			r.pick(['#a58d92', '#8d86a6', '#b49a86'])
		);
		// 廢墟的樓頂缺角；用三塊不同高度拼出斷面
		const cut = !restored && r.p(0.6);
		for (let k = 0; k < 3; k++)
			g.box(
				x + w * (k / 3 + 1 / 6),
				0,
				z - 4,
				w / 3 + 0.01,
				h * (cut ? 1 - r.f(0, 0.34) * (k === 1 ? 0.5 : 1) : 1),
				8,
				m
			);
		if (r.p(0.6)) T.waterTower(c, x + w * 0.4, h * (cut ? 0.7 : 1), z - 3);
		if (restored && r.p(0.4))
			g.box(x + w * 0.5, h + 0.2, z, w * 0.5, 1, 0.2, M.steel, {
				m: mat('#ffffff', K.sign, { e: 0.5 }),
				uv: r.pick(c.signs.shops)
			});
		x += w + r.f(0.5, 6);
	}
	// 遠景：只剩輪廓和霧
	for (let x = X0 - 80; x < X1 + 80;) {
		const w = r.f(7, 17);
		const h = r.f(6, 17);
		const z = r.f(-55, -95);
		const m = paint('#46514f', '#8a7a9c');
		const steps = r.i(1, 3);
		for (let k = 0; k < steps; k++)
			g.box(x + w / 2, 0, z, w * (1 - k * 0.28), h * (1 - (steps - 1 - k) * 0.24), 12, m);
		if (r.p(0.4))
			g.beam(
				[x + w / 2, h, z],
				[x + w / 2 + (restored ? 0 : r.f(-1, 1)), h + r.f(2, 6), z],
				0.14,
				M.dark
			);
		x += w * r.f(0.75, 1.5);
	}
	// 首頁背景裡的巨構：斷掉的巨環和升入雲端的塔
	const mega = mat(restored ? '#6f6290' : '#3f4c4b', K.farWindows);
	for (let i = 0; i < 64; i++) {
		const a = (i / 64) * Math.PI;
		if (!restored && i > 27 && i < 35) continue;
		const p = (t: number): V3 => [-34 + Math.cos(t) * 40, -6 + Math.sin(t) * 40, -150];
		g.beam(p(a), p(a + Math.PI / 64 + 0.004), 1.7, mega);
	}
	g.box(78, 0, -165, 13, 80, 13, mega);
	for (const s of [-9, 9]) g.box(78 + s, 0, -163, 2.2, 80, 2.2, mega);
	for (let y = 10; y < 70; y += 9) g.box(78, y, -160, 24, 1.1, 6, mega);
}

function ground(g: Geo, restored: boolean) {
	const road = mat(restored ? '#4c4a56' : '#45494a', K.road);
	const pave = mat(restored ? '#b0a29a' : '#7e827b', K.pavement);
	for (let x = X0 - 30; x < X1 + 30; x += 8) {
		g.quad([x, 0, 21], [x + 8, 0, 21], [x + 8, 0, -1.75], [x, 0, -1.75], road);
		g.quad([x, 0.14, -1.75], [x + 8, 0.14, -1.75], [x + 8, 0.14, -14], [x, 0.14, -14], pave);
		g.quad(
			[x, 0, -1.75],
			[x + 8, 0, -1.75],
			[x + 8, 0.14, -1.75],
			[x, 0.14, -1.75],
			M.concrete
		);
		g.quad(
			[x, 0, -14],
			[x + 8, 0, -14],
			[x + 8, 0, -190],
			[x, 0, -190],
			mat(restored ? '#4c4658' : '#39423f', K.concrete)
		);
	}
}

function dressing(c: Ctx) {
	const { g, r, restored } = c;
	const near = (x: number, d: number) => PLACES.some((p) => Math.abs(p.x - x) < d);

	// 地標之間的街屋，留幾條看得穿的巷子
	const slots: [number, number][] = [
		[-84, -66],
		[-39.5, -33.5],
		[-18.5, -7.2],
		[7.2, 14.4],
		[36.2, 43.4],
		[59.5, 71],
		[82.5, 112]
	];
	let n = 0;
	for (const [a, b] of slots)
		for (let x = a; b - x > 4.6;) {
			const w = Math.min(b - x, r.f(5.4, 8.2));
			const w2 = b - x - w < 4.6 ? b - x : w;
			house(c, x + w2 / 2, w2, n++);
			x += w2 + (r.p(0.5) ? r.f(0.9, 1.8) : 0.05);
		}

	// 電線桿和跨街電線
	let prev: V3[] | null = null;
	// 位置避開地標正面
	for (const px of [
		-88, -76, -64, -41.6, -33.4, -19, -7, 7, 14.9, 36, 44.6, 60, 69.4, 83.6, 97, 111
	]) {
		const tips = T.utilityPole(c, px, -2.2, restored ? 0 : r.f(-0.45, 0.45));
		if (prev)
			tips.slice(0, 3).forEach((p, i) =>
				g.cable(prev![i], p, r.f(0.3, restored ? 0.6 : 1), 0.015, M.wire, 12)
			);
		prev = tips;
		if (r.p(0.6)) g.cable(tips[3], [px + r.f(-4, 4), r.f(4, 6), -5.2], 0.5, 0.018, M.wire, 8);
	}
	for (let x = X0 + 7, i = 0; x < X1; x += restored ? 12 : 15.5, i++)
		if (!near(x, restored ? 5.5 : 1.8))
			T.streetLamp(c, x, -2.05, restored ? 'on' : (['on', 'dead', 'broken'] as const)[i % 3]);

	// 路邊停著的東西，都在角色後方
	const paints = restored
		? ['#c8443a', '#e6e2d6', '#3c7a9c', '#e0a63c']
		: ['#6e4038', '#7e7f74', '#41585f', '#7a6438'];
	for (const [i, x] of [-42.5, -12.2, 15.6, 39.5, 63.6, 88].entries())
		T.car(c, x, -3.0 + (restored ? 1.9 : 1.75), paints[i % 4]);
	for (const [i, x] of [-35, -9.4, 12.6, 43, 66.5].entries())
		T.scooter(c, x, -3.1, paints[(i + 1) % 4]);

	for (let x = X0; x < X1; x += r.f(1.2, 3.4)) {
		if (restored) {
			if (r.p(0.25) && !near(x, 4)) {
				g.box(x, 0.14, -2.7, 1.5, 0.4, 0.6, M.concrete);
				for (const k of [-0.4, 0, 0.4]) T.bush(c, x + k, 0.45, -2.7, 0.65);
			}
			continue;
		}
		T.tuft(c, x, 0.02, r.p(0.6) ? -1.7 : r.f(1.6, 7), r.f(0.7, 1.5));
		if (r.p(0.4) && !near(x, 3.4))
			T.rubble(c, x, r.p(0.6) ? -4.3 : r.f(2, 6), r.f(0.8, 2), 1, r.i(3, 8));
		if (r.p(0.12) && !near(x, 4))
			T.barrel(c, x, -4.4, r.pick(['#6c4a38', '#48605e', '#77673c']), 0.14);
	}

	// 前景：靠近鏡頭的輪廓，壓低才不會擋住角色
	for (let x = X0; x < X1; x += r.f(9, 17)) {
		const z = r.f(8.4, 9.6);
		const kind = r.f();
		// 播音間前會跟人講話，不要擋住
		if (x > -4 && x < 8) continue;
		if (kind < 0.4) {
			for (let i = 0; i < 5; i++)
				g.beam(
					[x + i * 1.1, 0, z],
					[x + i * 1.1 + (restored ? 0 : r.f(-0.15, 0.15)), 0.85, z],
					0.05,
					M.dark
				);
			for (const y of [0.45, 0.85]) g.beam([x, y, z], [x + 4.4, y, z], 0.04, M.dark);
		} else if (kind < 0.75)
			for (let i = 0; i < 6; i++) T.tuft(c, x + r.f(-1.2, 1.2), 0, z + r.f(-0.5, 0.3), 2);
		else if (!restored) T.rubble(c, x, z, 2.6, 1.2, 12, M.dark);
	}
	if (restored) {
		// 跨街燈串
		for (let x = -80; x < 110; x += 13) {
			const [a, b]: V3[] = [
				[x, 7.3, -4.4],
				[x + 11, 7.6, -4.4]
			];
			g.cable(a, b, 0.9, 0.016, M.wire, 12);
			for (let i = 1; i < 12; i++) {
				const t = i / 12;
				g.ball(
					lerp(a[0], b[0], t),
					lerp(a[1], b[1], t) - 3.6 * t * (1 - t) - 0.12,
					-4.4,
					0.085,
					mat(r.pick(['#ffcf80', '#ff9a70', '#ffe6b0']), K.plain, { e: 0.8 }),
					{ segs: 6 }
				);
			}
		}
	} else {
		// 倒下來的號誌燈
		g.at(chain(translate(45.6, 0, 1.9), rotZ(1.35)), () => {
			g.beam([0, 0, 0], [0, 4.6, 0], 0.07, M.rust);
			g.box(0, 3.9, 0.2, 0.34, 0.95, 0.24, M.rubber);
		});
	}
}

function house(c: Ctx, x: number, w: number, i: number) {
	T.house(c, x, -5.2, {
		w,
		d: 7.5,
		floors: [2, 3, 2, 3, 2][i % 5],
		wall: i % 5,
		damage: [0.15, 0.95, 0.5, 0.75, 0.3][i % 5]
	});
}

export type Street = ReturnType<typeof createStreet>;

export function createStreet(engine: Engine, restored: boolean) {
	const signs = createSigns(restored);
	engine.upload('atlas', signs.canvas);
	const shared = { restored, signs, lights: [] as Ctx['lights'], smoke: [] as Ctx['smoke'] };
	const make = (seed: number, draw: (c: Ctx) => void): Mesh => {
		const g = new Geo();
		draw({ ...shared, g, r: createRng(SEED + seed) });
		return engine.mesh(g);
	};
	const meshes = [
		make(1, skyline),
		make(2, dressing),
		...PLACES.map((p, i) => make(10 + i, (c) => LANDMARKS[p.id](c, p.x)))
	];
	const road = new Geo();
	ground(road, restored);
	const floor = engine.mesh(road);

	/** 天空的雲每天不一樣，以台灣日期為種子 */
	const day = Math.floor((Date.now() / 3600_000 + 8) / 24) % 997;

	/** 風累積吹了多遠，風速變化時飄的東西才不會跳開 */
	let blown = 0;
	let last = 0;

	/** 手機螢幕小，鏡頭要靠近一點人才看得清楚 */
	const touch = window.matchMedia('(hover: none)').matches;

	/** near 從 0 到 1：打開地點時鏡頭往前推；talk：對話時把人抬高，下面留給對話框 */
	function camera(
		x: number,
		W: number,
		H: number,
		sway: number,
		near = 0,
		talk = 0,
		close = 0
	): Camera {
		// 一個低解析度像素是幾公尺；推近後的大小不受手機放大影響，選單旁邊才留得住人
		const wide = W < H ? 0.044 : 0.0345;
		const walk = W < H ? 0.028 : touch ? 0.027 : wide;
		const px = lerp(walk * (1 - 0.3 * near), wide * (1 - close), talk);
		const D = 22;
		const view = H * px;
		// 直式的選項疊在對話框上面，最多約 230 像素高
		const feet = W < H ? lerp(0.25, 230 / H, talk) : 0.2 + 0.18 * talk;
		const cy = view * (0.5 - feet) + 0.9 * near;
		return {
			eye: [x + sway * 0.9, cy + 2.3, D],
			target: [x, cy, 0],
			fov: 2 * Math.atan(view / 2 / Math.hypot(D, 2.3)),
			near: talk > 0 ? 2 : 4,
			far: 260
		};
	}

	function frame(o: {
		cam: Camera;
		hour: number;
		t: number;
		still: boolean;
		fade: number;
		actors: Frame['actors'];
		hero?: Frame['hero'];
		lantern: V3;
		x: number;
	}): Frame {
		const look = lookAtHour(o.hour, restored);
		const { rain, wind } = look;
		if (!o.still) blown += Math.min(0.1, Math.max(0, o.t - last)) * wind * 3.6;
		last = o.t;
		const { since } = boltTime(o.t);
		// 柔和地亮一下，不連閃
		const bolt =
			o.still || since < 0
				? 0
				: Math.min(1, since / 0.12) * Math.exp(-since * 3.2) * sky.now.storm;
		if (bolt > 0) {
			const lit = (v: V3, k: number) =>
				v.map((n, i) => n + [0.7, 0.8, 1][i] * bolt * k) as V3;
			look.skyTop = lit(look.skyTop, 0.3);
			look.skyLow = lit(look.skyLow, 0.45);
			look.fog = lit(look.fog, 0.2);
			look.ambUp = lit(look.ambUp, 0.3);
		}
		const flicker = flickers(o.t, o.still);
		const cx = o.cam.target[0];
		const lights = shared.lights
			.filter((l) => Math.abs(l.p[0] - cx) < 24 + l.r)
			.map((l) => T.flickered(l, look.lamps * flicker[l.f]));
		lights.push({
			p: o.lantern,
			r: 7,
			c: [3.4 * look.lamps, 1.9 * look.lamps, 0.8 * look.lamps]
		});
		const sprites: Sprite[] = [];
		const smokeCol = look.fog.map((v, i) => v * 1.1 + look.sun[i] * 0.16) as V3;
		for (const s of shared.smoke) {
			if (Math.abs(s.p[0] - cx) > 40) continue;
			for (let i = 0; i < s.n; i++) {
				const k = ((o.still ? 0 : o.t * (0.32 / Math.sqrt(s.rise))) + i / s.n) % 1;
				sprites.push({
					p: [
						s.p[0] +
							k * k * s.rise * wind * 1.5 +
							Math.sin(i * 2.4 + k * 5) * s.size * 0.3,
						s.p[1] + k * s.rise,
						s.p[2]
					],
					size: s.size * (0.6 + k * 1.7),
					c: smokeCol,
					a: s.a * Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.08)) * (1 - k * 0.5),
					kind: 0,
					seed: i * 3.1
				});
			}
		}
		// 飄過鏡頭的灰塵或花瓣
		for (let i = 0; i < 46 && rain < 0.3; i++) {
			const h = (n: number) => (((Math.sin(i * 91.7 + n * 37.3) * 43758.5) % 1) + 1) % 1;
			const drift = o.still ? 0 : o.t;
			const span = 30;
			const px =
				cx -
				span / 2 +
				((((h(1) * span + blown * (0.4 + h(2) * 0.6) - cx) % span) + span) % span);
			sprites.push({
				p: [px, 0.3 + h(3) * 8 + Math.sin(drift * 0.6 + i) * 0.3, -6 + h(4) * 11],
				size: 0.022 + h(5) * 0.026,
				c: restored ? [1.2, 0.6, 0.6] : [0.7, 0.75, 0.65],
				a: 0.5,
				kind: 1,
				seed: 0
			});
		}
		// 打在地上濺起的水花
		const drops = o.still ? 0 : Math.round(rain * 90);
		for (let i = 0; i < drops; i++) {
			const life = o.t * 2.6 + i * 0.37;
			const n = Math.floor(life);
			const k = life - n;
			const h = (m: number) =>
				(((Math.sin((n % 997) * 12.9 + i * 78.2 + m * 37.7) * 43758.5) % 1) + 1) % 1;
			const z = -4 + h(2) * 11;
			sprites.push({
				p: [
					cx - 16 + h(1) * 32 + (h(3) - 0.5) * k * 0.3,
					(z < -1.75 ? 0.16 : 0.02) + (0.5 + h(4)) * k * (1 - k) * 0.7,
					z
				],
				size: 0.026,
				c: look.ambUp.map((v, j) => v * 1.6 + look.fog[j] * 0.5) as V3,
				a: 0.75 * (1 - k),
				kind: 1,
				seed: 0
			});
		}
		return {
			look,
			camera: o.cam,
			time: o.still ? 0 : o.t,
			seed: day * 3.7,
			wear: restored ? 0.08 : 1,
			indoor: false,
			meshes: meshes.filter((m, i) => i < 2 || (m.x1 > cx - 34 && m.x0 < cx + 34)),
			ground: [floor],
			actors: o.actors,
			hero: o.hero,
			lights,
			sprites,
			flicker,
			fade: o.fade,
			focus: [cx, 4, -5],
			focusR: 27,
			mist: {
				x: -37,
				soft: 9,
				den: restored ? 0.055 : 0.085,
				c: look.fog.map((v) => v * 0.95) as V3
			}
		};
	}
	/** 近景會借用招牌貼圖，回到街上時換回來 */
	return { camera, frame, restore: () => engine.upload('atlas', signs.canvas) };
}
