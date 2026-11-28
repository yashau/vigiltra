/**
 * The web app's shadcn neutral tokens, as sRGB hex for email: mail clients understand neither
 * `oklch()` nor custom properties. Dark values are applied by the `prefers-color-scheme` block in
 * `layout.tsx` (a mail client runs no script, so this is the only way an email can ask).
 * Mirrors Ilma's email theme so the two products' mail looks like it comes from one house.
 */
export const light = {
	canvas: '#f5f5f5',
	card: '#ffffff',
	foreground: '#0a0a0a',
	muted: '#f5f5f5',
	mutedForeground: '#737373',
	border: '#e5e5e5',
	primary: '#171717',
	primaryForeground: '#fafafa',
	link: '#1d4ed8',
	destructive: '#e7000b',
	destructiveSoft: '#fef2f2',
	warning: '#bb4d00',
	warningSoft: '#fffbeb',
	success: '#007a55',
	successSoft: '#ecfdf5'
} as const;

export const dark = {
	canvas: '#0a0a0a',
	card: '#171717',
	foreground: '#fafafa',
	muted: '#262626',
	mutedForeground: '#a1a1a1',
	border: '#2e2e2e',
	primary: '#e5e5e5',
	primaryForeground: '#171717',
	link: '#8ab4ff',
	destructive: '#ff6467',
	destructiveSoft: '#3b1113',
	warning: '#ffb900',
	warningSoft: '#3a2605',
	success: '#00d492',
	successSoft: '#022c22'
} as const;

export const radius = { card: '14px', block: '10px', control: '8px', pill: '999px' } as const;

export const fontSans =
	'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const fontMono =
	'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

export type Tone = 'neutral' | 'success' | 'warning' | 'destructive';
