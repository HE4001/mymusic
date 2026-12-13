import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const [mode, approved] = process.argv.slice(2);
const candidate = JSON.parse(await readFile('.cache/v2/candidate.json', 'utf8'));
const { revision, updatedAt, rows } = candidate;
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
if (!['--local', '--remote'].includes(mode) || !Array.isArray(rows) || !rows.length ||
    revision !== digest([updatedAt, rows]) || (mode === '--remote' && approved !== revision)) {
  throw new Error('请核对候选曲库。线上发布需要 --remote 和完整的候选版本号');
}

function execute(...args: string[]) {
  const result = spawnSync(process.execPath, [
    'node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'mymusic-v2',
    mode, '--json', '--yes', ...args,
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('D1 操作失败，请检查 Wrangler 配置、权限和数据库结构');
  return JSON.parse(result.stdout);
}

function query(sql: string) {
  return execute('--command', sql)[0].results;
}

const readActive = () => query('SELECT active_revision FROM app_state WHERE id = 1')[0].active_revision;
const previous = readActive();
if (previous !== null && !/^[a-f0-9]{64}$/.test(previous)) throw new Error('当前版本号无效');
execute('--file', '.cache/v2/candidate.sql');
const meta = query(`SELECT updated_at, track_count FROM library_revisions WHERE revision='${revision}'`)[0];
const stored = query(`SELECT track_id, ordinal, title, artist, album, duration, mime_type,
  object_key, byte_size, origin_etag FROM tracks WHERE revision='${revision}' ORDER BY ordinal`);
const values = stored.map((t: Record<string, unknown>) => [t.track_id, t.ordinal, t.title,
  t.artist, t.album, t.duration, t.mime_type, t.object_key, t.byte_size, t.origin_etag]);
if (meta?.track_count !== rows.length || digest([meta.updated_at, values]) !== revision) {
  throw new Error('回读校验失败，原版本不变');
}
query(`UPDATE app_state SET active_revision='${revision}'
  WHERE id=1 AND active_revision IS ${previous === null ? 'NULL' : "'" + previous + "'"}`);
if (readActive() !== revision) throw new Error('发布时当前版本发生变化，请重新核对');
console.log({ previous, revision, tracks: rows.length });
