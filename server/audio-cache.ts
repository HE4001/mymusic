import { signTrack, type B2Env } from './b2';
import { ApiHttpError } from './http';
import { libraryVersion, type LibraryTrack } from './library';

// Cache whole, aligned blocks. A seek and a full playback can share the same bytes.
const BLOCK = 8 * 1024 * 1024;
const EDGE_TTL = 30 * 24 * 60 * 60;

interface Block {
  response: Response;
  start: number;
  size: number;
  etag: string;
  status: 'HIT' | 'MISS' | 'BYPASS';
}

function parseRange(header: string | null) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/i);
  // Ignore unsupported units and multiple ranges, returning the whole representation.
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : null;
  const end = match[2] ? Number(match[2]) : null;
  if ((start !== null && !Number.isSafeInteger(start)) ||
      (end !== null && !Number.isSafeInteger(end))) return null;
  return { start, end };
}

function originFailure() {
  return new ApiHttpError(502, 'AUDIO_UNAVAILABLE', '音频暂时无法读取，请稍后重试');
}

export async function streamAudio(context: EventContext<B2Env, string, unknown>, track: LibraryTrack) {
  const { request, env } = context;
  const { origin: site } = new URL(request.url);
  const version = JSON.stringify([env.B2_ENDPOINT, env.B2_BUCKET, libraryVersion, track.id, track.objectKey]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(version));
  const key = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  const cache = await caches.open('private-audio-v1').catch(() => null);

  async function getBlock(start: number, previous?: Block): Promise<Block> {
    const cacheKey = new Request(`${site}/api/_audio/${key}/${start}`);
    const cached = await cache?.match(cacheKey).catch(() => undefined);
    const size = Number(cached?.headers.get('X-Audio-Size'));
    const etag = cached?.headers.get('ETag');
    if (cached?.body && cached.status === 200 && etag && Number.isSafeInteger(size) &&
        size > start && Number(cached.headers.get('Content-Length')) === Math.min(BLOCK, size - start) &&
        (!previous || (etag === previous.etag && size === previous.size))) {
      return { response: cached, size, etag, start, status: 'HIT' };
    }
    await cached?.body?.cancel();

    const signed = await signTrack(env, track.objectKey);
    const headers = new Headers({ Range: `bytes=${start}-${start + BLOCK - 1}`, 'Accept-Encoding': 'identity' });
    if (previous) headers.set('If-Match', previous.etag);
    const origin = await fetch(signed.url, { headers, redirect: 'manual', cache: 'no-store' })
      .catch(() => { throw originFailure(); });
    if (origin.status === 416 && start > 0 && !previous) {
      // An out-of-bounds probe can omit the length. Resolve it from block zero.
      await origin.body?.cancel();
      return getBlock(0);
    }
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(origin.headers.get('Content-Range') ?? '');
    const total = Number(range?.[3]);
    const tag = origin.headers.get('ETag');
    const length = Math.min(BLOCK, total - start);
    if (!origin.body || origin.status !== 206 || !tag || !range || !Number.isSafeInteger(total) ||
        length <= 0 || Number(range[1]) !== start || Number(range[2]) !== start + length - 1 ||
        Number(origin.headers.get('Content-Length')) !== length ||
        (previous && (previous.etag !== tag || previous.size !== total))) {
      await origin.body?.cancel();
      throw originFailure();
    }

    // Cloudflare rejects 206 in cache.put. Each internal key represents one complete block.
    if (cache) {
      const copy = new Response(origin.clone().body, { headers: {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': `public, max-age=${EDGE_TTL}`,
        'X-Audio-Size': String(total),
        'ETag': tag,
      } });
      context.waitUntil(cache.put(cacheKey, copy).catch(() => {
        console.warn('Audio block cache write failed');
      }));
    }
    return { response: origin, size: total, etag: tag, start, status: cache ? 'MISS' : 'BYPASS' };
  }

  let range = parseRange(request.headers.get('Range'));
  let first = await getBlock(Math.floor((range?.start ?? 0) / BLOCK) * BLOCK);
  const { size, etag } = first;
  const validator = request.headers.get('If-Range');
  if (validator && validator !== etag) range = null;
  let start = 0;
  let end = size - 1;
  if (range) {
    if (range.start === null) {
      start = Math.max(0, size - range.end!);
    } else {
      start = range.start;
      end = Math.min(range.end ?? end, end);
    }
  }
  const headers = new Headers({
    'Content-Type': track.mimeType,
    'Accept-Ranges': 'bytes',
    'ETag': etag,
    'Cache-Control': 'private, no-store',
  });
  if (start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    context.waitUntil(first.response.body!.cancel());
    return new Response(null, { status: 416, headers });
  }
  const offset = Math.floor(start / BLOCK) * BLOCK;
  if (first.start !== offset) {
    context.waitUntil(first.response.body!.cancel());
    first = await getBlock(offset, first);
  }
  headers.set('X-Audio-Cache', first.status);
  if (range) headers.set('Content-Range', `bytes ${start}-${end}/${size}`);

  const stream = new FixedLengthStream(end - start + 1);
  async function pump() {
    let block = first;
    while (true) {
      const from = Math.max(0, start - block.start);
      const until = Math.min(BLOCK, end + 1 - block.start);
      const body = block.response.body!;
      if (from === 0 && until === Math.min(BLOCK, size - block.start)) {
        await body.pipeTo(stream.writable, { preventClose: true });
      } else {
        await writeSlice(body, stream.writable, from, until);
      }
      if (block.start + BLOCK > end) break;
      block = await getBlock(block.start + BLOCK, first);
    }
    await stream.writable.close();
  }
  context.waitUntil(pump().catch(() => stream.writable.abort()));
  return new Response(stream.readable, { status: range ? 206 : 200, headers });
}

async function writeSlice(body: ReadableStream<Uint8Array>, target: WritableStream<Uint8Array>, from: number, until: number) {
  const reader = body.getReader();
  const writer = target.getWriter();
  let position = 0;
  try {
    while (position < until) {
      const { done, value } = await reader.read();
      if (done) throw originFailure();
      if (position + value.length > from) {
        await writer.write(value.subarray(Math.max(0, from - position), until - position));
      }
      position += value.length;
    }
  } finally {
    writer.releaseLock();
    await reader.cancel();
  }
}
