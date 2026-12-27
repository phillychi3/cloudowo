import type { Engine, Hero, Mesh } from './gl/engine';
import { Geo, K, mat } from './gl/geo';
import { chain, rotX, rotZ, translate, type M4, type V3 } from './gl/math';
import colorUrl from './player/color.webp';
import meta from './player/meta.json';
import normalUrl from './player/normal.webp';

/** yaw 是角度：0 正對鏡頭，正值面向右；cycle 是跨步進度，一圈為 1 */
export type Player = { x: number; vx: number; yaw: number; cycle: number; dir: 1 | -1 };

export const createPlayer = (x: number, dir: 1 | -1 = 1): Player => ({
	x,
	vx: 0,
	yaw: dir * meta.stand,
	cycle: 0,
	dir
});

/** 模型放大到約 1.55 公尺（到耳尖），跟門窗的比例才對 */
const SCALE = 1.15;
/** 走一圈和跑一圈前進幾公尺，要對上腳步才不會滑 */
const WALK_LENGTH = 1.25;
const RUN_LENGTH = 2.5;
const RUN_FROM = 2.6;
const BREATH = 3.6;

const moving = (p: Player) => Math.abs(p.vx) > 0.3;

/** 有加減速的走動；撞到邊界就停 */
export function movePlayer(
	p: Player,
	input: number,
	speed: number,
	dt: number,
	min: number,
	max: number
) {
	p.vx += (input * speed - p.vx) * (1 - Math.exp(-dt * (input ? 9 : 13)));
	if (Math.abs(p.vx) < 0.02) p.vx = 0;
	if (input) p.dir = input > 0 ? 1 : -1;
	const x = Math.min(max, Math.max(min, p.x + p.vx * dt));
	if (x !== p.x + p.vx * dt) p.vx = 0;
	const length = Math.abs(p.vx) > RUN_FROM ? RUN_LENGTH : WALK_LENGTH;
	p.cycle = moving(p) ? (p.cycle + Math.abs(x - p.x) / length) % 1 : 0;
	p.x = x;
	const yaw = p.dir * (moving(p) ? meta.side : meta.stand);
	p.yaw += (yaw - p.yaw) * (1 - Math.exp(-dt * 16));
}

const PER_SIDE = meta.walk + meta.run + meta.idle + 1;

/** 挑出這一刻要顯示哪一格；順序與 scripts/player/bake.py 相同 */
function pick(p: Player, t: number): number {
	const goal = p.dir * (moving(p) ? meta.side : meta.stand);
	if (Math.abs(p.yaw - goal) > 24) {
		const near = meta.turns.map((yaw) => Math.abs(yaw - p.yaw));
		return PER_SIDE * 2 + near.indexOf(Math.min(...near));
	}
	const side = p.dir > 0 ? 0 : PER_SIDE;
	if (moving(p))
		return Math.abs(p.vx) > RUN_FROM
			? side + meta.walk + (Math.floor(p.cycle * meta.run) % meta.run)
			: side + (Math.floor(p.cycle * meta.walk) % meta.walk);
	const idle = side + meta.walk + meta.run;
	const k = Math.floor(((t / BREATH) % 1) * meta.idle);
	// 每隔一次呼吸眨一次眼；眨眼那格的姿勢等於呼吸到一半
	if (k === meta.idle / 2 && Math.floor(t / BREATH) % 2 === 0) return idle + meta.idle;
	return idle + k;
}

const load = async (url: string) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: ${res.status}`);
	return createImageBitmap(await res.blob(), {
		premultiplyAlpha: 'none',
		colorSpaceConversion: 'none'
	});
};
let sheets: Promise<ImageBitmap[]> | undefined;

export function buildPlayer(engine: Engine) {
	const body = { ready: false, pose };
	sheets ??= Promise.all([load(colorUrl), load(normalUrl)]);
	sheets
		.then(([color, normal]) => {
			engine.upload('color', color);
			engine.upload('normal', normal);
			body.ready = true;
		})
		.catch((err) => {
			// 下次進來再試一次；沒有角色圖仍然可以逛
			sheets = undefined;
			body.ready = true;
			console.error('Player failed to load:', err);
		});

	const g = new Geo();
	const iron = mat('#38302a', K.metal);
	g.cyl(0, -0.2, 0, 0.055, 0.02, iron, 8);
	g.cyl(0, -0.18, 0, 0.043, 0.1, mat('#ffb050', K.plain, { e: 1 }), 8);
	g.cyl(0, -0.08, 0, 0.06, 0.025, iron, 8, 0.02);
	g.beam([0, -0.06, 0], [0, 0.02, 0], 0.008, iron);
	const lantern = engine.mesh(g);

	const w = (meta.w / meta.ppu) * SCALE;
	const box: Hero['box'] = [
		-w / 2,
		w / 2,
		-meta.floor * SCALE,
		(meta.h / meta.ppu - meta.floor) * SCALE
	];

	function pose(
		p: Player,
		y: number,
		z: number,
		t: number
	): { hero: Hero; actors: { mesh: Mesh; m: M4 }[]; lantern: V3 } {
		const i = pick(p, t);
		const [hx, hy, hz] = meta.hand[i];
		const lamp = chain(
			translate(p.x + hx * SCALE, y + hy * SCALE - 0.02, z + hz * SCALE),
			rotZ(-p.vx * 0.06 + Math.sin(t * 2.3) * 0.05),
			rotX(Math.sin(t * 1.7) * 0.04)
		);
		return {
			hero: {
				foot: [p.x, y, z],
				box,
				cell: [
					(i % meta.cols) / meta.cols,
					Math.floor(i / meta.cols) / meta.rows,
					1 / meta.cols,
					1 / meta.rows
				]
			},
			actors: [{ mesh: lantern, m: lamp }],
			lantern: [lamp[12], lamp[13] - 0.13, lamp[14] + 0.12]
		};
	}
	return body;
}
