(function (global) {
  "use strict";

  // How the TV is connected, so the PC can keep the stream inside the TV's link.
  //
  // A Samsung TV's Ethernet port is commonly 100 Mbps. A stream close to that, with keyframes ten
  // or twenty times the size of an average frame, overflows the switch port in front of the TV;
  // every loss makes the TV ask for another keyframe, and the picture goes black for seconds. The
  // PC paces the video to nine tenths of the link the TV reports and keeps the bitrate to six
  // tenths of it. This module works out what to report.
  //
  // Tizen says whether the TV is on Ethernet or Wi-Fi, not how fast the link is. Wired is taken to
  // be 100 Mbps, and the "Network link" setting overrides that either way. A Wi-Fi link's speed is
  // not known, so it is reported without one, and the PC paces as it always has.

  const WIRED_LINK_KBPS = 100000;
  // Has to match LINK_STREAM_PERCENT in Sunshine-Web-RTC's src/webrtc/link_pacing.h.
  const STREAM_PERCENT = 60;
  const DETECT_TIMEOUT_MS = 3000;
  const SETTINGS = Object.freeze(["auto", "100", "unlimited"]);

  function normalizeType(value) {
    const type = String(value || "").toUpperCase();
    if (type === "ETHERNET") {
      return "ethernet";
    }
    if (type === "WIFI" || type === "WI-FI") {
      return "wifi";
    }
    return "unknown";
  }

  function errorText(error) {
    if (!error) {
      return "unknown error";
    }
    return String(error.name || "") + (error.message ? ": " + error.message : "") || String(error);
  }

  // Asks the TV how it is connected. Calls back exactly once, with "ethernet", "wifi" or "unknown"
  // and, when it could not tell, why. Some firmwares never answer, hence the timeout.
  function detectType(callback, environment) {
    const env = environment || global;
    let answered = false;
    function answer(type, reason) {
      if (answered) {
        return;
      }
      answered = true;
      callback(type, reason || null);
    }

    const systeminfo = env.tizen && env.tizen.systeminfo;
    if (!systeminfo || typeof systeminfo.getPropertyValue !== "function") {
      const connection = env.navigator && env.navigator.connection;
      if (connection && typeof connection.type === "string") {
        answer(normalizeType(connection.type), null);
      } else {
        answer("unknown", "the TV does not expose its network type");
      }
      return;
    }
    try {
      systeminfo.getPropertyValue("NETWORK", function (network) {
        answer(normalizeType(network && network.networkType), null);
      }, function (error) {
        answer("unknown", errorText(error));
      });
    } catch (error) {
      answer("unknown", errorText(error));
      return;
    }
    env.setTimeout(function () {
      answer("unknown", "the TV did not answer");
    }, DETECT_TIMEOUT_MS);
  }

  function normalizeSetting(value) {
    return SETTINGS.indexOf(value) >= 0 ? value : "auto";
  }

  // The link to report to the PC: { type, linkKbps }, linkKbps 0 when it is not known.
  function resolve(setting, detectedType) {
    const type = detectedType === "ethernet" || detectedType === "wifi" ? detectedType : "unknown";
    switch (normalizeSetting(setting)) {
      case "100":
        return { type: type, linkKbps: WIRED_LINK_KBPS };
      case "unlimited":
        return { type: type, linkKbps: 0 };
      default:
        return { type: type, linkKbps: type === "ethernet" ? WIRED_LINK_KBPS : 0 };
    }
  }

  // The highest bitrate the PC streams at over this link, or null when it sets no limit.
  function maxBitrateKbps(link) {
    return link && link.linkKbps > 0 ? Math.floor(link.linkKbps / 100) * STREAM_PERCENT : null;
  }

  // The bitrates worth offering over this link. Never empty while the PC offers any.
  function limitBitrates(bitrates, link) {
    const values = Array.isArray(bitrates) ? bitrates.slice() : [];
    const max = maxBitrateKbps(link);
    if (max === null || values.length === 0) {
      return values;
    }
    const allowed = values.filter(function (bitrate) { return bitrate <= max; });
    return allowed.length > 0 ? allowed : [Math.min.apply(null, values)];
  }

  // The offered bitrate closest to the one wanted without going over it, or the lowest offered.
  function closestBitrate(bitrates, wantedKbps) {
    if (!Array.isArray(bitrates) || bitrates.length === 0) {
      return null;
    }
    const sorted = bitrates.slice().sort(function (left, right) { return left - right; });
    let chosen = sorted[0];
    sorted.forEach(function (bitrate) {
      if (bitrate <= wantedKbps) {
        chosen = bitrate;
      }
    });
    return chosen;
  }

  function typeLabel(type) {
    if (type === "ethernet") {
      return "Wired";
    }
    if (type === "wifi") {
      return "Wi-Fi";
    }
    return "Not detected";
  }

  // One line for the settings screen: what was detected and what it does to the bitrate.
  function describe(link) {
    const max = maxBitrateKbps(link);
    const label = typeLabel(link ? link.type : "unknown");
    if (max === null) {
      return label + " — no bitrate limit";
    }
    return label + ", " + String(link.linkKbps / 1000) + " Mbps link — up to "
      + String(max / 1000) + " Mbps";
  }

  // The network member of a start-session or switch-session request.
  function requestField(link) {
    return { type: link.type, linkKbps: link.linkKbps };
  }

  global.NetworkLink = {
    SETTINGS: SETTINGS,
    WIRED_LINK_KBPS: WIRED_LINK_KBPS,
    detectType: detectType,
    normalizeSetting: normalizeSetting,
    resolve: resolve,
    maxBitrateKbps: maxBitrateKbps,
    limitBitrates: limitBitrates,
    closestBitrate: closestBitrate,
    describe: describe,
    requestField: requestField,
    testing: { normalizeType: normalizeType },
  };
}(window));
