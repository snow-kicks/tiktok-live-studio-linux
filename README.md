# TikTok LIVE Studio for Linux

**TikTok LIVE Studio for Linux.** Go LIVE on TikTok from any x86_64 Linux distribution with the same workflow as the Windows and macOS app — no stream key needed.

LIVE Studio for Linux is a full-featured, open-source desktop application for TikTok live streaming on Linux. It handles the complete TikTok LIVE workflow — login, room creation, stream URL, heartbeat, and room shutdown — while OBS Studio does capture and encoding. It supports all TikTok regional servers including the US (`*.tiktokv.us`).

![LIVE Studio for Linux: the main window with account, OBS, pinned window, and Go LIVE panels, and a Hide private info button in the top bar](docs/images/app.png)

## Key features

- **Go LIVE on TikTok from Linux** without a stream key — the app creates the LIVE room and gets the RTMP URL automatically
- **TikTok login through TikTok's own page** — you sign in on TikTok directly
- **Regional server support** including US accounts on `*.tiktokv.us`
- **Full OBS integration** via obs-websocket — the app drives OBS: sets the server and key, starts the stream, and restores your settings afterwards
- **One-click TikTok scene setup** with five themes (Neon, Synthwave, Arcade, Cozy, Minimal) — builds a 1080x1920 vertical profile and seven-scene collection in OBS
- **Voice-reactive avatars** — a robot, cat, fox, or panda replaces your webcam, talks when you talk, cheers when you're loud, and takes on your theme's colors
- **Pinned always-on-top window** for keeping your LIVE page's viewers and comments panel over your game
- **Multi-platform streaming** — the built-in Twitch plugin streams to Twitch simultaneously through obs-multi-rtmp, with automatic title sync
- **Privacy mode** — one click hides your account, OBS address, stream details, and log when sharing your screen
- **Ships as an AppImage** — download, make executable, run

## How it works

OBS Studio does all capture, scene compositing, and encoding. This app handles the TikTok LIVE session:

1. Opens TikTok's login page for you to sign in
2. Checks LIVE Studio access on your account
3. Creates the LIVE room with your title and topic → gets the RTMP push URL
4. Tells OBS to stream to that URL
5. Sends the heartbeat every 5 seconds while you're LIVE
6. Ends the room when you click End LIVE, stop OBS, or quit

## Requirements

