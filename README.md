# TikTok LIVE Studio for Linux

**TikTok LIVE Studio, rebuilt from scratch for Linux.** Go LIVE on TikTok from any x86_64 Linux distribution with the same workflow as the official Windows and macOS app — no stream key, no workarounds.

LIVE Studio for Linux is a full-featured, open-source desktop application for TikTok live streaming on Linux. It handles the complete TikTok LIVE workflow — login, room creation, stream URL, heartbeat, and room shutdown — while OBS Studio does capture and encoding. It speaks the same protocol as TikTok LIVE Studio 1.38.0, determined from reading the official app's JavaScript, and supports all TikTok regional servers including the US (`*.tiktokv.us`).

TikTok publishes LIVE Studio for Windows and macOS only. This is the Linux edition.

![LIVE Studio for Linux: the main window with account, OBS, pinned window, and Go LIVE panels, and a Hide private info button in the top bar](docs/images/app.png)

## Key features

- **Go LIVE on TikTok from Linux** without a stream key — the app creates the LIVE room and gets the RTMP URL automatically, the same way the official LIVE Studio does
- **TikTok login through TikTok's own page** — you sign in on TikTok directly; the app never sees your password
- **Regional server support** including US accounts on `*.tiktokv.us`
- **Full OBS integration** via obs-websocket — the app drives OBS: sets the server and key, starts the stream, and restores your settings afterwards
- **One-click TikTok scene setup** with five themes (Neon, Synthwave, Arcade, Cozy, Minimal) — builds a 1080x1920 vertical profile and seven-scene collection in OBS
- **Voice-reactive avatars** — a robot, cat, fox, or panda replaces your webcam, talks when you talk, cheers when you're loud, and takes on your theme's colors
- **Pinned always-on-top window** for keeping your LIVE page's viewers and comments panel over your game
- **Multi-platform streaming** — the built-in Twitch plugin streams to Twitch simultaneously through obs-multi-rtmp, with automatic title sync
- **Privacy mode** — one click hides your account, OBS address, stream details, and log when sharing your screen
- **Ships as an AppImage** — download, make executable, run

## How it works

LIVE Studio for Linux communicates with TikTok's webcast servers using the same API endpoints and request formats that the official TikTok LIVE Studio 1.38.0 uses. The request formats were determined by reading the JavaScript inside the official macOS app. The app does not include, redistribute, or modify any TikTok or ByteDance code.

OBS Studio does all capture, scene compositing, and encoding. This app handles the TikTok session lifecycle:

1. Opens TikTok's login page → keeps only the session cookie TikTok sets
2. Checks LIVE Studio access on your account
3. Creates the LIVE room with your title and topic → gets the RTMP push URL
4. Tells OBS to stream to that URL
5. Sends the heartbeat TikTok expects every 5 seconds
6. Ends the room when you click End LIVE, stop OBS, or quit

For protocol details, see [docs/PROTOCOL.md](docs/PROTOCOL.md).

## Requirements

