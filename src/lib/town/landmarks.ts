import { K, mat } from './gl/geo';
import { chain, rotX, rotY, rotZ, translate, type V3 } from './gl/math';
import * as T from './kit';
import { M, light, type Ctx } from './kit';
import type { PlaceId } from './places';

/** 建築正面的位置；人行道在 -5 到 -1.6 */
const Z = -5.2;

/** 播音間：據點一樓往街上開的窗，主持人坐在裡面；座標以建築正面為準 */
function booth(c: Ctx, x: number) {
	const { g, r, restored } = c;
	const trim = mat(restored ? '#38505c' : '#3b4442', K.metal);
	const wood = mat(restored ? '#a86a3c' : '#7a4f35', K.wood);
	const led = (hex: string, f = 0) => mat(hex, K.plain, { e: 0.9, f });
	const cx = 3.5;
	// 窗框、窗台和往上掀開的鐵捲門
	for (const s of [-1, 1]) g.box(cx + s * 1.08, 0.95, 0.03, 0.14, 1.6, 0.16, trim);
	g.box(cx, 2.48, 0.03, 2.3, 0.14, 0.16, trim);
	g.box(cx, 0.93, 0.06, 2.4, 0.09, 0.62, wood);
	g.at(chain(translate(cx, 2.62, 0.08), rotX(0.32)), () => {
		g.box(0, 0, 0.42, 2.3, 0.05, 0.86, mat(restored ? '#c0483a' : '#7b4a40', K.corrugated));
	});
	for (const s of [-1, 1])
		g.beam([cx + s * 1.05, 2, 0.1], [cx + s * 1.05, 2.42, 0.72], 0.018, trim);
	// 裡面：吸音棉、唱片架和一整牆的機器
	g.box(cx, 1, -1.75, 2.1, 1.5, 0.1, mat(restored ? '#6a4a52' : '#4a3a3c', K.cloth));
	for (let i = 0; i < 5; i++)
		for (let j = 0; j < 3; j++)
			g.box(
				cx - 0.86 + i * 0.43,
				1.08 + j * 0.46,
				-1.68,
				0.34,
				0.36,
				0.05,
				mat((i + j) % 2 ? '#5b4246' : '#3e3236', K.cloth)
			);
	g.box(cx - 0.66, 1.78, -1.4, 0.72, 0.04, 0.3, wood);
	for (let i = 0; i < 9; i++)
		g.box(
			cx - 0.98 + i * 0.075,
			1.82,
			-1.4,
			0.05,
			r.f(0.26, 0.34),
			0.26,
			mat(r.pick(['#b8493c', '#d9a441', '#3f7f86', '#d8cdb0', '#5a4a78']))
		);
	g.box(cx + 0.74, 1, -1.1, 0.56, 1.36, 0.6, mat('#2d3436', K.metal));
	for (let j = 0; j < 4; j++) {
		g.box(cx + 0.74, 1.12 + j * 0.31, -0.79, 0.48, 0.24, 0.02, mat('#3f4a4c', K.metal));
		for (let i = 0; i < 4; i++)
			g.box(
				cx + 0.58 + i * 0.09,
				1.27 + j * 0.31,
				-0.775,
				0.04,
				0.035,
				0.01,
				led(r.pick(['#ff5a3c', '#ffc04a', '#6dffb4']), r.pick([0, 2, 3, 6, 7]))
			);
	}
	// 窗台上：混音器、麥克風和冒著熱氣的杯子
	g.at(chain(translate(cx + 0.62, 1.02, 0.06), rotX(0.22)), () => {
		g.box(0, 0, 0, 0.62, 0.09, 0.36, mat('#30383a', K.metal));
		for (let i = 0; i < 6; i++) {
			g.box(-0.24 + i * 0.095, 0.09, 0.06, 0.02, 0.01, 0.2, M.black);
			g.box(
				-0.24 + i * 0.095,
				0.09,
				0.02 + ((i * 5) % 4) * 0.03,
				0.05,
				0.035,
				0.035,
				mat(i % 3 ? '#d8d2c0' : '#d8402f')
			);
			g.box(
				-0.24 + i * 0.095,
				0.09,
				-0.12,
				0.03,
				0.02,
				0.03,
				led(i % 2 ? '#6dffb4' : '#ffc04a', 2)
			);
		}
	});
	g.cyl(cx - 0.42, 1.02, 0.12, 0.09, 0.03, M.steel, 10);
	g.beam([cx - 0.42, 1.04, 0.12], [cx - 0.4, 1.36, 0.1], 0.013, M.steel);
	g.beam([cx - 0.4, 1.36, 0.1], [cx - 0.2, 1.47, 0.02], 0.013, M.steel);
	g.ball(cx - 0.17, 1.49, 0.01, 0.062, mat('#8a9294', K.metal, { g: 0.8 }), { segs: 8 });
	g.cyl(cx - 0.8, 1.02, 0.14, 0.06, 0.13, mat('#d9cdb0'), 10);
	c.smoke.push({ p: [x + cx - 0.8, 1.2, Z + 0.14], size: 0.07, rise: 0.5, a: 0.18, n: 3 });
	// 垂下來的燈泡
	g.beam([cx - 0.1, 2.5, -0.55], [cx - 0.1, 2.36, -0.55], 0.008, M.wire);
	g.ball(cx - 0.1, 2.33, -0.55, 0.05, led('#ffd9a0'), { segs: 6 });
	light(c, [x + cx - 0.1, 2.2, Z - 0.2], T.WARM, 3.6, 3.4);
	light(c, [x + cx, 1.6, Z + 0.55], restored ? T.WARM : T.TEAL, 1.5, 3.4, 3);
}

