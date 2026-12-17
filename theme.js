/* ============================================================================
   WINTERWAVE — Christmas Wonderland for LastWave Desktop (apiVersion 1)
   ----------------------------------------------------------------------------
   Runs as `new Function('LastWave', 'pluginId', code)`:
     - No import/export. LastWave and pluginId are in scope.
     - Every register* call receives pluginId.
     - Returns one cleanup function that removes every node, timer, rAF loop,
       observer, listener, subscription and root attribute.
   ========================================================================== */

var WW_ROUTE = "/app/winterwave";
var wwRoot = document.documentElement;
var wwCleanups = [];
var wwDisposed = false;

/* ---------------------------------------------------------------------------
   1. Saved preferences (LastWave.storage)
   ------------------------------------------------------------------------ */

var wwStore = null;
try {
  if (LastWave && typeof LastWave.storage === "function") wwStore = LastWave.storage(pluginId);
} catch (_) {
  wwStore = null;
}

var WW_DEFAULTS = {
  scene: "village",
  snow: true,
  lights: true,
  countdown: true,
  globe: true,
  tree: true,
  motion: true
};
var WW_SCENES = ["village", "workshop", "candy", "reindeer", "lake"];

function wwSanitize(raw) {
  var r = raw && typeof raw === "object" ? raw : {};
  var out = {};
  out.scene = WW_SCENES.indexOf(r.scene) >= 0 ? r.scene : WW_DEFAULTS.scene;
  ["snow", "lights", "countdown", "globe", "tree", "motion"].forEach(function (k) {
    out[k] = typeof r[k] === "boolean" ? r[k] : WW_DEFAULTS[k];
  });
  return out;
}

function wwLoad() {
  try {
    return wwStore ? wwStore.get("prefs", {}) : {};
  } catch (_) {
    return {};
  }
}

var wwState = wwSanitize(wwLoad());
var wwStateListeners = new Set();

function wwApplyRoot() {
  if (wwDisposed) return;
  wwRoot.setAttribute("data-ww-scene", wwState.scene);
  wwRoot.setAttribute("data-ww-snow", wwState.snow ? "on" : "off");
  wwRoot.setAttribute("data-ww-lights", wwState.lights ? "on" : "off");
  wwRoot.setAttribute("data-ww-countdown", wwState.countdown ? "on" : "off");
  wwRoot.setAttribute("data-ww-globe", wwState.globe ? "on" : "off");
  wwRoot.setAttribute("data-ww-tree", wwState.tree ? "on" : "off");
  wwRoot.setAttribute("data-ww-motion", wwState.motion ? "on" : "off");
}

function wwOnState(fn) {
  wwStateListeners.add(fn);
  return function () {
    wwStateListeners.delete(fn);
  };
}

function wwSetState(patch) {
  if (wwDisposed) return;
  wwState = wwSanitize(Object.assign({}, wwState, patch));
  wwApplyRoot();
  try {
    if (wwStore) wwStore.set("prefs", wwState);
  } catch (_) {}
  wwStateListeners.forEach(function (fn) {
    try {
      fn(wwState);
    } catch (_) {}
  });
  if (wwSnowSync) wwSnowSync();
  if (!wwCanAnimate()) wwPaintStatic();
  else wwEnsureVizLoop();
}

wwApplyRoot();
wwCleanups.push(function () {
  [
    "data-ww-scene",
    "data-ww-snow",
    "data-ww-lights",
    "data-ww-countdown",
    "data-ww-globe",
    "data-ww-tree",
    "data-ww-motion"
  ].forEach(function (a) {
    wwRoot.removeAttribute(a);
  });
});

/* ---------------------------------------------------------------------------
   2. Icon pack — bold, friendly, festive line work
   ------------------------------------------------------------------------ */

function wwStroke(body) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    body +
    "</svg>"
  );
}
function wwSolid(body) {
  return (
    '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" focusable="false">' +
    body +
    "</svg>"
  );
}

var WW_SPEAKER = '<path d="M4 9.5h3.2L11.5 6v12L7.2 14.5H4z"/>';
var WW_REPEAT =
  '<path d="M7 6.5h10a3 3 0 013 3v2"/><path d="M20 14v.5a3 3 0 01-3 3H7"/>' +
  '<path d="M9.5 4 7 6.5 9.5 9"/><path d="M14.5 20l2.5-2.5L14.5 15"/>';

