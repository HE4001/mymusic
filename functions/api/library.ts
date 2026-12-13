import { readLibrary } from '../../server/repository';
import type { AuthEnv } from '../../server/auth';
import { ApiHttpError, jsonResponse, methodNotAllowed } from '../../server/http';

export const onRequest: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (request.method !== 'GET') {
    return methodNotAllowed();
  }

  const url = new URL(request.url);
  if ([...url.searchParams].length !== 0) {
    throw new ApiHttpError(400, 'INVALID_QUERY', '曲库接口不接受查询参数');
  }

  return jsonResponse(await readLibrary(request, env));
};
