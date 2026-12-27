import type { PointLight } from './gl/engine';
import { Geo, K, mat, tint, type Mat } from './gl/geo';
import { chain, rotX, rotY, rotZ, translate, type V3 } from './gl/math';
import type { Rng } from './rng';
import type { Signs } from './signs';

/** 蓋場景時共用的東西；lights 和 smoke 收集會動的部分 */
export type Ctx = {
	g: Geo;
	r: Rng;
	restored: boolean;
	signs: Signs;
	lights: { p: V3; c: V3; r: number; f: number }[];
	smoke: { p: V3; size: number; rise: number; a: number; n: number }[];
};

export const WARM: V3 = [1, 0.52, 0.2];
export const WHITE: V3 = [1, 0.86, 0.66];
export const TEAL: V3 = [0.25, 1, 0.72];
export const RED: V3 = [1, 0.13, 0.07];
export const PINK: V3 = [1, 0.2, 0.5];
export const CYAN: V3 = [0.25, 0.75, 1];

export const light = (c: Ctx, p: V3, col: V3, power: number, r: number, f = 0) =>
	c.lights.push({
		p,
		c: [col[0] * power * 0.55, col[1] * power * 0.55, col[2] * power * 0.55],
		r,
		f
	});

export const flickered = (l: Ctx['lights'][number], k: number): PointLight => ({
	p: l.p,
	r: l.r,
	c: [l.c[0] * k, l.c[1] * k, l.c[2] * k]
});

export const M = {
	concrete: mat('#8f9189', K.concrete),
	dark: mat('#4b5250', K.concrete),
	black: mat('#0c0e0f'),
	steel: mat('#6b7274', K.metal),
	rust: mat('#7a5a45', K.metal),
	pipe: mat('#5f6c6c', K.metal),
	tin: mat('#7f8c8c', K.corrugated),
	wood: mat('#7d5c40', K.wood),
	wire: mat('#15191a'),
	crown: mat('#4a7442', K.leaf, { g: 0.6 }),
	crownDark: mat('#2c5034', K.leaf, { g: 0.6 }),
	leaf: mat('#3f6b3c', K.leaf),
	leafDark: mat('#294a30', K.leaf),
	rubber: mat('#1c1d1f'),
	glass: mat('#1a2a30', K.glass),
	bag: mat('#8a7a58', K.cloth)
};

const WALLS_RUIN = ['#8b8878', '#75807c', '#8a7466', '#6d7a70', '#7c7884'].map((c, i) =>
	mat(c, i % 2 ? K.concrete : K.tile)
);
const WALLS_NEW = ['#e6d6bc', '#b9ccd0', '#d99a80', '#a9c4a6', '#c3b4d6'].map((c, i) =>
	mat(c, i % 2 ? K.concrete : K.tile)
);

export function tuft(c: Ctx, x: number, y: number, z: number, s = 1) {
	const { g, r } = c;
	for (let i = r.i(4, 8); i > 0; i--) {
		const a = r.f(0, 6.28);
		const h = r.f(0.15, 0.5) * s;
		const [dx, dz] = [Math.cos(a) * 0.14 * s, Math.sin(a) * 0.14 * s];
		g.quad(
			[x + dx * 0.4 - 0.03, y, z + dz * 0.4],
			[x + dx * 0.4 + 0.03, y, z + dz * 0.4],
			[x + dx * 1.7 + 0.012, y + h, z + dz * 1.7],
			[x + dx * 1.7 - 0.012, y + h, z + dz * 1.7],
			r.p(0.4) ? M.leafDark : M.leaf
		);
	}
}

export function bush(c: Ctx, x: number, y: number, z: number, s: number) {
	const { g, r } = c;
	for (let i = 0; i < 5; i++)
		g.ball(
			x + r.f(-0.5, 0.5) * s,
			y + r.f(0.25, 0.6) * s,
			z + r.f(-0.3, 0.3) * s,
			r.f(0.28, 0.45) * s,
			r.p(0.5) ? M.crown : M.crownDark,
			{ segs: 7 }
		);
}

