import { eq } from 'drizzle-orm';
import type { Db } from '../db';
import { globalConfig, notificationChannels, type NotificationChannel } from '../db/schema';
import type { EmailEnv } from './email';
import { escapeHtml, sendToChannel } from './dispatch';

/**
 * Sends an operational alert (refresh failure, undeliverable digest, …).
 *
 * Goes to the global channels. If none are configured it goes to every channel
 * that exists, because an unconfigured routing table is itself one of the
 * problems this alert exists to surface.
 */
export async function sendSystemAlert(
	db: Db,
	env: EmailEnv,
	title: string,
	problems: string[]
): Promise<{ delivered: number; errors: string[] }> {
	const [config] = await db.select().from(globalConfig).where(eq(globalConfig.id, 1)).limit(1);
	const all = await db.select().from(notificationChannels);
	const globalIds = new Set(config?.globalChannelIds ?? []);
	const global = all.filter((c) => globalIds.has(c.id));
	const targets: NotificationChannel[] = global.length > 0 ? global : all;

	const text = [`Vigiltra — ${title}`, '', ...problems.map((p) => `• ${p}`)].join('\n');
	const html = `<p><strong>Vigiltra — ${escapeHtml(title)}</strong></p><ul>${problems
		.map((p) => `<li>${escapeHtml(p)}</li>`)
		.join('')}</ul>`;
	const telegram = [
		`<b>Vigiltra</b> — ${escapeHtml(title)}`,
		'',
		...problems.map((p) => `• ${escapeHtml(p)}`)
	].join('\n');

	let delivered = 0;
	const errors: string[] = [];
	for (const channel of targets) {
		try {
			await sendToChannel(env, channel, {
				subject: `[Vigiltra] ⚠ ${title}`,
				text,
				html,
				telegram
			});
			delivered++;
		} catch (err) {
			errors.push(
				`${channel.type}:${channel.name}: ${err instanceof Error ? err.message : String(err)}`
			);
		}
	}
	return { delivered, errors };
}
