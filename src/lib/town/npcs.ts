import type { Engine, Frame, Mesh } from './gl/engine';
import { Geo, K, mat, tint, type Mat } from './gl/geo';
import { chain, rotX, rotY, rotZ, scale, translate, type M4, type V3 } from './gl/math';
import { M } from './kit';

export type NpcId = 'host';
export type Npc = {
	id: NpcId;
	name: string;
	/** 腳底的世界座標 */
	at: V3;
	/** 提示框的高度 */
	top: number;
	reach: number;
	/** 講話時訪客站的位置 */
	stand: number;
	/** 講話時鏡頭推多近，0 到 1 */
	close: number;
};

export const NPCS: Npc[] = [
	// 在據點一樓的播音間裡，手肘靠著窗台
	{
		id: 'host',
		name: '電台主持人',
		at: [3.5, 0.1, -5.62],
		top: 2.55,
		reach: 1.4,
		stand: 2.45,
		close: 0.52
	}
];

/** 有皺褶的布：rings 由下往上是 [半徑, 高度]，越往下褶子越深 */
function drape(
	g: Geo,
	rings: [number, number][],
	mats: Mat[],
	o: { segs?: number; folds?: number; depth?: number; hem?: number; sz?: number } = {}
) {
	const { segs = 20, folds = 7, depth = 0.1, hem = 0, sz = 0.8 } = o;
	const at = (i: number, j: number): V3 => {
		const a = (i / segs) * Math.PI * 2;
		const [r, y] = rings[j];
		const k = 1 - j / (rings.length - 1);
		const rr = r * (1 + depth * k * Math.cos(a * folds));
		// 下襬長短不齊
		const rag = j ? 0 : hem * Math.sin((i % segs) * 2.4) * Math.cos((i % segs) * 1.3);
		return [Math.sin(a) * rr, y + rag, Math.cos(a) * rr * sz];
	};
	for (let i = 0; i < segs; i++)
		for (let j = 0; j + 1 < rings.length; j++)
			g.quad(
				at(i, j),
				at(i + 1, j),
				at(i + 1, j + 1),
				at(i, j + 1),
				mats[(i * 7 + j * 3) % mats.length]
			);
}

/** 朝向正面的圓片 */
const disc = (g: Geo, x: number, y: number, z: number, r: number, h: number, m: Mat, r1 = r) =>
	g.at(chain(translate(x, y, z), rotX(Math.PI / 2)), () => g.cyl(0, 0, 0, r, h, m, 12, r1));

type Pose = {
	t: number;
	/** 訪客相對於這個角色的 x */
	dx: number;
	speaking: boolean;
	talking: boolean;
};
type Part = { mesh: Mesh; m: (p: Pose) => M4 | null };

