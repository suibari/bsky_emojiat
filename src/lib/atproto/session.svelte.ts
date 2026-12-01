import { Agent } from '@atproto/api';
import { replaceState } from '$app/navigation';
import { page } from '$app/state';
import type { OAuthSession } from '@atproto/oauth-client-browser';
import { getOAuthClient } from './oauth';
import { takeDidHint } from './didHint';
import { CALLBACK_PATH, readLoginState } from './loginState';

type Profile = { handle: string; displayName?: string; avatar?: string };

class SessionState {
	ready = $state(false);
	oauth = $state<OAuthSession | null>(null);
	profile = $state<Profile | null>(null);
	error = $state<string | null>(null);
	/** ログイン完了後に戻る先（ログイン開始時のパス） */
	returnTo: URL | null = null;

	get did() {
		return this.oauth?.did ?? null;
	}
	get agent() {
		return this.oauth ? new Agent(this.oauth) : null;
	}

	async init() {
		if (this.ready) return;
		try {
			const url = new URL(location.href);
			const hint = takeDidHint(url);
			if (hint) replaceState(hint.rest, page.state);

			const client = await getOAuthClient();
			const result = await client.init();
			if (result) {
				try {
					const { expectedDid, returnTo } = readLoginState(result.state, url.origin);
					if (expectedDid && expectedDid !== result.session.did) {
						throw new Error('OAuth account does not match the login hint');
					}
					this.returnTo = returnTo;
					this.oauth = result.session;
				} catch (error) {
					await result.session.signOut().catch(() => undefined);
					throw error;
				}
			} else if (
				hint?.did && url.pathname !== CALLBACK_PATH && url.pathname !== `${CALLBACK_PATH}/` &&
				location.href === hint.rest.href
			) {
				await client.signIn(hint.did, {
					prompt: 'consent',
					state: JSON.stringify({ did: hint.did, returnTo: hint.rest.href })
				}).catch(() => undefined);
			}
		} catch (e) {
			this.error = e instanceof Error ? e.message : String(e);
		} finally {
			this.ready = true;
		}
		if (this.oauth) void this.loadProfile();
	}

	async loadProfile() {
		if (!this.did) return;
		try {
			const res = await fetch(
				`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(this.did)}`
			);
			if (res.ok) {
				const p = await res.json();
				this.profile = { handle: p.handle, displayName: p.displayName, avatar: p.avatar };
			}
		} catch {
			// プロフィールが取れなくても保存は使える
		}
	}

	async signIn(handle: string) {
		const client = await getOAuthClient();
		const input = handle.trim().replace(/^@/, '') || 'https://bsky.social';
		await client.signIn(input, { state: location.pathname + location.search });
	}

	async signOut() {
		const s = this.oauth;
		this.oauth = null;
		this.profile = null;
		try {
			await s?.signOut();
		} catch {
			// ローカルの状態は消えているので無視
		}
	}
}

export const session = new SessionState();