/** 據點：用拖車、鐵皮和混凝土拼起來的避難所，屋頂是廣播天線 */
function base(c: Ctx, x: number) {
	const { g, r, restored, signs } = c;
	const wall = mat(restored ? '#d8d2c2' : '#878a80', K.concrete);
	const tin = mat(restored ? '#5f8f98' : '#5a6f70', K.corrugated, { g: 0 });
	const trim = mat(restored ? '#38505c' : '#3b4442', K.metal);
	g.at(translate(x, 0, Z), () => {
		// 一樓，牆面在門和窗的位置留洞
		g.box(-3.65, 0, -2.6, 5.3, 3.3, 5.2, wall);
		// 右邊的牆留一個播音間的窗口
		g.box(1.825, 0, -2.6, 1.25, 3.3, 5.2, wall);
		g.box(5.425, 0, -2.6, 1.75, 3.3, 5.2, wall);
		g.box(3.5, 0, -2.6, 2.1, 1, 5.2, wall);
		g.box(3.5, 2.5, -2.6, 2.1, 0.8, 5.2, wall);
		g.box(0.1, 2.55, -2.6, 2.4, 0.75, 5.2, wall);
		g.box(0.1, 0, -3.4, 2.3, 2.6, 0.1, mat('#d98f4c', K.wood, { e: 0.1 }));
		g.box(0, 0, 0.75, 3, 0.16, 1.5, M.concrete);
		// 厚重的門，半開著，燈光從門縫照到路上
		for (const s of [-1, 1]) g.box(s * 1.08, 0.14, 0.03, 0.2, 2.5, 0.35, trim);
		g.box(0, 2.6, 0.03, 2.36, 0.2, 0.4, trim);
		g.at(chain(translate(-0.98, 0.16, 0.1), rotY(-1.15)), () => {
			g.box(0.9, 0, 0, 1.8, 2.4, 0.1, mat(restored ? '#3d6d74' : '#4d6460', K.metal));
			for (const y of [0.3, 1.2, 2.05]) g.box(0.9, y, 0.06, 1.7, 0.1, 0.05, trim);
			g.lathe(
				1.3,
				1.25,
				0.1,
				[
					[0.16, 0],
					[0.16, 0.05]
				],
				10,
				M.steel
			);
		});
		light(c, [x + 0.2, 1.7, Z - 0.7], T.WARM, 7, 8);
		light(c, [x + 0.2, 1.3, Z + 1.3], T.WARM, 3, 6);

		// 雨棚和門燈
		g.at(chain(translate(0, 2.98, 0.2), rotX(0.16)), () =>
			g.box(0, 0, 0.85, 3.7, 0.07, 1.9, tin)
		);
		for (const s of [-1.7, 1.7]) g.beam([s, 0.1, 1.75], [s, 2.8, 1.75], 0.05, trim);
		g.beam([0.9, 2.9, 1.2], [0.9, 2.62, 1.2], 0.02, M.wire);
		g.cyl(0.9, 2.46, 1.2, 0.17, 0.16, trim, 8, 0.05);
		g.ball(0.9, 2.44, 1.2, 0.075, mat('#ffc27a', K.plain, { e: 1 }), { segs: 6 });
		light(c, [x + 0.9, 2.3, Z + 1.2], T.WARM, 5, 8);

		booth(c, x);
		if (!restored)
			for (const [y, a] of [
				[1.2, 0.12],
				[1.85, -0.09]
			])
				g.at(chain(translate(-3.6, y, 0.1), rotZ(a)), () =>
					g.box(0, 0, 0, 2.6, 0.22, 0.06, M.wood)
				);
		g.box(-3.6, 1.05, 0.01, 2, 1.3, 0.1, M.black);
		if (restored) g.box(-3.6, 1.15, 0.08, 1.8, 1.1, 0.03, mat('#ffcf90', K.plain, { e: 0.2 }));

		// 二樓：鐵皮屋，退縮出一個陽台
		g.box(-1.9, 3.3, -3.1, 6.8, 2.7, 4.2, tin);
		g.at(chain(translate(-1.9, 6.05, -2.9), rotX(0.1)), () =>
			g.box(0, 0, 0, 7.4, 0.1, 5.2, M.tin)
		);
		g.box(-3.4, 3.95, -0.97, 2.1, 1.3, 0.1, trim);
		g.box(-3.4, 4.03, -0.92, 1.9, 1.14, 0.04, mat('#ffb868', K.plain, { e: 0.36 }));
		g.box(-3.4, 4.03, -0.88, 0.06, 1.14, 0.04, trim);
		g.box(-3.4, 4.6, -0.88, 1.9, 0.05, 0.04, trim);
		light(c, [x - 3.4, 4.6, Z - 0.1], T.WARM, 2.6, 6);
		g.box(-0.2, 3.35, -0.96, 0.95, 2, 0.08, trim);
		for (let i = 0; i <= 11; i++)
			g.beam([-6 + i * 1.05, 3.3, -0.1], [-6 + i * 1.05, 4.2, -0.1], 0.025, trim);
		for (const y of [3.75, 4.2]) g.beam([-6, y, -0.1], [5.6, y, -0.1], 0.03, trim);

		// 招牌、ON AIR 燈箱
		g.box(-3.7, 2.6, 0.12, 2.9, 0.72, 0.12, trim, {
			m: mat('#ffffff', K.sign, { e: 0.13 }),
			uv: signs.base
		});
		g.box(1.55, 4.55, -0.9, 1.5, 0.5, 0.16, trim, {
			m: mat('#ffffff', K.sign, { e: 0.75, f: 4 }),
			uv: signs.onAir
		});
		light(c, [x + 1.5, 4.7, Z], T.RED, 1.8, 4.5, 4);

		// 屋頂設備：天線塔、碟盤、太陽能板
		T.lattice(c, 3.9, 3.3, -3, 8.2, 0.75, 0.14, 7, M.steel, 0.045);
		g.beam([3.9, 11.5, -3], [3.9, 13.4, -3], 0.035, M.steel);
		g.ball(3.9, 11.6, -3, 0.12, mat('#ff4030', K.plain, { e: 1, f: 5 }), { segs: 6 });
		light(c, [x + 3.9, 11.6, Z - 3], T.RED, 3, 7, 5);
		for (const e of [
			[-1.4, 6.2, -2],
			[6.2, 3.3, -0.4],
			[6.2, 3.3, -5]
		] as V3[])
			g.cable([3.9, 10.2, -3], e, 0.25, 0.014, M.wire, 8);
		T.dish(c, 0.2, 7.5, -2.2, 0.95, 0.5, 0.65);
		T.dish(c, 5.5, 4.5, -1.6, 0.6, -0.5, 0.5);
		for (const s of [-4.4, -2.6])
			g.at(chain(translate(s, 6.35, -2.6), rotX(0.55)), () => {
				g.box(0, 0, 0, 1.6, 0.06, 1.7, mat('#1b2c4c', K.glass));
				for (const k of [-0.4, 0, 0.4]) g.box(k, 0.06, 0, 0.03, 0.01, 1.7, M.steel);
			});
		g.beam([-5.6, 0.2, 0.18], [-5.6, 3.4, 0.18], 0.06, M.pipe);
		g.beam([5.9, 0.2, 0.16], [5.9, 3.2, 0.16], 0.05, M.pipe);
		for (let i = 0; i < 9; i++)
			g.beam([5.05, 0.3 + i * 0.36, 0.12], [5.5, 0.3 + i * 0.36, 0.12], 0.022, trim);
		for (const s of [5.05, 5.5]) g.beam([s, 0.1, 0.12], [s, 4, 0.12], 0.028, trim);

		// 生活痕跡
		if (!restored) {
			for (let j = 0; j < 4; j++)
				for (let i = 0; i < 6 - j; i++)
					g.at(
						chain(
							translate(
								-5.4 + i * 0.52 + j * 0.26,
								j * 0.21,
								1.55 + r.f(-0.05, 0.05)
							),
							rotY(r.f(-0.15, 0.15))
						),
						() => g.ball(0, 0.12, 0, 0.28, M.bag, { sy: 0.45, sz: 0.7, segs: 8 })
					);
			T.barrel(c, 2.35, 0.75, '#4a6a72');
			T.barrel(c, 2.95, 0.5, '#7a4a34');
			T.crate(c, 5.1, 0, 1.0, 0.7);
			T.crate(c, 5.2, 0.7, 0.95, 0.5);
		} else {
			for (const px of [-1.9, 1.9]) {
				g.cyl(px, 0.14, 1.1, 0.26, 0.4, mat('#b5654a'), 10, 0.32);
				T.bush(c, px, 0.45, 1.1, 0.8);
			}
			for (let i = 0; i < 8; i++) T.bush(c, -5.6 + i * 1.5, 3.35, -0.35, 0.55);
		}
		// 曬衣繩
		g.cable([-5.5, 5.4, -0.6], [-0.9, 5.4, -0.2], 0.2, 0.012, M.wire, 6);
		for (const [i, col] of ['#a34a3e', '#c9c4b2', '#46707a'].entries())
			g.box(-4.8 + i * 1.1, 4.62, -0.32, 0.55, 0.62, 0.03, mat(col, K.cloth));
	});
}

