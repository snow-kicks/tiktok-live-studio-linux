'use strict';

// Sends OBS's RTMP stream through a SOCKS5 proxy (LSL_PROXY), since OBS
// can't use one itself. The app points OBS at rtmp://127.0.0.1:PORT/app/ and
// forwards each connection to TikTok's ingest server through the proxy.
//
// OBS would then announce the local address in the RTMP connect command
// (tcUrl, swfUrl). The relay puts TikTok's own address back in that one
// message, so the ingest server sees what it would have seen without the
// relay. Everything else passes byte for byte.

const net = require('node:net');

const HANDSHAKE_BYTES = 1 + 1536 + 1536; // C0 + C1 + C2
const GIVE_UP_BYTES = 256 * 1024;        // no connect by then: just pass through

// ---- server address -----------------------------------------------------------

function parseRtmpServer(server) {
  const text = String(server || '');
  if (/^rtmps:/i.test(text)) {
    throw new Error('TikTok gave an rtmps:// address; the proxy relay only carries rtmp://, so the video would not go through the proxy');
  }
  const m = /^(rtmp:\/\/([^/:]+)(?::(\d+))?)(\/.*)?$/i.exec(text);
  if (!m) throw new Error(`Not an rtmp:// server address: ${text}`);
  return { host: m[2], port: m[3] ? Number(m[3]) : 1935, origin: m[1], path: m[4] || '/' };
}

// ---- SOCKS5 -----------------------------------------------------------------------

function socks5Connect(proxy, host, port, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const s = net.connect(proxy.port, proxy.host);
    let buf = Buffer.alloc(0);
    let stage = 0;
    let done = false;
    const fail = (msg) => {
      if (done) return;
      done = true;
      s.destroy();
      reject(new Error(msg));
    };
    s.setTimeout(timeoutMs, () => fail(`SOCKS proxy ${proxy.host}:${proxy.port} timed out`));
    s.on('error', (e) => fail(stage === 0
      ? `SOCKS proxy ${proxy.host}:${proxy.port} unreachable (${e.code || e.message}); is the tunnel up?`
      : `SOCKS proxy connection failed: ${e.message}`));
    s.on('close', () => fail('SOCKS proxy closed the connection'));
    s.on('connect', () => s.write(Buffer.from([5, 1, 0])));
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      if (stage === 0) {
        if (buf.length < 2) return;
        if (buf[0] !== 5 || buf[1] !== 0) return fail('SOCKS proxy wants authentication or is not SOCKS5');
        buf = buf.subarray(2);
        const name = Buffer.from(host);
        const req = Buffer.alloc(7 + name.length);
        req.set([5, 1, 0, 3, name.length]);
        name.copy(req, 5);
        req.writeUInt16BE(port, 5 + name.length);
        s.write(req);
        stage = 1;
      }
      if (stage === 1) {
        if (buf.length < 5) return;
        if (buf[1] !== 0) return fail(`SOCKS proxy could not reach ${host}:${port} (SOCKS reply ${buf[1]})`);
        const atyp = buf[3];
        const addrLen = atyp === 1 ? 4 : atyp === 4 ? 16 : atyp === 3 ? 1 + buf[4] : -1;
        if (addrLen < 0) return fail('SOCKS proxy sent a bad reply');
        const total = 4 + addrLen + 2;
        if (buf.length < total) return;
        const rest = buf.subarray(total);
        done = true;
        s.removeListener('data', onData);
        s.removeAllListeners('close');
        s.removeAllListeners('error');
        s.setTimeout(0);
        if (rest.length) s.unshift(rest);
        resolve(s);
      }
    };
    s.on('data', onData);
  });
}

// ---- RTMP chunks -----------------------------------------------------------------

function basicHeader(fmt, csid) {
  if (csid < 64) return Buffer.from([(fmt << 6) | csid]);
  if (csid < 320) return Buffer.from([fmt << 6, csid - 64]);
  return Buffer.from([(fmt << 6) | 1, (csid - 64) & 0xff, (csid - 64) >> 8]);
}

