// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// DM32-Eagle's custom colors and Home layout in the codeplug settings area (static/js/codeplug/custom.js,
// docs/spec/ui-custom.md). Run with site/tests/run.sh.

import { test } from "node:test";
import assert from "node:assert/strict";

import { CodeplugImage } from "../static/js/codeplug/image.js";
import { decode, encode, empty, validate } from "../static/js/codeplug/model.js";
import { decodeArea, getValue, setValue, putArea, KEY } from "../static/js/codeplug/kv.js";
import {
	KEY_COLORS, KEY_LAYOUT, COLORS, FIELDS, MAX_ROWS, PRESETS, rgb565, toHex, fromHex, contrast, lowContrast,
	decodeColors, encodeColors, decodeLayout, encodeLayout, builtInMain,
} from "../static/js/codeplug/custom.js";

const hex = (s) => Uint8Array.from(s.match(/../g).map((x) => parseInt(x, 16)));

test("the keys sit in DM32-Eagle's block, apart from every RadioFoundry key", () => {
	assert.equal(KEY_COLORS, 0x7E00);
	assert.equal(KEY_LAYOUT, 0x7E01);
	assert.ok(Object.values(KEY).every((k) => k < 0x7E00));
});

test("RGB565 as the radio's RGB565() macro packs it, and back to the shade the panel shows", () => {
	assert.equal(rgb565(255, 255, 255), 0xFFFF);
	assert.equal(rgb565(240, 168, 0), (240 & 0xF8) << 8 | (168 & 0xFC) << 3);
	assert.equal(toHex(0xFFFF), "#ffffff");
	assert.equal(toHex(0), "#000000");
	assert.equal(fromHex("#FF8800"), rgb565(255, 136, 0));
	assert.equal(fromHex("f80"), rgb565(255, 136, 0));
	assert.equal(fromHex("orange"), null);
	// a round trip through the panel's format is stable
	for (const c of PRESETS.navy) assert.equal(fromHex(toHex(c)), c);
});

test("colors: 13 little-endian values; a short record takes the dark theme's for the rest", () => {
	assert.equal(decodeColors(null), null);
	const all = PRESETS.light;
	const bytes = encodeColors(all);
	assert.equal(bytes.length, 2 * COLORS.length);
	assert.equal(bytes[0] | bytes[1] << 8, all[0]);
	assert.deepEqual(decodeColors(bytes), all);
	const short = decodeColors(bytes.subarray(0, 4));
	assert.deepEqual(short.slice(0, 2), all.slice(0, 2));
	assert.deepEqual(short.slice(2), PRESETS.dark.slice(2));
	// a later version's longer record: read from the front, its tail kept on a write
	const longer = Uint8Array.from([...bytes, 0x12, 0x34]);
	assert.deepEqual(decodeColors(longer), all);
	assert.deepEqual([...encodeColors(PRESETS.dark, longer).subarray(26)], [0x12, 0x34]);
});

test("the gallery's navy record (tests/host/uiSim.c) reads as 13 colors", () => {
	const c = decodeColors(hex("c600ffffb9952c2ae7f1ef3ee5fdcf3a790449015f7dffffffff"));
	assert.equal(c.length, 13);
	assert.equal(c[1], 0xFFFF);
});

test("layout: row size, count, then rows; the firmware test's record round-trips", () => {
	const v = hex("0509000100000000020000000003000000000800010000090001000004000000010a030201010f010001010e000101");
	const rows = decodeLayout(v);
	assert.equal(rows.length, 9);
	assert.deepEqual(rows[0], { area: 0, field: 1, size: 0, color: 0, align: 0 });
	assert.deepEqual(rows[6], { area: 1, field: 10, size: 3, color: 2, align: 1 });
	assert.deepEqual(encodeLayout(rows), v);
});

