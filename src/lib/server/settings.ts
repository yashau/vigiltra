import { env } from 'cloudflare:workers';

/**
 * Optional, non-secret Worker vars (wrangler.jsonc `vars`). Read loosely because
 * they are absent from the generated Env type when not configured.
 */
function optionalVar(name: string): string | undefined {
	const value = (env as unknown as Record<string, unknown>)[name];
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** Message rendering options: dashboard URL for links and the time zone for dates. */
export function messageOptions(): { appUrl?: string; timeZone?: string } {
	const appUrl = optionalVar('APP_URL')?.replace(/\/+$/, '');
	let timeZone = optionalVar('DISPLAY_TIMEZONE');
	if (timeZone) {
		try {
			new Intl.DateTimeFormat('en', { timeZone });
		} catch {
			timeZone = undefined;
		}
	}
	return { appUrl, timeZone };
}
