<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 DM32-Eagle contributors -->

# Custom colors and Home layout

A DM32-Eagle feature. The programming software sets the radio's colors and arranges Home's rows; the radio reads both
from the codeplug. Both are records in the codeplug settings area ([codeplug-settings.md](codeplug-settings.md)), so
firmware and tools that don't know them keep them, and an older radio ignores them.

Code: `core/ui/ui_custom.c` (parsing, the custom colors, the Home rows), `core/ui/ui_screens.c` (drawing),
`site/static/js/codeplug/custom.js` (the Codeplug Editor's encoding), `site/static/js/editor/customview.js` (its
Colors and Home Layout tabs). Build switch: `CONFIG_UI_CUSTOM`.

## 1. Keys

DM32-Eagle's keys are in the block 0x7E00-0x7EFF, at the top of the assigned range, so they never meet the keys
RadioFoundry assigns from 0x0001 up.

| Key | Name | Type | Value |
|---|---|---|---|
| 0x7E00 | Custom colors | record | The Custom theme's colors (2) |
| 0x7E01 | Home layout | record | Home's rows (3) |

Both are codeplug data, like a key family: the radio keeps no copy of them in its settings store, and the menu
doesn't edit them. Absent, the radio uses its built-in colors and layout.

## 2. Custom colors (0x7E00)

Thirteen colors, RGB565, u16 little endian each, in this order:

| Offset | Color | Used for |
|---|---|---|
| 0 | Background | Every screen's background |
| 2 | Text | Text and icons |
| 4 | Dim text | Labels, secondary values |
| 6 | Lines | Separators, outlines |
| 8 | Transmit | The TX pill, the transmit frequency |
| 10 | Receive | The RX pill, a call coming in |
| 12 | Warning | Warnings, temporary changes |
| 14 | Idle pill | The idle state pill |
| 16 | Focus | The focused list row and tile |
| 18 | Hint row | The hint row's background |
| 20 | Privacy | Encrypted calls |
| 22 | Pill text | The word on the TX pill (the RX pill's is black) |
| 24 | Idle pill text | The word on the idle pill |

- The colors apply when **Settings > Display > Theme** is **Custom**. With the key absent, Custom shows the dark
  theme.
- A record shorter than 26 bytes gives the dark theme's color for each missing field. A longer one (a later version)
  is read from the front.
- The highlight color (**Settings > Display > Highlight color**) applies over the Custom theme as over the others.
- Every value is a color, so the record is never invalid. Contrast is the user's choice; the Codeplug Editor warns
  when text is hard to read on the background (contrast below 3:1).

## 3. Home layout (0x7E01)

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Row size in bytes: 5 in this version. A reader steps by it and reads the fields it knows from the front of each row, so a later version can append fields to a row |
| 1 | 1 | Row count, at most 16. A reader takes at most 16 |
| 2 | count x row size | The rows, top to bottom |

A row:

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Area (3.1) |
| 1 | 1 | Field (3.2) |
| 2 | 1 | Text size: 0 small, 1 medium, 2 large, 3 extra large |
| 3 | 1 | Color: 0 text, 1 dim, 2 highlight, 3 receive, 4 transmit, 5 warning, 6 privacy |
| 4 | 1 | Alignment: 0 left, 1 center, 2 right |

- A row with an area or field the reader doesn't know is skipped, so a newer tool's rows don't break an older radio.
  A size, color or alignment it doesn't know reads as 0.
- A record shorter than 2 bytes, with a row size below 5 or rows past its end, reads as absent: the built-in layout.

### 3.1 Areas

| Value | Area | Rows shown |
|---|---|---|
| 0 | Main | Below the status strip, in place of the built-in zone, channel, talk and details lines. The separator and the activity area follow the last row. A row that would leave the activity area less than two lines (a medium and a small one) is dropped, so a call coming in, transmitting and the signal meter always have room |
| 1 | Idle | In the activity area while the radio is idle (not receiving, not transmitting, squelch not held open), in place of the built-in "Last activity" line. Rows that don't fit are dropped |

An area with no rows keeps its built-in content. Home in large text (**Settings > Display**), dual watch Home and the
DMR call screen don't use the layout.

### 3.2 Fields

Values are only appended; a value never changes meaning.

| Value | Field | Shows |
|---|---|---|
| 0 | Spacer | An empty row of the row's text size |
| 1 | Zone line | The built-in zone line: the zone (VFO and its step) left, the position in the zone right |
| 2 | Channel line | The built-in channel line: number and name, the VFO's frequency, the digits typed |
| 3 | Talk line | The built-in talk line: the DMR talk target, the FM frequency and tones |
| 4 | Details line | The built-in details: time slot, color code, power, tones, as the channel's mode has them |
| 5 | Zone name | The zone's name ("VFO" in the VFO) |
| 6 | Channel name | The channel's name ("VFO" in the VFO) |
| 7 | Channel number | The channel's number (empty in the VFO) |
| 8 | Receive frequency | In MHz |
| 9 | Transmit frequency | In MHz; "RX only" on a receive-only channel |
| 10 | Mode | FM, DMR, AM, or the channel kind's name |
| 11 | Power | The power level's name |
| 12 | Battery | Percent |
| 13 | Battery voltage | In volts, where the radio measures it |
| 14 | Last activity | How long ago the last reception ended |
| 15 | Squelch | The squelch level, 0 to 9 |

Fields 1 to 4 keep their built-in fonts and colors; their row's size, color and alignment are ignored. Text that is
wider than the display is shortened from the middle.
