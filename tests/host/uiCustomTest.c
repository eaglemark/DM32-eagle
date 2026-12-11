// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// The custom colors and Home layout records (docs/spec/ui-custom.md): parsing, what reads as absent, what a newer
// tool's record leaves to an older reader, and ui_custom_load noticing a change
#include <stdio.h>
#include <string.h>
#include "ui/ui_custom.h"
#include "ui/ui_svc.h"
#include "codeplug/codeplug_kv.h"

static int fails;
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d: %s\n", __FILE__, __LINE__, #c); fails++; } } while (0)

// The settings area ui_custom_load reads: one value per key, -1 length when absent
static uint8_t kv_colors[64], kv_layout[256];
static int kv_colors_len = -1, kv_layout_len = -1;

int ui_svc_kv_get(uint16_t key, void *buf, uint16_t max)
{
	const uint8_t *v = key == CODEPLUG_KEY_UI_COLORS ? kv_colors : key == CODEPLUG_KEY_UI_LAYOUT ? kv_layout : NULL;
	int len = key == CODEPLUG_KEY_UI_COLORS ? kv_colors_len : key == CODEPLUG_KEY_UI_LAYOUT ? kv_layout_len : -1;
	if (v == NULL || len < 0)
		return -1;
	memcpy(buf, v, (size_t)(len < max ? len : max));
	return len;
}

static void test_colors(void)
{
	ui_colors_t c;
	memset(&c, 0x11, sizeof c);
	CHECK(!ui_custom_colors_parse(NULL, 0, &c));
	uint8_t none[1] = { 0 };
	CHECK(!ui_custom_colors_parse(none, 0, &c));

	// Every field, in record order
	uint8_t all[UI_CUSTOM_COLORS_LEN];
	for (unsigned i = 0; i < UI_CC_COUNT; i++) {
		all[2 * i] = (uint8_t)(0x10 + i);
		all[2 * i + 1] = 0xA0;
	}
	CHECK(ui_custom_colors_parse(all, sizeof all, &c));
	CHECK(c.bg == 0xA010 && c.fg == 0xA011 && c.dim == 0xA012 && c.line == 0xA013 && c.tx == 0xA014);
	CHECK(c.rx == 0xA015 && c.warn == 0xA016 && c.idle == 0xA017 && c.focus == 0xA018 && c.hint_bg == 0xA019);
	CHECK(c.priv == 0xA01A && c.pill_fg == 0xA01B && c.idle_fg == 0xA01C);

	// A short record: the missing fields keep the base's, and a half field is not read
	memset(&c, 0x11, sizeof c);
	CHECK(ui_custom_colors_parse(all, 5, &c));
	CHECK(c.bg == 0xA010 && c.fg == 0xA011 && c.dim == 0x1111 && c.idle_fg == 0x1111);

	// A longer one (a later version's): read from the front
	uint8_t longer[UI_CUSTOM_COLORS_LEN + 6];
	memset(longer, 0xEE, sizeof longer);
	memcpy(longer, all, sizeof all);
	CHECK(ui_custom_colors_parse(longer, sizeof longer, &c));
	CHECK(c.idle_fg == 0xA01C);
}