var WW_ICONS = {
  play: wwSolid('<path d="M8.2 5.2c0-.9 1-1.5 1.8-1L19 10.9c.8.5.8 1.7 0 2.2L10 18.8c-.8.5-1.8-.1-1.8-1V5.2z"/>'),
  pause: wwSolid('<rect x="6.8" y="5" width="3.8" height="14" rx="1.5"/><rect x="13.4" y="5" width="3.8" height="14" rx="1.5"/>'),
  prev: wwSolid('<rect x="5.2" y="5.4" width="2.8" height="13.2" rx="1.3"/><path d="M18.9 6.3 9.6 12l9.3 5.7z"/>'),
  next: wwSolid('<rect x="16" y="5.4" width="2.8" height="13.2" rx="1.3"/><path d="M5.1 6.3 14.4 12l-9.3 5.7z"/>'),
  shuffle: wwStroke('<path d="M3.5 7h3l9.8 10h4"/><path d="m17.3 14.5 3.2 2.5-3.2 2.5"/><path d="M3.5 17h3l2.8-2.9"/><path d="m17.3 4.5 3.2 2.5-3.2 2.5"/>'),
  repeat: wwStroke(WW_REPEAT),
  repeatOne: wwStroke(WW_REPEAT + '<path d="M11.4 9.6 12.7 8.7v5.8" stroke-width="1.8"/>'),
  volume: wwStroke(WW_SPEAKER + '<path d="M14.8 9.8a3.4 3.4 0 010 4.4"/>'),
  volumeLow: wwStroke(WW_SPEAKER + '<path d="M14.8 10a3.2 3.2 0 010 4"/>'),
  volumeHigh: wwStroke(WW_SPEAKER + '<path d="M14.8 9.8a3.4 3.4 0 010 4.4"/><path d="M17.4 7.8a6.2 6.2 0 010 8.4"/>'),
  volumeMute: wwStroke(WW_SPEAKER + '<path d="m15 9.8 4.6 4.4M19.6 9.8 15 14.2"/>'),
  heart: wwStroke('<path d="M12 19.8 4.9 13a4.4 4.4 0 016.2-6.2l.9.9.9-.9A4.4 4.4 0 0119.1 13z"/>'),
  home: wwStroke('<path d="M3.8 10.8 12 3.8l8.2 7v8.3a1.3 1.3 0 01-1.3 1.3H5.1a1.3 1.3 0 01-1.3-1.3z"/><path d="M9.4 20.4v-5.6h5.2v5.6"/><path d="M12 8.6v2.6M10.7 9.9h2.6" stroke-width="1.5"/>'),
  search: wwStroke('<circle cx="10.8" cy="10.8" r="6.2"/><path d="m15.6 15.6 4.4 4.4"/><path d="M8.4 10.8a2.4 2.4 0 012.4-2.4" stroke-width="1.5"/>'),
  library: wwStroke('<path d="M5 5.2v13.6M8.2 5.2v13.6"/><rect x="11.2" y="4.8" width="3.8" height="14.4" rx="1.2"/><path d="m17.4 6 2.3 12.4"/>'),
  playlists: wwStroke('<path d="M4 7h11M4 12h8M4 17h6"/><circle cx="17.4" cy="16.2" r="2.4"/><path d="M19.8 16.2V8.2l1.9.7"/>'),
  stats: wwStroke('<path d="M4.5 19.8h15"/><path d="M7.4 19.8v-5.4M12 19.8V9.4M16.6 19.8V6.4"/><path d="m6 7.6 3-2 3 1.6 4.4-3" stroke-width="1.5"/>'),
  settings: wwStroke('<circle cx="12" cy="12" r="3.1"/><path d="M12 3.2v2.3M12 18.5v2.3M20.8 12h-2.3M5.5 12H3.2M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6M18.2 18.2l-1.6-1.6M7.4 7.4 5.8 5.8"/>'),
  queue: wwStroke('<path d="M4 6.5h12M4 11h12M4 15.5h8"/><path d="M18.4 12.4v6"/><path d="m16.2 16.4 2.2 2.2 2.2-2.2"/>'),
  eq: wwStroke('<path d="M6 5v14M12 5v14M18 5v14"/><circle cx="6" cy="9.5" r="2" fill="currentColor"/><circle cx="12" cy="15" r="2" fill="currentColor"/><circle cx="18" cy="8" r="2" fill="currentColor"/>'),
  lyrics: wwStroke('<path d="M4.5 6.5h15M4.5 11.5h11M4.5 16.5h7"/><circle cx="17.4" cy="16.4" r="1.9" fill="currentColor" stroke="none"/><path d="M19.3 16.4V10l-2.4.7"/>'),
  miniPlayer: wwStroke('<rect x="3.5" y="5" width="17" height="14" rx="3.2"/><rect x="12" y="12.2" width="6.4" height="4.8" rx="1.4" fill="currentColor" stroke="none"/>'),
  expand: wwStroke('<path d="M8.6 4.5H4.5v4.1M15.4 4.5h4.1v4.1M19.5 15.4v4.1h-4.1M8.6 19.5H4.5v-4.1"/>'),
  close: wwStroke('<path d="m6 6 12 12M18 6 6 18"/>'),
  chevronLeft: wwStroke('<path d="M14.5 5.5 8 12l6.5 6.5"/>'),
  chevronRight: wwStroke('<path d="M9.5 5.5 16 12l-6.5 6.5"/>'),
  chevronDown: wwStroke('<path d="M5.5 9.5 12 16l6.5-6.5"/>'),
  chevronUp: wwStroke('<path d="M5.5 14.5 12 8l6.5 6.5"/>'),
  plus: wwStroke('<path d="M12 5v14M5 12h14"/>'),
  check: wwStroke('<path d="m5 12.6 4.6 4.5L19 7"/>'),
  more: wwSolid('<circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/>'),
  clock: wwStroke('<circle cx="12" cy="12.4" r="8.2"/><path d="M12 7.6v4.8l3.3 2"/><path d="M9 2.6h6" stroke-width="1.7"/>'),
  star: wwSolid('<path d="m12 2.6 2.9 6.2 6.8.9-5 4.7 1.3 6.7-6-3.3-6 3.3L7.3 14.4l-5-4.7 6.8-.9z"/>'),
  sparkles: wwSolid('<path d="m11 2.8 1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7z"/><path d="m18.6 13.6 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" opacity=".75"/><path d="m5.4 14.4.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" opacity=".7"/>'),
  workshop: wwStroke('<path d="M3.2 11.6 12 4.2l8.8 7.4"/><path d="M5.6 10.7v8.7h12.8v-8.7"/><rect x="10.1" y="14.5" width="3.8" height="4.9" rx="1.2" fill="currentColor" stroke="none"/><circle cx="7.8" cy="14.3" r="1" fill="currentColor" stroke="none"/><circle cx="16.2" cy="14.3" r="1" fill="currentColor" stroke="none"/><path d="M15.9 8.8V5.4H17.8v4.2"/><path d="M12 .3l.62 1.32 1.45.2-1.05.98.26 1.42L12 3.54l-1.28.68.26-1.42-1.05-.98 1.45-.2z" fill="currentColor" stroke="none"/>'),
  headphones: wwStroke('<path d="M4.6 15v-3a7.4 7.4 0 0114.8 0v3"/><rect x="3.4" y="13.8" width="3.3" height="5.6" rx="1.6"/><rect x="17.3" y="13.8" width="3.3" height="5.6" rx="1.6"/>'),
  album: wwStroke('<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="2.6"/><path d="M12 5.4v1.6M12 17v1.6" stroke-width="1.4"/>'),
  artist: wwStroke('<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20.2c.7-3.5 3.5-5.4 7.2-5.4s6.5 1.9 7.2 5.4"/>'),
  store: wwStroke('<path d="M4.6 8.4h14.8l-1.1 11.2H5.7z"/><path d="M8.8 8.4V6.6a3.2 3.2 0 016.4 0v1.8"/><path d="M9.4 12.2c.9 1 1.7 1.4 2.6 1.4s1.7-.4 2.6-1.4" stroke-width="1.5"/>'),
  radio: wwStroke('<circle cx="12" cy="12" r="2.2"/><path d="M8.4 8.4a5.1 5.1 0 000 7.2M15.6 15.6a5.1 5.1 0 000-7.2M5.7 5.7a8.9 8.9 0 000 12.6M18.3 18.3a8.9 8.9 0 000-12.6"/>'),
  podcast: wwStroke('<rect x="9.3" y="3.8" width="5.4" height="9.4" rx="2.7"/><path d="M6.4 11.2a5.6 5.6 0 0011.2 0"/><path d="M12 16.8v3.4M9.6 20.2h4.8"/>'),
  download: wwStroke('<path d="M12 4.5v10.5M8 11l4 4 4-4M5 19h14"/>'),
  trash: wwStroke('<path d="M5 7h14M9.6 7V5h4.8v2M7.4 7l.8 12h7.6l.8-12M10.4 10.5v5.2M13.6 10.5v5.2"/>'),
  folder: wwStroke('<path d="M4 7.5A1.5 1.5 0 015.5 6h4l2 2h7A1.5 1.5 0 0120 9.5v8a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z"/>'),
  panelLeft: wwStroke('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/>'),
  chromeMinimize: wwStroke('<path d="M5 12h14"/>'),
  chromeMaximize: wwStroke('<rect x="5" y="5" width="14" height="14" rx="2.4"/>'),
  chromeRestore: wwStroke('<rect x="4.5" y="8" width="11" height="11" rx="2.2"/><path d="M8.5 8V6A1.5 1.5 0 0110 4.5h8A1.5 1.5 0 0119.5 6v8a1.5 1.5 0 01-1.5 1.5h-2"/>'),
  sun: wwStroke('<circle cx="12" cy="12" r="3.8"/><path d="M12 2.6v2.2M12 19.2v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.6 12h2.2M19.2 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>'),
  moon: wwStroke('<path d="M20.6 12.8A8.6 8.6 0 1111.2 3.4a6.8 6.8 0 009.4 9.4z"/>'),
  refresh: wwStroke('<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>'),
  list: wwStroke('<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.8" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.8" cy="17.5" r="1.2" fill="currentColor" stroke="none"/>'),
  addToQueue: wwStroke('<path d="M4 6.5h10M4 11h10M4 15.5h6"/><path d="M17.5 11.5v6M14.5 14.5h6"/>'),
  edit: wwStroke('<path d="M4.5 19.5h4l10.2-10.2-4-4L4.5 15.5z"/><path d="m13 6.8 4 4"/>'),
  info: wwStroke('<circle cx="12" cy="12" r="8.3"/><path d="M12 10.6v5.2"/><circle cx="12" cy="7.9" r="1" fill="currentColor" stroke="none"/>'),
  copy: wwStroke('<rect x="8.5" y="8.5" width="10.5" height="10.5" rx="2.2"/><path d="M15.5 8.5v-2A1.8 1.8 0 0013.7 4.7H6.5a1.8 1.8 0 00-1.8 1.8v7.2a1.8 1.8 0 001.8 1.8h2"/>'),
  pin: wwStroke('<path d="M9 4.5h6l-1 5.2 3 3.2H7l3-3.2z"/><path d="M12 12.9v6.4"/>'),
  share: wwStroke('<circle cx="6.5" cy="12" r="2.2"/><circle cx="17.5" cy="6.5" r="2.2"/><circle cx="17.5" cy="17.5" r="2.2"/><path d="m8.5 10.9 7-3.4M8.5 13.1l7 3.4"/>'),
  wand: wwStroke('<path d="M5 19 16.5 7.5"/><path d="M15.5 4.5v3M19.5 8.5h-3M19 4l-1.8 1.8M12 15.5l1.8 1.8"/>'),
  activity: wwStroke('<path d="M3.5 12h4l2.5-6.5 4 13 2.5-6.5h4"/>'),
  maximize: wwStroke('<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>'),
  minimize: wwStroke('<path d="M9 4.5v4.5H4.5M19.5 9H15V4.5M15 19.5V15h4.5M4.5 15H9v4.5"/>'),
  exitFullscreen: wwStroke('<path d="M9 4.5v4.5H4.5M19.5 9H15V4.5M15 19.5V15h4.5M4.5 15H9v4.5"/>'),
  sort: wwStroke('<path d="M7 4.5v15M4 16.5 7 19.5l3-3M17 19.5v-15M14 7.5l3-3 3 3"/>'),
  arrowLeft: wwStroke('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  arrowRight: wwStroke('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  compass: wwStroke('<circle cx="12" cy="12" r="8.4"/><path d="m15.4 8.6-1.9 4.9-4.9 1.9 1.9-4.9z"/>')
};

/* ---------------------------------------------------------------------------
   3. Spectrum bus (real audio data via LastWave.player.onSpectrum)
   ------------------------------------------------------------------------ */

var wwSpec = { bins: new Array(48).fill(0), rms: 0, lastAt: 0 };
var wwLiveFlag = false;

function wwSetLive(on) {
  var dots = document.querySelectorAll(".ww-live-dot");
  for (var i = 0; i < dots.length; i++) dots[i].classList.toggle("is-live", !!on);
}

try {
  if (LastWave && LastWave.player && typeof LastWave.player.onSpectrum === "function") {
    var wwOffSpec = LastWave.player.onSpectrum(function (frame) {
      if (wwDisposed) return;
      var bins = frame && Array.isArray(frame.bins) ? frame.bins : null;
      var rms = frame && typeof frame.rms === "number" ? frame.rms : 0;
      if (bins && bins.length) wwSpec.bins = bins;
      wwSpec.rms = rms;
      wwSpec.lastAt = performance.now();
      if (!wwLiveFlag) {
        wwLiveFlag = true;
        wwSetLive(true);
      }
      if (wwRoot.dataset.performance !== "true") {
        var eased = Math.min(1, rms * 2.4);
        wwRoot.style.setProperty("--ww-rms", eased.toFixed(2));
      }
    });
    if (typeof wwOffSpec === "function") wwCleanups.push(wwOffSpec);
  }
} catch (_) {}

wwCleanups.push(function () {
  wwRoot.style.removeProperty("--ww-rms");
});

/* ---------------------------------------------------------------------------
   4. Shared helpers
   ------------------------------------------------------------------------ */

function wwEl(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function wwNav(path) {
  try {
    if (LastWave && LastWave.nav && typeof LastWave.nav.navigate === "function") {
      LastWave.nav.navigate(path);
    }
  } catch (_) {}
}

var wwReducedMQ = null;
try {
  wwReducedMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
} catch (_) {
  wwReducedMQ = null;
}

function wwPrefersReduced() {
  return !!(wwReducedMQ && wwReducedMQ.matches);
}

function wwCanAnimate() {
  return (
    !wwDisposed &&
    wwState.motion &&
    !wwPrefersReduced() &&
    wwRoot.dataset.performance !== "true" &&
    !document.hidden
  );
}

var WW_COLORS = {
  red: "#E63946",
  redDeep: "#B3122B",
  green: "#1E9B63",
  greenDeep: "#0C4A34",
  greenLight: "#49C47E",
  gold: "#F8C24A",
  amber: "#FFB020",
  cream: "#FFF6E4",
  white: "#FFFFFF",
  sky: "#7FD8FF",
  pink: "#F7A8C4",
  orange: "#FF9A3D",
  ice: "#CFE8FF"
};

function wwReadPalette() {
  var cs = getComputedStyle(wwRoot);
  function v(name, fb) {
    var s = cs.getPropertyValue(name).trim();
    return s || fb;
  }
  return {
    red: v("--ww-red", WW_COLORS.red),
    redDeep: v("--ww-red-deep", WW_COLORS.redDeep),
    green: v("--ww-green", WW_COLORS.green),
    greenDeep: v("--ww-green-deep", WW_COLORS.greenDeep),
    greenLight: v("--ww-green-light", WW_COLORS.greenLight),
    gold: v("--ww-gold", WW_COLORS.gold),
    amber: v("--ww-amber", WW_COLORS.amber),
    cream: v("--ww-cream", WW_COLORS.cream),
    white: v("--ww-snow", WW_COLORS.white),
    sky: v("--ww-sky", WW_COLORS.sky),
    pink: v("--ww-pink", WW_COLORS.pink),
    orange: v("--ww-orange", WW_COLORS.orange),
    ice: v("--ww-ice", WW_COLORS.ice)
  };
}
var wwPalette = wwReadPalette();

function wwHexRgba(hex, a) {
  var h = String(hex || "#ffffff").replace("#", "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  var n = parseInt(h, 16);
  if (isNaN(n)) return "rgba(255,255,255," + a + ")";
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
}

function wwRng(seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    var t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Inline decorative SVGs (static strings, safe to inject) */
var WW_DECO = {
  holly:
    '<svg viewBox="0 0 72 44" aria-hidden="true" focusable="false">' +
    '<path d="M34 26C24 8 10 6 3 12c9 2 12 8 8 15 10 4 19 2 23-1z" fill="#1E9B63"/>' +
    '<path d="M38 26c10-18 24-20 31-14-9 2-12 8-8 15-10 4-19 2-23-1z" fill="#49C47E"/>' +
    '<path d="M30 28C18 24 8 30 9 38c8-4 14-3 18 1 5-3 6-8 3-11z" fill="#157A50"/>' +
    '<circle cx="34" cy="27" r="5" fill="#E63946"/><circle cx="42" cy="32" r="4" fill="#E63946"/><circle cx="29" cy="34" r="4" fill="#E63946"/>' +
    '<circle cx="32.5" cy="25.5" r="1.6" fill="#fff" opacity=".65"/><circle cx="40.5" cy="30.6" r="1.2" fill="#fff" opacity=".55"/>' +
    "</svg>",
  hollySingle:
    '<svg viewBox="0 0 32 24" aria-hidden="true" focusable="false">' +
    '<path d="M14 13C8 4 2 4 1 8c4 1 5 4 3 7 5 2 8 1 10-2z" fill="#1E9B63"/>' +
    '<path d="M18 13C24 4 30 4 31 8c-4 1-5 4-3 7-5 2-8 1-10-2z" fill="#49C47E"/>' +
    '<circle cx="16" cy="13" r="3.2" fill="#E63946"/><circle cx="20" cy="17" r="2.6" fill="#E63946"/><circle cx="13" cy="17.6" r="2.4" fill="#E63946"/>' +
    "</svg>",
  star:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M12 1.8l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 16.9 6.1 20l1.2-6.6L2.4 8.8l6.7-.9z" fill="#F8C24A" stroke="#C98A1B" stroke-width="1" stroke-linejoin="round"/>' +
    '<path d="M12 4.6l1.9 4 4.4.6-3.2 3 .8 4.3-3.9-2.1" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>' +
    "</svg>",
  snowflake:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">' +
    '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M12 6l2.6-2.6M12 6 9.4 3.4M12 18l2.6 2.6M12 18l-2.6 2.6M6.6 10.6 3.4 10.8M6.6 10.6l-.4-2.9M17.4 13.4l3.2-.2M17.4 13.4l.4 2.9M17.4 10.6l3.2.2M17.4 10.6l.4-2.9M6.6 13.4l-3.2.2M6.6 13.4l-.4 2.9"/></svg>',
  ornament:
    '<svg viewBox="0 0 28 38" aria-hidden="true" focusable="false">' +
    '<rect x="10.5" y="1.5" width="7" height="4.6" rx="1.4" fill="#F8C24A"/><path d="M14 6v4" stroke="#F8C24A" stroke-width="2"/>' +
    '<circle cx="14" cy="22" r="12" fill="currentColor"/><ellipse cx="9.6" cy="17" rx="3.2" ry="2" fill="#fff" opacity=".6" transform="rotate(-32 9.6 17)"/>' +
    '<path d="M5 27.5c5 3.2 13 3.2 18 0" fill="none" stroke="#fff" stroke-width="1.6" opacity=".4"/>' +
    "</svg>",
  bow:
    '<svg viewBox="0 0 64 40" aria-hidden="true" focusable="false">' +
    '<path d="M30 20C20 4 4 2 3 12c-1 8 14 12 27 10z" fill="currentColor"/>' +
    '<path d="M34 20C44 4 60 2 61 12c1 8-14 12-27 10z" fill="currentColor"/>' +
    '<path d="M29 23 18 39l9-4 3-8z" fill="currentColor" opacity=".85"/><path d="M35 23l11 16-9-4-3-8z" fill="currentColor" opacity=".85"/>' +
    '<ellipse cx="32" cy="21" rx="6.5" ry="7.5" fill="currentColor"/><ellipse cx="30" cy="18.5" rx="2" ry="2.6" fill="#fff" opacity=".45"/>' +
    "</svg>",
  bell:
    '<svg viewBox="0 0 32 36" aria-hidden="true" focusable="false">' +
    '<path d="M16 3c-6.6 0-10 4.8-10 11.4 0 5.6-2.2 8.6-4 10.6h28c-1.8-2-4-5-4-10.6C26 7.8 22.6 3 16 3z" fill="currentColor"/>' +
    '<circle cx="16" cy="29.5" r="4" fill="#B3122B"/><circle cx="16" cy="28.6" r="1.4" fill="#fff" opacity=".6"/>' +
    '<path d="M11.5 8.4C12.6 6.6 14.2 5.6 16 5.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>' +
    "</svg>",
  candy:
    '<svg viewBox="0 0 28 40" aria-hidden="true" focusable="false">' +
    '<path d="M9 37V16a7 7 0 0114 0v4" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>' +
    '<path d="M9 37V16a7 7 0 0114 0v4" fill="none" stroke="#E63946" stroke-width="7" stroke-dasharray="5 5"/>' +
    "</svg>",
  tree:
    '<svg viewBox="0 0 32 40" aria-hidden="true" focusable="false">' +
    '<rect x="13.6" y="30" width="4.8" height="8" rx="1.6" fill="#7A4A22"/>' +
    '<path d="M16 3c1 0 8.6 11 8.6 11h-3.2L26 23h-3.6L28 32H4l5.6-9H6l4.6-9H7.4z" fill="#1E9B63"/>' +
    '<circle cx="12" cy="18" r="1.7" fill="#F8C24A"/><circle cx="19" cy="25" r="1.8" fill="#E63946"/><circle cx="13" cy="27" r="1.7" fill="#fff"/><circle cx="18.4" cy="13" r="1.5" fill="#E63946"/>' +
    '<path d="m16 2 1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.5-2.5 1.5.6-2.8-2.1-1.9 2.8-.3z" fill="#F8C24A"/>' +
    "</svg>",
  wreath:
    '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
    '<circle cx="20" cy="20" r="13" fill="none" stroke="#157A50" stroke-width="7"/>' +
    '<circle cx="20" cy="20" r="13" fill="none" stroke="#49C47E" stroke-width="7" stroke-dasharray="2 6" stroke-linecap="round"/>' +
    '<circle cx="11" cy="12" r="1.6" fill="#E63946"/><circle cx="29" cy="12" r="1.6" fill="#E63946"/><circle cx="30" cy="27" r="1.5" fill="#F8C24A"/>' +
    '<path d="M15 31c2-4 8-4 10 0l-3 4-4 0z" fill="#E63946"/><circle cx="20" cy="32.4" r="2" fill="#B3122B"/>' +
    "</svg>",
  gift:
    '<svg viewBox="0 0 36 36" aria-hidden="true" focusable="false">' +
    '<rect x="4" y="13" width="28" height="20" rx="3" fill="#E63946"/><rect x="3" y="10" width="30" height="7" rx="2.4" fill="#B3122B"/>' +
    '<rect x="15.6" y="10" width="4.8" height="23" fill="#F8C24A"/><rect x="3" y="22" width="30" height="4" fill="#F8C24A"/>' +
    '<ellipse cx="12" cy="7.4" rx="5.8" ry="3.6" fill="#F8C24A" transform="rotate(-22 12 7.4)"/>' +
    '<ellipse cx="24" cy="7.4" rx="5.8" ry="3.6" fill="#F8C24A" transform="rotate(22 24 7.4)"/>' +
    '<circle cx="18" cy="9.6" r="3.2" fill="#FFD36B"/></svg>'
};

/* ---------------------------------------------------------------------------
   5. Christmas countdown + festive clock
   ------------------------------------------------------------------------ */

function wwCountdownParts(now) {
  var year = now.getFullYear();
  var target = new Date(year, 11, 25, 0, 0, 0, 0);
  var endOfDay = new Date(year, 11, 25, 23, 59, 59, 999);
  if (now.getTime() > endOfDay.getTime()) {
    target = new Date(year + 1, 11, 25, 0, 0, 0, 0);
  }
  var diff = Math.max(0, target.getTime() - now.getTime());
  var total = Math.floor(diff / 1000);
  var d = Math.floor(total / 86400);
  total -= d * 86400;
  var h = Math.floor(total / 3600);
  total -= h * 3600;
  var m = Math.floor(total / 60);
  var s = total - m * 60;
  return {
    d: d,
    h: h,
    m: m,
    s: s,
    year: target.getFullYear(),
    day: now.getMonth() === 11 && now.getDate() === 25
  };
}

function wwPad2(n) {
  return n < 10 ? "0" + n : String(n);
}

var WW_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var WW_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function wwUpdateCountdown() {
  if (wwDisposed) return;
  var now = new Date();
  var parts = wwCountdownParts(now);
  var vals = { d: String(parts.d), h: wwPad2(parts.h), m: wwPad2(parts.m), s: wwPad2(parts.s) };
  var nodes = document.querySelectorAll("[data-ww-cd]");
  for (var i = 0; i < nodes.length; i++) {
    var key = nodes[i].getAttribute("data-ww-cd");
    var next = vals[key];
    if (next !== undefined && nodes[i].textContent !== next) nodes[i].textContent = next;
  }
  var caps = document.querySelectorAll("[data-ww-cd-cap]");
  var capText = parts.day ? "Merry Christmas!" : "Santa arrives in";
  for (var c = 0; c < caps.length; c++) {
    if (caps[c].textContent !== capText) caps[c].textContent = capText;
  }
  var years = document.querySelectorAll("[data-ww-cd-year]");
  var yt = parts.day ? "Merry Christmas " + now.getFullYear() : "December 25, " + parts.year;
  for (var y = 0; y < years.length; y++) {
    if (years[y].textContent !== yt) years[y].textContent = yt;
  }

  // Festive clock
  var timeEls = document.querySelectorAll("[data-ww-clock]");
  var hhmm = wwPad2(now.getHours()) + ":" + wwPad2(now.getMinutes());
  for (var t = 0; t < timeEls.length; t++) {
    if (timeEls[t].textContent !== hhmm) timeEls[t].textContent = hhmm;
  }
  var secEls = document.querySelectorAll("[data-ww-clock-sec]");
  var ss = wwPad2(now.getSeconds());
  for (var q = 0; q < secEls.length; q++) {
    if (secEls[q].textContent !== ss) secEls[q].textContent = ss;
  }
  var dateEls = document.querySelectorAll("[data-ww-clock-date]");
  var dt = WW_WEEKDAYS[now.getDay()] + ", " + now.getDate() + " " + WW_MONTHS[now.getMonth()];
  for (var e = 0; e < dateEls.length; e++) {
    if (dateEls[e].textContent !== dt) dateEls[e].textContent = dt;
  }
}

var wwCountTimer = 0;
try {
  wwCountTimer = setInterval(wwUpdateCountdown, 1000);
  wwCleanups.push(function () {
    if (wwCountTimer) clearInterval(wwCountTimer);
    wwCountTimer = 0;
  });
} catch (_) {}

/* ---------------------------------------------------------------------------
   6. Snowfall — layered canvas flakes, optional, motion + performance guards
   ------------------------------------------------------------------------ */

var wwSnowSync = null;
var wwSnow = (function () {
  var canvas = null;
  var ctx = null;
  var flakes = [];
  var w = 0;
  var h = 0;
  var dpr = 1;
  var raf = 0;
  var last = 0;
  var disposed = false;

  function canRun() {
    return (
      !disposed &&
      !wwDisposed &&
      wwState.snow &&
      wwState.motion &&
      !wwPrefersReduced() &&
      wwRoot.dataset.performance !== "true" &&
      !document.hidden
    );
  }

  function ensure() {
    if (canvas) return true;
    if (!document.body) return false;
    canvas = document.createElement("canvas");
    canvas.className = "ww-snow";
    canvas.setAttribute("aria-hidden", "true");
    ctx = canvas.getContext("2d");
    document.body.appendChild(canvas);
    resize();
    return true;
  }

  function seed() {
    var count = Math.max(40, Math.min(110, Math.round((w * h) / 24000)));
    flakes = [];
    for (var i = 0; i < count; i++) {
      var big = i % 7 === 0;
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: big ? 2.2 + Math.random() * 1.8 : 1 + Math.random() * 1.8,
        v: big ? 34 + Math.random() * 26 : 14 + Math.random() * 26,
        drift: 10 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        a: big ? 0.45 + Math.random() * 0.4 : 0.3 + Math.random() * 0.5,
        star: big && Math.random() < 0.5
      });
    }
  }

  function resize() {
    if (!canvas) return;
    w = Math.max(1, window.innerWidth || wwRoot.clientWidth || 1280);
    h = Math.max(1, window.innerHeight || wwRoot.clientHeight || 800);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!flakes.length) seed();
    else {
      for (var i = 0; i < flakes.length; i++) {
        if (flakes[i].x > w) flakes[i].x = Math.random() * w;
        if (flakes[i].y > h) flakes[i].y = Math.random() * h;
      }
    }
  }

  function clear() {
    if (ctx && canvas) ctx.clearRect(0, 0, w, h);
  }

  function drawFlake(f, ts) {
    ctx.globalAlpha = f.a;
    ctx.fillStyle = "#ffffff";
    if (f.star) {
      var rr = f.r * 1.6;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(ts * 0.0006 + f.phase);
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -rr);
      }
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(ts) {
    raf = 0;
    if (!canRun()) {
      clear();
      return;
    }
    if (!last) last = ts;
    var dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
    last = ts;
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.v * dt;
        f.x += Math.sin(f.phase + f.y * 0.014) * f.drift * dt;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
        if (f.x < -8) f.x = w + 8;
        if (f.x > w + 8) f.x = -8;
        drawFlake(f, ts);
      }
      ctx.globalAlpha = 1;
    }
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    if (disposed || wwDisposed) return;
    if (canRun()) {
      if (!ensure()) return;
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    } else {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      clear();
    }
  }

  function onResize() {
    if (!canvas) return;
    resize();
    sync();
  }
  function onVis() {
    sync();
  }
  function onMQ() {
    sync();
  }

  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  try {
    if (wwReducedMQ) {
      if (wwReducedMQ.addEventListener) wwReducedMQ.addEventListener("change", onMQ);
      else if (wwReducedMQ.addListener) wwReducedMQ.addListener(onMQ);
    }
  } catch (_) {}

  var destroy = function () {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVis);
    try {
      if (wwReducedMQ) {
        if (wwReducedMQ.removeEventListener) wwReducedMQ.removeEventListener("change", onMQ);
        else if (wwReducedMQ.removeListener) wwReducedMQ.removeListener(onMQ);
      }
    } catch (_) {}
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    ctx = null;
    flakes = [];
  };

  return { sync: sync, destroy: destroy };
})();
wwSnowSync = wwSnow.sync;
wwSnow.sync();
wwCleanups.push(function () {
  wwSnow.destroy();
});

