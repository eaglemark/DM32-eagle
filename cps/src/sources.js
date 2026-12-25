// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// The firmware sources the Firmware menu offers, and their release lists in the web site's releases.json form
// (site/rfoundrysite/build.py release_list), which the editor's update offer and the flasher read
// (site/static/js/firmwaresource.js).
//
//   DM32-Eagle     this fork's GitHub releases: each release's manifests (tools/release.py) list its images, which
//                  the flasher installs as they are (prebuilt). Images come through /cps/asset/<tag>/<file>
//   RadioFoundry   the RadioFoundry web site's release list, and its own flasher there (main.js pageUrl). Not this
//                  repository's flasher: its feature list and codec data are the fork's, and RadioFoundry's move on
"use strict";

const GITHUB_REPO = "eaglemark/DM32-Eagle";
const RF_SITE = "https://radiofoundry.org/";

const SOURCES = {
	"dm32-eagle": { id: "dm32-eagle", name: "DM32-Eagle", prebuilt: true },
	radiofoundry: { id: "radiofoundry", name: "RadioFoundry", prebuilt: false },
};
const DEFAULT_SOURCE = "dm32-eagle";

// A release tag (tools/release_version.py names, with room for others) and a release file name (tools/release.py)
const TAG_RE = /^v[0-9][0-9A-Za-z.+-]{0,31}$/;
const PRE_RE = /b[0-9]+$/;	// vYY.M[.N]bN
const FILE_RE = /^rfoundry-[A-Za-z0-9_.-]{1,96}\.(bin|json)$/;

// The release list of the DM32-Eagle GitHub releases. releases: the GitHub API's list; manifests: each manifest
// asset's download URL to its parsed JSON (missing or null: not fetched or not readable). Drafts, manifests without
// their image in the same release and manifests that don't parse are left out, and so is a pre-release for a radio that
// has a final release: the editor's offer and the flasher then agree on what is newest
function releasesFromGitHub(releases, manifests) {
	const out = [];
	for (const rel of releases || []) {
		if (rel.draft || !TAG_RE.test(rel.tag_name || "")) continue;
		const names = new Set((rel.assets || []).map((a) => a.name));
		for (const a of rel.assets || []) {
			if (!FILE_RE.test(a.name) || !a.name.endsWith(".json")) continue;
			const m = manifests[a.browser_download_url];
			const file = m?.image?.file;
			if (!m || typeof m.board !== "string" || typeof file !== "string" || !FILE_RE.test(file) || !names.has(file)) continue;
			out.push({
				board: m.board, variant: m.variant || "full", version: m.version || rel.tag_name, git: m.git || null,
				git_time: Number(m.git_time) || 0, features: m.features || "", off: m.off ?? null,
				build_options: m.build_options || {},
				image: `/cps/asset/${rel.tag_name}/${file}`, manifest: `/cps/asset/${rel.tag_name}/${a.name}`,
				size: m.image.size, sha256: m.image.sha256,
			});
		}
	}
	const final = new Set(out.filter((r) => !PRE_RE.test(r.version)).map((r) => r.board));
	return out.filter((r) => !PRE_RE.test(r.version) || !final.has(r.board));
}

// The manifest assets releasesFromGitHub reads, by download URL
function manifestUrls(releases) {
	return (releases || []).filter((r) => !r.draft && TAG_RE.test(r.tag_name || ""))
		.flatMap((r) => (r.assets || []).filter((a) => FILE_RE.test(a.name) && a.name.endsWith(".json")).map((a) => a.browser_download_url));
}

// The RadioFoundry site's list, its image and manifest paths made whole (they are relative to the site)
function releasesFromSite(list) {
	return (list?.releases || []).map((r) => ({ ...r,
		image: r.image ? new URL(r.image, RF_SITE).href : r.image,
		manifest: r.manifest ? new URL(r.manifest, RF_SITE).href : r.manifest }));
}

// Where /cps/asset/<tag>/<file> downloads from, or null for a path that isn't a release file
function assetUrl(tag, file) {
	return TAG_RE.test(tag) && FILE_RE.test(file) ? `https://github.com/${GITHUB_REPO}/releases/download/${tag}/${file}` : null;
}

module.exports = { SOURCES, DEFAULT_SOURCE, GITHUB_REPO, RF_SITE, releasesFromGitHub, manifestUrls, releasesFromSite, assetUrl };
