import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import type { Db } from '../db';
import {
	appRegistrations,
	appRegOverrides,
	credentials,
	globalConfig,
	notificationChannels,
	notificationRuns,
	thresholdTemplates,
	type Credential,
	type NotificationChannel,
	type ThresholdSchedule
} from '../db/schema';
import { sendToChannel } from './dispatch';
import type { EmailEnv } from './email';
import { renderDigest, type DigestItem, type RenderOptions } from './render';
import { daysUntilExpiry, shouldFireToday } from './schedule';

/** Every digest lists all credentials expired or expiring within this many days. */
export const DIGEST_WINDOW_DAYS = 30;

export type DigestEnv = EmailEnv & Pick<RenderOptions, 'appUrl' | 'timeZone'>;

type AppContext = {
	displayName: string;
	appId: string;
	objectId: string;
	kind: 'app_registration' | 'enterprise_app';
	monitoringEnabled: boolean;
	template: ThresholdSchedule;
	channelIds: string[];
};

export type DigestResult = {
	firedCredentials: number;
	/** Credentials that matched a threshold today but had no channel to go to. */
	unroutedCredentials: number;
	channelsHit: number;
	errors: string[];
	skipped: boolean;
};

export function runDateUtc(now: Date = new Date()): string {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
		.toISOString()
		.slice(0, 10);
}