/* ---------------------------------------------------------------------------
   7. Snow globe — a tiny North Pole village under glass
   ------------------------------------------------------------------------ */

function wwGlobeSvg(uid) {
  var u = "wwg" + String(uid || "a");
  function id(n) {
    return u + "-" + n;
  }
  var out = [];
  out.push('<svg class="ww-globe-svg" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs>');
  out.push('<clipPath id="' + id("clip") + '"><circle cx="100" cy="100" r="86"/></clipPath>');
  out.push('<linearGradient id="' + id("sky") + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B2A66"/><stop offset="0.55" stop-color="#4B3D8A"/><stop offset="0.85" stop-color="#B25B86"/><stop offset="1" stop-color="#F0A28A"/></linearGradient>');
  out.push('<linearGradient id="' + id("snow") + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#CFE4F7"/></linearGradient>');
  out.push('<radialGradient id="' + id("glass") + '" cx="32%" cy="24%" r="78%"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="0.32" stop-color="#FFFFFF" stop-opacity="0.08"/><stop offset="0.82" stop-color="#0B163A" stop-opacity="0.06"/><stop offset="1" stop-color="#0B163A" stop-opacity="0.38"/></radialGradient>');
  out.push('</defs><circle cx="100" cy="100" r="86" fill="url(#' + id("sky") + ')"/><g clip-path="url(#' + id("clip") + ')">');
  // stars + moon
  var stars = [[42, 52, 1.4], [64, 38, 1.1], [86, 58, 1.2], [146, 42, 1.3], [160, 66, 1], [52, 82, 1], [120, 34, 1], [74, 74, 0.9]];
  stars.forEach(function (s) {
    out.push('<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#FFF6E4" opacity="0.85"/>');
  });
  out.push('<circle cx="146" cy="56" r="17" fill="#FFF0C2"/><circle cx="152" cy="52" r="14" fill="url(#' + id("sky") + ')" opacity="0.86"/>');
  // back hill + decorated tree
  out.push('<path d="M14 132 C44 112 78 124 108 120 C140 116 166 128 190 122 L200 200 L0 200 Z" fill="url(#' + id("snow") + ')"/>');
  out.push('<rect x="70" y="136" width="9" height="16" rx="2" fill="#6B3F24"/>');
  out.push('<path d="M74.5 58 Q90 78 96 104 L53 104 Q59 78 74.5 58 Z" fill="#1E9B63"/>');
  out.push('<path d="M74.5 82 Q96 100 106 124 L43 124 Q53 100 74.5 82 Z" fill="#157A50"/>');
  out.push('<path d="M74.5 58 Q90 78 96 104 M74.5 82 Q96 100 106 124" fill="none" stroke="#EAF6FF" stroke-width="4" stroke-linecap="round" opacity="0.85"/>');
  out.push('<path d="M51 106 Q74 116 98 106 M43 126 Q74 138 106 126" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" opacity="0.9"/>');
  out.push('<circle cx="63" cy="96" r="3.4" fill="#E63946"/><circle cx="84" cy="92" r="3.2" fill="#F8C24A"/><circle cx="72" cy="112" r="3.6" fill="#7FD8FF"/><circle cx="92" cy="116" r="3.2" fill="#F7A8C4"/><circle cx="58" cy="120" r="3.2" fill="#F8C24A"/>');
  out.push('<path d="m74.5 46 2.8 5.9 6.4.8-4.7 4.5 1.2 6.4-5.7-3.1-5.7 3.1 1.2-6.4-4.7-4.5 6.4-.8z" fill="#F8C24A"/>');
  out.push('<circle cx="74.5" cy="55" r="12" fill="#F8C24A" opacity="0.22"/>');
  // house right
  out.push('<path d="M118 126 L146 104 L174 126 Z" fill="#E9F3FF"/><path d="M118 126 L146 104 L174 126" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round"/>');
  out.push('<rect x="124" y="126" width="40" height="30" rx="2" fill="#B4433F"/>');
  out.push('<rect x="131" y="134" width="10" height="11" rx="1.5" fill="#FFD77A"/><rect x="147" y="134" width="10" height="11" rx="1.5" fill="#FFD77A"/>');
  out.push('<rect x="140" y="142" width="9" height="14" rx="1.5" fill="#0F5C42"/>');
  out.push('<rect x="152" y="106" width="6" height="14" fill="#7A4030"/><rect x="150" y="103" width="10" height="4" rx="1.5" fill="#FFFFFF"/>');
  // snowman left
  out.push('<ellipse cx="38" cy="150" rx="18" ry="5" fill="#BFD9F0" opacity="0.55"/>');
  out.push('<circle cx="38" cy="140" r="9.5" fill="#FFFFFF"/><circle cx="38" cy="127" r="7.4" fill="#FFFFFF"/><circle cx="38" cy="117" r="5.8" fill="#FFFFFF"/>');
  out.push('<circle cx="36" cy="116" r="1" fill="#2A1B14"/><circle cx="40" cy="116" r="1" fill="#2A1B14"/><path d="M38 118.4l5.6 1.4-5.6 1.4z" fill="#FF8A3D"/>');
  out.push('<rect x="32" y="109" width="12" height="2.6" rx="1" fill="#2A1B14"/><rect x="34.4" y="102" width="7.2" height="7.6" rx="1" fill="#2A1B14"/>');
  out.push('<path d="M31 121.6 Q38 124.4 45 121.6 L45 125 Q38 127.6 31 125 Z" fill="#E63946"/><path d="M43 125l2.6 8-3 .8-1.4-8z" fill="#E63946"/>');
  // gift + snowman front
  out.push('<ellipse cx="106" cy="160" rx="12" ry="3.4" fill="#B8D4EC" opacity="0.6"/>');
  out.push('<rect x="94" y="148" width="22" height="17" rx="2.4" fill="#E63946"/><rect x="102.6" y="148" width="4.8" height="17" fill="#F8C24A"/><rect x="94" y="153.6" width="22" height="3.2" fill="#F8C24A"/>');
  out.push('<ellipse cx="101" cy="146.6" rx="4.4" ry="2.6" fill="#F8C24A" transform="rotate(-20 101 146.6)"/><ellipse cx="109" cy="146.6" rx="4.4" ry="2.6" fill="#F8C24A" transform="rotate(20 109 146.6)"/>');
  // front snow drift
  out.push('<path d="M14 164 C40 154 76 164 104 160 C134 156 164 166 190 158 L200 200 L0 200 Z" fill="#FFFFFF"/>');
  out.push('<ellipse cx="88" cy="170" rx="46" ry="5" fill="#D7E8FA" opacity="0.8"/>');
  out.push('</g>');
  // glass sheen + rim
  out.push('<circle cx="100" cy="100" r="86" fill="url(#' + id("glass") + ')"/>');
  out.push('<path d="M38 62 A74 74 0 0 1 82 27" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity="0.55"/>');
  out.push('<path d="M30 86 A72 72 0 0 1 35 70" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.4"/>');
  out.push('<circle cx="100" cy="100" r="86" fill="none" stroke="#EAF6FF" stroke-width="4" opacity="0.85"/>');
  out.push('<circle cx="100" cy="100" r="90" fill="none" stroke="#7FC8F0" stroke-width="3" opacity="0.35"/>');
  out.push("</svg>");
  return out.join("");
}

function wwBuildGlobe(big, uid) {
  var wrap = wwEl("div", "ww-globe" + (big ? " ww-globe-big" : ""));
  wrap.setAttribute("aria-hidden", "true");
  var glass = wwEl("div", "ww-globe-glass");
  glass.innerHTML = wwGlobeSvg(uid || "a");
  for (var i = 0; i < 12; i++) glass.appendChild(wwEl("span", "ww-flake"));
  var base = wwEl("div", "ww-globe-base");
  var plaque = wwEl("span", "ww-globe-plaque", "North Pole");
  base.appendChild(plaque);
  wrap.append(glass, base);
  return wrap;
}

/* ---------------------------------------------------------------------------
   8. Canvas glow sprites + shared visualiser engine
   ------------------------------------------------------------------------ */

var wwGlowCache = {};
function wwGlowSprite(color) {
  if (wwGlowCache[color]) return wwGlowCache[color];
  var c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  var g = c.getContext("2d");
  if (g) {
    var rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, wwHexRgba(color, 0.85));
    rg.addColorStop(0.35, wwHexRgba(color, 0.42));
    rg.addColorStop(1, wwHexRgba(color, 0));
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
  }
  wwGlowCache[color] = c;
  return c;
}

function wwGlow(ctx, x, y, r, color, alpha) {
  var sp = wwGlowSprite(color);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function wwRoundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wwStarPath(ctx, x, y, r, inner) {
  ctx.beginPath();
  for (var k = 0; k < 10; k++) {
    var ang = -Math.PI / 2 + (k * Math.PI) / 5;
    var rad = k % 2 === 0 ? r : r * inner;
    var px = x + Math.cos(ang) * rad;
    var py = y + Math.sin(ang) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

var wwVizJobs = new Set();
var wwVizRaf = 0;
var wwVizLast = 0;

function wwPaintStatic() {
  wwVizJobs.forEach(function (job) {
    if (!job.canvas.isConnected) return;
    if (job.fit) job.fit();
    if (!job.w || !job.h) return;
    var ctx = job.canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(job.dpr, 0, 0, job.dpr, 0, 0);
    ctx.clearRect(0, 0, job.w, job.h);
    job.draw(ctx, job.w, job.h, 0, true);
  });
  if (wwLiveFlag) {
    wwLiveFlag = false;
    wwSetLive(false);
  }
}

function wwVizFrame(ts) {
  wwVizRaf = 0;
  if (wwDisposed) return;
  if (!wwCanAnimate()) {
    wwPaintStatic();
    return;
  }
  if (!wwVizLast) wwVizLast = ts;
  var dt = Math.min(0.05, Math.max(0.001, (ts - wwVizLast) / 1000));
  wwVizLast = ts;
  var idle = performance.now() - wwSpec.lastAt > 650;
  var any = false;
  wwVizJobs.forEach(function (job) {
    if (!job.canvas.isConnected) return;
    if (job.fit) job.fit();
    if (!job.w || !job.h) return;
    any = true;
    var ctx = job.canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(job.dpr, 0, 0, job.dpr, 0, 0);
    ctx.clearRect(0, 0, job.w, job.h);
    job.draw(ctx, job.w, job.h, dt, idle);
  });
  if (wwLiveFlag && idle) {
    wwLiveFlag = false;
    wwSetLive(false);
  }
  if (any && wwCanAnimate()) {
    wwVizRaf = requestAnimationFrame(wwVizFrame);
  } else {
    wwVizLast = 0;
  }
}

function wwEnsureVizLoop() {
  if (wwDisposed) return;
  if (!wwCanAnimate()) {
    wwPaintStatic();
    return;
  }
  if (wwVizRaf) return;
  wwVizLast = 0;
  wwVizRaf = requestAnimationFrame(wwVizFrame);
}

function wwMakeJob(canvas, draw) {
  var job = {
    canvas: canvas,
    draw: draw,
    fit: null,
    ro: null,
    w: 0,
    h: 0,
    dpr: 1
  };
  job.fit = function () {
    var cw = canvas.clientWidth;
    var ch = canvas.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    var ww = Math.max(1, Math.round(cw));
    var hh = Math.max(1, Math.round(ch));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (job.w === ww && job.h === hh && job.dpr === dpr) return;
    job.w = ww;
    job.h = hh;
    job.dpr = dpr;
    canvas.width = Math.round(ww * dpr);
    canvas.height = Math.round(hh * dpr);
  };
  try {
    if (window.ResizeObserver) {
      job.ro = new ResizeObserver(job.fit);
      job.ro.observe(canvas);
    }
  } catch (_) {}
  wwVizJobs.add(job);
  job.fit();
  if (!wwCanAnimate()) wwPaintStatic();
  else wwEnsureVizLoop();
  return job;
}

function wwDropJob(job) {
  if (!job) return;
  wwVizJobs.delete(job);
  try {
    if (job.ro) job.ro.disconnect();
  } catch (_) {}
}

/* ---- 8a. The big decorated Music Tree (canvas, audio-reactive) ---- */

function wwCreateTreeJob(canvas) {
  var TIERS = 5;
  var rng = wwRng(20261225);
  var ornaments = [];
  for (var ti = 0; ti < TIERS; ti++) {
    var count = 3 + ti;
    for (var k = 0; k < count; k++) {
      ornaments.push({
        tier: ti,
        f: rng(),
        x: (rng() * 2 - 1) * 0.72,
        r: 0.55 + rng() * 0.45,
        col: ["red", "gold", "white", "sky", "pink", "red", "gold"][Math.floor(rng() * 7)],
        ph: rng() * 6.28
      });
    }
  }
  var twinkles = [];
  for (var s = 0; s < 10; s++) {
    twinkles.push({ x: rng(), y: rng(), r: 1.2 + rng() * 1.8, ph: rng() * 6.28 });
  }
  var N = 12;
  var target = new Float32Array(N);
  var cur = new Float32Array(N);

  function drawGift(ctx, x, y, gw, gh, box, ribbon) {
    ctx.fillStyle = box;
    wwRoundRect(ctx, x - gw / 2, y - gh, gw, gh, 3);
    ctx.fill();
    ctx.fillStyle = ribbon;
    ctx.fillRect(x - gw * 0.075, y - gh, gw * 0.15, gh);
    ctx.fillRect(x - gw / 2, y - gh * 0.64, gw, gh * 0.14);
    ctx.fillStyle = box;
    wwRoundRect(ctx, x - gw * 0.57, y - gh - gh * 0.17, gw * 1.14, gh * 0.24, 3);
    ctx.fill();
    ctx.fillStyle = ribbon;
    ctx.fillRect(x - gw * 0.075, y - gh - gh * 0.17, gw * 0.15, gh * 0.24);
    ctx.beginPath();
    ctx.ellipse(x - gw * 0.13, y - gh - gh * 0.26, gw * 0.14, gh * 0.1, -0.45, 0, 6.3);
    ctx.ellipse(x + gw * 0.13, y - gh - gh * 0.26, gw * 0.14, gh * 0.1, 0.45, 0, 6.3);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - gh - gh * 0.2, gw * 0.075, 0, 6.3);
    ctx.fill();
  }

  function tierScallop(ctx, cx, tTop, tBot, half) {
    var hgt = tBot - tTop;
    ctx.beginPath();
    ctx.moveTo(cx, tTop);
    ctx.quadraticCurveTo(cx + half * 0.52, tTop + hgt * 0.66, cx + half, tBot - hgt * 0.07);
    var n = 3;
    for (var i = 0; i < n; i++) {
      var x1 = cx + half - (2 * half / n) * i;
      var x2 = cx + half - (2 * half / n) * (i + 1);
      ctx.quadraticCurveTo((x1 + x2) / 2, tBot + hgt * 0.16, x2, tBot - hgt * 0.04);
    }
    ctx.quadraticCurveTo(cx - half * 0.52, tTop + hgt * 0.66, cx, tTop);
    ctx.closePath();
  }

  function draw(ctx, w, h, dt, idle) {
    var p = wwPalette;
    var t = performance.now() / 1000;
    var cx = w / 2;
    var groundY = h - 2;
    var giftH = Math.max(16, h * 0.155);
    var treeBase = groundY - giftH * 0.5;
    var topY = Math.max(14, h * 0.085);
    var treeH = treeBase - topY;
    var maxHalf = Math.min(w * 0.40, treeH * 0.42);
    var ease = dt > 0 ? 1 - Math.exp(-dt * 8) : 1;

    // spectrum energy per horizontal band (bass at the trunk, highs at the tip)
    for (var i = 0; i < N; i++) {
      var distN = Math.abs((i - (N - 1) / 2) / ((N - 1) / 2 || 1));
      var b0 = Math.floor(distN * 28);
      var b1 = Math.max(b0 + 2, Math.floor(distN * 34) + 2);
      var sum = 0;
      for (var b = b0; b < b1 && b < wwSpec.bins.length; b++) sum += wwSpec.bins[b] || 0;
      var energy = idle ? 0 : Math.min(1, (sum / (b1 - b0)) * 1.35 + wwSpec.rms * 0.22);
      target[i] = energy;
      cur[i] += (energy - cur[i]) * ease;
    }
    function energyAt(u) {
      var idx = Math.round(((u + 1) / 2) * (N - 1));
      idx = Math.max(0, Math.min(N - 1, idx));
      return cur[idx];
    }
    var rms = idle ? 0 : Math.min(1, wwSpec.rms * 2.1);

    // snowy ground mound
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.ellipse(cx, groundY, maxHalf * 1.42, Math.max(6, giftH * 0.38), 0, 0, 6.3);
    ctx.fill();

    // festive glow behind the tree
    wwGlow(ctx, cx, topY + treeH * 0.46, maxHalf * 1.7, p.gold, 0.16 + 0.1 * rms);

    // trunk
    ctx.fillStyle = "#6B3F24";
    wwRoundRect(ctx, cx - treeH * 0.035, treeBase - treeH * 0.07, treeH * 0.07, treeH * 0.16, 3);
    ctx.fill();

    // tiers from the bottom up
    var tierGeom = [];
    for (var ti2 = 0; ti2 < TIERS; ti2++) {
      var tTop = topY + treeH * (0.07 + ti2 * 0.152);
      var tBot = topY + treeH * (0.318 + ti2 * 0.152);
      var half = maxHalf * (0.27 + 0.185 * ti2);
      tierGeom.push({ top: tTop, bot: tBot, half: half });
    }
    for (var tj = TIERS - 1; tj >= 0; tj--) {
      var g = tierGeom[tj];
      var lg = ctx.createLinearGradient(cx - g.half, g.top, cx + g.half, g.bot);
      lg.addColorStop(0, idle ? "#2BA96D" : "#33BE7C");
      lg.addColorStop(0.5, "#158C5B");
      lg.addColorStop(1, "#0A5540");
      ctx.fillStyle = lg;
      tierScallop(ctx, cx, g.top, g.bot, g.half);
      ctx.fill();
      // snow rim along the scalloped bottom
      ctx.strokeStyle = "rgba(255,255,255,0.94)";
      ctx.lineWidth = Math.max(2, treeH * 0.012);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + g.half, g.bot - (g.bot - g.top) * 0.07);
      for (var si = 0; si < 3; si++) {
        var sx1 = cx + g.half - (2 * g.half / 3) * si;
        var sx2 = cx + g.half - (2 * g.half / 3) * (si + 1);
        ctx.quadraticCurveTo((sx1 + sx2) / 2, g.bot + (g.bot - g.top) * 0.16, sx2, g.bot - (g.bot - g.top) * 0.04);
      }
      ctx.stroke();
      // snow dust on the upper left slope
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = Math.max(1.4, treeH * 0.007);
      ctx.beginPath();
      ctx.moveTo(cx - g.half * 0.22, g.top + (g.bot - g.top) * 0.42);
      ctx.quadraticCurveTo(cx - g.half * 0.45, g.top + (g.bot - g.top) * 0.62, cx - g.half * 0.62, g.bot - (g.bot - g.top) * 0.16);
      ctx.stroke();
    }

    // light strings (three swags)
    var lightCols = [p.red, p.gold, p.sky, p.white, p.pink, p.greenLight, p.orange];
    for (var gi = 0; gi < 3; gi++) {
      var yLine = topY + treeH * (0.275 + gi * 0.185);
      var sag = treeH * 0.058;
      var frac = (yLine - topY) / treeH;
      var span = maxHalf * Math.min(1, Math.max(0.16, (frac - 0.02) / 0.86)) * 0.9;
      ctx.strokeStyle = "rgba(255,240,200,0.5)";
      ctx.lineWidth = Math.max(1, treeH * 0.006);
      ctx.beginPath();
      ctx.moveTo(cx - span, yLine - treeH * 0.03);
      ctx.quadraticCurveTo(cx, yLine + sag * 2 - treeH * 0.03, cx + span, yLine - treeH * 0.03);
      ctx.stroke();
      var bulbs = 7 + gi;
      for (var bi = 0; bi < bulbs; bi++) {
        var u = (bi / (bulbs - 1)) * 2 - 1;
        var bx = cx + u * span;
        var by = yLine - treeH * 0.03 + (1 - u * u) * sag;
        var col = lightCols[(bi + gi * 3) % lightCols.length];
        var e = energyAt(u);
        var tw = idle ? 0.5 + 0.28 * Math.sin(t * 1.4 + bi * 1.1 + gi * 2) : 0.42 + 0.58 * e + 0.12 * Math.sin(t * 3 + bi);
        var bright = Math.max(0.25, Math.min(1, tw));
        var br = Math.max(2.4, treeH * 0.016) * (1 + 0.25 * e);
        wwGlow(ctx, bx, by, br * 5, col, 0.55 * bright);
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.45 + 0.55 * bright;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, 6.3);
        ctx.fill();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(bx - br * 0.3, by - br * 0.32, br * 0.3, 0, 6.3);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // baubles
    for (var oi = 0; oi < ornaments.length; oi++) {
      var o = ornaments[oi];
      var tg = tierGeom[o.tier];
      var oy = tg.top + (tg.bot - tg.top) * (0.34 + o.f * 0.46);
      var ox = cx + o.x * tg.half * 0.86;
      var orr = Math.max(2.6, treeH * 0.021) * o.r;
      var ocol = WW_COLORS[o.col] || p.gold;
      var oe = energyAt((ox - cx) / (maxHalf || 1));
      var pulse = 1 + 0.16 * oe + 0.06 * Math.sin(t * 2 + o.ph);
      wwGlow(ctx, ox, oy, orr * 4.2, ocol, 0.35 + 0.35 * oe);
      ctx.fillStyle = ocol;
      ctx.beginPath();
      ctx.arc(ox, oy, orr * pulse, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.arc(ox - orr * 0.32 * pulse, oy - orr * 0.34 * pulse, orr * 0.28, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = Math.max(1, orr * 0.22);
      ctx.beginPath();
      ctx.arc(ox, oy, orr * pulse * 0.72, 0.2, 1.4);
      ctx.stroke();
    }

    // star on top
    var starR = Math.max(9, treeH * 0.062);
    var starScale = 1 + 0.14 * rms + 0.04 * Math.sin(t * 1.8);
    var starY = topY - starR * 0.18;
    wwGlow(ctx, cx, starY, starR * 3.6, p.gold, 0.5 + 0.25 * rms);
    ctx.save();
    ctx.translate(cx, starY);
    ctx.rotate(Math.sin(t * 0.7) * 0.07);
    ctx.scale(starScale, starScale);
    ctx.fillStyle = p.gold;
    ctx.strokeStyle = "#FFE9A8";
    ctx.lineWidth = Math.max(1.2, starR * 0.1);
    wwStarPath(ctx, 0, 0, starR, 0.46);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    wwStarPath(ctx, 0, 0, starR * 0.36, 0.48);
    ctx.fill();
    ctx.restore();

    // gifts around the trunk
    var gw = Math.max(16, Math.min(w * 0.17, treeH * 0.19));
    drawGift(ctx, cx - maxHalf * 0.52, groundY - 1, gw, gw * 0.68, p.red, p.gold);
    drawGift(ctx, cx + maxHalf * 0.14, groundY, gw * 1.12, gw * 0.78, p.green, p.cream);
    drawGift(ctx, cx + maxHalf * 0.62, groundY - 1, gw * 0.84, gw * 0.58, p.gold, p.red);
    drawGift(ctx, cx - maxHalf * 0.13, groundY + 1, gw * 0.72, gw * 0.5, p.sky, p.cream);

    // twinkling snow sparkles
    for (var wi = 0; wi < twinkles.length; wi++) {
      var tw2 = twinkles[wi];
      var alpha = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.1 + tw2.ph));
      var wx = cx + (tw2.x - 0.5) * maxHalf * 2.5;
      var wy = topY + tw2.y * treeH * 0.95;
      wwGlow(ctx, wx, wy, tw2.r * 5, p.white, alpha * 0.6);
      ctx.fillStyle = "rgba(255,255,255," + (alpha * 0.95).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(wx, wy, tw2.r * 0.55, 0, 6.3);
      ctx.fill();
    }

    if (idle) wwGlow(ctx, cx, starY, starR * 3.2, p.gold, 0.35);
  }

  return wwMakeJob(canvas, draw);
}

/* ---- 8b. Fairy-light equalizer (canvas, audio-reactive) ---- */

function wwCreateSpecJob(canvas) {
  var N = 36;
  var cur = new Float32Array(N);
  var rng = wwRng(1225);
  var frost = [];
  for (var f = 0; f < 12; f++) frost.push({ x: rng(), r: 0.8 + rng() * 1.6, ph: rng() * 6.28 });

  function draw(ctx, w, h, dt, idle) {
    var p = wwPalette;
    var t = performance.now() / 1000;
    var cols = [p.red, p.gold, p.greenLight, p.sky, p.pink, p.white, p.orange];
    var padX = Math.max(4, w * 0.012);
    var gap = (w - padX * 2) / N;
    var baseY = h - 6;
    var bulbs = 8;
    var step = Math.max(4, (h - 18) / bulbs);
    var rad = Math.min(gap * 0.31, step * 0.36);
    var ease = dt > 0 ? 1 - Math.exp(-dt * 13) : 1;

    // subtle weightless glow behind
    wwGlow(ctx, w / 2, baseY - step * 3.6, w * 0.55, p.gold, idle ? 0.1 : 0.16 + 0.08 * Math.min(1, wwSpec.rms * 2));

    for (var i = 0; i < N; i++) {
      var bi = Math.round((i / (N - 1)) * (wwSpec.bins.length - 1));
      var raw = wwSpec.bins[bi] || 0;
      var v = idle ? 0 : Math.min(1, Math.pow(raw * 0.86 + wwSpec.rms * 0.16, 1.05));
      cur[i] += (v - cur[i]) * ease;
      var lit = cur[i] * bulbs;
      var x = padX + gap * i + gap / 2;
      var col = cols[i % cols.length];

      // hanging wire
      ctx.strokeStyle = "rgba(255,246,228,0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, step * 0.45);
      ctx.lineTo(x, baseY);
      ctx.stroke();

      for (var k = 0; k < bulbs; k++) {
        var y = baseY - step * (k + 0.55);
        var on;
        if (idle) {
          on = 0.14 + 0.1 * Math.sin(t * 1.5 + i * 0.55 + k * 0.9);
        } else {
          on = Math.max(0, Math.min(1, lit - k * 0.92));
          if (on <= 0) on = 0.1 + 0.05 * Math.sin(t * 1.2 + i * 0.4 + k);
        }
        if (on > 0.12) wwGlow(ctx, x, y, rad * 4.2, col, 0.5 * on);
        ctx.globalAlpha = 0.18 + 0.82 * Math.max(0, Math.min(1, on));
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, 6.3);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (on > 0.45) {
          ctx.fillStyle = "rgba(255,255,255,0.78)";
          ctx.beginPath();
          ctx.arc(x - rad * 0.3, y - rad * 0.32, rad * 0.3, 0, 6.3);
          ctx.fill();
        }
        // socket cap
        ctx.fillStyle = "rgba(255,246,228,0.3)";
        ctx.fillRect(x - rad * 0.4, y - rad * 1.75, rad * 0.8, rad * 0.55);
      }
    }

    // snow bank at the base
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.beginPath();
    ctx.moveTo(0, baseY + 8);
    ctx.lineTo(0, baseY - 2);
    for (var s = 0; s < 7; s++) {
      var sx1 = (w / 7) * s;
      var sx2 = (w / 7) * (s + 1);
      ctx.quadraticCurveTo((sx1 + sx2) / 2, baseY - 9 - (s % 2) * 4, sx2, baseY - 2);
    }
    ctx.lineTo(w, baseY + 8);
    ctx.closePath();
    ctx.fill();

    for (var fr = 0; fr < frost.length; fr++) {
      var fo = frost[fr];
      var fx = fo.x * w;
      var fy = baseY - 6 - (0.5 + 0.5 * Math.sin(t * 0.5 + fo.ph)) * 5;
      ctx.fillStyle = "rgba(255,255,255," + (0.35 + 0.4 * Math.abs(Math.sin(t * 1.3 + fo.ph))).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(fx, fy, fo.r, 0, 6.3);
      ctx.fill();
    }
  }

  return wwMakeJob(canvas, draw);
}

/* ---- 8c. Player bar fairy-light garland (canvas, audio-reactive) ---- */

function wwCreateDockVizJob(canvas) {
  var MAXN = 30;
  var cur = new Float32Array(MAXN);
  var rng = wwRng(2412);
  var dust = [];
  for (var d = 0; d < 9; d++) dust.push({ x: rng(), y: rng(), r: 0.6 + rng() * 1.0, ph: rng() * 6.28 });

  function draw(ctx, w, h, dt, idle) {
    var p = wwPalette;
    var t = performance.now() / 1000;
    var cols = [p.red, p.gold, p.greenLight, p.sky, p.pink, p.white, p.orange];
    var n = Math.max(4, Math.min(MAXN, Math.round(w / 15)));
    var padX = Math.max(9, w * 0.03);
    var gap = (w - padX * 2) / Math.max(1, n - 1);
    var wireY0 = Math.max(2.5, h * 0.08);
    var sag = h * 0.15;
    var rad = Math.max(2, Math.min(4.3, gap * 0.3));
    var ease = dt > 0 ? 1 - Math.exp(-dt * 14) : 1;
    var binsLen = wwSpec.bins.length || 1;

    // The wire, gently sagging between its two ends
    ctx.strokeStyle = "rgba(255,246,228,0.42)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (var s = 0; s <= 24; s++) {
      var sx = padX - 7 + ((w - padX * 2 + 14) * s) / 24;
      var uu = Math.max(0, Math.min(1, (sx - padX) / (w - padX * 2 || 1)));
      var sy = wireY0 + sag * (1 - Math.pow(2 * uu - 1, 2));
      if (s === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    for (var i = 0; i < n; i++) {
      var u = n === 1 ? 0.5 : i / (n - 1);
      var x = padX + gap * i;
      var yw = wireY0 + sag * (1 - Math.pow(2 * u - 1, 2));
      var bi = Math.round(u * (binsLen - 1));
      var raw = wwSpec.bins[bi] || 0;
      var v = idle ? 0 : Math.min(1, Math.pow(raw * 0.9 + wwSpec.rms * 0.12, 1.02));
      cur[i] += (v - cur[i]) * ease;
      var lit = cur[i];
      var on = idle ? 0.44 + 0.16 * Math.sin(t * 1.7 + i * 0.62) : 0.32 + 0.68 * lit;
      var col = cols[i % cols.length];
      var cx = x;
      var cy = yw + 2.6 + rad;

      wwGlow(ctx, cx, cy, rad * 4.4, col, idle ? 0.26 * on : 0.22 + 0.68 * lit);

      // socket
      ctx.fillStyle = "rgba(255,246,228,0.56)";
      ctx.fillRect(cx - rad * 0.42, yw + 0.6, rad * 0.84, rad * 1.05);

      // bulb
      ctx.globalAlpha = 0.5 + 0.5 * Math.max(0, Math.min(1, on));
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, 6.3);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (on > 0.52) {
        ctx.fillStyle = "rgba(255,255,255,0.82)";
        ctx.beginPath();
        ctx.arc(cx - rad * 0.3, cy - rad * 0.32, rad * 0.3, 0, 6.3);
        ctx.fill();
      }
    }

    // A few drifting snow specks
    for (var k = 0; k < dust.length; k++) {
      var dd = dust[k];
      var fx = ((dd.x + t * 0.014 * (0.4 + dd.r)) % 1) * w;
      var fy = 2 + dd.y * (h - 4) + Math.sin(t * 0.6 + dd.ph) * 1.2;
      ctx.fillStyle = "rgba(255,255,255," + (0.18 + 0.24 * Math.abs(Math.sin(t * 1.1 + dd.ph))).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(fx, fy, dd.r, 0, 6.3);
      ctx.fill();
    }
  }

  return wwMakeJob(canvas, draw);
}

var wwDockCanvas = null;
var wwDockJob = null;

function wwMountDockViz() {
  if (wwDisposed) return;
  var center = document.querySelector('[data-lw="player-bar"] [data-lw="player-controls"]');
  if (!center) return;
  if (!wwDockCanvas) {
    wwDockCanvas = document.createElement("canvas");
    wwDockCanvas.className = "ww-dock-viz ww-lights";
    wwDockCanvas.setAttribute("aria-hidden", "true");
  }
  if (wwDockCanvas.parentNode !== center) center.appendChild(wwDockCanvas);
  if (!wwDockJob) wwDockJob = wwCreateDockVizJob(wwDockCanvas);
  wwEnsureVizLoop();
}

/* ---------------------------------------------------------------------------
   9. Track labels & live dot wiring
   ------------------------------------------------------------------------ */

function wwTrackLabel() {
  try {
    var t = LastWave && LastWave.player && LastWave.player.getCurrentTrack
      ? LastWave.player.getCurrentTrack()
      : null;
    if (!t) return "Nothing playing yet. Pick a favourite carol.";
    var playing = false;
    try {
      if (LastWave.player.isPlaying) playing = !!LastWave.player.isPlaying();
    } catch (_) {}
    var artist = t.artist || (Array.isArray(t.artists) ? t.artists.join(", ") : "") || "";
    return (playing ? "Now playing · " : "Paused · ") + (t.title || "Untitled") + (artist ? " · " + artist : "");
  } catch (_) {
    return "Nothing playing yet. Pick a favourite carol.";
  }
}

function wwRefreshNow() {
  var label = wwTrackLabel();
  var nodes = document.querySelectorAll("[data-ww-now]");
  for (var i = 0; i < nodes.length; i++) {
    if (nodes[i].textContent !== label) nodes[i].textContent = label;
  }
}

try {
  if (LastWave && LastWave.events && LastWave.events.on) {
    var wwOffTrack = LastWave.events.on("trackChange", wwRefreshNow);
    if (typeof wwOffTrack === "function") wwCleanups.push(wwOffTrack);
    var wwOffPlay = LastWave.events.on("playState", wwRefreshNow);
    if (typeof wwOffPlay === "function") wwCleanups.push(wwOffPlay);
  }
} catch (_) {}

/* ---------------------------------------------------------------------------
   10. Reusable festive widgets
   ------------------------------------------------------------------------ */

function wwBuildBulbs(n) {
  var wrap = wwEl("div", "ww-lights ww-bulb-string");
  wrap.setAttribute("aria-hidden", "true");
  for (var i = 0; i < n; i++) {
    var b = wwEl("span", "ww-bulb");
    b.style.setProperty("--i", String(i));
    wrap.appendChild(b);
  }
  return wrap;
}

function wwBuildCountdown(extraClass, big) {
  var box = wwEl("div", "ww-count" + (extraClass ? " " + extraClass : ""));
  var cap = wwEl("p", "ww-count-cap", "Santa arrives in");
  cap.setAttribute("data-ww-cd-cap", "");
  var row = wwEl("div", big ? "ww-count-big" : "ww-count-row");
  var cells = [
    ["d", "Days"],
    ["h", "Hours"],
    ["m", "Min"],
    ["s", "Sec"]
  ];
  cells.forEach(function (def) {
    var cell = wwEl("div", "ww-count-cell");
    var num = wwEl("span", "ww-num", "--");
    num.setAttribute("data-ww-cd", def[0]);
    var unit = wwEl("span", "ww-unit", def[1]);
    cell.append(num, unit);
    row.appendChild(cell);
  });
  var note = wwEl("p", "ww-count-note", "December 25");
  note.setAttribute("data-ww-cd-year", "");
  box.append(cap, row, note);
  return box;
}

function wwBuildGiftMessage() {
  return (
    '<p class="ww-gift-msg" data-ww-gift-msg hidden>Ho ho ho! Merry Christmas. May your playlist be merry and bright all season long.</p>' +
    '<div class="ww-gift-actions" data-ww-gift-actions hidden>' +
      '<button type="button" class="ww-chip" data-ww-toggle="snow" aria-pressed="false">' + WW_DECO.snowflake + '<span>Let it snow</span></button>' +
      '<button type="button" class="ww-chip" data-ww-toggle="lights" aria-pressed="false">' + WW_DECO.ornament + '<span>Deck the lights</span></button>' +
      '<button type="button" class="ww-chip" data-ww-scene-cycle>' + WW_DECO.tree + '<span>Shuffle the scene</span></button>' +
    "</div>"
  );
}

/* ---------------------------------------------------------------------------
   11. Injected homepage: Wonderland hero + Gift box + Festive clock
   ------------------------------------------------------------------------ */

var wwHomeEl = null;
var wwHomeQueued = false;
var wwTreeHeroJob = null;
var wwHomeObserver = null;

function wwBuildHomeTop() {
  var top = wwEl("div", "ww-home-top");

  /* ---- Hero ---- */
  var hero = wwEl("section", "ww-hero");
  hero.setAttribute("aria-label", "Winter Wonderland");
  hero.appendChild(wwBuildBulbs(20));

  var hollyL = wwEl("span", "ww-dec ww-dec-holly-l");
  hollyL.setAttribute("aria-hidden", "true");
  hollyL.innerHTML = WW_DECO.holly;
  var hollyR = wwEl("span", "ww-dec ww-dec-holly-r");
  hollyR.setAttribute("aria-hidden", "true");
  hollyR.innerHTML = WW_DECO.holly;
  hero.append(hollyL, hollyR);

  var copy = wwEl("div", "ww-hero-copy");
  var eyebrow = wwEl("p", "ww-eyebrow");
  eyebrow.innerHTML = WW_DECO.snowflake;
  eyebrow.appendChild(wwEl("span", null, "Christmas at LastWave"));
  copy.appendChild(eyebrow);

  var h1 = wwEl("h1", "ww-hero-title");
  var l1 = wwEl("span", "ww-hero-title-a", "Welcome to");
  var l2 = wwEl("em", "ww-hero-title-b", "Winter Wonderland");
  h1.append(l1, l2);
  copy.appendChild(h1);

  copy.appendChild(
    wwEl("p", "ww-hero-sub", "Warm lights, falling snow and all your favourite music in one cosy Christmas village.")
  );

  var actions = wwEl("div", "ww-actions");
  var atelierBtn = wwEl("button", "ww-btn ww-btn-gold");
  atelierBtn.type = "button";
  atelierBtn.setAttribute("data-ww-nav", WW_ROUTE);
  var atelierIco = wwEl("span", "ww-btn-ico");
  atelierIco.setAttribute("aria-hidden", "true");
  atelierIco.innerHTML = WW_ICONS.workshop;
  atelierBtn.appendChild(atelierIco);
  atelierBtn.append(document.createTextNode("Enter Santa's Workshop"));
  var orb = wwEl("span", "ww-btn-orb", "→");
  orb.setAttribute("aria-hidden", "true");
  atelierBtn.appendChild(orb);
  actions.appendChild(atelierBtn);

  var libBtn = wwEl("button", "ww-btn ww-btn-snow", "Open the Library");
  libBtn.type = "button";
  libBtn.setAttribute("data-ww-nav", "/library");
  actions.appendChild(libBtn);
  copy.appendChild(actions);

  var quick = wwEl("div", "ww-quick");
  [
    ["/search", "Search"],
    ["/now-playing", "Now Playing"],
    ["/stats", "Statistics"]
  ].forEach(function (def) {
    var q = wwEl("button", null, def[1]);
    q.type = "button";
    q.setAttribute("data-ww-nav", def[0]);
    quick.appendChild(q);
  });
  copy.appendChild(quick);
  hero.appendChild(copy);

  var scene = wwEl("div", "ww-hero-scene");
  var treeCanvas = wwEl("canvas", "ww-tree-canvas ww-tree-hero");
  treeCanvas.setAttribute("aria-label", "Audio-reactive Christmas tree");
  scene.appendChild(treeCanvas);

  var side = wwEl("div", "ww-hero-side");
  var globeWrap = wwEl("div", "ww-globe-slot");
  globeWrap.appendChild(wwBuildGlobe(false, "hero"));
  side.appendChild(globeWrap);
  var countWrap = wwEl("div", "ww-count-wrap");
  countWrap.appendChild(wwBuildCountdown("ww-countdown", false));
  side.appendChild(countWrap);
  scene.appendChild(side);
  hero.appendChild(scene);
  top.appendChild(hero);

  /* ---- Strip: gift box + clock ---- */
  var strip = wwEl("div", "ww-strip");

  var giftCard = wwEl("section", "ww-gift-card");
  giftCard.setAttribute("aria-label", "Christmas gift");
  var giftVisual = wwEl("div", "ww-gift-visual");
  giftVisual.setAttribute("aria-hidden", "true");
  giftVisual.innerHTML =
    '<span class="ww-gift-glow"></span>' +
    '<div class="ww-gift-box"><span class="ww-gift-lid"></span><span class="ww-gift-ribbon-v"></span><span class="ww-gift-ribbon-h"></span><span class="ww-gift-bow">' + WW_DECO.bow + '</span></div>' +
    '<span class="ww-gift-holly">' + WW_DECO.hollySingle + '</span>';
  var giftCopy = wwEl("div", "ww-gift-copy");
  giftCopy.appendChild(wwEl("p", "ww-eyebrow", "A little surprise"));
  giftCopy.appendChild(wwEl("h2", "ww-widget-title", "Open your gift"));
  giftCopy.appendChild(wwEl("p", "ww-widget-text", "A tiny Christmas cracker from the North Pole, just for you."));
  var giftBtn = wwEl("button", "ww-btn ww-btn-red", "Open the gift");
  giftBtn.type = "button";
  giftBtn.setAttribute("data-ww-gift-open", "");
  giftBtn.setAttribute("aria-expanded", "false");
  giftCopy.appendChild(giftBtn);
  var giftExtra = wwEl("div", "ww-gift-extra");
  giftExtra.innerHTML = wwBuildGiftMessage();
  giftCopy.appendChild(giftExtra);
  giftCard.append(giftVisual, giftCopy);
  strip.appendChild(giftCard);

  var clockCard = wwEl("section", "ww-clock-card");
  clockCard.setAttribute("aria-label", "Festive clock");
  var clockOrn = wwEl("div", "ww-clock-deco");
  clockOrn.setAttribute("aria-hidden", "true");
  clockOrn.innerHTML =
    '<span class="ww-hang ww-hang-1">' + WW_DECO.ornament + '</span>' +
    '<span class="ww-hang ww-hang-2">' + WW_DECO.ornament + '</span>' +
    '<span class="ww-hang ww-hang-3">' + WW_DECO.snowflake + '</span>';
  clockCard.appendChild(clockOrn);
  clockCard.appendChild(wwEl("p", "ww-eyebrow", "North Pole time"));
  clockCard.appendChild(wwEl("h2", "ww-widget-title", "Christmas Eve Clock"));
  var timeRow = wwEl("p", "ww-clock-time");
  var timeMain = wwEl("span", null, "--:--");
  timeMain.setAttribute("data-ww-clock", "");
  var timeSec = wwEl("span", "ww-clock-sec", "--");
  timeSec.setAttribute("data-ww-clock-sec", "");
  timeRow.append(timeMain, timeSec);
  clockCard.appendChild(timeRow);
  var dateEl = wwEl("p", "ww-clock-date", "");
  dateEl.setAttribute("data-ww-clock-date", "");
  clockCard.appendChild(dateEl);
  var clockNote = wwEl("div", "ww-clock-note");
  clockNote.innerHTML = '<span class="ww-clock-holly">' + WW_DECO.hollySingle + '</span>';
  clockNote.appendChild(wwEl("span", null, "Wishing you a merry evening by the fire."));
  clockCard.appendChild(clockNote);
  strip.appendChild(clockCard);

  top.appendChild(strip);
  top.appendChild(wwBuildDeckLinkRow());
  return top;
}

function wwBuildDeckLinkRow() {
  var row = wwEl("div", "ww-home-links");
  row.setAttribute("aria-label", "Explore");
  [
    ["/library", WW_DECO.tree, "Library"],
    ["/search", WW_DECO.snowflake, "Search"],
    ["/now-playing", WW_DECO.bell, "Now Playing"],
    ["/stats", WW_DECO.star, "Statistics"],
    [WW_ROUTE, WW_DECO.wreath, "Santa's Workshop"]
  ].forEach(function (def) {
    if (def[0] === "/stats") {
      var b0 = wwEl("button", "ww-link-pill");
      b0.type = "button";
      b0.setAttribute("data-ww-nav", def[0]);
      b0.innerHTML = WW_DECO.hollySingle + "<span>" + def[2] + "</span>";
      row.appendChild(b0);
      return;
    }
    if (def[0] === "/search") {
      var b1 = wwEl("button", "ww-link-pill");
      b1.type = "button";
      b1.setAttribute("data-ww-nav", def[0]);
      b1.innerHTML = '<span class="ww-link-ico">' + WW_DECO.snowflake + "</span>";
      b1.appendChild(wwEl("span", null, def[2]));
      row.appendChild(b1);
      return;
    }
    var b = wwEl("button", "ww-link-pill");
    b.type = "button";
    b.setAttribute("data-ww-nav", def[0]);
    var ico = wwEl("span", "ww-link-ico");
    ico.innerHTML = def[1];
    b.appendChild(ico);
    b.appendChild(wwEl("span", null, def[2]));
    row.appendChild(b);
  });
  return row;
}

function wwSyncHomeControls() {
  if (!wwHomeEl) return;
  var btns = wwHomeEl.querySelectorAll("[data-ww-toggle]");
  for (var i = 0; i < btns.length; i++) {
    var k = btns[i].getAttribute("data-ww-toggle");
    btns[i].setAttribute("aria-pressed", wwState[k] ? "true" : "false");
  }
}

function wwOnHomeClick(e) {
  var el = e.target && e.target.closest ? e.target.closest("[data-ww-nav],[data-ww-toggle],[data-ww-scene-cycle],[data-ww-gift-open]") : null;
  if (!el) return;
  var nav = el.getAttribute("data-ww-nav");
  if (nav) {
    wwNav(nav);
    return;
  }
  var sceneCycle = el.hasAttribute("data-ww-scene-cycle");
  if (sceneCycle) {
    var next = WW_SCENES[(WW_SCENES.indexOf(wwState.scene) + 1) % WW_SCENES.length];
    wwSetState({ scene: next });
    return;
  }
  var key = el.getAttribute("data-ww-toggle");
  if (key && Object.prototype.hasOwnProperty.call(wwState, key)) {
    var patch = {};
    patch[key] = !wwState[key];
    wwSetState(patch);
    return;
  }
  if (el.hasAttribute("data-ww-gift-open")) {
    var card = el.closest(".ww-gift-card");
    if (!card) return;
    var open = card.classList.toggle("is-open");
    el.setAttribute("aria-expanded", open ? "true" : "false");
    el.textContent = open ? "Wrap it back up" : "Open the gift";
    var msg = card.querySelector("[data-ww-gift-msg]");
    var acts = card.querySelector("[data-ww-gift-actions]");
    if (msg) msg.hidden = !open;
    if (acts) acts.hidden = !open;
  }
}

function wwMountHome() {
  if (wwDisposed || !wwHomeEl) {
    var home = document.querySelector('[data-lw="home-page"]');
    if (!home || wwDisposed) return;
    if (!wwHomeEl) {
      wwHomeEl = wwBuildHomeTop();
      wwHomeEl.addEventListener("click", wwOnHomeClick);
      wwCleanups.push(wwOnState(wwSyncHomeControls));
      try {
        wwTreeHeroJob = wwCreateTreeJob(wwHomeEl.querySelector(".ww-tree-hero"));
        wwCleanups.push(function () {
          wwDropJob(wwTreeHeroJob);
          wwTreeHeroJob = null;
        });
      } catch (_) {}
    }
  }
  var homeEl = document.querySelector('[data-lw="home-page"]');
  if (!homeEl) return;
  if (homeEl.firstElementChild !== wwHomeEl) {
    homeEl.insertBefore(wwHomeEl, homeEl.firstChild);
  }
  wwUpdateCountdown();
  wwRefreshNow();
  wwSyncHomeControls();
  wwEnsureVizLoop();
}

function wwScheduleHomeMount() {
  if (wwDisposed || wwHomeQueued) return;
  wwHomeQueued = true;
  requestAnimationFrame(function () {
    wwHomeQueued = false;
    if (!wwDisposed) {
      wwMountHome();
      wwMountDockViz();
    }
  });
}

try {
  wwHomeObserver = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (wwHomeEl && m.target && wwHomeEl.contains && wwHomeEl.contains(m.target)) continue;
      wwScheduleHomeMount();
      return;
    }
  });
  wwHomeObserver.observe(document.body, { childList: true, subtree: true });
  wwCleanups.push(function () {
    if (wwHomeObserver) wwHomeObserver.disconnect();
    wwHomeObserver = null;
    if (wwHomeEl && wwHomeEl.parentNode) wwHomeEl.parentNode.removeChild(wwHomeEl);
    wwHomeEl = null;
  });
} catch (_) {}

