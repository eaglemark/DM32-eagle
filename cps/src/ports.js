// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
// Serial port choice for the editor's "connect" request, kept free of Electron so the tests can run it.
"use strict";

// The radio's own USB serial port (site/static/js/flasher/link.js RFOUNDRY_USB)
const RADIO_USB = { vendorId: 0x1fc9, productId: 0x0094 };

function hex(v) {
	if (v === undefined || v === null || v === "") return NaN;
	return typeof v === "number" ? v : parseInt(String(v), 16);
}

function isRadio(port) {
	return hex(port.vendorId) === RADIO_USB.vendorId && hex(port.productId) === RADIO_USB.productId;
}

// A port matches the page's filters when a filter's every given id is the port's
function matches(port, filters) {
	if (!filters || filters.length === 0) return true;
	return filters.some((f) =>
		(f.usbVendorId === undefined || f.usbVendorId === hex(port.vendorId)) &&
		(f.usbProductId === undefined || f.usbProductId === hex(port.productId)));
}

// The ports to offer, the radio's own first. Electron's list carries no filters, so they come from the request when
// the caller has them
function rank(ports, filters) {
	return ports.filter((p) => matches(p, filters)).sort((a, b) => isRadio(b) - isRadio(a));
}

function label(port) {
	const name = port.displayName || port.portName || port.portId;
	if (isRadio(port)) return `${name} (radio USB)`;
	return port.portName && port.displayName ? `${port.displayName} (${port.portName})` : name;
}

module.exports = { RADIO_USB, isRadio, matches, rank, label };
