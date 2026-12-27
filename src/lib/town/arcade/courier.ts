import { createRng } from '../rng';

/** 《夜班送稿》的規則：一個鍵在屋頂上跳，按久跳高。只有數字，畫面在 view.ts */

export const VIEW = { w: 240, h: 180 };
/** 角色在畫面上的位置 */
export const HERO_X = 58;
/** 幾個像素算一公尺 */
const METRE = 12;
/** 每隔幾公尺有一個電台 */
export const STATION = 200;

const GRAVITY = 640;
const JUMP = 200;
/** 按住時重力變小，最多撐這麼久 */
const FLOAT = 250;
const HOLD = 0.24;
const START = 92;
const TOP = 196;
/** 離開屋簷後、落地前多早按都算 */
const COYOTE = 0.08;
const BUFFER = 0.12;

export type Roof = {
	x: number;
	w: number;
	y: number;
	seed: number;
	/** 屋頂上會絆倒人的冷氣和水塔：離屋頂左邊多遠、寬、高 */
	blocks: { x: number; w: number; h: number; hit: boolean }[];
	station: number;
};
export type Paper = { x: number; y: number; got: boolean };
export type Happening = 'jump' | 'land' | 'paper' | 'trip' | 'station' | 'fall';

export type Run = ReturnType<typeof createRun>;

export function createRun(seed: number) {
	const r = createRng(seed);
	const s = {
		x: 0,
		y: 118,
		vy: 0,
		speed: START,
		/** 跑步循環 0 到 1 */
		cycle: 0,
		grounded: true,
		tripped: 0,
		dead: false,
		papers: 0,
		stations: 0,
		time: 0,
		roofs: [] as Roof[],
		sheets: [] as Paper[],
		get metres() {
			return Math.floor(s.x / METRE);
		}
	};
	let held = false;
	let hold = 0;
	let since = 0;
	let asked = 9;
	let happened: Happening[] = [];

	s.roofs.push({ x: -120, w: 420, y: 118, seed: r.f(), blocks: [], station: 0 });

	function grow() {
		const last = s.roofs[s.roofs.length - 1];
		const from = last.x + last.w;
		// 照跑到那裡時的速度決定跳多遠，永遠留有餘裕
		const pace = speedAt(from);
		const hard = Math.min(1, from / (METRE * 900));
		const y = Math.max(92, Math.min(146, last.y + r.f(-20 - 4 * hard, 26)));
		const rise = Math.max(0, last.y - y);
		const gap = pace * (r.f(0.26, 0.36) + 0.12 * hard - rise * 0.004);
		const w = pace * r.f(1.25, 2.3) + 40;
		const roof: Roof = { x: from + gap, w, y, seed: r.f(), blocks: [], station: 0 };
		const n = Math.floor((from + gap + w) / (METRE * STATION));
		if (n > Math.floor(from / (METRE * STATION))) {
			// 電台所在的屋頂又長又平，讓人喘口氣
			roof.w = Math.max(w, 260);
			roof.station = n;
		} else if (from > METRE * 90 && w > pace * 1.35 && r.p(0.3 + 0.35 * hard))
			roof.blocks.push({
				x: w * r.f(0.48, 0.6),
				w: r.pick([12, 16, 20]),
				h: r.pick([9, 12, 15]),
				hit: false
			});
		s.roofs.push(roof);

		// 稿紙排成跳躍的弧線，跟著跳就吃得到
		if (r.p(0.62)) {
			const count = 4 + Math.floor(hard * 2);
			for (let i = 0; i < count; i++) {
				const t = i / (count - 1);
				s.sheets.push({
					x: from - 8 + (gap + 16) * t,
					y: last.y + (y - last.y) * t - 24 - Math.sin(Math.PI * t) * 26,
					got: false
				});
			}
		} else if (roof.blocks.length) {
			const b = roof.blocks[0];
			for (let i = -1; i < 2; i++)
				s.sheets.push({
					x: roof.x + b.x + b.w / 2 + i * 13,
					y: y - b.h - 26 + Math.abs(i) * 5,
					got: false
				});
		}
	}

	function step(dt: number) {
		if (s.dead) return;
		s.time += dt;
		asked += dt;
		since = s.grounded ? 0 : since + dt;
		s.tripped = Math.max(0, s.tripped - dt);
		const goal = speedAt(s.x) * (s.tripped ? 0.62 : 1);
		s.speed += (goal - s.speed) * (1 - Math.exp(-dt * (s.tripped ? 9 : 1.6)));
		while (s.roofs[s.roofs.length - 1].x < s.x + VIEW.w * 1.6) grow();
		while (s.roofs[1].x < s.x - HERO_X - 40) s.roofs.shift();
		while (s.sheets[0]?.x < s.x - HERO_X - 20) s.sheets.shift();

		if (asked < BUFFER && (s.grounded || since < COYOTE) && s.vy >= 0) {
			s.vy = -JUMP;
			s.grounded = false;
			since = COYOTE;
			asked = 9;
			hold = HOLD;
			happened.push('jump');
		}
		const floating = held && hold > 0 && s.vy < 0;
		if (floating) hold -= dt;
		const before = s.y;
		s.vy += (floating ? FLOAT : GRAVITY) * dt;
		if (!s.grounded) s.y += s.vy * dt;
		s.x += s.speed * dt;
		s.cycle = (s.cycle + (s.speed * dt) / 46) % 1;

		const roof = s.roofs.find((o) => s.x + 4 > o.x && s.x - 5 < o.x + o.w);
		const level = roof?.y ?? 999;
		if (roof && before <= level + 5 && s.y >= level && s.vy >= 0) {
			if (!s.grounded) happened.push('land');
			s.y = level;
			s.vy = 0;
			s.grounded = true;
			hold = 0;
			if (roof.station > s.stations) {
				s.stations = roof.station;
				happened.push('station');
			}
		} else if (s.grounded) {
			s.grounded = false;
			s.vy = 0;
		}
		// 撞上牆面就只能往下掉
		if (roof && s.y > level + 5) s.speed = Math.min(s.speed, 6);
		for (const o of s.roofs)
			for (const b of o.blocks) {
				const left = o.x + b.x;
				if (b.hit || s.x + 5 < left || s.x - 4 > left + b.w || s.y < o.y - b.h + 3)
					continue;
				b.hit = true;
				s.tripped = 0.7;
				happened.push('trip');
			}
		for (const p of s.sheets)
			if (!p.got && Math.abs(p.x - s.x) < 12 && p.y > s.y - 36 && p.y < s.y + 5) {
				p.got = true;
				s.papers++;
				happened.push('paper');
			}
		if (s.y > VIEW.h + 40) {
			s.dead = true;
			happened.push('fall');
		}
	}

	let rest = 0;
	return {
		s,
		press() {
			held = true;
			asked = 0;
		},
		release() {
			held = false;
		},
		/** 用固定的小步前進，幀率不同也一樣難；回傳這段時間發生的事 */
		advance(dt: number): Happening[] {
			rest = Math.min(rest + dt, 0.1);
			for (; rest >= STEP; rest -= STEP) step(STEP);
			const out = happened;
			happened = [];
			return out;
		}
	};
}
export const STEP = 1 / 120;

const speedAt = (x: number) => START + (TOP - START) * (1 - Math.exp(-Math.max(0, x) / 11000));

/** 送到幾公尺加上撿到的稿紙，一張抵 3 公尺 */
export const scoreOf = (s: Run['s']) => s.metres + s.papers * 3;
