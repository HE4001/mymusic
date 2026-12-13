import { database, sessionFrom, sessionHash, sitePassword, unavailable, type AuthEnv } from './auth';
import { ApiHttpError } from './http';
import type { Library, Track } from '../src/types';

export type AudioSource = Pick<Track, 'id' | 'mimeType'> & {
  objectKey: string;
  byteSize: number;
  originEtag: string;
};

function loginRequired(): never {
  throw new ApiHttpError(401, 'LOGIN_REQUIRED', '请输入访问密码');
}

async function requireHash(request: Request, env: AuthEnv) {
  sitePassword(env);
  return (await sessionHash(request)) ?? loginRequired();
}

export async function readLibrary(request: Request, env: AuthEnv): Promise<Library> {
  const hash = await requireHash(request, env);
  const { results } = await database(() => env.DB.prepare(`
    SELECT r.updated_at AS updatedAt, r.track_count AS total, h.album IS NOT NULL AS hidden,
      t.track_id AS id, t.title, t.artist, t.album, t.duration, t.mime_type AS mimeType
    ${sessionFrom}
    LEFT JOIN library_revisions r ON r.revision = a.active_revision
    LEFT JOIN tracks t ON t.revision = r.revision
    LEFT JOIN hidden_albums h ON h.album = t.album
    ORDER BY t.ordinal
  `).bind(hash).all<Track & { updatedAt: string; total: number; hidden: number }>());
  if (!results.length) return loginRequired();
  const { updatedAt, total } = results[0];
  if (!updatedAt || results.length !== total || results.some(row => !row.id)) return unavailable();
  const tracks = results.filter(row => !row.hidden).map(({ id, title, artist, album, duration, mimeType }) =>
    ({ id, title, artist, album, duration, mimeType }));
  return { schemaVersion: 1, updatedAt, tracks };
}

export async function readSource(request: Request, env: AuthEnv, id: string): Promise<AudioSource> {
  const hash = await requireHash(request, env);
  const row = await database(() => env.DB.prepare(`
    SELECT a.active_revision AS revision, t.track_id AS id, t.mime_type AS mimeType,
      t.object_key AS objectKey, t.byte_size AS byteSize, t.origin_etag AS originEtag
    ${sessionFrom}
    LEFT JOIN tracks t ON t.revision = a.active_revision AND t.track_id = ?2
  `).bind(hash, id).first<AudioSource & { revision: string }>());
  if (!row) return loginRequired();
  if (!row.revision) return unavailable();
  if (!row.id) throw new ApiHttpError(404, 'TRACK_NOT_FOUND', '歌曲不存在或已移除');
  if (!Number.isSafeInteger(row.byteSize) || row.byteSize <= 0 || !row.originEtag) return unavailable();
  return row;
}
