<script lang="ts">
	import { town } from '$lib/town/town.svelte';

	let { friends }: { friends: { name: string; url: string }[] } = $props();

	const load = <T,>(p: Promise<T>) =>
		p.catch((err) => {
			town.fail(err);
			return null;
		});
</script>

{#if town.layer === 'room'}
	{#await load(import('./Room.svelte')) then m}
		{#if m}<m.default />{/if}
	{/await}
{:else if town.layer === 'street'}
	{#await load(import('./Street.svelte')) then m}
		{#if m}<m.default {friends} />{/if}
	{/await}
{/if}