export function rubble(
	c: Ctx,
	x: number,
	z: number,
	w: number,
	d: number,
	n: number,
	m: Mat = M.concrete
) {
	const { g, r } = c;
	for (let i = 0; i < n; i++) {
		// 越靠中央堆得越高
		const [u, v] = [r.f(-1, 1), r.f(-1, 1)];
		const s = r.f(0.12, 0.62) * (1.2 - Math.abs(u) * 0.6);
		const y = Math.max(0, 1 - Math.hypot(u, v)) * Math.min(w, d) * 0.32;
		g.at(
			chain(
				translate(x + (u * w) / 2, y, z + (v * d) / 2),
				rotY(r.f(0, 3)),
				rotZ(r.f(-0.5, 0.5)),
				rotX(r.f(-0.4, 0.4))
			),
			() => g.box(0, -0.08, 0, s * r.f(0.8, 1.7), s * r.f(0.35, 0.8), s, tint(m, r.f(0.6, 1)))
		);
	}
	for (let i = 0; i < n / 7; i++) {
		const px = x + r.f(-0.4, 0.4) * w;
		g.beam(
			[px, 0.1, z],
			[px + r.f(-0.7, 0.7), r.f(0.6, 1.4), z + r.f(-0.3, 0.3)],
			0.025,
			M.rust
		);
	}
}

export function waterTower(c: Ctx, x: number, y: number, z: number) {
	const { g, restored } = c;
	const m = mat(restored ? '#c4ced2' : '#8c9490', K.metal, { g: 0.6 });
	for (const [i, j] of [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	])
		g.beam([x + i * 0.45, y, z + j * 0.45], [x + i * 0.4, y + 0.9, z + j * 0.4], 0.04, M.steel);
	g.box(x, y + 0.88, z, 1.2, 0.07, 1.2, M.steel);
	g.lathe(
		x,
		y + 0.95,
		z,
		[
			[0, 0],
			[0.55, 0],
			[0.55, 1],
			[0.4, 1.2],
			[0.12, 1.28],
			[0, 1.28]
		],
		14,
		m
	);
	for (const h of [0.3, 0.65])
		g.lathe(
			x,
			y + 0.95 + h,
			z,
			[
				[0.57, 0],
				[0.57, 0.05]
			],
			14,
			M.steel
		);
}

export function acUnit(c: Ctx, x: number, y: number, z: number) {
	const { g } = c;
	const body = mat(c.restored ? '#cfd4d0' : '#8e938a', K.metal);
	g.box(x, y, z + 0.22, 0.82, 0.55, 0.4, body);
	g.box(x - 0.1, y + 0.08, z + 0.43, 0.42, 0.4, 0.02, M.rubber);
	g.beam([x - 0.3, y - 0.02, z], [x - 0.3, y - 0.02, z + 0.42], 0.025, M.steel);
	g.beam([x + 0.3, y - 0.02, z], [x + 0.3, y - 0.02, z + 0.42], 0.025, M.steel);
	g.beam([x + 0.36, y + 0.1, z + 0.06], [x + 0.36, y - 1.4, z + 0.06], 0.03, M.pipe);
}

export function awning(
	c: Ctx,
	x: number,
	y: number,
	z: number,
	w: number,
	d: number,
	m: Mat = M.tin
) {
	const { g, r, restored } = c;
	const tilt = restored ? 0 : r.f(-0.05, 0.05);
	g.at(chain(translate(x, y, z), rotZ(tilt), rotX(0.3)), () => g.box(0, 0, d / 2, w, 0.05, d, m));
	for (const s of [-1, 1])
		g.beam(
			[x + (s * w) / 2.3, y - 0.5, z],
			[x + (s * w) / 2.3, y - 0.24, z + d * 0.85],
			0.025,
			M.steel
		);
}

type HouseOpt = {
	w: number;
	d: number;
	floors: number;
	shop?: boolean;
	wall?: number;
	damage?: number;
};

