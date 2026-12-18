'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const {
  parseRtmpServer, socks5Connect, RtmpConnectRewriter, startRtmpRelay, encodeMessage,
} = require('../src/relay');

// ---- helpers ----------------------------------------------------------------

// A SOCKS5 server (no auth, CONNECT only) that records where it was asked to go.
function fakeSocks() {
  const asked = [];
  const server = net.createServer((c) => {
    let buf = Buffer.alloc(0);
    let stage = 0;
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      if (stage === 0 && buf.length >= 2 && buf.length >= 2 + buf[1]) {
        buf = buf.subarray(2 + buf[1]);
        c.write(Buffer.from([5, 0]));
        stage = 1;
      }
      if (stage === 1 && buf.length >= 5) {
        const atyp = buf[3];
        let host;
        let off;
        if (atyp === 3) {
          const n = buf[4];
          if (buf.length < 5 + n + 2) return;
          host = buf.subarray(5, 5 + n).toString();
          off = 5 + n;
        } else if (atyp === 1) {
          if (buf.length < 10) return;
          host = [...buf.subarray(4, 8)].join('.');
          off = 8;
        } else return;
        const port = buf.readUInt16BE(off);
        const rest = buf.subarray(off + 2);
        stage = 2;
        c.removeListener('data', onData);
        asked.push({ host, port });
        const up = net.connect(port, host === 'localhost' ? '127.0.0.1' : host, () => {
          c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
          if (rest.length) up.write(rest);
          c.pipe(up);
          up.pipe(c);
        });
        up.on('error', () => { c.end(Buffer.from([5, 5, 0, 1, 0, 0, 0, 0, 0, 0])); });
        c.on('error', () => up.destroy());
      }
    };
    c.on('data', onData);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, asked, port: server.address().port })));
}

