// Wording and formatting shared by every notification format (email, plain text,
// Telegram). Pure functions only: no rendering, no I/O.

export type DigestItem = {
	appName: string;
	appId: string;
	appObjectId: string;
	appKind: 'app_registration' | 'enterprise_app';
	kind: 'secret' | 'certificate';
	/** Credential description from Entra, if any. */
	name: string | null;
	/** First characters of a client secret, as Graph reports them. */
	hint: string | null;
	/** Graph `customKeyIdentifier` (certificate thumbprint, base64 or hex). */
	customKeyIdentifier: string | null;
	endDateTime: Date | null;
	daysUntil: number;
	/** Reached a reminder day on its template today (the reason this digest went out). */
	dueToday?: boolean;
};

export type RenderOptions = {
	/** Base URL of this Vigiltra instance, for dashboard links. */
	appUrl?: string;
	/** IANA time zone for dates in messages. Defaults to UTC. */
	timeZone?: string;
	now?: Date;
};

export type Urgency = 'expired' | 'critical' | 'soon' | 'upcoming';

export const GROUPS: Array<{ key: Urgency; title: string }> = [
	{ key: 'expired', title: 'Expired' },
	{ key: 'critical', title: 'Expiring within 7 days' },
	{ key: 'soon', title: 'Expiring within 30 days' },
	{ key: 'upcoming', title: 'Coming up' }
];

export function urgency(days: number): Urgency {
	if (days < 0) return 'expired';
	if (days <= 7) return 'critical';
	if (days <= 30) return 'soon';
	return 'upcoming';
}

export function groupItems(items: DigestItem[]) {
	const sorted = sortItems(items);
	return GROUPS.map((g) => ({
		...g,
		items: sorted.filter((i) => urgency(i.daysUntil) === g.key)
	})).filter((g) => g.items.length > 0);
}

export function sortItems(items: DigestItem[]): DigestItem[] {
	return [...items].sort((a, b) => a.daysUntil - b.daysUntil || a.appName.localeCompare(b.appName));
}

export function kindLabel(kind: DigestItem['kind']): string {
	return kind === 'secret' ? 'Client secret' : 'Certificate';
}

export function relativeExpiry(days: number): string {
	if (days < -1) return `Expired ${-days} days ago`;
	if (days === -1) return 'Expired yesterday';
	if (days === 0) return 'Expires today';
	if (days === 1) return 'Expires tomorrow';
	return `Expires in ${days} days`;
}

function shortRelative(days: number): string {
	if (days < 0) return 'expired';
	if (days === 0) return 'today';
	if (days === 1) return 'tomorrow';
	return `in ${days} days`;
}

export function formatDate(d: Date | null, timeZone = 'UTC'): string {
	if (!d) return 'no expiry date';
	return new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
		timeZone,
		timeZoneName: 'short'
	}).format(d);
}

export function formatDay(d: Date | null, timeZone = 'UTC'): string {
	if (!d) return 'no expiry date';
	return new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone
	}).format(d);
}

/** Certificate thumbprint as uppercase hex, shortened to `AAAAAAAA…BBBB`. */
export function shortThumbprint(customKeyIdentifier: string | null): string | null {
	if (!customKeyIdentifier) return null;
	let hex: string | null = null;
	if (/^[0-9a-f]{40}([0-9a-f]{24})?$/i.test(customKeyIdentifier)) {
		hex = customKeyIdentifier;
	} else {
		try {
			const bytes = Uint8Array.from(atob(customKeyIdentifier), (c) => c.charCodeAt(0));
			if (bytes.length === 20 || bytes.length === 32) {
				hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
			}
		} catch {
			// not base64
		}
	}
	if (!hex) return null;
	hex = hex.toUpperCase();
	return `${hex.slice(0, 8)}…${hex.slice(-4)}`;
}

/** Secondary detail that helps identify the credential: secret hint or cert thumbprint. */
export function credentialDetail(item: DigestItem): string | null {
	if (item.kind === 'secret') return item.hint ? `starts with ${item.hint}…` : null;
	const tp = shortThumbprint(item.customKeyIdentifier);
	return tp ? `thumbprint ${tp}` : null;
}

/** Deep link to where the credential is managed in the Entra admin center. */
export function entraLink(item: DigestItem): string {
	const appId = encodeURIComponent(item.appId);
	if (item.appKind === 'enterprise_app') {
		const objectId = encodeURIComponent(item.appObjectId);
		return `https://entra.microsoft.com/#view/Microsoft_AAD_IAM/ManagedAppMenuBlade/~/SignOn/objectId/${objectId}/appId/${appId}`;
	}
	return `https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationMenuBlade/~/Credentials/appId/${appId}`;
}