wwScheduleHomeMount();

/* ---------------------------------------------------------------------------
   12. Santa's Workshop — theme page at /app/winterwave
   ------------------------------------------------------------------------ */

function wwSceneCard(id, label, sub) {
  return (
    '<button type="button" class="ww-scene" data-ww-scene-set="' + id + '" aria-pressed="false">' +
      '<span class="ww-scene-thumb ww-thumb-' + id + '"><span class="ww-scene-pin" aria-hidden="true"></span></span>' +
      '<span class="ww-scene-text"><span class="ww-scene-name">' + label + "</span>" +
      '<span class="ww-scene-sub">' + sub + "</span></span>" +
    "</button>"
  );
}

function wwDeckPref(id, name, desc, ico) {
  return (
    '<div class="ww-pref">' +
      '<span class="ww-pref-ico" aria-hidden="true">' + ico + "</span>" +
      "<div>" +
        '<span class="ww-pref-name">' + name + "</span>" +
        '<span class="ww-pref-desc">' + desc + "</span>" +
      "</div>" +
      '<button type="button" class="ww-switch" data-ww-toggle="' + id + '" aria-pressed="false" aria-label="' + name + '"><span class="ww-switch-knob"></span></button>' +
    "</div>"
  );
}

function wwDeckMarkup() {
  return (
    '<header class="ww-deck-head">' +
      '<div class="ww-lights ww-bulb-string" aria-hidden="true">' + new Array(17).join('<span class="ww-bulb"></span>') + "</div>" +
      '<span class="ww-dec ww-deck-deco-1" aria-hidden="true">' + WW_DECO.candy + "</span>" +
      '<span class="ww-dec ww-deck-deco-2" aria-hidden="true">' + WW_DECO.wreath + "</span>" +
      '<span class="ww-dec ww-deck-deco-3" aria-hidden="true">' + WW_DECO.bell + "</span>" +
      '<p class="ww-eyebrow">Santa\'s Workshop</p>' +
      '<h1 class="ww-deck-title">Deck the Halls</h1>' +
      '<p class="ww-deck-sub">Pick your scene, flip the switches and watch the music bring the tree and the fairy lights to life.</p>' +
      '<div class="ww-actions">' +
        '<button type="button" class="ww-btn ww-btn-gold" data-ww-nav="/home">Back to Home <span class="ww-btn-orb" aria-hidden="true">→</span></button>' +
        '<button type="button" class="ww-btn ww-btn-snow" data-ww-nav="/now-playing">Now Playing</button>' +
        '<button type="button" class="ww-btn ww-btn-snow" data-ww-nav="/library">Library</button>' +
      "</div>" +
    "</header>" +
    '<div class="ww-deck-grid">' +
      '<section class="ww-card ww-card-spectrum" aria-label="Fairy light equalizer">' +
        '<header class="ww-card-head"><p class="ww-eyebrow">Live audio</p><h2 class="ww-card-title">Fairy Light Equalizer</h2></header>' +
        '<canvas class="ww-spec-canvas" aria-label="Audio spectrum visualiser"></canvas>' +
        '<p class="ww-live-line"><span class="ww-live-dot"></span><span data-ww-now>Nothing playing yet</span></p>' +
      "</section>" +
      '<section class="ww-card ww-card-tree" aria-label="The Music Tree">' +
        '<header class="ww-card-head"><p class="ww-eyebrow">Live audio</p><h2 class="ww-card-title">The Music Tree</h2></header>' +
        '<canvas class="ww-tree-canvas ww-tree-big" aria-label="Audio-reactive Christmas tree"></canvas>' +
        '<p class="ww-note">The lights and baubles follow the music. When nothing plays, the tree rests.</p>' +
        '<p class="ww-off-note">The Music Tree is hidden while this switch is off.</p>' +
      "</section>" +
      '<section class="ww-card ww-card-count" aria-label="Christmas countdown">' +
        '<header class="ww-card-head"><p class="ww-eyebrow">Countdown</p><h2 class="ww-card-title">Santa is coming</h2></header>' +
        wwBuildCountdown("ww-countdown-deck", true).outerHTML +
        '<p class="ww-off-note">The countdown is hidden on Home while this switch is off.</p>' +
      "</section>" +
      '<section class="ww-card ww-card-globe" aria-label="Snow globe">' +
        wwBuildGlobe(true, "deck").outerHTML +
        '<p class="ww-block-caption">A little village under glass</p>' +
        '<p class="ww-off-note">The snow globe is off.</p>' +
      "</section>" +
      '<section class="ww-card ww-card-prefs" aria-label="Light switches">' +
        '<header class="ww-card-head"><p class="ww-eyebrow">The switches</p><h2 class="ww-card-title">Light switches</h2></header>' +
        '<div class="ww-pref-list">' +
          wwDeckPref("snow", "Snowfall", "Soft snow across the whole window.", WW_DECO.snowflake) +
          wwDeckPref("lights", "Fairy lights", "Glowing bulbs on the hero, dock and this page.", WW_DECO.ornament) +
          wwDeckPref("countdown", "Countdown", "Days, hours and minutes until Christmas morning.", WW_DECO.star) +
          wwDeckPref("globe", "Snow globe", "A tiny village under glass.", WW_DECO.wreath) +
          wwDeckPref("tree", "Music Tree", "The tree and its lights dance to your music.", WW_DECO.tree) +
          wwDeckPref("motion", "Festive motion", "Twinkle, sway and gentle transitions.", WW_DECO.snowflake) +
        "</div>" +
      "</section>" +
      '<section class="ww-card ww-card-scenes" aria-label="Christmas scene">' +
        '<header class="ww-card-head"><p class="ww-eyebrow">The backdrop</p><h2 class="ww-card-title">Choose your Christmas scene</h2></header>' +
        '<div class="ww-scene-grid" role="group" aria-label="Christmas scene">' +
          wwSceneCard("village", "Santa\\'s Village", "Cosy houses and a tall tree") +
          wwSceneCard("workshop", "The Workshop", "A glowing log cabin in the snow") +
          wwSceneCard("candy", "Candy Cane Lane", "Peppermints, lollipops and gingerbread") +
          wwSceneCard("reindeer", "Reindeer Hill", "Moonlight, sleigh and red noses") +
          wwSceneCard("lake", "Frozen Lake", "Aurora over a ring of pines") +
        "</div>" +
        '<p class="ww-note">Snowlight (light mode) has its own bright Snow Day scene. Switch variants in the Store or the theme picker.</p>' +
      "</section>" +
    "</div>" +
    '<footer class="ww-deck-foot"><span class="ww-foot-holly" aria-hidden="true">' + WW_DECO.hollySingle + "</span>Merry Christmas from WinterWave</footer>"
  );
}

