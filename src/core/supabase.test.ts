// @vitest-environment jsdom
// The app's connection and the page's address (#1596). Every address, name and token is invented. Purposes:
//   An address that carries someone else's session leaves the signed-in person signed in as themselves.
//   The same address signs nobody in on a device that is signed out.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDb } from './supabase.ts';

const ENV = { supabaseUrl: 'https://lantern.example.test', supabasePublishableKey: 'invented-key' };
/** Where supabase-js keeps the session for that project's address. */
const SESSION_KEY = 'sb-lantern-auth-token';

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;

/** A token in the shape the library reads (three parts, the middle one naming the person and the end time). */
function token(userId: string): string {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: userId, exp: inAnHour() })}.c2lnbmVk`;
}

/** Opens a crafted link holding the stranger's session; the server would answer that the stranger's token is good. */
function openCraftedLink() {
  const crafted = new URLSearchParams({
    access_token: token('stranger'),
    refresh_token: 'stranger-refresh',
    expires_in: '3600',
    expires_at: String(inAnHour()),
    token_type: 'bearer',
    type: 'magiclink',
  });
  window.history.replaceState(null, '', `/#${crafted}`);
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ id: 'stranger', aud: 'authenticated' }), { status: 200, headers: { 'content-type': 'application/json' } }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('an address that carries a session (#1596)', () => {
  it('leaves the signed-in person signed in as themselves', async () => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ access_token: token('wren'), refresh_token: 'wren-refresh', expires_in: 3600, expires_at: inAnHour(), token_type: 'bearer', user: { id: 'wren' } }),
    );
    openCraftedLink();
    const db = createDb(ENV);
    const { data } = await db.auth.getSession();
    expect(data.session?.user.id).toBe('wren');
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).user.id).toBe('wren');
    await db.auth.stopAutoRefresh();
  });

  it('signs nobody in on a signed-out device', async () => {
    openCraftedLink();
    const db = createDb(ENV);
    const { data } = await db.auth.getSession();
    expect(data.session).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    await db.auth.stopAutoRefresh();
  });
});