// One whole message as chunks: a type-0 header, then type-3 continuations.
function encodeMessage({ csid, typeId, streamId = 0, payload, chunkSize = 128, timestamp = 0 }) {
  const ext = timestamp >= 0xffffff;
  const head = Buffer.alloc(11 + (ext ? 4 : 0));
  head.writeUIntBE(ext ? 0xffffff : timestamp, 0, 3);
  head.writeUIntBE(payload.length, 3, 3);
  head[6] = typeId;
  head.writeUInt32LE(streamId, 7);
  if (ext) head.writeUInt32BE(timestamp, 11);
  const parts = [basicHeader(0, csid), head];
  for (let off = 0; off < payload.length; off += chunkSize) {
    if (off > 0) {
      parts.push(basicHeader(3, csid));
      if (ext) parts.push(head.subarray(11));
    }
    parts.push(payload.subarray(off, off + chunkSize));
  }
  return Buffer.concat(parts);
}

// ---- AMF0 (just enough to walk the connect command) ---------------------------------

function skipAmf(b, p) {
  const t = b[p];
  switch (t) {
    case 0: return p + 9;
    case 1: return p + 2;
    case 2: return p + 3 + b.readUInt16BE(p + 1);
    case 5: case 6: return p + 1;
    case 3: return skipProps(b, p + 1);
    case 8: return skipProps(b, p + 5);
    case 0x0a: {
      let q = p + 5;
      for (let i = b.readUInt32BE(p + 1); i > 0; i--) q = skipAmf(b, q);
      return q;
    }
    case 0x0b: return p + 11;
    case 0x0c: return p + 5 + b.readUInt32BE(p + 1);
    default: throw new Error(`AMF0 type ${t} not handled`);
  }
}

function skipProps(b, p) {
  for (;;) {
    const n = b.readUInt16BE(p);
    if (n === 0 && b[p + 2] === 9) return p + 3;
    p = skipAmf(b, p + 2 + n);
  }
}

function amfStr(s) {
  const v = Buffer.from(s);
  const h = Buffer.from([2, 0, 0]);
  h.writeUInt16BE(v.length, 1);
  return Buffer.concat([h, v]);
}

// Returns the new payload, or null when this isn't a connect to rewrite.
function rewriteConnect(payload, localOrigin, realOrigin) {
  if (payload[0] !== 2) return null;
  const nameEnd = 3 + payload.readUInt16BE(1);
  if (payload.toString('utf8', 3, nameEnd) !== 'connect') return null;
  let p = skipAmf(payload, nameEnd); // transaction id
  if (payload[p] !== 3) return null;
  const out = [payload.subarray(0, p + 1)];
  p += 1;
  let changed = false;
  for (;;) {
    const n = payload.readUInt16BE(p);
    if (n === 0 && payload[p + 2] === 9) break;
    const key = payload.toString('utf8', p + 2, p + 2 + n);
    const v = p + 2 + n;
    const end = skipAmf(payload, v);
    if ((key === 'tcUrl' || key === 'swfUrl') && payload[v] === 2) {
      const val = payload.toString('utf8', v + 3, end);
      if (val.toLowerCase().startsWith(localOrigin.toLowerCase())) {
        out.push(payload.subarray(p, v), amfStr(realOrigin + val.slice(localOrigin.length)));
        changed = true;
        p = end;
        continue;
      }
    }
    out.push(payload.subarray(p, end));
    p = end;
  }
  out.push(payload.subarray(p));
  return changed ? Buffer.concat(out) : null;
}

// Client -> server byte filter. Holds the start of the chunk stream until the
// connect command is whole, rewrites it, and then passes everything through.
// Right after, a new message on connect's chunk stream that leans on the old
// length (header type 2 or 3) gets an explicit length instead, because the
// server now knows connect by its new length.
class RtmpConnectRewriter {
  constructor({ localOrigin, realOrigin, log = () => {} }) {
    this.localOrigin = localOrigin;
    this.realOrigin = realOrigin;
    this.log = log;
    this.phase = 'handshake';
    this.handshakeLeft = HANDSHAKE_BYTES;
    this.buf = Buffer.alloc(0);
    this.held = [];
    this.chunkSize = 128;
    this.streams = new Map();
    this.seen = 0;
    this.rewrote = false;
    this.fixCsid = -1;
  }

