export type Service = {
	title: string;
	description: string;
	url: string;
	icon: string;
	code: string;
	status: string;
	newTab?: boolean;
};

export const services: Service[] = [
	{
		title: 'Main',
		description: '主站',
		url: 'https://cloudowo.com/',
		icon: 'carbon:home',
		code: 'MAIN-001',
		status: 'Online'
	},
	{
		title: 'Blog',
		description: '部落格',
		url: 'https://blog.cloudowo.com/',
		icon: 'carbon:blog',
		code: 'BLOG-002',
		status: 'Online'
	},
	{
		title: 'Nothing',
		description: 'Discord Bot',
		url: 'https://nothing.cloudowo.com/',
		icon: 'ic:baseline-discord',
		code: 'BOT-003',
		status: 'Online'
	},
	{
		title: 'DDHelper',
		description: 'Vtuber Live List',
		url: 'https://ddhelper.cloudowo.com/',
		icon: 'carbon:video',
		code: 'DD-004',
		status: 'Online'
	},
	{
		title: 'Tools',
		description: '工具箱',
		url: 'https://tool.cloudowo.com/',
		icon: 'carbon:tools',
		code: 'TOOL-005',
		status: 'Online'
	},
	{
		title: 'RTPic',
		description: '返圖系統',
		url: 'https://rtpic.cloudowo.com/',
		newTab: true,
		icon: 'carbon:image-search',
		code: 'RT-006',
		status: 'Online'
	},
	{
		title: 'Photo',
		description: '圖片展示系統',
		url: 'https://photo.cloudowo.com/',
		icon: 'carbon:camera',
		code: 'PIC-007',
		status: 'Online'
	},
	{
		title: 'Pack',
		description: '旅行系統',
		url: 'https://pack.cloudowo.com/',
		icon: 'lucide:luggage',
		code: 'PACK-008',
		status: 'Online'
	},
	{
		title: 'MyGO',
		description: 'MyGO!!!!!',
		url: 'https://mygo.xn--op5a.tw/',
		icon: 'carbon:music',
		code: 'MYGO-009',
		status: 'Online'
	},
	{
		title: '雲起始頁',
		description: '雲.tw',
		url: 'https://xn--op5a.tw/',
		icon: 'carbon:cloud',
		code: 'CLD-010',
		status: 'Online'
	},
	{
		title: '白雲?',
		description: '?',
		url: 'https://xn--9wy.xn--op5a.tw/',
		newTab: true,
		icon: 'carbon:cloud-satellite',
		code: 'WC-011',
		status: 'Online'
	},
	{
		title: 'Kiglist',
		description: 'Kigurumi List',
		url: 'https://kiglist.org',
		newTab: true,
		icon: 'carbon:list-boxes',
		code: 'KIG-012',
		status: 'Online'
	}
];

export const socials = [
	{
		title: 'X',
		url: 'https://x.com/whitecloud_kig',
		icon: 'codicon:twitter',
		code: 'X-306',
		status: 'Active'
	},
	{
		title: 'Instagram',
		url: 'https://instagram.com/whitecloud_kig',
		icon: 'carbon:logo-instagram',
		code: 'INS-135',
		status: 'Active'
	},
	{
		title: 'Facebook',
		url: 'https://www.facebook.com/bai.yun.610145/',
		icon: 'carbon:logo-facebook',
		code: 'FB-128',
		status: 'Active'
	}
];

export const photos = [
	{
		title: 'A moment of silence.',
		place: 'Taiwan',
		src: 'https://s3.cloudowo.com/manual/GuY5fI2bwAA1hE3.jpg',
		alt: 'Photo',
		code: '1938401902951014622'
	}
];
