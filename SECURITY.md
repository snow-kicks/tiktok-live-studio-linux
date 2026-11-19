# Security Policy

## Supported versions

Only the latest release receives security updates.

| Version | Supported |
|---|---|
| 0.2.x | Yes |
| < 0.2 | No |

## How to report a vulnerability

If you find a security issue, **do not open a public issue.** Email the maintainer at the address listed in the GitHub profile for [snow-kicks](https://github.com/snow-kicks), or use GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) on this repository.

Include:

- A description of the vulnerability and its impact.
- Steps to reproduce it.
- The app version and your environment (distro, OBS version).

You should receive a response within 7 days. Critical issues will be patched and released as soon as possible.

## Security model

- **TikTok login** happens on TikTok's own page inside the app. The app never accesses or transmits your TikTok password.
- **No telemetry** is collected or transmitted.
- **No external code execution**: only plugins bundled with the app run. There is no plugin folder or remote plugin loading.

## Dependencies

The app has zero runtime npm dependencies beyond Electron itself and Node.js built-ins. `devDependencies` are `electron` and `electron-builder` only.
