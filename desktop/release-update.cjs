// 只在发布电脑运行。密钥以 Windows 当前用户的 DPAPI 加密，绝不随客户端分发。
const { spawnSync } = require('node:child_process');
const { createHash, generateKeyPairSync, sign, createPrivateKey, createPublicKey } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const keyDir = path.join(process.env.LOCALAPPDATA, 'PersonalRadio-Publisher');
const keyPath = path.join(keyDir, 'update-signing.dpapi');
const config = path.join(__dirname, 'release-target.json');
const target = require(config);
const version = require('./package.json').version;

function protect(input, method) {
  const script = 'Add-Type -AssemblyName System.Security; $ErrorActionPreference="Stop"; '
    + '$b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); '
    + '[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::'
    + method + '($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))';
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true, input: input.toString('base64'), encoding: 'utf8',
  });
  if (result.status || !result.stdout) throw Error('无法访问 Windows 当前用户的签名密钥。');
  return Buffer.from(result.stdout, 'base64');
}

async function run() {
  const [action, filename, destination, notes] = process.argv.slice(2);
  if (action === 'init') {
    if (target.publicKey || fs.existsSync(keyPath)) throw Error('已有签名配置，不允许覆盖。');
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const blob = protect(privateKey.export({ type: 'pkcs8', format: 'der' }), 'Protect');
    fs.mkdirSync(keyDir, { recursive: true });
    fs.writeFileSync(keyPath, blob, { flag: 'wx' });
    const publicText = publicKey.export({ type: 'spki', format: 'pem' });
    fs.writeFileSync(config, JSON.stringify({ ...target, build: 1, publicKey: publicText }, null, 2) + '\n');
    return;
  }
  if (action !== 'sign' || !filename || !destination || !notes?.trim()) {
    throw Error('用法：node release-update.cjs sign 安装包 新输出目录 "更新摘要"');
  }
  const key = createPrivateKey({ key: protect(fs.readFileSync(keyPath), 'Unprotect'), format: 'der', type: 'pkcs8' });
  if (createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== target.publicKey) throw Error('签名密钥不匹配。');
  const tag = 'v' + version + '-r' + target.build;
  const name = 'Personal-Radio-' + version + '-Noncommercial-Win-x64-Setup.exe';
  if (path.basename(filename) !== name) throw Error('请使用当前版本非商业发行安装包。');
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of fs.createReadStream(filename)) { hash.update(chunk); size += chunk.length; }
  const sha256 = hash.digest('hex');
  const payload = JSON.stringify({ product: 'personal-radio-win-x64', version, build: target.build, notes, size, sha256 });
  const signature = sign(null, Buffer.from(payload), key).toString('base64');
  const manifest = JSON.stringify({ payload, signature }, null, 2) + '\n';
  require('./updates.cjs').parseManifest(manifest, target);
  fs.mkdirSync(destination);
  fs.copyFileSync(filename, path.join(destination, name), fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(path.join(destination, 'update.json'), manifest, { flag: 'wx' });
  fs.writeFileSync(path.join(destination, 'SHA256SUMS.txt'), sha256 + '  ' + name + '\n', { flag: 'wx' });
  console.log(tag, name, size, sha256);
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
