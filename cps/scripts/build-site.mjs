// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// Builds the repository's site (site/build.py) and copies the part the app needs into cps/app-site/: the codeplug
// editor's and the flasher's pages, static/ (scripts, styles, fonts) and data/ (radios.json, flash-boards.json, the
// stubs). The rest of the site (docs, radio pages, screenshots) stays out of the app; its links open in the user's
// browser (src/main.js).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const cps = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(cps, "..");
const full = join(repo, "build", "cps-site");
const out = join(cps, "app-site");

const python = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");
execFileSync(python, [join(repo, "site", "build.py"), "--out", full,
	"--repo-url", process.env.RFOUNDRY_REPO_URL || "https://github.com/eaglemark/DM32-Eagle"], { stdio: "inherit" });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const PAGES = ["codeplug", "flash"];
for (const dir of [...PAGES, "static", "data"])
	cpSync(join(full, dir), join(out, dir), { recursive: true });
// the pages in each language the site is translated into (es/codeplug, it/flash, ...)
const langs = JSON.parse(readFileSync(join(repo, "site", "i18n", "languages.json"), "utf8"));
for (const { code: lang } of langs.languages)
	for (const page of PAGES) {
		const src = join(full, lang, page);
		if (existsSync(src)) cpSync(src, join(out, lang, page), { recursive: true });
	}
console.log(`cps: editor and flasher copied to ${out}`);