/** 台灣街屋：騎樓店面、鐵窗、冷氣、頂樓水塔；廢墟版會真的缺樓板和牆 */
export function house(c: Ctx, x: number, z: number, o: HouseOpt) {
	const { g, r, restored, signs } = c;
	const { w, d, floors } = o;
	const FH = 3.1;
	const G = 3.5;
	const bays = Math.max(2, Math.round(w / 2.7));
	const bw = w / bays;
	const wall = (restored ? WALLS_NEW : WALLS_RUIN)[o.wall ?? r.i(0, 4)];
	const trim = tint(wall, 0.72);
	const inner = mat(restored ? '#6a5a4a' : '#2c3231', K.concrete);
	const damage = restored ? 0 : (o.damage ?? r.f(0, 0.9));
	const dmgSide = r.p(0.5) ? 1 : -1;
	// 缺口從某一側的頂端往下吃
	const gone = Array.from({ length: bays }, (_, b) => {
		const edge = dmgSide > 0 ? (b + 0.5) / bays : 1 - (b + 0.5) / bays;
		return Math.max(
			1,
			Math.round(
				floors +
					0.35 -
					damage * floors * Math.max(0, edge * 1.7 - 0.45) -
					r.f(0, 0.3) * damage
			)
		);
	});
	const topOf = (f: number) => G + (f - 1) * FH;

	g.at(translate(x, 0, z), () => {
		for (let b = 0; b < bays; b++) {
			const cx = -w / 2 + bw * (b + 0.5);
			for (let f = 0; f < gone[b]; f++) {
				const y0 = f ? topOf(f) : 0;
				const h = f ? FH : G;
				const last = f === gone[b] - 1;
				const open = !restored && last && gone[b] < floors;
				// 樓板、後牆
				g.box(cx, y0 + h - 0.24, -d / 2 + 0.1, bw + 0.02, 0.24, d + 0.2, trim);
				g.box(cx, y0, -d + 0.1, bw, h, 0.2, inner);
				if (f === 0) {
					// 騎樓：店面退縮，招牌掛在外側
					g.box(cx, 0, -2.1, bw, 0.14, 4.4, trim);
					const kind = r.f();
					const shut = mat(
						r.pick(
							restored ? ['#9fb3b5', '#8aa0ac'] : ['#6e7a78', '#7b7365', '#5e6e74']
						),
						K.corrugated,
						{ g: 0.7 }
					);
					if (kind < (restored ? 0.25 : 0.62)) {
						const lift = !restored && r.p(0.3) ? r.f(0.5, 1.2) : 0.14;
						g.box(cx, lift, -1.7, bw - 0.3, 2.75 - lift, 0.08, shut);
						if (lift > 0.3) g.box(cx, 0.1, -3, bw - 0.3, 2.6, 0.1, M.black);
					} else {
						const lit = restored || r.p(0.12);
						g.box(
							cx,
							0.14,
							-3.2,
							bw - 0.3,
							2.6,
							0.1,
							lit
								? mat('#ffca8a', K.plain, { e: restored ? 0.3 : 0.16 })
								: mat('#161b1b', K.concrete)
						);
						for (let s = 0; s < 3; s++) {
							g.box(cx, 0.5 + s * 0.62, -2.8, bw - 0.7, 0.05, 0.5, M.wood);
							for (let i = r.i(2, 6); i > 0; i--)
								g.box(
									cx + r.f(-0.4, 0.4) * (bw - 0.8),
									0.55 + s * 0.62,
									-2.75,
									r.f(0.1, 0.28),
									r.f(0.12, 0.4),
									0.2,
									mat(
										r.pick([
											'#a5573c',
											'#4f7a78',
											'#b79a50',
											'#6a5a7c',
											'#c2b8a0'
										])
									)
								);
						}
						g.box(cx, 0.14, -1.7, bw - 0.3, 0.45, 0.08, trim);
						if (restored)
							g.box(cx - bw * 0.2, 0.59, -1.72, bw * 0.5, 2.1, 0.03, M.glass);
						if (lit)
							light(
								c,
								[x + cx, 2.2, z - 1.2],
								WHITE,
								restored ? 2.6 : 1.4,
								6.5,
								restored ? 0 : 2
							);
					}
					g.box(cx, 2.75, -1.75, bw, 0.55, 0.25, wall);
				} else {
					const zf = 0;
					const winH = 1.35;
					const winW = bw - 1.15;
					if (!open || r.p(0.4)) {
						g.box(cx, y0, zf, bw, 0.85, 0.2, wall);
						if (!open) {
							g.box(cx, y0 + 0.85 + winH, zf, bw, h - 0.85 - winH - 0.2, 0.2, wall);
							for (const s of [-1, 1])
								g.box(
									cx + (s * (bw - 0.575)) / 2,
									y0 + 0.85,
									zf,
									0.575,
									winH,
									0.2,
									wall
								);
							const lit = r.p(restored ? 0.55 : 0.05);
							const glow = mat(r.pick(['#ffb868', '#ffd9a0', '#ffc27a']), K.plain, {
								e: restored ? 0.26 : 0.34,
								f: restored ? 0 : 2
							});
							if (restored || r.p(0.55))
								g.box(
									cx,
									y0 + 0.85,
									zf - 0.14,
									winW,
									winH,
									0.04,
									lit ? glow : M.glass
								);
							else g.box(cx, y0 + 0.85, zf - 0.9, winW, winH, 0.04, M.black);
							if (lit && r.p(0.5))
								light(
									c,
									[x + cx, y0 + 1.5, z + 0.7],
									WARM,
									0.9,
									4,
									restored ? 0 : 2
								);
							for (const s of [-0.5, 0, 0.5])
								g.box(cx + s * winW, y0 + 0.85, zf - 0.09, 0.05, winH, 0.05, trim);
							g.box(cx, y0 + 0.78, zf + 0.14, winW + 0.3, 0.08, 0.18, trim);
							const extra = r.f();
							if (extra < 0.34) {
								// 外凸鐵窗，常常拿來種東西
								const gm = restored ? M.steel : M.rust;
								const [gz, gy] = [zf + 0.58, y0 + 0.75];
								for (let i = 0; i <= 6; i++)
									g.beam(
										[cx + (i / 6 - 0.5) * (winW + 0.2), gy, gz],
										[cx + (i / 6 - 0.5) * (winW + 0.2), gy + 1.5, gz],
										0.02,
										gm
									);
								for (const yy of [0, 0.75, 1.5])
									g.beam(
										[cx - winW / 2 - 0.1, gy + yy, gz],
										[cx + winW / 2 + 0.1, gy + yy, gz],
										0.024,
										gm
									);
								for (const s of [-1, 1])
									for (const yy of [0, 1.5])
										g.beam(
											[cx + s * (winW / 2 + 0.1), gy + yy, zf],
											[cx + s * (winW / 2 + 0.1), gy + yy, gz],
											0.024,
											gm
										);
								g.box(cx, gy, zf + 0.34, winW + 0.2, 0.03, 0.48, gm);
								if (r.p(0.7)) bush(c, cx + r.f(-0.3, 0.3), gy, zf + 0.34, 0.55);
							} else if (extra < 0.6)
								acUnit(c, cx + r.f(-0.3, 0.3), y0 + 0.08, zf + 0.1);
							else if (extra < 0.82)
								awning(
									c,
									cx,
									y0 + 2.42,
									zf + 0.1,
									winW + 0.5,
									0.75,
									mat(
										r.pick(
											restored
												? ['#c8584a', '#4a8a84', '#d9a64a']
												: ['#6d5148', '#50645e', '#73654a']
										),
										K.corrugated
									)
								);
						}
					}
				}
				// 側牆
				if (b === 0) g.box(-w / 2, y0, -d / 2, 0.22, h, d, wall);
				if (b === bays - 1) g.box(w / 2, y0, -d / 2, 0.22, h, d, wall);
				else if (gone[b + 1] <= f || r.p(0.3))
					g.box(cx + bw / 2, y0, -d / 2 - 0.5, 0.18, h, d - 1.2, inner);
			}
			// 斷面：翹起的樓板、露出的鋼筋
			if (gone[b] < floors) {
				const y = topOf(gone[b]);
				for (let i = 0; i < 6; i++) {
					const px = cx + r.f(-0.5, 0.5) * bw;
					g.beam(
						[px, y - 0.1, 0],
						[px + r.f(-0.3, 0.3), y + r.f(0.4, 1.3), r.f(-0.4, 0.4)],
						0.022,
						M.rust
					);
				}
				for (let i = 0; i < 5; i++)
					g.at(
						chain(
							translate(cx + r.f(-0.5, 0.5) * bw, y, r.f(-2, 0)),
							rotZ(r.f(-0.6, 0.6)),
							rotY(r.f(0, 3))
						),
						() => g.box(0, 0, 0, r.f(0.3, 1), r.f(0.15, 0.5), 0.4, wall)
					);
			}
		}
		for (let b = 0; b <= bays; b++) {
			const h = topOf(Math.min(floors, Math.max(gone[b - 1] ?? 0, gone[b] ?? 0)));
			g.box(-w / 2 + bw * b, 0, 0, 0.34, h, 0.34, trim);
		}

		// 屋頂：女兒牆、水塔、鐵皮加蓋
		const solid = gone.map((v, b) => (v >= floors ? b : -1)).filter((b) => b >= 0);
		const y = topOf(floors);
		for (const b of solid) {
			g.box(-w / 2 + bw * (b + 0.5), y, 0.05, bw, 0.6, 0.16, wall);
			g.box(-w / 2 + bw * (b + 0.5), y + 0.6, 0.05, bw + 0.04, 0.08, 0.26, trim);
		}
		if (solid.length) {
			const at = (b: number) => -w / 2 + bw * (b + 0.5);
			waterTower(c, at(r.pick(solid)), y, -d * 0.55);
			if (solid.length > 1 && r.p(0.7)) {
				const b = r.pick(solid);
				g.box(
					at(b),
					y,
					-d * 0.45,
					bw * 0.95,
					1.9,
					2.6,
					mat(restored ? '#8fb0a8' : '#6b7a72', K.corrugated, { g: 0 })
				);
				g.at(chain(translate(at(b), y + 1.9, -d * 0.45), rotX(0.12)), () =>
					g.box(0, 0, 0, bw * 1.1, 0.07, 3.1, M.tin)
				);
			}
			const ax = at(r.pick(solid)) + 0.6;
			g.beam([ax, y, -1], [ax, y + 2.3, -1], 0.03, M.steel);
			for (const k of [0, 1, 2, 3])
				g.beam(
					[ax - 0.5 + k * 0.05, y + 1.5 + k * 0.22, -1],
					[ax + 0.5 - k * 0.05, y + 1.5 + k * 0.22, -1],
					0.02,
					M.steel
				);
			if (restored)
				for (let i = 0; i < 4; i++) bush(c, r.f(-0.4, 0.4) * w, y + 0.2, -0.5, 0.7);
		}

		// 招牌
		const e = restored ? 0.24 : 0;
		if (o.shop !== false) {
			const uv = r.pick(signs.shops);
			const sm = mat('#ffffff', K.sign, { e });
			const sw = Math.min(w * 0.62, 4.2);
			g.at(
				chain(
					translate(r.f(-0.12, 0.12) * w, 2.42, 0.24),
					rotZ(restored ? 0 : r.f(-0.05, 0.05))
				),
				() => {
					g.box(0, 0, 0, sw, sw * 0.234, 0.16, M.steel, { m: sm, uv });
				}
			);
			if (restored) light(c, [x, 2.9, z + 1.6], WHITE, 1.6, 6);
		}
		if (floors > 1 && gone[dmgSide > 0 ? 0 : bays - 1] > 1) {
			const uv = r.pick(signs.columns);
			const ratio = (uv[3] - uv[1]) / (uv[2] - uv[0]);
			const sx = (dmgSide > 0 ? -1 : 1) * (w / 2 - 0.1);
			const sh = 0.78 * ratio;
			g.at(
				chain(
					translate(sx, 3.75, 0.75),
					rotY(restored ? 0 : r.f(-0.3, 0.3)),
					rotZ(restored ? 0 : r.f(-0.09, 0.03))
				),
				() => {
					g.box(0, 0, 0, 0.78, sh, 0.2, M.steel, {
						m: mat('#ffffff', K.sign, { e: e * 1.3 }),
						uv
					});
				}
			);
			for (const k of [0.2, sh - 0.2])
				g.beam([sx, 3.75 + k, 0], [sx, 3.75 + k, 0.7], 0.035, M.steel);
			if (restored) light(c, [x + sx, 4.6, z + 1.6], r.pick([PINK, CYAN, WARM]), 1.5, 5);
		}
		// 爬藤
		if (!restored)
			for (let n = r.i(3, 6); n > 0; n--) {
				const b = r.i(0, bays - 1);
				const y1 = topOf(gone[b]) - r.f(0, 0.6);
				let px = -w / 2 + bw * (b + r.f());
				for (let yy = y1; yy > y1 - r.f(1.5, 5) && yy > 0.3; yy -= 0.24) {
					px += r.f(-0.09, 0.09);
					g.at(chain(translate(px, yy, 0.17), rotZ(r.f(-1, 1))), () =>
						g.box(0, 0, 0, r.f(0.12, 0.32), 0.2, 0.08, r.p(0.4) ? M.leaf : M.leafDark)
					);
				}
			}
	});
	if (damage > 0.35) rubble(c, x + dmgSide * w * 0.3, z + 0.9, w * 0.55, 2, 26, wall);
}

