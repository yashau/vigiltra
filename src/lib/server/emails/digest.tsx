import { Link, Section } from 'react-email';
import {
	DIGEST_FOOTER,
	GREETING,
	RENEW_STEPS,
	credentialDetail,
	digestHeadline,
	digestIntro,
	digestSubject,
	entraLink,
	formatDate,
	groupItems,
	kindLabel,
	relativeExpiry,
	urgency,
	type DigestItem
} from '../notifications/wording.ts';
import { Layout, Note, Paragraph, Pill, SectionLabel, toneColour } from './_shared/layout.tsx';
import { light, radius, type Tone } from './_shared/theme.ts';

export type DigestEmailProps = {
	items: DigestItem[];
	appUrl?: string;
	timeZone?: string;
};

function toneFor(days: number): Tone {
	const u = urgency(days);
	return u === 'expired' || u === 'critical' ? 'destructive' : 'warning';
}

export default function DigestEmail({ items, appUrl, timeZone = 'UTC' }: DigestEmailProps) {
	const groups = groupItems(items);
	const urgent = items.some((i) => i.daysUntil <= 7);
	const intro = digestIntro(items, timeZone);

	return (
		<Layout
			subject={digestSubject(items)}
			preheader={intro.replace(GREETING, '')}
			eyebrow="Credential expiry"
			status={
				urgent
					? { label: 'Action needed', tone: 'destructive' }
					: { label: 'Heads up', tone: 'warning' }
			}
			headline={digestHeadline(items)}
			action={appUrl ? { url: appUrl, label: 'Open the Vigiltra dashboard' } : undefined}
			footerReason={DIGEST_FOOTER.join(' ')}
			appUrl={appUrl}
		>
			<Paragraph>{intro}</Paragraph>

			{items.length > 1 && (
				<Stats
					stats={[
						{
							n: items.filter((i) => i.daysUntil < 0).length,
							label: 'Expired',
							tone: 'destructive'
						},
						{
							n: items.filter((i) => i.daysUntil >= 0 && i.daysUntil <= 7).length,
							label: 'Within 7 days',
							tone: 'destructive'
						},
						{
							n: items.filter((i) => i.daysUntil > 7).length,
							label: 'Within 30 days',
							tone: 'warning'
						}
					]}
				/>
			)}

			{groups.map((g) => (
				<Section key={g.key}>
					<SectionLabel>
						{g.title} · {g.items.length}
					</SectionLabel>
					<table
						role="presentation"
						cellPadding={0}
						cellSpacing={0}
						border={0}
						width="100%"
						style={{ margin: '4px 0 8px' }}
					>
						<tbody>
							{g.items.map((it) => (
								<CredentialRow
									key={`${it.appObjectId}:${it.kind}:${it.name}:${it.endDateTime?.getTime()}`}
									item={it}
									timeZone={timeZone}
								/>
							))}
						</tbody>
					</table>
				</Section>
			))}

			<Note tone="neutral" label="How to renew">
				{RENEW_STEPS.map((step, i) => (
					<div key={step}>
						{i + 1}. {step}
					</div>
				))}
			</Note>
		</Layout>
	);
}

function Stats({ stats }: { stats: Array<{ n: number; label: string; tone: Tone }> }) {
	return (
		<Section
			className="vg-block"
			style={{
				backgroundColor: light.muted,
				border: `1px solid ${light.border}`,
				borderRadius: radius.block,
				padding: '14px 18px',
				margin: '4px 0 8px'
			}}
		>
			{/* Fixed layout so each count gets a third of the width whatever its label's length;
			    some clients (Outlook's apps) otherwise size the columns to their content and the
			    labels run into each other. */}
			<table
				role="presentation"
				cellPadding={0}
				cellSpacing={0}
				border={0}
				width="100%"
				style={{ width: '100%', tableLayout: 'fixed' }}
			>
				<tbody>
					<tr>
						{stats.map((s, i) => (
							<td
								key={s.label}
								className={i > 0 ? 'vg-rule' : undefined}
								width="33%"
								style={{
									width: '33%',
									verticalAlign: 'top',
									padding: i === 0 ? '0 12px 0 0' : '0 12px',
									borderLeft: i > 0 ? `1px solid ${light.border}` : undefined
								}}
							>
								<div
									className={s.n > 0 ? `vg-text-${s.tone}` : 'vg-muted-fg'}
									style={{
										fontSize: '24px',
										lineHeight: '30px',
										fontWeight: 600,
										color: s.n > 0 ? toneColour(s.tone) : light.mutedForeground
									}}
								>
									{s.n}
								</div>
								<div
									className="vg-muted-fg"
									style={{ fontSize: '12px', lineHeight: '16px', color: light.mutedForeground }}
								>
									{s.label}
								</div>
							</td>
						))}
					</tr>
				</tbody>
			</table>
		</Section>
	);
}

