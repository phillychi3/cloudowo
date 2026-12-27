import { renderCity } from '$lib/ruins/city';
import { applyLight, lightAt } from '$lib/ruins/daylight';
import type { Camera, Engine, Frame, Sprite } from './gl/engine';
import { Geo, K, mat, tint } from './gl/geo';
import { chain, lerp, lerp3, rotX, rotY, rotZ, translate, type V3 } from './gl/math';
import * as T from './kit';
import { M, light, type Ctx } from './kit';
import { roomLook } from './look';
import { createRng } from './rng';
import { createSigns } from './signs';
import { flickers } from './street';

/** 螢幕中心與大小（公尺） */
const SCREEN = { x: -0.55, y: 1.235, z: -1.235, w: 0.6, h: 0.45 };
export const ROOM = {
	min: -2.7,
	max: 2.85,
	lane: 0.15,
	desk: [-1.5, 0.75],
	door: 2.75,
	spawn: 0.62
};

/** 螢幕裡是首頁的城市加終端機視窗 */
function drawScreen(hour: number, restored: boolean) {
	const [w, h] = [256, 192];
	const city = document.createElement('canvas');
	city.width = w;
	city.height = h;
	city.getContext('2d')!.putImageData(
		applyLight(renderCity(w, h, undefined, restored), lightAt(hour, restored)),
		0,
		0
	);
	const c = document.createElement('canvas');
	c.width = 1024;
	c.height = 768;
	const ctx = c.getContext('2d')!;
	ctx.imageSmoothingEnabled = false;
	ctx.filter = 'brightness(2.2)';
	ctx.drawImage(city, 0, 0, 1024, 768);
	ctx.filter = 'none';
	const ink = restored ? '#ffd27a' : '#00ff96';
	const panel = (
		x: number,
		y: number,
		pw: number,
		ph: number,
		title: string,
		lines: string[]
	) => {
		ctx.fillStyle = restored ? 'rgba(22,16,36,.92)' : '#000';
		ctx.fillRect(x, y, pw, ph);
		ctx.strokeStyle = ink;
		ctx.lineWidth = 6;
		ctx.strokeRect(x, y, pw, ph);
		ctx.fillStyle = ink;
		ctx.font = 'bold 44px monospace';
		ctx.fillText(title, x + 28, y + 62);
		ctx.font = '32px monospace';
		ctx.fillStyle = restored ? '#e4dcef' : '#7fe8c0';
		lines.forEach((l, i) => ctx.fillText(l, x + 28, y + 122 + i * 46));
	};
	panel(110, 70, 540, 290, 'WHITECLOUD', ['$ cat about.txt', "Hi! I'm WhiteCloud", '$ _']);
	panel(110, 392, 540, 300, 'BLOG', ['[01] ...........', '[02] ........', '[03] .............']);
	panel(690, 70, 230, 250, 'LINKS', ['> Blog', '> Projects']);
	return c;
}

