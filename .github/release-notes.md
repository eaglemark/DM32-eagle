<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 DM32-Eagle contributors -->
<!-- The text of every DM32-Eagle release: release.yml, cps.yml and manual.yml, whichever creates it first -->

DM32-Eagle firmware for the Baofeng DM-32UV and programming software (CPS) for Windows, macOS and Linux. Based on
[RadioFoundry](https://github.com/RadioFoundry/RadioFoundry), MIT licensed. This is not an official RadioFoundry release.

**To install the firmware**, open the DM32-Eagle CPS and choose **Firmware > Install or Update Firmware**. The CPS
downloads the firmware from this page. Keep your radio's stock firmware file at hand: the firmware doesn't include the
DMR voice codec, so the installer keeps the one in your radio or takes it from that file.

The firmware images for other radios are built from the same source. The `rfoundry` command-line tool downloads from
RadioFoundry unless you add `--repo eaglemark/DM32-Eagle`.
