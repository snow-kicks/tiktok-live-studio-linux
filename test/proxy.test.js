'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseProxy, sessionFetch } = require('../src/proxy');
const { TikTokApi } = require('../src/tiktok');

test('parseProxy: no value means no proxy', () => {
  assert.equal(parseProxy(undefined), null);
  assert.equal(parseProxy(''), null);
  assert.equal(parseProxy('   '), null);
});

test('parseProxy: accepts socks5 and http with host and port', () => {
  assert.equal(parseProxy('socks5://127.0.0.1:1082'), 'socks5://127.0.0.1:1082');
  assert.equal(parseProxy(' socks5://127.0.0.1:1082 '), 'socks5://127.0.0.1:1082');
  assert.equal(parseProxy('http://proxy.local:3128'), 'http://proxy.local:3128');
});

test('parseProxy: refuses what Chromium cannot use, instead of silently going direct', () => {
  assert.throws(() => parseProxy('socks5h://127.0.0.1:1082'), /socks5/);
  assert.throws(() => parseProxy('ftp://127.0.0.1:21'), /socks5/);
  assert.throws(() => parseProxy('socks5://127.0.0.1'), /port/);
  assert.throws(() => parseProxy('127.0.0.1:1082'), /socks5/);
  assert.throws(() => parseProxy('socks5://user:pass@127.0.0.1:1082'), /password/);
});

test('TikTokApi sends its requests through the fetch it was given', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url: String(url), init });
    return new Response(JSON.stringify({ status_code: 0, data: { user_id_str: '1', username: 'x' } }), { status: 200 });
  };
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('global fetch must not be used'); };
  try {
    const api = new TikTokApi({ getCookies: async () => [{ name: 'sessionid', value: 'S' }], fetchImpl });
    await api.getAccountInfo();
  } finally {
    globalThis.fetch = orig;
  }
  assert.equal(seen.length, 1);
  assert.match(seen[0].url, /^https:\/\/www\.tiktok\.com\/passport\/web\/account\/info\//);
  assert.equal(seen[0].init.headers.cookie, 'sessionid=S');
});

test('TikTokApi still uses the global fetch when none is given', async () => {
  let used = false;
  const orig = globalThis.fetch;
  globalThis.fetch = async () => {
    used = true;
    return new Response(JSON.stringify({ status_code: 0, data: { user_id_str: '1' } }), { status: 200 });
  };
  try {
    const api = new TikTokApi({ getCookies: async () => [] });
    await api.getAccountInfo();
  } finally {
    globalThis.fetch = orig;
  }
  assert.equal(used, true);
});

test('sessionFetch keeps the cookie header the API builds, not the session store', async () => {
  const calls = [];
  const fakeSession = { fetch: async (url, init) => { calls.push({ url, init }); return 'ok'; } };
  const f = sessionFetch(() => fakeSession);
  const init = { method: 'POST', headers: { cookie: 'sessionid=S' }, body: 'a=1' };
  assert.equal(await f('https://example.test/x', init), 'ok');
  assert.equal(calls[0].url, 'https://example.test/x');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.headers.cookie, 'sessionid=S');
  assert.equal(calls[0].init.body, 'a=1');
  assert.equal(init.credentials, undefined, 'the caller\'s init is not changed');
});

test('parseVideoRoute: the video goes through the proxy unless LSL_PROXY_VIDEO says direct', () => {
  const { parseVideoRoute } = require('../src/proxy');
  assert.equal(parseVideoRoute(undefined), 'proxy');
  assert.equal(parseVideoRoute(''), 'proxy');
  assert.equal(parseVideoRoute('proxy'), 'proxy');
  assert.equal(parseVideoRoute('direct'), 'direct');
  assert.equal(parseVideoRoute(' Direto '), 'direct');
  assert.throws(() => parseVideoRoute('talvez'), /LSL_PROXY_VIDEO/);
});
