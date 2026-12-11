// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// Custom colors and Home layout from the codeplug's settings area (docs/spec/ui-custom.md). The records are small,
// so the parsed copies stay in RAM: Home is drawn several times a second and must not read flash each time
#include <string.h>
#include "ui_custom.h"
#include "ui_svc.h"
#include "codeplug/codeplug_kv.h"

static uint16_t rd16(const uint8_t *b)
{
	return (uint16_t)(b[0] | (b[1] << 8));
}

bool ui_custom_colors_parse(const uint8_t *b, int len, ui_colors_t *base)
{
	if (b == NULL || len <= 0)
		return false;
	color_t *dst[UI_CC_COUNT] = {
		&base->bg, &base->fg, &base->dim, &base->line, &base->tx, &base->rx, &base->warn, &base->idle,
		&base->focus, &base->hint_bg, &base->priv, &base->pill_fg, &base->idle_fg,
	};
	for (int i = 0; i < UI_CC_COUNT && 2 * i + 1 < len; i++)
		*dst[i] = rd16(b + 2 * i);
	return true;
}

bool ui_home_layout_parse(const uint8_t *b, int len, ui_home_layout_t *out)
{
	out->n = 0;
	if (b == NULL || len < 2 || b[0] < UI_HOME_ROW_LEN)
		return false;
	uint8_t step = b[0], count = b[1];
	if (2 + (int)count * step > len)
		return false;
	if (count > UI_HOME_ROWS_MAX)
		count = UI_HOME_ROWS_MAX;
	for (uint8_t i = 0; i < count; i++) {
		const uint8_t *r = b + 2 + i * step;
		if (r[0] >= UI_HOME_AREA_COUNT || r[1] >= UI_HF_COUNT)
			continue;	// a newer tool's area or field: skipped (3)
		ui_home_row_t *o = &out->row[out->n++];
		o->area = r[0];
		o->field = r[1];
		o->size = r[2] < UI_HS_COUNT ? r[2] : UI_HS_SMALL;
		o->color = r[3] < UI_HC_COUNT ? r[3] : UI_HC_TEXT;
		o->align = r[4] < UI_HA_COUNT ? r[4] : UI_HA_LEFT;
	}
	return true;
}

#if CONFIG_UI_CUSTOM
static uint8_t colors_raw[UI_CUSTOM_COLORS_LEN];
static int colors_len;			// 0: the record absent
static ui_home_layout_t layout;
static bool layout_on;

bool ui_custom_load(void)
{
	uint8_t c[UI_CUSTOM_COLORS_LEN];
	int n = ui_svc_kv_get(CODEPLUG_KEY_UI_COLORS, c, sizeof c);
	if (n < 0)
		n = 0;
	if (n > (int)sizeof c)
		n = sizeof c;	// a later version's longer record: read from the front
	bool changed = n != colors_len || memcmp(c, colors_raw, (size_t)n) != 0;
	memcpy(colors_raw, c, (size_t)n);
	colors_len = n;

	uint8_t l[2 + UI_HOME_ROWS_MAX * 8];	// room for rows a later version makes longer
	ui_home_layout_t nl;
	int ln = ui_svc_kv_get(CODEPLUG_KEY_UI_LAYOUT, l, sizeof l);
	bool on = ln > 0 && ui_home_layout_parse(l, ln < (int)sizeof l ? ln : (int)sizeof l, &nl) && nl.n > 0;
	if (on != layout_on || (on && (nl.n != layout.n || memcmp(nl.row, layout.row, nl.n * sizeof nl.row[0]) != 0)))
		changed = true;
	layout_on = on;
	if (on)
		layout = nl;
	return changed;
}

void ui_custom_colors_apply(ui_colors_t *c)
{
	ui_custom_colors_parse(colors_raw, colors_len, c);
}

const ui_home_layout_t *ui_home_layout(void)
{
	return layout_on ? &layout : NULL;
}

bool ui_home_area_used(const ui_home_layout_t *l, uint8_t area)
{
	if (l == NULL)
		return false;
	for (uint8_t i = 0; i < l->n; i++)
		if (l->row[i].area == area)
			return true;
	return false;
}
#endif
