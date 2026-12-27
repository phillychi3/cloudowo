// 從 X 的公開 syndication 端點抓推文，寫進 src/lib/data/tweets.json
// 不需要 API key。來源有兩個：
//   1. timeline-profile：自動找最近的推文（X 的快取常常不是最新的，只當作補充）
//   2. scripts/tweets.config.json 的 pin：手動指定一定要顯示的推文 ID
//   3. 命令列參數：pnpm sync:tweets <id 或推文網址> ... 臨時加入推文
// 已經抓過的推文會保留，所以 timeline 漏掉的舊推文不會消失。
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const configFile = new URL('./tweets.config.json', import.meta.url);
const outFile = new URL('../src/lib/data/tweets.json', import.meta.url);

const config = JSON.parse(await readFile(configFile, 'utf8'));
const { screenName, pin = [], exclude = [], limit = 24, excludeText = [] } = config;

const UA = 'Mozilla/5.0 (compatible; cloudowo-sync/1.0)';

// react-tweet 用的 token 算法
const tokenFor = (id) => ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');

async function discoverIds() {
	try {
		const res = await fetch(
			`https://syndication.twitter.com/srv/timeline-profile/screen-name/${screenName}`,
			{ headers: { 'User-Agent': UA } }
		);
		if (!res.ok) throw new Error(`${res.status}`);
		const html = await res.text();
		const match = html.match(
			/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s
		);
		if (!match) throw new Error('no __NEXT_DATA__');
		const entries = JSON.parse(match[1])?.props?.pageProps?.timeline?.entries ?? [];
		return entries
			.map((entry) => entry?.content?.tweet)
			.filter(
				(tweet) =>
					tweet && !tweet.retweeted_status && tweet.user?.screen_name === screenName
			)
			.map((tweet) => tweet.id_str);
	} catch (error) {
		console.warn(`[tweets] timeline 探索失敗，只用 pin 與既有資料：${error.message}`);
		return [];
	}
}

async function fetchTweet(id) {
	const res = await fetch(
		`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=zh-tw&token=${tokenFor(id)}`,
		{ headers: { 'User-Agent': UA } }
	);
	if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
	const data = await res.json();
	if (data.__typename !== 'Tweet') throw new Error(`unavailable (${data.__typename})`);
	return data;
}

function normalize(raw) {
	const [start, end] = raw.display_text_range ?? [0, raw.text.length];
	// display_text_range 是以 code point 計算，不能直接 slice UTF-16 字串
	const text = Array.from(raw.text)
		.slice(start, end)
		.join('')
		.replace(/https:\/\/t\.co\/\w+/g, (short) => {
			const link = raw.entities?.urls?.find((u) => u.url === short);
			return link ? link.display_url : '';
		})
		.trim();

	const media = (raw.mediaDetails ?? []).map((m) => ({
		type: m.type,
		src: m.media_url_https,
		width: m.original_info?.width ?? null,
		height: m.original_info?.height ?? null,
		alt: m.ext_alt_text ?? ''
	}));

	return {
		id: raw.id_str,
		url: `https://x.com/${raw.user.screen_name}/status/${raw.id_str}`,
		text,
		createdAt: new Date(raw.created_at).toISOString(),
		likes: raw.favorite_count ?? 0,
		replies: raw.conversation_count ?? 0,
		isReply: Boolean(raw.in_reply_to_status_id_str || raw.parent),
		hashtags: (raw.entities?.hashtags ?? []).map((h) => h.text),
		media
	};
}

let existing = [];
try {
	existing = JSON.parse(await readFile(outFile, 'utf8')).tweets ?? [];
} catch {
	// 第一次執行
}

const cliIds = process.argv
	.slice(2)
	.map((arg) => arg.match(/(\d{10,})/)?.[1])
	.filter(Boolean);

const ids = [
	...new Set([...pin, ...cliIds, ...(await discoverIds()), ...existing.map((t) => t.id)])
].filter((id) => !exclude.includes(id));

const byId = new Map(existing.map((t) => [t.id, t]));
for (const id of ids) {
	try {
		byId.set(id, normalize(await fetchTweet(id)));
	} catch (error) {
		// 抓不到就保留舊資料（若有），刪文的話會在 exclude 之前一直留著
		console.warn(`[tweets] ${id} 抓取失敗：${error.message}`);
	}
}

const tweets = [...byId.values()]
	.filter((t) => ids.includes(t.id))
	.filter((t) => !t.isReply)
	.filter((t) => !excludeText.some((needle) => t.text.includes(needle)))
	.sort((a, b) => {
		const pinA = pin.indexOf(a.id);
		const pinB = pin.indexOf(b.id);
		if (pinA !== -1 || pinB !== -1)
			return (pinA === -1 ? Infinity : pinA) - (pinB === -1 ? Infinity : pinB);
		return Date.parse(b.createdAt) - Date.parse(a.createdAt);
	})
	.slice(0, limit);

await mkdir(new URL('.', outFile), { recursive: true });
await writeFile(
	outFile,
	JSON.stringify({ screenName, syncedAt: new Date().toISOString(), tweets }, null, '\t') + '\n'
);
console.log(`[tweets] 寫入 ${tweets.length} 則推文 → src/lib/data/tweets.json`);
