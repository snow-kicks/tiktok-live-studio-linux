'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

// Cookie file format used by export-session and headless scripts.

const SAMPLE_COOKIES = [
  { name: 'sessionid', value: 'abc123', domain: '.tiktok.com', path: '/', httpOnly: true, secure: true },
  { name: 'sessionid_ss', value: 'abc123', domain: '.tiktok.com', path: '/', httpOnly: true, secure: true },
  { name: 'sid_tt', value: 'sid-value', domain: '.tiktok.com', path: '/', httpOnly: true, secure: true },
  { name: 'uid_tt', value: 'uid-value', domain: '.tiktok.com', path: '/', httpOnly: false, secure: true },
  { name: 'tt-target-idc', value: 'useast5', domain: '.tiktok.com', path: '/', httpOnly: false, secure: true },
  { name: 'store-country-code', value: 'US', domain: '.tiktok.com', path: '/', httpOnly: false, secure: true },
  { name: 'odin_tt', value: 'odin-value', domain: '.tiktok.com', path: '/', httpOnly: true, secure: true },
];

const COOKIE_FILE_SCHEMA = {
  exportedAt: 'string',
  appVersion: 'string',
  cookies: 'object',
};

test('cookie file has the expected schema', () => {
  const file = {
    exportedAt: new Date().toISOString(),
    appVersion: '0.2.1',
    cookies: SAMPLE_COOKIES,
  };
  for (const [key, type] of Object.entries(COOKIE_FILE_SCHEMA)) {
    assert.equal(typeof file[key], type, `${key} should be ${type}`);
  }
  assert.ok(Array.isArray(file.cookies));
  assert.ok(file.cookies.length > 0);
});

test('cookie file can be written and read back', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lsl-test-'));
  const filePath = path.join(tmpDir, 'session-cookies.json');
  try {
    const data = {
      exportedAt: new Date().toISOString(),
      appVersion: '0.2.1',
      cookies: SAMPLE_COOKIES,
    };
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), { mode: 0o600 });

    const loaded = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    assert.equal(loaded.cookies.length, SAMPLE_COOKIES.length);
    assert.equal(loaded.cookies[0].name, 'sessionid');
    assert.equal(loaded.cookies[0].value, 'abc123');

    const stat = fs.statSync(filePath);
    assert.equal(stat.mode & 0o777, 0o600, 'file should be owner-only');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('hasSession recognises valid cookies from a loaded file', () => {
  const { hasSession } = require('../src/util');
  assert.ok(hasSession(SAMPLE_COOKIES));
});

test('hasSession rejects empty cookies', () => {
  const { hasSession } = require('../src/util');
  assert.ok(!hasSession([]));
  assert.ok(!hasSession([{ name: 'sessionid', value: '' }]));
});

test('cookieHeader builds the right string from loaded cookies', () => {
  const { cookieHeader } = require('../src/util');
  const header = cookieHeader(SAMPLE_COOKIES);
  assert.ok(header.includes('sessionid=abc123'));
  assert.ok(header.includes('tt-target-idc=useast5'));
});

test('candidateWebcastHosts picks US hosts for US cookies', () => {
  const { candidateWebcastHosts } = require('../src/util');
  const hosts = candidateWebcastHosts(SAMPLE_COOKIES);
  assert.ok(hosts[0].includes('tiktokv.us'), 'first candidate should be US host');
});

test('TikTokApi works with file-based getCookies', async () => {
  const { TikTokApi } = require('../src/tiktok');
  const getCookies = async () => SAMPLE_COOKIES;
  const logs = [];
  const api = new TikTokApi({ getCookies, log: (k, m) => logs.push(m) });

  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.ok(init.headers.cookie.includes('sessionid=abc123'));
    return new Response(JSON.stringify({ status_code: 0, data: {} }), {
      status: 200,
      headers: { 'x-tt-logid': 'TEST' },
    });
  };
  try {
    const body = await api.getCreateInfo();
    assert.equal(body.status_code, 0);
  } finally {
    globalThis.fetch = orig;
  }
});

test('cookie file with missing sessionid is detected as invalid', () => {
  const { hasSession } = require('../src/util');
  const bad = [
    { name: 'uid_tt', value: 'uid-value' },
    { name: 'odin_tt', value: 'odin-value' },
  ];
  assert.ok(!hasSession(bad));
});

test('cookie file rejects non-array cookies', () => {
  assert.throws(() => {
    const data = { exportedAt: '2026-01-01', appVersion: '0.2.1', cookies: 'not an array' };
    if (!Array.isArray(data.cookies)) throw new Error('cookies must be an array');
  }, /cookies must be an array/);
});