function wwMountDeck(container) {
  var wrap = wwEl("div", "ww-deck");
  wrap.innerHTML = wwDeckMarkup();
  container.appendChild(wrap);
  wwUpdateCountdown();

  var localCleanups = [];
  var specJob = wwCreateSpecJob(wrap.querySelector(".ww-spec-canvas"));
  var treeJob = wwCreateTreeJob(wrap.querySelector(".ww-tree-big"));
  localCleanups.push(function () {
    wwDropJob(specJob);
    wwDropJob(treeJob);
  });

  function syncControls() {
    var sceneBtns = wrap.querySelectorAll("[data-ww-scene-set]");
    for (var i = 0; i < sceneBtns.length; i++) {
      var on = sceneBtns[i].getAttribute("data-ww-scene-set") === wwState.scene;
      sceneBtns[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
    var toggles = wrap.querySelectorAll("[data-ww-toggle]");
    for (var j = 0; j < toggles.length; j++) {
      var key = toggles[j].getAttribute("data-ww-toggle");
      toggles[j].setAttribute("aria-pressed", wwState[key] ? "true" : "false");
    }
  }
  syncControls();
  localCleanups.push(wwOnState(syncControls));

  wrap.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-ww-nav],[data-ww-scene-set],[data-ww-toggle]") : null;
    if (!el) return;
    var nav = el.getAttribute("data-ww-nav");
    if (nav) {
      wwNav(nav);
      return;
    }
    var scene = el.getAttribute("data-ww-scene-set");
    if (scene) {
      wwSetState({ scene: scene });
      return;
    }
    var key = el.getAttribute("data-ww-toggle");
    if (key && Object.prototype.hasOwnProperty.call(wwState, key)) {
      var patch = {};
      patch[key] = !wwState[key];
      wwSetState(patch);
    }
  });

  wwRefreshNow();
  wwEnsureVizLoop();

  return function unmountWinterWaveDeck() {
    localCleanups.forEach(function (fn) {
      try {
        if (typeof fn === "function") fn();
      } catch (_) {}
    });
    localCleanups = [];
    if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
  };
}

