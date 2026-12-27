import type { NpcId } from './npcs';
import { EAST, WEST, placeById } from './places';

export type Layer = 'screen' | 'room' | 'street';

const KEY = 'cloudowo:town';
/** 隔這麼久再出門才算另一次來訪 */
const VISIT_GAP = 30 * 60_000;

class Town {
	layer = $state<Layer>('screen');
	/** 從哪一層進到現在這層，決定房間裡站的位置 */
	from: Layer = 'screen';
	/** 角色在街上的位置 */
	x = $state(placeById('base')!.x);

	/** 要在螢幕上告訴訪客的事，例如瀏覽器不支援 */
	notice = $state('');

	/** 街上的人記得的事：來過幾次、跟誰講過幾次話、聽過的最新文章 */
	visits = 0;
	met: Partial<Record<NpcId, number>> = {};
	heard = '';
	/** 遊戲機的最高分，和電台主持人聊過的那次 */
	best = 0;
	told = 0;
	private seen = 0;

	/** 首頁掛載時呼叫，回傳清理函式 */
	start() {
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
			if (Number.isFinite(saved.x)) this.x = Math.min(EAST, Math.max(WEST, saved.x));
			if (Number.isFinite(saved.visits)) this.visits = saved.visits;
			if (Number.isFinite(saved.seen)) this.seen = saved.seen;
			if (Number.isFinite(saved.best)) this.best = saved.best;
			if (Number.isFinite(saved.told)) this.told = saved.told;
			if (typeof saved.heard === 'string') this.heard = saved.heard;
			if (saved.met && typeof saved.met === 'object')
				if (Number.isFinite(saved.met.host)) this.met.host = saved.met.host;
		} catch {
			/* 讀不到就從據點開始 */
		}
		const fromHash = () => {
			const place = placeById(location.hash.slice(1));
			if (!place) return false;
			this.x = place.x;
			this.go('street');
			return true;
		};
		if (!fromHash()) this.go('screen');
		window.addEventListener('hashchange', fromHash);
		return () => {
			window.removeEventListener('hashchange', fromHash);
			delete document.documentElement.dataset.layer;
			this.layer = 'screen';
		};
	}

	go(layer: Layer) {
		this.from = this.layer;
		this.layer = layer;
		const { dataset } = document.documentElement;
		if (layer === 'screen') delete dataset.layer;
		else dataset.layer = layer;
	}

	/** 房間或街道畫不出來時退回網站，不能把人困在黑畫面 */
	fail(err: unknown) {
		console.error('Town failed:', err);
		this.notice = '這個瀏覽器畫不出外面的世界（需要 WebGL2）';
		setTimeout(() => (this.notice = ''), 5000);
		this.go('screen');
	}

	/** 走到街上時呼叫 */
	arrive() {
		if (!this.visits || Date.now() - this.seen > VISIT_GAP) this.visits++;
		this.seen = Date.now();
		this.save();
	}

	save() {
		try {
			const { visits, met, heard, seen, best, told } = this;
			const x = Math.round(this.x * 10) / 10;
			localStorage.setItem(KEY, JSON.stringify({ x, visits, met, heard, seen, best, told }));
		} catch {
			/* 存不了就只在這次瀏覽有效 */
		}
	}
}

export const town = new Town();

/** 低解析度畫布的大小：高約 300 像素（直式約 430），再用整數倍放大 */
export function viewport(close = false) {
	const vw = window.innerWidth;
	const vh = window.innerHeight;
	const dpr = window.devicePixelRatio || 1;
	let scale = Math.max(2, Math.round(vh / (vw < vh ? 430 : 300)));
	// 橫拿的手機很矮，像素要更小才放得下對話的選項
	if (dpr >= 2 && vh < 560 && vw > vh) scale = Math.max(1, Math.round((vh / 300) * dpr) / dpr);
	// 近景要看得清楚印在東西上的字，大螢幕的像素小一級；手機以實體像素為單位
	if (close && dpr >= 2) scale = Math.max(2, Math.floor(scale * 0.75 * dpr)) / dpr;
	else if (close && scale > 3) scale -= 1;
	return { scale, W: Math.ceil(vw / scale), H: Math.ceil(vh / scale) };
}
