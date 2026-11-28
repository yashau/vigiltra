import { TEST_HEADLINE, testIntro } from '../notifications/wording.ts';
import { Layout, Paragraph } from './_shared/layout.tsx';

export type ChannelTestEmailProps = {
	sentAt: string;
	appUrl?: string;
};

export default function ChannelTestEmail({ sentAt, appUrl }: ChannelTestEmailProps) {
	return (
		<Layout
			subject="[Vigiltra] Test message"
			preheader="Your Vigiltra notification channel is set up correctly."
			eyebrow="Notification channel"
			status={{ label: 'Test', tone: 'success' }}
			headline={TEST_HEADLINE}
			action={appUrl ? { url: appUrl, label: 'Open the Vigiltra dashboard' } : undefined}
			footerReason="You’re receiving this because someone pressed “Send test” on the Channels page."
			appUrl={appUrl}
		>
			<Paragraph>{testIntro(sentAt)}</Paragraph>
		</Layout>
	);
}

ChannelTestEmail.PreviewProps = {
	sentAt: '28 Nov 2026, 14:00 GMT+5',
	appUrl: 'https://vigiltra.example.com'
} satisfies ChannelTestEmailProps;
