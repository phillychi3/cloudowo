import { apply, cross, identity, mul, norm, sub, type M4, type V3 } from './math';

/** 表面質感，編號要跟 shaders.ts 的 surface() 一致 */
export const K = {
	plain: 0,
	concrete: 1,
	brick: 2,
	corrugated: 3,
	wood: 4,
	road: 5,
	glass: 6,
	farWindows: 7,
	sign: 8,
	screen: 9,
	tile: 10,
	metal: 11,
	leaf: 12,
	pavement: 13,
	cloth: 14,
	hazard: 15
} as const;

export type Mat = {
	c: V3;
	k: number;
	/** 自發光 0–1 */
	e: number;
	/** 光滑程度 0–1 */
	g: number;
	/** 閃爍頻道，0 = 恆亮 */
	f: number;
};
export type UV = [number, number, number, number];

export const mat = (
	hex: string,
	k: number = K.plain,
	o: Partial<Omit<Mat, 'c' | 'k'>> = {}
): Mat => ({
	c: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as V3,
	k,
	e: 0,
	g: 0,
	f: 0,
	...o
});
export const tint = (m: Mat, s: number): Mat => ({
	...m,
	c: m.c.map((v) => Math.min(255, v * s)) as V3
});

const STRIDE = 28;

/** 累積三角形；所有形狀都先經過目前的變換矩陣 */
export class Geo {
	private pos: number[] = [];
	private nor: number[] = [];
	private col: number[] = [];
	private mat: number[] = [];
	private uv: number[] = [];
	private m: M4 = identity();

	get count() {
		return this.pos.length / 3;
	}

	/** 在區域座標裡作畫 */
	at(m: M4, draw: () => void) {
		const old = this.m;
		this.m = mul(old, m);
		draw();
		this.m = old;
	}

	private vert(p: V3, n: V3, m: Mat, u = 0, v = 0) {
		this.pos.push(...p);
		this.nor.push(...n);
		this.col.push(...m.c, m.e * 255);
		this.mat.push(m.k, m.g * 255, m.f, 0);
		this.uv.push(u, v);
	}

	/** 四邊形，頂點逆時針；uv 是 [左, 上, 右, 下]，第一點對應左下 */
	quad(a: V3, b: V3, c: V3, d: V3, m: Mat, uv: UV = [0, 0, 1, 1]) {
		const p = [a, b, c, d].map((q) => apply(this.m, q));
		const n = norm(cross(sub(p[1], p[0]), sub(p[3], p[0])));
		const t = [
			[uv[0], uv[3]],
			[uv[2], uv[3]],
			[uv[2], uv[1]],
			[uv[0], uv[1]]
		];
		for (const i of [0, 1, 2, 0, 2, 3]) this.vert(p[i], n, m, t[i][0], t[i][1]);
	}

