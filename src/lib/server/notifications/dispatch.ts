import type { EmailChannelConfig, NotificationChannel, TelegramChannelConfig } from '../db/schema';
import { sendEmailMessage, type EmailEnv } from './email';
import { sendTelegramMessage } from './telegram';

export type ChannelMessage = {
	subject: string;
	text: string;
	html: string;
	/** Telegram HTML-flavoured body. */
	telegram: string;
};

export async function sendToChannel(
	env: EmailEnv,
	channel: NotificationChannel,
	message: ChannelMessage
): Promise<void> {
	if (channel.type === 'email') {
		await sendEmailMessage(
			env,
			channel.config as EmailChannelConfig,
			message.subject,
			message.text,
			message.html
		);
	} else if (channel.type === 'telegram') {
		await sendTelegramMessage(channel.config as TelegramChannelConfig, message.telegram);
	} else {
		throw new Error(`Unknown channel type: ${String(channel.type)}`);
	}
}

export function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}
