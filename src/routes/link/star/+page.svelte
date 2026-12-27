<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '@iconify/svelte';
	import { gsap } from 'gsap';
	import { ScrollTrigger } from 'gsap/ScrollTrigger';
	import { SplitText } from 'gsap/SplitText';
	import { resolve } from '$app/paths';
	import feed from '$lib/data/tweets.json';

	type Media = {
		type: string;
		src: string;
		width: number | null;
		height: number | null;
		alt: string;
	};
	type Tweet = {
		id: string;
		url: string;
		text: string;
		createdAt: string;
		likes: number;
		replies: number;
		hashtags: string[];
		media: Media[];
	};

	const pageTitle = 'WhiteCloud Linktree';
	const pageDescription = 'Find My social links';
	const canonicalUrl = 'https://cloudowo.com/link/star';
	const socialImage = 'https://avatars.githubusercontent.com/u/55632143?v=4';
	const handle = feed.screenName;
	const profileUrl = `https://x.com/${handle}`;

	const links = [
		{ title: 'X', handle: '@whitecloud_kig', url: profileUrl, icon: 'simple-icons:x' },
		{
			title: 'Instagram',
			handle: '@whitecloud_kig',
			url: 'https://instagram.com/whitecloud_kig',
			icon: 'simple-icons:instagram'
		},
		{
			title: 'Facebook',
			handle: 'bai.yun',
			url: 'https://www.facebook.com/bai.yun.610145/',
			icon: 'simple-icons:facebook'
		}
	];

	const tweets = feed.tweets as Tweet[];
	const featured = tweets.find((t) => t.media.some((m) => m.type === 'photo'));
	const featuredPhoto = featured?.media.find((m) => m.type === 'photo');
	const timeline = tweets.filter((t) => t !== featured);

	const pbs = (src: string, name: string) => `${src}?name=${name}`;
	const srcset = (src: string) =>
		`${pbs(src, 'small')} 680w, ${pbs(src, 'medium')} 1200w, ${pbs(src, 'large')} 2048w`;
	// 直式照片最多 4:5，避免卡片過長
	const ratio = (m: Media) => (m.width && m.height ? Math.max(m.width / m.height, 0.8) : 1);

	const TOKEN = /(@[A-Za-z0-9_]+|#[\p{L}\p{N}_]+)/u;
	// 結尾那串 hashtag 改用 chip 顯示
	const body = (text: string) => text.replace(/(?:\s*#[\p{L}\p{N}_]+)+\s*$/u, '').trim();
	const tokens = (text: string) =>
		text.split(TOKEN).map((part, i) => ({ part, accent: i % 2 === 1 }));
	const firstLine = (text: string) => body(text).split('\n')[0];

	const dateFmt = new Intl.DateTimeFormat('en', {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'Asia/Taipei'
	});
	const formatDate = (iso: string) => dateFmt.format(new Date(iso));

	let root: HTMLElement;

	onMount(() => {
		gsap.registerPlugin(ScrollTrigger, SplitText);
		const mm = gsap.matchMedia();

		mm.add(
			'(prefers-reduced-motion: reduce)',
			() => {
				gsap.set('[data-reveal]', { autoAlpha: 1 });
			},
			root
		);

		mm.add(
			'(prefers-reduced-motion: no-preference)',
			() => {
				gsap.set('[data-reveal]', { autoAlpha: 1 });

				// ── 開場 ──
				const name = SplitText.create('.name-line', { type: 'chars' });
				const intro = gsap.timeline({ defaults: { ease: 'expo.out', duration: 1.2 } });
				intro
					.from('.topbar > *', { y: -14, opacity: 0, stagger: 0.08, duration: 0.9 }, 0)
					.from(
						'.hero-photo',
						{
							clipPath: 'inset(100% 0% 0% 0% round 28px)',
							duration: 1.6,
							ease: 'expo.inOut',
							clearProps: 'clipPath'
						},
						0
					)
					.from('.hero-photo img', { scale: 1.3, duration: 2.4 }, 0.15)
					.from(name.chars, { yPercent: 115, stagger: 0.035, duration: 1.15 }, 0.3)
					.from(
						'.soft-in',
						{ y: 18, opacity: 0, filter: 'blur(10px)', stagger: 0.08, clearProps: 'filter' },
						0.6
					)
					.from('.link-row', { y: 26, opacity: 0, stagger: 0.07, duration: 1 }, 0.75)
					.from('.photo-caption', { y: 18, opacity: 0, duration: 1 }, 1.1);

				// ── 捲動 ──
				gsap.to('.hero-photo img', {
					yPercent: 9,
					ease: 'none',
					scrollTrigger: {
						trigger: '.hero-photo',
						start: 'top top',
						end: 'bottom top',
						scrub: true
					}
				});

				const title = SplitText.create('.feed-title', { type: 'words', mask: 'words' });
				gsap
					.timeline({ scrollTrigger: { trigger: '.feed-head', start: 'top 85%', once: true } })
					.from(title.words, { yPercent: 110, stagger: 0.08, duration: 1.1, ease: 'expo.out' })
					.from('.feed-head .soft-scroll', { y: 14, opacity: 0, stagger: 0.08 }, 0.2);

				gsap.set('.post', { y: 56, opacity: 0 });
				ScrollTrigger.batch('.post', {
					start: 'top 92%',
					once: true,
					onEnter: (cards) => {
						gsap.to(cards, {
							y: 0,
							opacity: 1,
							stagger: 0.1,
							duration: 1.1,
							ease: 'expo.out',
							overwrite: true
						});
						cards.forEach((card) => {
							const img = card.querySelector('img');
							if (img) gsap.from(img, { scale: 1.18, duration: 1.6, ease: 'expo.out' });
						});
					}
				});

				// 圖片載入後高度會變，重新計算觸發點
				const refresh = () => ScrollTrigger.refresh();
				const images = Array.from(root.querySelectorAll('img'));
				images.forEach((img) => img.complete || img.addEventListener('load', refresh));

				// ── 游標互動（只在滑鼠裝置）──
				const offs: Array<() => void> = [];
				if (window.matchMedia('(pointer: fine)').matches) {
					// 卡片邊框跟著游標微微亮起
					root.querySelectorAll<HTMLElement>('.post').forEach((card) => {
						const move = (e: PointerEvent) => {
							const r = card.getBoundingClientRect();
							card.style.setProperty('--mx', `${e.clientX - r.left}px`);
							card.style.setProperty('--my', `${e.clientY - r.top}px`);
						};
						card.addEventListener('pointermove', move);
						offs.push(() => card.removeEventListener('pointermove', move));
					});

					const frame = root.querySelector<HTMLElement>('.hero-photo');
					const inner = frame?.querySelector<HTMLElement>('.photo-tilt');
					if (frame && inner) {
						const rx = gsap.quickTo(inner, 'rotationX', { duration: 0.8, ease: 'power3' });
						const ry = gsap.quickTo(inner, 'rotationY', { duration: 0.8, ease: 'power3' });
						const tilt = (e: PointerEvent) => {
							const r = frame.getBoundingClientRect();
							ry(((e.clientX - r.left) / r.width - 0.5) * 7);
							rx(((e.clientY - r.top) / r.height - 0.5) * -7);
						};
						const reset = () => {
							rx(0);
							ry(0);
						};
						frame.addEventListener('pointermove', tilt);
						frame.addEventListener('pointerleave', reset);
						offs.push(() => {
							frame.removeEventListener('pointermove', tilt);
							frame.removeEventListener('pointerleave', reset);
						});
					}
				}

				return () => {
					images.forEach((img) => img.removeEventListener('load', refresh));
					offs.forEach((off) => off());
				};
			},
			root
		);

		return () => mm.revert();
	});
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<link rel="canonical" href={canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Cloudowo" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:url" content={canonicalUrl} />
	<meta property="og:image" content={socialImage} />
	<meta property="og:image:alt" content="WhiteCloud photo showcase preview" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:site" content="@whitecloud_kig" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:image" content={socialImage} />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Instrument+Serif:ital@0;1&display=swap"
	/>
	{#if featuredPhoto}
		<link rel="preload" as="image" href={pbs(featuredPhoto.src, 'medium')} />
	{/if}
	<!-- 有 JS 時先把要動畫的元素藏起來，避免 SSR 內容閃一下 -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html '<script>document.documentElement.classList.add("star-js")</script>'}
</svelte:head>

<main bind:this={root} class="star">
	<div class="grain" aria-hidden="true"></div>

	<header class="topbar shell">
		<a class="me" href={resolve('/')} data-reveal>
			<img src={socialImage} alt="" width="32" height="32" />
			<span>星雲 <span class="dim">/ WhiteCloud</span></span>
		</a>
	</header>

	<section class="hero shell">
		<div class="hero-copy">
			<p class="eyebrow soft-in" data-reveal>Kigurumi · sleep / dream / eat</p>
			<h1 class="name" data-reveal>
				<span class="name-line">White</span>
				<span class="name-line italic">Cloud</span>
			</h1>
			<p class="tagline soft-in" data-reveal>A kiger, and also half a photographer.</p>

			<nav class="links" aria-label="Social links">
				{#each links as link (link.title)}
					<a class="link-row" href={link.url} target="_blank" rel="noreferrer" data-reveal>
						<span class="link-icon"><Icon icon={link.icon} /></span>
						<span class="link-text">
							<span class="link-title">{link.title}</span>
							<span class="link-handle">{link.handle}</span>
						</span>
						<span class="arrow" aria-hidden="true">
							<Icon icon="lucide:arrow-up-right" class="a1" />
							<Icon icon="lucide:arrow-up-right" class="a2" />
						</span>
					</a>
				{/each}
			</nav>
		</div>

		{#if featured && featuredPhoto}
			<figure class="hero-photo" data-reveal>
				<div class="photo-tilt">
					<img
						src={pbs(featuredPhoto.src, 'medium')}
						srcset={srcset(featuredPhoto.src)}
						sizes="(max-width: 900px) 100vw, 46vw"
						alt={featuredPhoto.alt || firstLine(featured.text)}
						width={featuredPhoto.width}
						height={featuredPhoto.height}
						fetchpriority="high"
					/>
				</div>
				<a
					class="photo-caption"
					href={`https://x.com/${handle}/status/${featured.id}`}
					target="_blank"
					rel="noreferrer"
				>
					<span class="caption-text">{firstLine(featured.text)}</span>
					<span class="caption-meta">
						<Icon icon="lucide:heart" />
						{featured.likes}
						<span class="dot">·</span>
						{formatDate(featured.createdAt)}
					</span>
				</a>
			</figure>
		{/if}
	</section>

	<section class="feed shell" aria-labelledby="feed-title">
		<div class="feed-head">
			<p class="eyebrow soft-scroll">Latest on X</p>
			<h2 id="feed-title" class="feed-title">Recent <em>moments</em></h2>
			<div class="feed-actions soft-scroll">
				<a class="follow" href={profileUrl} target="_blank" rel="noreferrer">
					<Icon icon="simple-icons:x" />
					Follow @{handle}
				</a>
				<span class="dim">Synced {formatDate(feed.syncedAt)}</span>
			</div>
		</div>

		<div class="posts">
			{#each timeline as tweet (tweet.id)}
				{@const media = tweet.media[0]}
				{@const text = body(tweet.text)}
				<a
					class="post"
					href={`https://x.com/${handle}/status/${tweet.id}`}
					target="_blank"
					rel="noreferrer"
					data-reveal
				>
					{#if media}
						<figure class="post-media" style:aspect-ratio={ratio(media)}>
							<img
								src={pbs(media.src, 'small')}
								srcset={srcset(media.src)}
								sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 380px"
								alt={media.alt || firstLine(tweet.text)}
								width={media.width}
								height={media.height}
								loading="lazy"
							/>
							{#if media.type !== 'photo'}
								<span class="badge"><Icon icon="lucide:play" /></span>
							{:else if tweet.media.length > 1}
								<span class="badge">1 / {tweet.media.length}</span>
							{/if}
						</figure>
					{/if}
					<div class="post-body">
						{#if text}
							<p class="post-text" class:big={!media}>
								{#each tokens(text) as tok, i (i)}{#if tok.accent}<span class="tag">{tok.part}</span
										>{:else}{tok.part}{/if}{/each}
							</p>
						{/if}
						{#if tweet.hashtags.length}
							<ul class="chips">
								{#each tweet.hashtags.slice(0, 4) as tag (tag)}
									<li>#{tag}</li>
								{/each}
							</ul>
						{/if}
						<footer class="post-meta">
							<time datetime={tweet.createdAt}>{formatDate(tweet.createdAt)}</time>
							<span><Icon icon="lucide:heart" />{tweet.likes}</span>
						</footer>
					</div>
				</a>
			{/each}

			<a class="post post-cta" href={profileUrl} target="_blank" rel="noreferrer" data-reveal>
				<Icon icon="simple-icons:x" class="cta-logo" />
				<p class="cta-title">More moments<br /><em>on X</em></p>
				<span class="cta-handle">
					@{handle}
					<Icon icon="lucide:arrow-right" />
				</span>
			</a>
		</div>
	</section>

	<footer class="foot shell">
		<span>© {new Date().getFullYear()} WhiteCloud</span>
		<a href={resolve('/')}>cloudowo.com</a>
	</footer>
</main>

<style>
	:global(body) {
		margin: 0;
		background: #0b0a0c;
	}

	:global(html.star-js) .star [data-reveal] {
		visibility: hidden;
		/* 萬一 JS 出錯，3 秒後還是會顯示 */
		animation: failsafe 0s linear 3s forwards;
	}

	@keyframes failsafe {
		to {
			visibility: visible;
		}
	}

	.star {
		--bg: #0b0a0c;
		--paper: #f2ede4;
		--ink: #f2ede4;
		--ink-dark: #121014;
		--muted: rgba(242, 237, 228, 0.56);
		--faint: rgba(242, 237, 228, 0.32);
		--line: rgba(242, 237, 228, 0.12);
		--card: rgba(242, 237, 228, 0.04);
		--accent: #e7b97f;
		--ease: cubic-bezier(0.2, 0.8, 0.2, 1);
		--serif: 'Instrument Serif', 'Noto Serif TC', 'Songti TC', serif;

		position: relative;
		min-height: 100vh;
		overflow-x: clip;
		color: var(--ink);
		background:
			radial-gradient(1200px 700px at 85% -10%, rgba(231, 185, 127, 0.09), transparent 60%),
			radial-gradient(900px 600px at -10% 40%, rgba(140, 150, 230, 0.06), transparent 60%),
			var(--bg);
		font-family: Geist, 'PingFang TC', 'Noto Sans TC', ui-sans-serif, system-ui, sans-serif;
		-webkit-font-smoothing: antialiased;
	}

	:global(.star ::selection) {
		background: var(--accent);
		color: var(--ink-dark);
	}

	.shell {
		position: relative;
		z-index: 2;
		width: min(1200px, calc(100% - 48px));
		margin-inline: auto;
	}

	.dim {
		color: var(--muted);
	}

	.eyebrow {
		margin: 0;
		font-size: 13px;
		letter-spacing: 0.02em;
		color: var(--accent);
	}

	/* ── 背景 ── */
	.grain {
		position: fixed;
		inset: 0;
		z-index: 1;
		pointer-events: none;
		opacity: 0.07;
		mix-blend-mode: overlay;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
	}

	/* ── 頂列 ── */
	.topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding-block: 24px;
		font-size: 14px;
	}

	.me {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		color: inherit;
		text-decoration: none;
	}

	.me img {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		object-fit: cover;
		outline: 1px solid var(--line);
	}

	/* ── Hero ── */
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
		align-items: center;
		gap: clamp(32px, 6vw, 96px);
		min-height: calc(100svh - 80px);
		padding-block: 24px 72px;
	}

	.hero-copy {
		display: grid;
		gap: 22px;
	}

	.name {
		margin: 0;
		font-family: var(--serif);
		font-weight: 400;
		font-size: clamp(4.5rem, 12vw, 10.5rem);
		line-height: 0.86;
		letter-spacing: -0.035em;
	}

	.name-line {
		display: block;
		overflow: clip;
		padding: 0 0.1em 0.08em;
		margin: 0 -0.1em -0.08em;
	}

	.name-line.italic {
		font-style: italic;
		color: var(--accent);
		padding-left: 0.55em;
	}

	.tagline {
		margin: 0;
		max-width: 32ch;
		font-size: clamp(1.05rem, 1.6vw, 1.25rem);
		line-height: 1.55;
		color: var(--muted);
	}

	/* 連結列：hover 時整列反白 */
	.links {
		display: grid;
		margin-top: 14px;
		border-bottom: 1px solid var(--line);
	}

	.link-row {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) auto;
		align-items: center;
		gap: 16px;
		padding: 16px 6px;
		border-top: 1px solid var(--line);
		color: inherit;
		text-decoration: none;
		transition: color 0.45s var(--ease);
	}

	.link-row::before {
		content: '';
		position: absolute;
		inset: -1px -14px;
		z-index: -1;
		border-radius: 18px;
		background: var(--paper);
		opacity: 0;
		transform: scale(0.96, 0.6);
		transition:
			opacity 0.45s var(--ease),
			transform 0.55s var(--ease);
	}

	.link-row:hover,
	.link-row:focus-visible {
		color: var(--ink-dark);
		outline: none;
	}

	.link-row:hover::before,
	.link-row:focus-visible::before {
		opacity: 1;
		transform: none;
	}

	.link-icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 1px solid var(--line);
		border-radius: 50%;
		font-size: 17px;
		transition:
			border-color 0.45s var(--ease),
			transform 0.6s var(--ease);
	}

	.link-row:hover .link-icon {
		border-color: rgba(18, 16, 20, 0.18);
		transform: rotate(-8deg);
	}

	.link-text {
		display: flex;
		align-items: baseline;
		gap: 12px;
		min-width: 0;
	}

	.link-title {
		font-family: var(--serif);
		font-size: 1.9rem;
		line-height: 1;
	}

	.link-handle {
		overflow: hidden;
		font-size: 14px;
		color: var(--faint);
		text-overflow: ellipsis;
		white-space: nowrap;
		transition: color 0.45s var(--ease);
	}

	.link-row:hover .link-handle {
		color: rgba(18, 16, 20, 0.55);
	}

	/* 箭頭：舊的往右上飛出、新的從左下補進 */
	.arrow {
		position: relative;
		display: grid;
		width: 22px;
		height: 22px;
		overflow: hidden;
		font-size: 22px;
	}

	.arrow :global(svg) {
		grid-area: 1 / 1;
		transition: transform 0.55s var(--ease);
	}

	.arrow :global(.a2) {
		transform: translate(-110%, 110%);
	}

	.link-row:hover .arrow :global(.a1) {
		transform: translate(110%, -110%);
	}

	.link-row:hover .arrow :global(.a2) {
		transform: none;
	}

	/* 主照片 */
	.hero-photo {
		position: relative;
		margin: 0;
		perspective: 1200px;
	}

	.photo-tilt {
		overflow: hidden;
		aspect-ratio: 4 / 5;
		max-height: 80svh;
		border-radius: 28px;
		background: #1a171c;
		box-shadow: 0 40px 120px -40px rgba(0, 0, 0, 0.8);
		transform-style: preserve-3d;
		will-change: transform;
	}

	.photo-tilt img {
		display: block;
		width: 100%;
		height: 112%;
		margin-top: -6%;
		object-fit: cover;
	}

	.photo-caption {
		position: absolute;
		right: 16px;
		bottom: 16px;
		left: 16px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px 16px;
		border: 1px solid rgba(255, 255, 255, 0.14);
		border-radius: 16px;
		background: rgba(18, 16, 20, 0.45);
		backdrop-filter: blur(18px) saturate(1.4);
		-webkit-backdrop-filter: blur(18px) saturate(1.4);
		color: var(--ink);
		font-size: 14px;
		text-decoration: none;
		transition: background 0.4s var(--ease);
	}

	.photo-caption:hover {
		background: rgba(18, 16, 20, 0.7);
	}

	.caption-text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.caption-meta {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 6px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}

	/* ── 動態牆 ── */
	.feed {
		padding-block: 72px 96px;
	}

	.feed-head {
		display: grid;
		gap: 14px;
		margin-bottom: 40px;
	}

	.feed-title {
		margin: 0;
		font-family: var(--serif);
		font-weight: 400;
		font-size: clamp(3rem, 7vw, 5.5rem);
		line-height: 0.95;
		letter-spacing: -0.03em;
	}

	.feed-title em {
		color: var(--accent);
	}

	.feed-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 18px;
		font-size: 14px;
	}

	.follow {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 10px 16px;
		border-radius: 999px;
		background: var(--paper);
		color: var(--ink-dark);
		font-weight: 500;
		text-decoration: none;
		transition: transform 0.4s var(--ease);
	}

	.follow:hover {
		transform: translateY(-2px);
	}

	.posts {
		columns: 3 300px;
		column-gap: 18px;
	}

	.post {
		position: relative;
		display: block;
		break-inside: avoid;
		margin-bottom: 18px;
		/* 不能 overflow: hidden，否則 ::after 疊在邊框上的那圈光會被裁掉 */
		border: 1px solid var(--line);
		border-radius: 22px;
		/* 只用 background-color，漸層放 background-image，hover 才能平滑過渡 */
		background-color: var(--card);
		color: inherit;
		text-decoration: none;
		transition:
			border-color 0.4s var(--ease),
			background-color 0.4s var(--ease),
			translate 0.5s var(--ease);
	}

	/* 只有邊框被照亮，不做整片光暈 */
	.post::after {
		content: '';
		position: absolute;
		inset: -1px;
		z-index: 2;
		padding: 1px;
		border-radius: inherit;
		background: radial-gradient(
			160px circle at var(--mx, 50%) var(--my, 0),
			rgba(242, 237, 228, 0.5),
			transparent 100%
		);
		-webkit-mask:
			linear-gradient(#000 0 0) content-box,
			linear-gradient(#000 0 0);
		-webkit-mask-composite: xor;
		mask:
			linear-gradient(#000 0 0) content-box exclude,
			linear-gradient(#000 0 0);
		mask-composite: exclude;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.5s var(--ease);
	}

	.post:hover::after {
		opacity: 1;
	}

	.post:focus-visible {
		border-color: rgba(242, 237, 228, 0.4);
	}

	.post:hover,
	.post:focus-visible {
		background-color: rgba(242, 237, 228, 0.07);
		translate: 0 -4px;
		outline: none;
	}

	.post-media {
		position: relative;
		margin: 0;
		overflow: hidden;
		border-radius: 21px 21px 0 0;
		background: #1a171c;
	}

	.post-media img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: scale 0.9s var(--ease);
	}

	.post:hover .post-media img {
		scale: 1.04;
	}

	.badge {
		position: absolute;
		top: 12px;
		right: 12px;
		display: inline-flex;
		align-items: center;
		padding: 5px 10px;
		border-radius: 999px;
		background: rgba(18, 16, 20, 0.55);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		font-size: 12px;
	}

	.post-body {
		display: grid;
		gap: 14px;
		padding: 18px 20px 18px;
	}

	.post-text {
		display: -webkit-box;
		margin: 0;
		overflow: hidden;
		font-size: 15px;
		line-height: 1.65;
		white-space: pre-line;
		-webkit-line-clamp: 6;
		line-clamp: 6;
		-webkit-box-orient: vertical;
	}

	.post-text.big {
		font-size: 1.25rem;
		line-height: 1.5;
		-webkit-line-clamp: 10;
		line-clamp: 10;
	}

	.tag {
		color: var(--accent);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.chips li {
		padding: 4px 10px;
		border: 1px solid var(--line);
		border-radius: 999px;
		color: var(--muted);
		font-size: 12px;
	}

	.post-meta {
		display: flex;
		justify-content: space-between;
		color: var(--faint);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}

	.post-meta span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.post-cta {
		display: grid;
		gap: 28px;
		padding: 26px;
		background-image: linear-gradient(160deg, rgba(231, 185, 127, 0.16), rgba(231, 185, 127, 0.02));
	}

	.post-cta :global(.cta-logo) {
		font-size: 22px;
	}

	.cta-title {
		margin: 0;
		font-family: var(--serif);
		font-size: 2.6rem;
		line-height: 0.98;
	}

	.cta-title em {
		color: var(--accent);
	}

	.cta-handle {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--muted);
		font-size: 14px;
	}

	.cta-handle :global(svg) {
		transition: transform 0.5s var(--ease);
	}

	.post-cta:hover .cta-handle :global(svg) {
		transform: translateX(6px);
	}

	/* ── 頁尾 ── */
	.foot {
		display: flex;
		justify-content: space-between;
		padding-block: 28px 40px;
		border-top: 1px solid var(--line);
		color: var(--faint);
		font-size: 13px;
	}

	.foot a {
		color: inherit;
		text-decoration: none;
	}

	.foot a:hover {
		color: var(--ink);
	}

	/* ── RWD ── */
	@media (max-width: 900px) {
		.hero {
			grid-template-columns: 1fr;
			min-height: 0;
			padding-top: 32px;
		}

		.photo-tilt {
			aspect-ratio: 4 / 4.4;
		}
	}

	@media (max-width: 640px) {
		.shell {
			width: calc(100% - 32px);
		}

		.topbar {
			padding-block: 18px;
			font-size: 13px;
		}

		.link-title {
			font-size: 1.6rem;
		}

		.photo-tilt {
			border-radius: 22px;
		}

		.feed {
			padding-top: 40px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.star *,
		.star *::before,
		.star *::after {
			animation-duration: 0.001ms !important;
			transition-duration: 0.001ms !important;
		}
	}
</style>