/** 電台主持人：頭是一台戴著耳機的映像管，螢幕就是臉 */
function host(part: (draw: (g: Geo) => void, m: Part['m']) => void, restored: boolean) {
	const coat = mat(restored ? '#3f6f8f' : '#5a4a5e', K.cloth);
	const shirt = mat('#d9cdb0', K.cloth);
	const case_ = mat(restored ? '#e2d3b0' : '#b3a68a', K.metal, { g: 0.3 });
	const red = mat('#cf3f30', K.plain, { g: 0.6 });
	const glow = mat(restored ? '#ffc05a' : '#7dffc6', K.plain, { e: 0.75, f: 3 });
	const glove = mat('#e8dcc0', K.cloth);

	part(
		(g) => {
			drape(
				g,
				[
					[0.27, 0.7],
					[0.27, 1.05],
					[0.285, 1.26],
					[0.2, 1.41],
					[0.1, 1.46]
				],
				[coat, tint(coat, 0.9)],
				{ segs: 16, folds: 4, depth: 0.04, sz: 0.62 }
			);
			g.quad(
				[-0.075, 1.0, 0.185],
				[0.075, 1.0, 0.185],
				[0.1, 1.41, 0.13],
				[-0.1, 1.41, 0.13],
				shirt
			);
			for (const s of [-1, 1]) {
				g.beam([s * 0.1, 1.42, 0.13], [s * 0.05, 1.08, 0.2], 0.035, tint(coat, 1.3));
				g.beam([s * 0.27, 1.3, 0.02], [s * 0.36, 1.06, 0.2], 0.07, coat);
			}
			// 領結
			g.box(0, 1.33, 0.18, 0.05, 0.055, 0.05, red);
			for (const s of [-1, 1]) g.box(s * 0.065, 1.315, 0.17, 0.07, 0.085, 0.04, red);
		},
		(p) => scale(1, 1 + Math.sin(p.t * 1.9) * 0.006, 1)
	);
	// 右手扶著麥克風架，左手講話時會比劃
	for (const s of [-1, 1])
		part(
			(g) => {
				g.beam([0, 0, 0], [-s * 0.17, 0.04, 0.26], 0.062, coat);
				g.beam([-s * 0.15, 0.035, 0.23], [-s * 0.18, 0.042, 0.28], 0.07, shirt);
				g.ball(-s * 0.2, 0.05, 0.33, 0.066, glove, { segs: 8 });
				g.beam([-s * 0.2, 0.06, 0.34], [-s * 0.25, 0.08, 0.4], 0.025, glove);
			},
			(p) =>
				chain(
					translate(s * 0.36, 1.06, 0.2),
					rotX(s < 0 && p.speaking ? -0.45 - Math.abs(Math.sin(p.t * 3.1)) * 0.45 : 0)
				)
		);

	const head = (p: Pose) =>
		chain(
			translate(0, 1.46, 0.02),
			rotY(Math.max(-0.5, Math.min(0.5, Math.atan2(p.dx, 5.6) * (p.talking ? 1.3 : 0.8)))),
			// 沒人講話時跟著音樂點頭
			rotX(p.speaking ? Math.sin(p.t * 8) * 0.03 : Math.max(0, Math.sin(p.t * 4.4)) * 0.05),
			rotZ(Math.sin(p.t * (p.speaking ? 3.7 : 2.2)) * 0.045)
		);
	part((g) => {
		g.cyl(0, -0.06, 0, 0.055, 0.12, M.steel, 8);
		g.box(0, 0.05, -0.02, 0.5, 0.4, 0.3, case_);
		g.box(0, 0.09, -0.22, 0.38, 0.3, 0.16, tint(case_, 0.75));
		// 螢幕框和微微發亮的玻璃
		g.box(0, 0.085, 0.125, 0.45, 0.33, 0.02, tint(case_, 0.6));
		g.box(
			-0.025,
			0.105,
			0.135,
			0.355,
			0.285,
			0.02,
			mat(restored ? '#2a1a0a' : '#08251b', K.glass, { g: 1, e: 0.1 })
		);
		for (const y of [0.31, 0.23]) disc(g, 0.19, y, 0.135, 0.022, 0.025, M.steel);
		for (let i = 0; i < 4; i++)
			g.box(0.19, 0.11 + i * 0.022, 0.137, 0.035, 0.009, 0.006, M.black);
		// 天線
		for (const s of [-1, 1]) {
			g.beam([s * 0.03, 0.45, -0.05], [s * 0.2, 0.74, -0.1], 0.009, M.steel);
			g.ball(s * 0.2, 0.74, -0.1, 0.022, red, { segs: 6 });
		}
		// 耳機
		for (let i = 0; i < 10; i++) {
			const p = (k: number): V3 => {
				const a = (k / 10 - 0.5) * Math.PI;
				return [Math.sin(a) * 0.29, 0.24 + Math.cos(a) * 0.255, 0];
			};
			g.beam(p(i), p(i + 1), 0.022, red);
		}
		for (const s of [-1, 1])
			g.at(chain(translate(s * 0.255, 0.24, 0), rotZ((-s * Math.PI) / 2)), () => {
				g.cyl(0, 0, 0, 0.105, 0.05, M.rubber, 12);
				g.cyl(0, 0.05, 0, 0.09, 0.04, red, 12, 0.07);
			});
	}, head);

	// 臉：眼睛會眨，嘴巴是聲波
	const face = translate(-0.025, 0.245, 0.158);
	const blink = (p: Pose) => (p.t * 0.37) % 1 < 0.035 || (p.t * 0.37 + 0.5) % 1.7 < 0.03;
	part(
		(g) => {
			for (const s of [-1, 1]) g.box(s * 0.075, 0, 0, 0.045, 0.085, 0.006, glow);
		},
		(p) => (blink(p) ? null : chain(head(p), face))
	);
	part(
		(g) => {
			for (const s of [-1, 1]) g.box(s * 0.075, 0.025, 0, 0.065, 0.02, 0.006, glow);
		},
		(p) => (blink(p) ? chain(head(p), face) : null)
	);
	for (let i = 0; i < 7; i++)
		part(
			(g) => g.box((i - 3) * 0.032, -0.5, 0, 0.022, 1, 0.006, glow),
			(p) =>
				chain(
					head(p),
					face,
					translate(0, -0.07, 0),
					scale(
						1,
						p.speaking
							? 0.02 +
									0.075 *
										Math.abs(Math.sin(p.t * (11 + i * 2.3) + i * 1.9)) *
										(1 - Math.abs(i - 3) * 0.2)
							: // 沒說話時嘴角微微上揚
								0.02,
						1
					),
					translate(0, p.speaking ? 0 : Math.abs(i - 3) ** 2 * 0.12, 0)
				)
		);
}

const BUILD = { host };

export function buildNpcs(engine: Engine, restored: boolean) {
	const crowd = NPCS.map((npc) => {
		const parts: Part[] = [];
		BUILD[npc.id]((draw, m) => {
			const g = new Geo();
			draw(g);
			parts.push({ mesh: engine.mesh(g), m });
		}, restored);
		return { npc, parts };
	});
	/** t 固定時整個人靜止（減少動態） */
	return (o: {
		t: number;
		x: number;
		cx: number;
		talking?: NpcId;
		speaking: boolean;
	}): Frame['actors'] =>
		crowd.flatMap(({ npc, parts }, i) => {
			if (Math.abs(npc.at[0] - o.cx) > 24) return [];
			const talking = o.talking === npc.id;
			const dx = o.x - npc.at[0];
			const pose: Pose = {
				t: o.t + i * 3.7,
				// 訪客走遠就不再盯著看
				dx: Math.abs(dx) < 7 ? dx : Math.sign(dx) * Math.max(0, 14 - Math.abs(dx)) * 0.5,
				talking,
				speaking: talking && o.speaking && o.t > 0
			};
			const at = translate(...npc.at);
			return parts.flatMap(({ mesh, m }) => {
				const local = m(pose);
				return local ? [{ mesh, m: chain(at, local) }] : [];
			});
		});
}
