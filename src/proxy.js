'use strict';

// Optional proxy for everything the app sends to TikTok (LSL_PROXY).
// Chromium only takes socks5:// or http:// with a host and a port, and no
// password on the command line. A value it can't use is an error here, so a
// typo never ends with the app quietly going out on the direct connection.

function parseProxy(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error(`LSL_PROXY must look like socks5://HOST:PORT or http://HOST:PORT, got ${JSON.stringify(text)}`);
  }
  if (url.protocol !== 'socks5:' && url.protocol !== 'http:') {
    throw new Error(`LSL_PROXY must start with socks5:// or http://, got ${JSON.stringify(text)}`);
  }
  if (url.username || url.password) {
    throw new Error('LSL_PROXY cannot carry a user or password; use an SSH tunnel (ssh -D) instead');
  }
  if (!url.hostname || !url.port) {
    throw new Error(`LSL_PROXY needs a host and a port, like socks5://127.0.0.1:1082, got ${JSON.stringify(text)}`);
  }
  return `${url.protocol}//${url.hostname}:${url.port}`;
}

// A fetch that goes through an Electron session (and so through its proxy).
// credentials 'omit' matters: by default the session replaces the cookie
// header the API builds with the cookies in its own store.
function sessionFetch(getSession) {
  return (url, init = {}) => getSession().fetch(url, { ...init, credentials: 'omit' });
}

// LSL_PROXY_VIDEO: where OBS's video goes when LSL_PROXY is set. 'proxy' (default)
// carries it through the local relay and the proxy; 'direct' sends it straight to
// TikTok's ingest, which needs far more bandwidth than a long-distance tunnel gives.
function parseVideoRoute(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === '' || v === 'proxy') return 'proxy';
  if (v === 'direct' || v === 'direto') return 'direct';
  throw new Error(`LSL_PROXY_VIDEO must be 'proxy' or 'direct', not '${value}'`);
}

module.exports = { parseProxy, sessionFetch, parseVideoRoute };