- **Linux x86_64** — developed on Fedora 44 with GNOME on Wayland; the AppImage runs on Ubuntu, Debian, Arch, openSUSE, and other recent distributions
- **[OBS Studio](https://obsproject.com/) 28 or later** — version 28+ includes obs-websocket 5
- **A TikTok account with LIVE Studio access** — this is a separate grant from going LIVE in the phone app; the app shows your status and links to TikTok's application page
- **Node.js 20+ and npm** to build from source

## Install

Download `live-studio-linux-<version>-x86_64.AppImage` and `SHA256SUMS` from the [releases page](https://github.com/snow-kicks/tiktok-live-studio-linux/releases):

```sh
sha256sum -c SHA256SUMS
chmod +x live-studio-linux-*-x86_64.AppImage
./live-studio-linux-*-x86_64.AppImage
```

Or use `make install` after building from source, which copies the AppImage to `~/Applications` and registers a `.desktop` entry and icon.

### Build from source

```sh
git clone https://github.com/snow-kicks/tiktok-live-studio-linux.git
cd tiktok-live-studio-linux
npm install
make check   # syntax check + unit tests
make run     # start the app
```

To build an AppImage:

```sh
make appimage
make install
```

## Quick start

1. **Connect OBS**: in OBS, enable the WebSocket server under **Tools > WebSocket Server Settings**, copy the password, and paste it in the app's **OBS** panel.
2. **Log in to TikTok**: click **Log in to TikTok** and sign in on TikTok's page.
3. **Set up scenes** (optional): click **Set up TikTok scenes** to build a vertical 1080x1920 profile and themed scene collection in OBS.
4. **Go LIVE**: enter a title, pick a topic, and click **Go LIVE**. The app creates the room, tells OBS to stream, and shows the LIVE badge.
5. **End LIVE**: click **End LIVE**, stop OBS, or quit the app.

## Scene themes

Click **Set up TikTok scenes** to open the theme picker, which previews all seven scenes with your @handle, a game stand-in, and your webcam or avatar:

| Theme | Look |
|---|---|
| **Neon** | Cyan and pink glow on a dark gradient |
| **Synthwave** | A sunset sky, a striped neon sun, and a glowing grid floor |
| **Arcade** | Pixel lettering, scanlines, and notched borders |
| **Cozy** | Soft pastels, rounded letters, and white photo-style borders |
| **Minimal** | Charcoal, thin white lines, and clean grotesque type |

![The Scene themes window with the Synthwave theme selected](docs/images/themes.png)

The app creates in OBS:

- A **TikTok Vertical** profile: 1080x1920 at 30 fps, NVENC H.264 at 6000 kbps, AAC at 160 kbps
- A **TikTok Vertical** scene collection with seven scenes: Starting Soon, Camera, Screen + Camera, Screen + Avatar, Screen, Be Right Back, and Ending
- `Mic` and `Desktop Audio` sources with noise suppression, compressor, and limiter

Applying another theme swaps the artwork and avatar colors while keeping your sources and layout. The app draws all theme text into images with bundled fonts, so no extra fonts are needed.

## Avatars

Select **Avatar instead of webcam** to replace your webcam with an animated character:

| Avatar | Look |
|---|---|
| **Robot** | LED eyes, equalizer mouth, glowing antenna and core |
| **Cat** | Ginger tabby in a gaming headset with boom mic |
| **Fox** | Red fox in a backwards cap and retro foam headphones |
| **Panda** | Panda in studio headphones, round glasses, and bow tie |

![The four avatars: robot, cat, fox, and panda](docs/images/avatars.jpg)

Avatars blink, bob, move their mouth to your mic level, cheer when you're loud, and gesture on their own. Every avatar takes on the colors of your scene theme. Switching avatars updates OBS instantly.

![The robot avatar's poses](docs/images/robot-poses.png)

## Pinned window

The **Pinned window** panel opens a web page in a small always-on-top window. Your LIVE page is filled in after login.

On TikTok LIVE pages, **Only the viewers & comments panel** shows just the chat on a see-through backing over the game. **Panel background** controls the backing opacity.

The pinned window is always muted to prevent audio loops in your stream.

## Twitch simultaneous streaming

The built-in **Twitch** plugin streams to Twitch at the same time as TikTok through the [obs-multi-rtmp](https://github.com/sorayuki/obs-multi-rtmp) OBS plugin:

- Twitch gets its own NVENC encoder with 2-second keyframes
- Your TikTok title and a chosen category sync to Twitch automatically
- The panel shows Twitch stream health, bitrate, and reconnection status
- Twitch chat can appear in the pinned window, under or instead of TikTok comments

## Hide private info

Click **Hide private info** to conceal your account name, OBS address, stream details, Twitch credentials, and the log. The setting persists across restarts. **Copy** buttons still work while hidden.

## FAQ

### Can I run TikTok LIVE Studio on Linux?

TikTok LIVE Studio is available for Windows and macOS. LIVE Studio for Linux brings the same functionality to Linux with OBS Studio as the media engine.

### Do I need a TikTok stream key?

No. The app gets the stream URL for each LIVE automatically. Your account needs LIVE Studio access, which the app checks for you.

### Why does it say "you have no live auth"?

Your account doesn't have LIVE Studio access yet. TikTok grants that separately from going LIVE in the phone app. Use **Apply for LIVE Studio access** in the Account panel.

### Which Linux distributions does it work on?

Developed and tested on Fedora 44 with GNOME on Wayland. The AppImage runs on other recent x86_64 distributions (Ubuntu, Debian, Arch, openSUSE). Reports are welcome.

### Can I use it without OBS?

Yes. Clear **Drive OBS automatically** and the app shows the RTMP server and stream key for each LIVE, so any streaming software that supports custom RTMP can use them. Scene setup and avatars require OBS.

### Can I run a LIVE from a server without a GUI?

Yes. Export your session cookies locally with `npx electron scripts/export-session.js`, copy the JSON file to your server, and run `node scripts/headless.js --cookies <path>`. Only Node.js 18+ is needed on the server — no Electron, no desktop environment. See [Headless mode](#headless-mode-server-without-gui).

### Can I go LIVE without showing my face?

Yes. **Avatar instead of webcam** replaces your camera with an animated character. See [Avatars](#avatars).

## Headless mode (server without GUI)

Run a TikTok LIVE from a remote server or VPS that has no desktop environment. The workflow is:

1. **Export your session** on a local machine (the one where you log in to TikTok):

   ```sh
   npx electron scripts/export-session.js
   ```

   This opens the app, checks for an existing TikTok session (or opens the login page if needed), and saves the cookies to `~/.config/LIVE Studio for Linux/session-cookies.json`. You can pass a custom output path as the first argument:

   ```sh
   npx electron scripts/export-session.js ~/my-session.json
   ```

   The file is saved with `0600` permissions (owner-only read/write).

2. **Copy the cookie file to your server**:

   ```sh
   scp ~/.config/LIVE\ Studio\ for\ Linux/session-cookies.json user@server:~/session-cookies.json
   ```

3. **Run the LIVE from the server** — only Node.js 18+ is needed, no Electron or GUI:

   ```sh
   node scripts/headless.js --cookies ~/session-cookies.json --title "My LIVE"
   ```

   The script detects your account's regional webcast host, creates the LIVE room, and prints the **RTMP server and stream key**. Point OBS, FFmpeg, or any streaming tool at that URL. The script keeps the 5-second heartbeat running. Press **Ctrl+C** to end the LIVE cleanly.

### Headless options

| Option | Description |
|---|---|
| `-c`, `--cookies <path>` | Path to the exported cookie file (required) |
| `-t`, `--title <text>` | LIVE title (default: `LIVE`) |
| `--hashtag <id>` | Hashtag/topic ID |
| `--game <id>` | Game tag ID |
| `--horizontal` | Horizontal (16:9) instead of vertical (9:16) |
| `--webcast-host <url>` | Force a specific webcast API host |
| `--dry-run` | Validate cookies and detect host without going LIVE |
| `-h`, `--help` | Show help |

### Example: headless LIVE with FFmpeg

```sh
# On the server, after copying the cookie file:
node scripts/headless.js --cookies session-cookies.json --title "Server LIVE" &

# The script prints the RTMP server and key. Use them with FFmpeg:
ffmpeg -re -i input.mp4 \
  -c:v libx264 -preset veryfast -b:v 4000k -maxrate 4500k \
  -c:a aac -b:a 160k \
  -f flv "rtmp://SERVER/KEY"
```

### Cookie expiration

TikTok session cookies expire after some time. If the headless script reports that no webcast host recognized your session, export fresh cookies from your local machine:

```sh
npx electron scripts/export-session.js
```

Use `--dry-run` to check whether your cookies are still valid without starting a LIVE:

```sh
node scripts/headless.js --cookies session-cookies.json --dry-run
```

## Troubleshooting

- **"you have no live auth" (status_code 20800)** — the account needs LIVE Studio access. Check the Account panel and use **Apply for LIVE Studio access**.
- **OBS won't connect** — enable the WebSocket server in OBS and check the password.
- **Audio echoes or loops** — something is playing your LIVE back through speakers and OBS captures it. Mute or close any browser tab with your LIVE. Use headphones.
- **The LIVE ends by itself** — check the log for `ping failed`, which points to a network issue.
- **Login loops or captcha** — complete the captcha in the login window. If it persists, click **Log out** to clear the session and try again.

## Development

The code is plain CommonJS with no build step:

| Path | Purpose |
|---|---|
| `src/main.js` | Electron main process: windows, settings, IPC |
| `src/tiktok.js` | TikTok API client and regional server detection |
| `src/session.js` | LIVE lifecycle: create, heartbeat, finish |
| `src/obs.js` | obs-websocket 5 client |
| `src/obs-setup.js` | Scene setup and avatar source management |
| `src/scenes/` | Scene themes: layout, theme data, artwork renderer, picker, bundled fonts |
| `src/avatar-server.js`, `src/avatar/` | Local avatar server and animation engine |
| `src/pin-isolate.js`, `src/pin/` | Pinned window panel-only view |
| `src/plugins/` | Plugin system: `host.js`, `launch-obs/`, `twitch/`, `obs-process.js` |
| `src/renderer/` | App UI |
| `src/util.js` | Shared helpers |
| `scripts/export-session.js` | Export TikTok session cookies to JSON (Electron) |
| `scripts/headless.js` | Run a LIVE from the CLI without a GUI (Node.js 18+) |

### Commands

- `make check` — syntax check + unit tests (`node --test`)
- `make hooks` — sets `core.hooksPath` to `.githooks` so `git push` runs `make check`
- `make run` — start the app (runs `scripts/gen-config.js` first)
- `make appimage` — build the AppImage
- `make release` — build, write `SHA256SUMS`, create/update GitHub draft release
- `scripts/obs-sandbox.sh` — start a throwaway OBS on a virtual display for testing

### Environment variables

| Variable | Effect |
|---|---|
| `LSL_CAPTURE=<file>` | Screenshot main window and quit |
| `LSL_THEME=<theme>` | Pick theme for capture |
| `LSL_PIN_TEST=<url>` | Capture pinned window |
| `LSL_SCENES_TEST=<dir>` | Capture scene themes window |
| `LSL_SCENES_APPLY=<theme>` | Apply theme before capture |
| `LSL_NO_CAPTURE=1` | Skip webcam and game capture (for OBS sandbox) |
| `LSL_AVATAR_PORT=<port>` | Move the avatar server port |
| `LSL_X11=1` | Run through XWayland |

Pass `--user-data-dir=<dir>` to isolate test runs from your settings and login.

## Optional OBS extras

- **Game capture**: `sudo dnf install obs-studio-plugin-vkcapture` → add **Game Capture (Vulkan/OpenGL)** source, launch games with `obs-gamecapture %command%`
- **Phone as camera**: `sudo dnf install obs-studio-plugin-droidcam` + DroidCam app
- **Background removal**: [obs-backgroundremoval](https://github.com/royshil/obs-backgroundremoval) plugin

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting bugs, suggesting features, and submitting pull requests.

## Security

See [SECURITY.md](SECURITY.md) for the security policy and how to report vulnerabilities.

## License

[MIT](LICENSE)

The bundled fonts in `src/scenes/fonts/` (Montserrat, Audiowide, Press Start 2P, Fredoka, and Space Grotesk) are under the [SIL Open Font License](https://openfontlicense.org/); each font's license file is next to it.