export function utilityPole(c: Ctx, x: number, z: number, lean = 0): V3[] {
	const { g, restored } = c;
	const top = 8.4;
	g.beam([x, 0, z], [x + lean, top, z], 0.13, M.concrete);
	const arm = (y: number, w: number) => {
		const cx = x + lean * (y / top);
		g.beam([cx, y, z - w], [cx, y, z + w], 0.06, M.steel);
		for (const k of [-w, -w * 0.45, w * 0.45, w])
			g.cyl(cx, y + 0.06, z + k, 0.055, 0.2, mat('#c9c2ae'), 6);
	};
	arm(7.8, 1);
	arm(6.9, 0.8);
	g.cyl(
		x + lean * 0.7 + 0.36,
		5.4,
		z,
		0.26,
		0.85,
		mat(restored ? '#9aa8a4' : '#6c746e', K.metal),
		10
	);
	g.box(x + lean * 0.25, 1.5, z + 0.18, 0.34, 0.5, 0.16, M.steel);
	return [
		[x + lean * 0.93, 8.05, z - 1],
		[x + lean * 0.93, 8.05, z + 1],
		[x + lean * 0.82, 7.1, z + 0.36],
		[x + lean * 0.7, 6.0, z + 0.1]
	];
}

export function streetLamp(c: Ctx, x: number, z: number, state: 'on' | 'broken' | 'dead') {
	const { g, restored } = c;
	const m = restored ? mat('#3c4654', K.metal) : M.rust;
	const lean = state === 'dead' ? 0.35 : 0;
	g.cyl(x, 0, z, 0.17, 0.35, m, 8, 0.11);
	g.beam([x, 0.3, z], [x + lean, 4.7, z], 0.06, m);
	g.beam([x + lean, 4.7, z], [x + lean, 5.05, z + 0.55], 0.05, m);
	g.beam([x + lean, 5.05, z + 0.55], [x + lean, 5, z + 1.35], 0.045, m);
	g.box(x + lean, 4.9, z + 1.5, 0.3, 0.13, 0.7, m);
	if (state === 'dead') return;
	const f = state === 'broken' ? 1 : 0;
	g.box(
		x,
		4.86,
		z + 1.5,
		0.22,
		0.05,
		0.55,
		mat(restored ? '#ffe0b0' : '#ffc890', K.plain, { e: 1, f })
	);
	light(c, [x, 4.6, z + 1.5], restored ? WHITE : WARM, restored ? 9 : 8, 11, f);
}

