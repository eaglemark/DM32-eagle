// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// DM32-Eagle CPS: the repository's codeplug editor (site/static/js/editor, docs/dev/codeplug-editor.md) and web
// flasher (site/static/js/flasher, docs/dev/web-flasher.md) in desktop windows. Both run unchanged: Chromium's Web
// Serial and WebUSB reach the radio, and this file answers the browser's questions a web page would ask the user
// (which serial port, may this page use it). The Firmware menu picks where firmware comes from (sources.js): the
// bundled flasher installs DM32-Eagle, and RadioFoundry's comes from its own flasher on radiofoundry.org. /cps/... serves that choice and its releases to the pages (site/static/js/firmwaresource.js).
"use strict";

const { app, BrowserWindow, Menu, dialog, net, protocol, session, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const ports = require("./ports");
const sources = require("./sources");

const SCHEME = "app";
const HOST = "cps";
const ORIGIN = `${SCHEME}://${HOST}`;
// Pages of the full site that aren't in the app open in the browser
const WEB_SITE = "https://radiofoundry.org";
// The app's own pages, and RadioFoundry's flasher, which the RadioFoundry source opens in place of the bundled one
const pathHas = (url, page) => URL.canParse(url) && new URL(url).pathname.split("/").includes(page);
const isOurs = (url) => URL.canParse(url) && new URL(url).protocol === `${SCHEME}:` && new URL(url).host === HOST;
const isRfFlasher = (url) => URL.canParse(url) && new URL(url).origin === WEB_SITE && pathHas(url, "flash");
const inApp = (url) => isOurs(url) || isRfFlasher(url);
const shows = (win, page) => inApp(win.webContents.getURL()) && pathHas(win.webContents.getURL(), page);
const SITE_DIR = path.join(__dirname, "..", "app-site");
// How long a port chooser waits for the system to list ports before it says there are none
const PORT_LIST_WAIT_MS = 1500;
// How long a release list is kept before it is asked for again
const RELEASES_KEEP_MS = 10 * 60 * 1000;
const PAGES = { codeplug: "codeplug", flash: "flash" };

// A standard, secure scheme: ES modules, fetch(), IndexedDB (the editor's draft, the codec copy) and Web Serial need a
// secure origin
protocol.registerSchemesAsPrivileged([
	{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// ---------------------------------------------------------------------------------------------------------------
// settings: the firmware source, kept in the user's app data folder

const settingsFile = () => path.join(app.getPath("userData"), "settings.json");

function loadSettings() {
	try {
		return JSON.parse(fs.readFileSync(settingsFile(), "utf8"));
	} catch {
		return {};
	}
}

function saveSettings(s) {
	try {
		fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
		fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 1));
	} catch (e) {
		dialog.showErrorBox("DM32-Eagle CPS", `The setting couldn't be saved: ${e.message}`);
	}
}

let settings = {};
const currentSource = () => sources.SOURCES[settings.firmwareSource] || sources.SOURCES[sources.DEFAULT_SOURCE];

function setSource(id) {
	settings = { ...settings, firmwareSource: id };
	saveSettings(settings);
	buildMenu();
	// an open flasher becomes the new source's. One that is writing to a radio asks first (will-prevent-unload)
	for (const w of BrowserWindow.getAllWindows())
		if (shows(w, PAGES.flash)) w.loadURL(pageUrl(PAGES.flash));
}

// ---------------------------------------------------------------------------------------------------------------
// release lists

const kept = new Map();	// source id -> {at, list}

async function getJson(url) {
	const r = await net.fetch(url, { headers: { Accept: "application/json", "User-Agent": "DM32-Eagle-CPS" } });
	if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
	return r.json();
}

// --releases <folder>: a folder tools/release.py wrote (a build to try before it is published) stands in for the
// DM32-Eagle releases on GitHub
const argAfter = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const LOCAL_RELEASES = argAfter("--releases") && path.resolve(argAfter("--releases"));

function localReleases() {
	const names = fs.readdirSync(LOCAL_RELEASES);
	const assets = names.map((name) => ({ name, browser_download_url: name }));
	const manifests = {};
	for (const name of names) if (name.endsWith(".json")) try { manifests[name] = JSON.parse(fs.readFileSync(path.join(LOCAL_RELEASES, name), "utf8")); } catch { /* left out */ }
	const tags = [...new Set(Object.values(manifests).map((m) => m.version).filter(Boolean))];
	return sources.releasesFromGitHub(tags.map((tag) => ({ tag_name: tag, draft: false,
		assets: assets.filter((a) => !a.name.endsWith(".json") || manifests[a.name]?.version === tag) })), manifests);
}

async function fetchReleases(id) {
	if (id === "dm32-eagle" && LOCAL_RELEASES) return localReleases();
	if (id === "radiofoundry") return sources.releasesFromSite(await getJson(new URL("data/releases.json", sources.RF_SITE).href));
	const rels = await getJson(`https://api.github.com/repos/${sources.GITHUB_REPO}/releases?per_page=20`);
	const manifests = {};
	await Promise.all(sources.manifestUrls(rels).map(async (u) => {
		manifests[u] = await getJson(u);	// one that fails fails the list: a short list would hide the newest release
	}));
	return sources.releasesFromGitHub(rels, manifests);
}

async function releases(id) {
	const k = kept.get(id);
	if (k && Date.now() - k.at < RELEASES_KEEP_MS) return k.list;
	try {
		const list = await fetchReleases(id);
		kept.set(id, { at: Date.now(), list });
		return list;
	} catch (e) {
		// offline, or past GitHub's hourly limit for requests without an account: the list from before still holds
		if (k) return k.list;
		throw e;
	}
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// /cps/firmware-source.json, /cps/releases/<id>.json, /cps/asset/<tag>/<file>
async function cpsRoute(rel) {
	if (rel === "/cps/firmware-source.json") {
		const s = currentSource();
		return json({ id: s.id, name: s.name, prebuilt: s.prebuilt });
	}
	let m = /^\/cps\/releases\/([a-z0-9-]+)\.json$/.exec(rel);
	if (m && sources.SOURCES[m[1]]) {
		try {
			return json({ releases: await releases(m[1]) });
		} catch (e) {
			console.error(`releases ${m[1]}:`, e.message);
			return json({ releases: [], error: e.message }, 502);
		}
	}
	m = /^\/cps\/asset\/([^/]+)\/([^/]+)$/.exec(rel);
	const url = m && sources.assetUrl(m[1], m[2]);
	if (url && LOCAL_RELEASES) {
		const file = path.join(LOCAL_RELEASES, m[2]);
		return fs.existsSync(file) ? net.fetch(pathToFileURL(file).toString()) : new Response("Not found", { status: 404 });
	}
	if (url) {
		const r = await net.fetch(url, { headers: { "User-Agent": "DM32-Eagle-CPS" } });
		return new Response(r.body, { status: r.status, headers: { "Content-Type": m[2].endsWith(".json") ? "application/json" : "application/octet-stream" } });
	}
	return new Response("Not found", { status: 404 });
}

// ---------------------------------------------------------------------------------------------------------------
// the pages

function serveSite() {
	protocol.handle(SCHEME, (req) => {
		const url = new URL(req.url);
		let rel = decodeURIComponent(url.pathname);
		if (rel.startsWith("/cps/")) return cpsRoute(rel);
		if (rel.endsWith("/")) rel += "index.html";
		const file = path.normalize(path.join(SITE_DIR, rel));
		if (!file.startsWith(SITE_DIR + path.sep) || !fs.existsSync(file)) {
			// a page of the web site the app doesn't carry (docs, the radio pages): show it in the browser
			if (rel.endsWith(".html")) shell.openExternal(WEB_SITE + rel.replace(/index\.html$/, ""));
			return new Response("Not found", { status: 404 });
		}
		return net.fetch(pathToFileURL(file).toString());
	});
}

// Web Serial (the radio's port or a programming cable) and WebUSB (a radio's bootloader, or asking a radio in USB
// network mode for its serial port) are the only device permissions the pages use, and only the app's own pages get them.
// The flasher also keeps the screen, and with it the computer, awake while it writes to the radio
function allowDevices(ses) {
	const allowed = new Set(["serial", "usb", "screen-wake-lock"]);
	const ours = (url) => isOurs(url) || (URL.canParse(url) && new URL(url).origin === WEB_SITE);
	ses.setPermissionCheckHandler((_wc, permission, origin) =>
		allowed.has(permission) && ours(origin));
	ses.setPermissionRequestHandler((_wc, permission, done, details) => done(allowed.has(permission) && ours(details.requestingUrl)));
	ses.setDevicePermissionHandler((d) => (d.deviceType === "serial" || d.deviceType === "usb") && ours(d.origin));
}

// navigator.serial.requestPort(): the system lists ports a moment after the request, so wait for them, then offer
// the radio's own port first. Set once for the session: every window asks through it
function choosePort(ses) {
	ses.on("select-serial-port", (event, portList, wc, callback) => {
		event.preventDefault();
		const win = BrowserWindow.fromWebContents(wc);
		let list = portList.slice();
		const added = (_e, p) => list.push(p);
		const removed = (_e, p) => (list = list.filter((q) => q.portId !== p.portId));
		ses.on("serial-port-added", added);
		ses.on("serial-port-removed", removed);
		setTimeout(async () => {
			ses.off("serial-port-added", added);
			ses.off("serial-port-removed", removed);
			const offer = ports.rank(list);
			if (offer.length === 0) {
				callback("");	// the page says no radio was found and what to check
				return;
			}
			if (offer.length === 1 && ports.isRadio(offer[0])) {
				callback(offer[0].portId);
				return;
			}
			const buttons = offer.map(ports.label).concat("Cancel");
			const { response } = await dialog.showMessageBox(win, {
				type: "question",
				title: "Connect to a radio",
				message: "Select the radio's USB port or your programming cable.",
				buttons,
				cancelId: buttons.length - 1,
				noLink: true,
			});
			callback(response < offer.length ? offer[response].portId : "");
		}, list.length ? 0 : PORT_LIST_WAIT_MS);
	});
	// navigator.usb.requestDevice(): the page's filter lists only the devices it asked for (a radio's bootloader or
	// network mode), so take the first one listed
	ses.on("select-usb-device", (event, details, callback) => {
		event.preventDefault();
		callback(details.deviceList[0]?.deviceId);
	});
}

// Links out of the app (GitHub, RadioID.net, the manual) open in the user's browser; the app's own pages (the editor's
// Update Firmware, which opens the flasher) open in a window of their own
function keepLinksOutside(win) {
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (isOurs(url)) openPage(pathHas(url, PAGES.flash) ? PAGES.flash : PAGES.codeplug, new URL(url).hash);
		else shell.openExternal(url);
		return { action: "deny" };
	});
	win.webContents.on("will-navigate", (event, url) => {
		if (!inApp(url)) {
			event.preventDefault();
			shell.openExternal(url);
		} else if (isOurs(url) && pathHas(url, PAGES.flash) && currentSource().id === "radiofoundry") {
			event.preventDefault();	// the bundled flasher installs DM32-Eagle only
			win.loadURL(pageUrl(PAGES.flash, new URL(url).hash));
		}
	});
}

// A page in the system's language when the site has it (es/flash/, ...), English otherwise
function pageUrl(page, hash = "") {
	const lang = app.getLocale().split("-")[0];
	const translated = lang !== "en" && fs.existsSync(path.join(SITE_DIR, lang, page, "index.html"));
	const base = page === PAGES.flash && currentSource().id === "radiofoundry" ? WEB_SITE : ORIGIN;
	return `${base}/${translated ? lang + "/" : ""}${page}/${base === ORIGIN ? "index.html" : ""}${hash}`;
}

const windowOptions = () => ({
	width: 1280,
	height: 860,
	minWidth: 900,
	minHeight: 600,
	title: "DM32-Eagle CPS",
	// no throttling: an installation goes on at full speed behind another window
	webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
});

let css = "";
function setUpWindow(win) {
	keepLinksOutside(win);
	win.webContents.on("dom-ready", () => win.webContents.insertCSS(css));
	// RadioFoundry's flasher is on its web site: say so when it can't be reached (-3: another page was asked for)
	win.webContents.on("did-fail-load", (_e, code, _text, url, main) => {
		if (main && code !== -3 && isRfFlasher(url))
			dialog.showErrorBox("DM32-Eagle CPS", "RadioFoundry's installer couldn't be opened. Check your internet connection, then try again.");
	});
	// a page that asks not to be left (an installation is writing to the radio): Electron would ignore the close
	// without a word, so ask
	win.webContents.on("will-prevent-unload", (event) => {
		const leave = dialog.showMessageBoxSync(win, {
			type: "warning",
			title: "DM32-Eagle CPS",
			message: "Do you want to leave this page?",
			detail: "Work in progress will be lost. If firmware is being written to the radio, wait until the page says it is complete.",
			buttons: ["Stay", "Leave"],
			defaultId: 0,
			cancelId: 0,
			noLink: true,
		});
		if (leave === 1) event.preventDefault();	// go ahead with the close or reload
	});
	// the window keeps the app's name, not the web page's
	win.on("page-title-updated", (event) => event.preventDefault());
	win.webContents.on("did-navigate", (_e, url) =>
		win.setTitle(pathHas(url, PAGES.flash) ? `DM32-Eagle CPS: ${isRfFlasher(url) ? "RadioFoundry" : "DM32-Eagle"} Firmware` : "DM32-Eagle CPS"));
}

function createWindow(page = PAGES.codeplug, hash = "") {
	const win = new BrowserWindow(windowOptions());
	setUpWindow(win);
	win.loadURL(pageUrl(page, hash));
	return win;
}

// The window that shows a page already, brought forward, or a new one
function openPage(page, hash = "") {
	const open = BrowserWindow.getAllWindows().find((w) => shows(w, page));
	if (open) {
		if (hash) {
			const url = pageUrl(page, hash);
			// the same page with another # doesn't load anew by itself, and the page reads it only then
			const same = open.webContents.getURL().split("#")[0] === url.split("#")[0];
			open.loadURL(url).then(() => same && open.webContents.reload(), () => {});
		}
		if (open.isMinimized()) open.restore();
		open.focus();
		return;
	}
	createWindow(page, hash);
}

// ---------------------------------------------------------------------------------------------------------------
// the menu

function buildMenu() {
	const mac = process.platform === "darwin";
	const source = currentSource();
	const template = [
		...(mac ? [{ role: "appMenu" }] : []),
		{ label: "File", submenu: [mac ? { role: "close" } : { role: "quit", label: "Exit" }] },
		{ role: "editMenu" },
		{ label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" },
			{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
		{ label: "Firmware", submenu: [
			{ label: "Install or Update Firmware…", click: () => openPage(PAGES.flash) },
			{ label: "Codeplug Editor", click: () => openPage(PAGES.codeplug) },
			{ type: "separator" },
			{ label: "Firmware Source", submenu: Object.values(sources.SOURCES).map((s) => ({
				label: s.name, type: "radio", checked: s.id === source.id, click: () => setSource(s.id) })) },
		] },
		{ role: "windowMenu" },
		{ role: "help", submenu: [
			{ label: "DM32-Eagle on GitHub", click: () => shell.openExternal(`https://github.com/${sources.GITHUB_REPO}`) },
			{ label: "DM32-Eagle Releases", click: () => shell.openExternal(`https://github.com/${sources.GITHUB_REPO}/releases`) },
		] },
	];
	Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
	if (!fs.existsSync(path.join(SITE_DIR, "codeplug", "index.html"))) {
		dialog.showErrorBox("DM32-Eagle CPS", `The editor isn't built. Run "npm run site" in ${path.dirname(SITE_DIR)}, then start the app again.`);
		app.quit();
		return;
	}
	settings = loadSettings();
	css = fs.readFileSync(path.join(__dirname, "app.css"), "utf8");
	serveSite();
	allowDevices(session.defaultSession);
	choosePort(session.defaultSession);
	buildMenu();
	// --sim: the page's simulated radio (#sim), to try the app without one; --flash: start in the flasher
	const page = process.argv.includes("--flash") ? PAGES.flash : PAGES.codeplug;
	createWindow(page, process.argv.includes("--sim") ? "#sim" : "");
	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});
