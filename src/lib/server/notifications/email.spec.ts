import { describe, expect, it } from 'vite-plus/test';
import { senderAddress } from './email';

describe('senderAddress', () => {
	it('names a bare address Vigiltra', () => {
		expect(senderAddress('vigiltra@majlis.gov.mv')).toEqual({
			name: 'Vigiltra',
			email: 'vigiltra@majlis.gov.mv'
		});
	});

	it('keeps a name given in the address', () => {
		expect(senderAddress('IT Alerts <alerts@example.com>')).toEqual({
			name: 'IT Alerts',
			email: 'alerts@example.com'
		});
		expect(senderAddress('"Ops, Team" <ops@example.com>')).toEqual({
			name: 'Ops, Team',
			email: 'ops@example.com'
		});
	});
});
