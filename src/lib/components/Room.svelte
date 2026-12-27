<script lang="ts">
	import { onMount } from 'svelte';
	import { era } from '$lib/era.svelte';
	import { currentHour } from '$lib/ruins/daylight';
	import { createControls } from '$lib/town/controls';
	import { Engine } from '$lib/town/gl/engine';
	import { project, type V3 } from '$lib/town/gl/math';
	import { placeById } from '$lib/town/places';
	import { buildPlayer, createPlayer, movePlayer } from '$lib/town/player';
	import { createRoom, ROOM } from '$lib/town/room';
	import { createCabinet } from '$lib/town/arcade/cabinet';
	import SoundToggle from './SoundToggle.svelte';
	import { sound } from '$lib/town/sound.svelte';
	import { sky } from '$lib/town/sky.svelte';
	import { town, viewport } from '$lib/town/town.svelte';

	const ZOOM_MS = 2200;

	const PLAY_MS = 1000;

	let root: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let controls: ReturnType<typeof createControls> | undefined = $state.raw();

	let near = $state<'desk' | 'door' | null>(null);
	let ready = $state(false);

	let deskAt = $state({ x: 0, y: 0 });
	let doorAt = $state({ x: 0, y: 0 });
	let leaving = false;
	let zoomTo: (target: number, done?: () => void, ms?: number) => void = () => {};


	let cabinet = $state.raw<ReturnType<typeof createCabinet>>();
	let said = $state('');
	let playing = false;
	let tap = $state<HTMLButtonElement>();
	let startGame = () => {};
	let quit = () => {};

	$effect(() => {
		controls?.pause(!!cabinet);
		tap?.focus({ preventScroll: true });
	});

	const JUMP = ['Space', 'Enter', 'ArrowUp', 'KeyW', 'KeyE'];
	function onKey(e: KeyboardEvent, down: boolean) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (!cabinet) {
			if (down && !e.repeat && e.code === 'KeyG' && near === 'desk') startGame();
			return;
		}
		if (e.code === 'Escape') {
			e.preventDefault();
			if (down && !e.repeat) quit();
		} else if (JUMP.includes(e.code)) {
			if (/^(Space|Enter)$/.test(e.code) && (e.target as Element).closest?.('.sound')) return;
			e.preventDefault();
			if (!down) cabinet.release();
			else if (!e.repeat) cabinet.press();
		}
	}

	function sit() {
		if (leaving || !ready) return;
		leaving = true;
		ready = false;
		zoomTo(0, () => town.go('screen'));
	}

	function goOut() {
		if (leaving || !ready) return;
		leaving = true;
		ready = false;
		town.x = placeById('base')!.x;
		zoomTo(1, () => town.go('street'));
	}

	onMount(() => {
		let engine: Engine;
		let room: ReturnType<typeof createRoom>;
		let body: ReturnType<typeof buildPlayer>;
		try {
			engine = new Engine(canvas);
			room = createRoom(engine, era.current === 'modern', currentHour);
			body = buildPlayer(engine);
		} catch (err) {
			town.fail(err);
			return;
		}
		const unwatch = sky.watch();
		const mute = sound.watch();
		const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const inside = town.from === 'street';
		const p = createPlayer(inside ? ROOM.door : ROOM.spawn, inside ? -1 : 1);
		let W = 0;
		let H = 0;
		let zoom = inside ? 1 : 0;
		let fade = 0;
		let camX = p.x;
		let sway = 0;
		let swayGoal = 0;
		let focus = 0;
		let anim: { from: number; to: number; start: number; ms: number; done?: () => void } | null = null;

		let out = 0;

		zoomTo = (to, done, ms = ZOOM_MS) => {
			if (to === zoom) {
				out = performance.now();
				if (done) setTimeout(done, still ? 0 : 420);
			} else if (still) {
				zoom = to;
				done?.();
			} else anim = { from: zoom, to, start: performance.now(), ms, done };
		};

		startGame = () => {
			if (leaving || !ready || playing) return;
			playing = true;
			ready = false;
			near = null;
			cabinet = createCabinet({
				restored: era.current === 'modern',
				still,
				touch: window.matchMedia('(hover: none)').matches,
				best: town.best,
				onbest: (score) => {
					town.best = score;
					town.save();
				},
				onsay: (text) => (said = text)
			});
			resize();
			zoomTo(room.playAt(W, H), undefined, PLAY_MS);
		};
		quit = () => {
			if (!playing) return;
			playing = false;
			cabinet = undefined;
			said = '';
			room.refresh();
			resize();
			zoomTo(1, undefined, PLAY_MS);
			root.focus({ preventScroll: true });
		};

		function resize() {
			const v = viewport(playing);
			({ W, H } = v);
			engine.resize(W, H);
			canvas.style.width = `${W * v.scale}px`;
			canvas.style.height = `${H * v.scale}px`;
		}

		const c = createControls(() => {
			if (near === 'desk') sit();
			else if (near === 'door') goOut();
		});
		controls = c;
		resize();
		if (zoom < 1) zoomTo(1);
		root.focus({ preventScroll: true });

		let raf = 0;
		let last = performance.now();
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			if (anim) {
				const k = Math.min(1, Math.max(0, (now - anim.start) / anim.ms));
				zoom = anim.from + (anim.to - anim.from) * k;
				if (k >= 1) {
					const { done } = anim;
					anim = null;
					if (done) {
						cancelAnimationFrame(raf);
						done();
						return;
					}
				}
			}
			if (zoom >= 1 && !leaving && !playing) ready = true;
			focus = still ? +playing : focus + (+playing - focus) * (1 - Math.exp(-dt * 6));
			if (cabinet) {
				cabinet.frame(now / 1000, dt);
				room.show(cabinet.canvas);
			}
			movePlayer(p, ready ? c.input : 0, 1.75, dt, ROOM.min, ROOM.max);
			near = !ready
				? null
				: Math.abs(p.x - ROOM.door) < 0.62
					? 'door'
					: p.x > ROOM.desk[0] && p.x < ROOM.desk[1]
						? 'desk'
						: null;
			sound.update({
				layer: 'room',
				x: 0,
				hour: currentHour(),
				modern: era.current === 'modern',
				step: p.vx ? p.cycle : -1,
				speaking: false,
				away: false
			});
			camX += (p.x - camX) * (1 - Math.exp(-dt * 3));
			sway += (swayGoal - sway) * (1 - Math.exp(-dt * 3));
			fade = out ? Math.max(0, 1 - (now - out) / 380) : !inside || body.ready ? Math.min(1, fade + dt * (inside ? 2.5 : 5)) : 0;

			const t = now / 1000;
			const cam = room.camera(zoom, camX, W, H, still ? 0 : sway, focus);

			const pose = body.pose(p, 0.02, ROOM.lane, still ? 0 : t);
			const shown = zoom > 0.55 && !playing;
			const frame = room.frame({ cam, t, still, fade, hero: shown ? pose.hero : undefined, actors: shown ? pose.actors : [], lantern: shown ? pose.lantern : undefined });
			engine.render(frame);

			const vp = engine.matrix(cam);
			const at = (q: V3) => {
				const [x, y] = project(vp, q);

				const side = Math.min(78, window.innerWidth / 4);
				return { x: Math.min(window.innerWidth - side, Math.max(side, (x * 0.5 + 0.5) * canvas.clientWidth)), y: (0.5 - y * 0.5) * canvas.clientHeight };
			};
			deskAt = at([-0.55, 1.62, -1.2]);
			doorAt = at([ROOM.door, 2.42, -2]);
		};
		raf = requestAnimationFrame(loop);

		let timer: ReturnType<typeof setTimeout>;
		const onResize = () => {
			clearTimeout(timer);
			timer = setTimeout(() => {
				resize();
				if (playing) zoomTo(room.playAt(W, H), undefined, 200);
			}, 150);
		};
		const onPointer = (e: PointerEvent) => {
			if (e.pointerType === 'mouse') swayGoal = (e.clientX / window.innerWidth) * 2 - 1;
		};
		const onLost = () => town.fail(new Error('WebGL context lost'));
		window.addEventListener('resize', onResize);
		window.addEventListener('pointermove', onPointer);
		canvas.addEventListener('webglcontextlost', onLost);
		const lightTimer = setInterval(() => playing || room.refresh(), 60_000);
		const rest = () => cabinet?.pause();
		window.addEventListener('blur', rest);
		document.addEventListener('visibilitychange', rest);

		return () => {
			unwatch();
			mute();
			cancelAnimationFrame(raf);
			clearTimeout(timer);
			clearInterval(lightTimer);
			window.removeEventListener('blur', rest);
			document.removeEventListener('visibilitychange', rest);
			window.removeEventListener('resize', onResize);
			window.removeEventListener('pointermove', onPointer);
			canvas.removeEventListener('webglcontextlost', onLost);
			c.destroy();
			engine.destroy();
		};
	});
