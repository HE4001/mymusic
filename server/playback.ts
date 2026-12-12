import { ApiHttpError } from './http';
import { findTrack, isValidTrackId } from './library';

export function requestedTrack(request: Request) {
  const entries = [...new URL(request.url).searchParams];
  if (entries.length !== 1 || entries[0][0] !== 'id' || !isValidTrackId(entries[0][1])) {
    throw new ApiHttpError(400, 'INVALID_TRACK_ID', '请提供一个合法的歌曲 id');
  }
  const track = findTrack(entries[0][1]);
  if (!track) throw new ApiHttpError(404, 'TRACK_NOT_FOUND', '歌曲不存在或已移除');
  return track;
}
