import type { EmailChannelConfig } from '../db/schema';

export type EmailEnv = {
	SEND_EMAIL?: SendEmail;
};

/** Display name on outgoing mail when the channel's `from` doesn't give one. */
export const DEFAULT_SENDER_NAME = 'Vigiltra';

/**
 * The sender as name + address, so mail clients show "Vigiltra" rather than the bare
 * address. A `from` written as `Name <address>` keeps its own name.
 */
export function senderAddress(from: string): EmailAddress {
	const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
	if (match) {
		return { name: match[1].trim() || DEFAULT_SENDER_NAME, email: match[2].trim() };
	}
	return { name: DEFAULT_SENDER_NAME, email: from.trim() };
}

export async function sendEmailMessage(
	env: EmailEnv,
	config: EmailChannelConfig,
	subject: string,
	textBody: string,
	htmlBody: string
): Promise<void> {
	if (!env.SEND_EMAIL) {
		throw new Error(
			'SEND_EMAIL binding not configured. Add a Cloudflare Email Sending binding to wrangler.jsonc.'
		);
	}

	await env.SEND_EMAIL.send({
		from: senderAddress(config.from),
		to: config.to,
		subject,
		text: textBody,
		html: htmlBody
	});
}