export function car(c: Ctx, x: number, z: number, color: string) {
	const { g, r, restored } = c;
	const body = mat(color, restored ? K.plain : K.metal, { g: restored ? 0.8 : 0.3 });
	const flat = restored ? 0 : r.f(-0.05, 0.05);
	g.at(
		chain(
			translate(x, restored ? 0.1 : 0.02, z),
			rotY(restored ? 0 : r.f(-0.16, 0.16)),
			rotZ(flat)
		),
		() => {
			g.box(0, 0.24, 0, 3.7, 0.48, 1.6, body);
			g.box(0, 0.2, 0, 3.8, 0.16, 1.5, M.rubber);
			// 車室：上窄下寬
			const [b, t]: V3[][] = [
				[
					[-1.15, 0.72, 0.76],
					[1.0, 0.72, 0.76],
					[1.0, 0.72, -0.76],
					[-1.15, 0.72, -0.76]
				],
				[
					[-0.85, 1.28, 0.62],
					[0.5, 1.28, 0.62],
					[0.5, 1.28, -0.62],
					[-0.85, 1.28, -0.62]
				]
			];
			for (let i = 0; i < 4; i++)
				g.quad(
					b[i],
					b[(i + 1) % 4],
					t[(i + 1) % 4],
					t[i],
					restored || r.p(0.5) ? M.glass : M.black
				);
			g.quad(t[0], t[1], t[2], t[3], body);
			for (const [i, px] of [
				[0, -0.18],
				[1, 0.5],
				[2, -0.86]
			])
				g.beam([px - (i === 2 ? 0.28 : 0), 0.72, 0.77], [px, 1.28, 0.63], 0.035, body);
			g.box(-0.1, 0.34, 0.805, 0.02, 0.36, 0.01, M.rubber);
			for (const wx of [-1.18, 1.15])
				for (const wz of [-0.72, 0.72])
					g.at(chain(translate(wx, 0.27, wz), rotX(Math.PI / 2)), () => {
						g.cyl(0, -0.1, 0, 0.3, 0.2, M.rubber, 12);
						g.cyl(0, -0.12, 0, 0.16, 0.24, M.steel, 8);
					});
			g.box(1.86, 0.45, 0.5, 0.05, 0.16, 0.3, mat('#e8e2cc', K.glass));
			g.box(-1.86, 0.45, 0.5, 0.05, 0.14, 0.25, mat('#8a1f18', K.glass));
		}
	);
	if (!restored) {
		tuft(c, x - 1.5, 0, z + 0.9, 1.1);
		tuft(c, x + 0.9, 0, z + 0.9, 0.9);
	}
}

