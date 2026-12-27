import { createRng } from '../rng';

/** 對話框的底板：跟街道一樣的低解析度、同一種網點，燈光從說話的人那邊照過來 */
export type Skin = { ink: string; dim: string; accent: string; paint: Paint };
type RGB = [number, number, number];
type Paint = (x: number, y: number, w: number, h: number, noise: number) => RGB;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LEVELS = 22;

const near = (v: number, size: number) => Math.min(v, size - 1 - v);

/** 主持人用控制台的字幕機：金屬框加映像管 */
const tube =
	(glass: RGB, metal: RGB): Paint =>
	(x, y, w, h, n) => {
		const e = Math.min(near(x, w), near(y, h));
		if (e < 3) {
			const lit = x < 3 || y < 3 ? 1.25 : 0.7;
			return metal.map((c) => c * (e === 0 ? 0.45 : lit) * (0.92 + n * 0.16)) as RGB;
		}
		if (e === 3) return [4, 6, 6];
		const u = (x / w - 0.5) * 2;
		const v = (y / h - 0.5) * 2;
		const k = (1.35 - 0.5 * (u * u + v * v)) * (y % 2 ? 0.72 : 1);
		return glass.map((c) => c * k) as RGB;
	};

export function skinOf(restored: boolean): Skin {
	return restored
		? {
				ink: '#ffd08a',
				dim: '#c98f45',
				accent: '#fff0cf',
				paint: tube([52, 29, 10], [168, 146, 108])
			}
		: {
				ink: '#9dffd2',
				dim: '#4fb98a',
				accent: '#e2fff2',
				paint: tube([8, 44, 32], [92, 104, 100])
			};
}

const cache = new Map<string, HTMLCanvasElement>();

/** 畫一塊底板；light 是光源在板子上的水平位置，0 到 1 */
export function plate(
	skin: Skin,
	w: number,
	h: number,
	o: { bright: number; hot?: boolean; light?: number }
): HTMLCanvasElement {
	const { bright, hot = false, light = 0.5 } = o;
	const key = [skin.ink, w, h, bright.toFixed(2), hot, light].join();
	const old = cache.get(key);
	if (old) return old;
	if (cache.size > 80) cache.clear();
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d')!;
	const image = ctx.createImageData(w, h);
	const r = createRng(w * 31 + h);
	// 粗一點的雜訊像紙漿和鏽斑
	const cell = Array.from({ length: Math.ceil(w / 3 + 1) * Math.ceil(h / 3 + 1) }, () => r.f());
	const cols = Math.ceil(w / 3 + 1);
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const i = (y * w + x) * 4;
			const n = cell[Math.floor(y / 3) * cols + Math.floor(x / 3)] * 0.6 + r.f() * 0.4;
			const c = skin.paint(x, y, w, h, n);
			const d = Math.hypot((x - w * light) / Math.max(w, 160), (y + 14) / 170);
			const lit = bright * (hot ? 1.22 : 1) * (1.12 - 0.5 * Math.min(1, d));
			const t = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
			for (let k = 0; k < 3; k++) {
				const v = ((c[k] * lit * [1, 0.965, 0.9][k]) / 255) * LEVELS;
				image.data[i + k] = (Math.round(v + t) / LEVELS) * 255;
			}
			image.data[i + 3] = 255;
		}
	ctx.putImageData(image, 0, 0);
	cache.set(key, canvas);
	return canvas;
}

/** 網點組成的影子 */
export function shade(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	c.fillStyle = 'rgba(0,0,0,.62)';
	for (let j = 0; j < h; j++)
		for (let i = (j + y) & 1; i < w; i += 2) c.fillRect(x + i, y + j, 1, 1);
	c.fillStyle = 'rgba(0,0,0,.34)';
	c.fillRect(x, y, w, h);
}
