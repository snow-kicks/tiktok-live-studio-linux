#!/usr/bin/env node
// Run a TikTok LIVE from the command line without a GUI or Electron.
// Usage: node scripts/headless.js --cookies session-cookies.json --title "My LIVE"
//
// Requires Node.js 18+ (for native fetch). No npm dependencies.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { TikTokApi } = require('../src/tiktok');
const {
  hasSession, RoomStatus, PingStatus, CreateStatus, summarizeRoom,
  maskKey, apiMessage, pickPushUrl, candidateWebcastHosts,
} = require('../src/util');

const PING_MS = 5000;

// ---- CLI args ---------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    cookies: '',
    title: 'LIVE',
    hashtagId: '0',
    gameTagId: '0',
    vertical: true,
    webcastHost: '',
    dryRun: false,
    quiet: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cookies' || a === '-c') args.cookies = argv[++i] || '';
    else if (a === '--title' || a === '-t') args.title = argv[++i] || 'LIVE';
    else if (a === '--hashtag') args.hashtagId = argv[++i] || '0';
    else if (a === '--game') args.gameTagId = argv[++i] || '0';
    else if (a === '--horizontal') args.vertical = false;
    else if (a === '--webcast-host') args.webcastHost = argv[++i] || '';
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--quiet' || a === '-q') args.quiet = true;
    else if (a === '--help' || a === '-h') {
      usage();
      process.exit(0);
    } else {
      console.error(`Unknown option: ${a}`);
      usage();
      process.exit(1);
    }
  }
  if (!args.cookies) {
    console.error('Error: --cookies <path> is required.\n');
    usage();
    process.exit(1);
  }
  return args;
}

function usage() {
  console.log(`TikTok LIVE Studio — Headless Mode

Usage: node scripts/headless.js --cookies <path> [options]

Options:
  -c, --cookies <path>   Path to the session-cookies.json file (required)
  -t, --title <text>     LIVE title (default: "LIVE")
  --hashtag <id>         Hashtag/topic ID (default: 0)
  --game <id>            Game tag ID (default: 0)
  --horizontal           Use horizontal (16:9) instead of vertical (9:16)
  --webcast-host <url>   Force a specific webcast API host
  --dry-run              Validate cookies and detect host, but don't go LIVE
  -q, --quiet            Print only the RTMP server and key, nothing else
  -h, --help             Show this help

Export cookies first on a machine with a GUI:
  npx electron scripts/export-session.js [output-path]

Then copy the JSON file to your server and run this script.`);
}

// ---- cookie loading ---------------------------------------------------------

function loadCookies(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    console.error(`Cookie file not found: ${abs}`);
    process.exit(1);
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    console.error(`Failed to parse cookie file: ${e.message}`);
    process.exit(1);
  }

  if (!Array.isArray(data.cookies)) {
    console.error('Invalid cookie file: "cookies" must be an array.');
    process.exit(1);
  }

  if (!hasSession(data.cookies)) {
    console.error('Cookie file has no valid sessionid. Export a fresh session.');
    process.exit(1);
  }

  const age = Date.now() - new Date(data.exportedAt).getTime();
  const days = Math.floor(age / 86400000);
  if (days > 7) {
    console.warn(`Warning: cookies were exported ${days} days ago. They may have expired.`);
  }

  return data.cookies;
}

// ---- progress ---------------------------------------------------------------

function ts() {
  return new Date().toISOString().replace('T', ' ').replace(/\.\d+Z/, '');
}

let quiet = false;

function log(tag, msg) {
  if (!quiet) console.log(`[${ts()}] [${tag}] ${msg}`);
}

// ---- LIVE session -----------------------------------------------------------

class HeadlessSession {
  constructor(api) {
    this.api = api;
    this.room = null;
    this.status = RoomStatus.default;
    this.timer = null;
    this.pingFailures = 0;
    this.startedAt = 0;
    this.ending = false;
  }