/* ---------------------------------------------------------------------------
   13b. Custom Mini Player card (shown inside the app's mini player window)
   ------------------------------------------------------------------------ */

var wwMiniEl = null;
var wwMiniRefs = {};
var wwMiniTimer = 0;
var wwMiniEvOffs = [];
var wwMiniUrl = "";
var wwMiniDrag = null;
var wwMiniLastDur = 0;
var wwMiniLastPos = 0;
var wwMiniLastXmas = "";
var wwMiniObserver = null;
var wwMiniQueued = false;

function wwMiniActive() {
  if (wwDisposed) return false;
  if (!document.querySelector('[data-lw="mini-player"]')) return false;
  try {
    if (LastWave && LastWave.window) {
      if (typeof LastWave.window.isMiniPlayer === "function" && !LastWave.window.isMiniPlayer()) return false;
      if (typeof LastWave.window.isMiniPlayerThemed === "function" && !LastWave.window.isMiniPlayerThemed()) return false;
    }
  } catch (_) {}
  if (wwRoot.getAttribute("data-lw-mini-themed") === "false") return false;
  return true;
}

function wwMiniFmt(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  if (m >= 60) {
    var h = Math.floor(m / 60);
    m = m % 60;
    return h + ":" + wwPad2(m) + ":" + wwPad2(s);
  }
  return m + ":" + wwPad2(s);
}

