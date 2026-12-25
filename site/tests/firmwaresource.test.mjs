// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// The release a prebuilt firmware source installs (static/js/firmwaresource.js)
import test from "node:test";
import assert from "node:assert/strict";
import { pickPrebuilt, firmwareSource, releaseList } from "../static/js/firmwaresource.js";

const rel = (board, version, variant = "full", extra = {}) => ({ board, version, variant, git_time: 0, ...extra });

test("the newest release of the radio in the chosen variant", () => {
	const list = [rel("radioa", "v27.1"), rel("radioa", "v26.12"), rel("radiob", "v27.2"), rel("radioa", "v27.1b1")];
	assert.equal(pickPrebuilt(list, "radioa", "full").entry.version, "v27.1");
});

test("a radio with no release, and a variant no release has", () => {
	assert.deepEqual(pickPrebuilt([rel("radiob", "v27.1")], "radioa", "full"), { problem: "none", variants: [] });
	assert.deepEqual(pickPrebuilt([rel("radioa", "v26.12"), rel("radioa", "v27.1")], "radioa", "amateur"), { problem: "variant", variants: ["full"] });
	assert.equal(pickPrebuilt([rel("radioa", "v27.1")], "radioa", "custom").problem, "variant");
});

test("build options must match", () => {
	const list = [rel("radioc", "v27.1", "full", { build_options: { BAND: "uhf" } }), rel("radioc", "v27.1", "full", { build_options: { BAND: "vhf" } })];
	assert.deepEqual(pickPrebuilt(list, "radioc", "full", { BAND: "vhf" }).entry.build_options, { BAND: "vhf" });
	assert.equal(pickPrebuilt(list, "radioc", "full", { BAND: "dual" }).problem, "variant");
});

test("on the web site the source is the site's own releases", async () => {
	const s = await firmwareSource("../");
	assert.equal(s.id, "site");
	assert.equal(s.prebuilt, false);
	assert.equal(s.releases, "../data/releases.json");
});

test("the release list is oldest first, and a failed one throws", async (tc) => {
	tc.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ releases: [rel("radioa", "v27.10"), rel("radioa", "v27.2"), rel("radioa", "v26.12")] })));
	assert.deepEqual((await releaseList({ releases: "x" })).map((r) => r.version), ["v26.12", "v27.2", "v27.10"]);
	globalThis.fetch.mock.mockImplementation(async () => new Response("", { status: 502 }));
	await assert.rejects(releaseList({ releases: "x" }));
});