/** 發電站：鋸齒屋頂的渦輪廠房，後面是兩座冷卻塔 */
function power(c: Ctx, x: number) {
	const { g, r, restored, signs } = c;
	const brick = mat(restored ? '#b06a50' : '#84594a', K.brick);
	const trim = mat(restored ? '#46606e' : '#46524f', K.metal);
	g.at(translate(x, 0, Z), () => {
		const W = 13.5;
		g.box(0, 0, -4.4, W, 6, 8, brick);
		g.box(0, 0, -0.28, W + 0.2, 0.6, 0.5, M.concrete);
		g.box(0, 5.8, -4.3, W + 0.3, 0.3, 8.4, M.concrete);
		for (let i = 0; i <= 5; i++)
			g.box(-W / 2 + (i * W) / 5, 0.5, -0.22, 0.42, 5.4, 0.42, brick);
		// 鋸齒屋頂：斜面加發亮的天窗
		for (let i = 0; i < 4; i++) {
			const x0 = -W / 2 + (i * W) / 4;
			const x1 = x0 + W / 4;
			const f = -0.3;
			const b = -8;
			g.quad([x0, 6.1, f], [x1, 6.1, f], [x1, 7.9, f], [x1, 7.9, f], brick);
			g.quad([x0, 6.1, f], [x1, 7.9, f], [x1, 7.9, b], [x0, 6.1, b], M.tin);
			g.quad(
				[x1, 6.1, f],
				[x1, 6.1, b],
				[x1, 7.9, b],
				[x1, 7.9, f],
				mat('#ffb060', K.plain, { e: 0.35 })
			);
			g.beam([x0, 6.12, f], [x1, 7.95, f], 0.06, trim);
		}
		// 高窗：城裡唯一整排亮著的光
		for (let i = 0; i < 5; i++) {
			if (i === 2) continue;
			const cx = -W / 2 + ((i + 0.5) * W) / 5;
			g.box(cx, 1.5, -0.33, 1.75, 3.7, 0.16, trim);
			const out = !restored && i === 4;
			for (let row = 0; row < 5; row++)
				for (let k = 0; k < 3; k++) {
					const dead = out ? r.p(0.7) : !restored && r.p(0.12);
					g.box(
						cx - 0.55 + k * 0.55,
						1.58 + row * 0.72,
						-0.24,
						0.48,
						0.64,
						0.03,
						dead
							? M.black
							: mat(r.pick(['#ffb45e', '#ffc678', '#ffa64c']), K.plain, {
									e: out ? 0.13 : 0.4
								})
					);
				}
			g.box(cx, 1.35, -0.12, 2, 0.14, 0.4, M.concrete);
			light(c, [x + cx, 2.8, Z + 1], T.WARM, out ? 1.2 : 5, 9);
		}

		// 正門
		g.box(0, 0, -0.1, 3, 3.5, 0.5, M.concrete);
		g.box(0, 0, 0.12, 2.3, 2.9, 0.12, trim);
		for (const s of [-0.56, 0.56]) {
			g.box(s, 0.05, 0.2, 1.04, 2.75, 0.06, mat(restored ? '#3f7486' : '#57655f', K.metal));
			g.box(s, 1.75, 0.24, 0.6, 0.6, 0.03, mat('#ffcf8a', K.plain, { e: 0.35 }));
		}
		g.box(0, 3.75, 0.05, 4, 0.8, 0.14, trim, {
			m: mat('#ffffff', K.sign, { e: 0.12 }),
			uv: signs.power
		});
		g.box(2.0, 1.3, 0.05, 0.7, 0.7, 0.06, trim, { m: mat('#ffffff', K.sign), uv: signs.volt });
		g.box(0, 3.05, 0.45, 2.6, 0.1, 0.8, trim);
		g.box(0, 2.98, 0.45, 1.2, 0.06, 0.16, mat('#d8f2ff', K.plain, { e: 1 }));
		light(c, [x, 2.7, Z + 0.7], [0.7, 0.9, 1], 4.5, 7);

		// 管線
		for (const [y, rad] of [
			[4.9, 0.17],
			[5.4, 0.12]
		]) {
			g.beam(
				[-W / 2 - 1.8, y, 0.2],
				[W / 2 + 1.6, y, 0.2],
				rad,
				restored ? mat('#c9843c', K.metal) : M.pipe
			);
			for (let i = 0; i < 9; i++)
				g.box(
					-W / 2 - 1 + i * 1.95,
					y - rad - 0.05,
					0.2,
					0.12,
					rad * 2 + 0.1,
					rad * 2 + 0.12,
					trim
				);
		}
		g.beam([W / 2 + 1.6, 5.4, 0.2], [W / 2 + 1.6, 0, 0.2], 0.17, M.pipe);
		g.beam([-W / 2 - 1.8, 4.9, 0.2], [-W / 2 - 1.8, 0, 0.2], 0.17, M.pipe);

		// 變電設備
		for (const tx of [-8.4, -10.3]) {
			g.box(tx, 0, -1.5, 1.4, 0.25, 1.6, M.concrete);
			g.box(tx, 0.25, -1.5, 1.1, 1.6, 1.2, mat(restored ? '#8fa6a4' : '#65736e', K.metal));
			for (let i = 0; i < 5; i++)
				g.box(tx - 0.44 + i * 0.22, 0.4, -0.84, 0.05, 1.2, 0.18, trim);
			for (const k of [-0.35, 0, 0.35]) {
				for (let j = 0; j < 4; j++)
					g.cyl(tx + k, 1.85 + j * 0.14, -1.5, 0.1, 0.07, mat('#b8876a'), 8);
				g.cable(
					[tx + k, 2.45, -1.5],
					[tx + k * 1.6 - 0.4, 6.2, -3.2],
					0.2,
					0.016,
					M.wire,
					6
				);
			}
			g.box(tx + 0.3, 1.2, -0.88, 0.12, 0.08, 0.04, mat('#40ffa0', K.plain, { e: 1, f: 6 }));
		}
		light(c, [x - 8.6, 1.3, Z - 0.2], T.TEAL, 1.3, 4, 6);
		for (const px of [-7.4, -9.35, -11.4]) g.beam([px, 0, 0.2], [px, 2.1, 0.2], 0.045, trim);
		for (let i = 0; i < 15; i++)
			g.beam([-11.4 + i * 0.28, 0.1, 0.2], [-11.4 + i * 0.28, 2, 0.2], 0.014, trim);
		for (const y of [0.15, 1.1, 2]) g.beam([-11.4, y, 0.2], [-7.4, y, 0.2], 0.022, trim);
		T.lattice(c, -9.4, 0, -4.2, 9.5, 1, 0.3, 6, M.steel, 0.05);
		for (const y of [7, 8.4]) g.beam([-11.3, y, -4.2], [-7.5, y, -4.2], 0.06, M.steel);
	});

	// 冷卻塔：真正的雙曲面；廢墟裡右邊那座垮了半邊
	const shell = mat(restored ? '#c3bfc0' : '#7c8480', K.concrete);
	const profile = Array.from({ length: 15 }, (_, i): [number, number] => {
		const t = i / 14;
		return [3.4 + 3.1 * (1 - t) ** 1.7 + 0.7 * Math.max(0, t - 0.72) * 2, t * 17];
	});
	const seeds = Array.from({ length: 36 }, () => r.f(-1.3, 1.3));
	g.lathe(x - 3.5, 0, -25, profile, 32, shell);
	g.lathe(
		x + 11.5,
		0,
		-28,
		profile,
		36,
		shell,
		restored
			? {}
			: { top: (a) => 8 + Math.sin(a + 0.9) * 6 + seeds[Math.round((a / 6.2832) * 36) % 36] }
	);
	for (const [tx, tz, on] of [
		[x - 3.5, -25, true],
		[x + 11.5, -28, restored]
	] as const) {
		if (!on) continue;
		c.smoke.push({ p: [tx, 17.4, tz], size: 3.4, rise: 14, a: 0.34, n: 12 });
		for (let i = 0; i < 6; i++) {
			const a = -1.25 + i * 0.5;
			g.box(
				tx + Math.sin(a) * 4.05,
				16.6,
				tz + Math.cos(a) * 4.05,
				0.22,
				0.22,
				0.22,
				mat('#ff4a34', K.plain, { e: 1, f: 5 })
			);
		}
		light(c, [tx, 15.5, tz + 5], T.RED, 14, 14, 5);
	}
}

