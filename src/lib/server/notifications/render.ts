// Builds every notification message: HTML email from the React Email templates in
// `../emails/`, and plain-text and Telegram bodies from the same wording.

import { render } from '@react-email/render';
import { createElement } from 'react';
import AlertEmail from '../emails/alert.tsx';
import ChannelTestEmail from '../emails/channel-test.tsx';
import DigestEmail from '../emails/digest.tsx';
import { escapeHtml, type ChannelMessage } from './dispatch';
import {
	ALERT_FOOTER,
	ALERT_HEADLINE,
	ALERT_INTRO,
	DIGEST_FOOTER,
	RENEW_STEPS,
	TEST_HEADLINE,
	credentialDetail,
	digestHeadline,
	digestIntro,
	digestSubject,
	entraLink,
	formatDate,
	formatDay,
	groupItems,
	kindLabel,
	relativeExpiry,
	testIntro,
	type DigestItem,
	type RenderOptions
} from './wording';

export type { DigestItem, RenderOptions } from './wording';

/** React cannot emit an HTML comment; the layout wraps Outlook's conditional CSS in <vg-raw>. */
async function toHtml(element: Parameters<typeof render>[0]): Promise<string> {
	const html = await render(element);
	return html.replace(/<vg-raw>([\s\S]*?)<\/vg-raw>/g, '$1');
}

export async function renderDigest(
	items: DigestItem[],
	opts: RenderOptions = {}
): Promise<ChannelMessage> {
	const tz = opts.timeZone || 'UTC';
	const groups = groupItems(items);
	const headline = digestHeadline(items);
	const intro = digestIntro(items, tz);

	const text: string[] = [headline, '', intro, ''];
	for (const g of groups) {
		text.push(`${g.title.toUpperCase()} (${g.items.length})`, '');
		for (const it of g.items) {
			const extra = credentialDetail(it);
			text.push(
				it.appName,
				`  ${kindLabel(it.kind)}${it.name ? ` "${it.name}"` : ''}${extra ? ` (${extra})` : ''}`,
				`  ${relativeExpiry(it.daysUntil)} — ${formatDate(it.endDateTime, tz)}`,
				`  Manage in Entra: ${entraLink(it)}`,
				''
			);
		}
	}
	text.push('HOW TO RENEW', ...RENEW_STEPS.map((s, i) => `${i + 1}. ${s}`), '');
	if (opts.appUrl) text.push(`Open the Vigiltra dashboard: ${opts.appUrl}`, '');
	text.push('—', ...DIGEST_FOOTER);

	const tg: string[] = [`<b>${escapeHtml(headline)}</b>`, '', escapeHtml(intro)];
	for (const g of groups) {
		tg.push('', `<b>${escapeHtml(g.title)}</b>`);
		for (const it of g.items) {
			const name = it.name ? ` “${escapeHtml(it.name)}”` : '';
			tg.push(
				`• <a href="${escapeHtml(entraLink(it))}">${escapeHtml(it.appName)}</a> — ${kindLabel(it.kind).toLowerCase()}${name}\n   ${escapeHtml(relativeExpiry(it.daysUntil))} · ${escapeHtml(formatDay(it.endDateTime, tz))}`
			);
		}
	}
	if (opts.appUrl) tg.push('', `<a href="${escapeHtml(opts.appUrl)}">Open Vigiltra</a>`);

	return {
		subject: digestSubject(items),
		text: text.join('\n'),
		html: await toHtml(createElement(DigestEmail, { items, appUrl: opts.appUrl, timeZone: tz })),
		telegram: tg.join('\n')
	};
}

export async function renderAlert(
	problems: string[],
	opts: RenderOptions = {}
): Promise<ChannelMessage> {
	const text = [
		ALERT_HEADLINE,
		'',
		ALERT_INTRO,
		'',
		...problems.map((p) => `• ${p}`),
		'',
		...(opts.appUrl ? [`Run history: ${opts.appUrl}/settings`, ''] : []),
		'—',
		...ALERT_FOOTER
	].join('\n');
	const telegram = [
		`<b>⚠️ ${escapeHtml(ALERT_HEADLINE)}</b>`,
		'',
		escapeHtml(ALERT_INTRO),
		'',
		...problems.map((p) => `• ${escapeHtml(p)}`),
		...(opts.appUrl ? ['', `<a href="${escapeHtml(opts.appUrl)}/settings">Run history</a>`] : [])
	].join('\n');
	return {
		subject: `[Vigiltra] ⚠ ${ALERT_HEADLINE}`,
		text,
		html: await toHtml(createElement(AlertEmail, { problems, appUrl: opts.appUrl })),
		telegram
	};
}

export async function renderTest(opts: RenderOptions = {}): Promise<ChannelMessage> {
	const sentAt = formatDate(opts.now ?? new Date(), opts.timeZone || 'UTC');
	const intro = testIntro(sentAt);
	return {
		subject: '[Vigiltra] Test message',
		text: `${TEST_HEADLINE}\n\n${intro}${opts.appUrl ? `\n\nDashboard: ${opts.appUrl}` : ''}`,
		html: await toHtml(createElement(ChannelTestEmail, { sentAt, appUrl: opts.appUrl })),
		telegram: `<b>✅ ${escapeHtml(TEST_HEADLINE)}</b>\n\n${escapeHtml(intro)}`
	};
}
