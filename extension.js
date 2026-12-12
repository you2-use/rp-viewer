/* Shared pure state helpers. Loaded by the extension runtime and Node tests. */
const ViewerState = (() => {
  "use strict";

  const SCHEMA_VERSION = 1;
  const SUPPORTED_ENGINE_VERSIONS = Object.freeze([]);
  const MAX_PRESETS = 40;
  const MAX_PRESET_NAME_LENGTH = 40;
  const PRESET_FILE_KIND = "marinara.roleplay-viewer-presets";
  const PRESET_FILE_VERSION = 1;
  const STYLE_KINDS = ["general", "dialogue", "emphasis", "thought", "backtick"];
  const BUBBLE_MODES = ["theme", "visible", "hidden"];
  const BREAK_MODES = ["word", "character"];
  const TOPBAR_MODES = ["show", "hide"];
  const SAFE_COLOR = /^(?:#[0-9a-fA-F]{3,8}|transparent)$/u;
  const SAFE_BACKGROUND_PATH = /^\/(?:api\/backgrounds\/file\/|api\/game-assets\/file\/)[^\s"'()]+$/u;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function clampNumber(value, fallback, min, max, step) {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) return fallback;
    const clamped = Math.min(max, Math.max(min, number));
    return step ? Math.round(clamped / step) * step : clamped;
  }

  function cleanColor(value) {
    return typeof value === "string" && SAFE_COLOR.test(value.trim()) ? value.trim() : null;
  }

  function cleanBubbleBackgroundColor(value) {
    return typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/u.test(value.trim()) ? value.trim() : null;
  }

  function cleanBackgroundRef(value) {
    return typeof value === "string" && SAFE_BACKGROUND_PATH.test(value) ? value : null;
  }

  function cleanFontFamily(value) {
    if (typeof value !== "string") return null;
    const result = value.trim();
    return result && result.length <= 120 && !/["'(){};]/u.test(result) ? result : null;
  }

  function defaultStyle() {
    return { color: null, backgroundColor: null, bold: false, underline: false, italic: false };
  }

  function defaultRoomSettings() {
    return {
      enabled: true,
      theme: {
        general: defaultStyle(),
        dialogue: defaultStyle(),
        emphasis: defaultStyle(),
        thought: defaultStyle(),
        backtick: defaultStyle(),
      },
      text: {
        fontFamily: null,
        applyFontToInput: false,
        paragraphIndent: false,
        fontSizePx: 18,
        lineHeight: 1.65,
        letterSpacingEm: 0,
        breakMode: "word",
        horizontalPaddingPx: 24,
      },
      screen: {
        backgroundColor: null,
        backgroundImageRef: null,
        backgroundOpacity: 100,
        bubbleMode: "theme",
        bubbleBackgroundColor: null,
        topBarMode: "show",
      },
    };
  }

  function cleanStyle(value) {
    const input = value && typeof value === "object" ? value : {};
    return {
      color: cleanColor(input.color),
      backgroundColor: cleanColor(input.backgroundColor),
      bold: input.bold === true,
      underline: input.underline === true,
      italic: input.italic === true,
    };
  }

  function cleanRoomSettings(value) {
    const input = value && typeof value === "object" ? value : {};
    const themeInput = input.theme && typeof input.theme === "object" ? input.theme : {};
    const textInput = input.text && typeof input.text === "object" ? input.text : {};
    const screenInput = input.screen && typeof input.screen === "object" ? input.screen : {};
    const defaults = defaultRoomSettings();
    const theme = {};
    for (const kind of STYLE_KINDS) theme[kind] = cleanStyle(themeInput[kind]);
    return {
      enabled: input.enabled !== false,
      theme,
      text: {
        fontFamily: cleanFontFamily(textInput.fontFamily),
        applyFontToInput: textInput.applyFontToInput === true,
        paragraphIndent: textInput.paragraphIndent === true,
        fontSizePx: clampNumber(textInput.fontSizePx, defaults.text.fontSizePx, 12, 32, 1),
        lineHeight: clampNumber(textInput.lineHeight, defaults.text.lineHeight, 1, 2.4, 0.05),
        letterSpacingEm: clampNumber(textInput.letterSpacingEm, defaults.text.letterSpacingEm, -0.08, 0.2, 0.01),
        breakMode: BREAK_MODES.includes(textInput.breakMode) ? textInput.breakMode : defaults.text.breakMode,
        horizontalPaddingPx: clampNumber(textInput.horizontalPaddingPx, defaults.text.horizontalPaddingPx, 0, 96, 1),
      },
      screen: {
        backgroundColor: cleanColor(screenInput.backgroundColor),
        backgroundImageRef: cleanBackgroundRef(screenInput.backgroundImageRef),
        backgroundOpacity: clampNumber(screenInput.backgroundOpacity, defaults.screen.backgroundOpacity, 0, 100, 1),
        bubbleMode: BUBBLE_MODES.includes(screenInput.bubbleMode) ? screenInput.bubbleMode : defaults.screen.bubbleMode,
        bubbleBackgroundColor: cleanBubbleBackgroundColor(screenInput.bubbleBackgroundColor),
        topBarMode: TOPBAR_MODES.includes(screenInput.topBarMode) ? screenInput.topBarMode : defaults.screen.topBarMode,
      },
    };
  }

  function normalizePreset(input, index) {
    if (!input || typeof input !== "object") return null;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name || name.length > MAX_PRESET_NAME_LENGTH) return null;
    const id = typeof input.id === "string" && /^[a-zA-Z0-9_-]{6,80}$/u.test(input.id) ? input.id : `preset-${index}`;
    const includeBackgroundImageRef = input.includeBackgroundImageRef === true;
    const settings = cleanRoomSettings(input.settings);
    if (!includeBackgroundImageRef) settings.screen.backgroundImageRef = null;
    return { id, name, includeBackgroundImageRef, settings };
  }

  function normalizeState(value) {
    const input = value && typeof value === "object" ? value : {};
    const roomsInput = input.rooms && typeof input.rooms === "object" ? input.rooms : {};
    const rooms = {};
    for (const [chatId, settings] of Object.entries(roomsInput)) {
      if (/^[a-zA-Z0-9_-]{1,256}$/u.test(chatId)) rooms[chatId] = cleanRoomSettings(settings);
    }
    const presetsInput = Array.isArray(input.presets) ? input.presets : [];
    const usedNames = new Set();
    const presets = [];
    for (const [index, preset] of presetsInput.entries()) {
      const normalized = normalizePreset(preset, index);
      const nameKey = normalized?.name.toLocaleLowerCase();
      if (!normalized || usedNames.has(nameKey) || presets.length >= MAX_PRESETS) continue;
      usedNames.add(nameKey);
      presets.push(normalized);
    }
    return { schemaVersion: SCHEMA_VERSION, engineCompatibility: [...SUPPORTED_ENGINE_VERSIONS], presets, rooms };
  }

  function createPresetId(existingPresets) {
    const taken = new Set(existingPresets.map((preset) => preset.id));
    let index = existingPresets.length + 1;
    while (taken.has(`preset-${index}`)) index += 1;
    return `preset-${index}`;
  }

  function addPreset(state, name, settings, includeBackgroundImageRef) {
    const next = normalizeState(state);
    const trimmed = typeof name === "string" ? name.trim() : "";
    if (!trimmed || trimmed.length > MAX_PRESET_NAME_LENGTH) throw new Error("프리셋 이름은 1~40자로 입력해 주세요.");
    if (next.presets.some((preset) => preset.name.localeCompare(trimmed, undefined, { sensitivity: "accent" }) === 0)) {
      throw new Error("같은 이름의 프리셋이 이미 있습니다.");
    }
    if (next.presets.length >= MAX_PRESETS) throw new Error(`프리셋은 최대 ${MAX_PRESETS}개까지 저장할 수 있습니다.`);
    const saved = cleanRoomSettings(settings);
    if (!includeBackgroundImageRef) saved.screen.backgroundImageRef = null;
    const preset = { id: createPresetId(next.presets), name: trimmed, includeBackgroundImageRef: includeBackgroundImageRef === true, settings: saved };
    next.presets.push(preset);
    return { state: next, preset };
  }

  function updatePreset(state, id, settings, includeBackgroundImageRef) {
    const next = normalizeState(state);
    const preset = next.presets.find((candidate) => candidate.id === id);
    if (!preset) throw new Error("선택한 프리셋을 찾을 수 없습니다.");
    preset.settings = cleanRoomSettings(settings);
    preset.includeBackgroundImageRef = includeBackgroundImageRef === true;
    if (!preset.includeBackgroundImageRef) preset.settings.screen.backgroundImageRef = null;
    return next;
  }

  function renamePreset(state, id, name) {
    const next = normalizeState(state);
    const preset = next.presets.find((candidate) => candidate.id === id);
    if (!preset) throw new Error("선택한 프리셋을 찾을 수 없습니다.");
    const trimmed = typeof name === "string" ? name.trim() : "";
    if (!trimmed || trimmed.length > MAX_PRESET_NAME_LENGTH) throw new Error("프리셋 이름은 1~40자로 입력해 주세요.");
    if (next.presets.some((candidate) => candidate.id !== id && candidate.name.localeCompare(trimmed, undefined, { sensitivity: "accent" }) === 0)) {
      throw new Error("같은 이름의 프리셋이 이미 있습니다.");
    }
    preset.name = trimmed;
    return next;
  }

  function deletePreset(state, id) {
    const next = normalizeState(state);
    const index = next.presets.findIndex((preset) => preset.id === id);
    if (index < 0) throw new Error("선택한 프리셋을 찾을 수 없습니다.");
    next.presets.splice(index, 1);
    return next;
  }

  function applyPreset(preset) {
    if (!preset || typeof preset !== "object") throw new Error("선택한 프리셋을 찾을 수 없습니다.");
    return cleanRoomSettings(preset.settings);
  }

  function exportPresets(state) {
    const normalized = normalizeState(state);
    return {
      kind: PRESET_FILE_KIND,
      version: PRESET_FILE_VERSION,
      presets: normalized.presets,
    };
  }

  function importPresets(state, value) {
    if (!value || typeof value !== "object" || value.kind !== PRESET_FILE_KIND || value.version !== PRESET_FILE_VERSION || !Array.isArray(value.presets)) {
      throw new Error("RP방 뷰어 설정에서 내려받은 프리셋 파일만 가져올 수 있습니다.");
    }
    let next = normalizeState(state);
    let imported = 0;
    let skipped = 0;
    for (const preset of value.presets) {
      const name = typeof preset?.name === "string" ? preset.name.trim() : "";
      try {
        const added = addPreset(next, name, preset?.settings, preset?.includeBackgroundImageRef === true);
        next = added.state;
        imported += 1;
      } catch {
        skipped += 1;
      }
    }
    return { state: next, imported, skipped };
  }

  return Object.freeze({
    SUPPORTED_ENGINE_VERSIONS,
    MAX_PRESETS,
    PRESET_FILE_KIND,
    PRESET_FILE_VERSION,
    STYLE_KINDS,
    defaultRoomSettings,
    cleanRoomSettings,
    normalizeState,
    addPreset,
    updatePreset,
    renamePreset,
    deletePreset,
    applyPreset,
    exportPresets,
    importPresets,
    clone,
  });
})();

if (typeof module !== "undefined") module.exports = ViewerState;


/* This file is inserted into Marinara's approved async full-page callback. */
const VIEWER_ROOT_ID = "mari-viewer-settings-root";
const VIEWER_ICON_SELECTOR = "[data-mari-viewer-trigger]";
const VIEWER_TRIGGER_HOST_SELECTOR = "[data-mari-viewer-trigger-host]";
const ROLEPLAY_ROOT_SELECTOR = '[data-component="ChatArea.Roleplay"] [data-chat-mode="roleplay"]';
const ROLEPLAY_TOOLBAR_SELECTOR = '[data-roleplay-top-controls="right"]';
const TEXT_SURFACE_SELECTOR = ".mari-message-content, .translation-text";
const DOCK_SELECTOR = '[data-chat-control-dock]';
const VIEWER_INSTANCE_KEY = "__marinaraChatViewerSettingsInstance";
const TOPBAR_REVEAL_MS = 6000;
const MAX_PRESET_IMPORT_BYTES = 1024 * 1024;
const stateApi = ViewerState;
const previousInstance = globalThis[VIEWER_INSTANCE_KEY];
if (previousInstance && typeof previousInstance.stop === "function") previousInstance.stop();
const currentInstance = { stopped: false, stop: () => { currentInstance.stopped = true; } };
globalThis[VIEWER_INSTANCE_KEY] = currentInstance;
const storageRecord = await marinara.storage.get();
if (currentInstance.stopped) return () => {};
let savedState = stateApi.normalizeState(storageRecord.viewerSettings);
// Placement is private extension data, separate from room styles/preset exports.
let viewerLayouts = Object.fromEntries(Object.entries(storageRecord.viewerLayouts ?? {}).filter(([id, layout]) =>
  /^[a-zA-Z0-9_-]{1,256}$/u.test(id) && layout && typeof layout === "object"
).map(([id, layout]) => [id, {
  docked: layout.docked === true,
  ...(Number.isFinite(layout.bubble?.x) && Number.isFinite(layout.bubble?.y) && Math.abs(layout.bubble.x) <= 100000 && Math.abs(layout.bubble.y) <= 100000 ? { bubble: { x: layout.bubble.x, y: layout.bubble.y } } : {}),
  ...(Number.isFinite(layout.width) && Number.isFinite(layout.height) ? {
    width: Math.max(240, Math.min(4096, layout.width)),
    height: Math.max(180, Math.min(4096, layout.height)),
  } : {}),
}]));
let dockSection = null;
let appliedSettingsKey = null;
let appliedTranscript = null;
let dragCleanup = null;
let dockDragCleanup = null;
let resizeCleanup = null;
let viewportFrame = 0;
let layoutSaveQueue = Promise.resolve();
let activeChatId = null;
let draft = stateApi.defaultRoomSettings();
let selectedPresetId = "room";
let activeTab = "theme";
let panelOpen = false;
let engineSupported = false;
let backgrounds = [];
let fonts = [];
let temporaryTopbar = false;
let topbarTimer = 0;
let applyFrame = 0;
let previewFrame = 0;
let navigationFrame = 0;
let presetImportInput = null;
let ignoringOwnMutations = false;
let triggerButton = null;
let triggerHost = null;
let appliedRoot = null;
let structureObserver = null;
let contentObserver = null;
let observedContentRoot = null;
let pendingDecorationScopes = new Set();
const desktopToolbarMedia = window.matchMedia("(min-width: 768px)");

function element(tag, options = {}) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text != null) node.textContent = options.text;
  if (options.type) node.type = options.type;
  if (options.title) node.title = options.title;
  if (options.disabled) node.disabled = true;
  if (options.attrs) for (const [key, value] of Object.entries(options.attrs)) node.setAttribute(key, String(value));
  return node;
}

