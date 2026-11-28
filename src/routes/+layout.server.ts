import { eq, isNotNull } from 'drizzle-orm';
import { appRegOverrides, globalConfig } from '#lib/server/db/schema.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const [config] = await locals.db
		.select({ globalChannelIds: globalConfig.globalChannelIds })
		.from(globalConfig)
		.where(eq(globalConfig.id, 1))
		.limit(1);
	const overrides = await locals.db
		.select({ ids: appRegOverrides.channelOverrideIds })
		.from(appRegOverrides)
		.where(isNotNull(appRegOverrides.channelOverrideIds));

	const routed =
		(config?.globalChannelIds.length ?? 0) > 0 || overrides.some((o) => (o.ids?.length ?? 0) > 0);

	return { notificationsRouted: routed };
};
