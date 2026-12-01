import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readReturnTo } from '../src/lib/atproto/loginState';

const ORIGIN = 'https://emojiat.example';
const DID = 'did:plc:abcdefghijklmnopqrstuvwx';
const OTHER_DID = 'did:plc:bcdefghijklmnopqrstuvwxy';
const { getOAuthClient, replaceState, init, signIn } = vi.hoisted(() => ({
	getOAuthClient: vi.fn(), replaceState: vi.fn(), init: vi.fn(), signIn: vi.fn()
}));

vi.mock('$app/navigation', () => ({ replaceState }));
vi.mock('$app/state', () => ({ page: { state: {} } }));
vi.mock('../src/lib/atproto/oauth', () => ({ getOAuthClient }));

function setLocation(path: string) {
	vi.stubGlobal('location', new URL(path, ORIGIN));
}

function hintedState(path = '/library?x=1#top') {
	return JSON.stringify({ did: DID, returnTo: new URL(path, ORIGIN).href });
}

async function startSession() {
	const { session } = await import('../src/lib/atproto/session.svelte');
	await session.init();
	return session;
}

describe('OAuth session initialization', () => {
	beforeEach(() => {
		vi.resetModules();
		vi.resetAllMocks();
		setLocation(`/library?x=1&did=${DID}#top`);
		replaceState.mockImplementation((url: URL) => vi.stubGlobal('location', url));
		getOAuthClient.mockResolvedValue({ init, signIn });
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
	});

	afterEach(() => vi.unstubAllGlobals());

	it('restores the existing account and consumes the hint without starting authorization', async () => {
		init.mockResolvedValue({ session: { did: OTHER_DID } });
		const session = await startSession();
		expect(location.href).toBe(`${ORIGIN}/library?x=1#top`);
		expect(replaceState).toHaveBeenCalledBefore(init);
		expect(session.did).toBe(OTHER_DID);
		expect(signIn).not.toHaveBeenCalled();
	});

	it('requests consent with the expected DID and cleaned URL after an empty restore', async () => {
		await startSession();
		expect(init).toHaveBeenCalledBefore(signIn);
		expect(signIn).toHaveBeenCalledOnce();
		expect(signIn).toHaveBeenCalledWith(DID, { prompt: 'consent', state: hintedState() });
	});

	it('returns to the signed-out UI when authorization cannot start', async () => {
		signIn.mockRejectedValue(new Error('Authorization unavailable'));
		const session = await startSession();
		expect(session.ready).toBe(true);
		expect(session.did).toBeNull();
		expect(session.error).toBeNull();
	});

	it('does not start authorization after the user has left the hinted URL', async () => {
		init.mockImplementation(async () => setLocation('/'));
		await startSession();
		expect(signIn).not.toHaveBeenCalled();
	});

	it('does not start a new authorization from the callback', async () => {
		setLocation(`/oauth/callback?did=${DID}#example`);
		const session = await startSession();
		expect(location.href).toBe(`${ORIGIN}/oauth/callback#example`);
		expect(session.ready).toBe(true);
		expect(signIn).not.toHaveBeenCalled();
	});

	it('cleans invalid hints and leaves the session signed out', async () => {
		setLocation('/library?did=invalid');
		const session = await startSession();
		expect(location.href).toBe(`${ORIGIN}/library`);
		expect(session.did).toBeNull();
		expect(signIn).not.toHaveBeenCalled();
	});

	it('publishes the matching callback session with its return URL', async () => {
		setLocation('/oauth/callback');
		init.mockResolvedValue({ session: { did: DID }, state: hintedState() });
		const session = await startSession();
		expect(session.did).toBe(DID);
		expect(session.returnTo?.href).toBe(`${ORIGIN}/library?x=1#top`);
	});

	it('discards a callback session for a different account before exposing it to the app', async () => {
		setLocation('/oauth/callback');
		const signOut = vi.fn().mockResolvedValue(undefined);
		init.mockResolvedValue({ session: { did: OTHER_DID, signOut }, state: hintedState() });
		const session = await startSession();
		expect(signOut).toHaveBeenCalledOnce();
		expect(session.did).toBeNull();
		expect(session.agent).toBeNull();
		expect(session.ready).toBe(true);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('accepts a regular callback with the existing path-only application state', async () => {
		setLocation('/oauth/callback');
		init.mockResolvedValue({ session: { did: DID }, state: '/library?x=1#top' });
		const session = await startSession();
		expect(session.did).toBe(DID);
		expect(session.returnTo?.href).toBe(`${ORIGIN}/library?x=1#top`);
	});
});

describe('OAuth return destinations', () => {
	it('rejects another origin, non-HTTP URLs, and an OAuth callback destination', () => {
		expect(readReturnTo('https://other.example/library', ORIGIN)).toBeNull();
		expect(readReturnTo(`blob:${ORIGIN}/local-object`, ORIGIN)).toBeNull();
		expect(readReturnTo('/oauth/callback', ORIGIN)).toBeNull();
	});

	it('returns a URL object with the same origin and a cleaned query', () => {
		const destination = readReturnTo(`${ORIGIN}//library?did=${DID}&x=1#top`, ORIGIN);
		expect(destination?.href).toBe(`${ORIGIN}//library?x=1#top`);
	});
});