function button(label, onClick, options = {}) {
  const node = element("button", { className: `mari-chrome-control mari-viewer-button ${options.variant === "primary" ? "mari-chrome-control--primary" : ""} ${options.variant ?? ""}`, text: label, type: "button" });
  node.disabled = Boolean(options.disabled);
  if (options.title) node.title = options.title;
  node.addEventListener("click", onClick);
  return node;
}

function inputLabel(label, control, description) {
  const wrapper = element("div", { className: "mari-viewer-field" });
  if (control.matches?.("input,select,textarea") && !control.hasAttribute("aria-label")) {
    control.setAttribute("aria-label", label);
  }
  wrapper.append(element("span", { className: "mari-viewer-label", text: label }), control);
  if (description) wrapper.append(element("span", { className: "mari-viewer-help", text: description }));
  return wrapper;
}

function rangeInput(value, min, max, step, onChange) {
  const control = element("input", { attrs: { type: "range", min, max, step, value } });
  control.addEventListener("input", () => onChange(Number(control.value)));
  return control;
}

function decimalPlaces(value) {
  const text = String(value);
  return text.includes(".") ? text.length - text.indexOf(".") - 1 : 0;
}

function stepperInput(label, value, min, max, step, unit, onChange) {
  const row = element("div", { className: "mari-viewer-stepper-row" });
  const name = element("span", { className: "mari-viewer-stepper-label", text: label });
  const valueLabel = element("output", { className: "mari-viewer-stepper-value" });
  const actions = element("div", { className: "mari-viewer-stepper-actions" });
  const precision = decimalPlaces(step);
  let current = Number(Number(value).toFixed(precision));
  const minus = button("−", () => update(current - step), { variant: "stepper", title: `${label} 줄이기` });
  const plus = button("+", () => update(current + step), { variant: "stepper", title: `${label} 늘리기` });
  const slider = rangeInput(current, min, max, step, (value) => update(value, true));
  slider.className = "mari-viewer-stepper-slider";
  slider.setAttribute("aria-label", `${label} 조절`);

  function sync() {
    valueLabel.value = `${current}${unit}`;
    valueLabel.textContent = `${current}${unit}`;
    slider.value = String(current);
    slider.setAttribute("aria-valuetext", `${current}${unit}`);
    minus.disabled = current <= min;
    plus.disabled = current >= max;
  }
  function update(value, deferPreview = false) {
    const next = Number(Math.min(max, Math.max(min, value)).toFixed(precision));
    if (next === current) return;
    current = next;
    sync();
    onChange(current, deferPreview);
  }
  sync();
  actions.append(minus, plus);
  row.append(name, valueLabel, actions, slider);
  return row;
}

function colorControl(label, value, fallback, onChange, accessibleLabel = label) {
  const row = element("div", { className: "mari-viewer-color-control" });
  const color = element("input", {
    attrs: { type: "color", value: value ?? fallback, "aria-label": `${accessibleLabel} 색상 선택` },
  });
  const enabledLabel = element("label", { className: "mari-viewer-check" });
  const enabled = element("input", { attrs: { type: "checkbox" } });
  enabled.checked = Boolean(value);
  enabledLabel.append(enabled, document.createTextNode(label));

  color.addEventListener("input", () => {
    enabled.checked = true;
    onChange(color.value, true);
  });
  enabled.addEventListener("change", () => onChange(enabled.checked ? color.value : null));
  row.append(color, enabledLabel);
  return row;
}

function selectInput(value, options, onChange) {
  const control = element("select");
  for (const option of options) {
    const item = element("option", { text: option.label, attrs: { value: option.value } });
    item.selected = option.value === value;
    control.append(item);
  }
  control.addEventListener("change", () => onChange(control.value));
  return control;
}

function checkbox(checked, label, onChange) {
  const wrapper = element("label", { className: "mari-viewer-check" });
  const control = element("input", { attrs: { type: "checkbox" } });
  control.checked = checked;
  control.addEventListener("change", () => onChange(control.checked));
  wrapper.append(control, document.createTextNode(label));
  return wrapper;
}

function currentChatId() {
  try {
    const value = localStorage.getItem("marinara-active-chat-id");
    return value && /^[a-zA-Z0-9_-]{1,256}$/u.test(value) ? value : null;
  } catch {
    return null;
  }
}

function currentRoleplayRoot() {
  return document.querySelector(ROLEPLAY_ROOT_SELECTOR);
}

async function sameOriginRequest(path, init) {
  const allowed = new Set(["/api/health", "/api/fonts", "/api/backgrounds", "/api/backgrounds/upload"]);
  if (!allowed.has(path)) throw new Error("허용되지 않은 내부 요청입니다.");
  const headers = new Headers(init?.headers);
  if (init?.method && init.method !== "GET") headers.set("x-marinara-csrf", "1");
  return fetch(path, { ...init, headers, credentials: "same-origin" });
}

async function loadSupportAndResources() {
  try {
    const health = await sameOriginRequest("/api/health");
    engineSupported = health.ok;
  } catch {
    engineSupported = false;
  }
  if (!engineSupported || currentInstance.stopped) return;
  try {
    const [fontResponse, backgroundResponse] = await Promise.all([
      sameOriginRequest("/api/fonts"),
      sameOriginRequest("/api/backgrounds"),
    ]);
    const listedFonts = fontResponse.ok ? await fontResponse.json() : [];
    const listedBackgrounds = backgroundResponse.ok ? await backgroundResponse.json() : [];
    fonts = Array.isArray(listedFonts) ? listedFonts : [];
    backgrounds = Array.isArray(listedBackgrounds) ? listedBackgrounds : [];
  } catch {
    fonts = [];
    backgrounds = [];
  }
}

function roomSettings() {
  return activeChatId && savedState.rooms[activeChatId] ? stateApi.clone(savedState.rooms[activeChatId]) : stateApi.defaultRoomSettings();
}

function setNotice(message, kind = "info") {
  if (currentInstance.stopped) return;
  const target = document.querySelector("[data-mari-viewer-notice]");
  if (!target) return;
  target.textContent = message;
  target.dataset.kind = kind;
}

function scheduleApply() {
  if (applyFrame) return;
  applyFrame = requestAnimationFrame(() => {
    applyFrame = 0;
    // Host messages can stream or rerender many times per second. Keep the
    // user's panel, focus, native pickers, and scroll position untouched.
    refreshForPage({ renderPanel: false, remountIcon: true });
  });
}

function styleValue(root, name, value) {
  if (value == null || value === "") root.style.removeProperty(name);
  else root.style.setProperty(name, String(value));
}

/*
 * Font families returned by Marinara can contain spaces and numeric tokens
 * (for example "Eulyoo 1945" or "Paperlogy 3 Light").  Such names must be
 * quoted when used as a CSS font-family value; otherwise the browser can
 * reject the family and fall back to sans-serif.
 */