export async function runDigest(
	db: Db,
	env: DigestEnv,
	now: Date = new Date()
): Promise<DigestResult> {
	const runDate = runDateUtc(now);

	const [existing] = await db
		.select()
		.from(notificationRuns)
		.where(eq(notificationRuns.runDate, runDate))
		.limit(1);

	if (existing?.status === 'completed') {
		return {
			firedCredentials: 0,
			unroutedCredentials: 0,
			channelsHit: 0,
			errors: [],
			skipped: true
		};
	}

	await db
		.insert(notificationRuns)
		.values({ runDate, status: 'pending', startedAt: now })
		.onConflictDoUpdate({
			target: notificationRuns.runDate,
			set: { status: 'pending', startedAt: now, summary: null, completedAt: null }
		});

	// Catch up on thresholds crossed since the last completed run, so a missed or
	// failed cron day doesn't drop that day's warnings.
	const [previous] = await db
		.select({ runDate: notificationRuns.runDate })
		.from(notificationRuns)
		.where(and(eq(notificationRuns.status, 'completed'), lt(notificationRuns.runDate, runDate)))
		.orderBy(desc(notificationRuns.runDate))
		.limit(1);
	const gapDays = previous
		? Math.round((Date.parse(runDate) - Date.parse(previous.runDate)) / 86_400_000)
		: 1;

	const errors: string[] = [];

	try {
		const [config] = await db.select().from(globalConfig).where(eq(globalConfig.id, 1)).limit(1);
		if (!config?.defaultTemplateId) {
			throw new Error('No default threshold template configured');
		}

		const allTemplates = await db.select().from(thresholdTemplates);
		const templateById = new Map(allTemplates.map((t) => [t.id, t.schedule]));
		const defaultTemplate = templateById.get(config.defaultTemplateId);
		if (!defaultTemplate) throw new Error('Default threshold template missing');

		const apps = await db.select().from(appRegistrations);
		const overrides = await db.select().from(appRegOverrides);
		const overrideByApp = new Map(overrides.map((o) => [o.appObjectId, o]));

		const appCtx: AppContext[] = apps.map((a) => {
			const ov = overrideByApp.get(a.objectId);
			const template = (ov?.templateId && templateById.get(ov.templateId)) || defaultTemplate;
			const channelIds = ov?.channelOverrideIds ?? config.globalChannelIds;
			return {
				displayName: a.displayName,
				appId: a.appId,
				objectId: a.objectId,
				kind: a.kind,
				monitoringEnabled: ov?.monitoringEnabled ?? true,
				template,
				channelIds
			};
		});

		// Load everything and filter in JS: an `IN (...)` over every app ID would hit
		// D1's 100-variable limit on larger tenants.
		const monitored = new Set(appCtx.filter((c) => c.monitoringEnabled).map((c) => c.objectId));
		const allCreds = (await db.select().from(credentials)).filter((c) =>
			monitored.has(c.appObjectId)
		);

		const credsByApp = new Map<string, Credential[]>();
		for (const c of allCreds) {
			const arr = credsByApp.get(c.appObjectId) ?? [];
			arr.push(c);
			credsByApp.set(c.appObjectId, arr);
		}

		// Each digest lists every credential that has expired or expires within
		// DIGEST_WINDOW_DAYS, but a channel is only sent one on a day when at least one
		// of its credentials reaches a reminder day on its template.
		const byChannel = new Map<string, { items: DigestItem[]; due: number }>();
		let totalFired = 0;
		const unroutedApps = new Set<string>();
		let unrouted = 0;

		for (const ctx of appCtx) {
			if (!ctx.monitoringEnabled) continue;
			const creds = credsByApp.get(ctx.objectId) ?? [];
			for (const cred of creds) {
				if (cred.superseded || !cred.endDateTime) continue;
				const daysUntil = daysUntilExpiry(cred.endDateTime, now);
				const due = shouldFireToday(cred.endDateTime, ctx.template, now, gapDays);
				const inWindow = daysUntil <= DIGEST_WINDOW_DAYS;
				if (!due && !inWindow) continue;
				if (due) totalFired++;
				if (ctx.channelIds.length === 0) {
					// Due but nowhere to go. Count it so the run is reported as failed
					// instead of silently "completed".
					if (due) {
						unrouted++;
						unroutedApps.add(ctx.displayName);
					}
					continue;
				}
				const item: DigestItem = {
					appName: ctx.displayName,
					appId: ctx.appId,
					appObjectId: ctx.objectId,
					appKind: ctx.kind,
					kind: cred.kind,
					name: cred.displayName,
					hint: cred.hint,
					customKeyIdentifier: cred.customKeyIdentifier,
					endDateTime: cred.endDateTime,
					daysUntil,
					dueToday: due
				};
				for (const channelId of ctx.channelIds) {
					const entry = byChannel.get(channelId) ?? { items: [], due: 0 };
					entry.items.push(item);
					if (due) entry.due++;
					byChannel.set(channelId, entry);
				}
			}
		}
		for (const [channelId, entry] of byChannel) {
			if (entry.due === 0) byChannel.delete(channelId);
		}

		const channelIds = [...byChannel.keys()];
		const channelRows: NotificationChannel[] =
			channelIds.length === 0
				? []
				: await db
						.select()
						.from(notificationChannels)
						.where(inArray(notificationChannels.id, channelIds));
		const channelById = new Map(channelRows.map((c) => [c.id, c]));

		if (unrouted > 0) {
			const names = [...unroutedApps].slice(0, 10).join(', ');
			const more = unroutedApps.size > 10 ? ` and ${unroutedApps.size - 10} more` : '';
			errors.push(
				`${unrouted} credential${unrouted === 1 ? '' : 's'} hit a threshold today but no notification channel is assigned (${names}${more}). Enable a channel under Settings → Global notification channels.`
			);
		}

		let channelsHit = 0;
		for (const [channelId, { items }] of byChannel) {
			const channel = channelById.get(channelId);
			if (!channel) {
				errors.push(`Channel ${channelId} not found`);
				continue;
			}
			try {
				await sendToChannel(env, channel, await renderDigest(items, { ...env, now }));
				channelsHit++;
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				errors.push(`${channel.type}:${channel.name}: ${message}`);
			}
		}

		await db
			.update(notificationRuns)
			.set({
				status: errors.length > 0 ? 'failed' : 'completed',
				completedAt: new Date(),
				summary: {
					credentials_fired: totalFired,
					credentials_unrouted: unrouted,
					channels_hit: channelsHit,
					errors
				}
			})
			.where(eq(notificationRuns.runDate, runDate));

		return {
			firedCredentials: totalFired,
			unroutedCredentials: unrouted,
			channelsHit,
			errors,
			skipped: false
		};
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		await db
			.update(notificationRuns)
			.set({
				status: 'failed',
				completedAt: new Date(),
				summary: { credentials_fired: 0, channels_hit: 0, errors: [message] }
			})
			.where(eq(notificationRuns.runDate, runDate));
		throw err;
	}
}
