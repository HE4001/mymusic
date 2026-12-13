import { readFile, writeFile, rename } from 'node:fs/promises';
import { validateLibrary } from '../server/library';
import { listAudioObjects, makeLibrary } from './library-sync';
import { readAudioTags } from './audio-metadata';

// Run explicitly before build; ordinary local builds remain offline.

try {
  const target = new URL('../.cache/v2/library.json', import.meta.url);
  const previous = validateLibrary(JSON.parse(await readFile(target, 'utf8')));
  const files = await listAudioObjects(process.env);
  if (previous.tracks.some(t => !files.has(t.objectKey))) throw new Error('需要手动确认移除或重命名');
  const keys = [...files.keys()];
  const oldKeys = new Set(previous.tracks.map(t => t.objectKey));
  const added = keys.filter(key => !oldKeys.has(key));
  const candidate = added.length ? makeLibrary(added, previous, await readAudioTags(added, process.env)) : previous;
  const library = { ...candidate, tracks: [...previous.tracks, ...candidate.tracks.filter(t => !oldKeys.has(t.objectKey))] };
  const temporary = new URL('../.cache/v2/library.json.tmp', import.meta.url);
  await writeFile(temporary, `${JSON.stringify(library, null, 2)}\n`, 'utf8');
  await rename(temporary, target);
  console.log(`B2 曲库同步成功：${library.tracks.length} 首。`);
} catch {
  // Do not print raw SDK errors, request URLs, keys, or object names.
  console.error('B2 曲库同步失败，原清单未被覆盖。检查五项B2配置及listFiles/readFiles权限。');
  process.exitCode = 1;
}
