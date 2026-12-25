// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// Where firmware releases and images come from. On the web site: the site's own releases (data/releases.json) and the
// build service, unchanged. In the DM32-Eagle CPS (pages served from app://cps): the source picked in the app's
// Firmware menu (cps/src/main.js), either DM32-Eagle (the
// fork's GitHub releases, prebuilt images only) or RadioFoundry (its release list; the app then opens RadioFoundry's own
// flasher on its web site, so this repository's flasher only ever installs DM32-Eagle there).
//
//   firmwareSource(root)          {id, name, prebuilt, releases: url}
//   releaseList(source)           the source's releases, releases.json's entries, oldest first; throws when it can't be had
//   pickPrebuilt(releases, board, variant, options)   the release entry a prebuilt source installs, or a reason it can't

import { releaseKey } from "./flasher/version.js";

const CPS = typeof location !== "undefined" && location.protocol === "app:";

export const SITE_SOURCE = { id: "site", name: "RadioFoundry", prebuilt: false };

// The source in use now: asked for each time, so a change in the app's menu holds from the next release check or build
export async function firmwareSource(root) {
	if (!CPS) return { ...SITE_SOURCE, releases: `${root}data/releases.json` };
	try {
		const s = await (await fetch("/cps/firmware-source.json", { cache: "no-store" })).json();
		if (s && typeof s.id === "string") return { id: s.id, name: String(s.name || s.id), prebuilt: !!s.prebuilt, releases: `/cps/releases/${s.id}.json` };
	} catch { /* an app without the route: the site's own data */ }
	return { ...SITE_SOURCE, releases: `${root}data/releases.json` };
}

export async function releaseList(source) {
	const r = await fetch(source.releases, { cache: "no-store" });
	if (!r.ok) throw new Error(`HTTP ${r.status}`);
	return ((await r.json()).releases || []).sort(older);
}

// Oldest first: by release name, else by commit time
function older(a, b) {
	const ka = releaseKey(a.version), kb = releaseKey(b.version);
	if (ka && kb) for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
	return (a.git_time || 0) - (b.git_time || 0);
}

// What a prebuilt source installs for a radio: the newest release that has the board's image of that variant and build
// options. {entry} or {problem: "none" | "variant", variants}: none, no release has the board; variant, the releases
// have other variants (variants: those of the newest release with the board)
export function pickPrebuilt(releases, board, variant, options = {}) {
	const mine = (releases || []).filter((r) => r.board === board).sort(older);
	if (!mine.length) return { problem: "none", variants: [] };
	const fits = (r) => (r.variant || "full") === variant
		&& Object.entries(options).every(([k, v]) => (r.build_options || {})[k] === v);
	const entry = mine.filter(fits).at(-1);
	if (entry) return { entry };
	const newest = mine.at(-1).version;
	return { problem: "variant", variants: [...new Set(mine.filter((r) => r.version === newest).map((r) => r.variant || "full"))] };
}
