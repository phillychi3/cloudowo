export type PlaceId = 'base' | 'power' | 'board' | 'radio' | 'theater' | 'black' | 'sewer';

export type Place = {
	id: PlaceId;
	name: string;
	/** 世界座標（公尺） */
	x: number;
	/** 可互動的半徑 */
	reach: number;
	prompt: string;
	action:
		| { type: 'room' }
		/** 在街上打開，內容在 components/inside 裡 */
		| { type: 'open' }
		| { type: 'say'; text: string };
	/** 不在快速移動列，要自己找到 */
	hidden?: boolean;
};

/** 角色能走到的範圍 */
export const WEST = -57;
export const EAST = 82;

/** 順序就是快速移動列的編號；id 同時是網址 hash（app.html 也有一份清單） */
export const PLACES: Place[] = [
	{ id: 'base', name: '據點', x: 0, reach: 2.4, prompt: '進去', action: { type: 'room' } },
	{
		id: 'power',
		name: '發電站',
		x: 27,
		reach: 3.2,
		prompt: '查看服務',
		action: { type: 'open' }
	},
	{
		id: 'board',
		name: '布告欄',
		x: 52,
		reach: 2.8,
		prompt: '讀部落格',
		action: { type: 'open' }
	},
	{
		id: 'radio',
		name: '無線電塔',
		x: 76,
		reach: 3.2,
		prompt: '收聽友站',
		action: { type: 'open' }
	},
	{
		id: 'theater',
		name: '劇場',
		x: -26,
		reach: 3.2,
		prompt: '進場',
		action: { type: 'open' }
	},
	{
		id: 'black',
		name: '封鎖區',
		x: -52,
		reach: 4,
		prompt: '往裡面看',
		action: { type: 'say', text: '霧還沒散，什麼都看不到。' }
	},
	{
		id: 'sewer',
		name: '人孔蓋',
		x: 8.6,
		reach: 1.1,
		prompt: '往下看',
		action: { type: 'say', text: '下面一片漆黑，梯子斷了。' },
		hidden: true
	}
];

export const placeById = (id: string) => PLACES.find((p) => p.id === id);

export function placeAt(x: number): Place | undefined {
	return PLACES.find((p) => Math.abs(p.x - x) <= p.reach);
}