function wwMiniClickNative(labels) {
  var root = document.querySelector('[data-lw="mini-player"]');
  if (!root) return false;
  for (var i = 0; i < labels.length; i++) {
    var btn = root.querySelector('button[aria-label="' + labels[i] + '"]');
    if (btn) {
      try {
        btn.click();
        return true;
      } catch (_) {}
    }
  }
  return false;
}

function wwMiniInvoke(command) {
  try {
    var internals = window.__TAURI_INTERNALS__;
    if (internals && typeof internals.invoke === "function") {
      Promise.resolve(internals.invoke(command, { label: "main" })).catch(function () {});
    }
  } catch (_) {}
}

function wwMiniExpand() {
  if (wwMiniClickNative(["Expand to window", "Expand"])) return;
  try {
    if (LastWave && LastWave.window && typeof LastWave.window.toggleMiniPlayer === "function") {
      LastWave.window.toggleMiniPlayer();
    }
  } catch (_) {}
}

function wwMiniPaint(ratio, dur, posOverride) {
  ratio = Math.max(0, Math.min(1, ratio || 0));
  var pct = (ratio * 100).toFixed(2) + "%";
  var pctNum = Math.max(0, Math.min(100, ratio * 100));
  if (wwMiniRefs.fill) wwMiniRefs.fill.style.width = pct;
  if (wwMiniRefs.knob) wwMiniRefs.knob.style.left = pct;
  var cur = posOverride === undefined ? ratio * dur : posOverride;
  if (wwMiniRefs.cur) wwMiniRefs.cur.textContent = wwMiniFmt(cur);
  if (wwMiniRefs.dur) wwMiniRefs.dur.textContent = wwMiniFmt(dur);
  if (wwMiniRefs.bar) {
    wwMiniRefs.bar.setAttribute("aria-valuenow", String(Math.round(pctNum)));
    wwMiniRefs.bar.setAttribute("aria-valuetext", wwMiniFmt(cur) + " of " + wwMiniFmt(dur));
  }
}

function wwMiniSeekRatio(e) {
  var bar = wwMiniRefs.bar;
  if (!bar) return 0;
  var r = bar.getBoundingClientRect();
  if (!r.width) return 0;
  return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
}

function wwMiniAction(act) {
  var p = LastWave && LastWave.player;
  try {
    if (act === "play") {
      if (p && p.togglePlay) p.togglePlay();
    } else if (act === "prev") {
      if (p && p.previous) p.previous();
    } else if (act === "next") {
      if (p && p.next) p.next();
    } else if (act === "like") {
      var t = p && p.getCurrentTrack ? p.getCurrentTrack() : null;
      if (t && LastWave.library && LastWave.library.toggleLike) LastWave.library.toggleLike(t);
    } else if (act === "expand") {
      wwMiniExpand();
      return;
    } else if (act === "min") {
      if (!wwMiniClickNative(["Minimize"])) wwMiniInvoke("plugin:window:minimize");
      return;
    } else if (act === "close") {
      if (!wwMiniClickNative(["Close mini player", "Close"])) wwMiniInvoke("plugin:window:close");
      return;
    }
  } catch (_) {}
  wwMiniUpdate();
}

