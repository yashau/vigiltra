import type { ThresholdSchedule } from '../db/schema';

const DAY_MS = 86_400_000;

/** Longest gap since the last completed run that a run will catch up on. */
export const MAX_CATCH_UP_DAYS = 7;

export function daysUntilExpiry(end: Date, now: Date): number {
	const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
	const nowUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	return Math.floor((endUtc - nowUtc) / DAY_MS);
}

/**
 * Whether a credential should be in today's digest.
 *
 * `gapDays` is the number of days since the last completed run (1 when the cron ran
 * yesterday). A threshold fires if the credential crossed it at any point in that
 * window, so a missed or failed cron run doesn't silently drop a warning: if the
 * 7-day run was missed, the next run still reports it.
 */
export function shouldFireToday(
	end: Date | null,
	schedule: ThresholdSchedule,
	now: Date = new Date(),
	gapDays = 1
): boolean {
	if (!end) return false;
	const days = daysUntilExpiry(end, now);
	if (days < 0 && schedule.notify_past_expiry) return true;
	const gap = Math.min(Math.max(1, Math.floor(gapDays)), MAX_CATCH_UP_DAYS);
	// Days-until-expiry was `days + gap` at the last run; fire for any threshold crossed since.
	return schedule.fires.some((t) => t >= days && t < days + gap);
}
