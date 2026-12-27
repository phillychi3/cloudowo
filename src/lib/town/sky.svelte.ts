const API =
	'https://api.open-meteo.com/v1/forecast?latitude=25.04&longitude=121.56' +
	'&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m' +
	'&hourly=precipitation&past_hours=3&forecast_hours=0&wind_speed_unit=ms&timezone=Asia%2FTaipei';
/** 來源每 15 分鐘更新一次 */
const REFRESH = 15 * 60_000;

/** 畫面用的天氣，除了風都是 0 到 1；wind 正值往畫面右邊（東）吹 */
export type Weather = {
	cloud: number;
	rain: number;
	fog: number;
	wind: number;
	/** 地面濕的程度，雨停後慢慢乾 */
	wet: number;
	storm: number;
};
export type Report = Weather & { temp: number; label: string };

/** 還沒收到或收不到資料時的天氣 */
const CALM: Weather = { cloud: 0, rain: 0, fog: 0, wind: 0.28, wet: 0, storm: 0 };

/** WMO 天氣代碼：[說法, 雨勢] */
const CODES: Record<number, [string, number]> = {
	0: ['晴天', 0],
	1: ['大致晴朗', 0],
	2: ['多雲', 0],
	3: ['陰天', 0],
	45: ['有霧', 0],
	48: ['有霧', 0],
	51: ['毛毛雨', 0.15],
	53: ['毛毛雨', 0.25],
	55: ['毛毛雨', 0.35],
	56: ['凍雨', 0.25],
	57: ['凍雨', 0.35],
	61: ['小雨', 0.4],
	63: ['中雨', 0.65],
	65: ['大雨', 1],
	66: ['凍雨', 0.4],
	67: ['凍雨', 0.8],
	71: ['小雪', 0],
	73: ['下雪', 0],
	75: ['大雪', 0],
	77: ['雪粒', 0],
	80: ['短暫陣雨', 0.45],
	81: ['陣雨', 0.7],
	82: ['大陣雨', 1],
	85: ['陣雪', 0],
	86: ['大陣雪', 0],
	95: ['雷雨', 0.85],
	96: ['雷雨夾冰雹', 1],
	99: ['雷雨夾冰雹', 1]
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

type Raw = {
	code: number;
	temp: number;
	cloud: number;
	speed: number;
	/** 風從哪個方位吹來 */
	from: number;
	rain: number;
	/** 前幾個小時的雨量，由舊到新 */
	past: number[];
};

function read(o: Raw): Report {
	const [label, fall] = CODES[o.code] ?? ['天氣不明', 0];
	const rain = fall || (o.rain > 0 ? 0.15 : 0);
	const dried = o.past.map((mm, i) => (mm > 0.1 ? 0.85 - 0.25 * (o.past.length - 1 - i) : 0));
	return {
		label,
		temp: Math.round(o.temp),
		cloud: clamp(Math.max(o.cloud / 100, rain ? 0.85 : 0)),
		rain,
		fog: o.code === 45 || o.code === 48 ? 1 : rain * 0.3,
		wind: clamp((-Math.sin((o.from * Math.PI) / 180) * o.speed) / 10, -1, 1),
		wet: clamp(Math.max(rain && 0.6 + rain * 0.4, ...dried)),
		storm: +(o.code >= 95)
	};
}

async function fetchReport(): Promise<Report> {
	// 測試用：網址加 ?sky=65 直接指定天氣代碼
	const test = new URLSearchParams(location.search).get('sky');
	if (test)
		return read({
			code: +test,
			temp: 20,
			cloud: +test ? 100 : 0,
			speed: 5,
			from: 80,
			rain: 0,
			past: []
		});
	const res = await fetch(API, {
		referrerPolicy: 'no-referrer',
		signal: AbortSignal.timeout(8000)
	});
	if (!res.ok) throw new Error(`Open-Meteo: ${res.status}`);
	const { current: c, hourly } = await res.json();
	const report = read({
		code: c.weather_code,
		temp: c.temperature_2m,
		cloud: c.cloud_cover,
		speed: c.wind_speed_10m,
		from: c.wind_direction_10m,
		rain: c.precipitation,
		past: hourly.precipitation
	});
	const numbers = Object.values(report).filter((v) => typeof v !== 'string');
	if (!numbers.every(Number.isFinite)) throw new Error('Open-Meteo: unexpected response');
	return report;
}

/** 遠方的閃電十幾秒一次：第幾次、過了幾秒（還沒到是負的）；雷聲也照這個時間 */
export function boltTime(t: number) {
	const n = Math.floor(t / 13);
	const at = 2 + ((((Math.sin(n * 91.7) * 43758.5) % 1) + 1) % 1) * 8;
	return { n, since: t - n * 13 - at };
}

class Sky {
	report = $state.raw<Report | null>(null);
	private from = CALM;
	private since = 0;
	private asked = 0;

	/** 進到街上或房間時呼叫，回傳清理函式 */
	watch() {
		this.load();
		const timer = setInterval(() => this.load(), REFRESH);
		return () => clearInterval(timer);
	}

	private async load() {
		if (this.asked && Date.now() - this.asked < REFRESH - 1000) return;
		this.asked = Date.now();
		try {
			const next = await fetchReport();
			this.from = this.now;
			this.since = performance.now();
			this.report = next;
		} catch (err) {
			// 保留上一次的天氣，下次進來再問
			console.error('Weather failed to load:', err);
			this.asked = 0;
		}
	}

	/** 這一刻的天氣；換天氣時花幾秒過渡 */
	get now(): Weather {
		const { report: to, from } = this;
		if (!to) return CALM;
		const t = clamp((performance.now() - this.since) / 2500);
		const k = t * t * (3 - 2 * t);
		const mix = (key: keyof Weather) => from[key] + (to[key] - from[key]) * k;
		return {
			cloud: mix('cloud'),
			rain: mix('rain'),
			fog: mix('fog'),
			wind: mix('wind'),
			wet: mix('wet'),
			storm: mix('storm')
		};
	}
}

export const sky = new Sky();
