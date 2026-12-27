<script lang="ts">
	import { onMount } from 'svelte';
	import type { Npc } from '$lib/town/npcs';
	import { plate, shade, skinOf } from '$lib/town/talk/plate';
	import { startTalk, type Facts, type Outcome, type Talk } from '$lib/town/talk/talk';
	import { FONT, clip, wrap } from '$lib/town/text';
	import { viewport } from '$lib/town/town.svelte';


	let {
		npc,
		facts,
		restored,
		bright,
		speaking = $bindable(),
		onend
	}: {
		npc: Npc;
		/** 開口前要知道的事，可能還在讀 */
		facts: Promise<Facts>;
		restored: boolean;
		/** 這個時段的亮度 */
		bright: number;
		speaking: boolean;
		onend: (result?: Outcome) => void;
	} = $props();

	const SIZE = 13;
	const LEAD = 18;
	const ROWS = 3;
	/** 每秒幾個字 */
	const PACE = 26;

	let dialog: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let view = $state(viewport());
	/** 整句話，給螢幕閱讀器 */
	let text = $state('');
	let choices = $state.raw<string[]>([]);
	let sel = $state(0);
	let shown = $state(0);
	let pageAt = $state(0);
	let last = $state(false);

	const skin = $derived(skinOf(restored));
	const pen = document.createElement('canvas').getContext('2d')!;
	const setFont = (c: CanvasRenderingContext2D, size = SIZE, weight = 700) =>
		(c.font = `${weight} ${size}px ${FONT}`);

	const box = $derived.by(() => {
		const { W, H } = view;
		const w = Math.min(W - 12, 340);
		const h = ROWS * LEAD + 21;
		return { x: Math.round((W - w) / 2), y: H - h - 8, w, h };
	});
	const pages = $derived.by(() => {
		setFont(pen);
		const lines = wrap(pen, text, box.w - 26);
		return Array.from({ length: Math.ceil(lines.length / ROWS) }, (_, i) =>
			lines.slice(i * ROWS, (i + 1) * ROWS)
		);
	});
	const page = $derived(pages[Math.min(pageAt, pages.length - 1)] ?? []);
	const length = $derived(page.join('').length);
	const typing = $derived(shown < length);
	const asking = $derived(choices.length > 0 && !typing && pageAt >= pages.length - 1);


	const plates = $derived.by(() => {
		if (!asking) return [];
		const { W } = view;
		const wide = W >= 440;
		setFont(pen);
		const need = Math.max(...choices.map((c) => pen.measureText(c).width)) + 34;
		const x = wide ? Math.round(W / 2 + 66) : box.x;
		const w = Math.round(wide ? Math.min(Math.max(need, 120), W - x - 8, 230) : box.w);
		const h = 22;
		const y0 = box.y - (wide ? 16 : 14) - choices.length * (h + 3);
		return choices.map((label, i) => ({ label, x, y: y0 + i * (h + 3), w, h }));
	});

	$effect(() => {
		speaking = typing;
	});

	let talk: Talk | undefined;
	let still = false;
	let done = false;

	function end(result?: Outcome) {
		if (done) return;
		done = true;
		onend(result);
	}

	function next() {
		if (!talk) return;
		const line = talk.next();
		if (!line.text && line.end) return end(talk.result);
		text = line.text || text;
		choices = line.choices;
		last = line.end;
		sel = 0;
		pageAt = 0;
		shown = still ? Infinity : 0;
	}

	function advance() {
		if (!talk || asking) return;
		if (typing) shown = length;
		else if (pageAt < pages.length - 1) {
			pageAt++;
			shown = still ? Infinity : 0;
		} else if (last) end(talk.result);
		else next();
	}

	function choose(i: number) {
		if (!talk || !asking || i >= choices.length) return;
		talk.choose(i);
		next();
		dialog.focus({ preventScroll: true });
	}

	function onKey(e: KeyboardEvent) {
		if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
		const go = e.code === 'KeyE' || e.key === 'Enter' || e.key === ' ';
		const step =
			+(e.key === 'ArrowDown' || e.code === 'KeyS') - +(e.key === 'ArrowUp' || e.code === 'KeyW');
		if (e.key === 'Escape') {
			e.preventDefault();
			if (!e.repeat) end();
		} else if (go) {
			if (e.code !== 'KeyE' && (e.target as Element).closest?.('.leave')) return;
			e.preventDefault();
			if (e.repeat) return;
			if (asking) choose(sel);
			else advance();
		} else if (step && asking) {
			e.preventDefault();
			sel = (sel + step + choices.length) % choices.length;
		} else if (/^[1-9]$/.test(e.key) && !e.repeat) choose(+e.key - 1);
		else if (e.key === 'Tab') {
			const all = [...dialog.querySelectorAll<HTMLElement>('button')];
			const at = all.indexOf(document.activeElement as HTMLElement);
			e.preventDefault();
			all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
		}
	}

	function draw(t: number) {
		const { W, H } = view;
		if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
		const c = canvas.getContext('2d')!;
		c.clearRect(0, 0, W, H);
		c.textBaseline = 'alphabetic';
		const { x, y, w, h } = box;
		shade(c, x + 3, y + 4, w, h);
		c.drawImage(plate(skin, w, h, { bright }), x, y);


		setFont(c, 12, 900);
		const nw = Math.ceil(c.measureText(npc.name).width) + 16;
		shade(c, x + 10, y - 8, nw, 18);
		c.drawImage(plate(skin, nw, 18, { bright, light: 1, hot: true }), x + 8, y - 11);
		c.fillStyle = skin.accent;
		c.fillText(npc.name, x + 16, y + 2);

		setFont(c);
		c.fillStyle = skin.ink;
		let left = shown;
		page.forEach((line, i) => {
			c.fillText(line.slice(0, Math.max(0, left)), x + 13, y + 24 + i * LEAD);
			left -= line.length;
		});
		if (!typing && !asking && text) {
			const dy = still ? 0 : Math.floor(t * 2.5) % 2;
			c.fillStyle = skin.accent;
			for (let i = 0; i < 4; i++) c.fillRect(x + w - 18 + i, y + h - 13 + i + dy, 8 - i * 2, 1);
		}

		plates.forEach((p, i) => {
			const hot = i === sel;
			const px = p.x + (hot ? 3 : 0);
			shade(c, px + 2, p.y + 3, p.w, p.h);
			c.drawImage(plate(skin, p.w, p.h, { bright: bright * (hot ? 1 : 0.88), hot, light: 0 }), px, p.y);
			setFont(c);
			c.fillStyle = hot ? skin.accent : skin.dim;
			c.fillText(String(i + 1), px + 9, p.y + 16);
			c.fillStyle = skin.ink;
			c.fillText(clip(c, p.label, p.w - 32), px + 23, p.y + 16);
		});
	}

	onMount(() => {
		still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		dialog.focus({ preventScroll: true });
		facts
			.then((f) => startTalk(npc.id, f))
			.then((t) => {
				if (done) return;
				talk = t;
				next();
			})
			.catch((err) => {
				console.error('Talk failed:', err);
				end();
			});
		let raf = 0;
		let before = performance.now();
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			if (typing) shown += Math.min(0.1, (now - before) / 1000) * PACE;
			before = now;
			draw(now / 1000);
		};
		raf = requestAnimationFrame(loop);
		return () => {
			done = true;
			cancelAnimationFrame(raf);
			speaking = false;
		};
	});

	const css = (r: { x: number; y: number; w: number; h: number }) =>
		`left:${r.x * view.scale}px;top:${r.y * view.scale}px;width:${r.w * view.scale}px;height:${r.h * view.scale}px`;