function toCssFontFamilyValue(family) {
  const cleanFamily = typeof family === "string" ? family.trim() : "";
  if (!cleanFamily) return null;
  return `"${cleanFamily.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/*
 * Marinara renders messages with React, which keeps writing streamed text into
 * the same text nodes. Detaching or moving such a node makes every later chunk
 * invisible and leaves the old partial copy on screen. Keep the host node in
 * place, empty it, and show the decorated copy right behind it between two
 * comment markers. React never renders an empty text node, so any other value
 * means the host has written new text since the copy was made.
 *
 * Copies are updated in place. Replacing a whole message on every chunk removes
 * the element the browser anchors the reading position to, and WebKit then
 * scrolls back to the top of the message or past the text being read.
 */
const hostTextCopies = new WeakMap();

function restoreHostText({ node, source, start, end }) {
  hostTextCopies.delete(node);
  hostTextCopies.delete(start);
  if (start.parentNode && start.parentNode === end.parentNode) {
    while (start.nextSibling && start.nextSibling !== end) start.nextSibling.remove();
  }
  start.remove();
  end.remove();
  if (node.nodeValue === "") node.nodeValue = source;
}

function restoreText(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const copies = [];
  while (walker.nextNode()) {
    const copy = hostTextCopies.get(walker.currentNode);
    if (copy) copies.push(copy);
  }
  copies.forEach(restoreHostText);
}

// A copy outlives a text node that the host removes on its own.
function dropOrphanedCopies(records) {
  for (const record of records) {
    for (const node of record.removedNodes) {
      const copy = hostTextCopies.get(node);
      if (copy?.node === node && node.nextSibling !== copy.start) restoreHostText(copy);
    }
  }
}

// Make the nodes from `current` up to `end` equal to `wanted`, touching only differences.
function syncNodes(parent, current, end, wanted) {
  for (const next of wanted) {
    if (!current || current === end) {
      parent.insertBefore(next, end);
      continue;
    }
    const existing = current;
    current = current.nextSibling;
    if (existing.nodeType === Node.TEXT_NODE && next.nodeType === Node.TEXT_NODE) {
      if (existing.nodeValue !== next.nodeValue) existing.nodeValue = next.nodeValue;
    } else if (existing.cloneNode(false).isEqualNode(next.cloneNode(false))) {
      syncNodes(existing, existing.firstChild, null, [...next.childNodes]);
    } else {
      existing.replaceWith(next);
    }
  }
  while (current && current !== end) {
    const extra = current;
    current = current.nextSibling;
    extra.remove();
  }
}

function showHostText(node, copy, source, decorated) {
  if (!decorated) {
    if (copy) {
      copy.source = source;
      restoreHostText(copy);
    }
    return;
  }
  if (copy) {
    copy.source = source;
    syncNodes(node.parentNode, copy.start.nextSibling, copy.end, decorated);
  } else {
    const created = { node, source, start: document.createComment(""), end: document.createComment("") };
    hostTextCopies.set(node, created);
    hostTextCopies.set(created.start, created);
    node.after(created.start, ...decorated, created.end);
  }
  if (node.nodeValue !== "") node.nodeValue = "";
}

function restoreDialogueMarkers(root) {
  root.querySelectorAll("[data-mari-viewer-dialogue], [data-mari-viewer-dialogue-weight]").forEach((node) => {
    node.removeAttribute("data-mari-viewer-dialogue");
    node.removeAttribute("data-mari-viewer-dialogue-weight");
  });
}

const DIALOGUE_QUOTE_PAIRS = new Map([["\"", "\""], ["“", "”"], ["«", "»"], ["「", "」"], ["『", "』"]]);

const VIEWER_TEXT_SELECTOR = "[data-mari-viewer-thought], [data-mari-viewer-general], [data-mari-viewer-indent]";

function decorateDialogue(root, settings) {
  const dialogue = new Set();
  const styled = hasDialogueStyle(settings);
  const structuralSelector = "p,div,blockquote,ul,ol,li,table,thead,tbody,tr,td,th,h1,h2,h3,h4,h5,h6,hr,br";
  const candidates = Array.from(
    root.querySelectorAll(".mari-message-content strong, .mari-message-content span, .translation-text strong, .translation-text span"),
  );

  // Work from the innermost inline nodes outward. Marinara already wraps real
  // dialogue ranges in dedicated inline elements. A broader wrapper can also
  // happen to start with an opening quote and end with a closing quote when
  // the first and last paragraphs are dialogue; styling that wrapper would
  // incorrectly turn every paragraph between them into dialogue.
  for (const node of candidates.reverse()) {
    if (node.matches(VIEWER_TEXT_SELECTOR) || node.closest("code,pre")) continue;
    const rawText = node.textContent ?? "";
    const text = rawText.trim();
    const hostDialogueClass = node.matches("strong.text-black, strong.dark\\:text-white, span.text-black, span.dark\\:text-white");
    const fullyQuoted = text.length >= 2 && DIALOGUE_QUOTE_PAIRS.get(text[0]) === text[text.length - 1];

    // Trust Marinara's own dialogue wrapper first. The quote-boundary fallback
    // is intentionally limited to a simple leaf inline node so a multi-paragraph
    // container cannot be mistaken for one giant quoted passage.
    const hasStructuralChildren = Boolean(node.querySelector(structuralSelector));
    const hasNestedInlineCandidates = Boolean(node.querySelector(`:is(strong,span):not(${VIEWER_TEXT_SELECTOR})`));
    const hasParagraphBreakInText = /\n\s*\n/u.test(rawText);
    const safeQuoteFallback = fullyQuoted
      && !hasStructuralChildren
      && !hasNestedInlineCandidates
      && !hasParagraphBreakInText;

    if (!hostDialogueClass && !safeQuoteFallback) continue;
    dialogue.add(node);
    node.setAttribute("data-mari-viewer-dialogue-weight", "true");
    if (styled) node.setAttribute("data-mari-viewer-dialogue", "true");
    else node.removeAttribute("data-mari-viewer-dialogue");
  }
  root.querySelectorAll("[data-mari-viewer-dialogue], [data-mari-viewer-dialogue-weight]").forEach((node) => {
    if (dialogue.has(node)) return;
    node.removeAttribute("data-mari-viewer-dialogue");
    node.removeAttribute("data-mari-viewer-dialogue-weight");
  });
}

function hasThoughtStyle(settings) {
  const style = settings.theme.thought;
  return Boolean(style.color || style.backgroundColor || style.bold || style.underline || style.italic);
}

function hasDialogueStyle(settings) {
  const style = settings.theme.dialogue;
  return Boolean(style.color || style.backgroundColor || style.bold || style.underline || style.italic);
}

function needsTextDecoration(settings) {
  // An unchecked dialogue weight explicitly means normal, even without other
  // styles. Reuse the narrow transcript observer for newly rendered dialogue.
  return settings.enabled;
}

function decorateTextScope(root, settings) {
  decorateDialogue(root, settings);
  const surfaces = [...(root.matches?.(TEXT_SURFACE_SELECTOR) ? [root] : []), ...root.querySelectorAll(TEXT_SURFACE_SELECTOR)];
  for (const surface of surfaces) decorateSurface(surface, settings);
}

const THOUGHT_PATTERN = /((?<![\p{L}\p{N}_'])'[^'\n]+'(?![\p{L}\p{N}_'])|‘[^’\n]+’)/gu;

function viewerSpan(kind) {
  return element("span", { attrs: { [`data-mari-viewer-${kind}`]: "true" } });
}

function indentMarker() {
  return element("span", { attrs: { "data-mari-viewer-indent": "true", "aria-hidden": "true" } });
}

// Split text into plain text and one empty inline cue per paragraph that starts after a line break.
function indentText(source, flow) {
  if (!flow) return [document.createTextNode(source)];
  const nodes = [];
  let text = "";
  for (const part of source.split(/(\r?\n)/u)) {
    if (part === "\n" || part === "\r\n") {
      flow.afterBreak = true;
    } else if (flow.afterBreak && /\S/u.test(part)) {
      if (text) nodes.push(document.createTextNode(text));
      nodes.push(indentMarker());
      text = "";
      flow.afterBreak = false;
    }
    text += part;
  }
  if (text) nodes.push(document.createTextNode(text));
  return nodes;
}

// Returns the nodes to show for one host text node, or null when it needs no decoration.
function decorateText(parent, source, settings, flow) {
  const underline = settings.theme.general.underline;
  const thoughts = (hasThoughtStyle(settings) || underline) && !parent.closest("em,strong,del,code,pre,script,style");
  // A text-decoration drawn on a parent cannot be removed by a child in CSS.
  // Wrap only ordinary text when general underline is enabled, leaving the
  // three separately configurable kinds free to opt out.
  const general = underline && !parent.closest("em,code,pre,script,style,[data-mari-viewer-dialogue]");
  const nodes = [];
  // The pattern's only group puts every thought at an odd index.
  (thoughts ? source.split(THOUGHT_PATTERN) : [source]).forEach((part, index) => {
    if (!part) return;
    const content = indentText(part, flow);
    const kind = index % 2 ? "thought" : general ? "general" : null;
    if (!kind) {
      nodes.push(...content);
      return;
    }
    const wrapper = viewerSpan(kind);
    wrapper.append(...content);
    nodes.push(wrapper);
  });
  return nodes.some((node) => node instanceof Element) ? nodes : null;
}

function decorateSurface(surface, settings) {
  const blocks = "p,div,blockquote,pre,ul,ol,li,table,thead,tbody,tr,td,th,h1,h2,h3,h4,h5,h6";
  const excluded = "pre,script,style,ul,ol,table,h1,h2,h3,h4,h5,h6";
  const indent = settings.text.paragraphIndent;
  const walker = document.createTreeWalker(surface, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  // First lines of block elements use CSS text-indent; empty inline cues
  // cover hard line breaks without altering message text or wrapping flow.
  const flow = { afterBreak: false };
  let block = surface;
  let copyEnd = null;
  const codeMarkers = new Set();
  const usedMarkers = new Set();
  for (const node of nodes) {
    if (copyEnd) {
      if (node === copyEnd) copyEnd = null;
      continue;
    }
    if (node.nodeType === Node.COMMENT_NODE) {
      copyEnd = hostTextCopies.get(node)?.end ?? null;
      continue;
    }
    const parent = node instanceof Element ? node : node.parentElement;
    if (!parent || parent.closest(TEXT_SURFACE_SELECTOR) !== surface) continue;
    if (parent.hasAttribute("data-mari-viewer-indent")) {
      codeMarkers.add(parent);
      continue;
    }
    const nextBlock = parent.closest(blocks);
    if (nextBlock !== block) { block = nextBlock; flow.afterBreak = false; }
    const indentable = indent && !parent.closest(excluded);
    if (!indentable) flow.afterBreak = false;
    if (node instanceof Element) {
      if (!indentable) continue;
      // Markdown removes the first boundary newline after a horizontal rule.
      // Treat the rule itself as a paragraph break so the body starts indented.
      if (node.tagName === "BR" || node.tagName === "HR") flow.afterBreak = true;
      // Insert before inline code, preserving its literal contents and DOM.
      if (node.tagName === "CODE" && flow.afterBreak && /\S/u.test(node.textContent ?? "")) {
        if (!codeMarkers.has(node.previousSibling)) node.before(indentMarker());
        usedMarkers.add(node.previousSibling);
        flow.afterBreak = false;
      }
      continue;
    }
    let copy = hostTextCopies.get(node);
    if (copy && node.nextSibling !== copy.start) {
      restoreHostText(copy);
      copy = undefined;
    }
    const source = node.nodeValue || copy?.source;
    if (!source) continue;
    const inCode = parent.closest("code");
    if (inCode && /\S/u.test(source)) flow.afterBreak = false;
    showHostText(node, copy, source, decorateText(parent, source, settings, indentable && !inCode ? flow : null));
  }
  for (const marker of codeMarkers) if (!usedMarkers.has(marker)) marker.remove();
}

function restoreParagraphIndents(root) {
  root.querySelectorAll("[data-mari-viewer-indent]").forEach((node) => node.remove());
}

function syncBackground(root, settings) {
  let layer = root.querySelector("[data-mari-viewer-background-layer]");
  const image = settings.screen.backgroundImageRef;
  if (!image) {
    layer?.remove();
    return;
  }
  if (!layer) {
    layer = element("div", { className: "mari-viewer-background-layer", attrs: { "data-mari-viewer-background-layer": "true", "aria-hidden": "true" } });
    root.prepend(layer);
  }
  layer.style.backgroundImage = `url("${image}")`;
  layer.style.opacity = String(settings.screen.backgroundOpacity / 100);
}

function hideTopbar(settings, hasRoleplay) {
  const topbar = document.querySelector('header[data-component="TopBar"]');
  const safeArea = topbar?.previousElementSibling;
  const hidden = Boolean(hasRoleplay && settings?.enabled && settings.screen.topBarMode === "hide" && !temporaryTopbar);
  document.documentElement.toggleAttribute("data-mari-viewer-topbar-hidden", hidden);
  if (safeArea?.tagName === "DIV") safeArea.toggleAttribute("data-mari-viewer-safe-area", hidden);
  syncMobileYoutubeWidget(hidden);
}

function syncMobileYoutubeWidget(hidden) {
  // Marinara may mount multiple mobile music sources in this stable layer. A source can
  // change while the same RP room remains open, so hide the current widget
  // layer rather than guessing a YouTube-only Tailwind class.
  document.querySelectorAll('[data-component="MobileMusicWidgetLayer"]').forEach((node) => {
    node.toggleAttribute("data-mari-viewer-mobile-music-hidden", hidden);
  });
}

function applySettings(root, settings) {
  if (settings.enabled) root.setAttribute("data-mari-viewer-active", "true");
  else root.removeAttribute("data-mari-viewer-active");
  if (settings.enabled) root.dataset.mariViewerBubble = settings.screen.bubbleMode;
  else delete root.dataset.mariViewerBubble;
  const ownsBackground = Boolean(
    settings.enabled && (settings.screen.backgroundColor || settings.screen.backgroundImageRef),
  );
  root.toggleAttribute("data-mari-viewer-background-override", ownsBackground);
  const cssFontFamily = toCssFontFamilyValue(settings.text.fontFamily);
  styleValue(root, "--mari-viewer-font-family", cssFontFamily ? `${cssFontFamily}, sans-serif` : null);
  root.toggleAttribute(
    "data-mari-viewer-input-font",
    Boolean(settings.enabled && settings.text.applyFontToInput && cssFontFamily),
  );
  root.toggleAttribute("data-mari-viewer-paragraph-indent", Boolean(settings.enabled && settings.text.paragraphIndent));
  root.toggleAttribute("data-mari-viewer-general-color", Boolean(settings.enabled && settings.theme.general.color));
  const backtick = settings.theme.backtick;
  root.toggleAttribute("data-mari-viewer-backtick-style", Boolean(settings.enabled && (backtick.color || backtick.backgroundColor || backtick.bold || backtick.underline || backtick.italic)));
  styleValue(root, "--mari-viewer-font-size", `${settings.text.fontSizePx}px`);
  styleValue(root, "--mari-viewer-line-height", settings.text.lineHeight);
  styleValue(root, "--mari-viewer-letter-spacing", `${settings.text.letterSpacingEm}em`);
  styleValue(root, "--mari-viewer-horizontal-padding", `${settings.text.horizontalPaddingPx}px`);
  styleValue(root, "--mari-viewer-background-color", settings.screen.backgroundColor);
  styleValue(root, "--mari-viewer-bubble-background", settings.enabled ? settings.screen.bubbleBackgroundColor : null);
  root.dataset.mariViewerBreak = settings.text.breakMode;
  for (const kind of stateApi.STYLE_KINDS) {
    const style = settings.theme[kind];
    styleValue(root, `--mari-viewer-${kind}-color`, style.color);
    styleValue(root, `--mari-viewer-${kind}-background`, style.backgroundColor);
    styleValue(root, `--mari-viewer-${kind}-weight`, style.bold ? "700" : null);
    styleValue(root, `--mari-viewer-${kind}-decoration`, style.underline ? "underline" : null);
    styleValue(root, `--mari-viewer-${kind}-font-style`, style.italic ? "italic" : null);
  }
  syncBackground(root, settings.enabled ? settings : { screen: { backgroundImageRef: null } });
  if (needsTextDecoration(settings)) decorateTextScope(root, settings);
  else {
    restoreDialogueMarkers(root);
    restoreParagraphIndents(root);
    restoreText(root);
  }
  appliedRoot = root;
}

function clearSettings(targetRoot = appliedRoot ?? currentRoleplayRoot()) {
  const root = targetRoot;
  if (root) {
    root.removeAttribute("data-mari-viewer-active");
    root.removeAttribute("data-mari-viewer-background-override");
    root.removeAttribute("data-mari-viewer-input-font");
    root.removeAttribute("data-mari-viewer-paragraph-indent");
    root.removeAttribute("data-mari-viewer-general-color");
    root.removeAttribute("data-mari-viewer-backtick-style");
    delete root.dataset.mariViewerBubble;
    delete root.dataset.mariViewerBreak;
    restoreDialogueMarkers(root);
    restoreParagraphIndents(root);
    restoreText(root);
    root.querySelector("[data-mari-viewer-background-layer]")?.remove();
    for (const name of Array.from(root.style)) {
      if (name.startsWith("--mari-viewer-")) root.style.removeProperty(name);
    }
  }
  document.documentElement.removeAttribute("data-mari-viewer-topbar-hidden");
  document.querySelector("[data-mari-viewer-safe-area]")?.removeAttribute("data-mari-viewer-safe-area");
  syncMobileYoutubeWidget(false);
  if (root === appliedRoot) { appliedRoot = null; appliedSettingsKey = null; appliedTranscript = null; }
}

function makeIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M12 3v18M3 12h18M5 5l14 14M19 5 5 19");
  svg.append(path);
  return svg;
}

/* Lucide v0.513.0 SVG definitions. ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
// Static Lucide definitions are shared by all six preset actions and panel renders.
const PRESET_ACTION_ICON_NODES = {
  "save": [
    [
      "path",
      {
        "d": "M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
      }
    ],
    [
      "path",
      {
        "d": "M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"
      }
    ],
    [
      "path",
      {
        "d": "M7 3v4a1 1 0 0 0 1 1h7"
      }
    ]
  ],
  "rename": [
    [
      "path",
      {
        "d": "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
      }
    ],
    [
      "path",
      {
        "d": "m15 5 4 4"
      }
    ]
  ],
  "create": [
    [
      "path",
      {
        "d": "M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4"
      }
    ],
    [
      "path",
      {
        "d": "M14 2v4a2 2 0 0 0 2 2h4"
      }
    ],
    [
      "path",
      {
        "d": "M3 15h6"
      }
    ],
    [
      "path",
      {
        "d": "M6 12v6"
      }
    ]
  ],
  "import": [
    [
      "path",
      {
        "d": "M12 15V3"
      }
    ],
    [
      "path",
      {
        "d": "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
      }
    ],
    [
      "path",
      {
        "d": "m7 10 5 5 5-5"
      }
    ]
  ],
  "export": [
    [
      "path",
      {
        "d": "M12 3v12"
      }
    ],
    [
      "path",
      {
        "d": "m17 8-5-5-5 5"
      }
    ],
    [
      "path",
      {
        "d": "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
      }
    ]
  ],
  "delete": [
    [
      "path",
      {
        "d": "M3 6h18"
      }
    ],
    [
      "path",
      {
        "d": "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"
      }
    ],
    [
      "path",
      {
        "d": "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"
      }
    ],
    [
      "line",
      {
        "x1": "10",
        "x2": "10",
        "y1": "11",
        "y2": "17"
      }
    ],
    [
      "line",
      {
        "x1": "14",
        "x2": "14",
        "y1": "11",
        "y2": "17"
      }
    ]
  ]
};

function makePresetActionIcon(kind) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [key, value] of Object.entries({ viewBox: "0 0 24 24", width: "0.875rem", height: "0.875rem", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(key, String(value));
  for (const [tag, attributes] of PRESET_ACTION_ICON_NODES[kind]) {
    const shape = document.createElementNS(svg.namespaceURI, tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}

function iconButton(label, onClick, icon) {
  const node = button("", onClick, { variant: "icon", title: label });
  node.setAttribute("aria-label", label);
  node.append(icon);
  return node;
}

function downloadPresets() {
  const preset = selectedPreset();
  if (!preset) return;
  const payload = JSON.stringify(stateApi.exportPresets({ ...savedState, presets: [preset] }), null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
  const anchor = element("a", { attrs: { href: url, download: `${preset.name.replace(/[\\/:*?"<>|]/g, "_")}.rp-viewer-preset.json` } });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  marinara.setTimeout(() => URL.revokeObjectURL(url), 0);
  setNotice(`“${preset.name}” 프리셋을 내보냈습니다.`);
}

function requestPresetImport() {
  presetImportInput?.remove();
  // Keep the temporary picker connected to the document, matching the Convo
  // viewer extension so Marinara's embedded browser reliably fires `change`.
  const input = element("input", { attrs: { type: "file", accept: ".json,application/json", hidden: "true", "aria-label": "프리셋 파일 가져오기" } });
  presetImportInput = input;
  const remove = () => {
    input.remove();
    if (presetImportInput === input) presetImportInput = null;
  };
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    try {
      if (!file) return;
      if (file.size > MAX_PRESET_IMPORT_BYTES) {
        setNotice("프리셋 파일은 1MB 이하만 가져올 수 있습니다.", "error");
        return;
      }
      const parsed = JSON.parse(await file.text());
      if (currentInstance.stopped) return;
      const previousIds = new Set(savedState.presets.map((preset) => preset.id));
      const result = stateApi.importPresets(savedState, parsed);
      await persist(result.state);
      const importedPreset = result.state.presets.find((preset) => !previousIds.has(preset.id));
      if (importedPreset) { selectedPresetId = importedPreset.id; draft = stateApi.applyPreset(importedPreset); }
      refreshForPage({ renderPanel: false, remountIcon: false });
      renderPanel();
      const skipped = result.skipped > 0 ? `, ${result.skipped}개는 같은 이름·형식 오류·저장 한도로 건너뛰었습니다.` : "";
      setNotice(`${result.imported}개 프리셋을 추가했습니다${skipped}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "프리셋 파일을 가져오지 못했습니다.", "error");
    } finally {
      remove();
    }
  }, { once: true });
  input.addEventListener("cancel", remove, { once: true });
  document.body.append(input);
  input.click();
}

function syncTriggerPressedState() {
  if (!triggerButton) return;
  triggerButton.setAttribute("aria-expanded", String(panelOpen));
}

// External full-page addons cannot access React's private window/menu stores.
// Use the native DOM surfaces and keep placement in the addon's own storage.
let launcherFrame = 0;
let launcherResize = null;
let launcherRoot = null;
let launcherResizeTargets = new Set();
let launcherDrag = null;
let launcherSuppressClick = false;
let launcherTouchHandled = false;
let launcherPoint = null;
let menuRow = null;
let compactLauncher = null;
let compactMenu = null;
let compactOpen = false;

function launcherBounds() {
  const root = launcherRoot;
  const area = (root?.closest('[data-component="CenterContent"]') ?? root)?.getBoundingClientRect();
  const top = document.querySelector('[data-component="TopBar"]')?.getBoundingClientRect().bottom ?? 0;
  const composer = root?.querySelector('.chat-input-container, [data-chat-input-container], [data-chat-composer]')?.getBoundingClientRect();
  const viewport = window.visualViewport;
  return { left: Math.max(0, area?.left ?? 0) + 8, top: Math.max(top, area?.top ?? 0) + 8,
    right: Math.min(window.innerWidth, area?.right ?? window.innerWidth) - 8,
    bottom: Math.min(window.innerHeight, area?.bottom ?? window.innerHeight,
      viewport ? viewport.offsetTop + viewport.height : Infinity, composer?.height ? composer.top : Infinity) - 8 };
}
function clampLauncher(point, bounds, size) {
  return { x: Math.max(bounds.left, Math.min(Math.max(bounds.left, bounds.right - size), point.x)),
    y: Math.max(bounds.top, Math.min(Math.max(bounds.top, bounds.bottom - size), point.y)) };
}
function otherLauncherRects() {
  // Only at placement/gesture boundaries; pointermove uses the frozen snapshot.
  return [...document.querySelectorAll('.mari-window-bubble')].filter(node => node !== triggerButton && node !== compactLauncher &&
    !node.closest('[data-chat-tools-menu], [data-mari-viewer-compact-menu]') && node.getClientRects().length)
    .map(node => { const r = node.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
}
function dropLauncher(raw, others, bounds, size, snap = true) {
  let point = clampLauncher(raw, bounds, size);
  if (snap) for (const axis of ['x', 'y']) {
    const cross = axis === 'x' ? 'y' : 'x';
    const dimension = axis === 'x' ? 'width' : 'height';
    const crossDimension = axis === 'x' ? 'height' : 'width';
    let best = null;
    for (const other of others) {
      const beside = point[cross] < other[cross] + other[crossDimension] + 8 && other[cross] < point[cross] + size + 8;
      const candidates = [other[axis], other[axis] + (other[dimension] - size) / 2, other[axis] + other[dimension] - size];
      if (beside) candidates.unshift(other[axis] + other[dimension] + 8, other[axis] - size - 8);
      for (const value of candidates) if (Math.abs(value - point[axis]) <= 8 && (!best || Math.abs(value - point[axis]) < best.distance))
        best = { value, distance: Math.abs(value - point[axis]) };
    }
    if (best) point[axis] = best.value;
  }
  point = clampLauncher(point, bounds, size);
  const free = p => others.every(o => p.x + size <= o.x || p.x >= o.x + o.width || p.y + size <= o.y || p.y >= o.y + o.height);
  if (free(point)) return point;
  for (const gap of [8, 0]) {
    const xs = new Set([point.x, bounds.left, bounds.right - size]);
    const ys = new Set([point.y, bounds.top, bounds.bottom - size]);
    for (const other of others) { xs.add(other.x - size - gap); xs.add(other.x + other.width + gap); ys.add(other.y - size - gap); ys.add(other.y + other.height + gap); }
    const candidates = [...xs].flatMap(x => [...ys].map(y => ({ x, y }))).sort((a,b) =>
      (a.x-raw.x)**2+(a.y-raw.y)**2 - ((b.x-raw.x)**2+(b.y-raw.y)**2));
    const available = candidates.find(p => p.x >= bounds.left && p.y >= bounds.top && p.x + size <= bounds.right && p.y + size <= bounds.bottom && free(p));
    if (available) return available;
  }
  return point;
}
function paintLauncher(point) {
  launcherPoint = point;
  triggerButton.style.left = `${point.x}px`;
  triggerButton.style.top = `${point.y}px`;
}
function saveLauncherPoint(point) {
  if (!activeChatId || currentInstance.stopped) return;
  viewerLayouts[activeChatId] = { ...viewerLayouts[activeChatId], bubble: point };
  saveViewerLayout().catch(() => setNotice('버튼 위치를 저장하지 못했습니다.', 'error'));
}
function cancelLauncherDrag() {
  if (launcherDrag) {
    triggerButton?.releasePointerCapture?.(launcherDrag.pointerId);
    launcherDrag = null;
  }
  triggerButton?.removeAttribute('data-dragging');
  if (launcherFrame) cancelAnimationFrame(launcherFrame);
  launcherFrame = 0;
}
function attachLauncherMovement(node) {
  node.addEventListener('pointerdown', event => {
    launcherTouchHandled = false;
    launcherSuppressClick = false;
    if (!desktopToolbarMedia.matches || event.button !== 0 || launcherDrag) return;
    const r = node.getBoundingClientRect();
    launcherDrag = { pointerId: event.pointerId, chatId: activeChatId, startX: event.clientX, startY: event.clientY,
      start: { x: r.left, y: r.top }, bounds: launcherBounds(), size: Math.max(r.width, r.height),
      others: otherLauncherRects(), moved: false, threshold: event.pointerType === 'mouse' ? 4 : 10 };
    node.setPointerCapture?.(event.pointerId);
  });
  const readDrop = (drag, event) => dropLauncher({ x: drag.start.x + event.clientX - drag.startX,
    y: drag.start.y + event.clientY - drag.startY }, event.altKey ? [] : drag.others, drag.bounds, drag.size, !event.altKey);
  node.addEventListener('pointermove', event => {
    const drag = launcherDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY) < drag.threshold) return;
    drag.moved = true;
    node.setAttribute('data-dragging','true');
    drag.next = readDrop(drag, event);
    if (!launcherFrame) launcherFrame = requestAnimationFrame(() => { launcherFrame = 0; if (launcherDrag === drag) paintLauncher(drag.next); });
  });
  const end = event => {
    const drag = launcherDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = readDrop(drag, event);
    cancelLauncherDrag();
    if (event.type === 'pointercancel' || drag.chatId !== activeChatId) { launcherSuppressClick=drag.moved;paintLauncher(drag.start);if(drag.boundsChanged) scheduleLauncherPlacement();return; }
    if (drag.moved) { launcherSuppressClick = true; paintLauncher(point); saveLauncherPoint(point); }
    if(drag.boundsChanged) scheduleLauncherPlacement();
    if (event.pointerType === 'touch') {
      launcherTouchHandled = true;
      if (!drag.moved) openViewerFromLauncher();
    }
  };
  node.addEventListener('pointerup',end);
  node.addEventListener('pointercancel',end);
  node.addEventListener('lostpointercapture', () => { if (launcherDrag) { const start=launcherDrag.start;launcherSuppressClick=launcherDrag.moved;cancelLauncherDrag();paintLauncher(start); } });
  node.addEventListener('touchend', event => { if (launcherTouchHandled && event.cancelable) event.preventDefault(); }, { passive: false });
  node.addEventListener('keydown', event => {
    launcherSuppressClick = false; launcherTouchHandled = false;
    if (!desktopToolbarMedia.matches) return;
    const step = event.shiftKey ? 50 : 10;
    const delta = { ArrowLeft: [-step,0], ArrowRight: [step,0], ArrowUp: [0,-step], ArrowDown: [0,step] }[event.key];
    if (!delta || !launcherPoint) return;
    event.preventDefault(); event.stopPropagation();
    const r=node.getBoundingClientRect();
    const next = dropLauncher({x:launcherPoint.x+delta[0],y:launcherPoint.y+delta[1]},otherLauncherRects(),launcherBounds(),Math.max(r.width,r.height),false);
    paintLauncher(next);saveLauncherPoint(next);
  });
}
function openViewerFromLauncher() {
  panelOpen = !panelOpen;
  if (!panelOpen) draft = roomSettings();
  syncTriggerPressedState();renderPanel();refreshForPage({ renderPanel: false, remountIcon: false });
}
function bindLauncherBounds(root) {
  launcherRoot = root;
  if (!root) { launcherResize?.disconnect();launcherResize=null;launcherResizeTargets.clear();return; }
  if (!launcherResize && typeof ResizeObserver !== 'undefined') launcherResize=new ResizeObserver(scheduleLauncherPlacement);
  const targets = new Set([root, root.closest('[data-component="CenterContent"]'), document.querySelector('[data-component="TopBar"]'),
    root.querySelector('.chat-input-container, [data-chat-input-container], [data-chat-composer]'), triggerButton].filter(Boolean));
  for (const target of launcherResizeTargets) if (!targets.has(target)) launcherResize?.unobserve(target);
  for (const target of targets) if (!launcherResizeTargets.has(target)) launcherResize?.observe(target);
  launcherResizeTargets=targets;
}
function scheduleLauncherPlacement() {
  if (currentInstance.stopped) return;
  if (launcherDrag) { launcherDrag.boundsChanged = true;return; }
  if (launcherFrame) return;
  launcherFrame = requestAnimationFrame(() => { launcherFrame = 0; positionLauncher(); });
}
function positionLauncher() {
  if (!triggerButton?.isConnected || !desktopToolbarMedia.matches || launcherDrag) return;
  const r = triggerButton.getBoundingClientRect();
  const size = Math.max(r.width,r.height) || 32;
  const bounds = launcherBounds();
  const stored = viewerLayouts[activeChatId]?.bubble;
  const point = stored ?? { x: bounds.right - size - (size + 8), y: bounds.top };
  paintLauncher(dropLauncher(point,otherLauncherRects(),bounds,size,false));
}
function removeCompactSurface() {
  menuRow?.remove();compactLauncher?.remove();compactMenu?.remove();compactOpen=false;
}
function closeCompactMenu() {
  if (compactMenu?.isConnected) { compactOpen=false;compactMenu.remove();compactLauncher?.setAttribute('aria-expanded','false'); }
  else document.querySelector('[data-chat-tools-menu-button]')?.click();
}
function syncCompactLauncher(root) {
  if (!menuRow) menuRow = element('div',{ className: 'mari-viewer-menu-row relative flex min-h-[44px] shrink-0 items-center justify-center',
    attrs: { 'data-mari-viewer-menu-row': 'true', 'data-chat-tools-menu-item': 'extension:rp-viewer' } });
  triggerButton.style.left = '';triggerButton.style.top = '';
  triggerButton.classList.add('mari-chat-tools-button');triggerButton.setAttribute('data-presentation','sheet');
  triggerButton.setAttribute('data-chat-tools-menu-tool','extension:rp-viewer');
  if (triggerButton.parentElement !== menuRow) menuRow.append(triggerButton);
  const nativeLauncher = document.querySelector('[data-chat-tools-menu-button]');
  const nativeMenu = document.querySelector('[data-chat-tools-menu]');
  if (nativeLauncher) {
    compactLauncher?.remove();compactMenu?.remove();compactOpen=false;
    const list = nativeMenu?.lastElementChild;
    if (list && menuRow.parentElement !== list) list.append(menuRow);
    else if (!list) menuRow.remove();
    return;
  }
  // The engine hides its menu when it has no native tools. Supply the same single
  // ellipsis entry point for this addon; relinquish it as soon as native tools mount.
  const host=ensureFallbackTriggerHost(root);
  if (!compactLauncher) {
    compactLauncher=element('button',{className:'mari-window-bubble relative',type:'button',title:'채팅 도구',
      attrs:{'data-mari-viewer-compact-launcher':'true','data-presentation':'sheet','aria-label':'채팅 도구','aria-expanded':'false'}});
    const paint=element('span',{className:'mari-window-bubble__paint pointer-events-none',attrs:{'aria-hidden':'true'}});
    const icon=element('span',{className:'mari-window-bubble__icon'});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-width':2,'aria-hidden':'true'})) svg.setAttribute(key,String(value));
    for(const x of [12,19,5]) { const circle=document.createElementNS(svg.namespaceURI,'circle');circle.setAttribute('cx',String(x));circle.setAttribute('cy','12');circle.setAttribute('r','1');svg.append(circle); }
    icon.append(svg);compactLauncher.append(paint,icon);
    compactLauncher.addEventListener('click',()=>{compactOpen=!compactOpen;syncCompactLauncher(launcherRoot);});
  }
  if(compactLauncher.parentElement!==host) host.append(compactLauncher);
  compactLauncher.setAttribute('aria-expanded',String(compactOpen));
  if (!compactOpen) { compactMenu?.remove();menuRow.remove();return; }
  if(!compactMenu) compactMenu=element('div',{className:'mari-viewer-compact-menu',attrs:{'data-mari-viewer-compact-menu':'true',role:'group','aria-label':'채팅 도구'}});
  if(compactMenu.parentElement!==host) host.append(compactMenu);
  if(menuRow.parentElement!==compactMenu) compactMenu.append(menuRow);
}
function handleLauncherOutside(event) {
  if(compactOpen && !triggerHost?.contains(event.target)) closeCompactMenu();
}
function handleCompactEscape(event) {
  if (compactOpen && event.key === 'Escape') { event.preventDefault();event.stopPropagation();closeCompactMenu();compactLauncher?.focus({preventScroll:true}); }
}
function handleNativeBubbleRelease(event) {
  if (event.target instanceof Element && event.target.closest('.mari-window-bubble') && !isViewerOwned(event.target)) scheduleLauncherPlacement();
}

function makeToolbarTrigger() {
  const node = element("button", { className: "mari-window-bubble mari-viewer-trigger", type: "button", title: "RP방 뷰어 설정 — 드래그로 이동",
    attrs: { "data-mari-viewer-trigger": "true", "data-window": "extension:rp-viewer", "aria-label": "RP방 뷰어 설정", "aria-expanded": String(panelOpen) } });
  const paint = element("span", { className: "mari-window-bubble__paint pointer-events-none", attrs: { "aria-hidden": "true" } });
  const icon = element("span", { className: "mari-window-bubble__icon" });icon.append(makeIcon());node.append(paint,icon);
  attachLauncherMovement(node);
  node.addEventListener("click", event => {
    event.preventDefault();event.stopPropagation();
    if (launcherSuppressClick || launcherTouchHandled) { launcherSuppressClick=false;launcherTouchHandled=false;return; }
    if (!desktopToolbarMedia.matches) closeCompactMenu();
    openViewerFromLauncher();
  });
  return node;
}

function ensureFallbackTriggerHost(root) {
  if (triggerHost?.isConnected && triggerHost.parentElement === root) return triggerHost;
  triggerHost?.remove();
  triggerHost = element("div", {
    className: "mari-viewer-trigger-host",
    attrs: { "data-mari-viewer-trigger-host": "true" },
  });
  root.append(triggerHost);
  return triggerHost;
}

function mountIcon() {
  const root = currentRoleplayRoot();
  if (!engineSupported || !root) {
    cancelLauncherDrag();bindLauncherBounds(null);removeCompactSurface();
    triggerButton?.remove();triggerHost?.remove();triggerHost=null;
    dockDragCleanup?.();dockSection?.remove();dockSection=null;return;
  }
  if (!triggerButton) triggerButton=makeToolbarTrigger();
  bindLauncherBounds(root);
  if (viewerLayouts[activeChatId]?.docked && syncDockSection()) {
    cancelLauncherDrag();removeCompactSurface();triggerButton.remove();triggerHost?.remove();triggerHost=null;return;
  }
  dockDragCleanup?.();dockSection?.remove();dockSection=null;
  if (desktopToolbarMedia.matches) {
    removeCompactSurface();triggerButton.removeAttribute('data-presentation');
    triggerButton.removeAttribute('data-chat-tools-menu-tool');triggerButton.classList.remove('mari-chat-tools-button');
    const host=ensureFallbackTriggerHost(root);
    if(triggerButton.parentElement!==host) host.append(triggerButton);
    scheduleLauncherPlacement();
  } else { cancelLauncherDrag();syncCompactLauncher(root); }
  syncTriggerPressedState();
}

function makeActionIcon(kind) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const size = kind === "dock" ? 14 : "0.75rem";
  for (const [key, value] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(key, String(value));
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", kind === "dock" ? "M9 10 4 5l5-5 M4 5h10a6 6 0 0 1 0 12h-2"
    : kind === "chevron" ? "m6 9 6 6 6-6"
    : "M15 3h6v6 M10 14 21 3 M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6");
  svg.append(path);
  return svg;
}

function revealChatSettings() {
  const slot = document.querySelector(DOCK_SELECTOR);
  const windowNode = slot?.closest(".mari-window");
  if (slot && windowNode && !windowNode.hidden && windowNode.getClientRects().length) return;
  document.querySelector('[data-chat-settings-button], [data-chat-toolbar-panel-action="settings"]')?.click();
}

async function setDocked(docked) {
  if (!activeChatId || currentInstance.stopped) return;
  viewerLayouts[activeChatId] = { ...viewerLayouts[activeChatId], docked };
  panelOpen = true;
  if (docked) revealChatSettings();
  // Layout writes are serialized, so a fast put-in/take-out cannot restore an old state.
  const saving = saveViewerLayout();
  refreshForPage({ renderPanel: true, remountIcon: true });
  if (!docked) document.querySelector(".mari-viewer-panel .mari-window__title")?.focus({ preventScroll: true });
  try { await saving; }
  catch { setNotice("버튼 배치를 저장하지 못했습니다. 다시 시도해 주세요.", "error"); }
}

function saveViewerLayout() {
  const snapshot = stateApi.clone(viewerLayouts);
  layoutSaveQueue = layoutSaveQueue.catch(() => {}).then(() => marinara.storage.patch({ viewerLayouts: snapshot }));
  return layoutSaveQueue;
}

function syncDockSectionState() {
  dockSection?.querySelector("[data-mari-viewer-dock-toggle]")?.setAttribute("aria-expanded", String(panelOpen));
  dockSection?.querySelector(".mari-drawer__arrow")?.classList.toggle("rotate-180", panelOpen);
  const body = dockSection?.querySelector("[data-mari-viewer-dock-body]");
  if (body) body.hidden = !panelOpen;
}

function syncDockSection() {
  const slot = document.querySelector(DOCK_SELECTOR);
  const list = slot?.parentElement;
  if (!list || !currentRoleplayRoot()) return false;
  if (!dockSection) {
    dockSection = element("section", { className: "mari-drawer mari-viewer-dock", attrs: { "data-mari-viewer-dock": "true" } });
    const header = element("div", { className: "mari-drawer__header mari-viewer-dock-header" });
    const toggle = element("button", {
      className: "mari-viewer-dock-toggle flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
      type: "button",
      attrs: { "aria-controls": "mari-viewer-dock-body", "data-mari-viewer-dock-toggle": "true" },
    });
    const icon = element("span", { className: "mari-drawer__icon" });
    icon.append(makeIcon());
    toggle.append(icon, element("span", { className: "mari-drawer__title flex-1 text-xs font-semibold", text: "RP방 뷰어 설정" }));
    const actions = element("span", { className: "mari-drawer__actions flex items-center" });
    const popOut = iconButton("채팅 설정에서 꺼내기", () => void setDocked(false), makeActionIcon("popout"));
    // Same classes, ExternalLink path and 0.75rem size as Marinara's Drawer.
    popOut.className = "mari-drawer__popout inline-flex h-5 w-5 items-center max-md:-my-2 max-md:h-11 max-md:w-11 justify-center rounded-md text-[var(--mari-drawer-icon-color,var(--muted-foreground))] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";
    popOut.setAttribute("data-drawer-control", "pop-out");
    actions.append(popOut);
    actions.addEventListener("click", (event) => event.stopPropagation());
    const arrow = makeActionIcon("chevron");
    arrow.classList.add("mari-drawer__arrow", "transition-transform");
    header.append(toggle, actions, arrow);
    header.addEventListener("click", () => {
      panelOpen = !panelOpen;
      if (!panelOpen) draft = roomSettings();
      renderPanel();
      refreshForPage({ remountIcon: false });
    });
    const body = element("div", { className: "mari-drawer__body", attrs: { id: "mari-viewer-dock-body", "data-mari-viewer-dock-body": "true" } });
    dockSection.append(header, body);
    attachPanelDrag(dockSection, header, true);
  }
  // Keep the shared dock untouched; only our own section is placed at the end
  // of the ordered settings list. No theme/layout reads are needed here.
  if (dockSection.parentElement !== list) list.append(dockSection);
  syncDockSectionState();
  return true;
}

function handleNavigation() {
  // A same-tab localStorage write has no storage event. Read the chat key once
  // after a navigation interaction; do work only when it actually changed.
  if (currentInstance.stopped || navigationFrame) return;
  navigationFrame = requestAnimationFrame(() => {
    navigationFrame = 0;
    if (!currentInstance.stopped && currentChatId() !== activeChatId) scheduleApply();
  });
}

function attachPanelDrag(panel, header, docked = false) {
  let drag = null;
  let frame = 0;
  let latest = null;
  let suppressClick = false;
  const clear = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    drag?.target?.removeAttribute("data-mari-viewer-drop-target");
    panel.removeAttribute("data-dragging");
    drag = null;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  const down = (event) => {
    if (event.button !== 0 || event.target.closest(docked ? "button:not([data-mari-viewer-dock-toggle]),input,select,a" : "button,input,select,a") || !desktopToolbarMedia.matches) return;
    const target = document.querySelector(DOCK_SELECTOR)?.closest(".mari-window");
    const rect = target && !target.hidden && target.getClientRects().length ? target.getBoundingClientRect() : null;
    const own = panel.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, own, target, rect, moved: false };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const over = (event) => !!drag?.rect && event.clientX >= drag.rect.left && event.clientX <= drag.rect.right && event.clientY >= drag.rect.top && event.clientY <= drag.rect.bottom;
  const move = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    if (!drag.moved) header.setPointerCapture?.(event.pointerId);
    drag.moved = true;
    latest = { x: event.clientX, y: event.clientY, over: over(event) };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!drag) return;
      if (!docked) {
        panel.style.left = `${Math.max(0, Math.min(window.innerWidth - drag.own.width, drag.own.left + latest.x - drag.x))}px`;
        panel.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, drag.own.top + latest.y - drag.y))}px`;
        panel.style.right = "auto";
      }
      panel.setAttribute("data-dragging", "true");
      drag.target?.toggleAttribute("data-mari-viewer-drop-target", latest.over);
    });
  };
  const up = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const moved = drag.moved;
    const inside = over(event);
    // Commit the release position even when it arrives before the pending frame.
    if (!docked && moved && event.type !== "pointercancel") {
      panel.style.left = `${Math.max(0, Math.min(window.innerWidth - drag.own.width, drag.own.left + event.clientX - drag.x))}px`;
      panel.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, drag.own.top + event.clientY - drag.y))}px`;
      panel.style.right = "auto";
    }
    clear();
    if (event.type === "pointercancel" || !moved) return;
    suppressClick = true;
    if (!docked && inside) void setDocked(true);
    if (docked && !inside) void setDocked(false);
  };
  const click = (event) => { if (suppressClick) { suppressClick = false; event.preventDefault(); event.stopPropagation(); } };
  header.addEventListener("click", click, true);
  header.addEventListener("pointerdown", down);
  // Both headers live in extension-owned nodes. Only a window rerender needs
  // explicit cancellation; disconnected dock nodes are collected with handlers.
  const cleanup = () => {
    clear();
    header.removeEventListener("click", click, true);
    header.removeEventListener("pointerdown", down);
    if (docked) dockDragCleanup = null; else dragCleanup = null;
  };
  if (docked) dockDragCleanup = cleanup; else dragCleanup = cleanup;
}

function clampPanelGeometry(value) {
  const maxWidth = Math.max(1, window.innerWidth - 16);
  const maxHeight = Math.max(1, window.innerHeight - 16);
  const width = Math.max(Math.min(240, maxWidth), Math.min(value.width, maxWidth));
  const height = Math.max(Math.min(180, maxHeight), Math.min(value.height, maxHeight));
  return {
    left: Math.max(8, Math.min(value.left, window.innerWidth - width - 8)),
    top: Math.max(8, Math.min(value.top, window.innerHeight - height - 8)),
    width, height,
  };
}

function writePanelGeometry(panel, geometry) {
  panel.style.left = `${geometry.left}px`;
  panel.style.top = `${geometry.top}px`;
  panel.style.right = "auto";
  panel.style.width = `${geometry.width}px`;
  panel.style.height = `${geometry.height}px`;
  panel.style.maxHeight = "calc(100dvh - 1rem)";
}

function restorePanelSize(panel) {
  const layout = viewerLayouts[activeChatId];
  if (!desktopToolbarMedia.matches || !layout?.width || !layout?.height) return;
  panel.style.width = `${Math.min(layout.width, window.innerWidth - 32)}px`;
  panel.style.height = `${Math.min(layout.height, Math.max(180, window.innerHeight - 88))}px`;
  panel.style.maxHeight = "calc(100dvh - 1rem)";
}

function attachPanelResize(panel) {
  const handle = element("button", {
    className: "mari-window__resize-handle",
    type: "button",
    attrs: { "data-edge": "se", "aria-label": "뷰어 창 크기 조절", title: "뷰어 창 크기 조절" },
  });
  handle.append(element("span", { className: "mari-window__resize-grip", attrs: { "aria-hidden": "true" } }));
  panel.append(handle);
  const roomId = activeChatId;
  let session = null;
  let frame = 0;
  let pending = null;
  let keyboardGeometry = null;
  const saveSize = (geometry) => {
    if (!geometry || currentInstance.stopped || activeChatId !== roomId) return;
    viewerLayouts[roomId] = { ...viewerLayouts[roomId], width: geometry.width, height: geometry.height };
    void saveViewerLayout().catch(() => setNotice("창 크기를 저장하지 못했습니다. 다시 시도해 주세요.", "error"));
  };
  const resizeFrom = (start, dx, dy) => clampPanelGeometry({
    ...start,
    width: Math.min(start.width + dx, window.innerWidth - start.left - 8),
    height: Math.min(start.height + dy, window.innerHeight - start.top - 8),
  });
  const clear = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pending = null;
    session = null;
    panel.removeAttribute("data-resizing");
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  const down = (event) => {
    if (!desktopToolbarMedia.matches || event.button !== 0 || session) return;
    event.preventDefault();
    event.stopPropagation();
    handle.setPointerCapture?.(event.pointerId);
    handle.focus({ preventScroll: true });
    // Read layout once per user gesture, never from a DOM mutation callback.
    const rect = panel.getBoundingClientRect();
    session = { id: event.pointerId, x: event.clientX, y: event.clientY, start: { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, style: panel.getAttribute("style") };
    panel.setAttribute("data-resizing", "true");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const move = (event) => {
    if (!session || session.id !== event.pointerId) return;
    pending = resizeFrom(session.start, event.clientX - session.x, event.clientY - session.y);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      if (pending && session) writePanelGeometry(panel, pending);
    });
  };
  const up = (event) => {
    if (!session || session.id !== event.pointerId) return;
    const previous = session;
    const geometry = resizeFrom(session.start, event.clientX - session.x, event.clientY - session.y);
    clear();
    if (event.type === "pointercancel") {
      if (previous.style === null) panel.removeAttribute("style"); else panel.setAttribute("style", previous.style);
      return;
    }
    if (geometry.width === previous.start.width && geometry.height === previous.start.height) return;
    writePanelGeometry(panel, geometry);
    saveSize(geometry);
  };
  const keydown = (event) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta || !desktopToolbarMedia.matches) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = panel.getBoundingClientRect();
    const step = event.shiftKey ? 32 : 8;
    keyboardGeometry = resizeFrom({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }, delta[0] * step, delta[1] * step);
    writePanelGeometry(panel, keyboardGeometry);
  };
  const commitKeyboard = () => {
    if (!keyboardGeometry) return;
    saveSize(keyboardGeometry);
    keyboardGeometry = null;
  };
  handle.addEventListener("pointerdown", down);
  handle.addEventListener("keydown", keydown);
  handle.addEventListener("keyup", commitKeyboard);
  handle.addEventListener("blur", commitKeyboard);
  resizeCleanup = () => {
    clear();
    commitKeyboard();
    handle.removeEventListener("pointerdown", down);
    handle.removeEventListener("keydown", keydown);
    handle.removeEventListener("keyup", commitKeyboard);
    handle.removeEventListener("blur", commitKeyboard);
    resizeCleanup = null;
  };
}

function handlePanelViewportResize() {
  if (viewportFrame || currentInstance.stopped) return;
  viewportFrame = requestAnimationFrame(() => {
    viewportFrame = 0;
    if (currentInstance.stopped) return;
    const panel = document.querySelector(".mari-viewer-panel");
    if (!panel) return;
    if (!desktopToolbarMedia.matches) {
      // The phone sheet uses its responsive default, preserving desktop size.
      for (const property of ["width", "height", "left", "right", "top", "max-height"]) panel.style.removeProperty(property);
    } else if (panel.style.width) {
      const rect = panel.getBoundingClientRect();
      writePanelGeometry(panel, clampPanelGeometry({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }));
    } else restorePanelSize(panel);
  });
}

// Observe direct children along the host paths. Streaming messages and theme
// class/style changes never reach this observer. There is no page subtree watch.
function observeRuntime(root, settings, showPreview) {
  if (currentInstance.stopped || !document.body) return;
  const targets = new Set([document.body]);
  const center = document.querySelector('[data-component="CenterContent"]');
  // RP can arrive asynchronously after the navigation click check has finished.
  // Keep the current home/chat surface's ancestor path connected, including the
  // two center layout levels used while Suspense has no named surface yet.
  const waitingContainers = !root && center
    ? Array.from(center.children).flatMap((node) => [node, ...node.children]) : [];
  const anchors = [root, center, ...waitingContainers,
    document.querySelector('[data-component="HomeBrowserHub"], [data-component^="ChatArea."]'),
    document.querySelector('[data-component="AppShell"]'), document.getElementById("root"),
    document.querySelector(DOCK_SELECTOR), document.querySelector('header[data-component="TopBar"]'),
    root?.querySelector(ROLEPLAY_TOOLBAR_SELECTOR), root?.querySelector("[data-chat-scroll]"),
    document.querySelector('[data-chat-settings-button]'), document.querySelector('[data-chat-tools-menu-button]'),
    document.querySelector('[data-chat-tools-menu]'), document.querySelector('[data-chat-tools-menu]')?.lastElementChild,
    root?.querySelector('.chat-input-container, [data-chat-input-container], [data-chat-composer]')];
  for (const anchor of anchors) {
    for (let node = anchor; node && node !== document.body; node = node.parentElement) targets.add(node);
  }
  for (const target of targets) structureObserver?.observe(target, { childList: true });
  contentObserver?.disconnect();
  observedContentRoot = null;
  if (!engineSupported || !root || !activeChatId || !showPreview || !needsTextDecoration(settings)) return;
  const transcript = root.querySelector("[data-chat-scroll]");
  if (!transcript) return;
  observedContentRoot = transcript;
  contentObserver?.observe(transcript, { childList: true, characterData: true, subtree: true });
}

function refreshForPage({ renderPanel: rebuildPanel = false, remountIcon = true } = {}) {
  if (currentInstance.stopped) return;
  ignoringOwnMutations = true;
  structureObserver?.disconnect();
  if (contentObserver) {
    const records = contentObserver.takeRecords();
    dropOrphanedCopies(records);
    for (const record of records) {
      addDecorationScope(record.target, false);
      record.addedNodes.forEach((node) => addDecorationScope(node));
    }
    contentObserver.disconnect();
  }
  observedContentRoot = null;
  const pendingScopes = [...pendingDecorationScopes];
  pendingDecorationScopes.clear();

  const nextChatId = currentChatId();
  const chatChanged = nextChatId !== activeChatId;
  const root = currentRoleplayRoot();
  if (nextChatId !== activeChatId) {
    dragCleanup?.();
    resizeCleanup?.();
    cancelLauncherDrag();
    compactOpen = false;
    activeChatId = nextChatId;
    draft = roomSettings();
    selectedPresetId = "room";
    temporaryTopbar = false;
    if (topbarTimer) marinara.clearTimeout(topbarTimer);
  }
  if (appliedRoot && appliedRoot !== root) clearSettings(appliedRoot);
  const hasStoredRoom = Boolean(activeChatId && savedState.rooms[activeChatId]);
  const showPreview = panelOpen || hasStoredRoom;
  const transcript = root?.querySelector("[data-chat-scroll]");
  const settingsKey = JSON.stringify(draft);
  if (engineSupported && root && activeChatId && showPreview) {
    if (root !== appliedRoot || settingsKey !== appliedSettingsKey || transcript !== appliedTranscript || chatChanged) {
      applySettings(root, draft);
      appliedSettingsKey = settingsKey;
      appliedTranscript = transcript;
    }
  } else if (appliedRoot) clearSettings(appliedRoot);
  hideTopbar(showPreview ? draft : null, Boolean(engineSupported && root && activeChatId && showPreview));
  if (remountIcon) mountIcon();
  if (panelOpen && (rebuildPanel || chatChanged || (!document.querySelector(".mari-viewer-panel-body") || (dockSection && !dockSection.querySelector(".mari-viewer-panel-body"))))) renderPanel();
  queueMicrotask(() => {
    if (currentInstance.stopped) return;
    ignoringOwnMutations = false;
    observeRuntime(root, draft, showPreview);
    if (needsTextDecoration(draft) && pendingScopes.length) decorateChanges(pendingScopes.map((target) => ({ target, addedNodes: [] })));
  });
}

async function persist(nextState) {
  savedState = stateApi.normalizeState(nextState);
  await marinara.storage.patch({ viewerSettings: savedState });
}

function setDraft(mutator, { deferPreview = false } = {}) {
  const next = stateApi.clone(draft);
  mutator(next);
  draft = stateApi.cleanRoomSettings(next);
  temporaryTopbar = false;
  // Range input bursts update the draft immediately and preview once per frame.
  if (deferPreview) {
    if (!previewFrame) previewFrame = requestAnimationFrame(() => {
      previewFrame = 0;
      if (!currentInstance.stopped) refreshForPage({ renderPanel: false, remountIcon: false });
    });
    return;
  }
  if (previewFrame) cancelAnimationFrame(previewFrame);
  previewFrame = 0;
  refreshForPage({ renderPanel: false, remountIcon: false });
}

function selectedPreset() {
  return savedState.presets.find((preset) => preset.id === selectedPresetId) ?? null;
}

function presetControls(container) {
  const section = element("section", { className: "mari-viewer-preset-section" });
  section.append(element("h3", { text: "뷰어 프리셋" }));
  const select = selectInput(
    selectedPresetId,
    [{ value: "room", label: "이 채팅방 설정 유지" }, ...savedState.presets.map((preset) => ({ value: preset.id, label: preset.name }))],
    (value) => {
      selectedPresetId = value;
      draft = selectedPreset() ? stateApi.applyPreset(selectedPreset()) : roomSettings();
      refreshForPage({ renderPanel: false, remountIcon: false });
      renderPanel();
      setNotice("프리셋을 불러왔습니다. ‘적용’을 누르면 현재 방에 저장됩니다.");
    },
  );
  select.setAttribute("aria-label", "뷰어 프리셋");
  const selection = element("div", { className: "mari-viewer-preset-selection" });
  selection.append(select);
  section.append(selection);
  const actions = element("div", { className: "mari-viewer-preset-actions flex items-center gap-1" });
  const preset = selectedPreset();
  const action = (label, kind, callback, disabled = false) => {
    const node = element("button", {
      className: `mari-viewer-preset-action flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors ${kind === "delete" ? "hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)]" : "hover:bg-[var(--accent)] hover:text-[var(--foreground)]"} disabled:cursor-not-allowed disabled:opacity-40`,
      type: "button", title: label, disabled, attrs: { "aria-label": label, "data-preset-action": kind },
    });
    node.append(makePresetActionIcon(kind));
    node.addEventListener("click", () => {
      Promise.resolve().then(callback).catch((error) => setNotice(error instanceof Error ? error.message : "프리셋 작업을 완료하지 못했습니다.", "error"));
    });
    return node;
  };
  actions.append(
    action("저장", "save", async () => {
      const preset = selectedPreset();
      if (!preset) return;
      await persist(stateApi.updatePreset(savedState, preset.id, draft, preset.includeBackgroundImageRef));
      setNotice("선택한 프리셋을 저장했습니다.");
    }, !preset),
    action("수정", "rename", () => {
      const preset = selectedPreset();
      if (!preset || selection.querySelector("input")) return;
      const input = element("input", { attrs: { type: "text", value: preset.name, maxlength: 40, "aria-label": "프리셋 이름 수정" } });
      let finished = false;
      const finish = async (cancel = false) => {
        if (finished) return;
        finished = true;
        try {
          if (!cancel && input.value.trim() !== preset.name) await persist(stateApi.renamePreset(savedState, preset.id, input.value));
          if (currentInstance.stopped || !section.isConnected) return;
          renderPanel();
          if (!cancel) setNotice("프리셋 이름을 수정했습니다.");
        } catch (error) {
          if (section.isConnected) { renderPanel(); setNotice(error instanceof Error ? error.message : "이름을 수정하지 못했습니다.", "error"); }
        }
      };
      input.addEventListener("blur", () => void finish());
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault(); event.stopPropagation();
        void finish(event.key === "Escape");
      });
      selection.replaceChildren(input);
      input.focus({ preventScroll: true }); input.select();
    }, !preset),
    action("새 프리셋", "create", async () => {
      const name = window.prompt("새 프리셋 이름을 입력해 주세요. (1~40자)", preset ? `${preset.name} 복사` : "");
      if (name == null) return;
      const result = stateApi.addPreset(savedState, name, draft, false);
      await persist(result.state);
      selectedPresetId = result.preset.id;
      renderPanel();
      setNotice("새 프리셋을 저장했습니다.");
    }),
    element("span", { className: "mari-viewer-preset-divider mx-1 h-4 w-px shrink-0 bg-[var(--border)]", attrs: { "aria-hidden": "true" } }),
    action("프리셋 가져오기", "import", requestPresetImport),
    action("프리셋 내보내기", "export", downloadPresets, !preset),
    action("삭제", "delete", async () => {
      const preset = selectedPreset();
      if (!preset || !window.confirm(`“${preset.name}” 프리셋만 삭제할까요? 이미 방에 적용한 설정은 유지됩니다.`)) return;
      await persist(stateApi.deletePreset(savedState, preset.id));
      selectedPresetId = "room";
      draft = roomSettings();
      refreshForPage({ renderPanel: false, remountIcon: false });
      renderPanel();
      setNotice("선택한 프리셋을 삭제했습니다.");
    }, !preset),
  );
  section.append(actions);
  container.append(section);
}

function styleEditor(container, kind, label) {
  const settings = draft.theme[kind];
  const card = element("section", { className: "mari-viewer-style-card" });
  card.append(element("h3", { text: label }));
  const colors = element("div", { className: "mari-viewer-color-row" });
  for (const [key, text] of [["color", "글자색"], ["backgroundColor", "글자 배경"]]) {
    const fallback = key === "color" ? "#808080" : "#d0d0d0";
    colors.append(colorControl(text, settings[key], fallback, (value, deferPreview = false) => {
      setDraft((next) => { next.theme[kind][key] = value; }, { deferPreview });
    }, `${label} ${text}`));
  }
  card.append(colors);
  const toggles = element("div", { className: "mari-viewer-toggle-row" });
  for (const [key, text] of [["bold", "굵게"], ["underline", "밑줄"], ["italic", "기울임"]]) {
    toggles.append(checkbox(settings[key], text, (checked) => setDraft((next) => { next.theme[kind][key] = checked; })));
  }
  card.append(toggles);
  container.append(card);
}

function renderThemeTab(container) {
  styleEditor(container, "general", "일반");
  styleEditor(container, "dialogue", "대사 (\"…\")");
  styleEditor(container, "emphasis", "강조 (*…*)");
  styleEditor(container, "thought", "속마음 ('…' / ‘…’)");
  styleEditor(container, "backtick", "백틱 (`…`)");
}

function renderTextTab(container) {
  const fontOptions = [{ value: "", label: "현재 테마 글꼴" }, ...fonts.map((font) => ({ value: font.family, label: font.family }))];
  container.append(inputLabel("글꼴", selectInput(draft.text.fontFamily ?? "", fontOptions, (value) => setDraft((next) => { next.text.fontFamily = value || null; }))));
  container.append(checkbox(
    draft.text.paragraphIndent,
    "문단 들여쓰기",
    (checked) => setDraft((next) => { next.text.paragraphIndent = checked; }),
  ));
  container.append(checkbox(
    draft.text.applyFontToInput,
    "인풋창에 글꼴 적용하기",
    (checked) => setDraft((next) => { next.text.applyFontToInput = checked; }),
  ));
  const fields = [
    ["글자 크기", "fontSizePx", 12, 32, 1, "px"],
    ["줄 간격", "lineHeight", 1, 2.4, 0.05, ""],
    ["자간", "letterSpacingEm", -0.08, 0.2, 0.01, "em"],
    ["좌우 여백", "horizontalPaddingPx", 0, 96, 1, "px"],
  ];
  for (const [label, key, min, max, step, unit] of fields) {
    container.append(stepperInput(label, draft.text[key], min, max, step, unit, (nextValue, deferPreview) => {
      setDraft((next) => { next.text[key] = nextValue; }, { deferPreview });
    }));
  }
  container.append(inputLabel("줄바꿈", selectInput(draft.text.breakMode, [
    { value: "word", label: "단어 단위" },
    { value: "character", label: "글자 단위" },
  ], (value) => setDraft((next) => { next.text.breakMode = value; }))));
}

function renderScreenTab(container) {
  container.append(inputLabel(
    "채팅방 배경색",
    colorControl("배경색 사용", draft.screen.backgroundColor, "#808080", (value, deferPreview = false) => {
      setDraft((next) => { next.screen.backgroundColor = value; }, { deferPreview });
    }),
    "끄면 현재 테마의 배경색을 사용합니다.",
  ));
  const backgroundOptions = [{ value: "", label: "사진 없음" }, ...backgrounds.map((background) => ({ value: background.url, label: background.filename }))];
  container.append(inputLabel("배경 사진", selectInput(draft.screen.backgroundImageRef ?? "", backgroundOptions, (value) => setDraft((next) => { next.screen.backgroundImageRef = value || null; }))));
  const opacity = element("div", { className: "mari-viewer-range" });
  opacity.append(element("span", { text: `사진 투명도  ${draft.screen.backgroundOpacity}%` }));
  opacity.append(rangeInput(draft.screen.backgroundOpacity, 0, 100, 1, (value) => setDraft((next) => { next.screen.backgroundOpacity = value; }, { deferPreview: true })));
  container.append(opacity);
  const upload = element("input", { attrs: { type: "file", accept: ".jpg,.jpeg,.png,.gif,.webp,.avif,image/*" } });
  upload.addEventListener("change", async () => {
    const file = upload.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setNotice("배경 사진은 20MB 이하만 올릴 수 있습니다.", "error");
      return;
    }
    const form = new FormData();
    form.append("file", file, file.name);
    try {
      setNotice("배경 사진을 Marinara 라이브러리에 저장하고 있습니다.");
      const response = await sameOriginRequest("/api/backgrounds/upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result?.url) throw new Error(result?.error || "사진을 올리지 못했습니다.");
      backgrounds = [...backgrounds, { filename: result.filename, url: result.url }];
      setDraft((next) => { next.screen.backgroundImageRef = result.url; });
      renderPanel();
      setNotice("배경 사진을 선택했습니다. ‘적용’을 눌러 저장해 주세요.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "사진을 올리지 못했습니다.", "error");
    }
  });
  container.append(inputLabel("새 배경 사진 올리기", upload, "사진 원본은 Marinara의 배경 라이브러리에 저장됩니다. 위치 정보가 담긴 사진은 올리지 마세요."));
  container.append(inputLabel("말풍선", selectInput(draft.screen.bubbleMode, [
    { value: "theme", label: "현재 테마 따르기" },
    { value: "visible", label: "보이기" },
    { value: "hidden", label: "숨기기" },
  ], (value) => {
    setDraft((next) => { next.screen.bubbleMode = value; });
    renderPanel();
  })));
  if (draft.screen.bubbleMode === "visible") {
    container.append(inputLabel(
      "말풍선 배경색",
      colorControl("배경색 사용", draft.screen.bubbleBackgroundColor, "#808080", (value, deferPreview = false) => {
        setDraft((next) => { next.screen.bubbleBackgroundColor = value; }, { deferPreview });
      }, "말풍선 배경색"),
      "끄면 현재 테마의 말풍선 배경색을 사용합니다.",
    ));
  }
  container.append(inputLabel("상단바", selectInput(draft.screen.topBarMode, [
    { value: "show", label: "보이기" },
    { value: "hide", label: "이 RP방에서 숨기기" },
  ], (value) => setDraft((next) => { next.screen.topBarMode = value; }))));
}

function renderPanel() {
  if (currentInstance.stopped) return;
  const panelHost = document.querySelector("[data-mari-viewer-panel-host]");
  if (!panelHost) return;
  const previousPanel = panelHost.querySelector(".mari-viewer-panel");
  dragCleanup?.();
  resizeCleanup?.();
  const previousBody = previousPanel?.querySelector(".mari-viewer-panel-body");
  const previousScrollTop = previousBody?.scrollTop ?? 0;
  const previousScrollLeft = previousBody?.scrollLeft ?? 0;
  panelHost.replaceChildren();
  dockSection?.querySelector("[data-mari-viewer-dock-body]")?.replaceChildren();
  if (!panelOpen) { syncDockSectionState(); return; }
  const panel = element("aside", { className: "mari-window marinara-chat-popover mari-viewer-panel", attrs: { tabindex: "-1", role: "dialog", "aria-modal": "false", "aria-label": "RP방 뷰어 설정", "data-presentation": desktopToolbarMedia.matches ? "window" : "sheet" } });
  const header = element("div", { className: "mari-window__header mari-viewer-header" });
  const closeButton = button("×", () => {
    draft = roomSettings();
    temporaryTopbar = false;
    panelOpen = false;
    syncTriggerPressedState();
    renderPanel();
    refreshForPage({ renderPanel: false, remountIcon: false });
    triggerButton?.focus({ preventScroll: true });
  }, { variant: "close", title: "닫기" });
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeButton.click();
  });
  closeButton.className = "mari-window__control";
  closeButton.setAttribute("aria-label", "닫기");
  const controls = element("div", { className: "mari-window__controls mari-viewer-window-controls" });
  const dockButton = iconButton("채팅 설정에 넣기", () => void setDocked(true), makeActionIcon("dock"));
  dockButton.className = "mari-window__control";
  controls.append(dockButton, closeButton);
  const title = element("h2", { className: "mari-window__title", attrs: { tabindex: "-1" }, text: "RP방 뷰어 설정" });
  header.append(title, controls);
  panel.append(header);
  const notice = element("p", { className: "mari-viewer-notice", attrs: { "data-mari-viewer-notice": "true", "aria-live": "polite" } });
  panel.append(notice);
  const body = element("div", { className: "mari-window__body marinara-chat-popover__scroll mari-viewer-panel-body" });
  panel.append(body);
  if (!engineSupported) {
    notice.textContent = "Marinara Engine 상태를 확인할 수 없어 화면 설정을 적용할 수 없습니다.";
    panelHost.append(panel);
    return;
  }
  if (!activeChatId || !currentRoleplayRoot()) {
    notice.textContent = "RP 채팅방을 연 뒤 사용할 수 있습니다.";
    panelHost.append(panel);
    return;
  }
  const enabled = checkbox(draft.enabled, "이 방에서 뷰어 사용", (checked) => setDraft((next) => { next.enabled = checked; }));
  body.append(enabled);
  presetControls(body);
  const tabs = element("div", { className: "mari-viewer-tabs", attrs: { role: "tablist", "aria-label": "뷰어 설정 탭" } });
  for (const [id, label] of [["theme", "테마"], ["text", "텍스트"], ["screen", "화면"]]) {
    const tab = button(label, () => { activeTab = id; renderPanel(); }, { variant: activeTab === id ? "active" : "" });
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(activeTab === id));
    tabs.append(tab);
  }
  body.append(tabs);
  const content = element("div", { className: "mari-viewer-tab-content" });
  if (activeTab === "theme") renderThemeTab(content);
  if (activeTab === "text") renderTextTab(content);
  if (activeTab === "screen") renderScreenTab(content);
  body.append(content);
  const footer = element("div", { className: "mari-viewer-footer" });
  footer.append(
    button("적용", async () => {
      const next = stateApi.normalizeState(savedState);
      next.rooms[activeChatId] = stateApi.cleanRoomSettings(draft);
      await persist(next);
      setNotice("현재 방에 설정을 저장했습니다.");
    }, { variant: "primary" }),
    button("초기화", async () => {
      if (!window.confirm("현재 방의 뷰어 설정만 초기화할까요? 다른 방과 프리셋은 유지됩니다.")) return;
      const roomId = activeChatId;
      const next = stateApi.normalizeState(savedState);
      delete next.rooms[roomId];
      await persist(next);
      if (activeChatId !== roomId || currentInstance.stopped) return;
      draft = stateApi.defaultRoomSettings();
      refreshForPage({ renderPanel: false, remountIcon: false });
      renderPanel();
    }, { variant: "danger" }),
  );
  body.append(footer);
  panelHost.append(panel);
  if (viewerLayouts[activeChatId]?.docked && syncDockSection()) {
    dockSection.querySelector("[data-mari-viewer-dock-body]").append(notice, body);
    panel.remove();
  } else {
    restorePanelSize(panel);
    attachPanelDrag(panel, header);
    attachPanelResize(panel);
  }
  body.scrollTop = previousScrollTop;
  body.scrollLeft = previousScrollLeft;
}

function showTopbarTemporarily() {
  if (!draft.enabled || draft.screen.topBarMode !== "hide" || !currentRoleplayRoot()) return;
  const alreadyVisible = temporaryTopbar;
  temporaryTopbar = true;
  if (topbarTimer) marinara.clearTimeout(topbarTimer);
  topbarTimer = marinara.setTimeout(() => {
    temporaryTopbar = false;
    topbarTimer = 0;
    refreshForPage({ renderPanel: false, remountIcon: true });
  }, TOPBAR_REVEAL_MS);
  if (!alreadyVisible) refreshForPage({ renderPanel: false, remountIcon: true });
}

function handleTopEdgeClick(event) {
  if (!document.documentElement.hasAttribute("data-mari-viewer-topbar-hidden") || event.clientY > 48) return;
  if (event.target instanceof Element && event.target.closest("button,input,select,textarea,a,[role=button]")) return;
  showTopbarTemporarily();
}

function handleTopbarActivity(event) {
  if (temporaryTopbar && event.target instanceof Element && event.target.closest('header[data-component="TopBar"]')) {
    showTopbarTemporarily();
  }
}

function mountRoot() {
  document.getElementById(VIEWER_ROOT_ID)?.remove();
  const root = element("div", { attrs: { id: VIEWER_ROOT_ID } });
  const panelHost = element("div", { attrs: { "data-mari-viewer-panel-host": "true" } });
  root.append(panelHost);
  document.body.append(root);
}

function isViewerOwned(node) {
  const elementNode = node instanceof Element ? node : node?.parentElement;
  if (!elementNode) return false;
  return Boolean(
    elementNode.closest(
      `#${VIEWER_ROOT_ID}, [data-mari-viewer-dock], ${VIEWER_ICON_SELECTOR}, ${VIEWER_TRIGGER_HOST_SELECTOR}, [data-mari-viewer-menu-row], [data-mari-viewer-background-layer], [data-mari-viewer-thought], [data-mari-viewer-general], [data-mari-viewer-indent]`,
    ),
  );
}

