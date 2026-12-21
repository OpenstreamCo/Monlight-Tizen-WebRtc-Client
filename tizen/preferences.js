(function (global) {
  "use strict";

  const STORAGE_KEY = "moonlight-webrtc.client.preferences.v1";
  const DEFAULTS = Object.freeze({
    resolution: null,
    codec: null,
    hdr: false,
    bitrateKbps: null,
    frameRate: null,
    // Offer every frame rate the PC streams, even above the maximum the TV announces.
    unlockFrameRates: false,
    frameInterpolation: false,
    performanceOverlay: false,
    sendLogs: false,
    networkLink: "auto",
    // How decoded video reaches the screen: "webrtc" (zero playout delay), "queue" (Chromium's
    // low-latency renderer, queueing up to queueMs) or "smooth" (the TV's own jitter buffer).
    videoPath: "webrtc",
    queueMs: 50,
  });
  const VIDEO_PATHS = Object.freeze(["webrtc", "queue", "smooth"]);
  const QUEUE_LIMITS = Object.freeze([20, 30, 50, 100]);

  function copyDefaults() {
    return {
      resolution: DEFAULTS.resolution,
      codec: DEFAULTS.codec,
      hdr: DEFAULTS.hdr,
      bitrateKbps: DEFAULTS.bitrateKbps,
      frameRate: DEFAULTS.frameRate,
      unlockFrameRates: DEFAULTS.unlockFrameRates,
      frameInterpolation: DEFAULTS.frameInterpolation,
      performanceOverlay: DEFAULTS.performanceOverlay,
      sendLogs: DEFAULTS.sendLogs,
      networkLink: DEFAULTS.networkLink,
      videoPath: DEFAULTS.videoPath,
      queueMs: DEFAULTS.queueMs,
    };
  }

  function normalize(candidate) {
    const values = copyDefaults();
    if (!candidate || typeof candidate !== "object") {
      return values;
    }
    if (typeof candidate.resolution === "string") {
      values.resolution = candidate.resolution;
    }
    if (typeof candidate.codec === "string") {
      values.codec = candidate.codec;
    }
    if (typeof candidate.hdr === "boolean") {
      values.hdr = candidate.hdr;
    }
    if (Number.isInteger(candidate.bitrateKbps) && candidate.bitrateKbps > 0) {
      values.bitrateKbps = candidate.bitrateKbps;
    }
    if (Number.isInteger(candidate.frameRate) && candidate.frameRate > 0) {
      values.frameRate = candidate.frameRate;
    }
    if (typeof candidate.unlockFrameRates === "boolean") {
      values.unlockFrameRates = candidate.unlockFrameRates;
    }
    if (typeof candidate.frameInterpolation === "boolean") {
      values.frameInterpolation = candidate.frameInterpolation;
    }
    if (typeof candidate.performanceOverlay === "boolean") {
      values.performanceOverlay = candidate.performanceOverlay;
    }
    if (typeof candidate.sendLogs === "boolean") {
      values.sendLogs = candidate.sendLogs;
    }
    if (candidate.networkLink === "auto" || candidate.networkLink === "100"
      || candidate.networkLink === "unlimited") {
      values.networkLink = candidate.networkLink;
    }
    if (VIDEO_PATHS.indexOf(candidate.videoPath) >= 0) {
      values.videoPath = candidate.videoPath;
    }
    if (QUEUE_LIMITS.indexOf(candidate.queueMs) >= 0) {
      values.queueMs = candidate.queueMs;
    }
    return values;
  }

  function resolveSupported(value, allowedValues, fallbackValue) {
    return Array.isArray(allowedValues) && allowedValues.some(function (allowedValue) {
      return String(allowedValue) === String(value);
    }) ? value : fallbackValue;
  }

  function ClientPreferences(storage) {
    this.storage = storage || global.localStorage;
    this.values = copyDefaults();
  }

  ClientPreferences.prototype.load = function () {
    try {
      const serialized = this.storage && this.storage.getItem(STORAGE_KEY);
      this.values = serialized ? normalize(JSON.parse(serialized)) : copyDefaults();
    } catch (error) {
      this.values = copyDefaults();
    }
    return this.snapshot();
  };

  ClientPreferences.prototype.snapshot = function () {
    return normalize(this.values);
  };

  ClientPreferences.prototype.replace = function (values) {
    this.values = normalize(values);
    try {
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(this.values));
      }
    } catch (error) {
      // Storage can be disabled by the TV runtime. In-memory preferences still work.
    }
    return this.snapshot();
  };

  ClientPreferences.prototype.update = function (key, value) {
    const values = this.snapshot();
    values[key] = value;
    return this.replace(values);
  };

  ClientPreferences.prototype.clear = function () {
    this.values = copyDefaults();
    try {
      if (this.storage) {
        this.storage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      // Keep the in-memory defaults when persistent storage is unavailable.
    }
    return this.snapshot();
  };

  global.ClientPreferences = {
    STORAGE_KEY: STORAGE_KEY,
    create: function (storage) { return new ClientPreferences(storage); },
    resolveSupported: resolveSupported,
    testing: {
      defaults: copyDefaults,
      normalize: normalize,
      resolveSupported: resolveSupported,
    },
  };
}(window));
