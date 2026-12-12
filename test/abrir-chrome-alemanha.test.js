'use strict';

// scripts/abrir-chrome-alemanha.sh: own SSH tunnel to the German server, check
// the exit country, then a separate Chrome profile that only goes out through
// it. Only --dry-run is exercised here: it prints the plan and opens nothing.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'abrir-chrome-alemanha.sh');

function run(args) {
  return spawnSync('bash', [SCRIPT, ...args], { encoding: 'utf8', timeout: 10000 });
}

function envFile(text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-de-'));
  const f = path.join(dir, 'proxy.env');
  fs.writeFileSync(f, text);
  return f;
}

const ENV_OK = 'PROXY_SSH_HOST=203.0.113.7\nPROXY_SSH_USER=live\nPROXY_SSH_CHAVE="/tmp/chave_teste"\n';

test('dry run: own tunnel on 1083, Chrome only through it, German language and Berlin time', () => {
  const r = run(['--dry-run', '--env', envFile(ENV_OK)]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ssh .*-D 127\.0\.0\.1:1083 .*live@203\.0\.113\.7/);
  assert.match(r.stdout, /-i \/tmp\/chave_teste/);
  assert.match(r.stdout, /--proxy-server=socks5:\/\/127\.0\.0\.1:1083/);
  assert.match(r.stdout, /--host-resolver-rules=MAP \* ~NOTFOUND , EXCLUDE localhost/);
  assert.match(r.stdout, /--webrtc-ip-handling-policy=disable_non_proxied_udp/);
  assert.match(r.stdout, /--lang=de-DE/);
  assert.match(r.stdout, new RegExp(`--user-data-dir=${os.homedir()}/Chrome-Alemanha`));
  assert.match(r.stdout, /TZ=Europe\/Berlin/);
  assert.match(r.stdout, /https:\/\/www\.tiktok\.com\/live/);
  assert.match(r.stdout, /\[1\/4\] 25%/);
});

test('--url, --porta and --perfil change the plan', () => {
  const r = run(['--dry-run', '--env', envFile(ENV_OK), '--porta', '1099', '--perfil', '/tmp/perfil-x', '--url', 'https://www.tiktok.com/@alguem/live']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /-D 127\.0\.0\.1:1099/);
  assert.match(r.stdout, /--proxy-server=socks5:\/\/127\.0\.0\.1:1099/);
  assert.match(r.stdout, /--user-data-dir=\/tmp\/perfil-x/);
  assert.match(r.stdout, /https:\/\/www\.tiktok\.com\/@alguem\/live/);
});

test('the env file is read, never executed', () => {
  const marker = path.join(os.tmpdir(), `chrome-de-executed-${process.pid}`);
  run(['--dry-run', '--env', envFile(`PROXY_SSH_HOST=203.0.113.7\nPROXY_SSH_USER=live\n$(touch ${marker})\n`)]);
  assert.equal(fs.existsSync(marker), false);
});

test('missing env file, missing host or a bad port stop with a clear message', () => {
  let r = run(['--dry-run', '--env', '/nao/existe/proxy.env']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /proxy\.env/);
  r = run(['--dry-run', '--env', envFile('PROXY_SSH_USER=live\n')]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /PROXY_SSH_HOST/);
  r = run(['--dry-run', '--env', envFile(ENV_OK), '--porta', 'abc']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /porta/);
});

test('a URL that is not http(s) is refused', () => {
  const r = run(['--dry-run', '--env', envFile(ENV_OK), '--url', 'file:///etc/passwd']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /url/i);
});
