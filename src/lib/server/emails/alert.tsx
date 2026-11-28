import { ALERT_FOOTER, ALERT_HEADLINE, ALERT_INTRO } from '../notifications/wording.ts';
import { Layout, Note, Paragraph } from './_shared/layout.tsx';

export type AlertEmailProps = {
	problems: string[];
	appUrl?: string;
};

export default function AlertEmail({ problems, appUrl }: AlertEmailProps) {
	return (
		<Layout
			subject={`[Vigiltra] ⚠ ${ALERT_HEADLINE}`}
			preheader={problems[0]?.slice(0, 140) ?? ALERT_HEADLINE}
			eyebrow="Daily check"
			status={{ label: 'Action needed', tone: 'destructive' }}
			headline={ALERT_HEADLINE}
			action={appUrl ? { url: `${appUrl}/settings`, label: 'View run history' } : undefined}
			footerReason={ALERT_FOOTER.join(' ')}
			appUrl={appUrl}
		>
			<Paragraph>{ALERT_INTRO}</Paragraph>
			{problems.map((p, i) => (
				<Note
					key={p}
					tone="destructive"
					label={problems.length > 1 ? `Problem ${i + 1}` : 'Problem'}
				>
					{p}
				</Note>
			))}
		</Layout>
	);
}

AlertEmail.PreviewProps = {
	appUrl: 'https://vigiltra.example.com',
	problems: [
		"Microsoft Graph refresh failed: Graph token request failed (401): invalid_client. Today's digest used the cache from 2026-11-27 09:00 UTC.",
		'Digest: email:Ops Team: destination address not verified'
	]
} satisfies AlertEmailProps;
