import { sync } from './store';
import { publicUpdates, secretUpdates } from './updates';
import { callTool, INSTRUCTIONS, TOOLS } from './tools';

export interface Env {
  DB: D1Database;
  UPDATES: KVNamespace;
  /** Long random string; the only thing that guards the connector. Set with `wrangler secret put SECRET`. */
  SECRET: string;
}

/** Constant-time string compare, so the secret can't be guessed by timing. */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

interface Rpc { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, any> }

async function handleRpc(env: Env, m: Rpc): Promise<unknown | null> {
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: m.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  if (m.id === undefined) return null; // notification
  switch (m.method) {
    case 'initialize': {
      const asked = m.params?.protocolVersion;
      return reply({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'discipliner', title: 'Discipliner', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = String(m.params?.name ?? '');
      try {
        const out = await callTool(env.DB, name, m.params?.arguments ?? {});
        return reply({ content: [{ type: 'text', text: JSON.stringify(out, null, 1) }] });
      } catch (e) {
        return reply({ content: [{ type: 'text', text: `Error: ${(e as Error).message}` }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${m.method}`);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'updates' && req.method === 'GET') return publicUpdates(req, env, parts);
    const [secret, route] = parts;
    const key = (env.SECRET ?? '').trim(); // a secret piped in on Windows can carry a trailing newline
    if (key.length < 24 || !same(secret ?? '', key)) return new Response('Not found', { status: 404 });

    if (route === 'mcp') {
      if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
      let body: Rpc | Rpc[];
      try {
        body = await req.json();
      } catch {
        return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
      }
      if (Array.isArray(body)) {
        const out = (await Promise.all(body.map((m) => handleRpc(env, m)))).filter((x) => x !== null);
        return out.length ? json(out) : new Response(null, { status: 202 });
      }
      const out = await handleRpc(env, body);
      return out === null ? new Response(null, { status: 202 }) : json(out);
    }

    if (route === 'sync' && req.method === 'POST') {
      try {
        return json(await sync(env.DB, await req.json()));
      } catch (e) {
        return json({ error: (e as Error).message }, 400);
      }
    }

    if (route === 'updates') return secretUpdates(req, env, parts.slice(1));

    if (route === undefined) return json({ ok: true, name: 'Discipliner connector' });
    return new Response('Not found', { status: 404 });
  },
};
