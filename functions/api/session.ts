import { clearSessionCookie, hasSession, passwordMatches, sessionCookie, sitePassword, type AuthEnv } from '../../server/auth';
import { ApiHttpError, jsonResponse } from '../../server/http';

export const onRequest: PagesFunction<AuthEnv> = async ({ request, env }) => {
  sitePassword(env);
  if (request.method === 'GET') return jsonResponse({ authenticated: await hasSession(request, env) });
  if (!['POST', 'DELETE'].includes(request.method)) return jsonResponse({ error: { message: '请求方法不支持' } }, 405, { Allow: 'GET, POST, DELETE' });
  if (request.headers.get('Origin') !== new URL(request.url).origin) throw new ApiHttpError(403, 'INVALID_ORIGIN', '请求来源无效');
  if (request.method === 'DELETE') return jsonResponse({ authenticated: false }, 200, { 'Set-Cookie': await clearSessionCookie(request, env) });
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new ApiHttpError(400, 'INVALID_INPUT', '请输入密码');
  const reader = request.body?.getReader();
  if (!reader) throw new ApiHttpError(400, 'INVALID_INPUT', '请输入密码');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 4096) throw new ApiHttpError(413, 'INPUT_TOO_LARGE', '密码过长');
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  let input: unknown;
  try {
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    input = JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new ApiHttpError(400, 'INVALID_INPUT', '请输入密码'); }
  const password = (input as { password?: unknown } | null)?.password;
  if (typeof password !== 'string' || !(await passwordMatches(password, env))) throw new ApiHttpError(401, 'INVALID_PASSWORD', '密码不正确');
  return jsonResponse({ authenticated: true }, 200, { 'Set-Cookie': await sessionCookie(request, env) });
};
