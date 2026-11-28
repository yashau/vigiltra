/**
 * The one layout every Vigiltra email shares: the wordmark, a card holding the headline, the
 * body and one primary action, and a quiet footer saying why it came. Modelled on Ilma's emails.
 *
 * Layout is tables (React Email's Container and Section are tables) because Outlook on Windows
 * lays mail out with Word. Styles are inline, with one `<style>` block only for what inline
 * styles cannot say: dark mode and the phone width. A client that drops the block still gets
 * the light layout, whole.
 *
 * The mark is text, not an image: everything on the Vigiltra host sits behind Cloudflare Access,
 * so a logo served from it would never load in a mail client.
 */
import type { ReactNode } from 'react';
import { Body, Button, Container, Head, Html, Link, Preview, Section, Text } from 'react-email';
import { dark, fontSans, light, radius, type Tone } from './theme.ts';

const css = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
a { text-decoration: none; }
.vg-fallback a, a.vg-fallback { word-break: break-all; }
@media only screen and (max-width: 600px) {
  .vg-card { padding: 24px 20px !important; border-radius: 0 !important; border-left: 0 !important; border-right: 0 !important; }
  .vg-shell { padding: 16px 0 !important; }
  .vg-header, .vg-footer { padding-left: 20px !important; padding-right: 20px !important; }
  .vg-h1 { font-size: 20px !important; line-height: 28px !important; }
  .vg-btn { display: block !important; text-align: center !important; }
}
@media (prefers-color-scheme: dark) {
  .vg-canvas, .vg-canvas > table > tbody > tr > td { background-color: ${dark.canvas} !important; }
  .vg-card { background-color: ${dark.card} !important; border-color: ${dark.border} !important; }
  .vg-fg { color: ${dark.foreground} !important; }
  .vg-muted-fg { color: ${dark.mutedForeground} !important; }
  .vg-link { color: ${dark.link} !important; }
  .vg-block { background-color: ${dark.muted} !important; border-color: ${dark.border} !important; }
  .vg-rule { border-color: ${dark.border} !important; }
  .vg-btn { background-color: ${dark.primary} !important; color: ${dark.primaryForeground} !important; }
  .vg-btn span { color: ${dark.primaryForeground} !important; }
  .vg-mark { background-color: ${dark.primary} !important; color: ${dark.primaryForeground} !important; }
  .vg-tone-success { background-color: ${dark.successSoft} !important; color: ${dark.success} !important; }
  .vg-tone-warning { background-color: ${dark.warningSoft} !important; color: ${dark.warning} !important; }
  .vg-tone-destructive { background-color: ${dark.destructiveSoft} !important; color: ${dark.destructive} !important; }
  .vg-tone-neutral { background-color: ${dark.muted} !important; color: ${dark.mutedForeground} !important; }
  .vg-text-destructive { color: ${dark.destructive} !important; }
  .vg-text-warning { color: ${dark.warning} !important; }
}
[data-ogsc] .vg-fg { color: ${dark.foreground} !important; }
[data-ogsc] .vg-muted-fg { color: ${dark.mutedForeground} !important; }
[data-ogsc] .vg-link { color: ${dark.link} !important; }
[data-ogsb] .vg-canvas, [data-ogsb] .vg-canvas > table > tbody > tr > td { background-color: ${dark.canvas} !important; }
[data-ogsb] .vg-card { background-color: ${dark.card} !important; }
[data-ogsb] .vg-block { background-color: ${dark.muted} !important; }
`;

// Word ignores a font stack whose first face it lacks and falls back to Times New Roman; naming
// Segoe UI to it alone keeps Outlook on Windows in the same sans as everything else.
const mso = `<!--[if mso]><style>body, table, td, p, a, h1, h2, span { font-family: "Segoe UI", Arial, sans-serif !important; }</style><![endif]-->`;

const toneColours: Record<Tone, { fg: string; bg: string }> = {
	neutral: { fg: light.mutedForeground, bg: light.muted },
	success: { fg: light.success, bg: light.successSoft },
	warning: { fg: light.warning, bg: light.warningSoft },
	destructive: { fg: light.destructive, bg: light.destructiveSoft }
};

export function toneColour(tone: Tone): string {
	return toneColours[tone].fg;
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
	const c = toneColours[tone];
	return (
		<span
			className={`vg-tone-${tone}`}
			style={{
				display: 'inline-block',
				padding: '2px 8px',
				borderRadius: radius.pill,
				backgroundColor: c.bg,
				color: c.fg,
				fontSize: '11px',
				lineHeight: '16px',
				letterSpacing: '0.04em',
				fontWeight: 600,
				textTransform: 'uppercase',
				whiteSpace: 'nowrap'
			}}
		>
			{children}
		</span>
	);
}

export function Paragraph({ children, muted }: { children: ReactNode; muted?: boolean }) {
	return (
		<Text
			className={muted ? 'vg-muted-fg' : 'vg-fg'}
			style={{
				margin: '0 0 16px',
				fontSize: '15px',
				lineHeight: '24px',
				color: muted ? light.mutedForeground : light.foreground
			}}
		>
			{children}
		</Text>
	);
}

/** A note set off from the body, with a coloured rule on its left. */
export function Note({
	tone,
	label,
	children
}: {
	tone: Tone;
	label: string;
	children: ReactNode;
}) {
	return (
		<Section
			className="vg-block"
			style={{
				borderLeft: `3px solid ${toneColours[tone].fg}`,
				backgroundColor: light.muted,
				borderRadius: radius.control,
				padding: '12px 16px',
				margin: '8px 0 16px'
			}}
		>
			<Text
				className="vg-muted-fg"
				style={{
					margin: '0 0 2px',
					fontSize: '12px',
					lineHeight: '16px',
					fontWeight: 600,
					color: light.mutedForeground
				}}
			>
				{label}
			</Text>
			<div
				className="vg-fg"
				style={{
					fontSize: '14px',
					lineHeight: '22px',
					color: light.foreground,
					wordBreak: 'break-word'
				}}
			>
				{children}
			</div>
		</Section>
	);
}

/** Small uppercase heading over a list. */
export function SectionLabel({ children }: { children: ReactNode }) {
	return (
		<Text
			className="vg-muted-fg"
			style={{
				margin: '24px 0 4px',
				fontSize: '12px',
				lineHeight: '16px',
				letterSpacing: '0.06em',
				textTransform: 'uppercase',
				fontWeight: 600,
				color: light.mutedForeground
			}}
		>
			{children}
		</Text>
	);
}

export type LayoutProps = {
	subject: string;
	preheader: string;
	eyebrow: string;
	status?: { label: string; tone: Tone };
	headline: ReactNode;
	children: ReactNode;
	action?: { url: string; label: string };
	footerReason: string;
	appUrl?: string;
};

export function Layout(props: LayoutProps) {
	return (
		<Html lang="en" dir="ltr">
			<Head>
				<title>{props.subject}</title>
				<meta name="color-scheme" content="light dark" />
				<meta name="supported-color-schemes" content="light dark" />
				<style dangerouslySetInnerHTML={{ __html: css }} />
				<MsoStyle />
			</Head>
			<Preview>{props.preheader}</Preview>
			<Body
				className="vg-canvas"
				style={{ backgroundColor: light.canvas, margin: 0, fontFamily: fontSans }}
			>
				<Container
					className="vg-shell"
					style={{ maxWidth: '576px', width: '100%', padding: '32px 0' }}
				>
					<Header appUrl={props.appUrl} />
					<Section
						className="vg-card"
						style={{
							backgroundColor: light.card,
							border: `1px solid ${light.border}`,
							borderRadius: radius.card,
							padding: '32px'
						}}
					>
						<Text
							className="vg-muted-fg"
							style={{
								margin: '0 0 12px',
								fontSize: '12px',
								lineHeight: '16px',
								letterSpacing: '0.06em',
								textTransform: 'uppercase',
								fontWeight: 600,
								color: light.mutedForeground
							}}
						>
							{props.eyebrow}
							{props.status ? (
								<>
									{'  '}
									<Pill tone={props.status.tone}>{props.status.label}</Pill>
								</>
							) : null}
						</Text>
						<h1
							className="vg-fg vg-h1"
							style={{
								margin: '0 0 16px',
								fontSize: '22px',
								lineHeight: '30px',
								fontWeight: 600,
								letterSpacing: '-0.01em',
								color: light.foreground
							}}
						>
							{props.headline}
						</h1>
						{props.children}
						{props.action ? <Action {...props.action} /> : null}
					</Section>
					<Footer reason={props.footerReason} appUrl={props.appUrl} />
				</Container>
			</Body>
		</Html>
	);
}

function MsoStyle() {
	// React cannot write an HTML comment; render.ts unwraps this carrier element.
	return <vg-raw dangerouslySetInnerHTML={{ __html: mso }} />;
}

function Header({ appUrl }: { appUrl?: string }) {
	const mark = (
		<span
			className="vg-fg"
			style={{
				fontSize: '17px',
				lineHeight: '32px',
				fontWeight: 600,
				letterSpacing: '-0.01em',
				color: light.foreground
			}}
		>
			<span
				className="vg-mark"
				style={{
					display: 'inline-block',
					width: '24px',
					height: '24px',
					lineHeight: '24px',
					marginRight: '8px',
					borderRadius: '6px',
					backgroundColor: light.primary,
					color: light.primaryForeground,
					fontSize: '14px',
					fontWeight: 700,
					textAlign: 'center',
					verticalAlign: '2px'
				}}
			>
				V
			</span>
			Vigiltra
		</span>
	);
	return (
		<Section className="vg-header" style={{ padding: '0 4px 20px' }}>
			{appUrl ? (
				<Link href={appUrl} style={{ textDecoration: 'none' }}>
					{mark}
				</Link>
			) : (
				mark
			)}
		</Section>
	);
}

function Action({ url, label }: { url: string; label: string }) {
	return (
		<Section style={{ padding: '24px 0 0' }}>
			<Button
				href={url}
				className="vg-btn"
				style={{
					backgroundColor: light.primary,
					color: light.primaryForeground,
					borderRadius: radius.control,
					fontSize: '15px',
					fontWeight: 600,
					lineHeight: '20px',
					padding: '12px 22px'
				}}
			>
				{label}
			</Button>
			<Text
				className="vg-muted-fg vg-fallback"
				style={{
					margin: '16px 0 0',
					fontSize: '12px',
					lineHeight: '18px',
					color: light.mutedForeground
				}}
			>
				Or paste this link into your browser:{' '}
				<Link
					href={url}
					className="vg-muted-fg vg-fallback"
					style={{ color: light.mutedForeground, textDecoration: 'underline' }}
				>
					{url}
				</Link>
			</Text>
		</Section>
	);
}

function Footer({ reason, appUrl }: { reason: string; appUrl?: string }) {
	const small = {
		margin: '0 0 8px',
		fontSize: '12px',
		lineHeight: '18px',
		color: light.mutedForeground
	} as const;
	const link = { color: light.mutedForeground, textDecoration: 'underline' } as const;
	return (
		<Section className="vg-footer" style={{ padding: '20px 4px 0' }}>
			<Text className="vg-muted-fg" style={small}>
				{reason}
			</Text>
			{appUrl ? (
				<Text className="vg-muted-fg" style={small}>
					<Link href={appUrl} className="vg-muted-fg" style={link}>
						Open Vigiltra
					</Link>
					{'  ·  '}
					<Link href={`${appUrl}/settings`} className="vg-muted-fg" style={link}>
						Notification settings
					</Link>
				</Text>
			) : null}
			<Text className="vg-muted-fg" style={{ ...small, margin: 0 }}>
				Vigiltra sends this automatically. Replies are not read.
			</Text>
		</Section>
	);
}

declare module 'react' {
	// eslint-disable-next-line @typescript-eslint/no-namespace
	namespace JSX {
		interface IntrinsicElements {
			'vg-raw': { dangerouslySetInnerHTML: { __html: string } };
		}
	}
}
