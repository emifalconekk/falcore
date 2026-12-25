// One user. Sign in once per device with a long setup code or a passkey; the device then keeps an
// HttpOnly session cookie. Only the session token's hash is stored.
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { matchedRoutes } from 'hono/route';
import type { AppEnv } from './env';
import { randomToken, sameSecret, sha256 } from './secrets';

export const SESSION_COOKIE = 'panel_session';
const SESSION_DAYS = 400;
// Open without a session; weight and the native routes check their own token.
const PUBLIC_PATHS = new Set(['/api/health', '/api/auth/login', '/api/auth/me', '/api/weight', '/api/native/pair', '/api/native/today', '/api/auth/passkey/login/options', '/api/auth/passkey/login']);

export async function createSession(db: D1Database): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  await db.prepare('INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)').bind(await sha256(token), expires).run();
  return token;
}

async function validSession(c: Context<AppEnv>): Promise<boolean> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return false;
  const row = await c.env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').bind(await sha256(token)).first<{ expires_at: string }>();
  return row !== null && row.expires_at > new Date().toISOString();
}

export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  // Unknown paths fall through to the JSON 404: only real handlers (not 'ALL' middleware) need a session.
  const hasHandler = matchedRoutes(c).some((r) => r.method !== 'ALL');
  if (!hasHandler || PUBLIC_PATHS.has(c.req.path) || (await validSession(c))) return next();
  return c.json({ error: 'signed_out' }, 401);
};

export async function login(c: Context<AppEnv>) {
  const { code } = await c.req.json<{ code?: unknown }>().catch(() => ({ code: undefined }));
  const expected = c.env.SETUP_CODE;
  if (!expected || typeof code !== 'string' || !(await sameSecret(code.trim(), expected))) return c.json({ error: 'wrong_code' }, 401);
  await startSession(c);
  return c.json({ ok: true });
}

/** Signs this device in: from here on its cookie opens every route. */
export async function startSession(c: Context<AppEnv>): Promise<void> {
  const token = await createSession(c.env.DB);
  setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: SESSION_DAYS * 86_400 });
}

/** `passkey` says whether the sign-in screen can offer Face ID. */
export async function me(c: Context<AppEnv>) {
  const passkey = (await c.env.DB.prepare('SELECT 1 FROM credentials LIMIT 1').first()) !== null;
  return c.json({ signedIn: await validSession(c), passkey });
}

export async function logout(c: Context<AppEnv>) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
}