static void test_layout(void)
{
	ui_home_layout_t l;
	// Absent: too short, a row size below 5, rows past the end
	CHECK(!ui_home_layout_parse(NULL, 0, &l));
	uint8_t a[] = { 5 };
	CHECK(!ui_home_layout_parse(a, sizeof a, &l));
	uint8_t b[] = { 4, 1, 0, 1, 0, 0 };
	CHECK(!ui_home_layout_parse(b, sizeof b, &l));
	uint8_t c[] = { 5, 2, 0, 1, 0, 0, 0 };
	CHECK(!ui_home_layout_parse(c, sizeof c, &l));
	// No rows: valid, and empty
	uint8_t d[] = { 5, 0 };
	CHECK(ui_home_layout_parse(d, sizeof d, &l) && l.n == 0);

	// Rows in order; an unknown area or field is skipped, an unknown size, color or alignment reads as 0
	uint8_t e[] = { 5, 4,
		UI_HOME_AREA_MAIN, UI_HF_CHANNEL_LINE, 0, 0, 0,
		7, UI_HF_ZONE_NAME, 0, 0, 0,			// an area from a later version
		UI_HOME_AREA_IDLE, 200, 0, 0, 0,		// a field from a later version
		UI_HOME_AREA_IDLE, UI_HF_MODE, 9, 9, 9 };
	CHECK(ui_home_layout_parse(e, sizeof e, &l));
	CHECK(l.n == 2);
	CHECK(l.row[0].area == UI_HOME_AREA_MAIN && l.row[0].field == UI_HF_CHANNEL_LINE);
	CHECK(l.row[1].area == UI_HOME_AREA_IDLE && l.row[1].field == UI_HF_MODE);
	CHECK(l.row[1].size == UI_HS_SMALL && l.row[1].color == UI_HC_TEXT && l.row[1].align == UI_HA_LEFT);

	// Longer rows (a later version's): stepped by the row size, the known fields read from the front
	uint8_t f[] = { 7, 2,
		UI_HOME_AREA_MAIN, UI_HF_RX_FREQ, UI_HS_LARGE, UI_HC_DIM, UI_HA_RIGHT, 0xAA, 0xBB,
		UI_HOME_AREA_IDLE, UI_HF_SQUELCH, UI_HS_XL, UI_HC_WARN, UI_HA_CENTER, 0xAA, 0xBB };
	CHECK(ui_home_layout_parse(f, sizeof f, &l) && l.n == 2);
	CHECK(l.row[0].field == UI_HF_RX_FREQ && l.row[0].size == UI_HS_LARGE && l.row[0].align == UI_HA_RIGHT);
	CHECK(l.row[1].field == UI_HF_SQUELCH && l.row[1].color == UI_HC_WARN);

	// At most 16 rows are kept
	uint8_t g[2 + 20 * 5];
	g[0] = 5;
	g[1] = 20;
	for (int i = 0; i < 20; i++) {
		uint8_t *r = g + 2 + 5 * i;
		r[0] = UI_HOME_AREA_MAIN; r[1] = UI_HF_SPACER; r[2] = r[3] = r[4] = 0;
	}
	CHECK(ui_home_layout_parse(g, sizeof g, &l) && l.n == UI_HOME_ROWS_MAX);
}

static void test_load(void)
{
	// Nothing in the area: the built-in layout, nothing changed from the start
	kv_colors_len = kv_layout_len = -1;
	CHECK(!ui_custom_load());
	CHECK(ui_home_layout() == NULL);

	// A layout arrives
	uint8_t l[] = { 5, 2, UI_HOME_AREA_MAIN, UI_HF_ZONE_NAME, 0, 0, 0, UI_HOME_AREA_IDLE, UI_HF_MODE, 2, 2, 1 };
	memcpy(kv_layout, l, sizeof l);
	kv_layout_len = sizeof l;
	CHECK(ui_custom_load());
	CHECK(ui_home_layout() != NULL && ui_home_layout()->n == 2);
	CHECK(ui_home_area_used(ui_home_layout(), UI_HOME_AREA_MAIN));
	CHECK(ui_home_area_used(ui_home_layout(), UI_HOME_AREA_IDLE));
	CHECK(!ui_custom_load());	// the same again: no change

	// Only idle rows: Main keeps the built-in lines
	uint8_t idle[] = { 5, 1, UI_HOME_AREA_IDLE, UI_HF_MODE, 2, 2, 1 };
	memcpy(kv_layout, idle, sizeof idle);
	kv_layout_len = sizeof idle;
	CHECK(ui_custom_load());
	CHECK(!ui_home_area_used(ui_home_layout(), UI_HOME_AREA_MAIN));

	// Colors arrive and apply over a base; removed, the base stays as it was
	kv_colors[0] = 0x34;
	kv_colors[1] = 0x12;
	kv_colors_len = 2;
	CHECK(ui_custom_load());
	ui_colors_t c;
	memset(&c, 0, sizeof c);
	ui_custom_colors_apply(&c);
	CHECK(c.bg == 0x1234 && c.fg == 0);
	kv_colors_len = -1;
	CHECK(ui_custom_load());
	memset(&c, 0, sizeof c);
	ui_custom_colors_apply(&c);
	CHECK(c.bg == 0);

	// A layout that reads as absent: the built-in one again
	kv_layout[0] = 3;
	CHECK(ui_custom_load());
	CHECK(ui_home_layout() == NULL);
}

int main(void)
{
	test_colors();
	test_layout();
	test_load();
	printf(fails ? "# FAILED (%d failures)\n" : "# PASSED (0 failures)\n", fails);
	return fails != 0;
}
