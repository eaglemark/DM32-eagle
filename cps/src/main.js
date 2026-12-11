// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// DM32-Eagle CPS: the repository's codeplug editor (site/static/js/editor, docs/dev/codeplug-editor.md) in a desktop
// window. The editor runs unchanged: Chromium's Web Serial reaches the radio, and this file answers the browser's
// questions a web page would ask the user (which serial port, may this page use it).
"use strict";

const { app, BrowserWindow, dialog, net, protocol, session, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const ports = require("./ports");

const SCHEME = "app";
const HOST = "cps";
const ORIGIN = `${SCHEME}://${HOST}`;
// Pages of the full site that aren't in the app open in the browser
const WEB_SITE = "https://radiofoundry.org";
const SITE_DIR = path.join(__dirname, "..", "app-site");
// How long a port chooser waits for the system to list ports before it says there are none
const PORT_LIST_WAIT_MS = 1500;

// A standard, secure scheme: ES modules, fetch(), IndexedDB (the editor's draft) and Web Serial need a secure origin
protocol.registerSchemesAsPrivileged([
	{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

function serveSite() {
	protocol.handle(SCHEME, (req) => {
		const url = new URL(req.url);
		let rel = decodeURIComponent(url.pathname);
		if (rel.endsWith("/")) rel += "index.html";
		const file = path.normalize(path.join(SITE_DIR, rel));
		if (!file.startsWith(SITE_DIR + path.sep) || !fs.existsSync(file)) {
			// a page of the web site the app doesn't carry (docs, the installer): show it in the browser
			if (rel.endsWith(".html")) shell.openExternal(WEB_SITE + rel.replace(/index\.html$/, ""));
			return new Response("Not found", { status: 404 });
		}
		return net.fetch(pathToFileURL(file).toString());
	});
}

// Web Serial (the radio's port or a programming cable) and WebUSB (asking a radio in USB network mode for its serial
// port) are the only device permissions the editor uses, and only the app's own pages get them
function allowDevices(ses) {
	const ours = (origin) => typeof origin === "string" && origin.startsWith(ORIGIN);
	ses.setPermissionCheckHandler((_wc, permission, origin) =>
		(permission === "serial" || permission === "usb") && ours(origin));
	ses.setDevicePermissionHandler((d) => (d.deviceType === "serial" || d.deviceType === "usb") && ours(d.origin));
}

// navigator.serial.requestPort(): the system lists ports a moment after the request, so wait for them, then offer
// the radio's own port first
function choosePort(win) {
	const ses = win.webContents.session;
	ses.on("select-serial-port", (event, portList, _wc, callback) => {
		event.preventDefault();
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
				callback("");	// the editor says no radio was found and what to check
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
	// navigator.usb.requestDevice(): only a radio in USB network mode is asked for, so take the first one listed
	ses.on("select-usb-device", (event, details, callback) => {
		event.preventDefault();
		callback(details.deviceList[0]?.deviceId);
	});
}

// Links out of the app (GitHub, RadioID.net, the manual) open in the user's browser
function keepLinksOutside(win) {
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (!url.startsWith(ORIGIN)) shell.openExternal(url);
		return { action: "deny" };
	});
	win.webContents.on("will-navigate", (event, url) => {
		if (!url.startsWith(ORIGIN)) {
			event.preventDefault();
			shell.openExternal(url);
		}
	});
}

function startPage() {
	// the editor in the system's language when the site has it (es/codeplug/, ...), English otherwise
	const lang = app.getLocale().split("-")[0];
	const translated = lang !== "en" && fs.existsSync(path.join(SITE_DIR, lang, "codeplug", "index.html"));
	return `${ORIGIN}/${translated ? lang + "/" : ""}codeplug/index.html`;
}

function createWindow() {
	const win = new BrowserWindow({
		width: 1280,
		height: 860,
		minWidth: 900,
		minHeight: 600,
		title: "DM32-Eagle CPS",
		autoHideMenuBar: true,
		webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
	});
	choosePort(win);
	keepLinksOutside(win);
	const css = fs.readFileSync(path.join(__dirname, "app.css"), "utf8");
	win.webContents.on("dom-ready", () => win.webContents.insertCSS(css));
	// the window keeps the app's name, not the web page's
	win.on("page-title-updated", (event) => event.preventDefault());
	// --sim: the editor's simulated radio (#sim), to try the app without one
	const sim = process.argv.includes("--sim") ? "#sim" : "";
	win.loadURL(startPage() + sim);
	return win;
}

app.whenReady().then(() => {
	if (!fs.existsSync(path.join(SITE_DIR, "codeplug", "index.html"))) {
		dialog.showErrorBox("DM32-Eagle CPS", `The editor isn't built. Run "npm run site" in ${path.dirname(SITE_DIR)}, then start the app again.`);
		app.quit();
		return;
	}
	serveSite();
	allowDevices(session.defaultSession);
	createWindow();
	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});