</script>

<svelte:window onkeydown={(e) => onKey(e, true)} onkeyup={(e) => onKey(e, false)} />

<div class="room" bind:this={root} tabindex="-1" role="region" aria-label="放著 CRT 的房間">
	<canvas
		bind:this={canvas}
		aria-hidden="true"
		onpointerdown={(e) => controls?.press(e)}
		onpointermove={(e) => controls?.drag(e)}
		onpointerup={() => controls?.release()}
		onpointercancel={() => controls?.release()}
	></canvas>

	{#if ready}
		<div class="desk" style:left="{deskAt.x}px" style:top="{deskAt.y}px">
			<button class="spot" class:near={near === 'desk'} onclick={() => startGame()}>
				{#if near === 'desk'}<kbd>G</kbd>{/if}玩《夜班送稿》
			</button>
			<button class="spot" class:near={near === 'desk'} onclick={sit}>
				{#if near === 'desk'}<kbd>E</kbd>{/if}坐回電腦前
			</button>
		</div>
		<button class="spot" class:near={near === 'door'} style:left="{doorAt.x}px" style:top="{doorAt.y}px" onclick={goOut}>
			{#if near === 'door'}<kbd>E</kbd>{/if}走出房間
		</button>
	{/if}

	{#if cabinet}
		<button
			class="tap"
			aria-label="起跳，按久跳得高"
			bind:this={tap}
			onpointerdown={(e) => {
				if (e.button) return;
				e.currentTarget.setPointerCapture(e.pointerId);
				cabinet?.press();
			}}
			onpointerup={() => cabinet?.release()}
			onpointercancel={() => cabinet?.release()}
			oncontextmenu={(e) => e.preventDefault()}
		></button>
		<p class="sr" aria-live="polite">{said}</p>
	{/if}
	{#if ready || cabinet}
		<div class="sound">
			<SoundToggle />
			{#if cabinet}<button class="leave" onclick={() => quit()}>離開<kbd>Esc</kbd></button>{/if}
		</div>
	{/if}
</div>

<style>
	.room {
		position: fixed;
		inset: 0;
		z-index: 10001;
		overflow: hidden;
		background: #000;
		outline: none;
		font-family: 'Noto Sans Mono', monospace;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
		animation: appear 0.25s ease-out;
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	canvas {
		position: absolute;
		left: 0;
		top: 0;
		image-rendering: pixelated;
		touch-action: none;
		cursor: default;
	}

	/* 平常只留一個淡淡的標記，走近才亮起來 */
	.spot {
		position: absolute;
		transform: translate(-50%, -100%);
		padding: 5px 12px;
		border: 1px solid rgba(255, 255, 255, 0.18);
		background: rgba(4, 8, 8, 0.6);
		color: #b9c4bf;
		font: inherit;
		font-size: 13px;
		white-space: nowrap;
		cursor: pointer;
		opacity: 0.45;
		transition: opacity 0.2s;
	}

	.spot.near,
	.spot:hover,
	.spot:focus-visible {
		opacity: 1;
		color: #fff;
		border-color: #7fcdb4;
	}

	.spot:focus-visible {
		outline: 2px solid #7fcdb4;
		outline-offset: 2px;
	}

	kbd {
		padding: 0 5px;
		margin-right: 4px;
		border: 1px solid currentColor;
		font: inherit;
		font-size: 11px;
	}

	.desk {
		position: absolute;
		transform: translate(-50%, -100%);
		display: grid;
		gap: 4px;
	}

	.desk .spot {
		position: static;
		transform: none;
	}

	.tap {
		position: absolute;
		inset: 0;
		padding: 0;
		border: 0;
		outline: none;
		background: none;
		touch-action: none;
		cursor: pointer;
	}

	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.leave {
		padding: 0 12px;
		border: 1px solid rgba(255, 255, 255, 0.25);
		background: #000;
		color: #ddd;
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}

	.leave kbd {
		margin: 0 0 0 8px;
	}

	.leave:focus-visible {
		outline: 2px solid #7fcdb4;
		outline-offset: 1px;
	}

	.sound {
		position: absolute;
		top: 8px;
		right: 8px;
		display: flex;
		gap: 2px;
		height: 36px;
	}

	@media (hover: none) {
		kbd {
			display: none;
		}

		.spot,
		.sound {
			min-height: 44px;
		}

		.spot {
			opacity: 0.85;
		}
	}
</style>
