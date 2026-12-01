import { isDidHint } from './didHint';

export const CALLBACK_PATH = '/oauth/callback';

export function readReturnTo(value: string, origin: string): URL | null {
	let url: URL;
	try {
		url = new URL(value, origin);
	} catch {
		return null;
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
	if (url.origin !== origin || url.username || url.password) return null;
	if (url.pathname === CALLBACK_PATH || url.pathname === `${CALLBACK_PATH}/`) return null;
	if (url.searchParams.has('did')) url.searchParams.delete('did');
	return url;
}

export function readLoginState(state: string | null | undefined, origin: string) {
	// 手動ログインと更新前に開始したログインは、戻り先の文字列を保持する。
	if (!state?.startsWith('{')) {
		return { expectedDid: null, returnTo: state ? readReturnTo(state, origin) : null };
	}

	// SDK が検証済みの OAuth state に対応するローカルデータから取り出す。
	const { did, returnTo } = JSON.parse(state);
	if (typeof did !== 'string' || !isDidHint(did) || typeof returnTo !== 'string') {
		throw new Error('Invalid login state');
	}
	return { expectedDid: did, returnTo: readReturnTo(returnTo, origin) };
}
