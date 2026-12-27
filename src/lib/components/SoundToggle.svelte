<script lang="ts">
	import { sound } from '$lib/town/sound.svelte';
</script>

<button
	aria-label="環境音"
	aria-pressed={sound.on}
	title={sound.on ? '關掉環境音（M）' : '打開環境音（M）'}
	onclick={() => sound.toggle()}
>
	<svg viewBox="0 0 14 12" width="21" height="18" shape-rendering="crispEdges" aria-hidden="true">
		<path d="M1 4h2v4H1zM3 3h2v6H3zM5 1h2v10H5z" />
		{#if sound.on}
			<path d="M9 4h1v4H9zM11 2h1v1h-1zM12 3h1v6h-1zM11 9h1v1h-1z" />
		{:else}
			<path d="M9 4h1v1H9zM10 5h1v2h-1zM9 7h1v1H9zM11 4h1v1h-1zM11 7h1v1h-1z" />
		{/if}
	</svg>
</button>

<style>
	button {
		display: grid;
		place-items: center;
		flex: none;
		min-width: 40px;
		padding: 0 8px;
		border: 1px solid rgba(255, 255, 255, 0.25);
		background: #000;
		color: #a0aca6;
		cursor: pointer;
		touch-action: manipulation;
	}

	button:hover,
	button[aria-pressed='true'] {
		color: var(--line, #4fd8a0);
		border-color: currentColor;
	}

	button:focus-visible {
		outline: 2px solid var(--line, #4fd8a0);
		outline-offset: 1px;
	}

	svg {
		fill: currentColor;
	}
</style>
