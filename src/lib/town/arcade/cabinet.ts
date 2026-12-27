import { sound } from '../sound.svelte';
import { createRun, scoreOf } from './courier';
import { createView, type Mode } from './view';

/** 房間 CRT 上的遊戲機：接按鍵、管流程，每一格把畫面畫好 */
export function createCabinet(o: {
	restored: boolean;
	still: boolean;
	touch: boolean;
	best: number;
	onbest: (score: number) => void;
	/** 念給螢幕閱讀器聽 */
	onsay: (text: string) => void;
}) {
	const view = createView(o.restored);
	let mode: Mode = 'title';
	let run = createRun(Date.now() % 1e6);
	let { best } = o;
	let record = false;
	let changed = 0;
	let now = 0;

	const go = (next: Mode) => {
		mode = next;
		changed = now;
	};

	return {
		canvas: view.canvas,
		press() {
			if (mode === 'run') run.press();
			else if (mode === 'paused') go('run');
			else if (mode === 'title') {
				go('run');
				o.onsay('出發');
			} else if (now - changed > 0.7) {
				// 剛掉下去時還在按，等一下才接受重來
				run = createRun(Date.now() % 1e6);
				go('run');
				o.onsay('出發');
			}
		},
		release: () => run.release(),
		pause() {
			run.release();
			if (mode === 'run') go('paused');
		},
		frame(t: number, dt: number) {
			now = t;
			if (mode === 'run')
				for (const what of run.advance(dt)) {
					sound.play(what);
					if (what === 'land') view.puff(run, 5, 2, 40);
					else if (what === 'trip') view.puff(run, 9, 4, 120);
					else if (what === 'station') {
						view.say(`第 ${run.s.stations} 站，收到稿子！`, t + 2.2);
						o.onsay(`送到第 ${run.s.stations} 站`);
					} else if (what === 'fall') {
						const score = scoreOf(run.s);
						record = score > best;
						if (record) o.onbest((best = score));
						go('over');
						o.onsay(
							`稿子掉下去了。${run.s.metres} 公尺，稿紙 ${run.s.papers} 份，共 ${score} 分${record ? '，新紀錄' : ''}`
						);
					}
				}
			view.draw({ mode, run, t, dt, best, record, still: o.still, touch: o.touch });
		}
	};
}
