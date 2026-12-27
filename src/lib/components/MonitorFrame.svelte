<script lang="ts">
	import { onMount } from 'svelte';
	import { era } from '$lib/era.svelte';
	import { town } from '$lib/town/town.svelte';

	const HOLD_MS = 1000;
	const HINT_MS = 120;

	let progress = $state(0);
	let hint = $state(false);
	let raf = 0;
	let hintTimer: ReturnType<typeof setTimeout> | undefined;

	function begin() {
		if (raf || town.layer !== 'screen' || era.warping) return;
		void import('./Room.svelte');
		const start = performance.now();
		const step = (now: number) => {
			const held = now - start;
			progress = held < HINT_MS ? 0 : Math.min(1, held / HOLD_MS);
			if (held >= HOLD_MS) {
				end();
				town.go('room');
				return;
			}
			raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
	}

	function end() {
		cancelAnimationFrame(raf);
		raf = 0;
		progress = 0;
	}

	function onClick(e: MouseEvent) {
		if (e.detail === 0) {
			if (!era.warping) town.go('room');
			return;
		}
		hint = true;
		clearTimeout(hintTimer);
		hintTimer = setTimeout(() => (hint = false), 2200);
	}

	onMount(() => {
		const down = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && !e.repeat && !e.isComposing) begin();
		};
		const up = (e: KeyboardEvent) => {
			if (e.key === 'Escape') end();
		};
		window.addEventListener('keydown', down);
		window.addEventListener('keyup', up);
		window.addEventListener('blur', end);
		return () => {
			end();
			clearTimeout(hintTimer);
			window.removeEventListener('keydown', down);
			window.removeEventListener('keyup', up);
			window.removeEventListener('blur', end);
		};
	});
</script>

<div class="monitor" class:modern={era.current === 'modern'} style:--p={progress}>
	<div class="glass" aria-hidden="true"></div>
	{#if progress > 0 || hint || town.notice}
		<div class="hint" role="status">{progress > 0 ? '離開螢幕…' : town.notice || '長按電源鈕離開螢幕'}</div>
	{/if}
	<div class="chin">
		<span class="brand" aria-hidden="true">WHITECLOUD</span>
		<button
			class="power"
			aria-label="電源鈕，長按離開螢幕"
			onpointerdown={(e) => e.button === 0 && begin()}
			onpointerup={end}
			onpointerleave={end}
			onpointercancel={end}
			oncontextmenu={(e) => e.preventDefault()}
			onclick={onClick}
		>

			<svg viewBox="0 0 14 14" width="14" height="14" shape-rendering="crispEdges" aria-hidden="true">
				<path
					d="M6 0h2v7H6zM3 2h2v2H3zM9 2h2v2H9zM1 4h2v6H1zM11 4h2v6h-2zM3 10h2v2H3zM9 10h2v2H9zM5 12h4v2H5z"
				/>
			</svg>
		</button>
	</div>
</div>

<style>
	.monitor {
		--shell: #1b1f1d;
		--shell-hi: #39423d;
		--shell-lo: #0a0c0b;
		--led: #00ff96;

		position: fixed;
		inset: 0;
		z-index: 9999;
		pointer-events: none;
		border: solid var(--shell);
		border-width: var(--bezel) var(--bezel) var(--bezel-bottom);
		box-shadow: inset 0 0 0 2px var(--shell-hi);
	}

	.monitor.modern {
		--shell: #2a2338;
		--shell-hi: #57486f;
		--shell-lo: #120e1c;
		--led: #ffd27a;
	}


	.glass {
		position: absolute;
		inset: 0;
		border: 3px solid var(--shell-lo);
		box-shadow:
			inset 0 0 24px rgba(0, 0, 0, 0.55),
			inset 0 0 calc(var(--p) * 45vmin) calc(var(--p) * 12vmin) #000;
	}

	.glass::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 4px;
		background: var(--led);
		transform: scaleX(var(--p));
	}

	.hint {
		position: absolute;
		left: 50%;
		bottom: 20px;
		transform: translateX(-50%);
		padding: 6px 14px;
		background: #000;
		border: 1px solid var(--led);
		color: #ddd;
		font-family: 'Noto Sans Mono', monospace;
		font-size: 13px;
		width: max-content;
		max-width: 90%;
	}

	.chin {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		height: var(--bezel-bottom);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.brand {
		color: var(--shell-hi);
		font-size: 11px;
		letter-spacing: 0.3em;
	}

	.power {
		position: absolute;
		right: 4px;
		top: 0;
		display: grid;
		place-items: center;
		width: 48px;
		height: 100%;
		min-height: 0;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		pointer-events: auto;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	.power svg {
		box-sizing: content-box;
		padding: 3px;
		fill: var(--led);
	}

	.power:hover svg,
	.power:focus-visible svg {
		outline: 1px solid var(--led);
	}

	.power:focus-visible {
		outline: none;
	}
</style>