  async goLive({ title, hashtagId, gameTagId, vertical }) {
    log('live', `Creating room: "${title}"`);

    const body = await this.api.createRoom({
      title,
      live_studio: 1,
      gen_replay: true,
      chat_auth: 1,
      gift_auth: 1,
      chat_l2: 1,
      star_comment_switch: true,
      cover_uri: '',
      close_room_when_close_stream: false,
      hashtag_id: hashtagId || 0,
      game_tag_id: gameTagId || 0,
      multi_stream_scene: 0,
      multi_stream_source: vertical ? 1 : 0,
    });

    if (body.status_code !== CreateStatus.success) {
      const hint = body.status_code === CreateStatus.noLiveAuth
        ? ' (this account has no LIVE Studio access)'
        : '';
      throw new Error(`TikTok refused: ${apiMessage(body)} (status_code ${body.status_code})${hint}`);
    }

    this.room = summarizeRoom(body.data);
    if (!this.room?.push) {
      throw new Error('Room created but TikTok sent no RTMP push URL');
    }

    this.status = RoomStatus.prepare;
    this.startedAt = Date.now();

    log('live', `Room ${this.room.roomId} created`);
    if (quiet) {
      console.log(this.room.push.server);
      console.log(this.room.push.key);
    } else {
      log('rtmp', `Server: ${this.room.push.server}`);
      log('rtmp', `Key:    ${this.room.push.key}`);
      log('live', '');
      log('live', 'Point OBS or FFmpeg at the RTMP URL above, then the LIVE goes active.');
      log('live', 'Press Ctrl+C to end the LIVE.');
    }

    this._startPing();
  }

  _startPing() {
    this.pingFailures = 0;
    const loop = async () => {
      await this._ping();
      if (this.timer !== null && !this.ending) {
        this.timer = setTimeout(loop, PING_MS);
      }
    };
    this.timer = setTimeout(loop, 0);
  }

  _stopPing() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  async _ping() {
    if (!this.room) return;
    try {
      const body = await this.api.pingAnchor({
        status: this.status,
        roomId: this.room.pingRoomId,
        streamId: this.room.streamId,
      });
      this.pingFailures = 0;

      const code = body.status_code;
      if (code === PingStatus.RoomHasFinished || code === PingStatus.RoomHasFinishedByOtherDevice) {
        log('live', `Room finished by ${code === PingStatus.RoomHasFinishedByOtherDevice ? 'another device' : 'TikTok'}`);
        this._stopPing();
        process.exit(0);
      } else if (code === PingStatus.RoomIsLiving && this.status !== RoomStatus.living) {
        this.status = RoomStatus.living;
        const elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
        log('live', `LIVE is active! (after ${elapsed}s)`);
      }
    } catch (e) {
      this.pingFailures++;
      if (this.pingFailures >= 5) {
        log('error', `Ping failed 5 times in a row: ${e.message}`);
        log('error', 'Giving up — the LIVE may still be active on TikTok.');
        process.exit(1);
      }
    }
  }

  async endLive() {
    if (this.ending || !this.room) return;
    this.ending = true;
    this._stopPing();

    log('live', 'Ending LIVE...');
    this.status = RoomStatus.finish;
    try {
      await this.api.pingAnchor({
        status: this.status,
        roomId: this.room.pingRoomId,
        streamId: this.room.streamId,
      });
      log('live', 'LIVE ended.');
    } catch (e) {
      log('error', `Failed to send finish ping: ${e.message}`);
    }
  }
}

// ---- main -------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv);

  quiet = args.quiet;

  log('init', 'Loading cookies...');
  const cookies = loadCookies(args.cookies);
  log('init', `Loaded ${cookies.length} cookies (exported ${new Date(JSON.parse(fs.readFileSync(path.resolve(args.cookies), 'utf8')).exportedAt).toLocaleDateString()})`);

  const getCookies = async () => cookies;

  const api = new TikTokApi({
    getCookies,
    log: (tag, msg) => log(tag, msg),
    platform: 'mac',
  });

  log('init', 'Detecting webcast host for your account...');
  const { base, body: createInfo } = await api.detectWebcastHost(args.webcastHost);
  if (!base) {
    log('error', 'No webcast host recognized your session. Cookies may have expired.');
    log('error', 'Export fresh cookies: npx electron scripts/export-session.js');
    process.exit(1);
  }
  log('init', `Using webcast host: ${new URL(base).host}`);

  if (createInfo.status_code !== 0) {
    log('error', `Account precheck failed: ${apiMessage(createInfo)} (status_code ${createInfo.status_code})`);
    process.exit(1);
  }

  if (args.dryRun) {
    log('init', 'Dry run — session is valid, host detected. Not going LIVE.');
    process.exit(0);
  }

  const sess = new HeadlessSession(api);

  const shutdown = async () => {
    await sess.endLive();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await sess.goLive({
    title: args.title,
    hashtagId: args.hashtagId,
    gameTagId: args.gameTagId,
    vertical: args.vertical,
  });

  // Keep the process alive for the ping loop.
  await new Promise(() => {});
}

main().catch((e) => {
  log('fatal', e.message);
  process.exit(1);
});
