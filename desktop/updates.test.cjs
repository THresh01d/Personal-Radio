const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const fs = require('node:fs/promises');
const { generateKeyPairSync, sign, createHash } = require('node:crypto');
const { createUpdater, newerRelease, parseManifest } = require('./updates.cjs');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const target = { repository: 'Test/Radio', publicKey, build: 1 };
const file = Buffer.from('合成安装包');
const sha256 = createHash('sha256').update(file).digest('hex');
function signed(fields) {
  const payload = JSON.stringify({ product: 'personal-radio-win-x64', version: '0.1.7', build: 2,
    notes: '同版本体验修正', sha256, size: file.length, ...fields });
  return JSON.stringify({ payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64') });
}
async function setup(t, request) {
  const folder = path.resolve(__dirname, '../.cache');
  await fs.mkdir(folder, { recursive: true });
  const directory = await fs.mkdtemp(path.join(folder, 'updater-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const states = [];
  const options = { target, directory, version: '0.1.7', request, publish: state => states.push(state) };
  return { updater: createUpdater(options), directory, states, options };
}
const manifest = 'https://cnb.cool/Test/Radio/-/releases/latest/download/update.json';
const url = 'https://cnb.cool/Test/Radio/-/releases/download/v0.1.7-r2/Personal-Radio-0.1.7-Noncommercial-Win-x64-Setup.exe';

test('允许同版本递增修订，禁止版本回退或重复安装', () => {
  const local = { version: '0.1.7', build: 1 };
  assert.equal(newerRelease({ version: '0.1.7', build: 2 }, local), true);
  assert.equal(newerRelease(local, local), false);
  assert.equal(newerRelease({ version: '0.1.6', build: 999 }, local), false);
  assert.equal(newerRelease({ version: '0.1.10', build: 1 }, local), true);
});
test('签名、平台、文件大小和版本格式均须有效', () => {
  for (const invalid of [{ version: 'v0.1.8-rc' }, { size: 0 }, { product: 'else' }, { build: 3.2 },
    { size: 3e9 }, { sha256: 'bad' }, { notes: '' }]) assert.throws(() => parseManifest(signed(invalid), target));
  assert.throws(() => parseManifest(signed().replace('修正','变化'), target));
  assert.throws(() => parseManifest(signed(), require('./release-target.json')));
});
test('启动静默检查和手动重试，载荷不含本地信息或凭据', async t => {
  let count = 0;
  const { updater } = await setup(t, async (uri, options) => {
    assert.equal(uri, manifest);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'manual');
    if (!count++) throw Error('网络异常');
    return new Response(signed({ build: 1 }));
  });
  await updater.check(true);
  assert.equal(updater.snapshot().automatic, true);
  assert.equal(updater.snapshot().status, 'error');
  await updater.check();
  assert.equal(updater.snapshot().status, 'current');
  assert.equal(await updater.prepareInstall(), undefined);
});
test('不跟随外站、明文和凭据跳转，限制公告长度，拒绝错误页', async t => {
  for (const response of [Response.redirect('https://other.invalid/setup'), Response.redirect('http://asset.cnb.cool/x'),
    Response.redirect('https://name@cnb.cool/test'), new Response('x'.repeat(16385)), new Response('404', {status:404})]) {
    let calls = 0;
    const { updater } = await setup(t, async () => { calls++; return response; });
    await updater.check();
    assert.equal(updater.snapshot().status, 'error');
    assert.equal(calls, 1);
  }
});
test('同号补丁从固定标签下载，重复点击不重下，重启复核缓存后才允许安装', async t => {
  const requests = [];
  const { updater, states, options } = await setup(t, async uri => {
    requests.push(uri);
    if (uri === manifest) return new Response(signed({ url: 'https://other.invalid' }));
    if (uri === url) return Response.redirect('https://asset.cnb.cool/assets/qa');
    return new Response(file);
  });
  await Promise.all([updater.check(true), updater.check()]);
  assert.equal(updater.snapshot().status, 'available');
  assert.equal(await updater.prepareInstall(), undefined);
  await Promise.all([updater.download(), updater.download(), updater.check()]);
  assert.deepEqual(requests, [manifest, url, 'https://asset.cnb.cool/assets/qa']);
  assert.ok(states.some(s => s.received === file.length));
  assert.equal(updater.snapshot().status, 'ready');
  const fresh = createUpdater(options);
  await fresh.check(true);
  assert.equal(fresh.snapshot().status, 'ready');
  const path = await fresh.prepareInstall();
  assert.deepEqual(await fs.readFile(path), file);
  await fs.writeFile(path, Buffer.alloc(file.length));
  assert.equal(await updater.prepareInstall(), undefined);
  assert.equal(updater.snapshot().status, 'failed');
});
test('断线、截断、超长、同长度损坏均不保留半包，重试后恢复', async t => {
  const replies = [null, file.subarray(1), Buffer.concat([file,file]), Buffer.alloc(file.length), file];
  const { updater, directory } = await setup(t, async uri => {
    if (uri === manifest) return new Response(signed());
    const data = replies.shift();
    if (!data) throw Error('断线');
    return new Response(data);
  });
  await updater.check();
  for (let i = 0; i < 4; i++) {
    await updater.download();
    assert.equal(updater.snapshot().status, 'failed');
    assert.deepEqual(await fs.readdir(directory), []);
    assert.equal(await updater.prepareInstall(), undefined);
  }
  await updater.download();
  assert.equal(updater.snapshot().status, 'ready');
});
test('用户取消后不安装，不清理其他文件', async t => {
  const { updater, directory } = await setup(t, async (uri, options) => {
    if (uri === manifest) return new Response(signed());
    options.signal.throwIfAborted();
    throw Error();
  });
  await fs.writeFile(path.join(directory,'other.txt'),'keep');
  await updater.check();
  const pending = updater.download();
  updater.cancel();
  await pending;
  assert.equal(updater.snapshot().status, 'available');
  assert.deepEqual(await fs.readdir(directory), ['other.txt']);
});
