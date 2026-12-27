<script lang="ts">
	import { onMount } from 'svelte';
	import { photos, services } from '$lib/links';
	import type { Hot, Rect } from '$lib/town/closeup';
	import type { Place } from '$lib/town/places';
	import Sheet from './Sheet.svelte';

	export type View = {
		hots: Hot[];
		hole?: Rect;
		px: number;
		item: boolean;
	};


	let {
		place,
		item,
		view,
		friends,
		pick = $bindable(),
		hover = $bindable(),
		pressed = $bindable(),
		open,
		back,
		close,
		home
	}: {
		place: Place;
		item: string | undefined;
		/** 近景還沒亮起來時是 null */
		view: View | null;
		friends: { name: string; url: string }[];
		pick: number;
		hover: string;
		pressed: string;
		open: (item: string, replace?: boolean) => void;
		back: () => void;
		close: () => void;
		home: () => void;
	} = $props();

	let dialog: HTMLDivElement;
	let loaded = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const service = $derived(services.find((s) => s.url === item && !s.newTab));
	const photo = $derived(photos[pick % photos.length]);
	const box = (r: Rect, px: number) =>
		`left:${r.x * px}px;top:${r.y * px}px;width:${r.w * px}px;height:${r.h * px}px`;

	onMount(() => {
		dialog.focus({ preventScroll: true });
		return () => clearTimeout(timer);
	});


	$effect(() => {
		void view;
		loaded = false;
		requestAnimationFrame(() => {
			if (dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
		});
	});

	function use(h: Hot) {
		if (pressed) return;
		if (h.pick !== undefined) {
			const n = place.id === 'radio' ? friends.length : photos.length;
			pick = h.pick === -1 ? (pick + n - 1) % n : h.pick === -2 ? (pick + 1) % n : h.pick;
			return;
		}
		pressed = h.id;
		timer = setTimeout(
			() => {
				pressed = '';
				if (h.item === 'home') home();
				else if (h.item) open(h.item);
			},
			h.href ? 500 : 300
		);
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && !e.isComposing) {
			e.preventDefault();
			if (!e.repeat) back();
		} else if (place.id === 'radio' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
			e.preventDefault();
			pick = (pick + (e.key === 'ArrowRight' ? 1 : friends.length - 1)) % friends.length;
		} else if (e.key === 'Tab') {
			const all = [
				...dialog.querySelectorAll<HTMLElement>('button, a[href], iframe, [tabindex="0"]')
			].filter((el) => el.offsetParent);
			const first = all[0];
			const last = all[all.length - 1];
			const at = document.activeElement;
			if (e.shiftKey ? at === first || at === dialog : at === last) {
				e.preventDefault();
				(e.shiftKey ? last : first)?.focus();
			}
		}
	}


	function pixelate(node: HTMLCanvasElement, src: string) {
		const img = new Image();
		img.onload = () => {
			const ctx = node.getContext('2d')!;
			const k = Math.min(node.width / img.width, node.height / img.height);
			const [w, h] = [img.width * k, img.height * k];
			ctx.fillStyle = '#17110f';
			ctx.fillRect(0, 0, node.width, node.height);
			ctx.imageSmoothingQuality = 'high';
			ctx.drawImage(img, (node.width - w) / 2, (node.height - h) / 2, w, h);
		};
		img.src = src;
		return { destroy: () => (img.onload = null) };
	}
</script>

<svelte:window onkeydown={onKey} />

<div
	class="inside"
	bind:this={dialog}
	role="dialog"
	aria-modal="true"
	aria-label={place.name}
	tabindex="-1"