	/** 方塊：x、z 是中心，y 是底部 */
	box(
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
		m: Mat,
		front?: { m: Mat; uv?: UV }
	) {
		const [x0, x1, y1, z0, z1] = [x - w / 2, x + w / 2, y + h, z - d / 2, z + d / 2];
		this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], front?.m ?? m, front?.uv);
		this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], m);
		this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], m);
		this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], m);
		this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m);
		this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], m);
	}

	/**
	 * 旋轉體：profile 是由下往上的 [半徑, 高度]。
	 * top(角度) 可以限制該方位的最高點，用來做塌掉的缺口。
	 */
	lathe(
		x: number,
		y: number,
		z: number,
		profile: [number, number][],
		segs: number,
		m: Mat,
		o: { top?: (a: number) => number; sx?: number; sz?: number; keep?: (n: V3) => boolean } = {}
	) {
		const { top, sx = 1, sz = 1, keep } = o;
		for (let i = 0; i < segs; i++) {
			const a0 = (i / segs) * Math.PI * 2;
			const a1 = ((i + 1) / segs) * Math.PI * 2;
			for (let j = 0; j + 1 < profile.length; j++) {
				const [r0, h0] = profile[j];
				const [r1, h1] = profile[j + 1];
				const pt = (a: number, r: number, h: number): V3 => [
					x + Math.sin(a) * r * sx,
					y + Math.min(h, top ? top(a) : Infinity),
					z + Math.cos(a) * r * sz
				];
				if (top && h0 >= Math.max(top(a0), top(a1))) continue;
				const dr = r0 - r1;
				const dh = h1 - h0 || 1e-4;
				const nn = (a: number): V3 =>
					norm([(Math.sin(a) * dh) / sx, dr, (Math.cos(a) * dh) / sz]);
				if (keep && !keep(nn((a0 + a1) / 2))) continue;
				const p = [pt(a0, r0, h0), pt(a1, r0, h0), pt(a1, r1, h1), pt(a0, r1, h1)];
				const n = [nn(a0), nn(a1), nn(a1), nn(a0)];
				for (const k of [0, 1, 2, 0, 2, 3])
					this.vert(apply(this.m, p[k]), norm(apply(this.m, n[k], 0)), m, i / segs, h0);
			}
		}
	}

	cyl(x: number, y: number, z: number, r: number, h: number, m: Mat, segs = 10, r1 = r) {
		this.lathe(
			x,
			y,
			z,
			[
				[0, 0],
				[r, 0],
				[r1, h],
				[0, h]
			],
			segs,
			m
		);
	}

	ball(
		x: number,
		y: number,
		z: number,
		r: number,
		m: Mat,
		o: { sx?: number; sy?: number; sz?: number; keep?: (n: V3) => boolean; segs?: number } = {}
	) {
		const rows = 8;
		const { sy = 1, segs = 12 } = o;
		const profile = Array.from({ length: rows + 1 }, (_, i): [number, number] => {
			const a = (i / rows - 0.5) * Math.PI;
			return [Math.cos(a) * r, Math.sin(a) * r * sy];
		});
		this.lathe(x, y, z, profile, segs, m, o);
	}

	/** 兩點之間的方形桿件 */
	beam(a: V3, b: V3, r: number, m: Mat) {
		const d = norm(sub(b, a));
		const s = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d));
		const u = cross(d, s);
		const ring = (p: V3) =>
			[
				[-1, -1],
				[1, -1],
				[1, 1],
				[-1, 1]
			].map(([i, j]) => [0, 1, 2].map((k) => p[k] + (s[k] * i + u[k] * j) * r) as V3);
		const p = ring(a);
		const q = ring(b);
		for (let i = 0; i < 4; i++) this.quad(p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i], m);
		this.quad(q[0], q[1], q[2], q[3], m);
	}

	/** 自然下垂的電線 */
	cable(a: V3, b: V3, sag: number, r: number, m: Mat, n = 10) {
		const p = (t: number): V3 => [
			a[0] + (b[0] - a[0]) * t,
			a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
			a[2] + (b[2] - a[2]) * t
		];
		for (let i = 0; i < n; i++) this.beam(p(i / n), p((i + 1) / n), r, m);
	}

	build(): ArrayBuffer {
		const n = this.count;
		const buf = new ArrayBuffer(n * STRIDE);
		const f32 = new Float32Array(buf);
		const i8 = new Int8Array(buf);
		const u8 = new Uint8Array(buf);
		for (let i = 0; i < n; i++) {
			const b = i * STRIDE;
			f32.set(this.pos.slice(i * 3, i * 3 + 3), b / 4);
			for (let k = 0; k < 3; k++) i8[b + 12 + k] = Math.round(this.nor[i * 3 + k] * 127);
			for (let k = 0; k < 4; k++) {
				u8[b + 16 + k] = this.col[i * 4 + k];
				u8[b + 20 + k] = this.mat[i * 4 + k];
			}
			new Uint16Array(buf, b + 24, 2).set([
				this.uv[i * 2] * 65535,
				this.uv[i * 2 + 1] * 65535
			]);
		}
		return buf;
	}
}
export { STRIDE };
