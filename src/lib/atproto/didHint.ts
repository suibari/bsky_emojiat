const DID_PATTERN = /^did:(plc:[a-z2-7]{24}|web:[a-zA-Z0-9.%-]+)$/;

/** 署名の無い ?did= ヒントの形だけを確かめる。認証には使わない（認可サーバーが行う）。 */
export function isDidHint(value: string | null): value is string {
	return value !== null && DID_PATTERN.test(value);
}

/**
 * Nagi のリンクに付く ?did= を取り出し、did を除いた URL（パス・クエリ・ハッシュ）を返す。
 * ヒントが無ければ undefined。形が不正でも did は取り除く（アドレスバーに残さないため）。
 */
export function takeDidHint(url: URL): { did: string | null; rest: string } | undefined {
	if (!url.searchParams.has('did')) return undefined;
	const hint = url.searchParams.get('did');
	const params = new URLSearchParams(url.searchParams);
	params.delete('did');
	const query = params.toString();
	return {
		did: isDidHint(hint) ? hint : null,
		rest: `${url.pathname}${query ? `?${query}` : ''}${url.hash}`
	};
}
