'use strict';

// Watches TikTok's system notices (violations, restrictions, standing score)
// from a hidden tiktok.com page that uses the user's own login session.
// The page signs the request, which a plain Node client can't do.
// It only reads: it never marks notices as read and never submits an appeal.

const { BrowserWindow } = require('electron');
const { parseAvisos, fetchScript } = require('./avisos-parse');

const PAGE = 'https://www.tiktok.com/tiktokstudio';
const POLL_MS = 60_000;
const POLL_FAST_MS = 15_000;

class Avisos {
  constructor({ partition, userAgent, isLoggedIn, onChange, log = () => {} }) {
    this.partition = partition;
    this.userAgent = userAgent;
    this.isLoggedIn = isLoggedIn;
    this.onChange = onChange;
    this.log = log;
    this.win = null;
    this.timer = null;
    this.items = [];
    this.seen = null; // null until the first successful read
    this.busy = false;
    this.error = '';
    this.fast = false;
  }

  get(id) {
    return this.items.find((n) => n.id === id) || null;
  }

  snapshot() {
    return { items: this.items.slice(0, 30), error: this.error };
  }

  start() {
    if (this.timer) return;
    this._schedule();
    this.refresh().catch(() => {});
  }

  setFast(on) {
    if (!!on === this.fast) return;
    this.fast = !!on;
    this._schedule();
  }

  _schedule() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.refresh().catch(() => {}), this.fast ? POLL_FAST_MS : POLL_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }

  async _page() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        partition: this.partition, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: true,
      },
    });
    win.webContents.setAudioMuted(true);
    win.webContents.setUserAgent(this.userAgent);
    this.win = win;
    win.on('closed', () => { if (this.win === win) this.win = null; });
    await win.loadURL(PAGE);
    // Give the page's own scripts a moment to install their request signer.
    await new Promise((r) => setTimeout(r, 4000));
    return win;
  }

  async refresh() {
    if (this.busy || !(await this.isLoggedIn())) return;
    this.busy = true;
    try {
      const win = await this._page();
      const body = await win.webContents.executeJavaScript(fetchScript(20));
      if (body?.status_code !== undefined && body.status_code !== 0) {
        throw new Error(`status_code ${body.status_code}`);
      }
      const items = parseAvisos(body);
      const fresh = this.seen ? items.filter((n) => !this.seen.has(n.id)) : [];
      this.seen = new Set(items.map((n) => n.id));
      this.items = items;
      this.error = '';
      for (const n of fresh) this.log(n.violation ? 'warn' : 'app', `TikTok notice: ${n.title}${n.violation ? ' (violation/restriction)' : ''}`);
      this.onChange({ ...this.snapshot(), fresh: fresh.map((n) => n.id) });
    } catch (e) {
      this.error = e.message;
      this.log('warn', `notices: ${e.message}`);
      this.onChange({ ...this.snapshot(), fresh: [] });
      // A broken page won't recover by itself: rebuild it on the next poll.
      if (this.win && !this.win.isDestroyed()) this.win.destroy();
      this.win = null;
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { Avisos, POLL_MS, POLL_FAST_MS };
