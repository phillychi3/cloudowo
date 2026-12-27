/** 左右移動的輸入：鍵盤 ← → / A D，或按住畫面左右半邊 */
export function createControls(onInteract: () => void) {
	const keys = new Set<string>();
	let touch = 0;
	let paused = false;

	const LEFT = ['ArrowLeft', 'KeyA'];
	const RIGHT = ['ArrowRight', 'KeyD'];

	const down = (e: KeyboardEvent) => {
		if (paused || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
		if (LEFT.includes(e.code) || RIGHT.includes(e.code)) {
			keys.add(e.code);
			e.preventDefault();
		} else if (!e.repeat && (e.code === 'KeyE' || e.key === 'Enter')) {
			// 焦點在按鈕或連結上時，Enter 交給它自己處理
			if (e.key === 'Enter' && (e.target as Element).closest?.('a,button')) return;
			e.preventDefault();
			onInteract();
		}
	};
	const up = (e: KeyboardEvent) => keys.delete(e.code);
	const reset = () => {
		keys.clear();
		touch = 0;
	};

	window.addEventListener('keydown', down);
	window.addEventListener('keyup', up);
	window.addEventListener('blur', reset);

	return {
		get input() {
			const k = +RIGHT.some((c) => keys.has(c)) - +LEFT.some((c) => keys.has(c));
			return k || touch;
		},
		press(e: PointerEvent) {
			if (e.button !== 0) return;
			(e.currentTarget as Element).setPointerCapture(e.pointerId);
			touch = e.clientX < window.innerWidth / 2 ? -1 : 1;
		},
		drag(e: PointerEvent) {
			if (touch) touch = e.clientX < window.innerWidth / 2 ? -1 : 1;
		},
		release() {
			touch = 0;
		},
		reset,
		/** 打開面板時停用，方向鍵和 Enter 才能拿來捲動和點選 */
		pause(on: boolean) {
			paused = on;
			reset();
		},
		destroy() {
			window.removeEventListener('keydown', down);
			window.removeEventListener('keyup', up);
			window.removeEventListener('blur', reset);
		}
	};
}
