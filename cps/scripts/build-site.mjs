// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// Builds the repository's site (site/build.py) and copies the part the codeplug editor needs into cps/app-site/:
// the editor pages, static/ (scripts, styles, fonts) and data/ (radios.json, releases.json). The rest of the site
// (docs, flasher, screenshots) stays out of the app; its links open in the user's browser (src/main.js).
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
for (const dir of ["codeplug", "static", "data"])
	cpSync(join(full, dir), join(out, dir), { recursive: true });
// the editor in each language the site is translated into (es/codeplug, it/codeplug, ...)
const langs = JSON.parse(readFileSync(join(repo, "site", "i18n", "languages.json"), "utf8"));
for (const { code: lang } of langs.languages) {
	const src = join(full, lang, "codeplug");
	if (existsSync(src)) cpSync(src, join(out, lang, "codeplug"), { recursive: true });
}
console.log(`cps: editor copied to ${out}`);
