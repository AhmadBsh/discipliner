#!/usr/bin/env node
/**
 * Ship a new version to the phone without copying an APK.
 *
 *   node scripts/publish.mjs update        JS-only change: the app picks it up by itself on next open
 *   node scripts/publish.mjs apk <file>    native change: the app offers a one-tap install
 *
 * Reads { "url": "https://…workers.dev", "secret": "…" } from server/.publish.json (not in git).
 * For a native change, first bump BOTH "runtimeVersion" and "android.versionCode" in app.json, build the APK, then publish it.
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfgPath = path.join(root, 'server', '.publish.json');
if (!existsSync(cfgPath)) throw new Error(`Missing ${cfgPath} with {"url": "...", "secret": "..."}`);
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
const base = `${cfg.url.replace(/\/+$/, '')}/${cfg.secret.trim()}/updates`;
const app = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8')).expo;

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json', hbc: 'application/javascript', js: 'application/javascript', bundle: 'application/javascript' };

async function call(method, url, body, type) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { method, body, headers: { 'content-type': type } });
      if (!r.ok) throw new Error(`${method} ${url.replace(cfg.secret.trim(), '<secret>')} → ${r.status} ${await r.text()}`);
      return r.json();
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
    }
  }
}

async function publishUpdate() {
  const out = path.join(root, 'dist-update');
  rmSync(out, { recursive: true, force: true });
  execSync(`npx expo export --platform android --output-dir dist-update`, { cwd: root, stdio: 'inherit', shell: true });
  const meta = JSON.parse(readFileSync(path.join(out, 'metadata.json'), 'utf8')).fileMetadata.android;
  const expoClient = JSON.parse(execSync('npx expo config --json --type public', { cwd: root, shell: true }).toString());

  const upload = async (rel, ext, isLaunch) => {
    const bytes = readFileSync(path.join(out, rel));
    const hash = createHash('sha256').update(bytes).digest('base64url');
    const key = createHash('md5').update(bytes).digest('hex');
    const contentType = isLaunch ? 'application/javascript' : TYPES[ext] ?? 'application/octet-stream';
    await call('PUT', `${base}/assets/${key}`, bytes, contentType);
    return { hash, key, contentType, fileExtension: `.${isLaunch ? 'bundle' : ext}` };
  };

  const launchAsset = await upload(meta.bundle, 'bundle', true);
  const assets = [];
  for (const a of meta.assets) assets.push(await upload(a.path, a.ext, false));
  const res = await call('POST', `${base}/publish`, JSON.stringify({ platform: 'android', runtimeVersion: String(app.runtimeVersion), launchAsset, assets, extra: { expoClient } }), 'application/json');
  console.log(`Published update ${res.published} for runtime ${res.runtimeVersion} (${assets.length} assets).`);
}

async function publishApk(file) {
  if (!file || !existsSync(file)) throw new Error('Usage: node scripts/publish.mjs apk <path-to-apk>');
  const bytes = readFileSync(file);
  const CHUNK = 20 * 1024 * 1024;
  const chunks = Math.ceil(bytes.length / CHUNK);
  const versionCode = app.android.versionCode;
  for (let i = 0; i < chunks; i++) {
    await call('PUT', `${base}/apk/${versionCode}/${i}`, bytes.subarray(i * CHUNK, (i + 1) * CHUNK), 'application/octet-stream');
    console.log(`Uploaded chunk ${i + 1}/${chunks}`);
  }
  const notes = process.argv[4] ?? '';
  await call('POST', `${base}/apk-publish`, JSON.stringify({ versionCode, versionName: app.version, chunks, size: statSync(file).size, notes }), 'application/json');
  console.log(`Published APK ${app.version} (versionCode ${versionCode}).`);
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'update') await publishUpdate();
else if (cmd === 'apk') await publishApk(arg);
else console.log('Usage: node scripts/publish.mjs update | apk <file> ["notes"]');