/** 布告欄：老榕樹下的小廣場 */
function board(c: Ctx, x: number) {
	const { g, r, restored, signs } = c;
	const wood = mat(restored ? '#9a6b44' : '#6c5140', K.wood);
	T.tree(c, x + 4.6, Z - 1.6, 9.2, false);
	T.tree(c, x - 6.4, Z - 4, 7, !restored);
	g.lathe(
		x + 4.6,
		0,
		Z - 1.6,
		[
			[1.55, 0],
			[1.55, 0.5],
			[1.25, 0.5],
			[1.25, 0.35],
			[0, 0.35]
		],
		14,
		M.concrete
	);
	g.at(translate(x, 0, Z + 0.7), () => {
		for (const s of [-2.35, 2.35]) {
			g.box(s, 0, 0, 0.2, 3.1, 0.2, wood);
			g.box(s, 0, 0, 0.42, 0.3, 0.42, M.concrete);
		}
		g.box(0, 0.85, 0, 4.5, 1.95, 0.1, wood);
		g.box(0, 0.93, 0.055, 4.25, 1.78, 0.02, mat(restored ? '#4c6e52' : '#3c5145', K.cloth));
		// 小屋頂
		g.at(chain(translate(0, 3.2, 0), rotX(0.42)), () => g.box(0, 0, 0.42, 5.5, 0.08, 1, M.tin));
		g.at(chain(translate(0, 3.2, 0), rotX(-0.42)), () =>
			g.box(0, 0, -0.42, 5.5, 0.08, 1, M.tin)
		);
		g.box(0, 2.72, 0.13, 1.7, 0.46, 0.08, wood, {
			m: mat('#ffffff', K.sign, { e: 0.1 }),
			uv: signs.notice
		});
		for (let i = 0; i < 15; i++) {
			const px = -1.85 + (i % 8) * 0.52 + r.f(-0.08, 0.08);
			const py = (i < 8 ? 1.72 : 1.0) + r.f(-0.05, 0.05);
			const s = r.f(0.36, 0.48);
			g.at(
				chain(
					translate(px, py, 0.075 + i * 0.002),
					rotZ(r.f(-0.14, 0.14)),
					rotX(r.f(-0.02, 0.08))
				),
				() => {
					const uv = r.pick(signs.posters);
					g.quad(
						[-s / 2, 0, 0.01],
						[s / 2, 0, 0.01],
						[s / 2, s * 1.37, 0.01],
						[-s / 2, s * 1.37, 0.01],
						mat('#ffffff', K.sign),
						uv
					);
					g.box(0, s * 1.27, 0.015, 0.035, 0.035, 0.02, mat('#c0392b'));
				}
			);
		}
		g.beam([-2, 3, 0.62], [2, 3, 0.62], 0.035, M.steel);
		for (const s of [-1.3, 1.3]) {
			g.cyl(s, 2.84, 0.62, 0.14, 0.14, M.steel, 8, 0.04);
			g.ball(s, 2.82, 0.62, 0.06, mat('#ffcf90', K.plain, { e: 1 }), { segs: 6 });
			light(c, [x + s, 2.62, Z + 1.45], T.WARM, 4.2, 6);
		}
	});
	for (const s of [-4.2, 4.3]) {
		g.box(x + s, 0.42, Z + 1.9, 1.7, 0.09, 0.45, wood);
		for (const k of [-0.65, 0.65]) g.box(x + s + k, 0, Z + 1.9, 0.12, 0.42, 0.4, M.concrete);
	}
	// 火桶：有人在這裡過夜
	T.barrel(c, x - 5.9, Z + 1.1, '#5a4034');
	if (!restored) {
		g.cyl(x - 5.9, 0.86, Z + 1.1, 0.26, 0.05, mat('#ff8a30', K.plain, { e: 1, f: 7 }), 10);
		light(c, [x - 5.9, 1.35, Z + 1.3], [1, 0.42, 0.1], 6.5, 8, 7);
		c.smoke.push({ p: [x - 5.9, 1.2, Z + 1.1], size: 0.26, rise: 2.8, a: 0.22, n: 7 });
		T.crate(c, x - 7, 0, Z + 1.4, 0.5);
	} else for (let i = 0; i < 6; i++) T.bush(c, x - 8 + i * 0.8, 0, Z - 0.8, 0.8);
}