function CredentialRow({ item, timeZone }: { item: DigestItem; timeZone: string }) {
	const extra = credentialDetail(item);
	const cell = { borderTop: `1px solid ${light.border}`, padding: '12px 0' } as const;
	return (
		<tr>
			<td className="vg-rule" style={{ ...cell, verticalAlign: 'top' }}>
				<div
					className="vg-fg"
					style={{
						fontSize: '15px',
						lineHeight: '22px',
						fontWeight: 600,
						color: light.foreground,
						wordBreak: 'break-word'
					}}
				>
					{item.appName}
				</div>
				<div
					className="vg-fg"
					style={{
						fontSize: '14px',
						lineHeight: '20px',
						color: light.foreground,
						wordBreak: 'break-word'
					}}
				>
					{kindLabel(item.kind)}
					{item.name ? ` “${item.name}”` : ''}
				</div>
				<div
					className="vg-muted-fg"
					style={{ fontSize: '13px', lineHeight: '20px', color: light.mutedForeground }}
				>
					{formatDate(item.endDateTime, timeZone)}
					{extra ? ` · ${extra}` : ''}
				</div>
				<Link
					href={entraLink(item)}
					className="vg-link"
					style={{
						display: 'inline-block',
						marginTop: '6px',
						fontSize: '13px',
						lineHeight: '20px',
						fontWeight: 600,
						color: light.link
					}}
				>
					Manage in Entra →
				</Link>
			</td>
			<td
				className="vg-rule"
				align="right"
				style={{ ...cell, verticalAlign: 'top', paddingLeft: '12px', whiteSpace: 'nowrap' }}
			>
				<Pill tone={toneFor(item.daysUntil)}>{relativeExpiry(item.daysUntil)}</Pill>
			</td>
		</tr>
	);
}

const now = Date.UTC(2026, 10, 28, 9);
const day = 86_400_000;
const sample = (
	o: Partial<DigestItem> & Pick<DigestItem, 'appName' | 'kind' | 'daysUntil'>
): DigestItem => ({
	appId: '08bf69d8-118f-469d-8ea2-1d1d5a3aea62',
	appObjectId: '0769b38f-6c11-4c3d-b379-d792dde39ec5',
	appKind: 'app_registration',
	name: null,
	hint: null,
	customKeyIdentifier: null,
	endDateTime: new Date(now + o.daysUntil * day),
	...o
});

DigestEmail.PreviewProps = {
	appUrl: 'https://vigiltra.example.com',
	timeZone: 'Indian/Maldives',
	items: [
		sample({
			appName: 'Headscale',
			kind: 'secret',
			name: 'Headscale server',
			hint: 'abc',
			daysUntil: -7
		}),
		sample({
			appName: 'document-management-system',
			kind: 'secret',
			name: 'pms',
			hint: 'NDj',
			daysUntil: 2
		}),
		sample({
			appName: 'Vigiltra Graph Reader',
			kind: 'secret',
			name: 'vigiltra cloudflare',
			hint: 'q8Z',
			daysUntil: 20
		}),
		sample({
			appName: 'Committee Portal',
			kind: 'certificate',
			name: 'CN=Microsoft Azure Federated SSO Certificate',
			customKeyIdentifier: '7dBbYTbPTBE2KUF8jYu4syJBG6G4LU5+v7EXKA4hpJk=',
			daysUntil: 29
		})
	]
} satisfies DigestEmailProps;
