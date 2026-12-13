import { ApiHttpError } from './http';

export interface AuthEnv { SITE_PASSWORD?: string; DB: D1Database }
const TTL = 7 * 24 * 60 * 60;
const encoder = new TextEncoder();
const cookieName = (request: Request) => new URL(request.url).protocol === 'https:' ? '__Host-music_session' : 'music_session';

export function sitePassword(env: AuthEnv): string {
  if (!env.SITE_PASSWORD || env.SITE_PASSWORD.length < 12) {
    throw new ApiHttpError(503, 'PASSWORD_NOT_CONFIGURED', '管理员尚未配置访问密码');
  }
  return env.SITE_PASSWORD;
}

export async function passwordMatches(input: string, env: AuthEnv) {
  const digest = (value: string) => crypto.subtle.digest('SHA-256', encoder.encode(value));
  const [left, right] = await Promise.all([digest(input), digest(sitePassword(env))]);
  const subtle = crypto.subtle as SubtleCrypto & { timingSafeEqual(a: ArrayBuffer, b: ArrayBuffer): boolean };
  return subtle.timingSafeEqual(left, right);
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

async function hashToken(token: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))));
}

function cookie(request: Request, token: string, maxAge: number) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return cookieName(request) + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + secure;
}

export async function sessionHash(request: Request) {
  const prefix = cookieName(request) + '=';
  const token = request.headers.get('Cookie')?.split(';').map(s => s.trim())
    .find(s => s.startsWith(prefix))?.slice(prefix.length);
  return token && /^[a-f0-9]{64}$/.test(token) ? hashToken(token) : null;
}

export function unavailable(): never {
  throw new ApiHttpError(503, 'DATABASE_UNAVAILABLE', '暂时无法读取会话或曲库，请稍后重试');
}

export async function database<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch { return unavailable(); }
}

// Always read the primary. A committed logout must invalidate the next range request.
export const sessionFrom = `FROM sessions s JOIN app_state a ON a.id = 1
  AND s.session_epoch = a.session_epoch AND s.expires_at > unixepoch()
  AND s.token_hash = ?1`;

export async function hasSession(request: Request, env: AuthEnv) {
  const hash = await sessionHash(request);
  return !!hash && !!await database(() => env.DB.prepare('SELECT 1 ' + sessionFrom).bind(hash).first());
}

export async function sessionCookie(request: Request, env: AuthEnv) {
  const old = await sessionHash(request);
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await hashToken(token);
  const db = env.DB;
  await database(() => db.batch([
    db.prepare('DELETE FROM sessions WHERE token_hash = ? OR expires_at <= unixepoch()').bind(old),
    db.prepare(`INSERT INTO sessions(token_hash, expires_at, session_epoch)
      VALUES (?, unixepoch() + ?, (SELECT session_epoch FROM app_state WHERE id=1))`).bind(hash, TTL),
  ]));
  return cookie(request, token, TTL);
}

export async function clearSessionCookie(request: Request, env: AuthEnv) {
  const hash = await sessionHash(request);
  if (hash) await database(() => env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run());
  return cookie(request, '', 0);
}