- **Linux x86_64** — developed on Fedora 44 with GNOME on Wayland; the AppImage should run on Ubuntu, Debian, Arch, openSUSE, and other recent distributions
- **[OBS Studio](https://obsproject.com/) 28 or later** — version 28+ includes obs-websocket 5
- **A TikTok account with LIVE Studio access** — this is a separate grant from going LIVE in the phone app; the app shows your status and links to TikTok's application page
- **Node.js 20+ and npm** to build from source

## Install

Download `live-studio-linux-<version>-x86_64.AppImage` and `SHA256SUMS` from the [releases page](https://github.com/averagenative/tiktok-live-studio-linux/releases):

```sh
sha256sum -c SHA256SUMS
chmod +x live-studio-linux-*-x86_64.AppImage
./live-studio-linux-*-x86_64.AppImage
```

To add it to your application menu:

```sh
./live-studio-linux-*-x86_64.AppImage   # first run creates the config dir
```

Or use `make install` after building from source, which copies the AppImage to `~/Applications` and registers a `.desktop` entry and icon.

### Build from source

```sh
git clone https://github.com/averagenative/tiktok-live-studio-linux.git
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

## Privacy and security

- Does not include or redistribute any TikTok or ByteDance code, assets, or binaries
- Never sees your TikTok password — you sign in on TikTok's own page
- Stores TikTok session cookies in the Electron profile under `~/.config/LIVE Studio for Linux/`
- Stores the OBS WebSocket password with Electron `safeStorage` (desktop keyring)
- Does not forge request signatures, register fake devices, or circumvent anti-abuse systems
- Sends no telemetry
- The pinned window does not read page content

## Why not run the official app on Linux

The official TikTok LIVE Studio uses Electron only for its UI. Capture, effects, encoding, and streaming run in ByteDance's native media SDK, networking uses their Cronet build (TTNet), and the app ships a modified Electron — all compiled for Windows and macOS only. The official JavaScript cannot run on Linux Electron. LIVE Studio for Linux replaces those native parts with OBS Studio as the media engine. To run the official app itself, try the Windows build under Wine.

## FAQ

### Can I run TikTok LIVE Studio on Linux?

TikTok publishes LIVE Studio for Windows and macOS only, and its media engine is native code for those systems. LIVE Studio for Linux is the open-source Linux edition — it does the same job with OBS Studio as the media engine.

### Do I need a TikTok stream key?

No. The app gets the stream URL for each LIVE the same way the official LIVE Studio does. Your account needs LIVE Studio access, which the app checks for you.

### Why does it say "you have no live auth"?

Your account doesn't have LIVE Studio access yet. TikTok grants that separately from going LIVE in the phone app. Use **Apply for LIVE Studio access** in the Account panel.

### Which Linux distributions does it work on?

Developed and tested on Fedora 44 with GNOME on Wayland. The AppImage should run on other recent x86_64 distributions (Ubuntu, Debian, Arch, openSUSE). Reports are welcome.

### Can I use it without OBS?

Yes. Clear **Drive OBS automatically** and the app shows the RTMP server and stream key for each LIVE, so any streaming software that supports custom RTMP can use them. Scene setup and avatars require OBS.

### Can I go LIVE without showing my face?

Yes. **Avatar instead of webcam** replaces your camera with an animated character. See [Avatars](#avatars).

### Is this made by TikTok?

This is an independent open-source project. It is not published by TikTok or ByteDance but implements the same protocol as the official LIVE Studio. See [Disclaimer](#disclaimer).

## Troubleshooting

- **"you have no live auth" (status_code 20800)** — the account needs LIVE Studio access. Check the Account panel and use **Apply for LIVE Studio access**.
- **The Go LIVE button on TikTok's application page spins** — that page expects the official app. Use **Go LIVE** in this app instead.
- **LIVE access shows an error** — the message comes from TikTok; the account likely doesn't meet TikTok's requirements.
- **LIVE access shows HTTP 403** — your session works only on your account's regional servers. The app auto-detects them from login cookies. To override, set `"webcastHost"` in `~/.config/LIVE Studio for Linux/settings.json`. See [docs/PROTOCOL.md](docs/PROTOCOL.md#regional-hosts).
- **OBS won't connect** — enable the WebSocket server in OBS and check the password.
- **Audio echoes or loops** — something is playing your LIVE back through speakers and OBS captures it. Mute or close any browser tab with your LIVE. Use headphones.
- **The LIVE ends by itself** — TikTok ends the room when the heartbeat stops. Check the log for `ping failed`.
- **Login loops or captcha** — complete the captcha in the login window. If it persists, click **Log out** to clear the session.

## Development

The code is plain CommonJS with no build step:

| Path | Purpose |
|---|---|
| `src/main.js` | Electron main process: windows, settings, IPC |
| `src/tiktok.js` | Webcast API client and regional host detection |
| `src/session.js` | LIVE lifecycle: create, heartbeat, finish |
| `src/obs.js` | obs-websocket 5 client |
| `src/obs-setup.js` | Scene setup and avatar source management |
| `src/scenes/` | Scene themes: layout, theme data, artwork renderer, picker, bundled fonts |
| `src/avatar-server.js`, `src/avatar/` | Local avatar server and animation engine |
| `src/pin-isolate.js`, `src/pin/` | Pinned window panel-only view |
| `src/plugins/` | Plugin system: `host.js`, `launch-obs/`, `twitch/`, `obs-process.js` |
| `src/renderer/` | App UI |
| `src/util.js` | Shared helpers |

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

## Disclaimer

TikTok and LIVE Studio are trademarks of ByteDance Ltd. and its affiliates. This project is an independent open-source implementation, not published by TikTok or ByteDance. It communicates with TikTok's servers using the same public protocol as the official LIVE Studio, through your own login session. TikTok may change that protocol at any time. Your account is your responsibility.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting bugs, suggesting features, and submitting pull requests.

## Security

See [SECURITY.md](SECURITY.md) for the security policy and how to report vulnerabilities.

## License

[MIT](LICENSE)

The bundled fonts in `src/scenes/fonts/` (Montserrat, Audiowide, Press Start 2P, Fredoka, and Space Grotesk) are under the [SIL Open Font License](https://openfontlicense.org/); each font's license file is next to it.
