import { fail, type Actions } from '@sveltejs/kit';
import { asc, desc, eq } from 'drizzle-orm';
import {
	globalConfig,
	notificationChannels,
	notificationRuns,
	thresholdTemplates,
	toPublicChannel
} from '#lib/server/db/schema.ts';
import { env } from 'cloudflare:workers';
import { field } from '#lib/server/form.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const [templates, channelRows, [config], runs] = await Promise.all([
		locals.db.select().from(thresholdTemplates).orderBy(asc(thresholdTemplates.name)),
		locals.db.select().from(notificationChannels).orderBy(asc(notificationChannels.name)),
		locals.db.select().from(globalConfig).where(eq(globalConfig.id, 1)).limit(1),
		locals.db.select().from(notificationRuns).orderBy(desc(notificationRuns.runDate)).limit(14)
	]);
	const channels = channelRows.map(toPublicChannel);

	const diagnostics = {
		graph: !!(env.GRAPH_TENANT_ID && env.GRAPH_CLIENT_ID && env.GRAPH_CLIENT_SECRET),
		access: !!(env.ACCESS_AUD && env.ACCESS_TEAM_DOMAIN),
		cron: !!env.CRON_SECRET,
		email: !!env.SEND_EMAIL
	};

	return {
		templates,
		channels,
		defaultTemplateId: config?.defaultTemplateId ?? null,
		globalChannelIds: config?.globalChannelIds ?? [],
		runs,
		diagnostics
	};
};

export const actions: Actions = {
	updateDefaults: async ({ request, locals }) => {
		const form = await request.formData();
		const defaultTemplateId = field(form, 'defaultTemplateId');
		const channelIds = form
			.getAll('globalChannelIds')
			.filter((v): v is string => typeof v === 'string');

		if (!defaultTemplateId) return fail(400, { error: 'Default template is required' });

		const [template] = await locals.db
			.select()
			.from(thresholdTemplates)
			.where(eq(thresholdTemplates.id, defaultTemplateId))
			.limit(1);
		if (!template) return fail(400, { error: 'Selected default template does not exist' });

		if (channelIds.length > 0) {
			const rows = await locals.db
				.select({ id: notificationChannels.id })
				.from(notificationChannels);
			const known = new Set(rows.map((r) => r.id));
			for (const id of channelIds) {
				if (!known.has(id)) return fail(400, { error: `Unknown channel id: ${id}` });
			}
		}

		await locals.db
			.update(globalConfig)
			.set({ defaultTemplateId, globalChannelIds: channelIds })
			.where(eq(globalConfig.id, 1));

		return { success: true };
	}
};
