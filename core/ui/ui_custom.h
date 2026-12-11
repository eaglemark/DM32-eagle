// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// Custom colors and Home layout, set by the programming software in the codeplug's settings area
// (docs/spec/ui-custom.md). Parsing is pure; ui_custom_load reads both records through the UI's services
#ifndef RFOUNDRY_UI_CUSTOM_H
#define RFOUNDRY_UI_CUSTOM_H

#include <stdbool.h>
#include <stdint.h>
#include "config.h"
#include "ui_screens.h"

// The colors in record order (ui-custom.md 2)
enum {
	UI_CC_BG, UI_CC_FG, UI_CC_DIM, UI_CC_LINE, UI_CC_TX, UI_CC_RX, UI_CC_WARN, UI_CC_IDLE, UI_CC_FOCUS, UI_CC_HINT_BG,
	UI_CC_PRIV, UI_CC_PILL_FG, UI_CC_IDLE_FG, UI_CC_COUNT
};
#define UI_CUSTOM_COLORS_LEN	(2u * UI_CC_COUNT)

// Home layout (ui-custom.md 3): areas, fields, sizes, colors, alignment. Values are only appended
enum { UI_HOME_AREA_MAIN, UI_HOME_AREA_IDLE, UI_HOME_AREA_COUNT };
enum {
	UI_HF_SPACER, UI_HF_ZONE_LINE, UI_HF_CHANNEL_LINE, UI_HF_TALK_LINE, UI_HF_DETAILS_LINE, UI_HF_ZONE_NAME,
	UI_HF_CHANNEL_NAME, UI_HF_CHANNEL_NUMBER, UI_HF_RX_FREQ, UI_HF_TX_FREQ, UI_HF_MODE, UI_HF_POWER, UI_HF_BATTERY,
	UI_HF_BATTERY_V, UI_HF_LAST_ACTIVITY, UI_HF_SQUELCH, UI_HF_COUNT
};
enum { UI_HS_SMALL, UI_HS_MEDIUM, UI_HS_LARGE, UI_HS_XL, UI_HS_COUNT };
enum { UI_HC_TEXT, UI_HC_DIM, UI_HC_HIGHLIGHT, UI_HC_RX, UI_HC_TX, UI_HC_WARN, UI_HC_PRIV, UI_HC_COUNT };
enum { UI_HA_LEFT, UI_HA_CENTER, UI_HA_RIGHT, UI_HA_COUNT };

#define UI_HOME_ROW_LEN		5u	// the row size this version writes and reads
#define UI_HOME_ROWS_MAX	16u

typedef struct {
	uint8_t area, field, size, color, align;
} ui_home_row_t;

typedef struct {
	uint8_t n;			// rows kept: unknown areas and fields are dropped
	ui_home_row_t row[UI_HOME_ROWS_MAX];
} ui_home_layout_t;

// The colors a record holds over base: fields past len keep base's. False for an empty record (the key absent)
bool ui_custom_colors_parse(const uint8_t *b, int len, ui_colors_t *base);
// A layout record: false when it reads as absent (too short, a row size below 5, rows past its end); else true with
// the rows this version knows
bool ui_home_layout_parse(const uint8_t *b, int len, ui_home_layout_t *out);

#if CONFIG_UI_CUSTOM
// Reads both records (ui_svc_kv_get); call at start and whenever ui_svc_kv_serial() moves. True when either changed
bool ui_custom_load(void);
// The Custom theme's colors over base (the dark theme's), when the record is present
void ui_custom_colors_apply(ui_colors_t *c);
// Home's rows, NULL with the built-in layout
const ui_home_layout_t *ui_home_layout(void);
// Whether the layout has a row in area
bool ui_home_area_used(const ui_home_layout_t *l, uint8_t area);
#endif

#endif
