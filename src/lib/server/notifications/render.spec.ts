import { describe, expect, it } from 'vite-plus/test';
import { renderAlert, renderDigest, renderTest, type DigestItem } from './render';
import { digestSubject, shortThumbprint } from './wording';

const item = (o: Partial<DigestItem> & Pick<DigestItem, 'daysUntil'>): DigestItem => ({
	appName: 'document-management-system',
	appId: '08bf69d8-118f-469d-8ea2-1d1d5a3aea62',
	appObjectId: '0769b38f-6c11-4c3d-b379-d792dde39ec5',
	appKind: 'app_registration',
	kind: 'secret',
	name: 'pms',
	hint: 'NDj',
	customKeyIdentifier: null,
	endDateTime: new Date('2026-11-30T05:56:54Z'),
	...o
});
const opts = { appUrl: 'https://vigiltra.example.com', timeZone: 'Indian/Maldives' };

describe('digest', () => {
	it('names the credential in a single-item subject', () => {
		expect(digestSubject([item({ daysUntil: 2 })])).toBe(
			'[Vigiltra] Client secret for document-management-system expires in 2 days'
		);
	});

	it('summarises several items in the subject', () => {
		const s = digestSubject([
			item({ daysUntil: 2 }),
			item({ daysUntil: -3, appName: 'Headscale' })
		]);
		expect(s).toBe(
			'[Vigiltra] 2 Entra credentials need attention — 1 expired, next: document-management-system in 2 days'
		);
	});

	it('renders HTML with the Entra link, local time and Outlook styles, and no raw GUID headline', async () => {
		const m = await renderDigest([item({ daysUntil: 2 })], opts);
		expect(m.html).toContain('Manage in Entra');
		expect(m.html).toContain('/Credentials/appId/08bf69d8-118f-469d-8ea2-1d1d5a3aea62');
		expect(m.html).toContain('30 Nov 2026, 10:56 GMT+5');
		expect(m.html).toContain('<!--[if mso]>');
		expect(m.html).not.toContain('vg-raw');
		expect(m.text).toContain('Expires in 2 days');
		expect(m.telegram).toContain('<a href="https://entra.microsoft.com/');
	});

	it('escapes names in every format', async () => {
		const m = await renderDigest([item({ daysUntil: 1, appName: '<b>x</b>' })], opts);
		expect(m.html).not.toContain('<b>x</b>');
		expect(m.telegram).not.toContain('<b>x</b>');
	});

	it('links enterprise apps to their single sign-on page', async () => {
		const m = await renderDigest([item({ daysUntil: 5, appKind: 'enterprise_app' })], opts);
		expect(m.html).toContain('ManagedAppMenuBlade');
	});
});

describe('alert and test', () => {
	it('lists every problem', async () => {
		const m = await renderAlert(['first problem', 'second problem'], opts);
		expect(m.html).toContain('first problem');
		expect(m.html).toContain('second problem');
		expect(m.text).toContain('• second problem');
	});

	it('renders the channel test', async () => {
		const m = await renderTest(opts);
		expect(m.subject).toBe('[Vigiltra] Test message');
		expect(m.html).toContain('This notification channel is working');
	});
});

describe('shortThumbprint', () => {
	it('reads hex and base64 thumbprints', () => {
		expect(shortThumbprint('87D5BCA1A69472224B90F39C5706C8DEC9440FBE')).toBe('87D5BCA1…0FBE');
		expect(shortThumbprint('7dBbYTbPTBE2KUF8jYu4syJBG6G4LU5+v7EXKA4hpJk=')).toBe('EDD05B61…A499');
		expect(shortThumbprint(null)).toBeNull();
	});
});