/** 無線電塔：高到畫面外的鐵塔，底下是值班小屋 */
function radio(c: Ctx, x: number) {
	const { g, r, restored, signs } = c;
	const steel = mat(restored ? '#c8553f' : '#7a5548', K.metal);
	T.lattice(c, x + 1.5, 0.5, -13, 30, 3.3, 0.5, 11, steel, 0.1);
	for (const [i, j] of [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	])
		g.box(x + 1.5 + i * 3.3, 0, -13 + j * 3.3, 1.2, 0.6, 1.2, M.concrete);
	T.dish(c, x - 0.6, 9.4, -11.2, 1.35, -0.45, 0.35);
	T.dish(c, x + 3.5, 8, -11, 1.0, 0.6, 0.3);
	T.dish(c, x + 1.5, 12.8, -11.4, 0.9, 0.1, 0.25);
	for (const y of [5.6, 11, 17]) {
		g.ball(x + 1.5, y, -10.4, 0.17, mat('#ff4030', K.plain, { e: 1, f: 5 }), { segs: 6 });
		light(c, [x + 1.5, y, -10], T.RED, 5, 9, 5);
	}
	g.at(translate(x - 0.6, 0, Z), () => {
		const wall = mat(restored ? '#cfd8d0' : '#7d8a80', K.concrete);
		g.box(0, 0, -1.8, 5.6, 2.9, 3.6, wall);
		g.at(chain(translate(0, 2.95, -1.7), rotX(0.07)), () =>
			g.box(0, 0, 0, 6.3, 0.14, 4.6, M.tin)
		);
		g.box(0.6, 0, 0.03, 1.1, 2.2, 0.12, mat('#3f5450', K.metal));
		g.box(0.6, 1.4, 0.1, 0.5, 0.5, 0.03, mat('#8ff0d0', K.plain, { e: 0.3 }));
		g.box(-1.6, 1.0, 0.03, 1.7, 1.2, 0.12, M.steel);
		g.box(-1.6, 1.07, 0.08, 1.55, 1.05, 0.04, mat('#62e0b8', K.plain, { e: 0.24, f: 3 }));
		for (const k of [-0.4, 0.4]) g.box(-1.6 + k, 1.07, 0.12, 0.04, 1.05, 0.03, M.steel);
		light(c, [x - 2.2, 1.7, Z + 0.9], T.TEAL, 4, 6.5, 3);
		g.box(-0.4, 2.3, 0.1, 2, 0.56, 0.1, M.steel, {
			m: mat('#ffffff', K.sign, { e: 0.35 }),
			uv: signs.radio
		});
		light(c, [x + 0.4, 2.4, Z + 1.2], restored ? T.CYAN : T.WARM, 3, 6);
		T.acUnit(c, 2.2, 1.6, 0.03);
		for (let i = 0; i < 5; i++)
			g.cable(
				[-2.4 + i * 0.3, 2.9, -1],
				[1.4 + i * 0.35, r.f(7, 10), -7],
				0.9,
				0.022,
				M.wire,
				9
			);
	});
	T.crate(c, x + 3.6, 0, Z + 0.6, 0.7);
	T.barrel(c, x + 4.6, Z + 0.4, '#48645e');
	g.box(x - 4.6, 0, Z - 0.4, 1.5, 1.2, 0.9, mat(restored ? '#d0a040' : '#8a6a34', K.metal));
	for (let i = 0; i < 5; i++) g.box(x - 5.1 + i * 0.25, 0.3, Z + 0.07, 0.08, 0.6, 0.04, M.rubber);
}

