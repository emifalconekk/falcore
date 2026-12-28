import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { useDb } from './helpers/db';

const ctx = useDb();
let env: Record<string, unknown>;
const CODE = 'invented-setup-code-for-tests';

beforeAll(async () => {
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo', SETUP_CODE: CODE };
});

const login = (code: string) => app.request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }, env);

describe('auth', () => {
  it('blocks data routes without a session but keeps health public', async () => {
    expect((await app.request('/api/today', {}, env)).status).toBe(401);
    expect((await app.request('/api/health', {}, env)).status).toBe(200);
  });

  it('rejects a wrong code', async () => {
    expect((await login('nope')).status).toBe(401);
  });

  it('a right code sets an HttpOnly cookie that opens the data routes', async () => {
    const response = await login(CODE);
    const setCookie = response.headers.get('set-cookie')!;
    expect(setCookie).toMatch(/panel_session=[0-9a-f]{64}/);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Strict/);
    const cookie = setCookie.split(';')[0]!;
    expect((await app.request('/api/goals', { headers: { Cookie: cookie } }, env)).status).toBe(200);
    await app.request('/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } }, env);
    expect((await app.request('/api/goals', { headers: { Cookie: cookie } }, env)).status).toBe(401);
  });

  it('without a configured code nobody can sign in', async () => {
    const response = await app.request('/api/auth/login', { method: 'POST', body: JSON.stringify({ code: '' }) }, { ...env, SETUP_CODE: undefined });
    expect(response.status).toBe(401);
  });
});
