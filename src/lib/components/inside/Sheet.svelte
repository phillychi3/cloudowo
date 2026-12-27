<script lang="ts">
	import { listPosts, readPost, type Post } from '$lib/town/blog';

	/** 文章的字和圖；紙和光線由引擎畫，這裡用相乘疊上去 */
	let { item, open }: { item: string; open: (item: string, replace?: boolean) => void } = $props();

	let posts = $state.raw<Post[]>([]);
	let failed = $state(false);
	let sheet: HTMLElement;

	listPosts().then(
		(list) => (posts = list),
		() => (failed = true)
	);

	const at = $derived(posts.findIndex((p) => p.url === item));
	const post = $derived(posts[at]);
	const body = $derived(post && readPost(post.url));

	function turn(step: number) {
		open(posts[at + step].url, true);
		sheet.scrollTo(0, 0);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<article class="sheet" bind:this={sheet} tabindex="0">
	{#if post}
		<header>
			<p class="meta">{post.date}</p>
			<h2>{post.title}</h2>
		</header>
		{#await body}
			<p role="status">正在攤開這張紙…</p>
		{:then html}
			<!-- readPost 只留下允許的標籤和屬性 -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			<div class="prose">{@html html}</div>
		{:catch}
			<p role="status">這張紙受潮了，讀不出來。</p>
		{/await}
		<footer>
			{#if at > 0}
				<button onclick={() => turn(-1)}><small>較新</small>{posts[at - 1].title}</button>
			{/if}
			{#if at < posts.length - 1}
				<button onclick={() => turn(1)}><small>較舊</small>{posts[at + 1].title}</button>
			{/if}
			<a href={post.url} target="_blank" rel="noopener">到部落格看這篇 ↗</a>
		</footer>
	{:else}
		<p role="status">{failed ? '讀不到布告欄。' : '正在找那張紙…'}</p>
	{/if}
</article>

<style>
	.sheet {
		width: 100%;
		height: 100%;
		box-sizing: border-box;
		overflow: hidden auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		scrollbar-color: #a08a5c transparent;
		padding: clamp(20px, 5%, 52px);
		outline: none;
		/* 街道關掉了選字，文章要能選 */
		user-select: text;
		-webkit-user-select: text;
		-webkit-touch-callout: default;
		color: #1d150c;
		font-family: 'Noto Sans TC', 'Microsoft JhengHei', 'PingFang TC', sans-serif;
		font-size: 17px;
		font-weight: 500;
		line-height: 1.85;
	}

	h2 {
		margin: 0;
		font-weight: 900;
	}

	.sheet header {
		margin-bottom: 28px;
		padding-bottom: 18px;
		border-bottom: 3px solid #2b241a;
	}

	.sheet h2 {
		font-size: clamp(24px, 4vw, 34px);
		line-height: 1.3;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	.meta {
		margin: 0 0 6px;
		color: #75603c;
		font-size: 14px;
	}

	.sheet footer {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 48px;
		padding-top: 20px;
		border-top: 3px solid #2b241a;
	}

	.sheet footer button {
		flex: 1 1 220px;
		display: grid;
		gap: 2px;
		padding: 10px 14px;
		border: 2px solid #b8a67c;
		background: none;
		color: inherit;
		font: inherit;
		line-height: 1.5;
		text-align: left;
		cursor: pointer;
	}

	.sheet footer button:hover {
		border-color: #2b241a;
	}

	.sheet footer small {
		color: #75603c;
		font-size: 12px;
	}

	.sheet footer a {
		flex-basis: 100%;
		padding-top: 8px;
		color: #8a3324;
		text-underline-offset: 3px;
	}

	.prose {
		overflow-wrap: anywhere;
	}

	.prose :global(p) {
		margin: 0 0 1.1em;
	}

	.prose :global(:is(h1, h2, h3, h4)) {
		margin: 1.9em 0 0.6em;
		font-weight: 800;
		line-height: 1.4;
	}

	.prose :global(h1) {
		font-size: 25px;
	}

	.prose :global(h2) {
		font-size: 22px;
	}

	.prose :global(:is(h3, h4)) {
		font-size: 18px;
	}

	.prose :global(a) {
		color: #8a3324;
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.prose :global(img) {
		display: block;
		width: auto;
		max-width: 100%;
		height: auto;
		max-height: 72vh;
		margin: 1.4em auto;
		padding: 8px;
		background: #fff;
		border: 2px solid #b8a67c;
	}

	.prose :global(:is(ul, ol)) {
		margin: 0 0 1.1em;
		padding-left: 1.6em;
	}

	.prose :global(ul) {
		list-style: square;
	}

	.prose :global(ol) {
		list-style: decimal;
	}

	.prose :global(:is(pre, code)) {
		font-family: 'Noto Sans Mono', Consolas, monospace;
		font-size: 14px;
	}

	.prose :global(code) {
		padding: 1px 5px;
		background: #e0d5b8;
	}

	.prose :global(pre) {
		margin: 0 0 1.3em;
		padding: 14px 16px;
		overflow-x: auto;
		background: #d9caa2;
		border-left: 4px solid #7a5a30;
		line-height: 1.6;
		overflow-wrap: normal;
	}

	.prose :global(blockquote) {
		margin: 0 0 1.1em;
		padding-left: 1em;
		border-left: 4px solid #b8a67c;
		color: #54472f;
	}

	.prose :global(hr) {
		margin: 2em 0;
		border: 0;
		border-top: 2px dashed #b8a67c;
	}

	.prose :global(table) {
		display: block;
		max-width: 100%;
		overflow-x: auto;
		border-collapse: collapse;
		margin-bottom: 1.3em;
	}

	.prose :global(:is(th, td)) {
		padding: 5px 11px;
		border: 1px solid #b8a67c;
	}

</style>
