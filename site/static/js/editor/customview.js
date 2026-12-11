// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// The Codeplug Editor's Colors and Home Layout tabs (docs/spec/ui-custom.md): the Custom theme's colors and Home's
// rows, kept in the codeplug settings area (codeplug/custom.js), with a preview of Home drawn from both.

import {
	COLORS, AREAS, FIELDS, SIZES, ROW_COLORS, ALIGNS, MAX_ROWS, PRESETS, BUILT_IN_LINE,
	toHex, fromHex, lowContrast, builtInMain,
} from "../codeplug/custom.js";

const put = (api, key, value) => api.change(api.t("editor.undo.edit"), () => (api.model.general = { ...api.model.general, [key]: value }));

// --- The preview ---

// What each field shows on the preview: an example channel (3.2)
const SAMPLE = {
	spacer: "", zoneName: "Local", channelName: "Repeater 1", channelNumber: "3", rxFreq: "439.5000 MHz",
	txFreq: "434.5000 MHz", mode: "DMR", power: "High", battery: "85%", batteryVolts: "7.92 V",
	lastActivity: "Last activity 2 min", squelch: "SQ 3",
};

// The preview's text sizes in CSS pixels, at the panel's 240 pixels across
const PX = { small: 13, medium: 17, large: 24, xl: 32 };

// Home as the radio draws it with colors (RGB565 numbers, or null for the dark theme) and rows (or null for the
// built-in layout). It is a sketch: the radio's fonts and spacing differ
export function homePreview(t, colors, rows) {
	const c = Object.fromEntries(COLORS.map((k, i) => [k, toHex((colors ?? PRESETS.dark)[i])]));
	const rowColor = { text: c.fg, dim: c.dim, highlight: c.dim, rx: c.rx, tx: c.tx, warn: c.warn, priv: c.priv };
	const line = (size, color, align, ...kids) => h0("div", { class: "hp-row", style: `font-size:${PX[size]}px;color:${color};text-align:${align}` }, ...kids);
	const split = (size, color, left, right) => h0("div", { class: "hp-row hp-split", style: `font-size:${PX[size]}px;color:${color}` },
		h0("span", {}, left), h0("span", {}, right));
	const builtIn = {
		zoneLine: () => split("small", c.dim, "Local", "3/16"),
		channelLine: () => line("large", c.fg, "left", h0("span", { style: `color:${c.dim}` }, "3 "), "Repeater 1"),
		talkLine: () => line("medium", c.fg, "left", "TG 91 Worldwide"),
		detailsLine: () => line("small", c.dim, "left", "TS1  CC1  High"),
	};
	const draw = (r) => {
		const name = FIELDS[r.field];
		if (name === undefined) return null;	// an unknown field: the radio skips the row
		if (BUILT_IN_LINE(r.field)) return builtIn[name]();
		const size = SIZES[r.size] ?? "small";
		return line(size, rowColor[ROW_COLORS[r.color]] ?? c.fg, ALIGNS[r.align] ?? "left", SAMPLE[name] || " ");
	};
	const main = (rows ?? []).filter((r) => r.area === 0);
	const idle = (rows ?? []).filter((r) => r.area === 1);
	return h0("div", { class: "home-preview", style: `background:${c.bg};color:${c.fg}`, role: "img", "aria-label": t("editor.custom.preview") },
		h0("div", { class: "hp-strip", style: `border-bottom:1px solid ${c.line}` },
			h0("span", {}, "12:30"), h0("span", { style: `color:${c.dim}` }, "DMR"), h0("span", {}, "85%")),
		h0("div", { class: "hp-main" }, ...(main.length ? main.map(draw) : Object.values(builtIn).map((f) => f()))),
		h0("div", { class: "hp-sep", style: `background:${c.line}` }),
		h0("div", { class: "hp-activity" },
			h0("span", { class: "hp-pill", style: `background:${c.idle};color:${c.idleFg}` }, "IDLE"),
			...(idle.length ? idle.map(draw) : [line("small", c.dim, "left", "Last activity 2 min")])),
		h0("div", { class: "hp-calls" },
			h0("span", { class: "hp-pill", style: `background:${c.rx};color:#000` }, "RX"),
			h0("span", { class: "hp-pill", style: `background:${c.tx};color:${c.pillFg}` }, "TX"),
			h0("span", { class: "hp-pill", style: `background:${c.priv};color:${c.bg}` }, "ENC"),
			h0("span", { style: `color:${c.warn}` }, "MON")),
		h0("div", { class: "hp-focus", style: `background:${c.focus};color:${c.fg}` }, t("editor.custom.preview_focus")),
		h0("div", { class: "hp-hint", style: `background:${c.hintBg};color:${c.dim}` }, h0("span", {}, "Menu"), h0("span", {}, "Contacts")));
}