function echoServer() {
  const server = net.createServer((c) => c.pipe(c));
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

function amfString(s) {
  const b = Buffer.from(s);
  const h = Buffer.alloc(3);
  h[0] = 2;
  h.writeUInt16BE(b.length, 1);
  return Buffer.concat([h, b]);
}
function amfNumber(n) {
  const b = Buffer.alloc(9);
  b[0] = 0;
  b.writeDoubleBE(n, 1);
  return b;
}
function amfKey(k) {
  const b = Buffer.from(k);
  const h = Buffer.alloc(2);
  h.writeUInt16BE(b.length);
  return Buffer.concat([h, b]);
}
function connectPayload(tcUrl) {
  return Buffer.concat([
    amfString('connect'), amfNumber(1),
    Buffer.from([3]),
    amfKey('app'), amfString('stage'),
    amfKey('type'), amfString('nonprivate'),
    amfKey('flashVer'), amfString('FMLE/3.0 (compatible; FMSc/1.0)'),
    amfKey('swfUrl'), amfString(tcUrl),
    amfKey('tcUrl'), amfString(tcUrl),
    amfKey('fpad'), Buffer.from([1, 0]),
    amfKey('nested'), Buffer.from([3]), amfKey('x'), amfNumber(2), Buffer.from([0, 0, 9]),
    Buffer.from([0, 0, 9]),
  ]);
}

// Reassembles client->server chunk-stream messages (after the 3073-byte handshake).
function decodeMessages(bytes) {
  let pos = 3073;
  let chunkSize = 128;
  const prev = {};
  const out = [];
  while (pos < bytes.length) {
    const b0 = bytes[pos++];
    const fmt = b0 >> 6;
    let csid = b0 & 63;
    if (csid === 0) csid = 64 + bytes[pos++];
    const p = prev[csid] || (prev[csid] = { len: 0, type: 0, parts: [], got: 0 });
    if (fmt <= 1) {
      p.len = bytes.readUIntBE(pos + 3, 3);
      p.type = bytes[pos + 6];
      pos += fmt === 0 ? 11 : 7;
    } else if (fmt === 2) pos += 3;
    const n = Math.min(chunkSize, p.len - p.got);
    p.parts.push(bytes.subarray(pos, pos + n));
    p.got += n;
    pos += n;
    if (p.got === p.len) {
      const payload = Buffer.concat(p.parts);
      out.push({ csid, type: p.type, payload });
      if (p.type === 1) chunkSize = payload.readUInt32BE(0);
      p.parts = [];
      p.got = 0;
    }
  }
  return out;
}

const HANDSHAKE = Buffer.concat([Buffer.from([3]), Buffer.alloc(1536, 7), Buffer.alloc(1536, 9)]);

// ---- server address ----------------------------------------------------------

test('parseRtmpServer splits host, port and path, with 1935 by default', () => {
  assert.deepEqual(parseRtmpServer('rtmp://push.example/stage/'),
    { host: 'push.example', port: 1935, origin: 'rtmp://push.example', path: '/stage/' });
  assert.deepEqual(parseRtmpServer('rtmp://push.example:1936/a/b/'),
    { host: 'push.example', port: 1936, origin: 'rtmp://push.example:1936', path: '/a/b/' });
});

test('parseRtmpServer refuses rtmps: the relay would break its certificate check', () => {
  assert.throws(() => parseRtmpServer('rtmps://push.example/stage/'), /rtmps/);
  assert.throws(() => parseRtmpServer('http://x/'), /rtmp/);
});

// ---- SOCKS5 --------------------------------------------------------------------

test('socks5Connect asks the proxy for the host by name and carries data both ways', async () => {
  const socks = await fakeSocks();
  const echo = await echoServer();
  try {
    const s = await socks5Connect({ host: '127.0.0.1', port: socks.port }, 'localhost', echo.port);
    assert.deepEqual(socks.asked, [{ host: 'localhost', port: echo.port }]);
    const got = new Promise((r) => s.once('data', (d) => r(d.toString())));
    s.write('ola');
    assert.equal(await got, 'ola');
    s.destroy();
  } finally {
    socks.server.close();
    echo.server.close();
  }
});

test('socks5Connect fails when the proxy cannot reach the target', async () => {
  const socks = await fakeSocks();
  try {
    await assert.rejects(socks5Connect({ host: '127.0.0.1', port: socks.port }, '127.0.0.1', 1), /SOCKS/);
  } finally {
    socks.server.close();
  }
});

test('socks5Connect fails when the proxy is down, instead of going direct', async () => {
  await assert.rejects(socks5Connect({ host: '127.0.0.1', port: 1 }, 'localhost', 80), /proxy/);
});

// ---- connect rewrite ------------------------------------------------------------

function feed(rw, bytes, step) {
  const out = [];
  for (let i = 0; i < bytes.length; i += step) out.push(rw.push(bytes.subarray(i, i + step)));
  return Buffer.concat(out);
}

for (const step of [1, 7, 100000]) {
  test(`the connect command gets the real tcUrl back (input in pieces of ${step})`, () => {
    const local = 'rtmp://127.0.0.1:50123/stage';
    const after = encodeMessage({ csid: 4, typeId: 9, streamId: 1, payload: Buffer.alloc(300, 0xab), chunkSize: 128 });
    const input = Buffer.concat([
      HANDSHAKE,
      encodeMessage({ csid: 3, typeId: 20, streamId: 0, payload: connectPayload(local), chunkSize: 128 }),
      after,
    ]);
    const rw = new RtmpConnectRewriter({ localOrigin: 'rtmp://127.0.0.1:50123', realOrigin: 'rtmp://push-rtmp.example.com' });
    const out = feed(rw, input, step);
    assert.deepEqual(out.subarray(0, 3073), HANDSHAKE, 'the handshake is untouched');
    const msgs = decodeMessages(out);
    const connect = msgs.find((m) => m.type === 20);
    const text = connect.payload.toString('latin1');
    assert.ok(text.includes('rtmp://push-rtmp.example.com/stage'), 'tcUrl and swfUrl now carry the real host');
    assert.ok(!text.includes('127.0.0.1'), 'the local address is gone');
    assert.ok(text.includes('nonprivate') && text.includes('FMLE/3.0'), 'the other fields survive');
    assert.ok(out.subarray(out.length - after.length).equals(after), 'what comes after connect passes as is');
    assert.equal(rw.rewrote, true);
  });
}

test('a chunk size set before connect is honored when reading and writing connect', () => {
  const local = 'rtmp://127.0.0.1:50123/stage';
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  const input = Buffer.concat([
    HANDSHAKE,
    encodeMessage({ csid: 2, typeId: 1, streamId: 0, payload: size, chunkSize: 128 }),
    encodeMessage({ csid: 3, typeId: 20, streamId: 0, payload: connectPayload(local), chunkSize: 4096 }),
  ]);
  const rw = new RtmpConnectRewriter({ localOrigin: 'rtmp://127.0.0.1:50123', realOrigin: 'rtmp://real.example' });
  const out = rw.push(input);
  const msgs = decodeMessages(out);
  assert.equal(msgs[0].type, 1);
  assert.ok(msgs[1].payload.toString('latin1').includes('rtmp://real.example/stage'));
});

// ---- relay, end to end with ffmpeg ------------------------------------------------

const HAS_FFMPEG = spawnSync('ffmpeg', ['-version']).status === 0;

test('OBS-style push through the relay and SOCKS5 reaches the real server', { skip: !HAS_FFMPEG && 'no ffmpeg', timeout: 60000 }, async () => {
  const socks = await fakeSocks();
  const target = await new Promise((r) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); });
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lsl-relay-'));
  const outFile = path.join(dir, 'got.flv');
  const srv = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-listen', '1', '-i', `rtmp://127.0.0.1:${target}/stage/key1`, '-c', 'copy', '-y', outFile]);
  await new Promise((r) => setTimeout(r, 800));
  const logs = [];
  const relay = await startRtmpRelay({
    server: `rtmp://localhost:${target}/stage/`,
    socks: { host: '127.0.0.1', port: socks.port },
    log: (k, m) => logs.push(m),
  });
  try {
    assert.match(relay.server, /^rtmp:\/\/127\.0\.0\.1:\d+\/stage\/$/);
    // Async: the relay and the fake proxy run in this same process.
    const push = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-re', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=15',
      '-t', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-f', 'flv', `${relay.server}key1`]);
    let pushErr = '';
    push.stderr.on('data', (d) => { pushErr += d; });
    const code = await new Promise((r) => push.once('exit', r));
    assert.equal(code, 0, pushErr);
    await new Promise((r) => { srv.once('exit', r); setTimeout(r, 5000); });
    assert.deepEqual(socks.asked.at(-1), { host: 'localhost', port: target }, 'it went through the proxy, by name');
    const probe = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', outFile]);
    assert.ok(Number(String(probe.stdout).trim()) >= 20, `frames received: ${probe.stdout}`);
    assert.ok(logs.some((m) => m.includes('tcUrl')), 'the rewrite is logged');
  } finally {
    srv.kill();
    await relay.close();
    socks.server.close();
  }
});

