import { describe, expect, it } from 'vite-plus/test';
import { daysUntilExpiry, shouldFireToday } from './schedule';

const schedule = { fires: [30, 14, 7, 3, 1, 0], notify_past_expiry: true };
const now = new Date('2026-11-28T09:00:00Z');
const inDays = (d: number) => new Date(Date.UTC(2026, 10, 28 + d, 15));

describe('daysUntilExpiry', () => {
	it('counts whole UTC days', () => {
		expect(daysUntilExpiry(inDays(2), now)).toBe(2);
		expect(daysUntilExpiry(inDays(0), now)).toBe(0);
		expect(daysUntilExpiry(inDays(-1), now)).toBe(-1);
	});
});

describe('shouldFireToday', () => {
	it('fires only on threshold days when the cron ran yesterday', () => {
		expect(shouldFireToday(inDays(7), schedule, now)).toBe(true);
		expect(shouldFireToday(inDays(6), schedule, now)).toBe(false);
		expect(shouldFireToday(inDays(31), schedule, now)).toBe(false);
	});

	it('catches up on a threshold crossed during missed days', () => {
		// 7-day threshold was yesterday; yesterday's run was missed (gap = 2).
		expect(shouldFireToday(inDays(6), schedule, now, 2)).toBe(true);
		// Nothing crossed between 12 and 13 days out.
		expect(shouldFireToday(inDays(12), schedule, now, 2)).toBe(false);
	});

	it('caps catch-up at a week', () => {
		expect(shouldFireToday(inDays(20), schedule, now, 30)).toBe(false);
		expect(shouldFireToday(inDays(25), schedule, now, 30)).toBe(true);
	});

	it('handles expired credentials', () => {
		expect(shouldFireToday(inDays(-3), schedule, now)).toBe(true);
		const quiet = { fires: [0], notify_past_expiry: false };
		expect(shouldFireToday(inDays(-3), quiet, now)).toBe(false);
		// Expired during a missed day: still reported once.
		expect(shouldFireToday(inDays(-1), quiet, now, 2)).toBe(true);
	});

	it('ignores credentials without an end date', () => {
		expect(shouldFireToday(null, schedule, now)).toBe(false);
	});
});
