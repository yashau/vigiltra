import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { max } from 'drizzle-orm';
import { timingSafeEqual } from '#lib/server/crypto.ts';
import { appRegistrations } from '#lib/server/db/schema.ts';
import { refreshGraphCache } from '#lib/server/graph/refresh.ts';
import { sendSystemAlert } from '#lib/server/notifications/alerts.ts';
import { messageOptions } from '#lib/server/settings.ts';
import { runDigest, type DigestResult } from '#lib/server/notifications/digest.ts';
import type { RequestHandler } from './$types';

function message(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

/**
 * Daily job: refresh the Graph cache, send the digest, and alert on anything that
 * went wrong. Responds non-2xx when there was a problem so the scheduled handler
 * throws and the run shows as failed in the Cloudflare dashboard.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const provided = request.headers.get('x-cron-secret');
	if (!env.CRON_SECRET || !provided || !timingSafeEqual(provided, env.CRON_SECRET)) {
		throw error(401, 'Invalid cron secret');
	}

	const problems: string[] = [];
	const delivery = { SEND_EMAIL: env.SEND_EMAIL, ...messageOptions() };

	let refreshError: string | null = null;
	try {
		await refreshGraphCache(locals.db, {
			GRAPH_TENANT_ID: env.GRAPH_TENANT_ID,
			GRAPH_CLIENT_ID: env.GRAPH_CLIENT_ID,
			GRAPH_CLIENT_SECRET: env.GRAPH_CLIENT_SECRET
		});
	} catch (err) {
		refreshError = message(err);
		const [row] = await locals.db
			.select({ at: max(appRegistrations.refreshedAt) })
			.from(appRegistrations);
		const cachedAt = row?.at ? row.at.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : null;
		problems.push(
			`Microsoft Graph refresh failed: ${refreshError.slice(0, 300)}. ` +
				(cachedAt
					? `Today's digest used the cache from ${cachedAt}; apps deleted or credentials rotated since then are not reflected.`
					: 'There is no cached data, so nothing can be monitored until a refresh succeeds.') +
				' Check the Graph reader secret (GRAPH_CLIENT_SECRET) and its admin consent.'
		);
	}

	let digest: DigestResult | null = null;
	try {
		digest = await runDigest(locals.db, delivery);
		for (const e of digest.errors) problems.push(`Digest: ${e}`);
	} catch (err) {
		problems.push(`Digest run failed: ${message(err)}`);
	}

	let alert: { delivered: number; errors: string[] } | null = null;
	if (problems.length > 0) {
		try {
			alert = await sendSystemAlert(locals.db, delivery, problems);
		} catch (err) {
			alert = { delivered: 0, errors: [message(err)] };
		}
	}

	return Response.json(
		{ ok: problems.length === 0, refreshError, digest, problems, alert },
		{ status: problems.length === 0 ? 200 : 500 }
	);
};