>
	<div class="bar">
		{#if item}
			<button onclick={back}>← 回{place.name}</button>
		{/if}
		{#if service}
			<a href={service.url} target="_blank" rel="noopener">新分頁 ↗</a>
		{/if}
		<button class="street" onclick={close}>回到街上<kbd>Esc</kbd></button>
	</div>

	{#if view}
		{#if view.hole && view.item && service}
			<div class="tube" style={box(view.hole, view.px)} class:loaded>
				{#key service.url}
					<iframe
						src={service.url}
						title={service.title}
						allow="fullscreen; clipboard-write"
						onload={() => (loaded = true)}
					></iframe>
				{/key}
			</div>
			{#if !loaded}<p class="wait" role="status" style={box(view.hole, view.px)}>通電中…</p>{/if}
		{:else if view.hole && view.item && item}
			<div class="page" style={box(view.hole, view.px)}><Sheet {item} {open} /></div>
		{:else if view.hole && place.id === 'theater'}
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			{#key photo.src}
				<canvas
					class="film"
					style={box(view.hole, view.px)}
					width={view.hole.w}
					height={view.hole.h}
					role="img"
					aria-label="{photo.title}（{photo.place}）"
					use:pixelate={photo.src}
				></canvas>
			{/key}
		{/if}

		{#each view.hots as h (h.id)}
			<svelte:element
				this={h.href ? 'a' : 'button'}
				class="hot"
				style={box(h, view.px)}
				role={h.href ? 'link' : 'button'}
				aria-label={h.href === 'pick' ? `拜訪 ${friends[pick].name}（新分頁）` : h.label}
				href={h.href === 'pick' ? friends[pick].url : h.href}
				target={h.href ? '_blank' : undefined}
				rel={h.href ? 'noopener' : undefined}
				onclick={() => use(h)}
				onpointerenter={() => (hover = h.id)}
				onpointerleave={() => hover === h.id && (hover = '')}
				onfocus={() => (hover = h.id)}
				onblur={() => hover === h.id && (hover = '')}
			></svelte:element>
		{/each}
	{/if}
</div>

<style>
	.inside {
		position: absolute;
		inset: 0;
		outline: none;
	}

	.bar {
		position: absolute;
		inset: 0 0 auto;
		display: flex;
		gap: 2px;
		padding: 8px;
	}

	.bar :is(button, a) {
		padding: 8px 12px;
		border: 1px solid rgba(255, 255, 255, 0.25);
		background: rgba(0, 0, 0, 0.72);
		color: inherit;
		font: inherit;
		line-height: normal;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
	}

	.bar :is(button, a):hover {
		border-color: var(--line);
	}

	.bar .street {
		margin-left: auto;
	}

	.bar :is(button, a):focus-visible {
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

	.hot {
		touch-action: manipulation;
		position: absolute;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}

	.hot:focus {
		outline: none;
	}

	.hot:focus-visible {
		outline: 3px dashed var(--line);
		outline-offset: 2px;
	}

	.tube,
	.page,
	.film {
		position: absolute;
		mix-blend-mode: multiply;
	}

	.page {
		animation: ink 0.35s ease-out;
	}

	.film {
		image-rendering: pixelated;
		/* 布幕在畫布上，照片只露出布幕已經讓開的範圍 */
		clip-path: inset(0 calc((1 - var(--open, 1)) * 50%));
	}

	.tube {
		overflow: hidden;
		border-radius: 14px / 18px;
		opacity: 0;
	}

	.tube.loaded {
		opacity: 1;
		animation: tube 0.3s ease-out;
	}

	iframe {
		display: block;
		width: 100%;
		height: 100%;
		border: 0;
		background: #fff;
	}

	.wait {
		position: absolute;
		display: grid;
		place-items: center;
		margin: 0;
		color: #14382a;
		font-size: 16px;
	}

	@keyframes ink {
		from {
			opacity: 0;
		}
	}

	/* 映像管開機：先亮一條線再撐開 */
	@keyframes tube {
		from {
			clip-path: inset(49% 0);
		}
		to {
			clip-path: inset(0);
		}
	}

	@media (hover: none) {
		kbd {
			display: none;
		}

		.bar :is(button, a) {
			box-sizing: border-box;
			min-height: 44px;
			line-height: 26px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.page,
		.tube.loaded {
			animation: none;
		}
	}
</style>