// h without the api, so the preview can be drawn on its own
function h0(tag, attrs, ...children) {
	const el = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k === "class" ? "class" : k, v);
	for (const x of children.flat()) if (x != null && x !== false) el.append(x instanceof Node ? x : String(x));
	return el;
}

// --- Colors ---

export function colorsTab(api) {
	const { t, h, button, model } = api;
	const colors = model.general.uiColors ?? null;
	const intro = h("p", { class: "small muted" }, t("editor.colors.intro"));
	const preview = homePreview(t, colors, model.general.homeLayout ?? null);
	if (!colors) {
		return h("div", { class: "custom-tab" },
			h("div", { class: "custom-form" }, intro,
				h("p", {}, t("editor.colors.none")),
				h("div", { class: "ed-actions" }, button(t("editor.colors.start"), () => put(api, "uiColors", [...PRESETS.dark]), { primary: true }))),
			h("div", { class: "custom-side" }, preview));
	}
	const presets = h("select", { id: "colors-preset", "aria-label": t("editor.colors.preset") },
		...Object.keys(PRESETS).map((k) => h("option", { value: k }, t(`editor.colors.preset.${k}`))));
	const rows = COLORS.map((k, i) => {
		const id = `col-${k}`;
		const picker = h("input", { type: "color", id, value: toHex(colors[i]) });
		const hex = h("input", { type: "text", value: toHex(colors[i]), maxlength: 7, size: 8, spellcheck: "false", "aria-label": t(`editor.colors.name.${k}`) });
		const err = h("span", { class: "small ed-err" });
		const set = (v) => {
			const n = fromHex(v);
			if (n === null) {
				err.textContent = t("editor.colors.bad_hex");
				return;
			}
			if (n === colors[i]) return;
			const next = [...colors];
			next[i] = n;
			put(api, "uiColors", next);
		};
		// a drag shows on the preview at once and is kept when the picker closes, as one undo step
		picker.addEventListener("input", () => {
			hex.value = picker.value;
			const next = [...colors];
			next[i] = fromHex(picker.value);
			side.replaceChildren(homePreview(t, next, model.general.homeLayout ?? null));
		});
		picker.addEventListener("change", () => set(picker.value));
		hex.addEventListener("change", () => set(hex.value));
		return h("div", { class: "form-row color-row" }, h("label", { for: id }, t(`editor.colors.name.${k}`)), picker, hex,
			h("span", { class: "small muted" }, t(`editor.colors.help.${k}`)), err);
	});
	const low = lowContrast(colors);
	const warn = low.length ? h("div", { class: "notice" },
		h("p", {}, t("editor.colors.contrast_intro")),
		h("ul", {}, ...low.map(([f, b, r]) => h("li", {}, t("editor.colors.contrast_pair",
			{ text: t(`editor.colors.name.${f}`), bg: t(`editor.colors.name.${b}`), ratio: r.toFixed(1) }))))) : null;
	const side = h("div", { class: "custom-side" }, preview);
	return h("div", { class: "custom-tab" },
		h("div", { class: "custom-form" }, intro,
			h("div", { class: "ed-actions" },
				h("label", { for: "colors-preset" }, t("editor.colors.preset")), presets,
				button(t("editor.colors.apply"), () => put(api, "uiColors", [...PRESETS[presets.value]])),
				button(t("editor.colors.remove"), () => put(api, "uiColors", null), { quiet: true })),
			warn, ...rows),
		side);
}

// --- Home layout ---

