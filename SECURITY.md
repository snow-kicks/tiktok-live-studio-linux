# Security Policy

## Supported versions

Only the latest release receives security updates.

| Version | Supported |
|---|---|
| 0.2.x | Yes |
| < 0.2 | No |

## How to report a vulnerability

If you find a security issue, **do not open a public issue.** Email the maintainer at the address listed in the GitHub profile for [averagenative](https://github.com/averagenative), or use GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) on this repository.

Include:

- A description of the vulnerability and its impact.
- Steps to reproduce it.
- The app version and your environment (distro, OBS version).

You should receive a response within 7 days. Critical issues will be patched and released as soon as possible.

## Security model

LIVE Studio for Linux handles sensitive data (TikTok session cookies, OBS WebSocket password, and optionally a Twitch login). The app's security design:

- **TikTok login** happens on TikTok's own page inside an Electron BrowserView. The app never accesses, stores, or transmits your TikTok password.
- **Session cookies** are stored in Electron's session partition under `~/.config/LIVE Studio for Linux/`. Click **Log out** to delete them.
- **OBS WebSocket password** is stored with Electron `safeStorage`, which uses the desktop keyring (libsecret) when available.
- **Twitch login token** is stored with Electron `safeStorage` and revoked on logout.
- **No telemetry** is collected or transmitted.
- **No request forgery**: the app does not forge signatures, register fake devices, or bypass anti-abuse systems. It sends the same plain requests the official LIVE Studio builds.
- **No external code execution**: only plugins bundled with the app run. There is no plugin folder or remote plugin loading.
- **The pinned window** only changes how a page is displayed; it does not read page content or inject scripts.

## Dependencies

The app has zero runtime npm dependencies beyond Electron itself and Node.js built-ins. `devDependencies` are `electron` and `electron-builder` only.
