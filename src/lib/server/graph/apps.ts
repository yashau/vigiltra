const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';

export type GraphPasswordCredential = {
	keyId: string;
	displayName?: string | null;
	startDateTime?: string | null;
	endDateTime?: string | null;
	hint?: string | null;
};

export type GraphKeyCredential = {
	keyId: string;
	displayName?: string | null;
	startDateTime?: string | null;
	endDateTime?: string | null;
	usage?: string | null;
	type?: string | null;
	customKeyIdentifier?: string | null;
};

type GraphApplication = {
	id: string;
	appId: string;
	displayName: string;
	createdDateTime?: string | null;
	passwordCredentials?: GraphPasswordCredential[];
	keyCredentials?: GraphKeyCredential[];
};

type GraphServicePrincipal = {
	id: string;
	appId: string;
	displayName: string;
	appOwnerOrganizationId?: string | null;
	preferredSingleSignOnMode?: string | null;
	preferredTokenSigningKeyThumbprint?: string | null;
	passwordCredentials?: GraphPasswordCredential[];
	keyCredentials?: GraphKeyCredential[];
};

type GraphListResponse<T> = {
	value: T[];
	'@odata.nextLink'?: string;
};

export type FetchedApp = {
	objectId: string;
	appId: string;
	displayName: string;
	kind: 'app_registration' | 'enterprise_app';
	hasSamlSso: boolean;
	createdDateTime: Date | null;
	preferredSigningKeyThumbprint: string | null;
	passwordCredentials: GraphPasswordCredential[];
	keyCredentials: GraphKeyCredential[];
};

export async function fetchAllAppRegistrations(token: string): Promise<FetchedApp[]> {
	const select = [
		'id',
		'appId',
		'displayName',
		'createdDateTime',
		'passwordCredentials',
		'keyCredentials'
	].join(',');
	let url: string | undefined = `${GRAPH_BASE}/applications?$select=${select}&$top=999`;

	const out: FetchedApp[] = [];
	while (url) {
		const res: Response = await fetch(url, {
			headers: { Authorization: `Bearer ${token}` }
		});
		if (!res.ok) {
			const text = await res.text();
			throw new Error(`Graph /applications failed (${res.status}): ${text}`);
		}
		const json: GraphListResponse<GraphApplication> = await res.json();
		for (const app of json.value) out.push(toFetchedApplication(app));
		url = json['@odata.nextLink'];
	}
	return out;
}

/** Tenants that own Microsoft's first-party service principals. */
const MICROSOFT_OWNER_TENANTS = new Set([
	'f8cdef31-a31e-4b4a-93e4-5f571e91255a',
	'72f988bf-86f1-41af-91ab-2d7cd011db47',
	'33e01921-4d64-4f8c-a055-5bdaffd5e33d',
	'cdc5aeea-15c5-4db6-b079-fcadd2505dc2'
]);

/**
 * Every enterprise application (service principal) that carries its own secrets or
 * certificates: SAML signing certificates, gallery apps, and credentials added
 * directly to a service principal. Microsoft first-party service principals are
 * skipped. Service principals without credentials are dropped.
 */
export async function fetchServicePrincipalsWithCredentials(token: string): Promise<FetchedApp[]> {
	const select = [
		'id',
		'appId',
		'displayName',
		'appOwnerOrganizationId',
		'preferredSingleSignOnMode',
		'preferredTokenSigningKeyThumbprint',
		'passwordCredentials',
		'keyCredentials'
	].join(',');
	let url: string | undefined = `${GRAPH_BASE}/servicePrincipals?$select=${select}&$top=999`;

	const out: FetchedApp[] = [];
	while (url) {
		const res: Response = await fetch(url, {
			headers: { Authorization: `Bearer ${token}` }
		});
		if (!res.ok) {
			const text = await res.text();
			throw new Error(`Graph /servicePrincipals failed (${res.status}): ${text}`);
		}
		const json: GraphListResponse<GraphServicePrincipal> = await res.json();
		for (const sp of json.value) {
			if (sp.appOwnerOrganizationId && MICROSOFT_OWNER_TENANTS.has(sp.appOwnerOrganizationId)) {
				continue;
			}
			const hasCredentials =
				(sp.passwordCredentials?.length ?? 0) > 0 || (sp.keyCredentials?.length ?? 0) > 0;
			if (!hasCredentials) continue;
			out.push(toFetchedServicePrincipal(sp));
		}
		url = json['@odata.nextLink'];
	}
	return out;
}

function toFetchedApplication(app: GraphApplication): FetchedApp {
	return {
		objectId: app.id,
		appId: app.appId,
		displayName: app.displayName,
		kind: 'app_registration',
		hasSamlSso: false,
		createdDateTime: parseDate(app.createdDateTime),
		preferredSigningKeyThumbprint: null,
		passwordCredentials: app.passwordCredentials ?? [],
		keyCredentials: app.keyCredentials ?? []
	};
}

function toFetchedServicePrincipal(sp: GraphServicePrincipal): FetchedApp {
	return {
		objectId: sp.id,
		appId: sp.appId,
		displayName: sp.displayName,
		kind: 'enterprise_app',
		hasSamlSso: sp.preferredSingleSignOnMode === 'saml',
		createdDateTime: null,
		preferredSigningKeyThumbprint:
			sp.preferredSingleSignOnMode === 'saml'
				? (sp.preferredTokenSigningKeyThumbprint ?? null)
				: null,
		passwordCredentials: sp.passwordCredentials ?? [],
		keyCredentials: sp.keyCredentials ?? []
	};
}

export function parseDate(value: string | null | undefined): Date | null {
	if (!value) return null;
	const t = Date.parse(value);
	return Number.isFinite(t) ? new Date(t) : null;
}
