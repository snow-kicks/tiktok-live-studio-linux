# Contributing to TikTok LIVE Studio for Linux

Thank you for your interest in contributing. This document explains how to report bugs, suggest features, and submit code changes.

## Reporting bugs

Open an issue on [GitHub](https://github.com/averagenative/tiktok-live-studio-linux/issues) with:

1. What you expected to happen.
2. What actually happened, including any error messages.
3. The `status_code` and `logid` from the **Log** panel, if the problem involves TikTok (remove any personal information first).
4. Your Linux distribution, desktop environment, OBS version, and app version.

## Suggesting features

Open an issue describing the feature and why it would be useful. If it involves TikTok's API, note that the app only uses endpoints the official LIVE Studio uses, and adding new endpoints is out of scope.

## Submitting changes

1. Fork the repository and create a branch from `main`.
2. Make your changes. The code is plain CommonJS with no build step or transpiler.
3. Run `make check` to verify syntax and tests pass.
4. Open a pull request against `main` with a clear description of the change.

### Code style

- Plain CommonJS (`require`/`module.exports`), no ES modules, no TypeScript, no build step.
- No runtime dependencies beyond Electron and Node.js built-ins.
- Keep functions short and files focused on one responsibility.
- Tests live in `test/` and use Node.js's built-in test runner (`node --test`).

### What the project does not accept

- TikTok or ByteDance code, assets, binaries, or copyrighted material.
- Code that forges request signatures, registers fake devices, or circumvents TikTok's anti-abuse systems.
- Features that require endpoints the official LIVE Studio does not use.
- Runtime dependencies (keep it zero-dependency beyond Electron).

## Development setup

```sh
git clone https://github.com/averagenative/tiktok-live-studio-linux.git
cd tiktok-live-studio-linux
npm install
make check
make run
```

`scripts/obs-sandbox.sh` starts a throwaway OBS on a virtual display for testing OBS automation without touching your real setup.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
