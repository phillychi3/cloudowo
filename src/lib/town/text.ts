/** 低解析度畫布上的文字 */
export const FONT =
	'"Noto Sans TC","Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif';

/** 依寬度斷行：標點跟著前一個字，英文單字不切開；字型要先設好 */
export function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
	const out: string[] = [''];
	const fits = (s: string) => c.measureText(s.trimEnd()).width <= width;
	for (const word of text.match(/[\w-]+[.:/@]?\s?|.[，。、！？：；」》）…—]*/gu) ?? []) {
		if (fits(out[out.length - 1] + word)) out[out.length - 1] += word;
		else if (fits(word)) out.push(word);
		// 比一行還長的字就地切開
		else
			for (const ch of word) {
				if (!fits(out[out.length - 1] + ch)) out.push('');
				out[out.length - 1] += ch;
			}
	}
	return out.map((l) => l.trim());
}

/** 截到放得下為止 */
export function clip(c: CanvasRenderingContext2D, text: string, width: number): string {
	if (c.measureText(text).width <= width) return text;
	while (text && c.measureText(`${text}…`).width > width) text = text.slice(0, -1);
	return `${text}…`;
}
