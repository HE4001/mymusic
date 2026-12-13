import { B2ConfigurationError } from '../../server/b2';
import { ApiHttpError, errorResponse } from '../../server/http';
import { type AuthEnv } from '../../server/auth';

const API_PATHS = new Set(['/api/library', '/api/stream', '/api/session']);

function responseForError(error: unknown): Response {
  if (error instanceof ApiHttpError) {
    return errorResponse(error.status, error.code, error.clientMessage);
  }
  if (error instanceof B2ConfigurationError) {
    return errorResponse(500, 'B2_CONFIG_ERROR', '音频存储配置错误');
  }
  return errorResponse(500, 'INTERNAL_ERROR', '服务暂时不可用');
}

export const onRequest: PagesFunction<AuthEnv> = async (context) => {
  const url = new URL(context.request.url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  let response: Response;
  try {
    if ((!local && url.origin !== 'https://music.he4001.cc') || !API_PATHS.has(url.pathname)) {
      throw new ApiHttpError(404, 'API_NOT_FOUND', '接口不存在');
    }
    response = await context.next();
  } catch (error) {
    response = responseForError(error);
  }
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('X-Request-Id', crypto.randomUUID());
  const body = context.request.method === 'HEAD' ? null : response.body;
  return new Response(body, { status: response.status, headers });
};
