"use strict";

const assert = require("assert");

global.window = global;
require("../tizen/network-link.js");
const NetworkLink = global.NetworkLink;

// What Tizen reports.
assert.strictEqual(NetworkLink.testing.normalizeType("ETHERNET"), "ethernet");
assert.strictEqual(NetworkLink.testing.normalizeType("WIFI"), "wifi");
assert.strictEqual(NetworkLink.testing.normalizeType("NONE"), "unknown");
assert.strictEqual(NetworkLink.testing.normalizeType(undefined), "unknown");

// Automatic: a wired TV is taken to have a 100 Mbps port, Wi-Fi has no known speed.
assert.deepStrictEqual(NetworkLink.resolve("auto", "ethernet"), { type: "ethernet", linkKbps: 100000 });
assert.deepStrictEqual(NetworkLink.resolve("auto", "wifi"), { type: "wifi", linkKbps: 0 });
assert.deepStrictEqual(NetworkLink.resolve("auto", "unknown"), { type: "unknown", linkKbps: 0 });
// The setting overrides it either way, and keeps the detected type for the PC's packet size.
assert.deepStrictEqual(NetworkLink.resolve("100", "wifi"), { type: "wifi", linkKbps: 100000 });
assert.deepStrictEqual(NetworkLink.resolve("unlimited", "ethernet"), { type: "ethernet", linkKbps: 0 });
assert.deepStrictEqual(NetworkLink.resolve("nonsense", "ethernet"), { type: "ethernet", linkKbps: 100000 },
  "an unknown setting behaves as Automatic");
assert.deepStrictEqual(NetworkLink.resolve("auto", "cellular"), { type: "unknown", linkKbps: 0 });

// The bitrate menu over a 100 Mbps port stops at 60 Mbps, as the PC does.
const offered = [10000, 12000, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 80000, 100000];
const wired = NetworkLink.resolve("auto", "ethernet");
assert.strictEqual(NetworkLink.maxBitrateKbps(wired), 60000);
assert.deepStrictEqual(NetworkLink.limitBitrates(offered, wired),
  [10000, 12000, 15000, 20000, 25000, 30000, 40000, 50000, 60000]);
assert.strictEqual(NetworkLink.maxBitrateKbps(NetworkLink.resolve("auto", "wifi")), null);
assert.deepStrictEqual(NetworkLink.limitBitrates(offered, NetworkLink.resolve("auto", "wifi")), offered,
  "a link of unknown speed limits nothing");
assert.deepStrictEqual(NetworkLink.limitBitrates([80000, 100000], wired), [80000],
  "the lowest offered bitrate stays when none fits");
assert.deepStrictEqual(NetworkLink.limitBitrates(undefined, wired), []);

// A bitrate the link no longer carries becomes the highest one it does.
assert.strictEqual(NetworkLink.closestBitrate([10000, 20000, 60000], 80000), 60000);
assert.strictEqual(NetworkLink.closestBitrate([10000, 20000, 60000], 20000), 20000);
assert.strictEqual(NetworkLink.closestBitrate([20000, 60000], 12000), 20000, "or the lowest one");
assert.strictEqual(NetworkLink.closestBitrate([], 12000), null);

assert.strictEqual(NetworkLink.describe(wired), "Wired, 100 Mbps link — up to 60 Mbps");
assert.strictEqual(NetworkLink.describe(NetworkLink.resolve("auto", "wifi")), "Wi-Fi — no bitrate limit");
assert.strictEqual(NetworkLink.describe(NetworkLink.resolve("auto", "unknown")), "Not detected — no bitrate limit");
assert.deepStrictEqual(NetworkLink.requestField(wired), { type: "ethernet", linkKbps: 100000 });

// Detection through Tizen's system information.
function environment(getPropertyValue) {
  const timers = [];
  return {
    tizen: { systeminfo: { getPropertyValue: getPropertyValue } },
    setTimeout: function (callback) { timers.push(callback); },
    fire: function () { timers.forEach(function (callback) { callback(); }); },
  };
}

function detect(env) {
  const answers = [];
  NetworkLink.detectType(function (type, reason) { answers.push({ type: type, reason: reason }); }, env);
  return answers;
}

let asked = null;
const wiredTv = environment(function (property, success) {
  asked = property;
  success({ networkType: "ETHERNET" });
});
const wiredAnswers = detect(wiredTv);
assert.strictEqual(asked, "NETWORK");
assert.deepStrictEqual(wiredAnswers, [{ type: "ethernet", reason: null }]);
wiredTv.fire();
assert.strictEqual(wiredAnswers.length, 1, "the timeout does not answer a second time");

const refusingTv = environment(function (property, success, failure) {
  failure({ name: "SecurityError", message: "Permission denied" });
});
assert.deepStrictEqual(detect(refusingTv), [{ type: "unknown", reason: "SecurityError: Permission denied" }]);

const throwingTv = environment(function () { throw new TypeError("not supported"); });
assert.deepStrictEqual(detect(throwingTv), [{ type: "unknown", reason: "TypeError: not supported" }]);

const silentTv = environment(function () {});
const silentAnswers = detect(silentTv);
assert.strictEqual(silentAnswers.length, 0, "it waits for Tizen");
silentTv.fire();
assert.deepStrictEqual(silentAnswers, [{ type: "unknown", reason: "the TV did not answer" }]);

// Outside a TV, a browser's own network information is used when it has any.
assert.deepStrictEqual(detect({ navigator: { connection: { type: "wifi" } } }), [{ type: "wifi", reason: null }]);
assert.deepStrictEqual(detect({}), [{ type: "unknown", reason: "the TV does not expose its network type" }]);

console.log("TizenNetworkLinkTest passed");
