import { streamAudio } from '../../server/audio-cache';
import type { AuthEnv } from '../../server/auth';
import type { B2Env } from '../../server/b2';
import { ApiHttpError, errorResponse } from '../../server/http';
import { isValidTrackId } from '../../server/library';
import { readSource } from '../../server/repository';

export const onRequest: PagesFunction<AuthEnv & B2Env> = async context => {
  const { request, env } = context;
  if (!['HEAD', 'GET'].includes(request.method)) {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', '请求方法不支持', { Allow: 'GET, HEAD' });
  }
  const entries = [...new URL(request.url).searchParams];
  if (entries.length !== 1 || entries[0][0] !== 'id' || !isValidTrackId(entries[0][1])) {
    throw new ApiHttpError(400, 'INVALID_TRACK_ID', '请提供一个合法的歌曲 id');
  }
  return streamAudio(context, await readSource(request, env, entries[0][1]));
};
