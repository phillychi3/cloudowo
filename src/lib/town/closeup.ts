import { photos, services, socials } from '$lib/links';
import type { Post } from './blog';
import type { Engine, Frame, Look, Mesh, PointLight } from './gl/engine';
import { Geo, K, mat, tint, type Mat, type UV } from './gl/geo';
import { chain, rotX, rotZ, scale, translate, type M4, type V3 } from './gl/math';
import { lookAtHour } from './look';
import type { PlaceId } from './places';
import { createRng } from './rng';
import { flickers } from './street';
import { FONT, clip, wrap } from './text';

/**
 * 近景：打開地點時換上的場景，跟街道用同一個引擎畫。
 * 版面以低解析度像素設計（左上角是原點），z = 0 的平面上一個像素剛好是 U。
 */
const U = 0.02;
/** 鏡頭離 z = 0 的距離 */
const DIST = 26;

export type Rect = { x: number; y: number; w: number; h: number };
/** 可以點的範圍；網頁在上面放透明的按鈕 */
export type Hot = Rect & {
	id: string;
	label: string;
	/** 新分頁打開 */
	href?: string;
	/** 在小鎮裡打開 */
	item?: string;
	/** 換到第幾個 */
	pick?: number;
};
export type CloseupInput = {
	place: PlaceId;
	item: boolean;
	restored: boolean;
	W: number;
	H: number;
	/** 上方留給按鈕列的高度 */
	top: number;
	/** 一個低解析度像素是幾個 CSS 像素 */
	px: number;
	posts: Post[] | null;
	/** 布告欄翻到第幾疊 */
	page: number;
	friends: { name: string; url: string }[];
	title: string;
};
type State = {
	t: number;
	still: boolean;
	hover: string;
	pressed: string;
	pick: number;
	/** 出現多久了（秒） */
	age: number;
	ease: (key: string, goal: number, speed?: number) => number;
};
type Part = { mesh: Mesh; m: (s: State) => M4 | null };
type Stage = CloseupInput & {
	g: Geo;
	r: ReturnType<typeof createRng>;
	hots: Hot[];
	hole?: Rect;
	lights: (PointLight & { f?: number; when?: (s: State) => boolean })[];
	outdoor: boolean;
	X: (px: number) => number;
	Y: (py: number) => number;
	/** 會動的零件，在自己的座標裡畫 */
	part: (draw: (g: Geo) => void, m: Part['m']) => void;
	/** 在貼圖上畫一塊，座標單位是低解析度像素 */
	slot: (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => UV;
	/** 像素座標的方塊：z 是正面的位置，d 是厚度 */
	block: (b: Rect, z: number, d: number, m: Mat, g?: Geo) => void;
	face: (b: Rect, z: number, uv: UV, e?: number, g?: Geo, f?: number) => void;
};

const I = translate(0, 0, 0);
const inset = (b: Rect, n: number): Rect => ({
	x: b.x + n,
	y: b.y + n,
	w: b.w - n * 2,
	h: b.h - n * 2
});

function write(
	c: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	size: number,
	color: string,
	o: {
		weight?: number;
		align?: CanvasTextAlign;
		width?: number;
		lines?: number;
		lead?: number;
	} = {}
) {
	const { weight = 700, align = 'left', width = Infinity, lines = 1, lead = size * 1.32 } = o;
	c.font = `${weight} ${size}px ${FONT}`;
	// 單行放不下就先縮小，真的太長才截斷
	while (lines === 1 && size > 8 && c.measureText(text).width > width)
		c.font = `${weight} ${(size -= 0.5)}px ${FONT}`;
	c.textAlign = align;
	c.textBaseline = 'top';
	c.fillStyle = color;
	const out = wrap(c, text, width);
	if (out.length > lines) {
		out.length = lines;
		// 刪節號要擠進最後一行
		out[lines - 1] = clip(c, `${out[lines - 1]}……`, width).replace(/…+$/, '…');
	}
	out.forEach((l, i) => c.fillText(l, x, y + i * lead));
	return y + out.length * lead;
}

/** 朝向鏡頭的圓柱（旋鈕、螺絲、圖釘） */
function disc(
	g: Geo,
	x: number,
	y: number,
	z: number,
	r: number,
	h: number,
	m: Mat,
	segs = 14,
	r1 = r
) {
	g.at(chain(translate(x, y, z), rotX(Math.PI / 2)), () => g.cyl(0, 0, 0, r, h, m, segs, r1));
}

function screws(s: Stage, b: Rect, z: number, m: Mat) {
	for (const x of [b.x + 5, b.x + b.w - 5])
		for (const y of [b.y + 5, b.y + b.h - 5]) {
			disc(s.g, s.X(x), s.Y(y), z, 2.2 * U, 0.05, m, 8, 1.8 * U);
			s.g.at(chain(translate(s.X(x), s.Y(y), z + 0.05), rotZ(s.r.f(0, 3))), () =>
				s.g.box(0, -0.006, 0, 0.06, 0.012, 0.012, mat('#0a0a0a'))
			);
		}
}

/** 四邊凸起的框 */
function rim(s: Stage, b: Rect, t: number, z: number, d: number, m: Mat) {
	s.block({ x: b.x, y: b.y, w: b.w, h: t }, z, d, m);
	s.block({ x: b.x, y: b.y + b.h - t, w: b.w, h: t }, z, d, m);
	s.block({ x: b.x, y: b.y + t, w: t, h: b.h - t * 2 }, z, d, m);
	s.block({ x: b.x + b.w - t, y: b.y + t, w: t, h: b.h - t * 2 }, z, d, m);
}

const paintedText = (
	s: Stage,
	text: string,
	size: number,
	bg: string,
	fg: string,
	w: number,
	h: number
) =>
	s.slot(w, h, (c) => {
		c.fillStyle = bg;
		c.fillRect(0, 0, w, h);
		write(c, text, w / 2, (h - size * 1.12) / 2, size, fg, {
			weight: 900,
			align: 'center',
			width: w - 4
		});
	});

const host = (url: string) =>
	new URL(url).hostname.replace('xn--op5a.tw', '雲.tw').replace('xn--9wy', '白');

// ── 發電站 ────────────────────────────────────────────────

function brickRoom(s: Stage) {
	const { g, restored, W, H, r } = s;
	g.box(0, -20, -1.5, 60, 40, 0.4, mat(restored ? '#b5674a' : '#7d4a38', K.brick));
	// 貼著牆走的管線和電纜
	const pipe = mat(restored ? '#8fa3a0' : '#5f6c6c', K.metal, { g: 0.5 });
	for (const k of [0.09, 0.2, 0.86]) {
		const x = s.X(W * k);
		g.cyl(x, -20, -1.05, 0.13, 40, pipe, 10);
		for (let y = -9; y < 9; y += 3.1)
			g.cyl(x, y + k * 3, -1.05, 0.2, 0.16, tint(pipe, 0.8), 10);
	}
	for (let i = 0; i < 5; i++) {
		const x = s.X(W * (0.3 + i * 0.09));
		g.cable(
			[x, s.Y(-20), -0.9],
			[x + r.f(-1, 1), s.Y(H * 0.5), -0.9],
			0.2,
			0.045,
			mat('#14181a'),
			14
		);
	}
}

function power(s: Stage) {
	const { W, H, top, restored, g, X, Y } = s;
	brickRoom(s);
	const steel = mat(restored ? '#cfc3a6' : '#56655f', K.metal);
	const dark = tint(steel, 0.55);
	const cols = W < 240 ? 2 : W < 330 ? 2 : W < 480 ? 3 : 4;
	const rows = Math.ceil(services.length / cols);
	const w = Math.min(W - 14, cols * 156);
	const head = 28;
	const narrow = W < 240;
	const show = 48;
	const foot = 12;
	const room = H - top - 14 - head - show - foot - 12;
	const ch = Math.max(38, Math.min(76, Math.floor(room / rows)));
	const h = head + show + foot + 12 + ch * rows;
	const box: Rect = {
		x: Math.round((W - w) / 2),
		y: Math.round(top + 5 + (H - top - 12 - h) / 2),
		w,
		h
	};
	s.block(box, 0, 0.9, steel);
	rim(s, box, 5, 0.22, 0.24, tint(steel, 1.1));
	screws(s, inset(box, -1), 0.22, mat('#9a9a90', K.metal, { g: 0.8 }));

	// 銘牌
	const plate: Rect = { x: box.x + 14, y: box.y + 9, w: 84, h: 19 };
	s.block(plate, 0.1, 0.1, dark);
	s.face(
		inset(plate, 1),
		0.105,
		paintedText(s, '配電盤', 14, restored ? '#1a4c78' : '#26302c', '#f1e3b4', 82, 17)
	);
	const volt: Rect = { x: box.x + w - 34, y: box.y + 8, w: 20, h: 20 };
	s.face(
		volt,
		0.06,
		s.slot(20, 20, (c) => {
			c.fillStyle = '#e8b21a';
			c.fillRect(0, 0, 20, 20);
			c.fillStyle = '#18130a';
			c.beginPath();
			for (const [x, y] of [
				[12, 2],
				[5, 11],
				[9.4, 11],
				[7.4, 18],
				[15, 8.4],
				[10.6, 8.4]
			])
				c.lineTo(x, y);
			c.fill();
		})
	);

	// 指示窗：指到哪個開關就顯示哪個服務
	const win: Rect = { x: box.x + 12, y: box.y + head + 5, w: w - 24, h: show - 8 };
	rim(s, inset(win, -3), 3, 0.14, 0.2, dark);
	const lit = restored ? '#ffb347' : '#6dffb4';
	const panel = (title: string, sub: string) => {
		const uv = s.slot(win.w, win.h, (c) => {
			c.fillStyle = restored ? '#1c0f04' : '#04140d';
			c.fillRect(0, 0, win.w, win.h);
			write(c, title, 9, 5, 14, lit, { weight: 900, width: win.w - 16 });
			write(c, sub, 9, 24, 11, lit, { weight: 500, width: win.w - 16 });
			c.fillStyle = 'rgba(0,0,0,.35)';
			for (let y = 0; y < win.h; y += 2) c.fillRect(0, y, win.w, 1);
		});
		return (geo: Geo) => s.face(win, 0.03, uv, 0.5, geo, 3);
	};
	const active = (st: State) => st.pressed || st.hover;
	s.part(panel('選一個服務', '扳上開關就會接通'), (st) =>
		services.some((v) => v.url === active(st)) ? null : I
	);
	s.lights.push({
		p: [0, Y(win.y + win.h / 2), 0.9],
		r: 3.4,
		c: restored ? [0.5, 0.26, 0.06] : [0.08, 0.42, 0.25],
		f: 3
	});

	const enamel = restored ? '#f4ead0' : '#b9bda6';
	const ink = restored ? '#2b2118' : '#161a16';
	const cap = mat(restored ? '#d8432f' : '#b03a2a', K.plain, { g: 0.7 });
	const lamp = mat(lit, K.plain, { e: 1 });
	services.forEach((v, i) => {
		const cw = (w - 20) / cols;
		const cell = inset(
			{
				x: box.x + 10 + (i % cols) * cw,
				y: box.y + head + show + 2 + Math.floor(i / cols) * ch,
				w: cw,
				h: ch
			},
			2
		);
		s.block(cell, 0.1, 0.12, tint(steel, 0.86));
		const slot: Rect = { x: cell.x + 7, y: cell.y + 6, w: 15, h: cell.h - 12 };
		s.block(slot, 0.115, 0.02, mat('#050606'));
		rim(s, inset(slot, -2), 2, 0.17, 0.08, dark);
		// 把手繞著中間的軸上下扳
		s.part(
			(p) => {
				p.box(0, -0.05, 0.13, 0.11, 0.1, 0.42, mat('#8d8f88', K.metal, { g: 0.9 }));
				p.box(0, -0.1, 0.38, 0.27, 0.2, 0.2, cap);
			},
			(st) => {
				const on = st.pressed === v.url;
				const a = st.ease(
					`lever${i}`,
					on ? -0.85 : st.hover === v.url ? 0.5 : 0.85,
					on ? 22 : 12
				);
				return chain(
					translate(X(slot.x + slot.w / 2), Y(slot.y + slot.h / 2), 0.06),
					rotX(a)
				);
			}
		);
		const tag: Rect = {
			x: cell.x + (narrow ? 25 : 28),
			y: cell.y + 5,
			w: cell.w - (narrow ? 28 : 34),
			h: cell.h - 10
		};
		s.block(tag, 0.125, 0.03, mat(enamel));
		s.face(
			tag,
			0.13,
			s.slot(tag.w, tag.h, (c) => {
				c.fillStyle = enamel;
				c.fillRect(0, 0, tag.w, tag.h);
				c.strokeStyle = ink;
				c.lineWidth = 0.7;
				c.strokeRect(1.8, 1.8, tag.w - 3.6, tag.h - 3.6);
				const two = tag.h >= 36 && !narrow;
				const y = Math.max(3, (tag.h - (two ? 31 : 16)) / 2 - (narrow ? 4 : 0));
				write(c, v.title, 6, y, 13, ink, {
					weight: 900,
					width: tag.w - (narrow ? 8 : 18)
				});
				if (two)
					write(
						c,
						v.newTab ? `${v.description} ↗` : v.description,
						6,
						y + 18,
						10.5,
						ink,
						{ weight: 600, width: tag.w - 9 }
					);
			})
		);
		const at: V3 = [X(tag.x + tag.w - 7), Y(narrow ? tag.y + tag.h - 7 : tag.y + 8), 0.13];
		disc(g, at[0], at[1], 0.12, 0.085, 0.05, dark, 10);
		g.ball(at[0], at[1], 0.17, 0.055, mat('#2a1512', K.plain, { g: 0.9 }), { segs: 8 });
		s.part(
			(p) => p.ball(at[0], at[1], 0.18, 0.066, lamp, { segs: 8 }),
			(st) => (active(st) === v.url ? I : null)
		);
		s.lights.push({
			p: [at[0], at[1], 0.6],
			r: 2.2,
			c: restored ? [1.1, 0.5, 0.12] : [0.12, 1, 0.5],
			when: (st) => active(st) === v.url
		});
		s.part(
			panel(
				v.title,
				`${v.description}\u3000${host(v.url)}${v.newTab ? '\u3000↗ 新分頁' : ''}`
			),
			(st) => (active(st) === v.url ? I : null)
		);
		const main = new URL(v.url).hostname === 'cloudowo.com';
		s.hots.push({
			...cell,
			id: v.url,
			label: `${v.title}，${v.description}${v.newTab ? '（新分頁）' : ''}`,
			href: v.newTab ? v.url : undefined,
			item: v.newTab ? undefined : main ? 'home' : v.url
		});
	});
	s.block(
		{ x: box.x + 7, y: box.y + h - foot - 3, w: w - 14, h: foot - 3 },
		0.06,
		0.08,
		mat('#ffffff', K.hazard)
	);
}

/** 監看螢幕：中間的洞放嵌入的網站 */
function monitor(s: Stage) {
	const { W, H, top, restored, g, X, Y } = s;
	brickRoom(s);
	const shell = mat(restored ? '#dfd6c0' : '#8f907c', K.metal);
	const box: Rect = { x: 5, y: top, w: W - 10, h: H - top - 5 };
	const chin = 24;
	const hole: Rect = { x: box.x + 14, y: box.y + 13, w: box.w - 28, h: box.h - 13 - chin - 7 };
	s.hole = hole;
	// 外殼往內斜進玻璃
	s.block({ x: box.x, y: box.y, w: box.w, h: hole.y - box.y - 5 }, 0.3, 1.2, shell);
	s.block(
		{ x: box.x, y: hole.y + hole.h + 5, w: box.w, h: box.y + box.h - hole.y - hole.h - 5 },
		0.3,
		1.2,
		shell
	);
	for (const x of [box.x, hole.x + hole.w + 5])
		s.block({ x, y: hole.y - 5, w: hole.x - box.x - 5, h: hole.h + 10 }, 0.3, 1.2, shell);
	const lip = tint(shell, 0.32);
	const [x0, x1, y0, y1] = [X(hole.x), X(hole.x + hole.w), Y(hole.y + hole.h), Y(hole.y)];
	const e = 5 * U;
	g.quad([x0 - e, y0 - e, 0.3], [x1 + e, y0 - e, 0.3], [x1, y0, 0], [x0, y0, 0], lip);
	g.quad([x0, y1, 0], [x1, y1, 0], [x1 + e, y1 + e, 0.3], [x0 - e, y1 + e, 0.3], lip);
	g.quad([x0 - e, y0 - e, 0.3], [x0, y0, 0], [x0, y1, 0], [x0 - e, y1 + e, 0.3], lip);
	g.quad([x1, y0, 0], [x1 + e, y0 - e, 0.3], [x1 + e, y1 + e, 0.3], [x1, y1, 0], lip);
	g.quad(
		[x0, y0, 0],
		[x1, y0, 0],
		[x1, y1, 0],
		[x0, y1, 0],
		mat('#ffffff', K.screen, { e: 0.85 })
	);
	screws(s, box, 0.3, mat('#8a8a80', K.metal, { g: 0.8 }));

	const cy = hole.y + hole.h + 6 + chin / 2;
	const narrow = W < 300;
	const tag: Rect = { x: Math.round(W / 2 - 52), y: cy - 8, w: 104, h: 16 };
	s.block(tag, 0.38, 0.1, mat('#16130f'));
	s.face(
		inset(tag, 1),
		0.39,
		paintedText(s, s.title, 12, '#16130f', restored ? '#ffcf86' : '#a9e6c4', 102, 14)
	);
	for (const k of narrow ? [] : [0, 1, 2])
		disc(g, X(box.x + 26 + k * 20), Y(cy), 0.3, 6 * U, 0.16, tint(shell, 0.45), 12, 5 * U);
	for (let k = 0; k < 7 && !narrow; k++)
		s.block(
			{ x: box.x + box.w - 74 + k * 5, y: cy - 6, w: 2.4, h: 12 },
			0.31,
			0.03,
			mat('#0b0b0a')
		);
	g.ball(
		X(box.x + box.w - 25),
		Y(cy),
		0.32,
		0.06,
		mat(restored ? '#ffb347' : '#6dffb4', K.plain, { e: 1 }),
		{ segs: 8 }
	);
	const glow: V3 = restored ? [0.55, 0.5, 0.42] : [0.36, 0.55, 0.48];
	for (const y of [0.14, 0.5, 0.86])
		for (const x of [hole.x, hole.x + hole.w])
			s.lights.push({ p: [X(x), Y(hole.y + hole.h * y), 0.9], r: 3.6, c: glow, f: 3 });
}

// ── 布告欄 ────────────────────────────────────────────────

function boardShell(s: Stage) {
	const { W, H, top, restored, g, X, Y } = s;
	s.outdoor = true;
	const wood = mat(restored ? '#a9743f' : '#75553d', K.wood);
	const box: Rect = { x: 6, y: top + 13, w: W - 12, h: H - top - 24 };
	s.block(box, 0, 0.4, mat(restored ? '#4f7d57' : '#3b5a49', K.cloth));
	rim(s, box, 9, 0.34, 0.6, wood);
	for (const x of [16, W - 28]) s.block({ x, y: box.y + box.h, w: 12, h: 60 }, 0, 0.5, wood);
	// 屋簷和底下的燈
	g.at(chain(translate(0, Y(top - 9), 0.4), rotX(0.5)), () =>
		g.box(0, 0, 0, W * U + 1, 0.1, 1.8, mat(restored ? '#a7564a' : '#76817f', K.corrugated))
	);
	for (const k of [0.22, 0.78]) {
		const x = X(W * k);
		g.cyl(x, Y(top + 9), 1, 0.3, 0.26, mat('#50564f', K.metal), 12, 0.09);
		g.ball(
			x,
			Y(top + 9),
			1,
			0.13,
			mat('#ffcf90', K.plain, { e: 1, f: k > 0.5 && !restored ? 2 : 0 }),
			{ segs: 10 }
		);
		s.lights.push({
			p: [x, Y(top + 34), 1.7],
			r: 9.5,
			c: [3.6, 2.3, 1.2],
			f: k > 0.5 && !restored ? 2 : 0
		});
	}
	// 深處留一點光，直的長版面下半部才不會全黑
	s.lights.push({ p: [0, Y(H * 0.72), 2.6], r: 11, c: [1.7, 1.25, 0.85] });
	// 看文章時紙會蓋住這裡
	if (s.item) return inset(box, 12);
	const plate: Rect = { x: Math.round(W / 2 - 40), y: box.y - 3, w: 80, h: 21 };
	s.block(plate, 0.62, 0.3, wood);
	s.face(
		inset(plate, 2),
		0.63,
		paintedText(s, '布告欄', 14, restored ? '#3a5a3e' : '#2c3a30', '#efe3ba', 76, 17)
	);
	return inset(box, 12);
}

const PAPER = ['#efe4c6', '#e2d6b4', '#f3ecd6', '#dcd5bd', '#ecd9a4'];
const PIN = ['#d8402f', '#e2a322', '#3f86ba', '#d8402f'];

/** 一張紙：下緣微微翹起，釘子在上方；原點是釘子的位置 */
function sheet(p: Geo, w: number, h: number, uv: UV, curl: number, pin: string) {
	const paper = mat('#ffffff', K.sign);
	const back = mat('#b9ae90');
	const n = 5;
	const z = (v: number) => 0.05 + curl * v * v;
	for (let j = 0; j < n; j++) {
		const [v0, v1] = [j / n, (j + 1) / n];
		const [a, b] = [-(v0 * h - 5) * U, -(v1 * h - 5) * U];
		const [l, r] = [(-w / 2) * U, (w / 2) * U];
		const mid = (k: number) => uv[1] + (uv[3] - uv[1]) * k;
		p.quad([l, b, z(v1)], [r, b, z(v1)], [r, a, z(v0)], [l, a, z(v0)], paper, [
			uv[0],
			mid(v0),
			uv[2],
			mid(v1)
		]);
		if (j === n - 1)
			p.quad([l, b, z(v1) - 0.03], [r, b, z(v1) - 0.03], [r, b, z(v1)], [l, b, z(v1)], back);
	}
	disc(p, 0, 0, 0.05, 0.035, 0.1, mat(pin, K.plain, { g: 0.6 }), 8);
	p.ball(0, 0, 0.18, 0.075, mat(pin, K.plain, { g: 0.9 }), { segs: 8 });
}

const crease = (c: CanvasRenderingContext2D, w: number, h: number, k: number) => {
	c.fillStyle = 'rgba(90,60,20,.10)';
	c.fillRect(0, h * (0.35 + k * 0.3), w, 0.7);
	c.fillStyle = 'rgba(255,255,255,.22)';
	c.fillRect(0, h * (0.35 + k * 0.3) + 0.7, w, 0.7);
};

function board(s: Stage) {
	const area = boardShell(s);
	const { r, X, Y, posts } = s;
	if (!posts?.length) {
		const w = 150;
		const uv = s.slot(w, 60, (c) => {
			c.fillStyle = PAPER[0];
			c.fillRect(0, 0, w, 60);
			write(c, posts ? '風太大，紙都被吹走了' : '正在貼上公告…', w / 2, 25, 13, '#2b241a', {
				align: 'center'
			});
		});
		s.part(
			(p) => sheet(p, w, 60, uv, 0.12, PIN[0]),
			() => translate(X(s.W / 2), Y(area.y + area.h * 0.4), 0)
		);
		return;
	}
	const cols = Math.max(2, Math.floor(area.w / 97));
	const rows = Math.max(2, Math.floor(area.h / 70));
	// 最新的一張佔兩格
	const wide = cols > 2;
	const slots = cols * rows - (wide ? 1 : 0);
	// 貼不下就分疊，最後一格留給翻頁的紙條
	const per = posts.length > slots ? slots - 1 : slots;
	const pages = Math.ceil(posts.length / per);
	const shown: (Post | null)[] = posts.slice(s.page * per, (s.page + 1) * per);
	if (pages > 1) shown.push(null);
	const used = Math.ceil((shown.length + (wide ? 1 : 0)) / cols);
	const cw = area.w / cols;
	const ch = Math.min(area.h / used, 112);
	const y0 = area.y + 5 + (area.h - 5 - ch * used) / 2;
	shown.forEach((post, i) => {
		const id = post?.url ?? 'more';
		const k = i && wide ? i + 1 : i;
		const big = !i && wide;
		const w = Math.round(cw * (big ? 2 : 1) - 13);
		const h = Math.round(ch - 13 + r.f(-3, 1));
		const x = area.x + (k % cols) * cw + 6 + r.f(-2, 2);
		const y = y0 + Math.floor(k / cols) * ch + 6 + r.f(-2, 2);
		const uv = s.slot(w, h, (c) => {
			c.fillStyle = PAPER[i % PAPER.length];
			c.fillRect(0, 0, w, h);
			crease(c, w, h, r.f());
			if (!post) {
				write(c, '翻下一疊 →', 7, 23, 13, '#8c2a20', { weight: 900, width: w - 13 });
				write(c, `第 ${s.page + 1} / ${pages} 疊`, 7, 42, 10, '#5d4c30', { width: w - 13 });
				return;
			}
			write(c, post.date, 7, 10, 9.5, '#7a5a30', { weight: 600 });
			const size = big ? 17 : 12;
			const room = h - 25;
			const lines = Math.max(1, Math.min(big ? 2 : 3, Math.floor(room / (size * 1.3))));
			const end = write(c, post.title, 7, 23, size, '#231c13', {
				weight: 900,
				width: w - 13,
				lines
			});
			const more = Math.floor((h - end - 5) / 14);
			if (more > 0 && post.excerpt)
				write(c, post.excerpt, 7, end + 2, 10, '#5d4c30', {
					weight: 500,
					width: w - 13,
					lines: Math.min(3, more)
				});
		});
		const tilt = r.f(-0.045, 0.045);
		const curl = r.f(0.08, 0.26);
		s.part(
			(p) => sheet(p, w, h, uv, curl, PIN[i % PIN.length]),
			(st) => {
				const up = st.ease(`note${i}`, +(st.hover === id), 14);
				const wind = st.still ? 0 : Math.sin(st.t * 1.1 + i * 1.7) * 0.006;
				return chain(
					translate(X(x + w / 2), Y(y + 5), 0.01 + up * 0.42),
					rotZ((tilt + wind) * (1 - up)),
					rotX(st.still ? 0 : Math.max(0, Math.sin(st.t * 0.8 + i * 0.9)) * -0.03)
				);
			}
		);
		s.hots.push({
			x,
			y,
			w,
			h,
			id,
			...(post
				? { label: `${post.title}，${post.date}`, item: post.url }
				: { label: '翻下一疊文章', pick: (s.page + 1) % pages })
		});
	});
}

/** 拿在手上讀的那張紙；字由網頁疊上去 */
function reading(s: Stage) {
	const { W, H, top, g, r, X, Y, px } = s;
	const area = boardShell(s);
	for (let i = 0; i < 14; i++) {
		const [w, h] = [r.i(54, 86), r.i(50, 80)];
		const side =
			i % 2 ? r.f(area.x, area.x + 40) : r.f(area.x + area.w - 100, area.x + area.w - 60);
		const uv = s.slot(w, h, (c) => {
			c.fillStyle = PAPER[i % PAPER.length];
			c.fillRect(0, 0, w, h);
			c.fillStyle = 'rgba(60,45,25,.6)';
			for (let y = 16; y < h - 8; y += 6) c.fillRect(7, y, (w - 14) * r.f(0.6, 1), 1.6);
		});
		const m = chain(
			translate(X(side + w / 2), Y(area.y + (i / 14) * (area.h - 60)), 0.01 + i * 0.004),
			rotZ(r.f(-0.1, 0.1))
		);
		s.part(
			(p) => sheet(p, w, h, uv, 0.15, PIN[i % 4]),
			() => m
		);
	}
	const w = Math.round(Math.min(W - 14, 800 / px));
	const paper: Rect = { x: Math.round((W - w) / 2), y: top + 2, w, h: H - top - 7 };
	s.hole = inset(paper, 3);
	const m = mat('#f2e8cd', K.cloth);
	// 大張的紙有起伏，光線打上去才有明暗
	const [nx, ny] = [10, 14];
	const z = (u: number, v: number) =>
		0.62 +
		Math.sin(u * 5 + v * 3) * 0.05 +
		Math.sin(v * 9 - u * 2) * 0.035 +
		(u - 0.5) ** 2 * 0.3;
	const at = (u: number, v: number): V3 => [
		X(paper.x + u * w),
		Y(paper.y + v * paper.h),
		z(u, v)
	];
	for (let i = 0; i < nx; i++)
		for (let j = 0; j < ny; j++) {
			const [u0, u1, v0, v1] = [i / nx, (i + 1) / nx, j / ny, (j + 1) / ny];
			g.quad(at(u0, v1), at(u1, v1), at(u1, v0), at(u0, v0), m);
		}
	// 閱讀燈要夠亮，字才看得清楚
	for (const y of [0.2, 0.5, 0.8])
		s.lights.push({ p: [X(W / 2), Y(H * y), 4.6], r: 13, c: [4.6, 3.9, 2.9] });
}

// ── 無線電塔 ──────────────────────────────────────────────

const FM: [number, number] = [88, 108];
const freq = (i: number, n: number) =>
	FM[0] + ((FM[1] - FM[0]) / n) * (i + 0.5) + [0.4, -0.7, 0.9, -0.3][i % 4];

function radio(s: Stage) {
	const { W, H, top, restored, g, r, X, Y, friends } = s;
	const n = friends.length;
	const w = Math.min(W - 16, 340);
	const h = 196;
	const desk = Math.min(H - 34, Math.round((H + top + h) / 2 + (H > W ? 60 : 40)));
	const box: Rect = { x: Math.round((W - w) / 2), y: desk - h - 4, w, h };
	const case_ = mat(restored ? '#2f8a84' : '#8a4a2e', restored ? K.plain : K.wood, { g: 0.25 });
	const trim = mat('#c9a55c', K.metal, { g: 0.9 });

	// 鐵皮牆和桌子
	g.box(0, -20, -2.6, 60, 40, 0.3, mat(restored ? '#8fb0b0' : '#5b6b6a', K.corrugated));
	g.box(0, Y(desk) - 0.5, 0, 60, 0.5, 5, mat(restored ? '#b27a4a' : '#6d4a34', K.wood));
	g.box(0, Y(desk) - 12, 1.9, 60, 11.5, 0.3, mat(restored ? '#8a5a38' : '#463024', K.wood));

	// 牆上的電台卡，一張一個朋友
	const cw = Math.min(122, Math.floor((W - 14) / Math.min(n, W < 340 ? 2 : 4)));
	const per = Math.floor((W - 14) / cw);
	const rowsN = Math.ceil(n / per);
	const free = box.y - top - 26;
	const cardH = Math.min(58, Math.floor(free / rowsN) - 6);
	if (cardH >= 34)
		friends.forEach((f, i) => {
			const inRow = Math.min(per, n - Math.floor(i / per) * per);
			const x = (W - inRow * cw) / 2 + (i % per) * cw + 4;
			const y =
				top + 8 + (free - rowsN * (cardH + 6)) * 0.45 + Math.floor(i / per) * (cardH + 6);
			const uv = s.slot(cw - 8, cardH, (c) => {
				c.fillStyle = PAPER[(i + 2) % 5];
				c.fillRect(0, 0, cw - 8, cardH);
				c.fillStyle = ['#b03a2a', '#2f6f8f', '#3f7a4a', '#a8761c'][i % 4];
				c.fillRect(0, cardH - 6, cw - 8, 6);
				write(c, `FM ${freq(i, n).toFixed(1)}`, 7, 9, 10, '#7a5a30');
				write(c, f.name, 7, 22, 13, '#231c13', {
					weight: 900,
					width: cw - 18
				});
			});
			const tilt = r.f(-0.05, 0.05);
			s.part(
				(p) => sheet(p, cw - 8, cardH, uv, 0.14, PIN[i % 4]),
				(st) => {
					const up = st.ease(`card${i}`, +(st.hover === `card${i}` || st.pick === i), 12);
					return chain(
						translate(X(x + cw / 2 - 4), Y(y + 5), -2.35 + up * 0.35),
						rotZ(tilt * (1 - up))
					);
				}
			);
			s.hots.push({
				x,
				y,
				w: cw - 8,
				h: cardH,
				id: `card${i}`,
				label: `轉到 ${f.name}`,
				pick: i
			});
		});

	// 機身：木殼、四角包銅、上緣提把與天線
	s.block(box, 0, 2, case_);
	rim(s, box, 4, 0.1, 0.2, tint(case_, 0.72));
	for (const x of [box.x - 1, box.x + w - 9])
		for (const y of [box.y - 1, box.y + h - 9])
			s.block({ x, y, w: 10, h: 10 }, 0.13, 0.2, trim);
	for (const x of [box.x + 18, box.x + w - 38])
		s.block({ x, y: box.y + h - 1, w: 20, h: 6 }, -0.1, 1.2, mat('#17140f'));
	g.beam(
		[X(box.x + w - 24), Y(box.y), -1],
		[X(box.x + w + 20), Y(box.y - 110), -1.6],
		0.03,
		trim
	);
	for (const x of [0.32, 0.68])
		s.block({ x: box.x + w * x - 4, y: box.y - 12, w: 8, h: 13 }, -0.6, 0.3, trim);
	s.block(
		{ x: box.x + w * 0.32 - 4, y: box.y - 16, w: w * 0.36 + 8, h: 7 },
		-0.55,
		0.4,
		mat('#2a1a12', K.cloth)
	);

	// 刻度窗，從裡面透出燈光
	const dial: Rect = { x: box.x + 13, y: box.y + 13, w: w - 26, h: 48 };
	rim(s, inset(dial, -3), 3, 0.16, 0.18, trim);
	const pad = 16;
	const at = (i: number) =>
		dial.x + pad + ((freq(i, n) - FM[0]) / (FM[1] - FM[0])) * (dial.w - pad * 2);
	s.face(
		dial,
		0.02,
		s.slot(dial.w, dial.h, (c) => {
			const glow = c.createLinearGradient(0, 0, 0, dial.h);
			glow.addColorStop(0, '#ffdf96');
			glow.addColorStop(1, '#e89a35');
			c.fillStyle = glow;
			c.fillRect(0, 0, dial.w, dial.h);
			for (let k = 0; k <= 20; k++) {
				const x = pad + (k / 20) * (dial.w - pad * 2);
				c.fillStyle = '#3d1c06';
				c.fillRect(x - 0.5, 19, 1, k % 4 ? 5 : 9);
				if (k % 4 === 0)
					write(c, String(FM[0] + k), x, 5, 10.5, '#3d1c06', {
						align: 'center',
						weight: 800
					});
			}
			friends.forEach((_, i) => {
				c.fillStyle = '#8c2a14';
				c.fillRect(at(i) - dial.x - 3, 34, 6, 6);
			});
		}),
		0.07
	);
	s.lights.push({ p: [0, Y(dial.y + 24), 1.1], r: 4.4, c: [0.6, 0.34, 0.12] });
	s.part(
		(p) =>
			p.box(
				0,
				-dial.h * U,
				0.1,
				0.05,
				dial.h * U,
				0.05,
				mat('#ff3a1c', K.plain, { e: 0.35 })
			),
		(st) => translate(X(st.ease('needle', at(st.pick), 7)), Y(dial.y), 0)
	);
	friends.forEach((f, i) =>
		s.hots.push({
			x: at(i) - 14,
			y: dial.y,
			w: 28,
			h: dial.h,
			id: `dial${i}`,
			label: `${f.name}，${freq(i, n).toFixed(1)}`,
			pick: i
		})
	);

	// 兩個旋鈕夾著顯示窗
	// 窄的機身放不下一整排：顯示窗佔一列，旋鈕移到按鍵兩旁
	const slim = w < 280;
	const kr = slim ? 16 : 21;
	const mid = slim ? box.y + h - 34 : box.y + 98;
	for (const [side, x] of [
		[-1, box.x + 15 + kr],
		[1, box.x + w - 15 - kr]
	]) {
		disc(g, X(x), Y(mid), 0, (kr + 3) * U, 0.05, trim, 24);
		s.part(
			(p) => {
				p.at(rotX(Math.PI / 2), () => {
					p.cyl(
						0,
						0,
						0,
						kr * U,
						0.36,
						mat('#2b2622', K.plain, { g: 0.5 }),
						18,
						(kr - 3) * U
					);
					p.cyl(0, 0.36, 0, (kr - 7) * U, 0.04, mat('#b9ad92', K.metal, { g: 1 }), 18);
				});
				for (let k = 0; k < 18; k++)
					p.at(rotZ((k / 18) * Math.PI * 2), () =>
						p.box(0, (kr - 1.5) * U, 0.16, 0.05, 0.05, 0.3, mat('#1a1614'))
					);
				p.box(0, (kr - 14) * U, 0.42, 0.06, 0.24, 0.04, mat('#d8402f'));
			},
			(st) =>
				chain(
					translate(X(x), Y(mid), 0.03),
					rotZ(-st.ease(`knob${side}`, st.pick * 0.9 * side - 0.6, 9))
				)
		);
		s.hots.push({
			x: x - kr,
			y: mid - kr,
			w: kr * 2,
			h: kr * 2,
			id: side < 0 ? 'prev' : 'next',
			label: side < 0 ? '上一台' : '下一台',
			pick: side < 0 ? -1 : -2
		});
	}
	const win: Rect = slim
		? { x: box.x + 16, y: box.y + 73, w: w - 32, h: 54 }
		: { x: box.x + 27 + kr * 2, y: mid - 27, w: w - 54 - kr * 4, h: 54 };
	rim(s, inset(win, -3), 3, 0.14, 0.18, tint(trim, 0.6));
	friends.forEach((f, i) => {
		const uv = s.slot(win.w, win.h, (c) => {
			c.fillStyle = '#04140d';
			c.fillRect(0, 0, win.w, win.h);
			write(c, `FM ${freq(i, n).toFixed(1)}`, 8, 5, 10.5, '#4fd99a', { weight: 600 });
			write(c, f.name, 8, 18, 15, '#8dffc8', { weight: 900, width: win.w - 14 });
			write(c, new URL(f.url).hostname, 8, 38, 10, '#4fd99a', {
				weight: 500,
				width: win.w - 14
			});
			c.fillStyle = 'rgba(0,0,0,.35)';
			for (let y = 0; y < win.h; y += 2) c.fillRect(0, y, win.w, 1);
		});
		s.part(
			(p) => s.face(win, 0.02, uv, 0.5, p, 3),
			(st) => (st.pick === i ? I : null)
		);
	});
	s.lights.push({
		p: [X(win.x + win.w / 2), Y(win.y + 27), 0.9],
		r: 2.8,
		c: [0.08, 0.5, 0.3],
		f: 3
	});

	// 按鍵：前往目前這一台
	const inner = slim ? 26 + kr * 2 : 40;
	const key: Rect = { x: box.x + inner, y: box.y + h - 48, w: w - inner * 2, h: 30 };
	s.block(inset(key, -3), 0.03, 0.05, mat('#17110c'));
	const uv = paintedText(
		s,
		slim ? '拜訪 ↗' : '拜訪這一台\u3000↗',
		14,
		'#f2b843',
		'#2f1804',
		key.w,
		key.h
	);
	s.part(
		(p) => {
			s.block(key, 0.24, 0.22, mat('#d59a2c'), p);
			s.face(key, 0.245, uv, 0.06, p);
		},
		(st) =>
			translate(
				0,
				0,
				st.ease('go', st.pressed === 'go' ? -0.16 : st.hover === 'go' ? 0.06 : 0, 18)
			)
	);
	s.hots.push({ ...key, id: 'go', label: '拜訪', href: 'pick' });

	// 桌上的雜物、頭頂的燈
	g.cyl(X(box.x + w + 26), Y(desk), 1, 0.28, 0.62, mat('#a34236'), 14);
	g.cyl(X(box.x - 26), Y(desk), 0.6, 0.4, 0.1, mat('#6b6f68', K.metal), 14);
	for (let i = 0; i < 4; i++)
		g.box(
			X(box.x - 58) + r.f(-0.1, 0.1),
			Y(desk) + i * 0.16,
			-0.6,
			1.5,
			0.15,
			1,
			mat(['#7a3b34', '#3f6a5c', '#8a7a48', '#4a5470'][i], K.cloth)
		);
	s.lights.push({ p: [X(W * 0.5), Y(top + 6), 2.2], r: 12, c: [3.4, 2, 0.95] });
	s.lights.push({ p: [X(W * 0.5), Y(desk + 10), 3.6], r: 6, c: [0.7, 0.45, 0.24] });
}

// ── 劇場 ──────────────────────────────────────────────────

/** 布幕拉開的進度 */
export const curtain = (age: number, still: boolean) => {
	const k = still ? 1 : Math.min(1, Math.max(0, (age - 0.35) / 1.5));
	return k * k * (3 - 2 * k);
};

function theater(s: Stage) {
	const { W, H, top, restored, g, X, Y } = s;
	const gold = mat(restored ? '#dca951' : '#a87a3a', K.metal, { g: 0.8 });
	const wall = mat(restored ? '#8c2a2c' : '#54262a', K.concrete);
	const velvet = ['#a3222a', '#7c161f'].map((c) => mat(c, K.cloth));
	const counter = W < 330 ? 74 : 84;
	const stageH = Math.min(H - top - counter - 14, Math.round((W - 24) * 0.86));
	const y0 = top + Math.round((H - top - counter - stageH - 14) * 0.42) + 4;
	const box: Rect = { x: 7, y: y0, w: Math.min(W - 14, Math.round(stageH * 2.05)), h: stageH };
	box.x = Math.round((W - box.w) / 2);
	const floor = box.y + box.h - 28;

	// 鏡框式舞台：牆上開洞，裡面有深度
	s.block({ x: -40, y: -60, w: W + 80, h: box.y + 62 }, 0, 0.6, wall);
	s.block({ x: -40, y: box.y, w: box.x + 42, h: box.h }, 0, 0.6, wall);
	s.block({ x: box.x + box.w - 2, y: box.y, w: W, h: box.h }, 0, 0.6, wall);
	s.block({ x: -40, y: box.y + box.h - 2, w: W + 80, h: H }, 0, 0.6, wall);
	rim(s, inset(box, -5), 7, 0.2, 0.3, gold);
	for (let x = box.x + 8; x < box.x + box.w - 4; x += 18)
		disc(
			g,
			X(x),
			Y(box.y - 1),
			0.2,
			0.07,
			0.05,
			mat('#ffd890', K.plain, { e: 1, f: 6 + (Math.round(x / 18) % 2) }),
			8
		);
	g.box(0, Y(floor) - 0.6, -1.6, W * U, 0.6, 3.2, mat(restored ? '#b57a44' : '#6e4a30', K.wood));
	g.box(0, -20, -4, 60, 40, 0.2, mat('#1b1012'));

	// 投影幕；照片由網頁疊上去
	const ph = floor - box.y - 30;
	const pw = Math.min(box.w - 64, Math.round(ph * 1.5));
	const real = Math.round(pw / 1.5);
	const film: Rect = {
		x: Math.round((W - pw) / 2),
		y: box.y + 23 + Math.round((ph - real) / 2),
		w: pw,
		h: real
	};
	// 幕在舞台深處，透視會讓它小一點，照片要跟著對位
	const FILM = -1.1;
	const far = DIST / (DIST - FILM);
	s.hole = {
		x: W / 2 + (film.x - W / 2) * far,
		y: H / 2 + (film.y - H / 2) * far,
		w: film.w * far,
		h: film.h * far
	};
	s.block(inset(film, -4), FILM - 0.04, 0.1, mat('#15100e'));
	s.block(film, FILM, 0.04, mat('#fffaf0', K.cloth, { e: 0.12 }));
	s.lights.push({ p: [0, Y(film.y + film.h / 2), 3.4], r: 9, c: [5.2, 4.7, 4] });

	// 兩片絨布幕和上面的短幔
	const edge = pw / 2 + 5;
	const folds = Math.ceil(((box.w / 2) * U) / 0.5) + 1;
	const packed = Math.min(1, ((box.w / 2 - edge) * U + 0.25) / (folds * 0.5));
	for (const side of [-1, 1])
		s.part(
			(p) => {
				for (let i = 0; i < folds; i++)
					p.cyl(
						side * (i + 0.5) * 0.5,
						Y(floor + 4),
						0,
						0.31,
						(floor + 4 - box.y) * U,
						velvet[i % 2],
						9
					);
				p.box(side * 0.06, Y(floor + 4), 0.2, 0.12, 0.14, 0.16, gold);
			},
			(st) => {
				const k = curtain(st.age, st.still);
				// 收到旁邊時布料會擠在一起
				const sway = st.still ? 0 : Math.sin(st.t * 1.3) * 0.015;
				return chain(
					translate(side * edge * U * k, 0, -0.5),
					scale(1 - (1 - packed) * k + sway, 1, 0.7)
				);
			}
		);
	// 短幔：褶子長短起伏，下緣鑲金邊
	for (let i = 0, step = 0.34; i < (box.w * U) / step; i++) {
		const x = X(box.x) + (i + 0.5) * step;
		const drop = 0.3 + 0.2 * Math.abs(Math.sin((i + 0.5) * 0.52));
		g.cyl(x, Y(box.y) - drop, -0.24, 0.2, drop + 0.1, velvet[i % 2], 9);
		g.cyl(x, Y(box.y) - drop - 0.05, -0.24, 0.21, 0.07, gold, 9);
	}
	// 腳燈
	for (let i = 0; i < 7; i++) {
		const x = X(box.x + box.w * (0.14 + i * 0.12));
		g.ball(x, Y(floor + 5), 0.3, 0.09, mat('#ffd9a0', K.plain, { e: 1 }), { segs: 8 });
	}
	s.lights.push(
		{ p: [X(W * 0.3), Y(floor - 4), 1.1], r: 5, c: [1.5, 0.85, 0.4] },
		{ p: [X(W * 0.7), Y(floor - 4), 1.1], r: 5, c: [1.5, 0.85, 0.4] }
	);

	const photo = photos[0];
	const strip: Rect = {
		x: Math.round(W / 2 - Math.min(150, box.w / 2 - 14)),
		y: box.y + box.h - 17,
		w: Math.min(300, box.w - 28),
		h: 20
	};
	s.block(strip, 0.28, 0.2, mat('#2a1010'));
	photos.forEach((f, i) => {
		const uv = paintedText(
			s,
			`${f.title}\u3000${f.place}`,
			11.5,
			'#2a1010',
			'#f3cf86',
			strip.w - 4,
			strip.h - 4
		);
		s.part(
			(p) => s.face(inset(strip, 2), 0.29, uv, 0.03, p),
			(st) => (st.pick % photos.length === i ? I : null)
		);
	});
	if (photos.length > 1)
		s.hots.push({ ...film, id: 'film', label: `${photo.title}，看下一張`, pick: -2 });

	// 票口：三張票根就是三個帳號
	const cy = Math.min(H - counter - 2, box.y + box.h + 12);
	const cb: Rect = { x: box.x, y: cy + 26, w: box.w, h: counter - 30 };
	s.block(
		{ ...cb, y: cb.y + cb.h - 15, h: 30 },
		1.1,
		1.1,
		mat(restored ? '#a86c3c' : '#5e3c28', K.wood)
	);
	s.face(
		{ x: Math.round(W / 2 - 60), y: cb.y + cb.h - 13, w: 120, h: 11 },
		1.11,
		paintedText(s, 'WHITECLOUD', 9.5, '#2a1010', '#e8c47c', 120, 11)
	);
	const tw = Math.floor(box.w / socials.length);
	socials.forEach((v, i) => {
		const [w, h] = [Math.min(tw - 7, 150), 46];
		const x = Math.round(box.x + tw * (i + 0.5) - w / 2);
		const y = cy + 5;
		const stub = w > 110 ? 26 : 0;
		const uv = s.slot(w, h, (c) => {
			c.fillStyle = ['#f3dfae', '#f0cfa0', '#e9dcc0'][i % 3];
			c.fillRect(0, 0, w, h);
			c.strokeStyle = '#8c2a20';
			c.lineWidth = 1;
			c.strokeRect(3, 3, w - 6, h - 6);
			write(c, v.title, 8, 8, w < 90 ? 12 : 15, '#4a120e', {
				weight: 900,
				width: w - 14 - stub
			});
			write(
				c,
				new URL(v.url).pathname.replace(/^\/|\/$/g, ''),
				8,
				28,
				w < 90 ? 9 : 10,
				'#4f2415',
				{ weight: 600, width: w - 12 - stub }
			);
			if (stub) {
				c.fillStyle = '#8c2a20';
				for (let k = 5; k < h - 4; k += 4) c.fillRect(w - stub, k, 1, 2);
				write(c, '↗', w - stub / 2, 14, 14, '#8c2a20', { align: 'center' });
			}
		});
		s.part(
			(p) => {
				p.box(0, (-h / 2) * U, 0, w * U, h * U, 0.05, mat('#cdb98c'));
				p.quad(
					[(-w / 2) * U, (-h / 2) * U, 0.03],
					[(w / 2) * U, (-h / 2) * U, 0.03],
					[(w / 2) * U, (h / 2) * U, 0.03],
					[(-w / 2) * U, (h / 2) * U, 0.03],
					mat('#ffffff', K.sign),
					uv
				);
			},
			(st) => {
				const up = st.ease(`ticket${i}`, +(st.hover === v.url), 12);
				return chain(
					translate(X(x + w / 2), Y(y + h / 2) + up * 0.12, 0.7 + up * 0.35),
					rotZ([-0.03, 0.02, -0.015][i % 3] * (1 - up)),
					rotX(-0.14)
				);
			}
		);
		s.hots.push({ x, y, w, h, id: v.url, label: `${v.title}（新分頁）`, href: v.url });
	});
	s.lights.push({ p: [0, Y(cy - 6), 3], r: 7.5, c: [1.5, 1, 0.55] });
}

// ── 共用 ──────────────────────────────────────────────────

const SIZE = 2048;
/** 貼圖解析度是畫面的兩倍，跟引擎的超取樣一比一對上 */
const SHARP = 2;

export type Closeup = ReturnType<typeof createCloseup>;

export function createCloseup(engine: Engine, input: CloseupInput) {
	const { W, H, restored } = input;
	const atlas = document.createElement('canvas');
	atlas.width = atlas.height = SIZE;
	const ctx = atlas.getContext('2d')!;
	let ax = 0;
	let ay = 0;
	let row = 0;
	const parts: Part[] = [];
	const g = new Geo();
	const X = (px: number) => (px - W / 2) * U;
	const Y = (py: number) => (H / 2 - py) * U;
	const s: Stage = {
		...input,
		g,
		r: createRng(41),
		hots: [],
		lights: [],
		outdoor: false,
		X,
		Y,
		part(draw, m) {
			const p = new Geo();
			draw(p);
			parts.push({ mesh: engine.mesh(p), m });
		},
		slot(w, h, draw) {
			const [tw, th] = [Math.ceil(w * SHARP), Math.ceil(h * SHARP)];
			if (ax + tw > SIZE) {
				ax = 0;
				ay += row + 4;
				row = 0;
			}
			ctx.save();
			ctx.translate(ax, ay);
			ctx.beginPath();
			ctx.rect(0, 0, tw, th);
			ctx.clip();
			ctx.scale(SHARP, SHARP);
			draw(ctx);
			ctx.restore();
			const uv: UV = [ax / SIZE, ay / SIZE, (ax + tw) / SIZE, (ay + th) / SIZE];
			ax += tw + 4;
			row = Math.max(row, th);
			return uv;
		},
		block(b, z, d, m, geo = g) {
			geo.box(X(b.x + b.w / 2), Y(b.y + b.h), z - d / 2, b.w * U, b.h * U, d, m);
		},
		face(b, z, uv, e = 0, geo = g, f = 0) {
			geo.quad(
				[X(b.x), Y(b.y + b.h), z],
				[X(b.x + b.w), Y(b.y + b.h), z],
				[X(b.x + b.w), Y(b.y), z],
				[X(b.x), Y(b.y), z],
				mat('#ffffff', K.sign, { e, f }),
				uv
			);
		}
	};
	const { place, item } = input;
	if (place === 'power') (item ? monitor : power)(s);
	else if (place === 'board') (item ? reading : board)(s);
	else if (place === 'radio') radio(s);
	else if (place === 'theater') theater(s);
	engine.upload('atlas', atlas);
	const white = document.createElement('canvas');
	white.width = white.height = 4;
	const wc = white.getContext('2d')!;
	wc.fillStyle = '#fff';
	wc.fillRect(0, 0, 4, 4);
	engine.upload('screen', white);
	const shell = engine.mesh(g);

	const eased = new Map<string, number>();
	let age = 0;

	function look(hour: number, lx: number): Look {
		// 地點都有屋簷，雨不會落到眼前
		const l = { ...lookAtHour(hour, restored), wet: 0, rain: 0, wind: 0 };
		const dim = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
		const day = 1 - l.lamps;
		// 主燈在左上方；提燈移動時影子跟著偏一點
		const sunDir: V3 = [-0.5 - lx * 0.3, 0.72, 0.8];
		if (s.outdoor)
			return {
				...l,
				// 光壓低一點，屋簷的影子才不會切過紙上的字
				sunDir: [sunDir[0], 0.34, 0.95],
				sun: dim(l.sun, 0.55 - 0.27 * day),
				ambUp: dim(l.ambUp, 1.15 - 0.6 * day),
				ambDown: dim(l.ambDown, 1.15 - 0.6 * day),
				air: 0.0005,
				shaft: 0,
				exposure: 1.05 - 0.2 * day
			};
		return {
			...l,
			sunDir,
			sun: restored ? [1.1, 0.82, 0.54] : [0.72, 0.6, 0.42],
			ambUp: restored ? [0.2, 0.17, 0.17] : [0.075, 0.115, 0.125],
			ambDown: restored ? [0.13, 0.09, 0.09] : [0.045, 0.055, 0.055],
			air: 0.0006,
			shaft: 0.003,
			exposure: restored ? 0.92 : 1.1,
			lamps: 1
		};
	}

	function frame(o: {
		t: number;
		dt: number;
		still: boolean;
		fade: number;
		hour: number;
		hover: string;
		pressed: string;
		pick: number;
		/** 滑鼠位置，-1 到 1；手上的提燈照到那裡 */
		point: [number, number];
	}): Frame {
		age += o.dt;
		const st: State = {
			...o,
			age,
			ease(key, goal, speed = 10) {
				const old = eased.get(key);
				const v =
					old === undefined || o.still
						? goal
						: old + (goal - old) * (1 - Math.exp(-o.dt * speed));
				eased.set(key, v);
				return v;
			}
		};
		const [px, py] = o.point;
		const flicker = flickers(o.t, o.still);
		const scene = look(o.hour, o.still ? 0 : px);
		// 白天的戶外有太陽，燈就不用那麼亮
		const power =
			(s.outdoor ? 0.1 + 0.9 * scene.lamps : 1) *
			(restored && (place === 'theater' || (place === 'board' && !item)) ? 0.6 : 1);
		const lights: PointLight[] = s.lights
			.filter((l) => !l.when || l.when(st))
			.map((l) => ({
				p: l.p,
				r: l.r,
				c: l.c.map((v) => v * power * flicker[l.f ?? 0]) as V3
			}));
		const flame = o.still ? 1 : 0.94 + 0.06 * Math.sin(o.t * 9) * Math.sin(o.t * 5.3);
		const lamp = (item ? 0.4 : restored ? 0.8 : 1.15) * power * flame;
		lights.unshift({
			p: [px * (W / 2) * U, -py * (H / 2) * U, 1.9],
			r: 6.5,
			c: [lamp, lamp * 0.58, lamp * 0.24]
		});
		// 內容要跟網頁對齊時鏡頭保持正面
		const flat = !!s.hole;
		const rise = flat ? 0 : 1.7;
		const drift = flat ? 0 : px * 0.9;
		const push = o.still ? 0 : 1.6 * (1 - o.fade);
		const view = H * U;
		const actors = parts.flatMap(({ mesh, m }) => {
			const at = m(st);
			return at ? [{ mesh, m: at }] : [];
		});
		return {
			look: scene,
			camera: {
				eye: [drift, rise, DIST + push],
				target: [0, 0, 0],
				fov: 2 * Math.atan(view / 2 / Math.hypot(DIST, rise)),
				near: 4,
				far: 120
			},
			time: o.still ? 0 : o.t,
			seed: 3,
			wear: restored ? 0.12 : 0.7,
			indoor: true,
			meshes: [shell],
			ground: [],
			actors,
			lights,
			sprites: [],
			flicker,
			fade: o.fade,
			focus: [0, 0, 0],
			focusR: (Math.max(W, H) * U) / 2 + 1.5
		};
	}

	return {
		hots: s.hots,
		hole: s.hole,
		frame,
		/** 布幕的進度，網頁上的照片跟著一起露出來 */
		open: (still: boolean) => curtain(age, still),
		dispose() {
			engine.free(shell);
			parts.forEach((p) => engine.free(p.mesh));
		}
	};
}
