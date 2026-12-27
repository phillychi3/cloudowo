<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { pushState, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { era } from '$lib/era.svelte';
	import { currentHour } from '$lib/ruins/daylight';
	import { services } from '$lib/links';
	import { lookAtHour } from '$lib/town/look';
	import { NPCS, buildNpcs, type Npc } from '$lib/town/npcs';
	import { newsFacts, skyFacts, type Facts, type Outcome } from '$lib/town/talk/talk';
	import SoundToggle from './SoundToggle.svelte';
	import { sound } from '$lib/town/sound.svelte';
	import { sky } from '$lib/town/sky.svelte';
	import Talk from './Talk.svelte';
	import { listPosts, type Post } from '$lib/town/blog';
	import { createCloseup, type Closeup } from '$lib/town/closeup';
	import Inside, { type View } from './inside/Inside.svelte';
	import { createControls } from '$lib/town/controls';
	import { Engine } from '$lib/town/gl/engine';
	import { project } from '$lib/town/gl/math';
	import { EAST, PLACES, WEST, placeAt, placeById, type Place } from '$lib/town/places';
	import { buildPlayer, createPlayer, movePlayer } from '$lib/town/player';
	import { createStreet, LANE } from '$lib/town/street';
	import { town, viewport } from '$lib/town/town.svelte';

	let { friends }: { friends: { name: string; url: string }[] } = $props();

	/** 每秒幾公尺 */
	const SPEED = 4.6;
	const travelList = PLACES.filter((p) => !p.hidden);

	let root: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let controls: ReturnType<typeof createControls> | undefined = $state.raw();
	/** 提示框的畫面位置 */
	let label = $state({ x: 0, y: 0 });
	let near = $state.raw<Place | undefined>();
	/** 走近的人；比地點優先 */
	let person = $state.raw<Npc | undefined>();
	let talking = $state.raw<Npc | undefined>();
	let facts = $state.raw<Promise<Facts>>();
	let speaking = $state(false);
	let message = $state('');
	/** 網址加 ?stats 時顯示幀率和畫質，給手機測試用 */
	let stats = $state('');
	let left = false;

	/** 正在街上打開的地點；放在瀏覽紀錄裡，按上一頁就會關起來 */
	const inside = $derived(page.state.inside ? placeById(page.state.inside) : undefined);
	/** 打開面板時的紀錄長度，用來判斷嵌入的網站有沒有自己加紀錄 */
	let entries = 0;
	/** 嵌入的網站加過紀錄，這次打開期間不能再用退回的方式關 */
	let mixed = false;

	/** 近景的點擊範圍，畫面亮起來才有 */
	let view = $state.raw<View | null>(null);
	let hover = $state('');
	let pressed = $state('');
	let pick = $state(0);
	let posts = $state.raw<Post[] | null>(null);

	$effect(() => controls?.pause(!!inside || !!talking));
	async function loadPosts() {
		if (posts?.length) return posts;
		try {
			posts = await listPosts();
		} catch (err) {
			console.error('Blog failed to load:', err);
			posts = [];
		}
		return posts;
	}
	$effect(() => {
		if (inside?.id === 'board') untrack(loadPosts);
	});

	function open(item: string, replace = false) {
		if (!inside) return;
		const url = `#${inside.id}`;
		const state = { inside: inside.id, item };
		if (replace) replaceState(url, state);
		else {
			pushState(url, state);
			entries = history.length;
		}
	}

	function step(back: 'item' | 'street') {
		if (!inside) return;
		const { item } = page.state;
		mixed ||= !!item && history.length !== entries;
		if (mixed)
			replaceState(`#${inside.id}`, back === 'item' && item ? { inside: inside.id } : {});
		else history.go(item && back === 'street' ? -2 : -1);
		if (back === 'street' || !item) root.focus({ preventScroll: true });
	}

	const w = createPlayer(town.x);
	let snap = true;

	function setHash(hash: string) {
		if (location.hash === hash && history.state) return;
		try {
			replaceState(hash || location.pathname + location.search, {});
		} catch {
		}
	}

	function travel(place: Place) {
		w.x = place.x;
		w.vx = 0;
		snap = true;
		message = '';
	}


	$effect(() => {
		if (Math.abs(town.x - w.x) > 0.5) {
			w.x = town.x;
			snap = true;
		}
	});

	function leave(to: 'room' | 'screen') {
		left = true;
		town.save();
		setHash('');
		town.go(to);
	}


	async function gather(npc: Npc): Promise<Facts> {
		const hour = currentHour();
		const { visits, met, heard } = town;
		const about: Facts = {
			visits,
			met: met[npc.id] ?? 0,
			modern: era.current === 'modern',
			night: hour >= 19 || hour < 5,
			record: town.best > town.told ? town.best : 0,
			...skyFacts(sky.report)
		};
		if (npc.id === 'host') {

			const late = new Promise<Post[]>((done) => setTimeout(done, 4000, []));
			const list = await Promise.race([loadPosts(), late]);
			Object.assign(about, newsFacts(list, heard));
			if (list[0]) town.heard = list[0].url;
		}
		town.told = town.best;
		town.met = { ...met, [npc.id]: (met[npc.id] ?? 0) + 1 };
		town.save();
		return about;
	}

	function endTalk(result?: Outcome) {
		talking = undefined;
		root.focus({ preventScroll: true });
		if (!result) return;

		const board = placeById('board')!;
		travel(board);
		enter(board, posts?.[result.n - 1]?.url);
	}


	function enter(place: Place, item?: string) {
		town.x = place.x;
		town.save();

		setHash(`#${place.id}`);
		mixed = false;
		pushState(`#${place.id}`, { inside: place.id });
		if (item) pushState(`#${place.id}`, { inside: place.id, item });
		entries = history.length;
	}

	function interact() {
		if (left || talking || inside) return;
		if (person) {
			controls?.reset();
			facts = gather(person);
			talking = person;
			return;
		}
		if (!near) return;
		const { action } = near;
		controls?.reset();
		if (action.type === 'room') leave('room');
		else if (action.type === 'say') message = action.text;
		else enter(near);
	}


	function home() {
		setHash('');
		leave('screen');
	}

	onMount(() => {
		let engine: Engine;
		let street: ReturnType<typeof createStreet>;
		let body: ReturnType<typeof buildPlayer>;
		let crowd: ReturnType<typeof buildNpcs>;
		try {
			engine = new Engine(canvas);
			street = createStreet(engine, era.current === 'modern');
			body = buildPlayer(engine);
			crowd = buildNpcs(engine, era.current === 'modern');
		} catch (err) {
			left = true;
			town.fail(err);
			return;
		}
		town.arrive();
		const unwatch = sky.watch();
		const mute = sound.watch();
		const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		let W = 0;
		let H = 0;
		let camX = w.x;
		let sway = 0;
		let swayGoal = 0;
		let pointGoal = 0;
		let fade = 0;
		let zoom = 0;
		let lift = 0;
		let close = 0;
		let drawn = 0;
		let shot: { key: string; scene: Closeup; data: Post[] | null; page: number } | null = null;
		let pointY = 0;

		/** 換場景：近景或街道；只在畫面全黑時呼叫，布告欄補上文章除外 */
		function cut(key: string) {
			shot?.scene.dispose();
			shot = null;
			view = null;
			resize(!!key);
			if (!key || !inside) {
				street.restore();
				return;
			}
			const item = page.state.item;
			const px = canvas.clientWidth / W;
			const scene = createCloseup(engine, {
				place: inside.id,
				item: !!item,
				restored: era.current === 'modern',
				W,
				H,
				top: Math.ceil(52 / px),
				px,
				posts,
				page: pick,
				friends,
				title: services.find((s) => s.url === item)?.title ?? ''
			});
			shot = { key, scene, data: posts, page: pick };
		}

		function resize(close = !!shot) {
			const v = viewport(close);
			({ W, H } = v);
			engine.resize(W, H);
			canvas.style.width = `${W * v.scale}px`;
			canvas.style.height = `${H * v.scale}px`;
		}

		const c = createControls(interact);
		controls = c;
		resize();
		root.focus({ preventScroll: true });

		const watching = new URLSearchParams(location.search).has('stats');
		let frames = 0;
		let counted = performance.now();
		let raf = 0;
		let last = performance.now();
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			if (left) return;
			if (watching && (frames++, now - counted > 1000)) {
				const fps = Math.round((frames * 1000) / (now - counted));
				stats = `${fps} fps ${W}×${H} ×${engine.ss}`;
				frames = 0;
				counted = now;
			}
			sound.update({
				layer: 'street',
				x: w.x,
				hour: currentHour(),
				modern: era.current === 'modern',
				step: inside || !w.vx ? -1 : w.cycle,
				speaking: !!talking && speaking,
				away: !!inside
			});
			const item = page.state.item;
			const want = inside ? inside.id + (item ? '+' : '') : '';
			if ((shot?.key ?? '') !== want) {

				if (view) view = null;
				if (shot || zoom > 0.55) fade = still ? 0 : Math.max(0, fade - dt * 4.5);
				if (fade === 0) {
					const from = shot?.key;
					if (!from?.startsWith(want.replace('+', '')) || !want) pick = 0;
					hover = pressed = '';
					cut(want);

					zoom = want ? 0 : still ? 0 : 0.6;
				}
			} else if (shot) {

				if (shot.key === 'board' && (shot.data !== posts || shot.page !== pick)) cut(want);
				fade = still ? 1 : Math.min(1, fade + dt * 3);
				if (fade > 0.5 && !view)
					view = { hots: shot.scene.hots, hole: shot.scene.hole, px: canvas.clientWidth / W, item: !!item };
			}
			if (shot) {

				if (item && fade === 1 && now - drawn < 60) return;
				const step = Math.min(0.1, (now - drawn) / 1000);
				drawn = now;
				sway += (swayGoal - sway) * (1 - Math.exp(-step * 7));
				pointY += (pointGoal - pointY) * (1 - Math.exp(-step * 7));
				engine.render(
					shot.scene.frame({
						t: now / 1000,
						dt: step,
						still,
						fade,
						hour: currentHour(),
						hover,
						pressed,
						pick,
						point: [sway, pointY]
					})
				);
				root.style.setProperty('--open', String(shot.scene.open(still)));
				return;
			}
			drawn = now;
			if (talking) {

				const off = talking.stand - w.x;
				if (still) w.x = talking.stand;
				const go = Math.abs(off) > 0.06 && !still;
				movePlayer(w, go ? Math.sign(off) : 0, Math.min(1.8, Math.abs(off) * 5), dt, WEST, EAST);
				if (!go) w.dir = talking.at[0] > w.x ? 1 : -1;
			} else movePlayer(w, c.input, SPEED, dt, WEST, EAST);
			town.x = w.x;


			const goal = inside
				? inside.x
				: talking
					? (talking.at[0] + talking.stand) / 2
					: w.x + w.vx * 0.35;
			if (snap) fade = Math.min(fade, 0.25);
			camX = snap || still ? goal : camX + (goal - camX) * (1 - Math.exp(-dt * 3.2));
			snap = false;
			const zoomGoal = inside ? 1 : 0;
			zoom = still ? zoomGoal : zoom + (zoomGoal - zoom) * (1 - Math.exp(-dt * 5));
			const liftGoal = talking ? 1 : 0;
			if (talking) close = talking.close;
			lift = still ? liftGoal : lift + (liftGoal - lift) * (1 - Math.exp(-dt * 4));
			sway += (swayGoal - sway) * (1 - Math.exp(-dt * 3));
			if (body.ready && !(inside && zoom > 0.55)) fade = Math.min(1, fade + dt * 1.8);

			const who = NPCS.find((n) => Math.abs(n.at[0] - w.x) <= n.reach);
			if (who !== person) {
				person = who;
				message = '';
				if (who?.id === 'host') loadPosts();
			}
			const place = placeAt(w.x);
			if (place !== near) {
				near = place;
				message = '';
				if (place) {
					setHash(`#${place.id}`);
					town.save();
				}
			}

			const t = now / 1000;
			const cam = street.camera(camX, W, H, still ? 0 : sway, zoom, lift, close);
			const { hero, actors, lantern } = body.pose(w, 0.02, LANE, still ? 0 : t);
			actors.push(...crowd({ t: still ? 0 : t, x: w.x, cx: camX, talking: talking?.id, speaking }));
			engine.render(street.frame({ cam, hour: currentHour(), t, still, fade, hero, actors, lantern, x: w.x }));
			if (person || place) {
				const [x, y] = project(
					engine.matrix(cam),
					person ? [person.at[0], person.top, person.at[2]] : [w.x, 1.95, LANE]
				);
				label = { x: (x * 0.5 + 0.5) * canvas.clientWidth, y: (0.5 - y * 0.5) * canvas.clientHeight };
			}
		};
		raf = requestAnimationFrame(loop);

		let timer: ReturnType<typeof setTimeout>;
		const onResize = () => {
			clearTimeout(timer);
			timer = setTimeout(() => {
				if (shot) cut(shot.key);
				else resize();
			}, 150);
		};
		const onPointer = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse') return;
			swayGoal = (e.clientX / window.innerWidth) * 2 - 1;
			pointGoal = (e.clientY / window.innerHeight) * 2 - 1;
		};
		const onLost = () => {
			left = true;
			town.fail(new Error('WebGL context lost'));
		};
		window.addEventListener('resize', onResize);
		window.addEventListener('pointermove', onPointer);
		canvas.addEventListener('webglcontextlost', onLost);

		return () => {
			left = true;
			unwatch();
			mute();
			cancelAnimationFrame(raf);
			clearTimeout(timer);
			window.removeEventListener('resize', onResize);
			window.removeEventListener('pointermove', onPointer);
			canvas.removeEventListener('webglcontextlost', onLost);
			c.destroy();
			engine.destroy();
		};
	});
