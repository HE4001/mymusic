import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { validateLibrary } from '../server/library';
import { listAudioObjects } from './library-sync';

const directory = new URL('../.cache/v2/', import.meta.url);
const library = validateLibrary(JSON.parse(await readFile(new URL('library.json', directory), 'utf8')));
const objects = await listAudioObjects(process.env);
if (objects.size !== library.tracks.length) throw new Error('B2 与曲库数量不匹配，停止导入');
const seen = new Set<string>();
const rows = library.tracks.map((track, ordinal) => {
  const file = objects.get(track.objectKey);
  if (!file?.size || seen.has(track.objectKey)) throw new Error('文件缺失、为空或重复，停止导入');
  seen.add(track.objectKey);
  return [track.id, ordinal, track.title, track.artist, track.album, track.duration,
    track.mimeType, track.objectKey, file.size, file.etag];
});
const revision = createHash('sha256').update(JSON.stringify([library.updatedAt, rows])).digest('hex');
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const sql = [`INSERT OR IGNORE INTO library_revisions (revision, updated_at, track_count)
  VALUES ('${revision}', ${quote(library.updatedAt)}, ${rows.length});`];
for (let i = 0; i < rows.length; i += 20) {
  const batch = rows.slice(i, i + 20);
  const columns = rows[0].map((_, n) => "json_extract(value, '$[" + n + "]')").join(', ');
  sql.push(`INSERT INTO tracks (revision, track_id, ordinal, title, artist, album, duration,
    mime_type, object_key, byte_size, origin_etag)
    SELECT '${revision}', ${columns} FROM json_each(${quote(JSON.stringify(batch))})
    WHERE true ON CONFLICT(revision, track_id) DO NOTHING;`);
}
// Activation is separate. A partial import must never replace the active revision.
await writeFile(new URL('candidate.sql', directory), sql.join('\n') + '\n');
await writeFile(new URL('candidate.json', directory), JSON.stringify({ revision, updatedAt: library.updatedAt, rows }));
console.log('已核对 B2 并生成待发布曲库', rows.length, revision);