export function capitalize(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

function plural(n: number, one: string, many = `${one}s`): string {
	return `${n} ${n === 1 ? one : many}`;
}

export function digestSubject(items: DigestItem[]): string {
	const sorted = sortItems(items);
	if (sorted.length === 1) {
		const it = sorted[0];
		const what = `${kindLabel(it.kind).toLowerCase()} for ${it.appName}`;
		const when =
			it.daysUntil < 0
				? `expired ${it.daysUntil === -1 ? 'yesterday' : `${-it.daysUntil} days ago`}`
				: `expires ${shortRelative(it.daysUntil)}`;
		return `[Vigiltra] ${capitalize(what)} ${when}`;
	}
	const expired = sorted.filter((i) => i.daysUntil < 0).length;
	const first = sorted.find((i) => i.daysUntil >= 0);
	const parts: string[] = [];
	if (expired > 0) parts.push(`${expired} expired`);
	if (first) parts.push(`next: ${first.appName} ${shortRelative(first.daysUntil)}`);
	return `[Vigiltra] ${sorted.length} Entra credentials need attention — ${parts.join(', ')}`;
}

export function digestHeadline(items: DigestItem[]): string {
	if (items.length === 1) {
		return items[0].daysUntil < 0
			? 'An app credential in Entra has expired'
			: 'An app credential in Entra is expiring soon';
	}
	return 'You have app credentials expiring in Entra';
}

function credentialPhrase(it: DigestItem): string {
	const what = it.kind === 'secret' ? 'client secret' : 'certificate';
	return it.name ? `the ${what} “${it.name}” on ${it.appName}` : `a ${what} on ${it.appName}`;
}

export const GREETING = 'Hi team — a quick heads up: ';

export function digestIntro(items: DigestItem[], timeZone = 'UTC'): string {
	const sorted = sortItems(items);
	if (sorted.length === 1) {
		const it = sorted[0];
		const date = formatDay(it.endDateTime, timeZone);
		if (it.daysUntil < 0) {
			return `${GREETING}${credentialPhrase(it)} expired on ${date}. Anything still using it can no longer sign in, so it needs replacing as soon as possible.`;
		}
		return `${GREETING}${credentialPhrase(it)} ${relativeExpiry(it.daysUntil).toLowerCase()} (${date}). Once it lapses, whatever uses it will stop being able to sign in, so now is a good time to rotate it.`;
	}
	const expired = sorted.filter((i) => i.daysUntil < 0).length;
	const upcoming = sorted.length - expired;
	const parts: string[] = [];
	if (upcoming > 0) {
		parts.push(
			`${plural(upcoming, 'app credential')} in Microsoft Entra ${upcoming === 1 ? 'is' : 'are'} expiring in the next 30 days`
		);
	}
	if (expired > 0) parts.push(`${expired} ${expired === 1 ? 'has' : 'have'} already expired`);
	return `${GREETING}${parts.join(', and ')}. When a secret or certificate lapses, the app that relies on it stops being able to sign in, so it’s worth rotating these before the dates below.`;
}

export const RENEW_STEPS = [
	'Open the app in Entra and add a new secret or certificate.',
	'Update the app or service that uses it with the new value.',
	'Delete the old one — Vigiltra stops reminding as soon as a newer credential exists.'
];

export const DIGEST_FOOTER = [
	'You’re receiving this because this address is a Vigiltra notification channel.',
	'Reminders go out 30 and 14 days before a credential expires, then daily from 7 days out, and every email lists everything due in the next 30 days.'
];

export const ALERT_HEADLINE = 'Vigiltra’s daily check ran into a problem';
export const ALERT_INTRO =
	'Hi team — today’s credential check didn’t go cleanly. Until this is sorted out, expiry reminders may be missing or based on stale data. Here’s what went wrong:';
export const ALERT_FOOTER = [
	'This alert goes to the global notification channels, or to every channel if none is global.',
	'It repeats on each daily run until the problem is resolved.'
];

export const TEST_HEADLINE = 'This notification channel is working';
export function testIntro(sentAt: string): string {
	return `Hi team — this is a test message from Vigiltra, sent ${sentAt}. If you can read this, expiry reminders for your Microsoft Entra app credentials will reach this channel.`;
}