  push(data) {
    const out = [];
    if (this.phase === 'handshake') {
      const n = Math.min(this.handshakeLeft, data.length);
      out.push(data.subarray(0, n));
      this.handshakeLeft -= n;
      data = data.subarray(n);
      if (this.handshakeLeft > 0) return Buffer.concat(out);
      this.phase = 'hold';
    }
    if (this.phase === 'pass') {
      out.push(data);
      return Buffer.concat(out);
    }
    this.buf = this.buf.length ? Buffer.concat([this.buf, data]) : data;
    this.seen += data.length;
    try {
      this._parse(out);
    } catch (e) {
      this._giveUp(out, `could not read the RTMP stream (${e.message})`);
    }
    if (this.phase !== 'pass' && this.seen > GIVE_UP_BYTES) this._giveUp(out, 'no RTMP connect seen');
    return Buffer.concat(out);
  }

  _giveUp(out, why) {
    if (this.phase === 'hold') {
      this.log('relay', `${why}; passing the stream through unchanged`);
      for (const h of this.held) out.push(h.raw);
    }
    this.held = [];
    out.push(this.buf);
    this.buf = Buffer.alloc(0);
    this.phase = 'pass';
  }

  _parse(out) {
    while (this.phase !== 'pass') {
      const c = this._readChunk();
      if (!c) return;
      if (this.phase === 'hold') this._hold(c, out);
      else this._after(c, out);
    }
    out.push(this.buf);
    this.buf = Buffer.alloc(0);
  }

  // One chunk off this.buf, or null if it isn't all there yet.
  _readChunk() {
    const b = this.buf;
    if (b.length < 1) return null;
    const fmt = b[0] >> 6;
    let csid = b[0] & 63;
    let p = 1;
    if (csid === 0) {
      if (b.length < 2) return null;
      csid = 64 + b[1];
      p = 2;
    } else if (csid === 1) {
      if (b.length < 3) return null;
      csid = 64 + b[1] + b[2] * 256;
      p = 3;
    }
    const st = this.streams.get(csid) || { ts: 0, delta: 0, len: 0, type: 0, sid: 0, ext: false, got: 0, parts: [] };
    const hlen = [11, 7, 3, 0][fmt];
    if (b.length < p + hlen) return null;
    const next = { ...st };
    const headerAt = p;
    let tsField = null;
    if (fmt <= 2) tsField = b.readUIntBE(p, 3);
    if (fmt <= 1) {
      next.len = b.readUIntBE(p + 3, 3);
      next.type = b[p + 6];
    }
    if (fmt === 0) next.sid = b.readUInt32LE(p + 7);
    p += hlen;
    const ext = fmt <= 2 ? tsField === 0xffffff : st.ext;
    if (ext) {
      if (b.length < p + 4) return null;
      tsField = fmt <= 2 ? b.readUInt32BE(p) : tsField;
      p += 4;
    }
    next.ext = ext;
    const newMessage = st.got === 0;
    if (fmt === 0) { next.ts = tsField; next.delta = tsField; }
    else if (fmt <= 2) { next.delta = tsField; if (newMessage) next.ts = st.ts + tsField; }
    else if (newMessage) next.ts = st.ts + st.delta;
    const n = Math.min(this.chunkSize, next.len - st.got);
    if (b.length < p + n) return null;
    const raw = b.subarray(0, p + n);
    const body = b.subarray(p, p + n);
    this.buf = b.subarray(p + n);
    next.parts = newMessage ? [body] : [...st.parts, body];
    next.got = (newMessage ? 0 : st.got) + n;
    const complete = next.got >= next.len;
    const msg = complete ? { ...next, payload: Buffer.concat(next.parts) } : null;
    if (complete) { next.got = 0; next.parts = []; }
    this.streams.set(csid, next);
    if (msg && msg.type === 1) this.chunkSize = msg.payload.readUInt32BE(0) & 0x7fffffff;
    return { fmt, csid, raw, headerAt, newMessage, prevLen: st.len, prevType: st.type, msg, state: next };
  }

