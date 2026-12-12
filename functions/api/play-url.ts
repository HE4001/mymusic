import { type B2Env, signTrack } from '../../server/b2';
import { requestedTrack } from '../../server/playback';
import { jsonResponse, methodNotAllowed } from '../../server/http';

export const onRequest: PagesFunction<B2Env> = async ({ request, env }) => {
  if (request.method !== 'GET') {
    return methodNotAllowed();
  }

  const track = requestedTrack(request);
  const signed = await signTrack(env, track.objectKey);
  return jsonResponse({
    trackId: track.id,
    url: signed.url,
    expiresAt: signed.expiresAt,
  });
};