function addDecorationScope(node, scanChildren = true) {
  const elementNode = node instanceof Element ? node : node?.parentElement;
  if (!elementNode || !observedContentRoot?.isConnected) return;
  const closest = elementNode.closest(TEXT_SURFACE_SELECTOR);
  if (closest && observedContentRoot.contains(closest)) pendingDecorationScopes.add(closest);
  if (scanChildren && node instanceof Element) {
    if (node.matches(TEXT_SURFACE_SELECTOR) && observedContentRoot.contains(node)) pendingDecorationScopes.add(node);
    node.querySelectorAll(TEXT_SURFACE_SELECTOR).forEach((surface) => {
      if (observedContentRoot.contains(surface)) pendingDecorationScopes.add(surface);
    });
  }
}

// Runs in the observer's microtask, before the browser can lay out or paint the
// host's new text next to its copy. Marinara commits streamed text once per frame.
function decorateChanges(records) {
  for (const record of records) {
    if (record.target instanceof Element && record.target.closest(`#${VIEWER_ROOT_ID}, [data-mari-viewer-dock]`)) continue;
    addDecorationScope(record.target, false);
    record.addedNodes.forEach((node) => addDecorationScope(node));
  }
  const scopes = [...pendingDecorationScopes].filter((scope) => scope.isConnected && observedContentRoot?.contains(scope));
  pendingDecorationScopes.clear();
  if (scopes.length === 0 || !needsTextDecoration(draft)) return;

  // Disconnect only the narrow transcript observer while our own copies are
  // updated, then resume it. Host-container observers never watch attributes.
  contentObserver?.disconnect();
  for (const scope of scopes) decorateTextScope(scope, draft);
  contentObserver?.observe(observedContentRoot, { childList: true, characterData: true, subtree: true });
}

