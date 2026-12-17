import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const base = 'https://downloads.boss-cli.com/extension/v1';
const limit = 2 * 1024 * 1024;
const required = ['manifest.json', 'background.js', 'page-guard.js', 'request-rules.js',
  'popup.html', 'popup.js', 'popup.css', 'newtab.html', 'newtab.js', 'newtab.css'];

export function version(s) {
  if (typeof s !== 'string' || !/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){2}$/.test(s))
    throw Error('Invalid extension version: ' + s);
  const parts = s.split('.').map(Number);
  if (parts.some(n => n > 65535) || !parts.some(Boolean)) throw Error('Invalid version: ' + s);
  return parts.reduce((n, part) => n * 65536 + part);
}

async function filesAt(dir) {
  const files = {};
  for (const name of (await readdir(dir)).sort()) {
    if (name === 'README.md' || name === 'signature') continue;
    if (!/^[a-z0-9_-]+\.(js|json|html|css)$/.test(name)) throw Error('Unexpected extension file: ' + name);
    files[name] = await readFile(join(dir, name), 'utf8');
  }
  for (const name of required) if (!files[name]) throw Error('Missing extension file: ' + join(dir, name));
  return files;
}

function validate(bundle, key, expected) {
  const { files, signature } = bundle;
  const bytes = Buffer.from(JSON.stringify(files));
  if (!verify('sha256', bytes, createPublicKey({key: Buffer.from(key, 'base64'), type:'spki', format:'der'}),
    Buffer.from(signature, 'base64'))) throw Error('Invalid extension signature');
  const manifest = JSON.parse(files['manifest.json']);
  if (manifest.version !== expected || manifest.key !== key || manifest.manifest_version !== 3)
    throw Error('Extension identity or version mismatch: ' + expected);
  for (const name of Object.keys(files))
    if (!/^[a-z0-9_-]+\.(js|json|html|css)$/.test(name)) throw Error('Unsafe filename: ' + name);
  for (const name of required) if (!files[name]) throw Error('Missing extension file: ' + name);
}

export async function pack(dir, secret, tag) {
  const files = await filesAt(dir);
  const manifest = JSON.parse(files['manifest.json']);
  version(manifest.version);
  if (tag !== 'extension-v' + manifest.version) throw Error('Tag must match extension version ' + manifest.version);
  const key = createPrivateKey({key: Buffer.from(secret, 'base64'), type:'pkcs8', format:'der'});
  const signature = sign('sha256', Buffer.from(JSON.stringify(files)), key).toString('base64');
  const bundle = { files, signature };
  validate(bundle, manifest.key, manifest.version);
  const json = JSON.stringify(bundle);
  if (Buffer.byteLength(json) > limit) throw Error('Extension bundle too large');
  return json;
}

async function download(url, max) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!response.ok) throw Error(url + ' HTTP ' + response.status);
  const chunks = [];
  for await (const chunk of response.body) {
    max -= chunk.length;
    if (max < 0) throw Error('Response too large: ' + url);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// Only complete, immutable directories are visible to the next launch.
export async function update(builtin, data, check, get = download) {
  const manifest = JSON.parse(await readFile(join(builtin, 'manifest.json'), 'utf8'));
  let active = manifest.version;
  version(active);
  await mkdir(data, {recursive:true});
  for (const name of await readdir(data)) {
    if (/^\d+\.\d+\.\d+$/.test(name) && version(name) > version(active)) active = name;
  }
  if (!check) {
    if (active === manifest.version) {
      await filesAt(builtin);
      return builtin;
    }
    const dir = join(data, active);
    validate({files: await filesAt(dir), signature: await readFile(join(dir, 'signature'), 'utf8')}, manifest.key, active);
    return dir;
  }
  const latest = (await get(base + '/latest.txt', 64)).trim();
  if (version(latest) <= version(active)) return;
  const bundle = JSON.parse(await get(base + '/' + latest + '.json', limit));
  validate(bundle, manifest.key, latest);
  const tmp = await mkdtemp(join(data, '.stage-'));
  try {
    for (const [name, content] of Object.entries(bundle.files)) await writeFile(join(tmp, name), content, {flag:'wx'});
    await writeFile(join(tmp, 'signature'), bundle.signature, {flag:'wx'});
    await rename(tmp, join(data, latest));
  } finally {
    await rm(tmp, {recursive:true, force:true});
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , mode, data] = process.argv;
  try {
    if (mode === 'pack') {
      await writeFile(data, await pack('extension', process.env.EXTENSION_SIGNING_KEY, process.env.GITHUB_REF_NAME));
    } else {
      if (!['resolve', 'check'].includes(mode)) throw Error('Invalid updater mode');
      const dir = await update(join(root, 'extension'), data, mode === 'check');
      if (dir) process.stdout.write(dir);
    }
  } catch (error) {
    console.error(error);
    if (mode === 'check' && existsSync(data))
      await appendFile(join(data, 'update.log'), new Date().toISOString() + ' ' + error.stack + '\n');
    process.exitCode = 1;
  }
}
