// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// DM32-Eagle's custom colors and Home layout (docs/spec/ui-custom.md): two records of the codeplug settings area,
// decoded into plain values and encoded back. uiColors is 13 RGB565 numbers, homeLayout a list of rows
// {area, field, size, color, align}; null is an absent key (the radio's built-in colors or layout).

import { getValue, setValue, deleteValue, decodeArea, dedupe, putArea } from "./kv.js";

export const KEY_COLORS = 0x7E00;
export const KEY_LAYOUT = 0x7E01;

// The record's colors in order (2)
export const COLORS = ["bg", "fg", "dim", "line", "tx", "rx", "warn", "idle", "focus", "hintBg", "priv", "pillFg", "idleFg"];
export const COLORS_LEN = 2 * COLORS.length;

export const AREAS = ["main", "idle"];
export const FIELDS = ["spacer", "zoneLine", "channelLine", "talkLine", "detailsLine", "zoneName", "channelName",
	"channelNumber", "rxFreq", "txFreq", "mode", "power", "battery", "batteryVolts", "lastActivity", "squelch"];
// fields 1 to 4: the built-in lines, with their own fonts and colors (3.2)
export const BUILT_IN_LINE = (field) => field >= 1 && field <= 4;
export const SIZES = ["small", "medium", "large", "xl"];
export const ROW_COLORS = ["text", "dim", "highlight", "rx", "tx", "warn", "priv"];
export const ALIGNS = ["left", "center", "right"];
export const ROW_SIZE = 5;
export const MAX_ROWS = 16;

// The panel's color format: 5 bits red, 6 green, 5 blue
export function rgb565(r, g, b) {
	return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3);
}

