import { streamAudio } from '../../server/audio-cache';
import type { B2Env } from '../../server/b2';
import { methodNotAllowed } from '../../server/http';
import { requestedTrack } from '../../server/playback';

// A same-origin media URL lets Safari start play() inside the tap event.
export const onRequest: PagesFunction<B2Env> = async context => {
  if (context.request.method !== 'GET') return methodNotAllowed();
  return streamAudio(context, requestedTrack(context.request));
};
