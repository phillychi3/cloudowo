import type { Post } from '../blog';
import type { Report } from '../sky.svelte';
import type { NpcId } from '../npcs';

/** 對話結束後要打開的文章，1 是最新 */
export type Outcome = { type: 'post'; n: number };

export type Facts = Record<string, string | number | boolean>;

const SCRIPTS: Record<NpcId, () => Promise<{ default: string }>> = {
	host: () => import('./host.ink')
};

function outcome(tag: string): Outcome {
	const [type, arg] = tag.split(':').map((s) => s.trim());
	if (type === 'post' && +arg > 0) return { type, n: +arg };
	throw new Error(`Unknown ink tag: #${tag}`);
}

/** 念開頭一小段，停在標點上 */
function opening(text: string): string {
	const part = text.slice(0, 60);
	const stop = Math.max(...['，', '。', '！', '？', '；'].map((mark) => part.lastIndexOf(mark)));
	return part && `${(stop > 15 ? part.slice(0, stop) : part).trimEnd()}……`;
}

/** 部落格的文章換成劇本裡的變數；heard 是上次聽到的最新一篇 */
export function newsFacts(posts: Post[], heard: string): Facts {
	const day = posts[0]?.date.match(/(\d+)\/(\d+)$/);
	return {
		posts: posts.length,
		fresh: !!posts[0] && !!heard && posts[0].url !== heard,
		post1: posts[0]?.title ?? '',
		post2: posts[1]?.title ?? '',
		post3: posts[2]?.title ?? '',
		date1: day ? `${day[1]} 月 ${day[2]} 日` : '前陣子',
		about1: opening(posts[0]?.excerpt ?? '')
	};
}

/** 主持人報天氣用的；沒有資料時 sky 是空字串，劇本就不提 */
export const skyFacts = (r: Report | null): Facts => ({
	sky: r?.label ?? '',
	degrees: r?.temp ?? 0,
	rain: !!r && r.rain > 0,
	fog: !!r && r.fog > 0.5,
	windy: !!r && Math.abs(r.wind) > 0.6
});

export type Line = { text: string; choices: string[]; end: boolean };

/** 載入劇本並填入這一刻的資料 */
export async function startTalk(id: NpcId, facts: Facts) {
	const [{ Story }, script] = await Promise.all([import('inkjs'), SCRIPTS[id]()]);
	const story = new Story(script.default);
	const vars = story.variablesState;
	for (const [key, value] of Object.entries(facts))
		if (vars.GlobalVariableExistsWithName(key)) vars[key] = value;

	let result: Outcome | undefined;
	return {
		/** 下一句；選項跟著最後一句一起出現 */
		next(): Line {
			let text = '';
			while (!text && story.canContinue) {
				// 條件分支會在全形標點後面留下空格
				text = (story.Continue() ?? '').trim().replace(/([，。！？：；」》…]) +/g, '$1');
				for (const tag of story.currentTags ?? []) result = outcome(tag);
			}
			const more = story.canContinue;
			const choices = more ? [] : story.currentChoices.map((c) => c.text.trim());
			return { text, choices, end: !more && !choices.length };
		},
		choose: (i: number) => story.ChooseChoiceIndex(i),
		get result() {
			return result;
		}
	};
}
export type Talk = Awaited<ReturnType<typeof startTalk>>;