/** 劇場：招牌燈泡還在跑，末日之後照樣登台 */
function theater(c: Ctx, x: number) {
	const { g, r, restored, signs } = c;
	const wall = mat(restored ? '#cdaa8c' : '#83705f', K.concrete);
	const deco = mat(restored ? '#a03a34' : '#6b3a34', K.concrete);
	const gold = mat('#c8964a', K.metal, { g: 0.6 });
	g.at(translate(x, 0, Z), () => {
		const W = 12;
		// 立面退成三層，中央最高
		for (const s of [-1, 1]) g.box(s * 4.4, 0, -4, 3.2, 7.2, 7.4, wall);
		g.box(0, 3.6, -4.2, 5.8, 6.2, 7.2, wall);
		g.box(0, 0, -5.6, 5.8, 3.7, 4, deco);
		for (const [w, y, h] of [
			[4.6, 9.8, 0.7],
			[3.2, 10.5, 0.6],
			[1.7, 11.1, 0.6]
		])
			g.box(0, y, -1.6, w, h, 1.6, wall);
		for (let i = 0; i < 7; i++) {
			const px = -2.4 + i * 0.8;
			g.box(
				px,
				5.9,
				-0.52,
				0.22,
				3.7 + (3 - Math.abs(i - 3)) * 0.35,
				0.24,
				i % 2 ? deco : wall
			);
		}
		for (const s of [-1, 1])
			for (const y of [4.6, 5.9]) {
				g.box(s * 4.4, y, -0.28, 1.7, 0.95, 0.08, deco);
				g.box(
					s * 4.4,
					y + 0.07,
					-0.22,
					1.5,
					0.8,
					0.04,
					restored || (s < 0 && y > 5) ? mat('#ffbf72', K.plain, { e: 0.25 }) : M.black
				);
			}
		g.box(0, 7.2, -0.3, W + 0.2, 0.22, 0.34, deco);

		// 入口：紅地毯、售票亭、絨布幕後面透出光
		g.box(0, 0, 0.2, 6.4, 0.16, 2.2, M.concrete);
		g.box(0, 0.16, 0.2, 2.1, 0.015, 2.2, mat('#8c1f22', K.cloth));
		for (const s of [-1, 1]) {
			g.cyl(s * 2.75, 0.16, -0.1, 0.3, 3.4, deco, 12);
			for (const y of [0.2, 3.3])
				g.lathe(
					s * 2.75,
					y,
					-0.1,
					[
						[0.37, 0],
						[0.37, 0.18]
					],
					12,
					gold
				);
		}
		for (let i = 0; i < 12; i++) {
			const px = -2.3 + i * 0.42;
			if (Math.abs(px) < 0.75) continue;
			g.cyl(px, 0.16, -2.9, 0.23, 3.4, mat(i % 2 ? '#a02428' : '#7c191f', K.cloth), 8);
		}
		g.box(0, 0.16, -3.4, 2.2, 3.4, 0.1, mat('#ffb45c', K.plain, { e: 0.34 }));
		light(c, [x, 2, Z - 1.9], [1, 0.42, 0.2], 8, 8);
		g.at(translate(1.75, 0.16, -1.2), () => {
			g.lathe(
				0,
				0,
				0,
				[
					[0.55, 0],
					[0.55, 1]
				],
				8,
				deco
			);
			g.lathe(
				0,
				1,
				0,
				[
					[0.5, 0],
					[0.5, 1]
				],
				8,
				mat('#ffcf8c', K.plain, { e: 0.13 })
			);
			g.lathe(
				0,
				2,
				0,
				[
					[0.62, 0],
					[0.62, 0.15],
					[0.1, 0.4]
				],
				8,
				gold
			);
		});
		for (const s of [-1, 1])
			for (const k of [0, 1]) {
				const px = s * (3.75 + k * 1.35);
				g.box(px, 0.95, -0.24, 1.1, 1.6, 0.12, gold, {
					m: mat('#ffffff', K.sign, { e: 0.09 }),
					uv: signs.posters[(k + (s > 0 ? 1 : 0)) % 2]
				});
				g.beam([px, 2.85, -0.2], [px, 2.75, 0.2], 0.025, gold);
				light(c, [x + px, 2.6, Z + 0.5], T.WARM, 1.6, 3.6);
			}

		// 雨遮燈箱，一圈跑馬燈泡
		g.box(0, 3.5, 0.6, 7, 0.95, 2.3, deco);
		g.box(0, 3.56, 1.76, 6.6, 0.82, 0.04, gold, {
			m: mat('#ffffff', K.sign, { e: 0.36 }),
			uv: signs.marquee
		});
		g.box(0, 3.44, 0.6, 6.6, 0.05, 2, mat('#ffdca0', K.plain, { e: 0.3 }));
		const bulb = (bx: number, by: number, bz: number, i: number) =>
			restored || r.p(0.8)
				? g.box(
						bx,
						by,
						bz,
						0.1,
						0.1,
						0.1,
						mat('#ffd890', K.plain, { e: 1, f: 6 + (i % 2) })
					)
				: g.box(bx, by, bz, 0.08, 0.08, 0.08, M.rubber);
		for (let i = 0; i <= 22; i++) {
			bulb(-3.45 + i * 0.3136, 4.42, 1.76, i);
			bulb(-3.45 + i * 0.3136, 3.44, 1.76, i);
		}
		light(c, [x, 3.1, Z + 1], T.WHITE, 8, 9);
		light(c, [x, 4, Z + 2.7], T.WARM, 5, 8);

		// 主招牌與直式招牌
		g.box(0, 4.75, -0.1, 5.3, 1.25, 0.24, gold, {
			m: mat('#ffffff', K.sign, { e: 0.62 }),
			uv: signs.theater
		});
		light(c, [x, 5.4, Z + 1.4], T.RED, 4.5, 7);
		g.at(chain(translate(-6.3, 3.6, 0.5), rotZ(restored ? 0 : 0.03)), () => {
			g.box(0, 0, 0, 1.25, 4.4, 0.4, deco);
			g.box(0, 0.9, 0.21, 1.05, 2.1, 0.04, gold, {
				m: mat('#ffffff', K.sign, { e: 0.8 }),
				uv: signs.theaterColumn
			});
			for (let i = 0; i < 14; i++)
				for (const s of [-1, 1]) bulb(s * 0.58, 0.15 + i * 0.31, 0.22, i);
			g.box(0, 3.3, 0.21, 0.7, 0.7, 0.05, mat('#ffcf70', K.plain, { e: 0.6 }));
		});
		light(c, [x - 6.3, 5.6, Z + 1.8], [1, 0.4, 0.22], 5, 8);
	});
	if (!restored) T.rubble(c, x + 7.4, Z + 0.6, 2.4, 1.8, 14);
	for (const s of [-2.2, -1.2]) {
		for (const k of [0, 1.1]) g.cyl(x + s - k * 1.6, 0.14, Z + 2.4, 0.05, 0.9, gold, 8);
	}
	g.cable([x - 1.2, 1, Z + 2.4], [x - 2.96, 1, Z + 2.4], 0.16, 0.035, mat('#8c1f22', K.cloth), 6);
}

