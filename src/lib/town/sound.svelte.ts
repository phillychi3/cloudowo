import type { Happening } from './arcade/courier';
import { boltTime, sky } from './sky.svelte';

/** 環境音：全部即時合成，不載入音檔。預設靜音，打開後會記住 */

const KEY = 'cloudowo:sound';

export type Scene = {
	layer: 'street' | 'room';
	/** 聽的人在街上的位置 */
	x: number;
	hour: number;
	modern: boolean;
	/** 走路循環 0 到 1，站著是 -1；一個循環踩兩步 */
	step: number;
	/** 主持人正在說話 */
	speaking: boolean;
	/** 打開了某個地點，街上的聲音退遠 */
	away: boolean;
};

type Rig = ReturnType<typeof createRig>;

class Sound {
	on = $state(false);
	private rig: Rig | null = null;
	private users = 0;
	private rest: ReturnType<typeof setTimeout> | undefined;

	/** 進到街上或房間時呼叫，回傳清理函式 */
	watch() {
		this.users++;
		try {
			this.on = localStorage.getItem(KEY) === 'on';
		} catch {
			/* 讀不到就維持靜音 */
		}
		this.sync();
		const key = (e: KeyboardEvent) => {
			if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
				this.toggle();
			else this.sync();
		};
		// 瀏覽器規定要先有操作才能出聲；手機來電或鎖屏後也靠這裡接回來
		const sync = () => this.sync();
		window.addEventListener('keydown', key);
		window.addEventListener('pointerup', sync);
		document.addEventListener('visibilitychange', sync);
		return () => {
			this.users--;
			window.removeEventListener('keydown', key);
			window.removeEventListener('pointerup', sync);
			document.removeEventListener('visibilitychange', sync);
			this.sync();
		};
	}

	toggle() {
		this.on = !this.on;
		try {
			localStorage.setItem(KEY, this.on ? 'on' : 'off');
		} catch {
			/* 存不了就只在這次有效 */
		}
		this.sync();
	}

	private sync() {
		const want = this.on && this.users > 0 && !document.hidden;
		if (want && !this.rig) {
			try {
				this.rig = createRig(new AudioContext());
			} catch (err) {
				console.error('Sound failed:', err);
				this.on = false;
				return;
			}
		}
		const { rig } = this;
		if (!rig) return;
		clearTimeout(this.rest);
		rig.fade(want);
		if (want) {
			if (rig.ctx.state !== 'running') rig.ctx.resume().catch(() => {});
		} else this.rest = setTimeout(() => rig.ctx.suspend().catch(() => {}), 450);
	}

	/** 遊戲機的音效 */
	play(what: Happening) {
		if (this.on && this.rig?.ctx.state === 'running') this.rig.play(what);
	}

	/** 每一格呼叫 */
	update(scene: Scene) {
		if (this.on && this.rig?.ctx.state === 'running') this.rig.update(scene);
	}
}

export const sound = new Sound();

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

