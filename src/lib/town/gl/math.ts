export type V3 = [number, number, number];
/** 欄優先的 4×4 矩陣，跟 WebGL 一致 */
export type M4 = Float32Array;

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: V3, b: V3, t: number): V3 => [
	lerp(a[0], b[0], t),
	lerp(a[1], b[1], t),
	lerp(a[2], b[2], t)
];

export const identity = (): M4 =>
	new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function mul(a: M4, b: M4): M4 {
	const o = new Float32Array(16);
	for (let c = 0; c < 4; c++)
		for (let r = 0; r < 4; r++)
			for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
	return o;
}

export const translate = (x: number, y: number, z: number): M4 => {
	const m = identity();
	m[12] = x;
	m[13] = y;
	m[14] = z;
	return m;
};
export const scale = (x: number, y = x, z = x): M4 => {
	const m = identity();
	m[0] = x;
	m[5] = y;
	m[10] = z;
	return m;
};
export const rotX = (a: number): M4 => {
	const m = identity();
	m[5] = m[10] = Math.cos(a);
	m[6] = Math.sin(a);
	m[9] = -m[6];
	return m;
};
export const rotY = (a: number): M4 => {
	const m = identity();
	m[0] = m[10] = Math.cos(a);
	m[8] = Math.sin(a);
	m[2] = -m[8];
	return m;
};
export const rotZ = (a: number): M4 => {
	const m = identity();
	m[0] = m[5] = Math.cos(a);
	m[1] = Math.sin(a);
	m[4] = -m[1];
	return m;
};
export const chain = (...ms: M4[]): M4 => ms.reduce(mul);

export const apply = (m: M4, p: V3, w = 1): V3 => [
	m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12] * w,
	m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13] * w,
	m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] * w
];

/** 透視投影後的 NDC 座標 */
export function project(m: M4, p: V3): V3 {
	const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
	const q = apply(m, p);
	return [q[0] / w, q[1] / w, q[2] / w];
}

export function perspective(fovY: number, aspect: number, near: number, far: number): M4 {
	const f = 1 / Math.tan(fovY / 2);
	const m = new Float32Array(16);
	m[0] = f / aspect;
	m[5] = f;
	m[10] = (far + near) / (near - far);
	m[11] = -1;
	m[14] = (2 * far * near) / (near - far);
	return m;
}

export function ortho(l: number, r: number, b: number, t: number, n: number, f: number): M4 {
	const m = identity();
	m[0] = 2 / (r - l);
	m[5] = 2 / (t - b);
	m[10] = -2 / (f - n);
	m[12] = -(r + l) / (r - l);
	m[13] = -(t + b) / (t - b);
	m[14] = -(f + n) / (f - n);
	return m;
}

export function lookAt(eye: V3, target: V3, up: V3 = [0, 1, 0]): M4 {
	const z = norm(sub(eye, target));
	const x = norm(cross(up, z));
	const y = cross(z, x);
	return new Float32Array([
		x[0],
		y[0],
		z[0],
		0,
		x[1],
		y[1],
		z[1],
		0,
		x[2],
		y[2],
		z[2],
		0,
		-dot(x, eye),
		-dot(y, eye),
		-dot(z, eye),
		1
	]);
}

export function invert(m: M4): M4 {
	// 高斯消去；一幀只算一次，不需要展開
	const a = Array.from({ length: 4 }, (_, r) => [
		...Array.from({ length: 4 }, (_, c) => m[c * 4 + r]),
		...Array.from({ length: 4 }, (_, c) => +(c === r))
	]);
	for (let i = 0; i < 4; i++) {
		let p = i;
		for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
		[a[i], a[p]] = [a[p], a[i]];
		const d = a[i][i];
		for (let c = 0; c < 8; c++) a[i][c] /= d;
		for (let r = 0; r < 4; r++) {
			if (r === i) continue;
			const f = a[r][i];
			for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c];
		}
	}
	const o = new Float32Array(16);
	for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4];
	return o;
}
