import colorUrl from '../player/color.webp';
import meta from '../player/meta.json';
import { createRng, type Rng } from '../rng';
import { sky } from '../sky.svelte';
import { FONT } from '../text';
import { HERO_X, VIEW, scoreOf, type Run } from './courier';

/** 《夜班送稿》的畫面：五個顏色的低解析度畫布，貼在房間的 CRT 上 */

const { w: W, h: H } = VIEW;
const RUINS = ['#04140e', '#0c3425', '#1b6a49', '#46d190', '#d6ffe8'];
const MODERN = ['#160c26', '#35204f', '#76456f', '#ff9d63', '#fff0c4'];

export type Mode = 'title' | 'run' | 'paused' | 'over';
type Speck = { x: number; y: number; vx: number; vy: number; life: number; c: number };

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function layer(w: number, draw: (c: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = H;
	draw(canvas.getContext('2d', { willReadFrequently: true })!);
	return canvas;
}

export function createView(restored: boolean) {
	const P = restored ? MODERN : RUINS;
	const canvas = document.createElement('canvas');
	canvas.width = W;
	canvas.height = H;
	const c = canvas.getContext('2d')!;
	const r = createRng(4107);
	const box = (
		g: CanvasRenderingContext2D,
		i: number,
		x: number,
		y: number,
		w: number,
		h: number
	) => {
		g.fillStyle = P[i];
		g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
	};

	const back = layer(W, (g) => {
		// 天空用網點疊出漸層
		for (let y = 0; y < H; y++)
			for (let x = 0; x < W; x++) {
				const v = Math.max(0, (y - 30) / 150) * 1.25;
				box(g, v > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 1 : 0, x, y, 1, 1);
			}
		for (let i = 0; i < 46; i++) box(g, r.p(0.2) ? 3 : 2, r.f(0, W), r.f(0, 90), 1, 1);
		// 月亮和斷掉的巨環，跟街上的天空一樣
		g.fillStyle = P[3];
		g.beginPath();
		g.arc(206, 84, 19, 0, 7);
		g.fill();
		g.fillStyle = P[2];
		for (const [x, y, s] of [
			[200, 78, 4],
			[212, 90, 5],
			[214, 76, 2],
			[198, 92, 3]
		]) {
			g.beginPath();
			g.arc(x, y, s, 0, 7);
			g.fill();
		}
		g.strokeStyle = P[1];
		g.lineWidth = 5;
		for (const [a, b] of restored
			? [[Math.PI, 7]]
			: [
					[Math.PI, 4.5],
					[4.85, 6.3]
				]) {
			g.beginPath();
			g.arc(84, 150, 92, a, b);
			g.stroke();
		}
	});

	/** 可以左右接起來的遠景 */
	const skyline = (body: number, low: number, high: number, lit: number, dim: number) =>
		layer(W * 2, (g) => {
			for (let x = 0; x < W * 2;) {
				const w = Math.min(W * 2 - x, r.i(18, 44));
				const h = r.i(low, high);
				box(g, body, x, H - h, w, h);
				if (!restored && r.p(0.5))
					box(g, body, x + r.i(2, 8), H - h - r.i(3, 9), r.i(4, 9), 12);
				if (r.p(0.35)) box(g, body, x + r.i(4, 12), H - h - r.i(8, 20), 1, 22);
				for (let wy = H - h + 6; wy < H; wy += 7)
					for (let wx = x + 4; wx < x + w - 4; wx += 6)
						if (r.p(lit)) box(g, dim, wx, wy, 2, 3);
				x += w + (r.p(0.3) ? r.i(2, 10) : 0);
			}
		});
	const far = skyline(1, 50, 96, restored ? 0.16 : 0.04, 2);
	const mid = skyline(0, 24, 66, restored ? 0.4 : 0.13, 2);

	// 主角：把街上同一套跑步動作縮小，再壓成這台螢幕的顏色
	const frames: HTMLCanvasElement[] = [];
	const HH = 38;
	const HW = Math.round((HH * meta.w) / meta.h);
	const FOOT = Math.round((HH * meta.floor * meta.ppu) / meta.h);
	fetch(colorUrl)
		.then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
		.then((blob) => createImageBitmap(blob))
		.then((sheet) => {
			const [cw, ch] = [sheet.width / meta.cols, sheet.height / meta.rows];
			for (let i = 0; i < meta.run; i++) {
				const n = meta.walk + i;
				const cell = document.createElement('canvas');
				cell.width = HW + 2;
				cell.height = HH + 2;
				const g = cell.getContext('2d', { willReadFrequently: true })!;
				g.imageSmoothingQuality = 'high';
				g.drawImage(
					sheet,
					(n % meta.cols) * cw,
					Math.floor(n / meta.cols) * ch,
					cw,
					ch,
					1,
					1,
					HW,
					HH
				);
				const img = g.getImageData(0, 0, HW + 2, HH + 2);
				const { data } = img;
				const solid = new Uint8Array((HW + 2) * (HH + 2));
				for (let k = 0; k < solid.length; k++) solid[k] = +(data[k * 4 + 3] > 105);
				for (let k = 0; k < solid.length; k++) {
					const l =
						(data[k * 4] * 0.35 + data[k * 4 + 1] * 0.5 + data[k * 4 + 2] * 0.15) / 255;
					const edge = [1, -1, HW + 2, -HW - 2].some((d) => solid[k + d]);
					// 深色外套提亮一階，外面再描一圈暗邊，才不會融進背景
					const i = solid[k] ? (l > 0.62 ? 4 : l > 0.36 ? 3 : 2) : 0;
					const rgb = parseInt(P[i].slice(1), 16);
					data[k * 4] = rgb >> 16;
					data[k * 4 + 1] = (rgb >> 8) & 255;
					data[k * 4 + 2] = rgb & 255;
					data[k * 4 + 3] = solid[k] || edge ? 255 : 0;
				}
				g.putImageData(img, 0, 0);
				frames.push(cell);
			}
			sheet.close();
		})
		.catch((err) => console.error('Arcade hero failed to load:', err));

	const text = (
		s: string,
		x: number,
		y: number,
		size: number,
		i: number,
		align: CanvasTextAlign = 'left'
	) => {
		c.font = `900 ${size}px ${FONT}`;
		c.textAlign = align;
		c.textBaseline = 'alphabetic';
		c.lineJoin = 'round';
		c.strokeStyle = P[0];
		c.lineWidth = 3;
		c.strokeText(s, x, y);
		c.fillStyle = P[i];
		c.fillText(s, x, y);
	};

	const specks: Speck[] = [];
	let shout = { text: '', until: 0 };

	function roofs(run: Run, t: number) {
		const { s } = run;
		const cam = s.x - HERO_X;
		for (const o of s.roofs) {
			const x = o.x - cam;
			if (x > W || x + o.w < 0) continue;
			const g: Rng = createRng(Math.floor(o.seed * 1e6));
			box(c, 0, x, o.y, o.w, H);
			box(c, 1, x + 2, o.y + 5, o.w - 4, H);
			// 窗戶
			for (let wy = o.y + 14; wy < H; wy += 13)
				for (let wx = 9; wx < o.w - 12; wx += 14) {
					const k = g.f();
					if (k < 0.78) box(c, k < (restored ? 0.34 : 0.1) ? 3 : 0, x + wx, wy, 7, 7);
				}
			// 屋頂上的雜物，暗的不會撞到
			for (let k = 0; k < o.w / 90; k++) {
				const px = x + g.f(14, o.w - 14);
				const h = g.i(9, 24);
				box(c, 2, px, o.y - h, 1, h);
				if (g.p(0.5)) box(c, 2, px - 3, o.y - h + 2, 7, 1);
				else box(c, 2, px, o.y - h, 6, 4);
			}
			box(c, 3, x, o.y, o.w, 2);
			box(c, 2, x, o.y + 2, o.w, 1);
			if (o.station) {
				const m = x + o.w * 0.55;
				for (let k = 0; k < 9; k++) {
					const half = 9 - k * 0.9;
					box(c, 2, m - half, o.y - k * 6, half * 2, 1);
					box(c, 3, m - half, o.y - k * 6 - 6, 1, 6);
					box(c, 3, m + half, o.y - k * 6 - 6, 1, 6);
				}
				box(c, Math.sin(t * 5) > 0 ? 4 : 2, m - 1, o.y - 59, 3, 3);
				box(c, 0, m - 50, o.y - 25, 37, 25);
				box(c, 3, m - 50, o.y - 25, 37, 1);
				box(c, 4, m - 44, o.y - 17, 14, 9);
				text(`第${o.station}站`, m - 31, o.y - 29, 10, 4, 'center');
			}
			for (const b of o.blocks) {
				const bx = x + b.x;
				box(c, 0, bx - 1, o.y - b.h - 1, b.w + 2, b.h + 1);
				box(c, b.hit ? 2 : 3, bx, o.y - b.h, b.w, b.h);
				box(c, 1, bx + 2, o.y - b.h + 3, b.w - 4, b.h - 5);
				box(c, 4, bx, o.y - b.h, b.w, 1);
				for (let k = 4; k < b.w - 3; k += 3) box(c, 3, bx + k, o.y - b.h + 4, 1, b.h - 7);
			}
		}
		for (const [i, p] of s.sheets.entries()) {
			const x = p.x - cam;
			if (p.got || x < -8 || x > W + 8) continue;
			const y = p.y + Math.round(Math.sin(t * 5 + i));
			box(c, 0, x - 4, y - 5, 8, 9);
			box(c, 4, x - 3, y - 4, 6, 7);
			box(c, 2, x - 2, y - 2, 4, 1);
			box(c, 2, x - 2, y, 3, 1);
		}
	}

	function hero(run: Run) {
		const { s } = run;
		// 在空中停在步伐最開的那一格
		const i = s.grounded
			? Math.floor(s.cycle * meta.run) % meta.run
			: s.vy < 0
				? AIR_UP
				: AIR_DOWN;
		const img = frames[i];
		const y = Math.round(s.y);
		if (s.tripped && Math.floor(s.tripped * 14) % 2) return;
		if (img) c.drawImage(img, Math.round(HERO_X - img.width / 2), y - HH - 1 + FOOT);
		else box(c, 4, HERO_X - 5, y - 28, 10, 28);
	}

	/** 一把小碎片：落地的灰、散開的稿紙 */
	function puff(run: Run, n: number, c: number, up: number) {
		for (let i = 0; i < n; i++)
			specks.push({
				x: run.s.x + Math.random() * 8 - 4,
				y: run.s.y - Math.random() * 4,
				vx: Math.random() * 70 - 20,
				vy: -Math.random() * up,
				life: 0.25 + Math.random() * 0.35,
				c
			});
	}

	function draw(o: {
		mode: Mode;
		run: Run;
		t: number;
		dt: number;
		best: number;
		record: boolean;
		still: boolean;
		touch: boolean;
	}) {
		const { mode, run, t, dt } = o;
		const { s } = run;
		c.drawImage(back, 0, 0);
		for (const [img, k] of [
			[far, 0.1],
			[mid, 0.3]
		] as const) {
			const at = -Math.round((s.x * k) % (W * 2));
			c.drawImage(img, at, 0);
			c.drawImage(img, at + W * 2, 0);
		}
		roofs(run, t);
		hero(run);
		for (const p of specks) {
			p.life -= dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.vy += 260 * dt;
			box(c, p.c, p.x - s.x + HERO_X, p.y, p.c === 4 ? 3 : 2, 2);
		}
		for (let i = specks.length - 1; i >= 0; i--) if (specks[i].life <= 0) specks.splice(i, 1);
		// 台北在下雨，這裡也下
		const rain = o.still ? 0 : Math.round(sky.now.rain * 70);
		for (let i = 0; i < rain; i++) {
			const x = (i * 53.7 - t * 60 - s.x * 0.6) % W;
			box(c, 2, x < 0 ? x + W : x, (i * 91.3 + t * (240 + (i % 5) * 20)) % H, 1, 5);
		}

		if (mode !== 'title') {
			text(`${s.metres} 公尺`, 14, 24, 13, 4);
			text(`稿紙 ${s.papers}`, W - 14, 24, 13, 4, 'right');
		}
		if (mode === 'run' && t < shout.until) text(shout.text, W / 2, 50, 14, 4, 'center');
		const blink = o.still || Math.sin(t * 5) > -0.3;
		const veil = () => {
			c.fillStyle = P[0];
			for (let y = 0; y < H; y++) for (let x = y & 1; x < W; x += 2) c.fillRect(x, y, 1, 1);
		};
		if (mode === 'title') {
			text('夜班送稿', W / 2, 58, 34, 4, 'center');
			text('把稿子送到下一座電台', W / 2, 78, 12, 3, 'center');
			if (blink)
				text(
					o.touch ? '點一下出發，按久跳得高' : '按空白鍵出發，按久跳得高',
					W / 2,
					164,
					13,
					4,
					'center'
				);
			if (o.best) text(`最高 ${o.best} 分`, W / 2, 24, 12, 3, 'center');
		} else if (mode === 'paused') {
			veil();
			text('休息一下', W / 2, 84, 24, 4, 'center');
			text(o.touch ? '點一下繼續' : '按空白鍵繼續', W / 2, 108, 13, 3, 'center');
		} else if (mode === 'over') {
			veil();
			text('稿子掉下去了', W / 2, 62, 22, 4, 'center');
			text(`${s.metres} 公尺＋稿紙 ${s.papers} 份`, W / 2, 86, 13, 3, 'center');
			text(`${scoreOf(s)} 分`, W / 2, 114, 24, 4, 'center');
			text(o.record ? '新紀錄！' : `最高 ${o.best} 分`, W / 2, 132, 12, 3, 'center');
			if (blink)
				text(o.touch ? '點一下再跑一趟' : '按空白鍵再跑一趟', W / 2, 158, 13, 4, 'center');
		}
	}

	return {
		canvas,
		draw,
		puff,
		say(s: string, until: number) {
			shout = { text: s, until };
		}
	};
}

const AIR_UP = 2;
const AIR_DOWN = 5;