structureObserver = new MutationObserver((records) => {
  if (ignoringOwnMutations || currentInstance.stopped) return;
  const chatChanged = currentChatId() !== activeChatId;
  const hostChange = records.some((record) => {
    if (record.target === observedContentRoot || record.target === appliedTranscript) return chatChanged;
    return [...record.addedNodes, ...record.removedNodes].some((node) => !isViewerOwned(node));
  });
  if (!hostChange) return;
  // These records are already restricted to direct host containers. Rebind
  // paths when a host is replaced, without searching every added subtree.
  scheduleApply();
});

contentObserver = new MutationObserver((records) => {
  dropOrphanedCopies(records);
  if (ignoringOwnMutations || currentInstance.stopped) return;
  if (currentChatId() !== activeChatId) {
    scheduleApply();
    return;
  }
  decorateChanges(records);
});

function handleToolbarViewportChange() {
  if (!currentInstance.stopped) {
    cancelLauncherDrag();
    mountIcon();
    handlePanelViewportResize();
    document.querySelector(".mari-viewer-panel")?.setAttribute("data-presentation", desktopToolbarMedia.matches ? "window" : "sheet");
  }
}

currentInstance.stop = stopRuntime;
mountRoot();
await loadSupportAndResources();
if (currentInstance.stopped) return stopRuntime;
activeChatId = currentChatId();
draft = roomSettings();
structureObserver.observe(document.body, { childList: true });
desktopToolbarMedia.addEventListener?.("change", handleToolbarViewportChange);
document.addEventListener("click", handleTopEdgeClick, true);
document.addEventListener("click", handleNavigation, true);
document.addEventListener("keyup", handleNavigation, true);
window.addEventListener("storage", handleNavigation);
window.addEventListener("resize", handlePanelViewportResize);
window.addEventListener("resize", scheduleLauncherPlacement);
window.visualViewport?.addEventListener("resize", scheduleLauncherPlacement);
document.addEventListener("pointerup", handleNativeBubbleRelease, true);
document.addEventListener("pointerdown", handleLauncherOutside, true);
document.addEventListener("keydown", handleCompactEscape, true);
document.addEventListener("pointerdown", handleTopbarActivity, true);
refreshForPage();