</script>

<div
	class="street"
	class:modern={era.current === 'modern'}
	bind:this={root}
	tabindex="-1"
	role="region"
	aria-label="白雲小鎮的街道"
>
	<canvas
		bind:this={canvas}
		aria-hidden="true"
		onpointerdown={(e) => controls?.press(e)}
		onpointermove={(e) => controls?.drag(e)}
		onpointerup={() => controls?.release()}
		onpointercancel={() => controls?.release()}
	></canvas>

	<nav aria-label="快速移動" inert={!!inside || !!talking}>
		<div class="places">
			{#each travelList as place, i (place.id)}
				<button class:here={near?.id === place.id} onclick={() => travel(place)}>
					<small>{String(i + 1).padStart(2, '0')}</small>
					{place.name}
				</button>
			{/each}
		</div>
		<div class="end">
			<SoundToggle />
			<button class="home" onclick={() => leave('screen')}>回到網站</button>
		</div>
	</nav>

	{#if stats}<p class="stats">{stats}</p>{/if}

	{#if sky.report && !inside && !talking}
		<p class="sky">
			台北 {sky.report.temp}°C {sky.report.label}
			<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>
		</p>
	{/if}

	{#if (person || near) && !inside && !talking}
		<div class="prompt" style:left="{label.x}px" style:top="{label.y}px">
			{#if message}
				<p role="status">{message}</p>
			{:else}
				<button onclick={interact}
					><kbd>E</kbd>{person ? `跟${person.name}講話` : near?.prompt}</button
				>
			{/if}
		</div>
	{/if}

	{#if inside}
		<Inside
			place={inside}
			item={page.state.item}
			{friends}
			{view}
			bind:pick
			bind:hover
			bind:pressed
			{open}
			back={() => step('item')}
			close={() => step('street')}
			{home}
		/>
	{:else if talking && facts}
		<Talk
			npc={talking}
			{facts}
			restored={era.current === 'modern'}
			bright={1.04 - 0.24 * lookAtHour(currentHour(), era.current === 'modern').lamps}
			bind:speaking
			onend={endTalk}
		/>
	{/if}
</div>

<style>
	.street {
		--line: #4fd8a0;

		position: fixed;
		inset: 0;
		z-index: 10001;
		overflow: hidden;
		background: #000;
		color: #ddd;
		outline: none;
		font-family: 'Noto Sans Mono', monospace;
		font-size: 13px;
		/* 長按走路時不要選到字或跳出選單 */
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
		animation: appear 0.5s ease-out;
	}

	.street.modern {
		--line: #ffd27a;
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

	nav {
		transition: opacity 0.25s;
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		display: flex;
		gap: 8px;
		padding: 8px;
	}

	.places {
		display: flex;
		gap: 2px;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}

	nav[inert] {
		opacity: 0;
	}

	button {
		flex: none;
		padding: 8px 12px;
		border: 1px solid transparent;
		background: rgba(0, 0, 0, 0.72);
		color: inherit;
		font: inherit;
		white-space: nowrap;
		cursor: pointer;
		touch-action: manipulation;
	}

	button:hover,
	button.here {
		border-color: var(--line);
	}

	button:focus-visible {
		outline: 2px solid var(--line);
		outline-offset: 1px;
	}

	small {
		color: var(--line);
		font-size: 11px;
	}

	.end {
		flex: none;
		display: flex;
		gap: 2px;
		margin-left: auto;
	}

	.home {
		background: #000;
		border-color: rgba(255, 255, 255, 0.25);
	}

	.prompt {
		position: absolute;
		transform: translate(-50%, -100%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		background: rgba(4, 8, 8, 0.78);
		border: 1px solid var(--line);
	}

	.prompt p {
		margin: 0;
		padding: 8px 14px;
		white-space: nowrap;
	}

	.prompt button {
		background: none;
		border-color: transparent;
		padding: 4px 10px;
	}

	.prompt button:hover {
		border-color: var(--line);
	}

	kbd {
		padding: 0 5px;
		margin-right: 8px;
		border: 1px solid currentColor;
		font: inherit;
		font-size: 11px;
	}

	.sky {
		position: absolute;
		top: 48px;
		right: 8px;
		margin: 0;
		padding: 3px 8px;
		background: rgba(0, 0, 0, 0.72);
		color: #c2ccc6;
		font-size: 12px;
	}

	.sky a {
		margin-left: 6px;
		color: #a0aca6;
	}

	.stats {
		position: absolute;
		top: 58px;
		left: 8px;
		z-index: 1;
		margin: 0;
		padding: 3px 8px;
		background: #000;
		color: var(--line);
		pointer-events: none;
	}

	/* 手機：按鈕放大到好按 */
	@media (hover: none) {
		kbd {
			display: none;
		}

		button {
			min-height: 44px;
		}

		.sky {
			top: 58px;
		}
	}

	/* 直拿的手機：上排是天氣、聲音和回網站，下排放得下全部地點 */
	@media (max-width: 640px) {
		nav {
			flex-direction: column-reverse;
			gap: 6px;
		}

		.places button {
			flex: 1 0 auto;
			padding: 8px 6px;
		}

		.places small {
			display: none;
		}

		.sky {
			top: 8px;
			right: auto;
			left: 8px;
			box-sizing: border-box;
			max-width: calc(100% - 150px);
			padding: 4px 8px;
			line-height: 18px;
		}

		.stats {
			top: 112px;
		}
	}
</style>
