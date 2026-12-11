// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DM32-Eagle contributors
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const ports = require("../src/ports");

const radio = { portId: "1", portName: "COM4", displayName: "USB Serial", vendorId: "1fc9", productId: "0094" };
const cable = { portId: "2", portName: "/dev/ttyUSB0", displayName: "CP2102", vendorId: "10c4", productId: "ea60" };
const bt = { portId: "3", portName: "COM7", displayName: "Bluetooth link" };

test("the radio's own port comes first", () => {
	assert.deepStrictEqual(ports.rank([cable, bt, radio]).map((p) => p.portId), ["1", "2", "3"]);
});

test("filters keep only matching ports", () => {
	const f = [{ usbVendorId: 0x1fc9, usbProductId: 0x0094 }, { usbVendorId: 0x10c4 }];
	assert.deepStrictEqual(ports.rank([bt, cable, radio], f).map((p) => p.portId), ["1", "2"]);
});

test("ids given as numbers or hex text", () => {
	assert.ok(ports.isRadio({ vendorId: 0x1fc9, productId: 0x94 }));
	assert.ok(!ports.isRadio(bt));
});

test("labels name the port", () => {
	assert.strictEqual(ports.label(radio), "USB Serial (radio USB)");
	assert.strictEqual(ports.label(cable), "CP2102 (/dev/ttyUSB0)");
});