function createRig(ctx: AudioContext) {
	const out = ctx.createGain();
	out.gain.value = 0;
	const limit = ctx.createDynamicsCompressor();
	limit.threshold.value = -14;
	limit.ratio.value = 6;
	out.connect(limit).connect(ctx.destination);

	const gain = (to: AudioNode, value = 0) => {
		const g = ctx.createGain();
		g.gain.value = value;
		g.connect(to);
		return g;
	};
	const filter = (to: AudioNode, type: BiquadFilterType, f: number, q = 0.7) => {
		const n = ctx.createBiquadFilter();
		n.type = type;
		n.frequency.value = f;
		n.Q.value = q;
		n.connect(to);
		return n;
	};
	/** 平滑地把參數推過去，不會有喀聲 */
	const ease = (p: AudioParam, v: number, s = 0.25) => p.setTargetAtTime(v, ctx.currentTime, s);

	// 白噪音和低沉的棕噪音，雨、風、腳步、雷都從這裡來
	const noise = (brown: boolean) => {
		const n = ctx.sampleRate * 4;
		const buf = ctx.createBuffer(1, n, ctx.sampleRate);
		const d = buf.getChannelData(0);
		let v = 0;
		for (let i = 0; i < n; i++) {
			const w = Math.random() * 2 - 1;
			d[i] = brown ? (v = (v + 0.02 * w) / 1.02) * 3.2 : w;
		}
		// 頭尾交疊，循環時聽不出接縫
		const m = Math.floor(ctx.sampleRate * 0.1);
		for (let i = 0; i < m; i++) d[i] = d[i] * (i / m) + d[n - m + i] * (1 - i / m);
		return { buf, end: (n - m) / ctx.sampleRate };
	};
	const white = noise(false);
	const brown = noise(true);
	const loop = (src: typeof white, to: AudioNode) => {
		const s = ctx.createBufferSource();
		s.buffer = src.buf;
		s.loop = true;
		s.loopEnd = src.end;
		s.connect(to);
		s.start(0, Math.random() * 3);
	};
	const burst = (
		src: typeof white,
		to: AudioNode,
		t: number,
		peak: number,
		up: number,
		down: number
	) => {
		const g = gain(to);
		g.gain.setValueAtTime(0, t);
		g.gain.linearRampToValueAtTime(peak, t + up);
		g.gain.exponentialRampToValueAtTime(0.0001, t + up + down);
		const s = ctx.createBufferSource();
		s.buffer = src.buf;
		s.connect(g);
		s.start(t, Math.random() * 2);
		s.stop(t + up + down);
		s.onended = () => g.disconnect();
	};
	const note = (
		to: AudioNode,
		type: OscillatorType,
		f: number,
		t: number,
		dur: number,
		peak: number,
		slide = f
	) => {
		const g = gain(to);
		g.gain.setValueAtTime(0, t);
		g.gain.linearRampToValueAtTime(peak, t + Math.min(0.02, dur * 0.2));
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		const o = ctx.createOscillator();
		o.type = type;
		o.frequency.setValueAtTime(f, t);
		if (slide !== f) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
		o.connect(g);
		o.start(t);
		o.stop(t + dur);
		o.onended = () => g.disconnect();
	};

	// 街上所有聲音都經過牆：進房間或打開地點時變悶
	const wall = filter(out, 'lowpass', 16000, 0.5);
	const outside = gain(wall, 1);
	const near = gain(out, 1);

	const rain = gain(outside);
	loop(white, filter(filter(rain, 'lowpass', 7500), 'highpass', 1100));
	const roof = gain(outside);
	loop(brown, filter(roof, 'bandpass', 420, 0.6));
	const wind = gain(outside);
	const whistle = filter(wind, 'bandpass', 420, 1.6);
	loop(white, whistle);
	const city = gain(outside);
	loop(brown, filter(city, 'lowpass', 160));
	const fan = gain(near);
	loop(brown, filter(fan, 'lowpass', 260));

	/** 固定在街上某個位置的聲音，走近才聽得到 */
	const spots: { x: number; reach: number; level: number; g: GainNode; pan: StereoPannerNode }[] =
		[];
	const spot = (x: number, reach: number, level: number) => {
		const pan = ctx.createStereoPanner();
		pan.connect(outside);
		const g = gain(pan);
		spots.push({ x, reach, level, g, pan });
		return g;
	};
	// 發電站的變壓器
	const plant = spot(27, 15, 0.5);
	const buzz = filter(plant, 'lowpass', 420);
	for (const [f, v] of [
		[60, 0.16],
		[120, 0.12],
		[180.4, 0.05]
	]) {
		const o = ctx.createOscillator();
		o.type = 'sawtooth';
		o.frequency.value = f;
		o.connect(gain(buzz, v));
		o.start();
	}
	// 播音間和電塔放的是同一首歌，喇叭很小
	const booth = spot(3.5, 11, 0.9);
	const tower = spot(76, 13, 0.7);
	const speaker = ctx.createGain();
	for (const to of [booth, tower]) speaker.connect(to);
	const tinny = filter(filter(speaker, 'lowpass', 2600), 'highpass', 380);
	const hiss = gain(tower, 0.03);
	loop(white, filter(hiss, 'bandpass', 3200, 0.8));
	// 劇場隔著布幕的樂隊
	const theater = spot(-26, 15, 1);
	const curtain = filter(theater, 'lowpass', 750);
	// 封鎖區霧裡的低鳴
	const zone = spot(-54, 20, 0.6);
	const deep = filter(zone, 'lowpass', 300);
	for (const f of [48, 50.7, 73]) {
		const o = ctx.createOscillator();
		o.type = 'triangle';
		o.frequency.value = f;
		o.connect(gain(deep, 0.16));
		o.start();
	}
	const loud = (x: number, s: (typeof spots)[number]) =>
		Math.max(0, 1 - Math.abs(s.x - x) / s.reach) ** 1.6;

	const SONG = [
		[48, 64, 67, 71],
		[45, 60, 64, 67],
		[41, 57, 60, 64],
		[43, 59, 62, 64]
	];
	const WALTZ = [
		[45, 60, 64, 76],
		[38, 57, 65, 74],
		[40, 56, 62, 71],
		[45, 60, 64, 72]
	];
	const clock = { song: 0, waltz: 0, bug: 0, drip: 0, voice: 0 };
	const beat = { song: 0, waltz: 0 };
	/** 到時間就往前排下一個音；停了一陣子就從現在重新開始 */
	function every(name: keyof typeof clock, play: (t: number) => number) {
		const now = ctx.currentTime;
		if (clock[name] < now) clock[name] = now + 0.02;
		while (clock[name] < now + 0.15) clock[name] += play(clock[name]);
	}

	let foot = -1;
	let bolt = 0;
	let at = 0;

	function update(s: Scene) {
		const now = ctx.currentTime;
		const w = sky.now;
		const room = s.layer === 'room';

		// 腳步要跟著動作，其他的不用每格算
		const half = s.step < 0 ? -1 : Math.floor(s.step * 2);
		if (half !== foot && half >= 0) {
			const wet = room ? 0 : w.wet;
			const to = filter(
				near,
				'bandpass',
				(room ? 420 : 900) + wet * 1500 + Math.random() * 200,
				0.9
			);
			burst(white, to, now, 0.11 + wet * 0.05, 0.004, 0.07 + wet * 0.09);
			setTimeout(() => to.disconnect(), 400);
		}
		foot = half;

		if (s.speaking)
			every('voice', (t) => {
				note(near, 'square', midi(62 + Math.floor(Math.random() * 8)), t, 0.06, 0.022);
				return 0.085;
			});

		const thunder = boltTime(performance.now() / 1000);
		if (thunder.n !== bolt && thunder.since > 1.4) {
			if (bolt && w.storm > 0.5 && thunder.since < 3) {
				const f = filter(outside, 'lowpass', 320);
				f.frequency.setTargetAtTime(70, now, 1);
				burst(brown, f, now, 1.1, 0.12, 4);
				burst(brown, f, now + 0.7, 0.7, 0.3, 3.2);
				setTimeout(() => f.disconnect(), 6000);
			}
			bolt = thunder.n;
		}

		if (!room) {
			if (loud(s.x, spots[1]) + loud(s.x, spots[2]) > 0)
				every('song', (t) => {
					const i = beat.song++;
					const chord = SONG[Math.floor(i / 8) % 4];
					if (i % 8 === 0) note(tinny, 'triangle', midi(chord[0] + 12), t, 2.6, 0.2);
					if (i % 2 === 0 || Math.random() < 0.35)
						note(
							tinny,
							'triangle',
							midi(chord[1 + ((i * 2) % 3)] + 12 * +(i % 8 > 4)),
							t,
							1.1,
							0.13
						);
					return 0.42;
				});
			if (loud(s.x, spots[3]) > 0)
				every('waltz', (t) => {
					const i = beat.waltz++;
					const chord = WALTZ[Math.floor(i / 3) % 4];
					if (i % 3 === 0) {
						note(curtain, 'triangle', midi(chord[0]), t, 0.8, 0.34);
						note(curtain, 'sine', midi(chord[3]), t, 1.4, 0.12);
					} else
						for (const n of [1, 2])
							note(curtain, 'triangle', midi(chord[n]), t, 0.32, 0.1);
					return 0.5;
				});
		}
		// 夠暖、沒下雨的晚上才有蟲鳴
		const night = s.hour >= 18.5 || s.hour < 5;
		if (night && !w.rain && (sky.report?.temp ?? 20) >= 16)
			every('bug', (t) => {
				const f = 4100 + Math.random() * 500;
				for (let i = 0; i < 4; i++) note(outside, 'sine', f, t + i * 0.055, 0.045, 0.012);
				return 0.7 + Math.random() * 1.6;
			});
		if (w.wet > 0.3)
			every('drip', (t) => {
				const f = 700 + Math.random() * 900;
				note(outside, 'sine', f, t, 0.07, 0.035, f * 1.7);
				return 0.25 + Math.random() * (1.8 - w.wet);
			});

		if (now - at < 0.1) return;
		at = now;
		const gust =
			0.6 + 0.4 * Math.sin(now * 0.37) * Math.sin(now * 0.83 + 1) + 0.2 * Math.sin(now * 1.9);
		const blow = Math.abs(w.wind);
		ease(rain.gain, 0.13 * w.rain ** 0.8);
		ease(roof.gain, (room ? 0.6 : 0.5) * w.rain);
		ease(wind.gain, (0.02 + 0.2 * blow) * gust, 0.5);
		ease(whistle.frequency, 300 + 380 * blow * gust + 60 * gust, 0.5);
		ease(city.gain, s.modern ? 0.5 : 0.26);
		ease(fan.gain, room ? 0.12 : 0);
		ease(wall.frequency, room ? 520 : s.away ? 1100 : 16000);
		ease(outside.gain, room ? 0.7 : s.away ? 0.45 : 1);
		for (const p of spots) {
			ease(p.g.gain, room ? 0 : p.level * loud(s.x, p));
			ease(p.pan.pan, Math.max(-0.8, Math.min(0.8, (p.x - s.x) / 10)));
		}
	}

	/** 從 CRT 的小喇叭出來的聲音 */
	const box = filter(near, 'lowpass', 3800);
	function play(what: Happening) {
		const t = ctx.currentTime;
		if (what === 'jump') note(box, 'square', 300, t, 0.11, 0.035, 560);
		else if (what === 'land') burst(white, filter(box, 'lowpass', 700), t, 0.09, 0.003, 0.06);
		else if (what === 'paper') {
			note(box, 'square', 988, t, 0.05, 0.025);
			note(box, 'square', 1319, t + 0.05, 0.1, 0.025);
		} else if (what === 'trip') note(box, 'sawtooth', 210, t, 0.2, 0.06, 80);
		else if (what === 'station')
			[72, 76, 79, 84].forEach((n, i) =>
				note(box, 'square', midi(n), t + i * 0.09, 0.16, 0.035)
			);
		else note(box, 'square', 420, t, 0.7, 0.05, 60);
	}

	return {
		ctx,
		update,
		play,
		fade: (on: boolean) => ease(out.gain, on ? 0.9 : 0, on ? 0.4 : 0.1)
	};
}
