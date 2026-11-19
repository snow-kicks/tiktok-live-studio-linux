#!/usr/bin/env electron
// Export the TikTok session cookies to a JSON file for headless use on a server.
// Usage: npx electron scripts/export-session.js [output-path]

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { app, session, BrowserWindow } = require('electron');

app.setName('LIVE Studio for Linux');

const PARTITION = 'persist:tiktok';
const LOGIN_URL = 'https://www.tiktok.com/login';
const pkg = require('../package.json');

const outputPath = process.argv[2]
  || path.join(app.getPath('userData'), 'session-cookies.json');

const BROWSER_UA = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

function progress(step, detail) {
  const steps = { check: '[1/3]', login: '[2/3]', export: '[3/3]' };
  process.stdout.write(`${steps[step] || '[?/?]'} ${detail}\n`);
}

async function exportCookies() {
  const tkSession = session.fromPartition(PARTITION);
  const cookies = await tkSession.cookies.get({ domain: 'tiktok.com' });

  const hasSession = cookies.some(
    (c) => (c.name === 'sessionid' || c.name === 'sessionid_ss') && c.value
  );

  if (hasSession) {
    progress('export', 'Session found — exporting cookies...');
    return saveCookies(cookies);
  }

  progress('login', 'No active session. Opening TikTok login...');
  return loginAndExport(tkSession);
}

function loginAndExport(tkSession) {
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({
      width: 420,
      height: 700,
      title: 'TikTok Login — Export Session',
      webPreferences: { partition: PARTITION },
    });

    win.webContents.setUserAgent(BROWSER_UA);
    win.loadURL(LOGIN_URL);

    progress('login', 'Log in on the TikTok page. The window will close automatically.');

    tkSession.cookies.on('changed', async (_e, cookie) => {
      if (cookie.name !== 'sessionid' || !cookie.value) return;
      progress('login', 'Login detected!');

      await new Promise((r) => setTimeout(r, 2000));
      const cookies = await tkSession.cookies.get({ domain: 'tiktok.com' });
      win.close();
      try {
        saveCookies(cookies);
        resolve();
      } catch (e) {
        reject(e);
      }
    });

    win.on('closed', () => {
      reject(new Error('Login window closed before session was captured'));
    });
  });
}

function saveCookies(cookies) {
  const data = {
    exportedAt: new Date().toISOString(),
    appVersion: pkg.version,
    cookies: cookies.map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path,
      httpOnly: !!c.httpOnly,
      secure: !!c.secure,
      ...(c.expirationDate ? { expirationDate: c.expirationDate } : {}),
    })),
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(data, null, 2), { mode: 0o600 });

  progress('export', `${data.cookies.length} cookies saved to ${outputPath}`);
  progress('export', 'Copy this file to your server and run: node scripts/headless.js --cookies <path>');
}

if (!app.requestSingleInstanceLock()) {
  console.error('Another instance is already running.');
  app.quit();
} else {
  app.whenReady().then(async () => {
    progress('check', 'Checking for existing TikTok session...');
    try {
      await exportCookies();
    } catch (e) {
      if (e.message.includes('closed before')) {
        console.error('Export cancelled — login window was closed.');
      } else {
        console.error(`Export failed: ${e.message}`);
      }
      process.exitCode = 1;
    }
    app.quit();
  });
}
