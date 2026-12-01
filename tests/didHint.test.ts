import { describe, expect, it } from 'vitest';
import { isDidHint, takeDidHint } from '../src/lib/atproto/didHint';

const DID = 'did:plc:abcdefghijklmnopqrstuvwx';

describe('isDidHint', () => {
	it('did:plc と did:web を受け付ける', () => {
		expect(isDidHint(DID)).toBe(true);
		expect(isDidHint('did:web:example.com')).toBe(true);
	});

	it('不正な形と未指定を拒む', () => {
		expect(isDidHint(null)).toBe(false);
		expect(isDidHint('')).toBe(false);
		expect(isDidHint('alice.bsky.social')).toBe(false);
		expect(isDidHint('did:plc:short')).toBe(false);
		expect(isDidHint(`${DID}\n`)).toBe(false);
	});
});

describe('takeDidHint', () => {
	it('did が無ければ何もしない', () => {
		expect(takeDidHint(new URL('https://emojiat.suibari.com/library?x=1'))).toBeUndefined();
	});

	it('did を取り出し、残りのパス・クエリ・ハッシュを保つ', () => {
		const url = new URL(`https://emojiat.suibari.com/library?x=1&did=${encodeURIComponent(DID)}#top`);
		expect(takeDidHint(url)).toEqual({ did: DID, rest: '/library?x=1#top' });
	});

	it('did だけのクエリなら ? ごと消す', () => {
		const url = new URL(`https://emojiat.suibari.com/?did=${encodeURIComponent(DID)}`);
		expect(takeDidHint(url)).toEqual({ did: DID, rest: '/' });
	});

	it('形が不正なヒントも URL からは取り除く', () => {
		const url = new URL('https://emojiat.suibari.com/?did=alice.bsky.social');
		expect(takeDidHint(url)).toEqual({ did: null, rest: '/' });
	});
});
