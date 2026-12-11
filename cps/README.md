<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 DM32-Eagle contributors -->

# DM32-Eagle CPS

Programming software for radios running DM32-Eagle, for Windows, macOS and Linux. It reads and writes the radio's
codeplug (channels, zones, contacts, RX group lists, the DMR ID database) over the radio's USB cable or a programming
cable, and opens and saves codeplug files, CSV, qdmr YAML and CHIRP channel lists.

The app is the repository's codeplug editor ([docs/dev/codeplug-editor.md](../docs/dev/codeplug-editor.md)) in a
desktop window, built by Electron. The editor's code lives in `site/static/js/` and is shared with the web site, so a
change to the codeplug format in the firmware and the matching change to the editor land in the same commit.

## Running it from the source

You need Node.js 22 and Python 3.

```bash
pip install -r ../site/requirements.txt
```

```bash
npm install
```

```bash
npm start
```

`npm start` builds the editor into `app-site/` and opens the app. After the first build, `npm run dev` opens it
without rebuilding. To try the app without a radio, open it with the simulated radio:

```bash
npx electron . --sim
```

On Linux, your user needs access to serial ports. On most distributions, add yourself to the `dialout` group (on
Arch, `uucp`), then log out and back in:

```bash
sudo usermod -aG dialout $USER
```

## Building the installers

```bash
npm run dist
```

The installers are written to `dist/`: an installer and a portable `.exe` for Windows, a `.dmg` for macOS, an
AppImage and a `.deb` for Linux. Each system builds its own installers; the CPS workflow
(`.github/workflows/cps.yml`) builds all three on GitHub. The installers aren't signed yet, so Windows SmartScreen
and macOS Gatekeeper warn the first time you open the app.

## How it works

| File | Does |
|---|---|
| `scripts/build-site.mjs` | Builds the site with `site/build.py` and copies the editor, its scripts and its data into `app-site/` |
| `src/main.js` | Serves `app-site/` to the window on the `app://cps` origin, answers the serial port chooser and the device permissions, opens outside links in the browser |
| `src/ports.js` | Which serial ports to offer, the radio's own USB port first |
| `src/app.css` | Hides the web site's navigation and footer |
| `test/` | `npm test` |

Licenses: the app ships `LICENSE`, `AUTHORS`, `CONTRIBUTORS` and `LICENSES/` from the repository root, as
RadioFoundry's license asks ([FORKING.md](../FORKING.md)).