export function scooter(c: Ctx, x: number, z: number, color: string) {
	const { g } = c;
	const m = mat(color, K.metal, { g: 0.6 });
	g.at(chain(translate(x, 0.14, z), rotY(0.5), rotX(-0.1)), () => {
		for (const wx of [-0.55, 0.6])
			g.at(chain(translate(wx, 0.22, 0), rotX(Math.PI / 2)), () => {
				g.cyl(0, -0.05, 0, 0.22, 0.1, M.rubber, 10);
			});
		g.box(-0.35, 0.32, 0, 0.75, 0.32, 0.26, m);
		g.box(-0.35, 0.64, 0, 0.7, 0.1, 0.26, M.rubber);
		g.box(0.15, 0.24, 0, 0.5, 0.07, 0.28, m);
		g.beam([0.6, 0.22, 0], [0.42, 1, 0], 0.05, m);
		g.box(0.45, 0.4, 0, 0.09, 0.5, 0.32, m);
		g.beam([0.4, 1, -0.28], [0.4, 1, 0.28], 0.03, M.rubber);
		g.box(0.48, 0.9, 0, 0.1, 0.14, 0.16, mat('#d8d4bc', K.glass));
	});
}

export function barrel(c: Ctx, x: number, z: number, color: string, y = 0) {
	const { g } = c;
	const m = mat(color, K.metal);
	g.cyl(x, y, z, 0.3, 0.9, m, 12);
	for (const h of [0.02, 0.3, 0.6, 0.85])
		g.lathe(
			x,
			y + h,
			z,
			[
				[0.32, 0],
				[0.32, 0.045]
			],
			12,
			m
		);
}

