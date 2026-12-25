<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 DM32-Eagle contributors -->

# DM32-Eagle CPS

Programming software for radios running DM32-Eagle, for Windows and Linux, and macOS if you
[build it yourself](#building-the-installers). It reads and writes the radio's
codeplug (channels, zones, contacts, RX group lists, the DMR ID database) over the radio's USB cable or a programming
cable, and opens and saves codeplug files, CSV, qdmr YAML and CHIRP channel lists. It also installs and updates the
firmware.

The app is the repository's codeplug editor ([docs/dev/codeplug-editor.md](../docs/dev/codeplug-editor.md)) and web
flasher ([docs/dev/web-flasher.md](../docs/dev/web-flasher.md)) in desktop windows, built by Electron. Their code
lives in `site/static/js/` and is shared with the web site, so a change to the codeplug format in the firmware and the
matching change to the editor land in the same commit.

## Firmware

**Firmware > Install or Update Firmware** opens the flasher. **Firmware > Firmware Source** picks whose firmware it
installs, and whose releases the editor's update offer compares the radio with after a read:

| Source | Releases | Images |
|---|---|---|
| DM32-Eagle (the default) | This repository's GitHub releases (`release.yml`, on a `vYY.M` tag) | The release's prebuilt images, checked against their manifests. Only the builds a release carries (Full) can be installed |
| RadioFoundry | The RadioFoundry web site's release list | RadioFoundry's own flasher, opened from radiofoundry.org in the app's window. It is always the version that matches RadioFoundry's current firmware, and it builds any feature selection |

The DMR voice codec is handled the same way for both, because the bundled flasher is RadioFoundry's with another source
of images: release images never contain the codec, and the flasher keeps the codec already in the radio, or takes it from a copy it
saved earlier or from the radio's stock firmware file. The choice is kept in the app's settings (`settings.json` in
the app's data folder). DM32-Eagle installs aren't reported to RadioFoundry's flash log.

To try a release before publishing it, point the DM32-Eagle source at a folder `tools/release.py --out` wrote:

```bash
npx electron . --flash --releases ../dist
```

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
AppImage and a `.deb` for Linux. Each system builds its own installers. The CPS workflow
(`.github/workflows/cps.yml`) builds the Windows and Linux ones on GitHub, and releases carry those. For macOS, run
the command above on a Mac. The installers aren't signed yet, so Windows SmartScreen and macOS Gatekeeper warn the
first time you open the app.

## How it works

| File | Does |
|---|---|
| `scripts/build-site.mjs` | Builds the site with `site/build.py` and copies the editor, the flasher, their scripts and their data into `app-site/` |
| `src/main.js` | Serves `app-site/` to the windows on the `app://cps` origin, answers the serial port chooser and the device permissions, opens outside links in the browser, builds the menu. Serves `/cps/firmware-source.json`, `/cps/releases/<source>.json` and `/cps/asset/<tag>/<file>` (a release download) to the pages (`site/static/js/firmwaresource.js`) |
| `src/sources.js` | The firmware sources and their release lists |
| `src/ports.js` | Which serial ports to offer, the radio's own USB port first |
| `src/app.css` | Hides the web site's navigation and footer |
| `test/` | `npm test` |

Licenses: the app ships `LICENSE`, `AUTHORS`, `CONTRIBUTORS` and `LICENSES/` from the repository root, as
RadioFoundry's license asks ([FORKING.md](../FORKING.md)).
