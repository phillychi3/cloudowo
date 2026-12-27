/** 讀部落格的文章列表和內文；對方的回應帶有 Access-Control-Allow-Origin: * */

export const BLOG = 'https://blog.cloudowo.com';

export type Post = { title: string; url: string; date: string; excerpt: string };

const parse = (text: string, type: DOMParserSupportedType) =>
	new DOMParser().parseFromString(text, type);

async function get(url: string) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: ${res.status}`);
	return res.text();
}

let posts: Promise<Post[]> | undefined;

export function listPosts(): Promise<Post[]> {
	posts ??= get(`${BLOG}/rss.xml`)
		.then((xml) =>
			[...parse(xml, 'text/xml').querySelectorAll('item')].flatMap((item) => {
				const text = (tag: string) => item.querySelector(tag)?.textContent?.trim() ?? '';
				const url = text('link');
				// 內文只從部落格自己的網址讀
				if (!url.startsWith(`${BLOG}/`)) return [];
				const body = parse(text('description'), 'text/html');
				body.querySelectorAll('pre, h1, h2, h3').forEach((el) => el.remove());
				const date = new Date(text('pubDate'));
				return {
					title: text('title') || '未命名',
					url,
					date: isNaN(+date) ? '' : date.toLocaleDateString('zh-TW', { timeZone: 'UTC' }),
					excerpt: (body.body.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 90)
				};
			})
		)
		.catch((err) => {
			posts = undefined;
			throw err;
		});
	return posts;
}

const articles = new Map<string, Promise<string>>();

export function readPost(url: string): Promise<string> {
	let html = articles.get(url);
	if (!html) {
		html = get(url).then((page) => {
			const prose = parse(page, 'text/html').querySelector('#article-content .prose');
			if (!prose) throw new Error(`${url}: no article body`);
			// 有些文章內文又寫了一次標題，紙上已經有了
			const first = prose.firstElementChild;
			const title = prose.ownerDocument.querySelector('.title h1')?.textContent?.trim();
			if (first?.localName === 'h1' && first.textContent?.trim() === title) first.remove();
			return clean(prose, url);
		});
		html.catch(() => articles.delete(url));
		articles.set(url, html);
	}
	return html;
}

const KEEP = new Set(
	'p h1 h2 h3 h4 h5 h6 ul ol li code strong b em i s del hr br blockquote table thead tbody tr th td'.split(
		' '
	)
);
const DROP = 'script, style, link, svg, button, iframe, form, input, .sr-only, .copy';

/** 只留下認得的標籤，屬性全部重新填，外面來的 HTML 才能安全放進頁面 */
function clean(root: Element, base: string): string {
	const web = (value: string | null) => {
		try {
			const url = new URL(value ?? '', base);
			return /^https?:$/.test(url.protocol) ? url.href : '';
		} catch {
			return '';
		}
	};
	const out = document.implementation.createHTMLDocument('');

	function walk(from: Node, to: Element) {
		for (const node of from.childNodes) {
			if (node.nodeType === Node.TEXT_NODE) {
				to.append(node.textContent ?? '');
				continue;
			}
			if (!(node instanceof Element) || node.matches(DROP)) continue;
			const tag = node.localName;
			if (tag === 'pre') {
				const lines = [...node.querySelectorAll('.ec-line')];
				const pre = out.createElement('pre');
				pre.tabIndex = 0;
				pre.textContent = lines.length
					? lines.map((line) => (line.textContent ?? '').replace(/\n$/, '')).join('\n')
					: node.textContent;
				to.append(pre);
			} else if (tag === 'img') {
				const src = web(node.getAttribute('src'));
				if (!src) continue;
				const img = out.createElement('img');
				img.src = src;
				// 多半只是檔名，念出來沒有意義
				const alt = node.getAttribute('alt') ?? '';
				img.alt = /^[\w.-]+$/.test(alt) ? '' : alt;
				img.setAttribute('loading', 'lazy');
				for (const side of ['width', 'height'])
					if (/^\d+$/.test(node.getAttribute(side) ?? ''))
						img.setAttribute(side, node.getAttribute(side)!);
				to.append(img);
			} else if (tag === 'a') {
				const a = out.createElement('a');
				a.href = web(node.getAttribute('href'));
				a.target = '_blank';
				a.rel = 'noopener';
				walk(node, a);
				to.append(a);
			} else if (KEEP.has(tag)) {
				const el = out.createElement(tag);
				walk(node, el);
				to.append(el);
			} else walk(node, to);
		}
	}
	walk(root, out.body);
	return out.body.innerHTML;
}