  _hold(c, out) {
    this.held.push({ csid: c.csid, raw: c.raw });
    if (!c.msg || c.msg.type !== 20) return;
    let payload = null;
    try {
      payload = rewriteConnect(c.msg.payload, this.localOrigin, this.realOrigin);
    } catch (e) {
      this.log('relay', `could not read the RTMP connect command (${e.message})`);
    }
    const isConnect = c.msg.payload.toString('latin1', 3, 10) === 'connect';
    if (!payload) {
      if (isConnect) this.log('relay', 'RTMP connect has no local tcUrl to replace; passing it unchanged');
      for (const h of this.held) out.push(h.raw);
      this.held = [];
      this.phase = 'pass';
      return;
    }
    for (const h of this.held) if (h.csid !== c.csid) out.push(h.raw);
    this.held = [];
    out.push(encodeMessage({
      csid: c.csid, typeId: 20, streamId: c.msg.sid, payload, chunkSize: this.chunkSize, timestamp: c.msg.ts,
    }));
    this.rewrote = true;
    this.fixCsid = c.csid;
    this.log('relay', `RTMP connect: tcUrl ${this.localOrigin}/… -> ${this.realOrigin}/…`);
    this.phase = 'after';
  }

  _after(c, out) {
    if (c.csid !== this.fixCsid || !c.newMessage) {
      out.push(c.raw);
      return;
    }
    if (c.fmt <= 1) {
      out.push(c.raw);
      this.phase = 'pass';
      return;
    }
    // Header type 2/3 starting a message: spell out length and type (type 1).
    const delta = c.state.delta;
    const ext = delta >= 0xffffff;
    const h = Buffer.alloc(7);
    h.writeUIntBE(ext ? 0xffffff : delta, 0, 3);
    h.writeUIntBE(c.state.len, 3, 3);
    h[6] = c.state.type;
    const tail = c.raw.subarray(c.headerAt + (c.fmt === 2 ? 3 : 0));
    const extBuf = ext && c.fmt === 3 ? (() => { const e = Buffer.alloc(4); e.writeUInt32BE(delta); return e; })() : Buffer.alloc(0);
    out.push(basicHeader(1, c.csid), h, extBuf, tail);
    this.phase = 'pass';
  }
}

// ---- the relay -----------------------------------------------------------------------

async function startRtmpRelay({ server, socks, log = () => {} }) {
  const target = parseRtmpServer(server);
  const sockets = new Set();
  const srv = net.createServer((client) => {
    sockets.add(client);
    client.on('close', () => sockets.delete(client));
    const rw = new RtmpConnectRewriter({ localOrigin: `rtmp://127.0.0.1:${port}`, realOrigin: target.origin, log });
    const pending = [];
    let upstream = null;
    // Backpressure: when the tunnel can't keep up, stop reading from OBS so its own
    // congestion handling (dynamic bitrate, dropped frames) kicks in, instead of
    // piling the video up here and feeding TikTok an ever-growing delay.
    client.pause();
    client.on('data', (d) => {
      const bytes = rw.push(d);
      if (!bytes.length) return;
      if (!upstream) { pending.push(bytes); return; }
      if (!upstream.write(bytes)) {
        client.pause();
        upstream.once('drain', () => client.resume());
      }
    });
    client.on('error', () => upstream?.destroy());
    socks5Connect(socks, target.host, target.port).then((up) => {
      if (client.destroyed) { up.destroy(); return; }
      upstream = up;
      sockets.add(up);
      up.on('close', () => { sockets.delete(up); client.destroy(); });
      up.on('error', (e) => log('relay', `ingest connection: ${e.message}`));
      for (const b of pending) up.write(b);
      pending.length = 0;
      up.pipe(client);
      client.on('close', () => up.destroy());
      client.resume();
      log('relay', `OBS connected; forwarding to ${target.host}:${target.port} through the proxy`);
    }, (e) => {
      log('relay', `could not reach ${target.host}:${target.port} through the proxy: ${e.message}`);
      client.destroy();
    });
  });
  await new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', resolve);
  });
  const port = srv.address().port;
  log('relay', `video relay on 127.0.0.1:${port} -> ${target.host}:${target.port} through the proxy`);
  return {
    port,
    server: `rtmp://127.0.0.1:${port}${target.path}`,
    close: () => new Promise((resolve) => {
      for (const s of sockets) s.destroy();
      srv.close(() => resolve());
    }),
  };
}

module.exports = {
  parseRtmpServer, socks5Connect, encodeMessage, rewriteConnect, RtmpConnectRewriter, startRtmpRelay,
};