export function crate(c: Ctx, x: number, y: number, z: number, s: number) {
	const { g, r } = c;
	g.at(chain(translate(x, y, z), rotY(r.f(-0.4, 0.4))), () => {
		g.box(0, 0, 0, s, s, s, M.wood);
		for (const k of [-0.46, 0.46])
			g.box(k * s, 0, 0.5 * s, 0.08 * s, s, 0.05, tint(M.wood, 0.7));
	});
}

/** 四腳桁架塔 */
export function lattice(
	c: Ctx,
	x: number,
	y: number,
	z: number,
	h: number,
	r0: number,
	r1: number,
	sections: number,
	m: Mat,
	bar = 0.05
) {
	const { g } = c;
	const corner = (i: number, k: number): V3 => {
		const rr = r0 + (r1 - r0) * k;
		return [x + (i === 0 || i === 3 ? -rr : rr), y + h * k, z + (i < 2 ? rr : -rr)];
	};
	for (let i = 0; i < 4; i++) g.beam(corner(i, 0), corner(i, 1), bar * 1.4, m);
	for (let s = 0; s < sections; s++)
		for (let i = 0; i < 4; i++) {
			const [a, b] = [s / sections, (s + 1) / sections];
			g.beam(corner(i, a), corner((i + 1) % 4, b), bar * 0.75, m);
			g.beam(corner((i + 1) % 4, a), corner(i, b), bar * 0.75, m);
			g.beam(corner(i, b), corner((i + 1) % 4, b), bar * 0.8, m);
		}
}