function build(c: Ctx) {
	const { g, r, restored, signs } = c;
	const wall = mat(restored ? '#b9a4a0' : '#7c8278', K.concrete);
	const floor = mat(restored ? '#9a6c4c' : '#6a4f3c', K.wood);
	const oak = mat(restored ? '#a87448' : '#76573c', K.wood);
	const dark = tint(oak, 0.6);
	const beige = mat(restored ? '#e2dccb' : '#b9b39b', K.plain);
	const [L, R, B, F, H] = [-3.7, 3.7, -2.1, 1.7, 2.95];

	// ── 殼：後牆在窗和門的位置開洞，月光才照得進來 ──
	const win = { x0: -3.05, x1: -1.65, y0: 1.05, y1: 2.35 };
	const door = { x0: 2.25, x1: 3.25, y1: 2.15 };
	const back = (x0: number, x1: number, y0: number, y1: number) =>
		g.box((x0 + x1) / 2, y0, B - 0.1, x1 - x0, y1 - y0, 0.2, wall);
	back(L, win.x0, 0, H);
	back(win.x0, win.x1, 0, win.y0);
	back(win.x0, win.x1, win.y1, H);
	back(win.x1, door.x0, 0, H);
	back(door.x0, door.x1, door.y1, H);
	back(door.x1, R, 0, H);
	g.box(L - 0.1, 0, (B + F) / 2, 0.2, H, F - B + 0.4, wall);
	g.box(R + 0.1, 0, (B + F) / 2, 0.2, H, F - B + 0.4, wall);
	g.box(0, H, (B + F) / 2, R - L + 0.4, 0.2, F - B + 0.4, tint(wall, 0.7));
	// 地板的木紋沿 z 方向，用旋轉過的板子鋪
	for (let x = L; x < R; x += 0.24)
		g.box(
			x + 0.12,
			-0.1,
			(B + F) / 2 + 0.6,
			0.232,
			0.1 + r.f(0, 0.004),
			F - B + 1.4,
			tint(floor, r.f(0.78, 1.1))
		);
	g.box(0, -0.2, (B + F) / 2 + 0.6, R - L + 0.4, 0.12, F - B + 1.6, dark);
	g.box(0, 0, B + 0.03, R - L, 0.13, 0.04, dark);
	for (const x of [-1.3, 1.25]) g.box(x, H - 0.16, (B + F) / 2, 0.16, 0.16, F - B, dark);
	// 剖面外側是純黑
	for (const s of [-1, 1]) g.box(s * 9.2, -4, F + 0.1, 10.6, 12, 0.1, mat('#000000'));
	g.box(0, H + 0.05, F + 0.1, 8, 6, 0.1, mat('#000000'));
	g.box(0, -4.1, F + 0.75, 8, 4, 0.1, mat('#000000'));

	// ── 窗 ──
	const [wx, wy, ww, wh] = [(win.x0 + win.x1) / 2, win.y0, win.x1 - win.x0, win.y1 - win.y0];
	for (const s of [-1, 0, 1]) g.box(wx + (s * ww) / 2, wy, B, 0.06, wh, 0.12, dark);
	for (const k of [0, 0.5, 1]) g.box(wx, wy + k * wh - 0.03, B, ww + 0.08, 0.06, 0.12, dark);
	g.box(wx, wy - 0.09, B + 0.1, ww + 0.3, 0.06, 0.26, oak);
	for (const [s, w] of [
		[-1, 0.36],
		[1, 0.26]
	])
		for (let i = 0; i < 6; i++)
			g.cyl(
				wx + s * (ww / 2 + 0.1) - s * i * w * 0.2,
				0.75,
				B + 0.13,
				0.05,
				1.78,
				mat(restored ? '#c98a74' : '#5c4a48', K.cloth),
				6
			);
	g.beam([win.x0 - 0.3, 2.55, B + 0.13], [win.x1 + 0.3, 2.55, B + 0.13], 0.02, M.steel);
	g.cyl(wx + 0.42, wy - 0.03, B + 0.12, 0.07, 0.12, mat('#a5583e'), 8, 0.09);
	T.bush(c, wx + 0.42, wy + 0.08, B + 0.12, 0.24);
	// 窗外的樓
	for (let i = 0; i < 14; i++)
		g.box(
			-30 + i * 4.4,
			-8,
			-34 - r.f(0, 16),
			r.f(3, 5),
			r.f(9, 17),
			4,
			mat(restored ? '#8a7a9c' : '#46514f', K.farWindows)
		);

	// ── 書桌 ──
	const dx = -0.42;
	const dz = -1.52;
	const top = 0.76;
	g.box(dx, top - 0.05, dz, 2.35, 0.05, 0.86, oak);
	for (const s of [-1.1, 1.1])
		for (const k of [-0.36, 0.36]) g.box(dx + s, 0, dz + k, 0.07, top - 0.05, 0.07, dark);
	g.box(dx + 0.78, 0.2, dz, 0.56, 0.5, 0.74, oak);
	for (const y of [0.24, 0.48]) {
		g.box(dx + 0.78, y, dz + 0.38, 0.5, 0.2, 0.025, tint(oak, 1.12));
		g.box(dx + 0.78, y + 0.09, dz + 0.4, 0.14, 0.025, 0.03, M.steel);
	}

	// ── CRT：前框、收窄的後殼、弧面玻璃 ──
	g.at(translate(SCREEN.x, 0, 0), () => {
		const { y, z, w, h } = SCREEN;
		g.cyl(0, top, z - 0.18, 0.2, 0.05, beige, 14, 0.15);
		const fr = 0.055;
		const oy = y - h / 2 - fr - 0.03;
		const oh = h + fr * 2 + 0.05;
		for (const s of [-1, 1]) g.box((s * (w + fr)) / 2, oy, z - 0.02, fr, oh, 0.1, beige);
		g.box(0, oy, z - 0.02, w + fr * 2, fr + 0.03, 0.1, beige);
		g.box(0, y + h / 2, z - 0.02, w + fr * 2, fr + 0.02, 0.1, beige);
		const f: V3[] = [
			[-w / 2 - fr, oy, z - 0.07],
			[w / 2 + fr, oy, z - 0.07],
			[w / 2 + fr, oy + oh, z - 0.07],
			[-w / 2 - fr, oy + oh, z - 0.07]
		];
		const b: V3[] = [
			[-0.2, oy + 0.09, z - 0.52],
			[0.2, oy + 0.09, z - 0.52],
			[0.2, oy + 0.42, z - 0.52],
			[-0.2, oy + 0.42, z - 0.52]
		];
		for (let i = 0; i < 4; i++)
			g.quad(f[i], f[(i + 1) % 4], b[(i + 1) % 4], b[i], tint(beige, 0.85));
		const glass = mat('#ffffff', K.screen, { e: 1, f: 3 });
		const N = 8;
		const pt = (u: number, v: number): V3 => {
			const [a, d] = [u - 0.5, v - 0.5];
			return [a * w, y + d * h, z + 0.018 - (a * a + d * d) * 0.07];
		};
		for (let i = 0; i < N; i++)
			for (let j = 0; j < N; j++) {
				const [u0, u1, v0, v1] = [i / N, (i + 1) / N, j / N, (j + 1) / N];
				g.quad(pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), glass, [
					u0,
					1 - v1,
					u1,
					1 - v0
				]);
			}
		g.box(
			w / 2 - 0.02,
			oy + 0.025,
			z + 0.035,
			0.02,
			0.014,
			0.01,
			mat(restored ? '#ffd27a' : '#40ffa0', K.plain, { e: 1 })
		);
		for (let i = 0; i < 3; i++)
			g.box(
				w / 2 - 0.13 + i * 0.035,
				oy + 0.02,
				z + 0.034,
				0.02,
				0.02,
				0.012,
				tint(beige, 0.5)
			);
		// 便利貼
		g.at(chain(translate(-w / 2 - 0.02, y + 0.16, z + 0.034), rotZ(0.09)), () =>
			g.box(0, 0, 0, 0.07, 0.07, 0.004, mat('#e6cf5e'))
		);
	});
	light(
		c,
		[SCREEN.x, SCREEN.y, SCREEN.z + 0.32],
		restored ? [1, 0.7, 0.5] : [0.4, 1, 0.76],
		1.7,
		4.8,
		3
	);

	// 鍵盤、滑鼠、杯子、散落的東西
	g.at(chain(translate(SCREEN.x, top, -1.02), rotX(0.05)), () => {
		g.box(0, 0, 0, 0.5, 0.025, 0.17, beige);
		for (let j = 0; j < 4; j++)
			for (let i = 0; i < 13; i++)
				g.box(
					-0.222 + i * 0.037,
					0.025,
					-0.058 + j * 0.038,
					0.03,
					0.013,
					0.03,
					tint(beige, (i + j) % 5 ? 0.92 : 0.6)
				);
	});
	g.ball(SCREEN.x + 0.36, top + 0.012, -1.02, 0.036, beige, { sy: 0.55, sz: 1.5, segs: 8 });
	g.cyl(dx - 0.72, top, -1.16, 0.045, 0.1, mat('#a34236', K.cloth), 10);
	c.smoke.push({ p: [dx - 0.72, top + 0.11, -1.16], size: 0.035, rise: 0.36, a: 0.16, n: 5 });
	for (let i = 0; i < 5; i++)
		g.at(chain(translate(dx + 0.62, top + i * 0.03, -1.36), rotY(r.f(-0.3, 0.3))), () =>
			g.box(
				0,
				0,
				0,
				0.24,
				0.028,
				0.17,
				mat(r.pick(['#7a3b34', '#3f6a5c', '#8a7a48', '#4a5478']))
			)
		);
	g.box(dx - 0.98, top, -1.62, 0.3, 0.3, 0.2, mat('#4c3e34', K.wood));
	g.at(chain(translate(dx - 0.98, top + 0.17, -1.51), rotX(Math.PI / 2)), () =>
		g.cyl(0, 0, 0, 0.09, 0.015, M.rubber, 12)
	);

	// 檯燈
	const lx = dx + 0.98;
	g.cyl(lx, top, -1.62, 0.09, 0.025, M.steel, 12);
	g.beam([lx, top, -1.62], [lx + 0.06, top + 0.32, -1.66], 0.013, M.steel);
	g.beam([lx + 0.06, top + 0.32, -1.66], [lx - 0.1, top + 0.55, -1.5], 0.013, M.steel);
	g.at(chain(translate(lx - 0.13, top + 0.47, -1.45), rotX(0.35), rotZ(-0.35)), () => {
		g.lathe(
			0,
			0,
			0,
			[
				[0.115, 0],
				[0.05, 0.11],
				[0.03, 0.15]
			],
			12,
			mat(restored ? '#c8584a' : '#41705f', K.metal, { g: 0.5 })
		);
		g.ball(0, 0.02, 0, 0.035, mat('#ffd9a0', K.plain, { e: 1, f: 2 }), { segs: 8 });
	});
	light(c, [lx - 0.14, top + 0.4, -1.38], T.WARM, 1.9, 4.2, 2);

	// 椅子轉向一邊，像剛站起來
	g.at(chain(translate(-0.98, 0, -0.42), rotY(0.75)), () => {
		const cm = mat(restored ? '#5a4a78' : '#3c4a4a', K.cloth);
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * 6.283;
			g.beam([0, 0.09, 0], [Math.sin(a) * 0.27, 0.05, Math.cos(a) * 0.27], 0.02, M.rubber);
		}
		g.cyl(0, 0.08, 0, 0.025, 0.36, M.steel, 8);
		g.box(0, 0.44, 0, 0.46, 0.08, 0.44, cm);
		g.box(0, 0.62, 0.22, 0.42, 0.46, 0.06, cm);
		g.beam([0, 0.46, 0.2], [0, 0.7, 0.26], 0.02, M.steel);
	});

	// 主機與電線
	g.box(-1.34, 0, -1.55, 0.2, 0.46, 0.46, beige);
	for (const y of [0.3, 0.37]) g.box(-1.34, y, -1.315, 0.15, 0.04, 0.012, tint(beige, 0.6));
	g.box(-1.38, 0.2, -1.31, 0.016, 0.016, 0.012, mat('#40ffa0', K.plain, { e: 1, f: 6 }));
	for (let i = 0; i < 4; i++)
		g.cable(
			[-1.3 + i * 0.28, 0.6, -1.98],
			[-0.3 + i * 0.5, 0.05, -1.95],
			0.2,
			0.012,
			M.wire,
			7
		);

	// ── 牆上：層架、海報、無線電 ──
	for (const [x, y, w] of [
		[1.25, 1.62, 1.25],
		[1.25, 2.06, 1.25]
	]) {
		g.box(x, y, B + 0.15, w, 0.035, 0.27, oak);
		for (const s of [-0.5, 0.5])
			g.beam(
				[x + s * w * 0.8, y, B + 0.03],
				[x + s * w * 0.8, y - 0.14, B + 0.02],
				0.014,
				M.steel
			);
		for (let px = x - w / 2 + 0.06; px < x + w / 2 - 0.12;) {
			const bw = r.f(0.03, 0.065);
			const bh = r.f(0.17, 0.27);
			if (r.p(0.82))
				g.at(chain(translate(px, y + 0.035, B + 0.14), rotZ(r.p(0.12) ? 0.22 : 0)), () =>
					g.box(
						bw / 2,
						0,
						0,
						bw,
						bh,
						0.18,
						mat(
							r.pick([
								'#7a3b34',
								'#3f6a5c',
								'#8a7a48',
								'#4a5478',
								'#a5876a',
								'#5c4466'
							]),
							K.cloth
						)
					)
				);
			else px += 0.1;
			px += bw + 0.006;
		}
	}
	g.box(1.72, 1.655, B + 0.16, 0.24, 0.17, 0.15, mat('#5d4636', K.wood));
	for (const [i, [x, y, s]] of [
		[0.36, 1.72, 0.42],
		[-0.02, 2.12, 0.32],
		[-1.28, 1.62, 0.38]
	].entries())
		g.at(chain(translate(x, y, B + 0.012), rotZ([0.02, -0.05, 0.03][i])), () => {
			g.quad(
				[-s / 2, 0, 0],
				[s / 2, 0, 0],
				[s / 2, s * 1.37, 0],
				[-s / 2, s * 1.37, 0],
				mat('#ffffff', K.sign),
				signs.posters[[1, 3, 0][i]]
			);
		});
	g.at(chain(translate(-0.72, 2.2, B + 0.01), rotX(Math.PI / 2)), () => {
		g.cyl(0, 0, 0, 0.17, 0.03, M.rubber, 20);
		g.cyl(0, 0.03, 0, 0.145, 0.006, mat('#d8d2bd'), 20);
		g.beam([0, 0.045, 0], [0.05, 0.045, -0.07], 0.007, M.rubber);
		g.beam([0, 0.045, 0], [-0.03, 0.045, -0.115], 0.005, M.rubber);
	});

	// ── 右側：沙發床、箱子 ──
	const bed = mat(restored ? '#6f8fae' : '#4d5f62', K.cloth);
	g.box(1.25, 0, -1.6, 1.55, 0.26, 0.86, dark);
	g.box(1.25, 0.26, -1.6, 1.5, 0.16, 0.82, mat('#a39d8c', K.cloth));
	g.box(1.42, 0.41, -1.57, 1.16, 0.07, 0.86, bed);
	g.at(chain(translate(0.72, 0.42, -1.6), rotZ(0.12)), () =>
		g.ball(0, 0.06, 0, 0.21, mat('#d0cabb', K.cloth), { sy: 0.4, sz: 1.5, segs: 10 })
	);
	g.box(1.55, 0.3, -1.13, 0.8, 0.17, 0.03, bed);
	T.crate(c, -3.2, 0, -1.55, 0.6);
	T.crate(c, -3.18, 0.6, -1.6, 0.42);
	g.box(-2.45, 0, -1.72, 0.55, 0.32, 0.4, mat('#9b7a52', K.wood));
	T.barrel(c, 3.38, -0.6, restored ? '#5f8f98' : '#4f6864');

	// ── 門：門縫有外面的光 ──
	const door2 = mat(restored ? '#8f5a42' : '#5c4a3c', K.wood);
	const [mx, dw] = [(door.x0 + door.x1) / 2, door.x1 - door.x0];
	for (const s of [-1, 1])
		g.box(mx + (s * (dw + 0.08)) / 2, 0, B + 0.03, 0.1, door.y1 + 0.06, 0.16, dark);
	g.box(mx, door.y1, B + 0.03, dw + 0.18, 0.1, 0.16, dark);
	g.box(mx, 0.045, B, dw - 0.02, door.y1 - 0.06, 0.06, door2);
	for (const y of [0.25, 1.2]) g.box(mx, y, B + 0.035, dw - 0.3, 0.72, 0.02, tint(door2, 0.75));
	g.ball(mx + 0.36, 1.02, B + 0.08, 0.035, mat('#c8a050', K.metal, { g: 1 }), { segs: 8 });
	g.box(
		mx,
		0.004,
		B,
		dw,
		0.03,
		0.03,
		mat(restored ? '#ffc890' : '#a8dce0', K.plain, { e: 0.35 })
	);
	g.box(mx, door.y1 + 0.17, B + 0.05, 0.34, 0.13, 0.06, mat('#2c8a5c', K.plain, { e: 0.28 }));
	light(c, [mx, door.y1 + 0.1, B + 0.45], [0.3, 1, 0.6], 0.45, 2.4);
	// 掛著的外套和雨傘
	g.beam([1.98, 1.75, B + 0.02], [1.98, 1.75, B + 0.12], 0.014, M.steel);
	g.lathe(
		2.0,
		1.02,
		B + 0.12,
		[
			[0.17, 0],
			[0.15, 0.3],
			[0.13, 0.6],
			[0.04, 0.74]
		],
		9,
		mat('#6d5a3c', K.cloth),
		{ sz: 0.45 }
	);

	// 地毯、紙張、靴子
	g.box(-0.4, 0.003, -0.15, 2.5, 0.014, 1.25, mat(restored ? '#a04a4a' : '#5a3436', K.cloth));
	for (const k of [-0.52, 0.52])
		g.box(-0.4, 0.018, -0.15 + k, 2.4, 0.003, 0.06, mat('#a98a5c', K.cloth));
	for (let i = 0; i < 7; i++)
		g.at(chain(translate(r.f(-2.6, 1.8), 0.02, r.f(-0.9, 1.1)), rotY(r.f(0, 3))), () =>
			g.box(0, 0, 0, 0.15, 0.003, 0.21, mat('#c8c2ae'))
		);

	// 吊扇
	g.beam([0, H, -0.4], [0, H - 0.26, -0.4], 0.018, M.steel);
	g.cyl(0, H - 0.34, -0.4, 0.09, 0.1, M.steel, 10);
}

