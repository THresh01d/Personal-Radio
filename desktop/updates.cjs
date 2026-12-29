const { createHash, verify } = require('node:crypto');
const { createReadStream, createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');

const MAX_MANIFEST = 16384;
const VERSION = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
class UpdateError extends Error {}

function newerRelease(remote, local) {
  const a = remote.version.split('.').map(Number);
  const b = local.version.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return remote.build > local.build;
}

function parseManifest(text, target) {
  try {
    const { payload, signature } = JSON.parse(text);
    if (typeof payload !== 'string' || typeof signature !== 'string' ||
        !verify(null, Buffer.from(payload), target.publicKey, Buffer.from(signature, 'base64'))) throw Error();
    const info = JSON.parse(payload);
    if (info.product !== 'personal-radio-win-x64' || typeof info.version !== 'string' || !VERSION.test(info.version)
      || !Number.isSafeInteger(info.build) || info.build < 1
      || !Number.isSafeInteger(info.size) || info.size < 1 || info.size > 2 ** 31
      || typeof info.notes !== 'string' || !info.notes.trim() || info.notes.length > 1200
      || typeof info.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(info.sha256)) throw Error();
    return info;
  } catch {
    throw new UpdateError('更新公告未通过签名或格式校验，已停止更新。');
  }
}

// 清单只描述版本和文件摘要。下载地址始终由程序构造，不接收页面传入的路径或命令。
async function openFile(url, signal, request) {
  for (let i = 0; i < 4; i++) {
    const response = await request(url, { signal, redirect: 'manual', credentials: 'omit',
      headers: { 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity' } });
    if (response.status === 200 && response.body) return response;
    await response.body?.cancel();
    if (response.status === 404) throw new UpdateError('更新文件尚未发布，请稍后再试。');
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const redirect = new URL(response.headers.get('location'), url);
    if (!['https://cnb.cool', 'https://asset.cnb.cool'].includes(redirect.origin)
        || redirect.username || redirect.password) break;
    url = redirect.href;
  }
  throw new UpdateError('更新服务暂时不可用，请稍后再试。');
}

async function verifyFile(file, info) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size !== info.size) return false;
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex') === info.sha256;
}

function createUpdater({ target, version, directory, publish, request = fetch }) {
  const base = 'https://cnb.cool/' + target.repository + '/-/releases/';
  let state = { status: 'idle' };
  let release;
  let controller;
  let stopped = false;
  const cachedFile = () => path.join(directory, release.sha256 + '.exe');
  const change = (status, details = {}) => {
    if (stopped) return;
    state = { status, ...details };
    if (release) Object.assign(state, { version: release.version, notes: release.notes, total: release.size });
    publish(state);
  };

  async function check(automatic = false) {
    if (stopped || ['checking','downloading','verifying','installing'].includes(state.status)) return;
    if (automatic && state.status !== 'idle') return;
    if (['available','ready'].includes(state.status)) return publish(state);
    release = null;
    change('checking', { automatic });
    try {
      const response = await openFile(base + 'latest/download/update.json', AbortSignal.timeout(12000), request);
      let bytes = Buffer.alloc(0);
      for await (const chunk of response.body) {
        if (bytes.length + chunk.length > MAX_MANIFEST) throw new UpdateError('更新公告格式异常。');
        bytes = Buffer.concat([bytes, chunk]);
      }
      const info = parseManifest(bytes.toString('utf8'), target);
      if (!newerRelease(info, { version, build: target.build })) return change('current', { automatic });
      release = info;
      // 用户选择稍后安装时，重开应用仍独立验证已下载的文件。
      const cached = await verifyFile(cachedFile(), info).catch(() => false);
      change(cached ? 'ready' : 'available');
    } catch (error) {
      change('error', { automatic, message: error instanceof UpdateError ? error.message : '检查更新失败，请检查网络后重试。' });
    }
  }

  async function download() {
    if (stopped || !release || !['available','failed'].includes(state.status)) return;
    controller = new AbortController();
    const { signal } = controller;
    change('downloading', { received: 0 });
    const file = cachedFile();
    const part = file + '.part';
    let timer;
    const touch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort('timeout'), 30000);
      timer.unref();
    };
    try {
      await fs.mkdir(directory, { recursive: true });
      // 每次只保留一个已验证的安装包，避免多个大版本长期占用用户磁盘。
      for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        if (entry.isFile() && /^[0-9a-f]{64}\.exe(?:\.part)?$/.test(entry.name)) {
          await fs.rm(path.join(directory, entry.name), { force: true }).catch(() => {});
        }
      }
      await fs.rm(part, { force: true });
      const tag = 'v' + release.version + '-r' + release.build;
      const name = 'Personal-Radio-' + release.version + '-Noncommercial-Win-x64-Setup.exe';
      touch();
      const response = await openFile(base + 'download/' + tag + '/' + name, signal, request);
      let received = 0;
      let last = 0;
      const hash = createHash('sha256');
      const mismatch = new UpdateError('安装包校验失败，已丢弃文件。请重新下载。');
      async function* chunks() {
        for await (const chunk of response.body) {
          touch();
          received += chunk.length;
          if (received > release.size) throw mismatch;
          hash.update(chunk);
          if (Date.now() - last > 150) {
            change('downloading', { received });
            last = Date.now();
          }
          yield chunk;
        }
      }
      await pipeline(chunks(), createWriteStream(part, { flags: 'wx' }), { signal });
      clearTimeout(timer);
      if (signal.aborted) throw Error();
      if (received !== release.size || hash.digest('hex') !== release.sha256) throw mismatch;
      change('verifying');
      await fs.rename(part, file);
      change('ready');
    } catch (error) {
      await fs.rm(part, { force: true }).catch(() => {});
      if (signal.reason === 'cancel') return change('available');
      const message = error instanceof UpdateError ? error.message : error.code === 'ENOSPC'
        ? '磁盘空间不足，请清理后重试。' : '下载中断，请检查网络和可用空间后重试。';
      change('failed', { message });
    } finally {
      clearTimeout(timer);
      controller = null;
    }
  }

  async function prepareInstall() {
    if (stopped || state.status !== 'ready') return;
    change('verifying');
    const file = cachedFile();
    if (!await verifyFile(file, release).catch(() => false)) {
      change('failed', { message: '安装包已损坏或丢失，请重新下载。' });
      return;
    }
    if (stopped) return;
    change('installing');
    return file;
  }

  return {
    check, download, prepareInstall, snapshot: () => state,
    cancel() { if (state.status === 'downloading') controller?.abort('cancel'); },
    stop() { stopped = true; controller?.abort('cancel'); },
  };
}

module.exports = { createUpdater, newerRelease, parseManifest };