function wwMiniUpdate() {
  if (!wwMiniEl || !wwMiniRefs.title) return;
  var p = LastWave && LastWave.player;
  var t = null;
  var playing = false;
  var pos = 0;
  var dur = 0;
  try { t = p && p.getCurrentTrack ? p.getCurrentTrack() : null; } catch (_) {}
  try { playing = !!(p && p.isPlaying && p.isPlaying()); } catch (_) {}
  try { pos = p && p.getPosition ? Number(p.getPosition()) || 0 : 0; } catch (_) {}
  try { dur = p && p.getDuration ? Number(p.getDuration()) || 0 : 0; } catch (_) {}
  if (!dur && t && t.durationSec) dur = Number(t.durationSec) || 0;
  wwMiniLastPos = pos;
  wwMiniLastDur = dur;

  wwMiniEl.classList.toggle("is-playing", playing);
  var title = t ? (t.title || "Untitled") : "No track playing";
  var artist = t
    ? (t.artist || (Array.isArray(t.artists) ? t.artists.filter(Boolean).join(", ") : "") || "LastWave")
    : "Pick a Christmas carol";
  if (wwMiniRefs.title.textContent !== title) wwMiniRefs.title.textContent = title;
  if (wwMiniRefs.artist.textContent !== artist) wwMiniRefs.artist.textContent = artist;

  var url = "";
  if (t) url = t.artworkUrl || t.artwork || "";
  if (url !== wwMiniUrl) {
    wwMiniUrl = url;
    if (wwMiniRefs.art) {
      if (url) {
        wwMiniRefs.art.src = url;
        wwMiniRefs.art.hidden = false;
      } else {
        wwMiniRefs.art.removeAttribute("src");
        wwMiniRefs.art.hidden = true;
      }
    }
  }

  if (wwMiniRefs.play) {
    wwMiniRefs.play.setAttribute("aria-label", playing ? "Pause" : "Play");
    wwMiniRefs.play.setAttribute("title", playing ? "Pause" : "Play");
  }

  if (wwMiniRefs.like) {
    var liked = false;
    try {
      if (t && LastWave.library && typeof LastWave.library.isLiked === "function") liked = !!LastWave.library.isLiked(t.id);
    } catch (_) {}
    wwMiniRefs.like.setAttribute("aria-pressed", String(liked));
    wwMiniRefs.like.setAttribute("aria-label", liked ? "Remove from liked" : "Like track");
    wwMiniRefs.like.setAttribute("title", liked ? "Liked" : "Like track");
    wwMiniRefs.like.disabled = !t;
  }

  if (!wwMiniDrag) wwMiniPaint(dur > 0 ? pos / dur : 0, dur, pos);

  if (wwMiniRefs.xmas) {
    var c = wwCountdownParts(new Date());
    var txt;
    if (c.day) txt = "Merry Christmas from the North Pole";
    else if (c.d === 0) txt = "Christmas is almost here \u00b7 " + c.h + " h " + wwPad2(c.m) + " m";
    else txt = c.d + (c.d === 1 ? " day" : " days") + " to Christmas \u00b7 " + c.h + " h " + wwPad2(c.m) + " m";
    if (txt !== wwMiniLastXmas) {
      wwMiniLastXmas = txt;
      wwMiniRefs.xmas.textContent = txt;
    }
  }
}

function wwMiniBuild() {
  var el = wwEl("aside", "ww-mini");
  el.id = "ww-mini";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "WinterWave Mini Player");
  el.setAttribute("data-tauri-drag-region", "");
  el.innerHTML =
    '<button type="button" class="ww-mini-art" data-ww-mini="expand" aria-label="Expand to window" title="Expand to window">' +
      '<img data-ww-mini-art alt="" draggable="false" hidden>' +
      '<span class="ww-mini-art-ico" aria-hidden="true">' + WW_ICONS.sparkles + '</span>' +
    '</button>' +
    '<div class="ww-mini-main" data-tauri-drag-region>' +
      '<div class="ww-mini-head" data-tauri-drag-region>' +
        '<button type="button" class="ww-mini-meta" data-ww-mini="expand" aria-label="Expand to window" title="Expand to window">' +
          '<span class="ww-mini-title" data-ww-mini-title data-tauri-drag-region>No track playing</span>' +
          '<span class="ww-mini-artist" data-ww-mini-artist data-tauri-drag-region>Pick a Christmas carol</span>' +
        '</button>' +
        '<div class="ww-mini-win">' +
          '<button type="button" data-ww-mini="min" aria-label="Minimize" title="Minimize"><span class="ww-mini-min-line"></span></button>' +
          '<button type="button" data-ww-mini="expand" aria-label="Expand to window" title="Expand to window">' + WW_ICONS.expand + '</button>' +
          '<button type="button" data-ww-mini="close" aria-label="Close mini player" title="Close mini player">' + WW_ICONS.close + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="ww-mini-seek">' +
        '<span class="ww-mini-time" data-ww-mini-cur>0:00</span>' +
        '<div class="ww-mini-bar" data-ww-mini-bar role="slider" tabindex="0" aria-label="Seek track position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
          '<span class="ww-mini-fill" data-ww-mini-fill></span>' +
          '<span class="ww-mini-knob" data-ww-mini-knob></span>' +
        '</div>' +
        '<span class="ww-mini-time" data-ww-mini-dur>0:00</span>' +
      '</div>' +
      '<span class="ww-mini-xmas"><span class="ww-mini-xmas-ico" aria-hidden="true">' + WW_ICONS.star + '</span><span data-ww-mini-xmas></span></span>' +
    '</div>' +
    '<div class="ww-mini-ctl">' +
      '<button type="button" class="ww-mini-heart" data-ww-mini="like" aria-label="Like track" title="Like track" aria-pressed="false">' + WW_ICONS.heart + '</button>' +
      '<button type="button" class="ww-mini-prev" data-ww-mini="prev" aria-label="Previous" title="Previous">' + WW_ICONS.prev + '</button>' +
      '<button type="button" class="ww-mini-play" data-ww-mini="play" aria-label="Play" title="Play">' +
        '<span class="ww-mini-ico-play">' + WW_ICONS.play + '</span>' +
        '<span class="ww-mini-ico-pause">' + WW_ICONS.pause + '</span>' +
      '</button>' +
      '<button type="button" class="ww-mini-next" data-ww-mini="next" aria-label="Next" title="Next">' + WW_ICONS.next + '</button>' +
    '</div>';

  var q = function (sel) { return el.querySelector(sel); };
  wwMiniRefs = {
    art: q("[data-ww-mini-art]"),
    title: q("[data-ww-mini-title]"),
    artist: q("[data-ww-mini-artist]"),
    cur: q("[data-ww-mini-cur]"),
    dur: q("[data-ww-mini-dur]"),
    bar: q("[data-ww-mini-bar]"),
    fill: q("[data-ww-mini-fill]"),
    knob: q("[data-ww-mini-knob]"),
    play: q('[data-ww-mini="play"]'),
    like: q('[data-ww-mini="like"]'),
    xmas: q("[data-ww-mini-xmas]")
  };

  el.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-ww-mini]") : null;
    if (!btn || !el.contains(btn)) return;
    wwMiniAction(btn.getAttribute("data-ww-mini"));
  });

  el.addEventListener("dblclick", function (e) {
    if (e.target && e.target.closest && e.target.closest("button, [role='slider']")) return;
    wwMiniExpand();
  });

  var bar = wwMiniRefs.bar;
  if (bar) {
    bar.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (!wwMiniLastDur) return;
      e.preventDefault();
      wwMiniDrag = { id: e.pointerId, ratio: wwMiniSeekRatio(e) };
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
      bar.classList.add("ww-mini-drag");
      wwMiniPaint(wwMiniDrag.ratio, wwMiniLastDur);
    });
    bar.addEventListener("pointermove", function (e) {
      if (!wwMiniDrag || e.pointerId !== wwMiniDrag.id) return;
      wwMiniDrag.ratio = wwMiniSeekRatio(e);
      wwMiniPaint(wwMiniDrag.ratio, wwMiniLastDur);
    });
    var endDrag = function (e, commit) {
      if (!wwMiniDrag) return;
      if (e && e.pointerId !== undefined && e.pointerId !== wwMiniDrag.id) return;
      var ratio = wwMiniDrag.ratio;
      wwMiniDrag = null;
      bar.classList.remove("ww-mini-drag");
      if (commit && wwMiniLastDur) {
        try {
          if (LastWave && LastWave.player && LastWave.player.seek) {
            LastWave.player.seek(Math.max(0, Math.min(wwMiniLastDur, ratio * wwMiniLastDur)));
          }
        } catch (_) {}
        wwMiniLastPos = ratio * wwMiniLastDur;
      }
      wwMiniUpdate();
    };
    bar.addEventListener("pointerup", function (e) { endDrag(e, true); });
    bar.addEventListener("pointercancel", function (e) { endDrag(e, false); });
    bar.addEventListener("keydown", function (e) {
      if (!wwMiniLastDur) return;
      var next = null;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") next = wwMiniLastPos + 5;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = wwMiniLastPos - 5;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = wwMiniLastDur - 1;
      if (next === null) return;
      e.preventDefault();
      next = Math.max(0, Math.min(wwMiniLastDur, next));
      try {
        if (LastWave && LastWave.player && LastWave.player.seek) LastWave.player.seek(next);
      } catch (_) {}
      wwMiniLastPos = next;
      wwMiniPaint(next / wwMiniLastDur, wwMiniLastDur, next);
    });
  }

  return el;
}

function wwMiniMount() {
  if (wwMiniEl) return;
  wwMiniEl = wwMiniBuild();
  document.body.appendChild(wwMiniEl);
  document.body.classList.add("ww-mini-custom");
  wwMiniUrl = "__";
  wwMiniLastXmas = "";
  wwMiniEvOffs = [];
  try {
    if (LastWave && LastWave.events && LastWave.events.on) {
      ["trackChange", "playState", "progress"].forEach(function (ev) {
        var off = LastWave.events.on(ev, function () {
          if (wwMiniEl) wwMiniUpdate();
        });
        if (typeof off === "function") wwMiniEvOffs.push(off);
      });
    }
  } catch (_) {}
  wwMiniUpdate();
  wwMiniTimer = setInterval(function () {
    if (!wwDisposed && wwMiniEl) wwMiniUpdate();
  }, 400);
}

function wwMiniUnmount() {
  if (wwMiniTimer) {
    clearInterval(wwMiniTimer);
    wwMiniTimer = 0;
  }
  while (wwMiniEvOffs.length) {
    try {
      var off = wwMiniEvOffs.pop();
      if (typeof off === "function") off();
    } catch (_) {}
  }
  if (wwMiniEl && wwMiniEl.parentNode) wwMiniEl.parentNode.removeChild(wwMiniEl);
  wwMiniEl = null;
  wwMiniRefs = {};
  wwMiniDrag = null;
  wwMiniUrl = "";
  wwMiniLastXmas = "";
  document.body.classList.remove("ww-mini-custom");
}

function wwMiniSyncPresence() {
  if (wwDisposed) return;
  if (wwMiniActive()) {
    if (!wwMiniEl || !document.body.contains(wwMiniEl)) {
      if (wwMiniEl) wwMiniUnmount();
      wwMiniMount();
    }
  } else if (wwMiniEl) {
    wwMiniUnmount();
  }
}

function wwScheduleMiniSync() {
  if (wwDisposed || wwMiniQueued) return;
  wwMiniQueued = true;
  requestAnimationFrame(function () {
    wwMiniQueued = false;
    if (!wwDisposed) wwMiniSyncPresence();
  });
}

try {
  wwMiniObserver = new MutationObserver(function () {
    wwScheduleMiniSync();
  });
  wwMiniObserver.observe(document.body, { childList: true });
  wwCleanups.push(function () {
    if (wwMiniObserver) wwMiniObserver.disconnect();
    wwMiniObserver = null;
    wwMiniUnmount();
  });
} catch (_) {}

wwScheduleMiniSync();

/* ---------------------------------------------------------------------------
   13. Register with LastWave
   ------------------------------------------------------------------------ */

function wwRegister(label, fn) {
  try {
    if (!LastWave || !LastWave.ui) return;
    var off = fn();
    if (typeof off === "function") wwCleanups.push(off);
  } catch (err) {
    if (window.console && console.warn) {
      console.warn("[winterwave] failed to register " + label + ":", err);
    }
  }
}

wwRegister("icon pack", function () {
  return LastWave.ui.registerIconPack && LastWave.ui.registerIconPack(WW_ICONS, pluginId);
});

wwRegister("workshop app", function () {
  return (
    LastWave.ui.registerCustomApp &&
    LastWave.ui.registerCustomApp(
      { id: "winterwave-workshop", route: WW_ROUTE, title: "Santa's Workshop", mount: wwMountDeck },
      pluginId
    )
  );
});

wwRegister("sidebar item", function () {
  return (
    LastWave.ui.registerSidebarItem &&
    LastWave.ui.registerSidebarItem(
      { id: "winterwave-nav", label: "Santa's Workshop", route: WW_ROUTE, icon: "workshop" },
      pluginId
    )
  );
});

/* ---------------------------------------------------------------------------
   14. Root attribute observer (Performance Mode, light variant, theme mode)
   ------------------------------------------------------------------------ */

var wwRootObserver = null;
try {
  wwRootObserver = new MutationObserver(function () {
    if (wwDisposed) return;
    wwPalette = wwReadPalette();
    wwScheduleMiniSync();
    if (!wwCanAnimate()) wwPaintStatic();
    else wwEnsureVizLoop();
  });
  wwRootObserver.observe(wwRoot, {
    attributes: true,
    attributeFilter: ["data-performance", "data-lw-theme-variant", "data-theme", "data-lw-mini-themed"]
  });
  wwCleanups.push(function () {
    if (wwRootObserver) wwRootObserver.disconnect();
    wwRootObserver = null;
  });
} catch (_) {}

/* ---------------------------------------------------------------------------
   15. Cleanup
   ------------------------------------------------------------------------ */

return function cleanupWinterWave() {
  wwDisposed = true;
  wwStateListeners.clear();
  if (wwHomeQueued) wwHomeQueued = false;
  if (wwVizRaf) cancelAnimationFrame(wwVizRaf);
  wwVizRaf = 0;
  wwVizJobs.forEach(function (job) {
    try {
      if (job.ro) job.ro.disconnect();
    } catch (_) {}
  });
  wwVizJobs.clear();
  if (wwLiveFlag) {
    wwLiveFlag = false;
    wwSetLive(false);
  }
  while (wwCleanups.length) {
    var off = wwCleanups.pop();
    try {
      if (typeof off === "function") off();
    } catch (_) {}
  }
  if (wwHomeEl && wwHomeEl.parentNode) wwHomeEl.parentNode.removeChild(wwHomeEl);
  wwHomeEl = null;
  if (wwDockCanvas && wwDockCanvas.parentNode) wwDockCanvas.parentNode.removeChild(wwDockCanvas);
  wwDockCanvas = null;
  wwDockJob = null;
  wwTreeHeroJob = null;
  wwRoot.style.removeProperty("--ww-rms");
};