export function createRoom(engine: Engine, restored: boolean, hour: () => number) {
	const signs = createSigns(restored);
	engine.upload('atlas', signs.canvas);
	engine.upload('screen', drawScreen(hour(), restored));
	const g = new Geo();
	const c: Ctx = { g, r: createRng(77), restored, signs, lights: [], smoke: [] };
	build(c);
	const shell = engine.mesh(g);
	const fan = new Geo();
	for (let i = 0; i < 4; i++)
		fan.at(rotY((i * Math.PI) / 2), () =>
			fan.at(rotX(0.16), () => fan.box(0, 0, 0.4, 0.13, 0.012, 0.56, mat('#5b4636', K.wood)))
		);
	const blades = engine.mesh(fan);

	/** k：0 貼在螢幕前，1 看到整個房間 */
	const fits = (W: number, H: number, tan: number) => [
		SCREEN.h / 2 / tan,
		(SCREEN.w / 2 / tan) * (H / W)
	];
	const FOV = 0.42;
	const TAN = Math.tan(FOV / 2);
	const far = (W: number, H: number) => (W < H ? 4.1 : Math.max(3.35, (6.6 * H) / W)) / 2 / TAN;

	/** 玩遊戲時的 k：整個螢幕連外框都看得到 */
	function playAt(W: number, H: number) {
		const [h, w] = fits(W, H, TAN);
		const near = Math.min(h, w) * 0.96;
		const e = Math.log(Math.max(h / 0.8, w / 0.93) / near) / Math.log(far(W, H) / near);
		// 解 smoothstep 的反函數
		return 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, e))) / 3);
	}

	/** focus 為 1 時正對螢幕 */
	function camera(k: number, x: number, W: number, H: number, sway: number, focus = 0): Camera {
		const fov = FOV;
		const tan = TAN;
		const aspect = W / H;
		// 貼近時螢幕要蓋滿畫面
		const near = Math.min(...fits(W, H, tan)) * 0.96;
		const view = W < H ? 4.1 : Math.max(3.35, 6.6 / aspect);
		const wide = far(W, H);
		const half = (view * aspect) / 2;
		const limit = Math.max(0, 3.6 - half);
		const cx = Math.max(-limit, Math.min(limit, x));
		const e = k * k * (3 - 2 * k);
		const dist = near * (wide / near) ** e;
		// 距離以等比放大，目標點跟著同一個比例走，運鏡才不會甩
		const u = ((dist - near) / (wide - near)) * (1 - focus);
		const target = lerp3([SCREEN.x, SCREEN.y, SCREEN.z], [cx, W < H ? 1.5 : 1.36, -0.4], u);
		return {
			eye: [target[0] + sway * 0.45 * u, target[1] + 0.42 * u, target[2] + dist],
			target,
			fov,
			// 玩遊戲時切掉擋在螢幕前的椅子
			near: lerp(0.05, dist - 0.36, focus),
			far: 120
		};
	}

	function frame(o: {
		cam: Camera;
		t: number;
		still: boolean;
		fade: number;
		actors: Frame['actors'];
		hero?: Frame['hero'];
		lantern?: V3;
	}): Frame {
		const look = roomLook(hour(), restored);
		const flicker = flickers(o.t, o.still);
		const lights = c.lights.map((l) => T.flickered(l, flicker[l.f]));
		if (o.lantern) lights.push({ p: o.lantern, r: 2.6, c: [0.42, 0.23, 0.09] });
		const sprites: Sprite[] = [];
		for (const s of c.smoke)
			for (let i = 0; i < s.n; i++) {
				const k = ((o.still ? 0 : o.t * 0.22) + i / s.n) % 1;
				sprites.push({
					p: [s.p[0] + Math.sin(k * 5 + i) * 0.02, s.p[1] + k * s.rise, s.p[2]],
					size: s.size * (0.6 + k),
					c: [0.3, 0.32, 0.3],
					a: s.a * Math.sin(Math.PI * k),
					kind: 0,
					seed: i
				});
			}
		// 光束裡的灰塵
		for (let i = 0; i < 40 && o.cam.eye[2] > 3.5; i++) {
			const h = (n: number) => (((Math.sin(i * 57.3 + n * 21.7) * 43758.5) % 1) + 1) % 1;
			const d = o.still ? 0 : o.t * 0.06;
			sprites.push({
				p: [
					-3.2 + h(1) * 5 + Math.sin(d * 3 + i) * 0.2,
					0.2 + ((h(2) * 2.4 + d * (0.3 + h(3))) % 2.4),
					-1.8 + h(4) * 2.8
				],
				size: 0.007 + h(5) * 0.006,
				c: [0.5, 0.6, 0.55],
				a: 0.45,
				kind: 1,
				seed: 0
			});
		}
		return {
			look,
			camera: o.cam,
			time: o.still ? 0 : o.t,
			seed: 3,
			wear: restored ? 0.1 : 0.85,
			indoor: true,
			hero: o.hero,
			meshes: [shell],
			ground: [],
			actors: [
				...o.actors,
				{ mesh: blades, m: chain(translate(0, 2.6, -0.4), rotY(o.still ? 0.4 : o.t * 0.7)) }
			],
			lights,
			sprites,
			flicker,
			fade: o.fade,
			focus: [0, 1.2, -0.4],
			focusR: 5.2
		};
	}
	return {
		camera,
		frame,
		playAt,
		/** 螢幕改放別的畫面，refresh 換回網站 */
		show: (canvas: HTMLCanvasElement) => engine.upload('screen', canvas),
		refresh: () => engine.upload('screen', drawScreen(hour(), restored))
	};
}