/** 封鎖區：路障後面只有霧和巨大的輪廓 */
function black(c: Ctx, x: number) {
	const { g, r, restored, signs } = c;
	const block = mat('#8d9089', K.concrete);
	const jersey = (px: number, pz: number, a: number) =>
		g.at(chain(translate(px, 0, pz), rotY(a)), () => {
			for (const [w0, w1, y0, y1] of [
				[0.6, 0.6, 0, 0.18],
				[0.6, 0.26, 0.18, 0.45],
				[0.26, 0.18, 0.45, 1.05]
			]) {
				for (const s of [-1, 1])
					g.quad(
						[-1.2, y0, (s * w0) / 2],
						[1.2, y0, (s * w0) / 2],
						[1.2, y1, (s * w1) / 2],
						[-1.2, y1, (s * w1) / 2],
						block
					);
				for (const s of [-1.2, 1.2])
					g.quad(
						[s, y0, w0 / 2],
						[s, y0, -w0 / 2],
						[s, y1, -w1 / 2],
						[s, y1, w1 / 2],
						block
					);
			}
			g.box(0, 1.03, 0, 2.4, 0.03, 0.18, block);
			g.box(0, 0.5, 0.125, 2.3, 0.35, 0.02, mat('#e0a020', K.hazard));
		});
	for (let i = 0; i < 6; i++)
		jersey(
			x - 7.4 + i * 2.7 + r.f(-0.2, 0.2),
			Z + 1.3 + r.f(-0.25, 0.25),
			restored ? 0 : r.f(-0.22, 0.22)
		);
	// 圍籬與大門
	for (let i = 0; i <= 9; i++) {
		const px = x - 11 + i * 2.5;
		g.beam([px, 0, Z - 0.4], [px, 3.3, Z - 0.4], 0.06, M.steel);
		g.beam([px, 3.3, Z - 0.4], [px + 0.1, 3.75, Z + 0.05], 0.04, M.steel);
	}
	for (const y of [0.2, 1.7, 3.2])
		g.beam([x - 11, y, Z - 0.4], [x + 11.5, y, Z - 0.4], 0.035, M.steel);
	for (let i = 0; i < 80; i++) {
		const px = x - 11 + i * 0.28;
		if (!restored && i > 48 && i < 55) continue;
		g.beam([px, 0.2, Z - 0.4], [px, 3.2, Z - 0.4], 0.012, M.steel);
	}
	for (const y of [3.45, 3.6, 3.75])
		g.cable([x - 11, y, Z - 0.1], [x + 11.5, y, Z - 0.1], 0.12, 0.018, M.rust, 24);
	g.at(chain(translate(x, 2.15, Z - 0.28), rotZ(restored ? 0 : -0.05)), () => {
		g.box(0, 0, 0, 3.6, 0.9, 0.08, M.steel, {
			m: mat('#ffffff', K.sign, { e: 0.1 }),
			uv: signs.keepOut
		});
		g.box(0, -0.28, 0, 3.6, 0.24, 0.08, mat('#e0a020', K.hazard));
	});
	for (const s of [-4.7, 0.7, 6.1]) {
		g.box(x + s, 1.08, Z + 1.3, 0.2, 0.12, 0.16, M.rubber);
		g.cyl(x + s, 1.2, Z + 1.3, 0.1, 0.2, mat('#ff8a20', K.plain, { e: 1, f: 5 }), 8);
		light(c, [x + s, 1.45, Z + 1.6], [1, 0.4, 0.06], 6, 8, 5);
	}
	// 霧裡的東西：看得出很大，看不出是什麼
	const hulk = mat('#4e5654', K.concrete);
	g.lathe(
		x - 3,
		0,
		-34,
		[
			[13, 0],
			[12.4, 6],
			[10, 11],
			[6, 14.5],
			[2, 16]
		],
		24,
		hulk
	);
	for (const [px, h] of [
		[-15, 19],
		[-12, 15],
		[9, 21],
		[13, 13]
	])
		g.box(x + px, 0, -30 - Math.abs(px) * 0.3, 1.8, h, 1.8, hulk);
	T.lattice(c, x + 6, 0, -20, 15, 1.5, 0.5, 7, M.rust, 0.09);
	g.beam([x + 6, 14.5, -20], [x - 8, 16.5, -20], 0.2, M.rust);
	g.cable([x - 5, 16, -20], [x - 5, 8, -20], 0, 0.04, M.wire, 2);
}