// RGB565 as 8-bit channels, the low bits filled from the high ones as the panel shows them
export function channels(c) {
	const r = (c >> 11) & 0x1F, g = (c >> 5) & 0x3F, b = c & 0x1F;
	return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

export function toHex(c) {
	return "#" + channels(c).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// "#rrggbb" (or "rrggbb", "#rgb") as RGB565; null when it isn't a color
export function fromHex(s) {
	let m = /^#?([0-9a-f]{6})$/i.exec(s.trim());
	if (!m) {
		const s3 = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s.trim());
		if (!s3) return null;
		m = [null, s3[1] + s3[1] + s3[2] + s3[2] + s3[3] + s3[3]];
	}
	const n = parseInt(m[1], 16);
	return rgb565(n >> 16, (n >> 8) & 0xFF, n & 0xFF);
}

// WCAG relative luminance and contrast ratio, of the colors as the panel shows them
function luminance(c) {
	const [r, g, b] = channels(c).map((x) => {
		const v = x / 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
	const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

export const MIN_CONTRAST = 3;

// The pairs a user reads: text on its background (2: "warns when text is hard to read")
export const READ_PAIRS = [["fg", "bg"], ["dim", "bg"], ["tx", "bg"], ["rx", "bg"], ["warn", "bg"], ["priv", "bg"],
	["idleFg", "idle"], ["fg", "focus"], ["fg", "hintBg"]];

// The pairs of colors below MIN_CONTRAST: [[text, background, ratio]]
export function lowContrast(colors) {
	const at = Object.fromEntries(COLORS.map((k, i) => [k, colors[i]]));
	return READ_PAIRS.map(([f, b]) => [f, b, contrast(at[f], at[b])]).filter(([, , r]) => r < MIN_CONTRAST);
}

const preset = (o) => COLORS.map((k) => rgb565(...o[k]));
const W = [255, 255, 255], K = [0, 0, 0];

// The radio's own themes (core/ui/ui_screens.c ui_theme_set), and two more to start from. Dark is what a short
// record's missing colors read as. The RX and NO TX labels' word is always black, so no color sets it
export const PRESETS = {
	dark: preset({ bg: K, fg: W, dim: [168, 168, 168], line: [72, 72, 72], tx: [224, 32, 32], rx: [40, 184, 72],
		warn: [240, 168, 0], idle: [96, 96, 96], focus: [32, 96, 200], hintBg: [32, 32, 32], priv: [64, 140, 255], pillFg: W, idleFg: W }),
	light: preset({ bg: W, fg: K, dim: [88, 88, 88], line: [176, 176, 176], tx: [200, 0, 0], rx: [0, 136, 40],
		warn: [176, 96, 0], idle: [128, 128, 128], focus: [64, 128, 232], hintBg: [224, 224, 224], priv: [0, 72, 200], pillFg: W, idleFg: W }),
	highContrast: preset({ bg: K, fg: W, dim: W, line: W, tx: [255, 0, 0], rx: [0, 255, 0], warn: [255, 255, 0],
		idle: W, focus: [0, 0, 255], hintBg: K, priv: [0, 255, 255], pillFg: W, idleFg: K }),
	// Night as Custom draws it: selected text is the text color, so the selection is a dark red rather than the
	// brightest; the dim reds a step brighter to read at 3:1
	night: preset({ bg: K, fg: [255, 0, 0], dim: [184, 0, 0], line: [112, 0, 0], tx: [255, 0, 0], rx: [184, 0, 0],
		warn: [255, 0, 0], idle: [56, 0, 0], focus: [88, 0, 0], hintBg: [56, 0, 0], priv: [184, 0, 0], pillFg: K, idleFg: [255, 0, 0] }),
	navy: preset({ bg: [0, 24, 48], fg: W, dim: [176, 184, 200], line: [40, 64, 88], tx: [232, 56, 56], rx: [56, 200, 120],
		warn: [255, 184, 40], idle: [56, 80, 104], focus: [32, 136, 200], hintBg: [8, 40, 72], priv: [120, 176, 255], pillFg: W, idleFg: W }),
	amber: preset({ bg: [16, 8, 0], fg: [255, 176, 0], dim: [184, 120, 0], line: [88, 56, 0], tx: [255, 72, 32], rx: [176, 216, 0],
		warn: [255, 224, 96], idle: [96, 64, 0], focus: [144, 88, 0], hintBg: [48, 28, 0], priv: [255, 208, 128], pillFg: K, idleFg: [255, 176, 0] }),
};

// The colors record's value, or null when absent. A short record gives the dark theme's color for each missing one
export function decodeColors(v) {
	if (v == null) return null;
	return COLORS.map((_, i) => (2 * i + 1 < v.length ? v[2 * i] | (v[2 * i + 1] << 8) : PRESETS.dark[i]));
}

// The bytes of colors; old is the record as stored, whose bytes past ours (a later version's) are kept
export function encodeColors(colors, old = null) {
	const out = new Uint8Array(Math.max(COLORS_LEN, old ? old.length : 0));
	if (old) out.set(old);
	colors.forEach((c, i) => {
		out[2 * i] = c & 0xFF;
		out[2 * i + 1] = (c >> 8) & 0xFF;
	});
	return out;
}

// The layout record's rows, or null when absent or unreadable (3: "reads as absent"). Rows with an area or field
// this editor doesn't know are kept, as their numbers
export function decodeLayout(v) {
	if (v == null || v.length < 2 || v[0] < ROW_SIZE) return null;
	const size = v[0], n = Math.min(v[1], MAX_ROWS);
	if (2 + n * size > v.length) return null;
	const rows = [];
	for (let i = 0; i < n; i++) {
		const o = 2 + i * size;
		rows.push({ area: v[o], field: v[o + 1], size: v[o + 2], color: v[o + 3], align: v[o + 4] });
	}
	return rows;
}

export function encodeLayout(rows) {
	const out = new Uint8Array(2 + rows.length * ROW_SIZE);
	out[0] = ROW_SIZE;
	out[1] = rows.length;
	rows.forEach((r, i) => out.set([r.area, r.field, r.size, r.color, r.align], 2 + i * ROW_SIZE));
	return out;
}

export const sameColors = (a, b) => a === b || (a != null && b != null && a.length === b.length && a.every((x, i) => x === b[i]));
export const sameLayout = (a, b) => a === b || (a != null && b != null && a.length === b.length
	&& a.every((r, i) => ["area", "field", "size", "color", "align"].every((k) => r[k] === b[i][k])));

// Whether a value is one the records can hold
export function colorsValid(c) {
	return Array.isArray(c) && c.length === COLORS.length && c.every((x) => Number.isInteger(x) && x >= 0 && x <= 0xFFFF);
}

export function layoutValid(rows) {
	return Array.isArray(rows) && rows.length <= MAX_ROWS
		&& rows.every((r) => ["area", "field", "size", "color", "align"].every((k) => Number.isInteger(r[k]) && r[k] >= 0 && r[k] <= 255));
}

// Both values from an area's entries
export function getCustom(entries) {
	return { uiColors: decodeColors(getValue(entries, KEY_COLORS)), homeLayout: decodeLayout(getValue(entries, KEY_LAYOUT)) };
}

// Write the values that changed from was onto an image's area. A value not valid is left as stored (validate()'s
// error). False when the area is a newer version's and nothing could be written
export function putCustom(bytes, s, was) {
	const colors = s.uiColors ?? null, layout = s.homeLayout ?? null;
	const doColors = !sameColors(was.uiColors, colors) && (colors === null || colorsValid(colors));
	const doLayout = !sameLayout(was.homeLayout, layout) && (layout === null || layoutValid(layout));
	if (!doColors && !doLayout) return true;
	const area = decodeArea(bytes);
	if (area.state === "newer") return false;
	let entries = dedupe(area.entries);
	if (doColors) {
		entries = colors === null ? deleteValue(entries, KEY_COLORS)
			: setValue(entries, KEY_COLORS, encodeColors(colors, getValue(entries, KEY_COLORS)));
	}
	if (doLayout) {
		// an area with no rows keeps its built-in content, as an absent record does: write it absent
		entries = layout === null || !layout.length ? deleteValue(entries, KEY_LAYOUT) : setValue(entries, KEY_LAYOUT, encodeLayout(layout));
	}
	return putArea(bytes, entries);
}

// The built-in Main area as rows, to start a layout from: the four lines Home draws
export function builtInMain() {
	return [1, 2, 3, 4].map((field) => ({ area: 0, field, size: 0, color: 0, align: 0 }));
}
