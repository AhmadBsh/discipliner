/**
 * Self-hosted app updates on the same Worker (expo-updates protocol v1 + a one-tap APK download).
 *
 * Public (the app reads these; they only contain the app's own code):
 *   GET /updates/manifest          latest JS update for the caller's runtime version, or 204
 *   GET /updates/assets/<key>      bundle and asset files
 *   GET /updates/apk.json          newest full APK { versionCode, versionName, size, notes }
 *   GET /updates/discipliner.apk   that APK (stored in chunks, KV values max 25 MB)
 * Secret (scripts/publish.mjs on the PC writes these):
 *   PUT  /<SECRET>/updates/assets/<key>      file bytes, header content-type
 *   POST /<SECRET>/updates/publish           { platform, runtimeVersion, launchAsset, assets, extra }
 *   PUT  /<SECRET>/updates/apk/<versionCode>/<n>   APK chunk n
 *   POST /<SECRET>/updates/apk-publish       { versionCode, versionName, chunks, size, notes }
 */

export interface UpdatesEnv {
  UPDATES: KVNamespace;
}

interface AssetMeta { hash: string; key: string; contentType: string; fileExtension?: string }
interface Stored {
  id: string;
  createdAt: string;
  runtimeVersion: string;
  launchAsset: AssetMeta;
  assets: AssetMeta[];
  extra: Record<string, unknown>;
}
interface ApkInfo { versionCode: number; versionName: string; chunks: number; size: number; notes?: string; publishedAt: string }

const protocolHeaders = { 'expo-protocol-version': '1', 'expo-sfv-version': '0', 'cache-control': 'private, max-age=0' };

export async function publicUpdates(req: Request, env: UpdatesEnv, parts: string[]): Promise<Response> {
  const origin = new URL(req.url).origin;
  const [, what, key] = parts; // ['updates', what, key]

  if (what === 'manifest') {
    const platform = req.headers.get('expo-platform') ?? new URL(req.url).searchParams.get('platform') ?? 'android';
    const runtime = req.headers.get('expo-runtime-version') ?? new URL(req.url).searchParams.get('runtime-version');
    if (!runtime) return new Response('expo-runtime-version header required', { status: 400 });
    const m = await env.UPDATES.get<Stored>(`manifest:${platform}:${runtime}`, 'json');
    if (!m) return new Response(null, { status: 204, headers: protocolHeaders });
    const url = (a: AssetMeta) => ({ ...a, url: `${origin}/updates/assets/${a.key}` });
    const body = { ...m, launchAsset: url(m.launchAsset), assets: m.assets.map(url), metadata: {} };
    return new Response(JSON.stringify(body), { headers: { ...protocolHeaders, 'content-type': 'application/json' } });
  }

  if (what === 'assets' && key) {
    const r = await env.UPDATES.getWithMetadata<{ contentType: string }>(`asset:${key}`, 'arrayBuffer');
    if (!r.value) return new Response('Not found', { status: 404 });
    return new Response(r.value, {
      headers: { 'content-type': r.metadata?.contentType ?? 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' },
    });
  }

  if (what === 'apk.json') {
    const info = await env.UPDATES.get<ApkInfo>('apk:latest', 'json');
    return new Response(JSON.stringify(info ?? null), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }

  if (what === 'discipliner.apk') {
    const info = await env.UPDATES.get<ApkInfo>('apk:latest', 'json');
    if (!info) return new Response('No APK published', { status: 404 });
    const stream = new ReadableStream({
      async start(ctl) {
        for (let i = 0; i < info.chunks; i++) {
          const part = await env.UPDATES.get(`apk:${info.versionCode}:${i}`, 'arrayBuffer');
          if (!part) {
            ctl.error(new Error(`missing chunk ${i}`));
            return;
          }
          ctl.enqueue(new Uint8Array(part));
        }
        ctl.close();
      },
    });
    return new Response(stream, {
      headers: {
        'content-type': 'application/vnd.android.package-archive',
        'content-length': String(info.size),
        'content-disposition': `attachment; filename="Discipliner-${info.versionName}.apk"`,
        'cache-control': 'no-store',
      },
    });
  }
  return new Response('Not found', { status: 404 });
}

export async function secretUpdates(req: Request, env: UpdatesEnv, parts: string[]): Promise<Response> {
  const [, what, a, b] = parts; // ['updates', what, ...]
  const ok = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

  if (what === 'assets' && a && req.method === 'PUT') {
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(a)) return new Response('bad key', { status: 400 });
    if (await env.UPDATES.get(`asset:${a}`, 'stream').then((s) => (s ? (s.cancel(), true) : false))) return ok({ exists: a });
    await env.UPDATES.put(`asset:${a}`, await req.arrayBuffer(), { metadata: { contentType: req.headers.get('content-type') ?? 'application/octet-stream' } });
    return ok({ stored: a });
  }

  if (what === 'publish' && req.method === 'POST') {
    const m = (await req.json()) as Omit<Stored, 'id' | 'createdAt'> & { platform?: string };
    if (!m.runtimeVersion || !m.launchAsset?.hash) return new Response('runtimeVersion and launchAsset required', { status: 400 });
    for (const x of [m.launchAsset, ...(m.assets ?? [])])
      if (!(await env.UPDATES.get(`asset:${x.key}`, 'stream').then((s) => (s ? (s.cancel(), true) : false)))) return new Response(`asset ${x.key} not uploaded`, { status: 400 });
    const stored: Stored = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      runtimeVersion: m.runtimeVersion,
      launchAsset: m.launchAsset,
      assets: m.assets ?? [],
      extra: m.extra ?? {},
    };
    await env.UPDATES.put(`manifest:${m.platform ?? 'android'}:${m.runtimeVersion}`, JSON.stringify(stored));
    return ok({ published: stored.id, runtimeVersion: stored.runtimeVersion });
  }

  if (what === 'apk' && a && b && req.method === 'PUT') {
    await env.UPDATES.put(`apk:${Number(a)}:${Number(b)}`, await req.arrayBuffer());
    return ok({ stored: `${a}/${b}` });
  }

  if (what === 'apk-publish' && req.method === 'POST') {
    const info = (await req.json()) as ApkInfo;
    for (let i = 0; i < info.chunks; i++)
      if (!(await env.UPDATES.get(`apk:${info.versionCode}:${i}`, 'stream').then((s) => (s ? (s.cancel(), true) : false)))) return new Response(`chunk ${i} missing`, { status: 400 });
    await env.UPDATES.put('apk:latest', JSON.stringify({ ...info, publishedAt: new Date().toISOString() }));
    return ok({ published: info.versionCode });
  }
  return new Response('Not found', { status: 404 });
}
