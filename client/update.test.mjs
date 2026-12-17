import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pack, update, version } from './update.mjs';

test('signed extension activation across launches', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'boss-update-'));
  t.after(() => rm(temp, {recursive:true, force:true}));
  const builtin = join(temp, 'builtin');
  const source = join(temp, 'source');
  const data = join(temp, '用户 data');
  const {privateKey, publicKey} = generateKeyPairSync('rsa', {modulusLength:2048});
  const secret = privateKey.export({format:'der',type:'pkcs8'}).toString('base64');
  const key = publicKey.export({format:'der',type:'spki'}).toString('base64');
  const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'));
  for (const [dir, v] of [[builtin,'0.2.9'], [source,'0.2.10']]) {
    await cp('extension', dir, {recursive:true});
    await writeFile(join(dir, 'manifest.json'), JSON.stringify({...manifest, version:v, key}));
  }
  const resolve = () => update(builtin, data, false);
  const check = (payload, v = '0.2.10') => update(builtin, data, true, async url =>
    url.endsWith('/latest.txt') ? v : payload());
  assert.equal(await resolve(), builtin);
  await assert.rejects(pack(source, secret, 'extension-v0.2.9'), /Tag/);
  const signed = await pack(source, secret, 'extension-v0.2.10');
  const changed = JSON.parse(signed);
  changed.files['background.js'] += ' ';
  await assert.rejects(check(() => JSON.stringify(changed)), /signature/);
  await assert.rejects(check(() => signed, '0.3.0'), /mismatch/);
  await assert.rejects(check(() => {throw Error('connection lost')}), /connection lost/);
  assert.deepEqual(await readdir(data), []);
  await check(() => signed);
  const next = await resolve();
  assert.equal(next, join(data, '0.2.10'));
  assert.equal(await readFile(join(next, 'background.js'), 'utf8'), await readFile(join(source,'background.js'), 'utf8'));
  await check(() => assert.fail('duplicate download'));
  await check(() => assert.fail('downgrade'), '0.2.8');
  await writeFile(join(next,'background.js'), 'tampered');
  await assert.rejects(resolve(), /signature/);
});

test('version bounds', () => {
  for (const s of ['0.0.0','1.0.65536','01.2.3','../1.2.3','1.0.0-beta']) assert.throws(() => version(s));
  assert.ok(version('1.0.0') > version('0.65535.65535'));
});