export function dish(
	c: Ctx,
	x: number,
	y: number,
	z: number,
	r: number,
	yaw: number,
	pitch: number
) {
	const { g, restored } = c;
	g.beam([x, y - r * 0.9, z], [x, y, z], 0.05, M.steel);
	g.at(chain(translate(x, y, z), rotY(yaw), rotX(Math.PI / 2 - pitch)), () => {
		g.lathe(
			0,
			0,
			0,
			[
				[0, 0],
				[r * 0.5, r * 0.07],
				[r * 0.85, r * 0.22],
				[r, r * 0.34]
			],
			16,
			mat(restored ? '#dfe4e4' : '#9aa29a', K.metal)
		);
		for (const a of [0, 2.1, 4.2])
			g.beam(
				[Math.sin(a) * r * 0.8, r * 0.22, Math.cos(a) * r * 0.8],
				[0, r * 0.8, 0],
				0.018,
				M.steel
			);
		g.cyl(0, r * 0.74, 0, 0.07, 0.14, M.rubber, 6);
	});
}

export function tree(c: Ctx, x: number, z: number, h: number, dead: boolean) {
	const { g, r } = c;
	const bark = mat('#4d4034', K.wood);
	const grow = (p: V3, a: number, b: number, len: number, rad: number, depth: number) => {
		const q: V3 = [
			p[0] + Math.sin(a) * len,
			p[1] + Math.cos(a) * len,
			p[2] + Math.sin(b) * len * 0.6
		];
		g.beam(p, q, rad, bark);
		g.ball(q[0], q[1], q[2], rad * 1.15, bark, { segs: 7 });
		if (depth === 0) {
			if (!dead)
				for (let i = 0; i < 5; i++)
					g.ball(
						q[0] + r.f(-0.9, 0.9),
						q[1] + r.f(-0.35, 0.6),
						q[2] + r.f(-0.7, 0.7),
						r.f(0.35, 0.75),
						r.p(0.5) ? M.crown : M.crownDark,
						{ segs: 8, sy: 0.7 }
					);
			return;
		}
		for (let i = 0; i < 3; i++)
			grow(
				q,
				a + r.f(-0.75, 0.75),
				b + r.f(-1, 1),
				len * r.f(0.6, 0.82),
				rad * 0.7,
				depth - 1
			);
	};
	grow([x, 0, z], r.f(-0.08, 0.08), 0, h * 0.34, h * 0.035, 3);
}
