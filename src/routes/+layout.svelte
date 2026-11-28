<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import AppShell from '#lib/components/app-shell.svelte';
	import { Toaster } from '#lib/components/ui/sonner/index.ts';
	import { ModeWatcher } from 'mode-watcher';

	let { children, data } = $props();
</script>

<svelte:head>
	<title>Vigiltra</title>
	<link rel="icon" href={favicon} />
</svelte:head>
<ModeWatcher />
<Toaster richColors position="top-right" />

<AppShell>
	{#if !data.notificationsRouted}
		<div
			role="alert"
			class="mb-6 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
		>
			<strong>No notifications will be sent.</strong> No notification channel is assigned. Turn one
			on under
			<a href="/settings" class="font-medium underline">Settings → Global notification channels</a>.
		</div>
	{/if}
	{@render children()}
</AppShell>
