// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const sources = require("../src/sources");

const url = (tag, name) => `https://github.com/eaglemark/DM32-Eagle/releases/download/${tag}/${name}`;
const asset = (tag, name) => ({ name, browser_download_url: url(tag, name) });
const manifest = (board, version, extra = {}) => ({
	format: "rfoundry-release/1", board, variant: "full", version, git: "abc1234", git_time: 1790000000,
	features: "DMR,FM", off: "P25", image: { file: `rfoundry-${board}-${version}.bin`, size: 1000, sha256: "00" }, ...extra,
});

test("each GitHub release manifest becomes a release entry with app paths", () => {
	const rels = [{ tag_name: "v26.12", draft: false, prerelease: false,
		assets: [asset("v26.12", "rfoundry-radioa-v26.12.bin"), asset("v26.12", "rfoundry-radioa-v26.12.json"), asset("v26.12", "SHA256SUMS")] }];
	assert.deepStrictEqual(sources.manifestUrls(rels), [url("v26.12", "rfoundry-radioa-v26.12.json")]);
	const list = sources.releasesFromGitHub(rels, { [url("v26.12", "rfoundry-radioa-v26.12.json")]: manifest("radioa", "v26.12") });
	assert.deepStrictEqual(list, [{
		board: "radioa", variant: "full", version: "v26.12", git: "abc1234", git_time: 1790000000, features: "DMR,FM", off: "P25",
		build_options: {}, image: "/cps/asset/v26.12/rfoundry-radioa-v26.12.bin", manifest: "/cps/asset/v26.12/rfoundry-radioa-v26.12.json",
		size: 1000, sha256: "00",
	}]);
});

test("drafts, missing images and unreadable manifests are left out", () => {
	const rels = [
		{ tag_name: "v26.12", draft: true, assets: [asset("v26.12", "rfoundry-radioa-v26.12.bin"), asset("v26.12", "rfoundry-radioa-v26.12.json")] },
		{ tag_name: "v27.1", draft: false, assets: [asset("v27.1", "rfoundry-radioa-v27.1.json")] },
		{ tag_name: "v27.2", draft: false, assets: [asset("v27.2", "rfoundry-radioa-v27.2.bin"), asset("v27.2", "rfoundry-radioa-v27.2.json")] },
	];
	assert.deepStrictEqual(sources.manifestUrls(rels), [url("v27.1", "rfoundry-radioa-v27.1.json"), url("v27.2", "rfoundry-radioa-v27.2.json")]);
	const list = sources.releasesFromGitHub(rels, {
		[url("v26.12", "rfoundry-radioa-v26.12.json")]: manifest("radioa", "v26.12"),
		[url("v27.1", "rfoundry-radioa-v27.1.json")]: manifest("radioa", "v27.1"),
		[url("v27.2", "rfoundry-radioa-v27.2.json")]: null,
	});
	assert.deepStrictEqual(list, []);
});

test("an image file the manifest names outside the release's files is refused", () => {
	const rels = [{ tag_name: "v26.12", draft: false, assets: [asset("v26.12", "rfoundry-radioa-v26.12.json"), asset("v26.12", "rfoundry-radioa-v26.12.bin")] }];
	const bad = manifest("radioa", "v26.12", { image: { file: "../../etc/passwd", size: 1, sha256: "00" } });
	assert.deepStrictEqual(sources.releasesFromGitHub(rels, { [url("v26.12", "rfoundry-radioa-v26.12.json")]: bad }), []);
});

test("asset paths reach only release files of the fork", () => {
	assert.strictEqual(sources.assetUrl("v26.12", "rfoundry-radioa-v26.12.bin"), url("v26.12", "rfoundry-radioa-v26.12.bin"));
	assert.strictEqual(sources.assetUrl("v26.12", "SHA256SUMS"), null);
	assert.strictEqual(sources.assetUrl("..", "rfoundry-radioa-v26.12.bin"), null);
	assert.strictEqual(sources.assetUrl("v26.12", "rfoundry-radioa.exe"), null);
});

test("the RadioFoundry site's paths are made whole", () => {
	const list = sources.releasesFromSite({ releases: [{ board: "radioa", version: "v27.1", image: "firmware/radioa/a.bin", manifest: "firmware/radioa/a.json" }] });
	assert.strictEqual(list[0].image, "https://radiofoundry.org/firmware/radioa/a.bin");
	assert.strictEqual(list[0].manifest, "https://radiofoundry.org/firmware/radioa/a.json");
});

test("every source has a name, and the default is DM32-Eagle", () => {
	assert.strictEqual(sources.SOURCES[sources.DEFAULT_SOURCE].name, "DM32-Eagle");
	assert.ok(sources.SOURCES[sources.DEFAULT_SOURCE].prebuilt);
	assert.ok(!sources.SOURCES.radiofoundry.prebuilt);
});

test("a pre-release is left out once the radio has a final release", () => {
	const rels = ["v27.1b1", "v26.12"].map((tag) => ({ tag_name: tag, draft: false,
		assets: [asset(tag, `rfoundry-radioa-${tag}.bin`), asset(tag, `rfoundry-radioa-${tag}.json`)] }));
	const manifests = Object.fromEntries(["v27.1b1", "v26.12"].map((tag) => [url(tag, `rfoundry-radioa-${tag}.json`), manifest("radioa", tag)]));
	assert.deepStrictEqual(sources.releasesFromGitHub(rels, manifests).map((r) => r.version), ["v26.12"]);
	assert.deepStrictEqual(sources.releasesFromGitHub(rels.slice(0, 1), manifests).map((r) => r.version), ["v27.1b1"]);
});