function stopRuntime() {
  if (currentInstance.stopped) return;
  currentInstance.stopped = true;
  if (applyFrame) cancelAnimationFrame(applyFrame);
  if (previewFrame) cancelAnimationFrame(previewFrame);
  if (navigationFrame) cancelAnimationFrame(navigationFrame);
  if (topbarTimer) marinara.clearTimeout(topbarTimer);
  presetImportInput?.remove();
  presetImportInput = null;
  cancelLauncherDrag();bindLauncherBounds(null);removeCompactSurface();
  window.removeEventListener("resize", scheduleLauncherPlacement);
  window.visualViewport?.removeEventListener("resize", scheduleLauncherPlacement);
  document.removeEventListener("pointerup", handleNativeBubbleRelease, true);
  document.removeEventListener("pointerdown", handleLauncherOutside, true);
  document.removeEventListener("keydown", handleCompactEscape, true);
  structureObserver?.disconnect();
  contentObserver?.disconnect();
  desktopToolbarMedia.removeEventListener?.("change", handleToolbarViewportChange);
  document.removeEventListener("click", handleTopEdgeClick, true);
  document.removeEventListener("click", handleNavigation, true);
  document.removeEventListener("keyup", handleNavigation, true);
  window.removeEventListener("storage", handleNavigation);
  document.removeEventListener("pointerdown", handleTopbarActivity, true);
  dragCleanup?.();
  resizeCleanup?.();
  if (viewportFrame) cancelAnimationFrame(viewportFrame);
  window.removeEventListener("resize", handlePanelViewportResize);
  dockDragCleanup?.();
  dockSection?.remove();
  triggerButton?.remove();
  triggerHost?.remove();
  clearSettings();
  document.getElementById(VIEWER_ROOT_ID)?.remove();
  if (globalThis[VIEWER_INSTANCE_KEY] === currentInstance) delete globalThis[VIEWER_INSTANCE_KEY];
}

return stopRuntime;