</script>

<svelte:window onkeydown={onKey} onresize={() => (view = viewport())} />

<div
	class="talk"
	bind:this={dialog}
	role="dialog"
	aria-modal="true"
	aria-label="跟{npc.name}講話"
	tabindex="-1"
>
	<canvas
		bind:this={canvas}
		aria-hidden="true"
		style="width:{view.W * view.scale}px;height:{view.H * view.scale}px"
	></canvas>
	<p class="sr" aria-live="polite">{text}</p>
	{#if asking}
		{#each plates as p, i (i)}
			<button
				class="hit"
				style={css(p)}
				aria-label={p.label}
				onclick={() => choose(i)}
				onpointerenter={() => (sel = i)}
				onfocus={() => (sel = i)}
			></button>
		{/each}
	{:else}
		<button class="next" aria-label="繼續" onclick={advance}></button>
	{/if}
	<button class="leave" onclick={() => end()}>離開<kbd>Esc</kbd></button>
</div>

<style>
	.talk {
		position: absolute;
		inset: 0;
		outline: none;
		animation: rise 0.25s ease-out;
	}

	@keyframes rise {
		from {
			opacity: 0;
		}
	}

	canvas {
		position: absolute;
		left: 0;
		top: 0;
		image-rendering: pixelated;
		pointer-events: none;
	}

	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.hit,
	.next,
	.leave {
		touch-action: manipulation;
	}

	.hit,
	.next {
		position: absolute;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}

	.next {
		inset: 0;
		width: 100%;
	}

	.next:focus-visible {
		outline: none;
	}

	.hit:focus-visible {
		outline: 2px dashed var(--line);
		outline-offset: 2px;
	}

	.leave {
		position: absolute;
		top: 8px;
		right: 8px;
		padding: 8px 12px;
		border: 1px solid rgba(255, 255, 255, 0.25);
		background: rgba(0, 0, 0, 0.72);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.leave:hover {
		border-color: var(--line);
	}

	.leave:focus-visible {
		outline: 2px solid var(--line);
		outline-offset: 1px;
	}

	kbd {
		margin-left: 8px;
		padding: 0 5px;
		border: 1px solid currentColor;
		font: inherit;
		font-size: 11px;
	}

	@media (hover: none) {
		kbd {
			display: none;
		}

		.leave {
			min-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.talk {
			animation: none;
		}
	}
</style>