test("layout: a longer row is read from its front; a damaged record reads as absent", () => {
	assert.deepEqual(decodeLayout(Uint8Array.from([6, 1, 0, 6, 2, 1, 2, 99])), [{ area: 0, field: 6, size: 2, color: 1, align: 2 }]);
	assert.equal(decodeLayout(Uint8Array.from([5])), null);
	assert.equal(decodeLayout(Uint8Array.from([4, 1, 0, 6, 2, 1])), null);
	assert.equal(decodeLayout(Uint8Array.from([5, 2, 0, 6, 2, 1, 0])), null);
	// at most 16 rows are read
	const many = encodeLayout(Array.from({ length: 20 }, () => ({ area: 0, field: 0, size: 0, color: 0, align: 0 })));
	assert.equal(decodeLayout(many).length, MAX_ROWS);
});

test("contrast: the WCAG ratio, and the dark theme reads well", () => {
	assert.equal(Math.round(contrast(0, 0xFFFF)), 21);
	assert.equal(contrast(0x1234, 0x1234), 1);
	assert.deepEqual(lowContrast(PRESETS.dark), []);
	const grey = [...PRESETS.dark];
	grey[1] = rgb565(40, 40, 40);	// text near the black background
	assert.deepEqual(lowContrast(grey).map(([f, b]) => [f, b]).slice(0, 1), [["fg", "bg"]]);
});

test("the model: a blank codeplug has neither; set, saved, read back, removed", () => {
	const m = empty();
	assert.equal(m.general.uiColors, null);
	assert.equal(m.general.homeLayout, null);
	m.general = { ...m.general, uiColors: [...PRESETS.amber], homeLayout: [...builtInMain(), { area: 1, field: 8, size: 1, color: 3, align: 2 }] };
	const img = encode(m);
	const entries = decodeArea(img.bytes).entries;
	assert.equal(getValue(entries, KEY_COLORS).length, 26);
	assert.equal(getValue(entries, KEY_LAYOUT).length, 2 + 5 * 5);
	const back = decode(img);
	assert.deepEqual(back.general.uiColors, PRESETS.amber);
	assert.deepEqual(back.general.homeLayout, m.general.homeLayout);
	back.general = { ...back.general, uiColors: null, homeLayout: [] };
	const gone = decodeArea(encode(back).bytes).entries;
	assert.equal(getValue(gone, KEY_COLORS), null);
	assert.equal(getValue(gone, KEY_LAYOUT), null);
});

test("an unchanged codeplug's area is left byte for byte, with another tool's keys", () => {
	const img = CodeplugImage.blank();
	putArea(img.bytes, setValue(setValue([], 0x7EFF, [1, 2, 3]), KEY_LAYOUT, [5, 1, 9, 99, 0, 0, 0]));
	const before = img.bytes.slice();
	const m = decode(img);
	// an unknown area's row is kept as its numbers
	assert.deepEqual(m.general.homeLayout, [{ area: 9, field: 99, size: 0, color: 0, align: 0 }]);
	assert.deepEqual(encode(m).bytes, before);
	m.general = { ...m.general, uiColors: [...PRESETS.night] };
	const after = decodeArea(encode(m).bytes).entries;
	assert.deepEqual([...getValue(after, 0x7EFF)], [1, 2, 3]);
	assert.deepEqual([...getValue(after, KEY_LAYOUT)], [5, 1, 9, 99, 0, 0, 0]);
});

test("validate: low contrast and newer rows warn, values out of range are errors", () => {
	const m = empty();
	const codes = () => validate(m).filter((p) => p.table === "colors" || p.table === "layout").map((p) => [p.level, p.code]);
	m.general = { ...m.general, uiColors: [...PRESETS.dark], homeLayout: builtInMain() };
	assert.deepEqual(codes(), []);
	const low = [...PRESETS.dark];
	low[2] = rgb565(16, 16, 16);	// dim text near black
	m.general = { ...m.general, uiColors: low, homeLayout: [{ area: 0, field: FIELDS.length, size: 0, color: 0, align: 0 }] };
	assert.deepEqual(codes(), [["warning", "low_contrast"], ["warning", "layout_unknown"]]);
	m.general = { ...m.general, uiColors: [1, 2], homeLayout: Array.from({ length: 17 }, () => builtInMain()[0]) };
	assert.deepEqual(codes(), [["error", "colors_invalid"], ["error", "layout_invalid"]]);
});