// A server that accepts and then stops reading until resume() is called: a stalled ingest.
function stalledServer() {
  const conns = [];
  let received = 0;
  let stalled = true;
  const server = net.createServer((c) => {
    conns.push(c);
    c.on('data', (d) => { received += d.length; });
    if (stalled) c.pause();
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({
    server,
    port: server.address().port,
    received: () => received,
    resume: () => { stalled = false; for (const c of conns) c.resume(); },
    close: () => { for (const c of conns) c.destroy(); server.close(); },
  })));
}

test('a slow ingest holds OBS back instead of piling the video up in the relay', { timeout: 30000 }, async () => {
  const socks = await fakeSocks();
  const target = await stalledServer();
  const relay = await startRtmpRelay({ server: `rtmp://localhost:${target.port}/game/`, socks: { host: '127.0.0.1', port: socks.port } });
  const TOTAL = 96 * 1024 * 1024;
  const chunk = Buffer.alloc(1024 * 1024, 7);
  const obs = net.connect(relay.port, '127.0.0.1');
  let written = 0;
  const pushing = (async () => {
    await new Promise((r) => obs.once('connect', r));
    while (written < TOTAL) {
      written += chunk.length;
      if (!obs.write(chunk)) await new Promise((r) => obs.once('drain', r));
    }
    obs.end();
  })();
  try {
    await new Promise((r) => setTimeout(r, 1500));
    // Kernel buffers on the way hold a few MB; without backpressure all 96 MB would be taken.
    assert.ok(written < 40 * 1024 * 1024, `OBS was not held back: ${written >> 20} MB taken while the ingest read nothing`);
    target.resume();
    await pushing;
    await new Promise((r) => {
      const t0 = Date.now();
      const check = () => (target.received() >= TOTAL || Date.now() - t0 > 10000 ? r() : setTimeout(check, 50));
      check();
    });
    assert.equal(target.received(), TOTAL, 'every byte arrives once the ingest reads again');
  } finally {
    obs.destroy();
    await relay.close();
    target.close();
    socks.server.close();
  }
});