/** 人孔蓋：蓋子被推開，底下有光；旁邊蹲著一隻貓 */
function sewer(c: Ctx, x: number) {
	const { g } = c;
	const z = -0.9;
	g.lathe(
		x,
		0.015,
		z,
		[
			[0.62, 0],
			[0.62, 0.03],
			[0.47, 0.03]
		],
		18,
		M.steel
	);
	g.cyl(x, 0.02, z, 0.47, 0.012, mat('#2fae82', K.plain, { e: 0.16, f: 3 }), 18);
	g.at(chain(translate(x + 0.95, 0.04, z - 0.25), rotZ(0.06)), () => {
		g.cyl(0, 0, 0, 0.55, 0.06, M.steel, 18);
		for (const k of [-0.3, -0.1, 0.1, 0.3]) g.box(k, 0.06, 0, 0.05, 0.015, 0.7, M.rust);
	});
	light(c, [x, 0.35, z], T.TEAL, 2.6, 4, 3);
	c.smoke.push({ p: [x, 0.1, z], size: 0.3, rise: 2.2, a: 0.2, n: 6 });

	const fur = mat('#23262c', K.cloth);
	g.at(chain(translate(x - 1.35, 0.02, z - 0.7), rotY(0.7)), () => {
		g.lathe(
			0,
			0,
			0,
			[
				[0.13, 0],
				[0.16, 0.1],
				[0.11, 0.27],
				[0.06, 0.34]
			],
			10,
			fur,
			{ sz: 1.2 }
		);
		g.ball(0, 0.41, 0.06, 0.1, fur, { segs: 9 });
		for (const s of [-1, 1]) {
			g.lathe(
				s * 0.055,
				0.48,
				0.05,
				[
					[0.036, 0],
					[0.002, 0.085]
				],
				5,
				fur
			);
			g.box(s * 0.04, 0.41, 0.15, 0.024, 0.026, 0.02, mat('#c8ff70', K.plain, { e: 0.9 }));
			g.cyl(s * 0.06, 0, 0.14, 0.035, 0.2, fur, 6);
		}
		g.cable([0, 0.05, -0.15], [0.32, 0.13, -0.05], 0.08, 0.026, fur, 6);
	});
}

export const LANDMARKS: Record<PlaceId, (c: Ctx, x: number) => void> = {
	base,
	power,
	board,
	radio,
	theater,
	black,
	sewer
};