export function layoutTab(api) {
	const { t, h, button, model } = api;
	const rows = model.general.homeLayout ?? [];
	const full = rows.length >= MAX_ROWS;
	const save = (next) => put(api, "homeLayout", next.length ? next : null);
	const select = (label, names, prefix, value, onchange) => {
		const sel = h("select", { "aria-label": label },
			...names.map((n, i) => h("option", { value: String(i) }, t(`${prefix}.${n}`))));
		if (value >= names.length) sel.append(h("option", { value: String(value) }, t("editor.layout.unknown", { n: value })));
		sel.value = String(value);
		sel.addEventListener("change", () => onchange(Number(sel.value)));
		return sel;
	};
	const area = (a) => {
		const mine = rows.map((r, i) => [r, i]).filter(([r]) => r.area === a);
		const edit = (i, k, v) => save(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
		// moves a row past the area's next (or previous) one, keeping the other area's rows where they are
		const move = (n, d) => {
			const next = [...rows];
			const [i, j] = [mine[n][1], mine[n + d][1]];
			[next[i], next[j]] = [next[j], next[i]];
			save(next);
		};
		const add = () => save([...rows, { area: a, field: a === 0 ? 6 : 8, size: a === 0 ? 2 : 0, color: 0, align: 0 }]);
		const body = mine.map(([r, i], n) => {
			const fixed = BUILT_IN_LINE(r.field);
			return h("tr", {},
				h("td", {}, select(t("editor.layout.field"), FIELDS, "editor.layout.f", r.field, (v) => edit(i, "field", v))),
				h("td", {}, fixed ? h("span", { class: "small muted" }, t("editor.layout.built_in_style"))
					: select(t("editor.layout.size"), SIZES, "editor.layout.s", r.size, (v) => edit(i, "size", v))),
				h("td", {}, fixed ? null : select(t("editor.layout.color"), ROW_COLORS, "editor.layout.c", r.color, (v) => edit(i, "color", v))),
				h("td", {}, fixed ? null : select(t("editor.layout.align"), ALIGNS, "editor.layout.a", r.align, (v) => edit(i, "align", v))),
				h("td", { class: "ed-row-actions" },
					button("↑", () => move(n, -1), { quiet: true, disabled: n === 0 }),
					button("↓", () => move(n, 1), { quiet: true, disabled: n === mine.length - 1 }),
					button(t("editor.layout.remove"), () => save(rows.filter((_, j) => j !== i)), { quiet: true })));
		});
		// the row buttons' names for screen readers
		for (const tr of body) {
			const b = tr.querySelectorAll("button");
			b[0]?.setAttribute("aria-label", t("editor.layout.up"));
			b[1]?.setAttribute("aria-label", t("editor.layout.down"));
		}
		return h("section", { class: "layout-area" },
			h("h3", {}, t(`editor.layout.area.${AREAS[a]}`)),
			h("p", { class: "small muted" }, t(`editor.layout.area_help.${AREAS[a]}`)),
			mine.length ? h("table", { class: "data layout-rows" },
				h("thead", {}, h("tr", {}, ...["field", "size", "color", "align"].map((k) => h("th", {}, t(`editor.layout.${k}`))), h("th", {}))),
				h("tbody", {}, ...body)) : h("p", {}, t("editor.layout.built_in")),
			h("div", { class: "ed-actions" },
				button(t("editor.layout.add"), add, { disabled: full }),
				a === 0 && !mine.length ? button(t("editor.layout.from_built_in"), () => save([...builtInMain(), ...rows]), { disabled: rows.length + 4 > MAX_ROWS }) : null));
	};
	return h("div", { class: "custom-tab" },
		h("div", { class: "custom-form" },
			h("p", { class: "small muted" }, t("editor.layout.intro", { max: MAX_ROWS })),
			full ? h("p", { class: "small" }, t("editor.layout.full", { max: MAX_ROWS })) : null,
			area(0), area(1),
			rows.length ? h("div", { class: "ed-actions" }, button(t("editor.layout.reset"), () => save([]), { quiet: true })) : null),
		h("div", { class: "custom-side" }, homePreview(t, model.general.uiColors ?? null, rows)));
}
