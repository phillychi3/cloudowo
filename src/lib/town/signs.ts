import type { UV } from './gl/geo';

const SIZE = 1024;
const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif';

/** 所有招牌、海報和告示都畫在同一張貼圖上 */
export function createSigns(restored: boolean) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SIZE;
	const ctx = canvas.getContext('2d')!;
	let x = 0;
	let y = 0;
	let row = 0;

	function slot(w: number, h: number, draw: (w: number, h: number) => void): UV {
		if (x + w > SIZE) {
			x = 0;
			y += row + 2;
			row = 0;
		}
		ctx.save();
		ctx.beginPath();
		ctx.rect(x, y, w, h);
		ctx.clip();
		ctx.translate(x, y);
		draw(w, h);
		ctx.restore();
		const uv: UV = [(x + 1) / SIZE, (y + 1) / SIZE, (x + w - 1) / SIZE, (y + h - 1) / SIZE];
		x += w + 2;
		row = Math.max(row, h);
		return uv;
	}

	const text = (s: string, cx: number, cy: number, px: number, color: string, weight = 900) => {
		ctx.font = `${weight} ${px}px ${FONT}`;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = color;
		ctx.fillText(s, cx, cy);
	};

	/** 橫式招牌 */
	const board = (s: string, bg: string, fg: string, w = 256, h = 64, trim?: string) =>
		slot(w, h, () => {
			ctx.fillStyle = bg;
			ctx.fillRect(0, 0, w, h);
			if (trim) {
				ctx.strokeStyle = trim;
				ctx.lineWidth = 5;
				ctx.strokeRect(5, 5, w - 10, h - 10);
			}
			text(s, w / 2, h / 2 + 2, Math.min(h * 0.7, (w * 0.88) / s.length), fg);
		});
	/** 直式招牌 */
	const column = (s: string, bg: string, fg: string, trim?: string) => {
		const h = 56 * s.length + 16;
		return slot(64, h, () => {
			ctx.fillStyle = bg;
			ctx.fillRect(0, 0, 64, h);
			if (trim) {
				ctx.strokeStyle = trim;
				ctx.lineWidth = 4;
				ctx.strokeRect(4, 4, 56, h - 8);
			}
			[...s].forEach((c, i) => text(c, 32, 38 + i * 56, 46, fg));
		});
	};

	const poster = (bg: string, art: (w: number, h: number) => void) =>
		slot(96, 132, (w, h) => {
			ctx.fillStyle = bg;
			ctx.fillRect(0, 0, w, h);
			art(w, h);
		});

	const shops = restored
		? [
				board('雲朵豆漿', '#f4e3c0', '#b3341e', 256, 60, '#b3341e'),
				board('小鎮電器', '#1f5fa8', '#ffffff', 256, 60),
				board('晴天藥局', '#1d7a55', '#f6fff6', 256, 60),
				board('月光冰室', '#ffd9e2', '#8c2f56', 256, 60),
				board('五金百貨', '#f0b030', '#3a1a10', 256, 60)
			]
		: [
				board('雲朵豆漿', '#8d7b58', '#56241a', 256, 60, '#56241a'),
				board('小鎮電器', '#2b4a62', '#a9b5ad', 256, 60),
				board('晴天藥局', '#2a5143', '#a5b8a4', 256, 60),
				board('月光冰室', '#806a6a', '#4b2a34', 256, 60),
				board('五金百貨', '#7d6032', '#2c1a12', 256, 60)
			];
	const columns = restored
		? [
				column('麵館', '#c8321f', '#ffe9b8', '#ffe9b8'),
				column('旅社', '#123a5e', '#7fe3ff', '#7fe3ff'),
				column('牙醫', '#f3f3ea', '#15705a', '#15705a'),
				column('唱片行', '#4a1c5e', '#ff9ad0', '#ff9ad0')
			]
		: [
				column('麵館', '#5d2a20', '#ab9776', '#8d7455'),
				column('旅社', '#243845', '#7b9a9a', '#5a7475'),
				column('牙醫', '#7e8074', '#25493c', '#25493c'),
				column('唱片行', '#33253a', '#967a8a', '#6c5566')
			];

	const lines = (lx: number, ly: number, w: number, n: number, c: string) => {
		ctx.fillStyle = c;
		for (let i = 0; i < n; i++) ctx.fillRect(lx, ly + i * 9, w * (i === n - 1 ? 0.6 : 1), 3);
	};

	return {
		canvas,
		shops,
		columns,
		theater: board(
			'白雲戲院',
			restored ? '#7a1420' : '#4a1a1c',
			restored ? '#ffe6a6' : '#d9b27a',
			384,
			92,
			'#d29a4a'
		),
		theaterColumn: column('戲院', '#5e1018', '#ffd98a', '#ffd98a'),
		marquee: slot(384, 72, (w, h) => {
			ctx.fillStyle = '#f7e8c4';
			ctx.fillRect(0, 0, w, h);
			text(restored ? '今晚登台　座無虛席' : '今晚照常演出', w / 2, h / 2 + 2, 38, '#3a1512');
		}),
		power: board(
			'白雲發電站',
			restored ? '#e8edf0' : '#56625e',
			restored ? '#1a4c78' : '#e0c98a',
			320,
			64
		),
		volt: slot(72, 72, () => {
			ctx.fillStyle = '#e8b21a';
			ctx.fillRect(0, 0, 72, 72);
			ctx.fillStyle = '#18130a';
			ctx.beginPath();
			for (const [px, py] of [
				[42, 8],
				[18, 40],
				[33, 40],
				[26, 64],
				[54, 30],
				[38, 30]
			])
				ctx.lineTo(px, py);
			ctx.fill();
		}),
		onAir: board('ON AIR', '#3a0a0c', '#ff6a52', 168, 56, '#ff6a52'),
		base: board(
			'白雲小鎮',
			restored ? '#1d3148' : '#26322f',
			restored ? '#ffe9c0' : '#c9d4c4',
			256,
			64
		),
		notice: board('布告欄', restored ? '#3a5a3e' : '#2f4034', '#e6dcb8', 220, 60),
		keepOut: board('禁止進入', '#d9a21c', '#1a1206', 256, 64, '#1a1206'),
		radio: board(
			'FM 88.5',
			restored ? '#16324c' : '#22302f',
			restored ? '#8fe8ff' : '#8fc4b0',
			200,
			56
		),
		posters: [
			poster('#c9b28a', (w) => {
				ctx.fillStyle = '#a8402c';
				ctx.beginPath();
				ctx.arc(w / 2, 48, 28, 0, 7);
				ctx.fill();
				text('登台', w / 2, 102, 34, '#2a1712');
			}),
			poster('#25384e', (w) => {
				ctx.fillStyle = '#dfe9ee';
				for (const [cx, cy, r] of [
					[34, 56, 16],
					[54, 46, 21],
					[70, 58, 14]
				]) {
					ctx.beginPath();
					ctx.arc(cx, cy, r, 0, 7);
					ctx.fill();
				}
				text('白雲', w / 2, 102, 34, '#dfe9ee');
			}),
			poster('#d8d2bd', (w) => {
				text('尋人', w / 2, 24, 28, '#8c2a20');
				ctx.fillStyle = '#6a665c';
				ctx.fillRect(26, 42, 44, 40);
				lines(12, 92, 72, 4, '#5a564c');
			}),
			poster('#e4ddc4', () => lines(12, 14, 72, 12, '#5b5a55')),
			poster('#b9c4a4', (w) => {
				text('水', w / 2, 38, 44, '#2a5a6c');
				lines(12, 72, 72, 5, '#4a5648');
			}),
			poster('#c69a62', (w) => {
				text('換罐頭', w / 2, 30, 27, '#3a2010');
				lines(12, 56, 72, 7, '#5a3c22');
			})
		]
	};
}
export type Signs = ReturnType<typeof createSigns>;
