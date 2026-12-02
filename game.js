(function () {
  "use strict";

  /* ---------------------------------------------------------------------- */
  /* Constants                                                              */
  /* ---------------------------------------------------------------------- */

  let COLS = 12;
  let ROWS = 12;
  const BASE_BOARD_SIZE = 12;
  const PYRAMID_BOARD_SIZE = 14;
  const FIXED_STEP = 1 / 120;
  const TAU = Math.PI * 2;

  const STORAGE_SOUND = "skystep12.sound.v1";
  const STORAGE_BEST = "skystep12.best.v1";

  const SHAPES = {
    I: [
      [1, 1, 1, 1],
    ],
    O: [
      [1, 1],
      [1, 1],
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
    ],
  };

  const TYPE_INFO = {
    I: { name: "长条", detail: "THE BEAM", color: "#61e7ff" },
    O: { name: "方块", detail: "THE CUBE", color: "#ffd36e" },
    T: { name: "丁字", detail: "THE ANCHOR", color: "#b59bff" },
    S: { name: "右折", detail: "THE SNAKE", color: "#6bf0b1" },
    Z: { name: "左折", detail: "THE ZIP", color: "#ff7ba9" },
    J: { name: "反钩", detail: "THE HOOK", color: "#74a0ff" },
    L: { name: "正钩", detail: "THE STEP", color: "#ffa35e" },
  };

  const TYPE_KEYS = Object.keys(SHAPES);

  const MATERIAL_INFO = {
    normal: {
      label: "",
      name: "",
      color: null,
      detail: "",
      short: "",
    },
    sturdy: {
      label: "坚固",
      name: "坚固方块",
      color: "#a6c8ff",
      detail: "需消除 2 次",
      short: "消 2 次",
    },
    stone: {
      label: "石头",
      name: "石头方块",
      color: "#97a1a9",
      detail: "无法消除",
      short: "永不消除",
    },
    spike: {
      label: "尖刺",
      name: "尖刺方块",
      color: "#ff7a88",
      detail: "踩踏 -1 体力",
      short: "踩踏 -1",
    },
  };

  const DIFFICULTIES = [
    {
      level: 1,
      name: "基础攀登",
      code: "STANDARD",
      materials: [],
      pyramid: false,
    },
    {
      level: 2,
      name: "坚固壁垒",
      code: "STURDY",
      materials: ["sturdy"],
      pyramid: false,
    },
    {
      level: 3,
      name: "石头迷阵",
      code: "STONE",
      materials: ["sturdy", "stone"],
      pyramid: false,
    },
    {
      level: 4,
      name: "尖刺险境",
      code: "SPIKE",
      materials: ["sturdy", "stone", "spike"],
      pyramid: false,
    },
    {
      level: 5,
      name: "金字塔之巅",
      code: "PYRAMID",
      materials: ["sturdy", "stone", "spike"],
      pyramid: true,
    },
  ];

  const SPECIAL_UNLOCK_TURN = 6;
  const SPECIAL_COOLDOWN_TURNS = 3;
  const SPECIAL_CHANCE = 0.8;
  const SPECIAL_PITY = 3;

  const HERO = {
    width: 0.68,
    height: 0.94,
    maxSpeed: 6.25,
    groundAccel: 58,
    airAccel: 34,
    groundFriction: 56,
    airFriction: 13,
    gravity: 54,
    jumpHeight: 2.36,
    maxFallSpeed: 19,
    coyoteTime: 0.085,
    jumpBufferTime: 0.11,
  };
  HERO.jumpSpeed = Math.sqrt(2 * HERO.gravity * HERO.jumpHeight);

  const WIN_FEET_Y = 0.12;
  const MAX_STAMINA = 3;
  const BLOCK_DROP_TIME = 0.28;
  const ROW_CLEAR_EFFECT_TIME = 0.68;

  const ADJACENT_DIRECTIONS = [
    { dr: -1, dc: 0 },
    { dr: 1, dc: 0 },
    { dr: 0, dc: -1 },
    { dr: 0, dc: 1 },
  ];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const MILESTONE_MESSAGES = {
    3: "海拔 3 格 · 第一层积云已在脚下",
    6: "海拔 6 格 · 攀登正在继续",
    9: "海拔 9 格 · 顶端的风变近了",
  };

  /* ---------------------------------------------------------------------- */
  /* Helpers                                                                */
  /* ---------------------------------------------------------------------- */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  function formatTurn(value) {
    return String(Math.max(1, value)).padStart(2, "0");
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function hexToRgba(hex, alpha) {
    const cleaned = hex.replace("#", "");
    const value = parseInt(cleaned.length === 3
      ? cleaned.split("").map((c) => c + c).join("")
      : cleaned, 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function shadeHex(hex, amount) {
    const cleaned = hex.replace("#", "");
    const value = parseInt(cleaned, 16);
    let r = (value >> 16) & 255;
    let g = (value >> 8) & 255;
    let b = value & 255;
    if (amount >= 0) {
      r = Math.round(r + (255 - r) * amount);
      g = Math.round(g + (255 - g) * amount);
      b = Math.round(b + (255 - b) * amount);
    } else {
      const factor = 1 + amount;
      r = Math.round(r * factor);
      g = Math.round(g * factor);
      b = Math.round(b * factor);
    }
    return `rgb(${clamp(r, 0, 255)}, ${clamp(g, 0, 255)}, ${clamp(b, 0, 255)})`;
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function readStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* Storage can be unavailable in private mode. The game still works. */
    }
  }

  function normalizeBestRecord(value) {
    if (!value || typeof value !== "object") return null;
    const blocks = Number(value.blocks);
    const time = Number(value.time);
    if (!Number.isFinite(blocks) || blocks < 1) return null;
    return {
      blocks: Math.round(blocks),
      time: Number.isFinite(time) && time >= 0 ? time : 0,
      date: typeof value.date === "string" ? value.date : "",
    };
  }

  function isEditableTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
  }

  /* ---------------------------------------------------------------------- */
  /* DOM                                                                    */
  /* ---------------------------------------------------------------------- */

  const dom = {
    app: $("#app"),
    canvas: $("#gameCanvas"),
    canvasShell: $("#canvasShell"),
    toast: $("#toast"),
    winFlash: $("#winFlash"),
    pieceList: $("#pieceList"),
    draftHint: $("#draftHint"),
    turnHud: $("#turnHud"),
    turnValue: $("#turnValue"),
    altitudeHud: $("#altitudeHud"),
    altitudeValue: $("#altitudeValue"),
    altitudeMaxHud: $("#altitudeMaxHud"),
    altitudeMaxMission: $("#altitudeMaxMission"),
    altitudeTrack: $("#altitudeTrack"),
    boardSizeLabel: $("#boardSizeLabel"),
    missionNote: $("#missionNote"),
    staminaBar: $("#staminaBar"),
    staminaPips: $("#staminaPips"),
    staminaCount: $("#staminaCount"),
    soundBtn: $("#soundBtn"),
    helpBtn: $("#helpBtn"),
    restartBtn: $("#restartBtn"),
    liveRegion: $("#liveRegion"),
    menuOverlay: $("#menuOverlay"),
    startBtn: $("#startBtn"),
    tutorialBtn: $("#tutorialBtn"),
    difficultyOverlay: $("#difficultyOverlay"),
    difficultyClose: $("#difficultyClose"),
    difficultyList: $("#difficultyList"),
    chamberName: $("#chamberName"),
    missionCode: $("#missionCode"),
    levelPill: $("#levelPill"),
    levelValue: $("#levelValue"),
    spikePill: $("#spikePill"),
    spikeProgress: $("#spikeProgress"),
    helpOverlay: $("#helpOverlay"),
    helpClose: $("#helpClose"),
    helpDone: $("#helpDone"),
    confirmOverlay: $("#confirmOverlay"),
    cancelRestart: $("#cancelRestart"),
    confirmRestart: $("#confirmRestart"),
    victoryOverlay: $("#victoryOverlay"),
    victoryEyebrow: $("#victoryEyebrow"),
    resultBlocks: $("#resultBlocks"),
    resultTime: $("#resultTime"),
    recordBanner: $("#recordBanner"),
    againBtn: $("#againBtn"),
    menuBtn: $("#menuBtn"),
    defeatOverlay: $("#defeatOverlay"),
    defeatEyebrow: $("#defeatEyebrow"),
    defeatBlocks: $("#defeatBlocks"),
    defeatTime: $("#defeatTime"),
    defeatLevel: $("#defeatLevel"),
    defeatRetry: $("#defeatRetry"),
    defeatMenu: $("#defeatMenu"),
    bestRecord: $("#bestRecord"),
    confetti: $("#confetti"),
  };

  const ctx = dom.canvas.getContext("2d", { alpha: false });

  /* ---------------------------------------------------------------------- */
  /* Preferences, audio, and records                                        */
  /* ---------------------------------------------------------------------- */

  let soundEnabled = readStorage(STORAGE_SOUND, true) !== false;
  let bestRecord = normalizeBestRecord(readStorage(STORAGE_BEST, null));

  const audio = (function createAudio() {
    let audioContext = null;
    let master = null;

    function init() {
      if (!soundEnabled) return null;
      try {
        if (!audioContext) {
          const AudioCtor = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtor) return null;
          audioContext = new AudioCtor();
          master = audioContext.createGain();
          master.gain.value = 0.72;
          master.connect(audioContext.destination);
        }
        if (audioContext.state === "suspended") {
          audioContext.resume().catch(() => {});
        }
        return audioContext;
      } catch (error) {
        return null;
      }
    }

    function tone(frequency, duration, options = {}) {
      if (!soundEnabled) return;
      const context = init();
      if (!context) return;
      const {
        type = "sine",
        volume = 0.045,
        slideTo = null,
        delay = 0,
        attack = 0.012,
      } = options;
      const start = context.currentTime + delay;
      const end = start + Math.max(0.03, duration);
      try {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, start);
        if (slideTo !== null) {
          oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), end);
        }
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(volume, start + Math.min(attack, duration * 0.4));
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(start);
        oscillator.stop(end + 0.03);
      } catch (error) {
        /* Audio is a nice-to-have; never let it interrupt a run. */
      }
    }

    return {
      init,
      select() {
        tone(510, 0.08, { type: "triangle", volume: 0.028, slideTo: 680 });
        tone(880, 0.07, { type: "sine", volume: 0.015, delay: 0.025 });
      },
      rotate() {
        tone(460, 0.055, { type: "square", volume: 0.014, slideTo: 600 });
      },
      place() {
        tone(148, 0.16, { type: "sine", volume: 0.075, slideTo: 92 });
        tone(620, 0.08, { type: "triangle", volume: 0.03, slideTo: 820, delay: 0.015 });
        tone(920, 0.07, { type: "sine", volume: 0.018, delay: 0.045 });
      },
      jump() {
        tone(255, 0.12, { type: "triangle", volume: 0.035, slideTo: 472 });
      },
      noStamina() {
        tone(196, 0.1, { type: "square", volume: 0.018, slideTo: 138 });
        tone(138, 0.16, { type: "sine", volume: 0.024, delay: 0.045, slideTo: 98 });
      },
      spike() {
        tone(286, 0.08, { type: "sawtooth", volume: 0.026, slideTo: 162 });
        tone(118, 0.2, { type: "square", volume: 0.02, delay: 0.03, slideTo: 82 });
      },
      defeat() {
        [329.63, 261.63, 196, 130.81].forEach((frequency, index) => {
          tone(frequency, 0.34, {
            type: index > 1 ? "sawtooth" : "triangle",
            volume: 0.03 - index * 0.004,
            delay: index * 0.12,
            slideTo: frequency * 0.84,
          });
        });
      },
      land() {
        tone(92, 0.08, { type: "sine", volume: 0.05, slideTo: 68 });
      },
      error() {
        tone(150, 0.13, { type: "sawtooth", volume: 0.022, slideTo: 105 });
      },
      lineClear(rowCount = 1) {
        const base = rowCount > 1 ? 659.25 : 523.25;
        tone(base, 0.22, { type: "triangle", volume: 0.043, slideTo: base * 1.5 });
        tone(base * 1.25, 0.28, { type: "sine", volume: 0.03, delay: 0.06 });
        tone(base * 1.5, 0.34, { type: "sine", volume: 0.022, delay: 0.12 });
        if (rowCount > 1) {
          tone(base * 2, 0.35, { type: "triangle", volume: 0.016, delay: 0.17 });
        }
      },
      staminaGain() {
        tone(1046.5, 0.1, { type: "sine", volume: 0.018, slideTo: 1318.5 });
      },
      deal() {
        tone(640, 0.055, { type: "sine", volume: 0.011, slideTo: 760 });
        tone(940, 0.04, { type: "sine", volume: 0.007, delay: 0.04 });
      },
      win() {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((note, index) => {
          tone(note, 0.35, {
            type: index > 2 ? "triangle" : "sine",
            volume: 0.045 - index * 0.004,
            delay: index * 0.105,
          });
        });
        tone(261.63, 0.8, { type: "sine", volume: 0.022, delay: 0.06 });
      },
    };
  })();

  function syncSoundUI() {
    document.body.classList.toggle("sound-off", !soundEnabled);
    dom.soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    dom.soundBtn.setAttribute("aria-label", soundEnabled ? "关闭音效" : "开启音效");
    dom.soundBtn.title = soundEnabled ? "关闭音效" : "开启音效";
  }

  function updateBestDisplay() {
    if (!bestRecord) {
      dom.bestRecord.textContent = "—";
      return;
    }
    dom.bestRecord.textContent = `${bestRecord.blocks} 块 · ${formatTime(bestRecord.time)}`;
  }

  /* ---------------------------------------------------------------------- */
  /* Runtime state                                                          */
  /* ---------------------------------------------------------------------- */

  let state = "menu";
  let paused = false;
  let elapsed = 0;
  let turn = 1;
  let difficulty = 1;
  let placedCount = 0;
  let currentOptions = [];
  let previousOptions = [];
  let selectedIndex = -1;
  let pieceRotation = 0;
  let currentShape = null;
  let dealTimer = 0;
  let isDealing = false;
  let winTriggered = false;
  let escapeTime = 0;
  let victoryShown = false;
  let currentAltitude = 0;
  let stamina = MAX_STAMINA;
  let lastNoStaminaAt = -10;
  let boardMask = null;
  let lastSpecialTurn = -999;
  let specialDryTurns = 0;
  let spikeRowsCleared = 0;
  let milestoneShown = new Set();
  let toastTimer = 0;
  let screenShakeTimer = 0;
  let wrongFlashTimer = 0;
  let lastRunStats = null;

  let grid = createEmptyGrid();
  let rowClearEffects = [];

  const hero = {
    x: BASE_BOARD_SIZE / 2,
    y: BASE_BOARD_SIZE,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
    coyote: 0,
    jumpBuffer: 0,
    animTime: 0,
    blinkTimer: 2.1,
    blink: 0,
    squash: 0,
    landFlash: 0,
    trailTimer: 0,
    spikeContact: false,
  };

  const input = {
    keyboardLeft: false,
    keyboardRight: false,
    touchLeft: false,
    touchRight: false,
    jumpQueued: false,
  };

  const pointer = {
    inside: false,
    x: 0,
    y: 0,
    lastType: "mouse",
  };

  let ghost = null;

  const particles = [];

  const overlayStack = [];
  const overlayReturnFocus = new Map();

  const view = {
    width: 0,
    height: 0,
    dpr: 1,
    cell: 1,
    ox: 0,
    oy: 0,
  };

  let gameTime = 0;
  let lastFrameTime = 0;
  let physicsAccumulator = 0;

  const ambientStars = Array.from({ length: 46 }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: rand(0.55, 1.55),
    phase: rand(0, TAU),
    speed: rand(0.25, 0.7),
  }));

  const ambientDust = Array.from({ length: 16 }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: rand(0.5, 1.2),
    phase: rand(0, TAU),
    drift: rand(0.002, 0.008),
  }));

  /* ---------------------------------------------------------------------- */
  /* Small UI helpers                                                       */
  /* ---------------------------------------------------------------------- */

  function createEmptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function createPyramidMask() {
    const mask = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    for (let row = 0; row < ROWS; row += 1) {
      // Two rows per tier keeps the apex two cells wide while the map still
      // reads as a stepped 12-level pyramid.
      const tierFromBottom = Math.floor((ROWS - 1 - row) / 2);
      const width = COLS - tierFromBottom * 2;
      const start = Math.floor((COLS - width) / 2);
      for (let col = start; col < start + width; col += 1) {
        mask[row][col] = true;
      }
    }
    return mask;
  }

  function isPlayableCell(row, col) {
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return false;
    if (!boardMask) return true;
    return Boolean(boardMask[row] && boardMask[row][col]);
  }

  function rowPlayableRange(row) {
    if (!boardMask) return { start: 0, count: COLS };
    let start = -1;
    let end = -1;
    for (let col = 0; col < COLS; col += 1) {
      if (!isPlayableCell(row, col)) continue;
      if (start === -1) start = col;
      end = col;
    }
    if (start === -1) return { start: 0, count: 0 };
    return { start, count: end - start + 1 };
  }

  function materialInfo(material) {
    return MATERIAL_INFO[material] || MATERIAL_INFO.normal;
  }

  function difficultyInfo(level = difficulty) {
    return DIFFICULTIES[clamp(Math.round(level) || 1, 1, DIFFICULTIES.length) - 1];
  }

  function isSpecialMaterial(material) {
    return material !== "normal";
  }

  function announce(message) {
    dom.liveRegion.textContent = "";
    window.setTimeout(() => {
      dom.liveRegion.textContent = message;
    }, 30);
  }

  function showToast(message, tone = "", duration = 1900) {
    window.clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.remove("is-visible", "is-error", "is-success");
    if (tone) dom.toast.classList.add(`is-${tone}`);
    // Force the transition to restart if a toast was already visible.
    void dom.toast.offsetWidth;
    dom.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove("is-visible");
    }, duration);
  }

  function hideToast() {
    window.clearTimeout(toastTimer);
    dom.toast.classList.remove("is-visible");
  }

  function pulseHud(element) {
    if (!element) return;
    element.classList.remove("is-bumping");
    void element.offsetWidth;
    element.classList.add("is-bumping");
    window.setTimeout(() => element.classList.remove("is-bumping"), 350);
  }

  function flashHud(element) {
    if (!element) return;
    element.classList.remove("hud-value--flash");
    void element.offsetWidth;
    element.classList.add("hud-value--flash");
    window.setTimeout(() => element.classList.remove("hud-value--flash"), 420);
  }

  function shakeBoard(wrong = false) {
    window.clearTimeout(screenShakeTimer);
    window.clearTimeout(wrongFlashTimer);
    dom.canvasShell.classList.remove("is-shaking", "is-wrong");
    void dom.canvasShell.offsetWidth;
    dom.canvasShell.classList.add("is-shaking");
    if (wrong) dom.canvasShell.classList.add("is-wrong");
    screenShakeTimer = window.setTimeout(() => {
      dom.canvasShell.classList.remove("is-shaking");
    }, 280);
    if (wrong) {
      wrongFlashTimer = window.setTimeout(() => {
        dom.canvasShell.classList.remove("is-wrong");
      }, 430);
    }
  }

  function setDraftBusy(busy) {
    $$(".piece-card", dom.pieceList).forEach((card) => {
      if (busy) {
        card.disabled = true;
        card.classList.add("is-spent");
      } else {
        card.disabled = false;
        card.classList.remove("is-spent");
      }
    });
    updateToolAvailability(!busy && Boolean(currentShape) && state === "playing" && !paused);
  }

  function updateToolAvailability(enabled) {
    $$('[data-action="rotate"]').forEach((button) => {
      button.disabled = !enabled;
    });
  }

  function setDraftHint(text, waiting = false) {
    dom.draftHint.innerHTML = `<i aria-hidden="true"></i>${text}`;
    dom.draftHint.classList.toggle("is-waiting", waiting);
  }

  function defaultPlacementHint() {
    const special = currentOptions.find(
      (option) => option.material && option.material !== "normal"
    );
    if (special) {
      const name = materialInfo(special.material).name || "特殊方块";
      return placedCount === 0
        ? `${name} · 第一块贴底`
        : `${name} · 贴底或相连`;
    }
    return placedCount === 0
      ? "第一块贴底 · 点击放置"
      : "贴底或相连 · 点击放置";
  }

  /* ---------------------------------------------------------------------- */
  /* Overlays                                                               */
  /* ---------------------------------------------------------------------- */

  function isOverlayOpen(element) {
    return overlayStack.includes(element);
  }

  function syncPauseState() {
    const shouldPause = state === "playing" && overlayStack.length > 0;
    if (shouldPause && !paused) {
      clearHeldInputs();
    }
    paused = shouldPause;
  }

  function focusableElements(root) {
    return $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter((element) => element.offsetParent !== null && !element.closest("[inert]"));
  }

  function openOverlay(element, trigger = null) {
    if (isOverlayOpen(element)) return;
    overlayStack.push(element);
    overlayReturnFocus.set(element, trigger || document.activeElement);
    element.inert = false;
    element.setAttribute("aria-hidden", "false");
    element.classList.add("is-open");
    void element.offsetWidth;

    // Focus before making the page inert. Otherwise Chromium can move focus to
    // <body> while it settles the inert subtree, undoing the initial focus.
    const focusables = focusableElements(element);
    const preferred = $("[data-autofocus]", element) || focusables[0];
    if (preferred && typeof preferred.focus === "function") {
      preferred.focus({ preventScroll: true });
    }

    dom.app.inert = true;
    syncPauseState();

    // A delayed retry covers browsers that apply visibility one tick later.
    window.setTimeout(() => {
      if (!isOverlayOpen(element)) return;
      if (element.contains(document.activeElement)) return;
      const candidates = focusableElements(element);
      const target = $("[data-autofocus]", element) || candidates[0];
      if (target && typeof target.focus === "function") {
        target.focus({ preventScroll: true });
      }
    }, 60);
  }

  function closeOverlay(element, options = {}) {
    const { restoreFocus = true } = options;
    if (!isOverlayOpen(element)) return;
    const focusReturn = overlayReturnFocus.get(element);
    const index = overlayStack.indexOf(element);
    if (index >= 0) overlayStack.splice(index, 1);
    element.classList.remove("is-open");
    element.setAttribute("aria-hidden", "true");
    window.setTimeout(() => {
      if (!element.classList.contains("is-open")) element.inert = true;
    }, 400);
    dom.app.inert = overlayStack.length > 0;
    syncPauseState();
    overlayReturnFocus.delete(element);
    if (restoreFocus && focusReturn && typeof focusReturn.focus === "function" && !document.body.contains(document.activeElement)) {
      focusReturn.focus({ preventScroll: true });
    } else if (restoreFocus && focusReturn && typeof focusReturn.focus === "function") {
      focusReturn.focus({ preventScroll: true });
    }
  }

  function closeTopOverlay() {
    const top = overlayStack[overlayStack.length - 1];
    if (!top) return false;
    if (top === dom.menuOverlay || top === dom.victoryOverlay || top === dom.defeatOverlay) return false;
    closeOverlay(top);
    return true;
  }

  function trapFocus(event) {
    if (event.key !== "Tab" || overlayStack.length === 0) return;
    const overlay = overlayStack[overlayStack.length - 1];
    const candidates = focusableElements(overlay);
    if (candidates.length === 0) {
      event.preventDefault();
      return;
    }
    const first = candidates[0];
    const last = candidates[candidates.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !overlay.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !overlay.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Shape utilities                                                        */
  /* ---------------------------------------------------------------------- */

  function normalizeMatrix(matrix) {
    const rows = matrix.length;
    const cols = matrix[0].length;
    let minRow = rows;
    let maxRow = -1;
    let minCol = cols;
    let maxCol = -1;
    const cells = [];

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (matrix[row][col]) {
          cells.push({ row, col });
          minRow = Math.min(minRow, row);
          maxRow = Math.max(maxRow, row);
          minCol = Math.min(minCol, col);
          maxCol = Math.max(maxCol, col);
        }
      }
    }

    const normalized = cells.map((cell) => ({
      row: cell.row - minRow,
      col: cell.col - minCol,
    }));

    return {
      cells: normalized,
      width: maxCol - minCol + 1,
      height: maxRow - minRow + 1,
    };
  }

  function rotateMatrixClockwise(matrix) {
    const rows = matrix.length;
    const cols = matrix[0].length;
    const rotated = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        rotated[col][rows - 1 - row] = matrix[row][col];
      }
    }
    return rotated;
  }

  function shapeFor(type, rotation = 0) {
    let matrix = SHAPES[type].map((row) => row.slice());
    const turns = ((rotation % 4) + 4) % 4;
    for (let i = 0; i < turns; i += 1) {
      matrix = rotateMatrixClockwise(matrix);
    }
    return normalizeMatrix(matrix);
  }

  function typeInfo(type) {
    return TYPE_INFO[type] || TYPE_INFO.O;
  }

  function drawOptionTypes() {
    let shapes = shuffle(TYPE_KEYS).slice(0, 3);
    if (
      previousOptions.length === 3 &&
      shapes.every((type) => previousOptions.includes(type))
    ) {
      shapes = shuffle(TYPE_KEYS).slice(0, 3);
    }
    previousOptions = shapes.slice();

    const options = shapes.map((type) => ({ type, material: "normal" }));
    const config = difficultyInfo();
    const materials = config.materials.filter((material) => MATERIAL_INFO[material]);
    if (materials.length === 0) {
      specialDryTurns = 0;
      return options;
    }

    const unlocked = turn > SPECIAL_UNLOCK_TURN;
    const cooled = lastSpecialTurn < 0 || turn - lastSpecialTurn >= SPECIAL_COOLDOWN_TURNS;
    if (!unlocked || !cooled) return options;

    const shouldOffer = specialDryTurns >= SPECIAL_PITY || Math.random() < SPECIAL_CHANCE;
    if (!shouldOffer) {
      specialDryTurns += 1;
      return options;
    }

    const material = pick(materials);
    for (const option of options) {
      option.material = material;
    }
    lastSpecialTurn = turn;
    specialDryTurns = 0;
    return options;
  }

  function selectedOption() {
    return currentOptions[selectedIndex] || null;
  }

  function selectedType() {
    const option = selectedOption();
    return option ? option.type : null;
  }

  function selectedMaterial() {
    const option = selectedOption();
    return option ? option.material : "normal";
  }

  function selectedColor() {
    const option = selectedOption();
    if (!option) return "#ff6d9f";
    const material = materialInfo(option.material);
    return material.color || typeInfo(option.type).color;
  }

  function rebuildCurrentShape() {
    const type = selectedType();
    currentShape = type ? shapeFor(type, pieceRotation) : null;
  }

  /* ---------------------------------------------------------------------- */
  /* Draft UI                                                               */
  /* ---------------------------------------------------------------------- */

  function pieceSvg(option, shape, color) {
    const size = 48;
    const unit = 36 / Math.max(shape.width, shape.height, 1);
    const totalW = shape.width * unit;
    const totalH = shape.height * unit;
    const startX = (size - totalW) / 2;
    const startY = (size - totalH) / 2;
    const gap = Math.max(0.9, unit * 0.12);
    const cellSize = unit - gap;
    const radius = Math.max(1.2, unit * 0.14);
    const material = option.material || "normal";
    const rects = shape.cells.map((cell) => {
      const x = startX + cell.col * unit + gap / 2;
      const y = startY + cell.row * unit + gap / 2;
      let detailMarkup = "";
      if (material === "sturdy") {
        const rivet = Math.max(0.55, cellSize * 0.075);
        detailMarkup =
          `<rect x="${(x + cellSize * 0.16).toFixed(2)}" y="${(y + cellSize * 0.16).toFixed(2)}" width="${(cellSize * 0.68).toFixed(2)}" height="${(cellSize * 0.68).toFixed(2)}" rx="${(radius * 0.55).toFixed(2)}" fill="none" stroke="rgba(255,255,255,.62)" stroke-width="${Math.max(0.45, cellSize * 0.045).toFixed(2)}"/>` +
          `<circle cx="${(x + cellSize * 0.27).toFixed(2)}" cy="${(y + cellSize * 0.27).toFixed(2)}" r="${rivet.toFixed(2)}" fill="rgba(255,255,255,.84)"/>` +
          `<circle cx="${(x + cellSize * 0.73).toFixed(2)}" cy="${(y + cellSize * 0.73).toFixed(2)}" r="${rivet.toFixed(2)}" fill="rgba(255,255,255,.68)"/>` +
          `<text x="${(x + cellSize * 0.5).toFixed(2)}" y="${(y + cellSize * 0.57).toFixed(2)}" text-anchor="middle" dominant-baseline="middle" font-family="Bahnschrift, sans-serif" font-size="${(cellSize * 0.44).toFixed(2)}" font-weight="800" fill="rgba(11,34,61,.64)">2</text>`;
      } else if (material === "stone") {
        detailMarkup =
          `<path d="M ${(x + cellSize * 0.14).toFixed(2)} ${(y + cellSize * 0.28).toFixed(2)} L ${(x + cellSize * 0.36).toFixed(2)} ${(y + cellSize * 0.14).toFixed(2)} L ${(x + cellSize * 0.66).toFixed(2)} ${(y + cellSize * 0.2).toFixed(2)} L ${(x + cellSize * 0.86).toFixed(2)} ${(y + cellSize * 0.46).toFixed(2)} L ${(x + cellSize * 0.69).toFixed(2)} ${(y + cellSize * 0.78).toFixed(2)} L ${(x + cellSize * 0.37).toFixed(2)} ${(y + cellSize * 0.84).toFixed(2)} L ${(x + cellSize * 0.14).toFixed(2)} ${(y + cellSize * 0.6).toFixed(2)} Z" fill="rgba(26,33,38,.5)"/>` +
          `<path d="M ${(x + cellSize * 0.46).toFixed(2)} ${(y + cellSize * 0.16).toFixed(2)} L ${(x + cellSize * 0.41).toFixed(2)} ${(y + cellSize * 0.4).toFixed(2)} L ${(x + cellSize * 0.57).toFixed(2)} ${(y + cellSize * 0.55).toFixed(2)} L ${(x + cellSize * 0.44).toFixed(2)} ${(y + cellSize * 0.83).toFixed(2)}" fill="none" stroke="rgba(12,18,22,.78)" stroke-width="${Math.max(0.45, cellSize * 0.05).toFixed(2)}"/>` +
          `<circle cx="${(x + cellSize * 0.7).toFixed(2)}" cy="${(y + cellSize * 0.3).toFixed(2)}" r="${Math.max(0.35, cellSize * 0.055).toFixed(2)}" fill="rgba(230,236,239,.2)"/>`;
      } else if (material === "spike") {
        detailMarkup =
          `<path d="M ${(x + cellSize * 0.04).toFixed(2)} ${(y + cellSize * 0.7).toFixed(2)} L ${(x + cellSize * 0.23).toFixed(2)} ${(y + cellSize * 0.16).toFixed(2)} L ${(x + cellSize * 0.43).toFixed(2)} ${(y + cellSize * 0.7).toFixed(2)} Z" fill="rgba(255,248,247,.95)" stroke="rgba(53,11,24,.72)" stroke-width="${Math.max(0.4, cellSize * 0.035).toFixed(2)}"/>` +
          `<path d="M ${(x + cellSize * 0.29).toFixed(2)} ${(y + cellSize * 0.72).toFixed(2)} L ${(x + cellSize * 0.5).toFixed(2)} ${(y + cellSize * 0.08).toFixed(2)} L ${(x + cellSize * 0.71).toFixed(2)} ${(y + cellSize * 0.72).toFixed(2)} Z" fill="rgba(255,248,247,.95)" stroke="rgba(53,11,24,.72)" stroke-width="${Math.max(0.4, cellSize * 0.035).toFixed(2)}"/>` +
          `<path d="M ${(x + cellSize * 0.57).toFixed(2)} ${(y + cellSize * 0.7).toFixed(2)} L ${(x + cellSize * 0.76).toFixed(2)} ${(y + cellSize * 0.16).toFixed(2)} L ${(x + cellSize * 0.96).toFixed(2)} ${(y + cellSize * 0.7).toFixed(2)} Z" fill="rgba(255,248,247,.95)" stroke="rgba(53,11,24,.72)" stroke-width="${Math.max(0.4, cellSize * 0.035).toFixed(2)}"/>` +
          `<path d="M ${(x + cellSize * 0.12).toFixed(2)} ${(y + cellSize * 0.84).toFixed(2)} L ${(x + cellSize * 0.5).toFixed(2)} ${(y + cellSize * 0.68).toFixed(2)} L ${(x + cellSize * 0.88).toFixed(2)} ${(y + cellSize * 0.84).toFixed(2)}" fill="none" stroke="rgba(53,11,24,.5)" stroke-width="${Math.max(0.4, cellSize * 0.035).toFixed(2)}"/>`;
      }
      const highlight = material === "stone"
        ? "rgba(255,255,255,.1)"
        : "rgba(255,255,255,.24)";
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${cellSize.toFixed(2)}" height="${cellSize.toFixed(2)}" rx="${radius.toFixed(2)}" fill="${color}"/>` +
        `<rect x="${(x + cellSize * 0.12).toFixed(2)}" y="${(y + cellSize * 0.09).toFixed(2)}" width="${(cellSize * 0.6).toFixed(2)}" height="${(cellSize * 0.24).toFixed(2)}" rx="${(radius * 0.6).toFixed(2)}" fill="${highlight}"/>` +
        detailMarkup;
    }).join("");
    const info = typeInfo(option.type);
    const materialName = materialInfo(material).name;
    const label = materialName
      ? `${option.type} 形${materialName}`
      : `${option.type} 形${info.name}方块`;
    return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}">${rects}</svg>`;
  }

  function buildDraftCards(animate = true) {
    if (!currentOptions.length) {
      dom.pieceList.innerHTML = "";
      return;
    }
    if (currentShape) {
      /* Keep the art in sync with the currently selected orientation. */
      const selectedShape = currentShape;
      dom.pieceList.innerHTML = currentOptions.map((entry, index) => {
        const shape = index === selectedIndex && selectedShape
          ? selectedShape
          : shapeFor(entry.type, 0);
        return renderPieceCard(entry, shape, index, animate);
      }).join("");
    } else {
      dom.pieceList.innerHTML = currentOptions.map((entry, index) => {
        return renderPieceCard(entry, shapeFor(entry.type, 0), index, animate);
      }).join("");
    }
    setDraftBusy(false);
    updateToolAvailability(Boolean(currentShape));
  }

  function renderPieceCard(option, shape, index, animate) {
    const isSelected = index === selectedIndex;
    const info = typeInfo(option.type);
    const material = materialInfo(option.material);
    const materialId = option.material || "normal";
    const color = material.color || info.color;
    const displayName = material.name || info.name;
    const trait = materialId === "sturdy"
      ? "2×"
      : materialId === "stone"
        ? "∞"
        : materialId === "spike"
          ? "−1"
          : "";
    const detail = material.name
      ? `${option.type} · ${info.name} · ${material.short}`
      : `${info.detail} · 4 CELLS`;
    return `
      <button
        class="piece-card piece-card--${materialId}${isSelected ? " is-selected" : ""}"
        type="button"
        role="option"
        aria-selected="${isSelected}"
        aria-label="选择 ${option.type} 形${displayName}方块，快捷键 ${index + 1}"
        data-piece-index="${index}"
        data-material="${materialId}"
        style="--piece-color:${color};--order:${index};${animate ? "" : "animation:none;"}"
      >
        <span class="piece-key" aria-hidden="true">${index + 1}</span>
        <span class="piece-art" aria-hidden="true">${pieceSvg(option, shape, color)}</span>
        <span class="piece-meta">
          <span class="piece-letter-row"><span class="piece-letter">${option.type}</span><span class="piece-name">${displayName}</span>${trait ? `<span class="piece-trait piece-trait--${materialId}">${trait}</span>` : ""}</span>
          <span class="piece-detail">${detail}</span>
        </span>
        <span class="piece-check" aria-hidden="true">SELECTED</span>
      </button>
    `;
  }

  function refreshCardArt() {
    $$(".piece-card", dom.pieceList).forEach((card, index) => {
      const isSelected = index === selectedIndex;
      card.classList.toggle("is-selected", isSelected);
      card.setAttribute("aria-selected", String(isSelected));
      const option = currentOptions[index];
      if (!option) return;
      const shape = isSelected && currentShape
        ? currentShape
        : shapeFor(option.type, 0);
      const color = materialInfo(option.material).color || typeInfo(option.type).color;
      const art = $(".piece-art", card);
      if (art) art.innerHTML = pieceSvg(option, shape, color);
    });
  }

  function selectOption(index, silent = false) {
    if (state !== "playing" || paused || isDealing) return;
    if (index < 0 || index >= currentOptions.length) return;
    const changed = index !== selectedIndex;
    selectedIndex = index;
    if (changed) {
      pieceRotation = 0;
      rebuildCurrentShape();
      if (!silent) audio.select();
    }
    refreshCardArt();
    updateToolAvailability(Boolean(currentShape));
    setDraftHint(defaultPlacementHint());
    updateGhostFromPointer();
    if (!silent && changed) {
      const option = currentOptions[index];
      const info = typeInfo(option.type);
      const material = materialInfo(option.material);
      const name = material.name || info.name;
      announce(`已选择 ${option.type} 形${name}方块`);
    }
  }

  function rotatePiece() {
    if (state !== "playing" || paused || !currentShape || isDealing) return;
    pieceRotation = (pieceRotation + 1) % 4;
    rebuildCurrentShape();
    refreshCardArt();
    updateGhostFromPointer();
    audio.rotate();
    setDraftHint(defaultPlacementHint());
  }

  /* ---------------------------------------------------------------------- */
  /* HUD                                                                    */
  /* ---------------------------------------------------------------------- */

  function buildAltitudeTicks() {
    if (!dom.altitudeTrack) return;
    dom.altitudeTrack.innerHTML = "";
    for (let i = 1; i <= ROWS; i += 1) {
      const tick = document.createElement("span");
      tick.className = "altitude-tick";
      if (i === ROWS) tick.classList.add("is-goal");
      tick.dataset.altitude = String(i);
      dom.altitudeTrack.appendChild(tick);
    }
  }

  function updateAltitudeDisplay(altitude, force = false) {
    const safe = clamp(Math.round(altitude), 0, ROWS);
    if (!force && safe === currentAltitude) return;
    const previous = currentAltitude;
    currentAltitude = safe;

    dom.altitudeHud.textContent = String(safe);
    dom.altitudeValue.textContent = String(safe);
    if (safe !== previous) {
      pulseHud(dom.altitudeHud);
      flashHud(dom.altitudeHud);
      if (safe > previous) pulseHud(dom.altitudeValue);
    }

    const ticks = $$(".altitude-tick", dom.altitudeTrack);
    ticks.forEach((tick, index) => {
      const value = index + 1;
      tick.classList.toggle("is-lit", value <= safe);
      tick.classList.toggle("is-current", value === safe && safe > 0);
    });

    if (safe >= ROWS) {
      dom.missionNote.innerHTML = "<span>→</span> 穿过顶端边界，跃出方格！";
    } else if (safe === 0) {
      dom.missionNote.innerHTML = `<span>→</span> 还需要上升 ${ROWS} 格`;
    } else {
      dom.missionNote.innerHTML = `<span>→</span> 已上升 ${safe} 格 · 还需要 ${ROWS - safe} 格`;
    }

    if (safe > 0 && !milestoneShown.has(safe) && MILESTONE_MESSAGES[safe] && state === "playing") {
      milestoneShown.add(safe);
      if (dom.toast.classList.contains("is-visible") === false) {
        showToast(MILESTONE_MESSAGES[safe], "success", 2200);
      }
    }
  }

  function updateTurnDisplay(force = false) {
    const text = formatTurn(turn);
    if (force || dom.turnHud.textContent !== text) {
      dom.turnHud.textContent = text;
      dom.turnValue.textContent = text;
      flashHud(dom.turnHud);
    }
  }

  function applyBoardDimensionsForDifficulty() {
    const size = difficultyInfo().pyramid ? PYRAMID_BOARD_SIZE : BASE_BOARD_SIZE;
    COLS = size;
    ROWS = size;
  }

  function syncBoardSizeUI() {
    if (dom.altitudeMaxHud) dom.altitudeMaxHud.textContent = `/${ROWS}`;
    if (dom.altitudeMaxMission) dom.altitudeMaxMission.textContent = ` / ${ROWS} 格`;
    if (dom.boardSizeLabel) dom.boardSizeLabel.textContent = `${COLS} × ${ROWS}`;
    buildAltitudeTicks();
    resizeCanvas();
  }

  function updateLevelUI() {
    const config = difficultyInfo();
    if (dom.levelValue) dom.levelValue.textContent = String(difficulty);
    if (dom.levelPill) {
      dom.levelPill.title = `当前难度 ${difficulty}：${config.name}`;
      dom.levelPill.classList.toggle("is-max", difficulty === 5);
    }
    if (dom.chamberName) {
      dom.chamberName.textContent = config.pyramid ? "PYRAMID CHAMBER" : "ASCENT CHAMBER";
    }
    if (dom.missionCode) {
      dom.missionCode.textContent = `MISSION 0${difficulty}`;
    }
    if (dom.canvas) {
      dom.canvas.setAttribute(
        "aria-label",
        config.pyramid
          ? `${COLS}乘${ROWS}的阶梯金字塔棋盘`
          : `${COLS}乘${ROWS}方格棋盘`
      );
    }
    updateSpikeProgressUI();
    syncBoardSizeUI();
  }

  function updateSpikeProgressUI() {
    const hasSpike = difficultyInfo().materials.includes("spike");
    if (dom.spikePill) dom.spikePill.hidden = !hasSpike;
    if (dom.spikeProgress) {
      dom.spikeProgress.textContent = `${spikeRowsCleared % 2} / 2`;
    }
  }

  function updateStaminaUI(previousStamina = stamina, options = {}) {
    const { animate = true } = options;
    const pips = $$(".stamina-pip", dom.staminaPips);
    pips.forEach((pip, index) => {
      const wasFull = index < previousStamina;
      const isFull = index < stamina;
      pip.classList.toggle("is-full", isFull);

      if (!animate) {
        pip.classList.remove("is-gaining", "is-spending");
        return;
      }
      if (isFull && !wasFull) {
        pip.classList.remove("is-gaining");
        void pip.offsetWidth;
        pip.classList.add("is-gaining");
        window.setTimeout(() => pip.classList.remove("is-gaining"), 580);
      } else if (!isFull && wasFull) {
        pip.classList.remove("is-spending");
        void pip.offsetWidth;
        pip.classList.add("is-spending");
        window.setTimeout(() => pip.classList.remove("is-spending"), 430);
      }
    });

    dom.staminaBar.setAttribute("aria-label", `剩余体力 ${stamina} 点，上限 ${MAX_STAMINA} 点`);
    dom.staminaBar.classList.toggle("is-empty", stamina === 0);
    if (stamina > 0) dom.staminaBar.classList.remove("is-warning");
    dom.staminaBar.title = `体力 ${stamina}/${MAX_STAMINA}：每跳消耗 1 点，填满一整行恢复 1 点`;
    if (dom.staminaCount) dom.staminaCount.textContent = String(stamina);
    const jumpButton = $(".touch-jump");
    if (jumpButton) jumpButton.classList.toggle("is-empty", stamina === 0);
  }

  function setStamina(value, options = {}) {
    const previous = stamina;
    const next = clamp(Math.round(value), 0, MAX_STAMINA);
    stamina = next;
    updateStaminaUI(previous, options);
  }

  function showNoStaminaWarning() {
    if (gameTime - lastNoStaminaAt < 0.8) return;
    lastNoStaminaAt = gameTime;
    audio.noStamina();
    showToast("体力耗尽 · 消除一整行可恢复体力", "error", 2000);
    dom.staminaBar.classList.remove("is-warning");
    void dom.staminaBar.offsetWidth;
    dom.staminaBar.classList.add("is-warning");
    window.setTimeout(() => dom.staminaBar.classList.remove("is-warning"), 460);
  }

  function isHeroOnSpike() {
    if (!hero.grounded) return false;
    const supportRow = Math.floor(hero.y + 0.02);
    if (supportRow < 0 || supportRow >= ROWS) return false;
    const minCol = Math.floor(clamp(hero.x - HERO.width / 2 + 0.01, 0, COLS - 0.001));
    const maxCol = Math.floor(clamp(hero.x + HERO.width / 2 - 0.01, 0, COLS - 0.001));
    for (let col = minCol; col <= maxCol; col += 1) {
      if (grid[supportRow][col]?.material === "spike") return true;
    }
    return false;
  }

  function applySpikeDamage() {
    if (state !== "playing") return;
    audio.spike();
    for (let i = 0; i < 13; i += 1) {
      addParticle({
        x: hero.x + rand(-0.34, 0.34),
        y: hero.y - rand(0.02, 0.38),
        vx: rand(-3.2, 3.2),
        vy: rand(-4.4, -0.6),
        gravity: 9,
        drag: 0.95,
        life: rand(0.24, 0.55),
        size: rand(0.018, 0.055),
        color: pick(["#ff9aa3", "#ffd0d5", "#ff7a86", "#ffe8e9"]),
        shape: "square",
        alpha: 0.95,
      });
    }
    dom.canvasShell.classList.remove("is-hurt", "is-shaking");
    void dom.canvasShell.offsetWidth;
    dom.canvasShell.classList.add("is-hurt", "is-shaking");
    window.setTimeout(() => {
      dom.canvasShell.classList.remove("is-hurt", "is-shaking");
    }, 360);
    hero.squash = Math.max(hero.squash, 0.22);

    if (stamina <= 0) {
      showToast("尖刺刺入 · 体力已耗尽", "error", 1800);
      announce("踩到尖刺，但体力已经耗尽。");
      return;
    }

    setStamina(stamina - 1, { animate: true });
    const emptied = stamina === 0;
    showToast(
      emptied ? "尖刺刺入 · 体力耗尽" : "踩到尖刺 · 体力 -1",
      "error",
      1800
    );
    announce(
      emptied
        ? "踩到尖刺，体力耗尽，无法继续跳跃。"
        : "踩到尖刺，损失一点体力。"
    );
    if (emptied) {
      dom.staminaBar.classList.remove("is-warning");
      void dom.staminaBar.offsetWidth;
      dom.staminaBar.classList.add("is-warning");
      window.setTimeout(() => dom.staminaBar.classList.remove("is-warning"), 480);
    }
  }

  function updateHud(force = false) {
    updateTurnDisplay(force);
    updateAltitudeDisplay(computeAltitude(), force);
    updateStaminaUI(stamina, { animate: false });
  }

  function computeAltitude() {
    if (state === "menu") return 0;
    if (state === "escaping" || state === "won") return ROWS;
    return clamp(Math.floor(ROWS - hero.y + 0.015), 0, ROWS);
  }

  /* ---------------------------------------------------------------------- */
  /* Hero setup and physics                                                 */
  /* ---------------------------------------------------------------------- */

  function resetHero() {
    hero.x = COLS / 2;
    hero.y = ROWS;
    hero.vx = 0;
    hero.vy = 0;
    hero.grounded = true;
    hero.facing = 1;
    hero.coyote = 0;
    hero.jumpBuffer = 0;
    hero.blinkTimer = 2.1;
    hero.blink = 0;
    hero.squash = 0;
    hero.landFlash = 0;
    hero.trailTimer = 0;
    hero.animTime = 0;
  }

  function isSolidCell(row, col) {
    return row >= 0 && row < ROWS && col >= 0 && col < COLS && Boolean(grid[row][col]);
  }

  function heroCollidesAt(x, feetY) {
    const left = x - HERO.width / 2;
    const right = x + HERO.width / 2;
    const top = feetY - HERO.height;
    const bottom = feetY;
    if (left < 0 || right > COLS || bottom > ROWS) return true;
    const minCol = Math.floor(left + 0.0001);
    const maxCol = Math.floor(right - 0.0001);
    const minRow = Math.floor(top + 0.0001);
    const maxRow = Math.floor(bottom - 0.0001);
    for (let row = Math.max(0, minRow); row <= Math.min(ROWS - 1, maxRow); row += 1) {
      for (let col = Math.max(0, minCol); col <= Math.min(COLS - 1, maxCol); col += 1) {
        if (grid[row][col]) return true;
        if (boardMask && !boardMask[row][col]) return true;
      }
    }
    return false;
  }

  function moveHeroHorizontally(dx, wasGrounded) {
    if (dx === 0) return;
    const targetX = hero.x + dx;
    if (!heroCollidesAt(clamp(targetX, HERO.width / 2, COLS - HERO.width / 2), hero.y)) {
      hero.x = targetX;
      hero.x = clamp(hero.x, HERO.width / 2, COLS - HERO.width / 2);
      return;
    }

    let low = 0;
    let high = 1;
    for (let i = 0; i < 10; i += 1) {
      const mid = (low + high) / 2;
      const testX = hero.x + dx * mid;
      if (heroCollidesAt(testX, hero.y)) high = mid;
      else low = mid;
    }
    hero.x = clamp(hero.x + dx * low, HERO.width / 2, COLS - HERO.width / 2);
    hero.vx = 0;
    if (wasGrounded && Math.abs(dx) > 0.01) {
      hero.squash = Math.max(hero.squash, 0.08);
    }
  }

  function resolveVertical(dy, wasGrounded) {
    if (dy === 0) return;
    const startY = hero.y;
    const targetY = hero.y + dy;
    if (!heroCollidesAt(hero.x, targetY)) {
      hero.y = Math.min(targetY, ROWS);
      return;
    }

    let low = 0;
    let high = 1;
    for (let i = 0; i < 14; i += 1) {
      const mid = (low + high) / 2;
      const testY = startY + (targetY - startY) * mid;
      if (heroCollidesAt(hero.x, testY)) high = mid;
      else low = mid;
    }
    hero.y = startY + (targetY - startY) * low;
    if (hero.y > ROWS - 0.0004) hero.y = ROWS;

    if (dy > 0) {
      // Landing.
      if (!wasGrounded) {
        const impact = Math.min(1, Math.abs(hero.vy) / 14);
        hero.squash = Math.max(hero.squash, 0.13 + impact * 0.24);
        hero.landFlash = Math.max(hero.landFlash, 0.55 + impact * 0.55);
        audio.land();
        spawnLandingDust(hero.x, hero.y, 5 + Math.round(impact * 6));
        if (impact > 0.55) {
          dom.canvasShell.classList.remove("is-shaking");
          void dom.canvasShell.offsetWidth;
          dom.canvasShell.classList.add("is-shaking");
          window.setTimeout(() => dom.canvasShell.classList.remove("is-shaking"), 240);
        }
      }
      hero.grounded = true;
    } else {
      hero.squash = Math.max(hero.squash, 0.1);
    }
    hero.vy = 0;
  }

  function updateHeroPhysics(dt) {
    const wasGrounded = hero.grounded;
    const movingLeft = input.keyboardLeft || input.touchLeft;
    const movingRight = input.keyboardRight || input.touchRight;
    const direction = (movingRight ? 1 : 0) - (movingLeft ? 1 : 0);

    if (direction !== 0) hero.facing = direction;

    const accel = hero.grounded ? HERO.groundAccel : HERO.airAccel;
    const friction = hero.grounded ? HERO.groundFriction : HERO.airFriction;

    if (direction !== 0) {
      const targetSpeed = direction * HERO.maxSpeed;
      const rate = accel * dt;
      if (hero.vx < targetSpeed) hero.vx = Math.min(targetSpeed, hero.vx + rate);
      else if (hero.vx > targetSpeed) hero.vx = Math.max(targetSpeed, hero.vx - rate);
    } else {
      if (hero.vx > 0) hero.vx = Math.max(0, hero.vx - friction * dt);
      else if (hero.vx < 0) hero.vx = Math.min(0, hero.vx + friction * dt);
    }

    const dx = hero.vx * dt;
    moveHeroHorizontally(dx, wasGrounded);

    if (wasGrounded) {
      hero.coyote = HERO.coyoteTime;
    } else {
      hero.coyote = Math.max(0, hero.coyote - dt);
    }

    if (input.jumpQueued) {
      hero.jumpBuffer = HERO.jumpBufferTime;
      input.jumpQueued = false;
    } else {
      hero.jumpBuffer = Math.max(0, hero.jumpBuffer - dt);
    }

    if (hero.jumpBuffer > 0 && hero.coyote > 0) {
      if (stamina > 0) {
        setStamina(stamina - 1);
        hero.vy = -HERO.jumpSpeed;
        hero.grounded = false;
        hero.coyote = 0;
        hero.jumpBuffer = 0;
        hero.squash = -0.12;
        audio.jump();
        spawnJumpDust(hero.x, hero.y);
      } else {
        hero.jumpBuffer = 0;
        showNoStaminaWarning();
      }
    }

    hero.vy = Math.min(HERO.maxFallSpeed, hero.vy + HERO.gravity * dt);
    hero.grounded = false;
    resolveVertical(hero.vy * dt, wasGrounded);

    if (hero.grounded) {
      hero.coyote = HERO.coyoteTime;
    }

    hero.animTime += dt;

    const onSpike = state === "playing" && isHeroOnSpike();
    if (onSpike && !hero.spikeContact) applySpikeDamage();
    hero.spikeContact = onSpike;

    if (state === "playing" && hero.y <= WIN_FEET_Y && !winTriggered) {
      triggerWin();
    }
  }

  function updateHeroVisuals(dt) {
    hero.blinkTimer -= dt;
    if (hero.blinkTimer <= 0) {
      hero.blink = 0.11;
      hero.blinkTimer = rand(2.2, 4.2);
    }
    if (hero.blink > 0) hero.blink = Math.max(0, hero.blink - dt);
    hero.squash *= Math.exp(-dt * 13);
    hero.landFlash = Math.max(0, hero.landFlash - dt * 3.5);

    if (!hero.grounded) {
      hero.trailTimer -= dt;
      const speed = Math.abs(hero.vy) + Math.abs(hero.vx);
      if (hero.trailTimer <= 0 && speed > 4) {
        hero.trailTimer = 0.07;
        particles.push({
          x: hero.x + rand(-0.16, 0.16),
          y: hero.y - rand(0.05, 0.25),
          vx: rand(-0.35, 0.35),
          vy: rand(0.4, 1.2),
          gravity: 1.5,
          drag: 0.92,
          life: rand(0.24, 0.45),
          maxLife: 0.45,
          size: rand(0.025, 0.055),
          color: Math.random() > 0.45 ? "#64f7d0" : "#5edbff",
          shape: "circle",
          alpha: 0.8,
        });
      }
    }
  }

  function clearHeldInputs() {
    input.keyboardLeft = false;
    input.keyboardRight = false;
    input.touchLeft = false;
    input.touchRight = false;
    input.jumpQueued = false;
    $$(".touch-btn.is-pressed, .touch-jump.is-pressed").forEach((button) => button.classList.remove("is-pressed"));
  }

  function requestJump() {
    if (state !== "playing" || paused) return;
    input.jumpQueued = true;
  }

  /* ---------------------------------------------------------------------- */
  /* Placement                                                              */
  /* ---------------------------------------------------------------------- */

  function getCellUnderPointer(clientX, clientY) {
    const rect = dom.canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * COLS;
    const py = ((clientY - rect.top) / rect.height) * ROWS;
    return { x: px, y: py };
  }

  function originForPointer(shape, cellX, cellY) {
    const col = clamp(Math.round(cellX - shape.width / 2), 0, COLS - shape.width);
    const row = clamp(Math.round(cellY - shape.height / 2), 0, ROWS - shape.height);
    return { row, col };
  }

  function heroOverlapsCell(row, col) {
    const left = hero.x - HERO.width / 2;
    const right = hero.x + HERO.width / 2;
    const top = hero.y - HERO.height;
    const bottom = hero.y;
    const xOverlap = left < col + 1 - 0.012 && right > col + 0.012;
    const yOverlap = top < row + 1 - 0.012 && bottom > row + 0.012;
    return xOverlap && yOverlap;
  }

  function placementSupportInfo(shape, origin) {
    let touchesBottom = false;
    const anchors = new Map();

    for (const cell of shape.cells) {
      const row = origin.row + cell.row;
      const col = origin.col + cell.col;
      if (row === ROWS - 1) touchesBottom = true;

      for (const direction of ADJACENT_DIRECTIONS) {
        const neighborRow = row + direction.dr;
        const neighborCol = col + direction.dc;
        if (
          neighborRow < 0 ||
          neighborRow >= ROWS ||
          neighborCol < 0 ||
          neighborCol >= COLS ||
          !grid[neighborRow][neighborCol]
        ) {
          continue;
        }

        let contactX = col + 0.5;
        let contactY = row + 0.5;
        if (direction.dr === -1) contactY = row;
        else if (direction.dr === 1) contactY = row + 1;
        else if (direction.dc === -1) contactX = col;
        else contactX = col + 1;
        anchors.set(`${contactX},${contactY}`, { x: contactX, y: contactY });
      }
    }

    return {
      touchesBottom,
      anchors: Array.from(anchors.values()),
      connected: touchesBottom || anchors.size > 0,
    };
  }

  function validatePlacement(shape, origin, options = {}) {
    const { ignoreHero = false } = options;
    if (!shape) return { ok: false, reason: "先选择一个方块" };
    let heroHit = false;
    let occupiedHit = false;
    let outside = false;
    let blockedByPyramid = false;
    for (const cell of shape.cells) {
      const row = origin.row + cell.row;
      const col = origin.col + cell.col;
      if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
        outside = true;
        continue;
      }
      if (!isPlayableCell(row, col)) {
        blockedByPyramid = true;
        continue;
      }
      if (grid[row][col]) occupiedHit = true;
      if (!ignoreHero && state === "playing" && heroOverlapsCell(row, col)) heroHit = true;
    }
    if (outside) return { ok: false, reason: "超出台面范围" };
    if (blockedByPyramid) return { ok: false, reason: "超出金字塔范围" };
    if (heroHit) return { ok: false, reason: "不能放在主角身上" };
    if (occupiedHit) return { ok: false, reason: "这里已经有方块了" };

    const support = placementSupportInfo(shape, origin);
    if (!support.connected) {
      return {
        ok: false,
        reason: placedCount === 0 ? "第一块必须贴住底部" : "需要贴底或连接已有方块",
        support,
      };
    }
    return { ok: true, reason: "", support };
  }

  function hasPlaceableHand() {
    if (!currentOptions.length) return true;
    const seenShapes = new Set();

    for (const option of currentOptions) {
      for (let rotation = 0; rotation < 4; rotation += 1) {
        const shape = shapeFor(option.type, rotation);
        const signature = `${shape.width}x${shape.height}:${shape.cells
          .map((cell) => `${cell.row},${cell.col}`)
          .join("|")}`;
        if (seenShapes.has(signature)) continue;
        seenShapes.add(signature);

        for (let row = 0; row <= ROWS - shape.height; row += 1) {
          for (let col = 0; col <= COLS - shape.width; col += 1) {
            // The hero can move, so only board geometry decides whether a
            // placement can exist. Actual placement still rejects the hero.
            const validity = validatePlacement(shape, { row, col }, { ignoreHero: true });
            if (validity.ok) return true;
          }
        }
      }
    }
    return false;
  }

  function updateGhostFromPointer() {
    if (
      state !== "playing" ||
      paused ||
      isDealing ||
      !pointer.inside ||
      !currentShape
    ) {
      ghost = null;
      return;
    }
    const origin = originForPointer(currentShape, pointer.x, pointer.y);
    const validity = validatePlacement(currentShape, origin);
    ghost = {
      ...origin,
      valid: validity.ok,
      reason: validity.reason,
      support: validity.support || null,
      shape: currentShape,
    };
    if (validity.ok && dom.toast.classList.contains("is-error")) {
      hideToast();
    }
  }

  function isRowFull(row) {
    let playable = 0;
    for (let col = 0; col < COLS; col += 1) {
      if (!isPlayableCell(row, col)) continue;
      playable += 1;
      if (!grid[row][col]) return false;
    }
    return playable > 0;
  }

  function findCompletedRows() {
    const completed = [];
    for (let row = 0; row < ROWS; row += 1) {
      if (isRowFull(row)) completed.push(row);
    }
    return completed;
  }

  function spawnLineClearBurst(rows) {
    for (const row of rows) {
      const range = rowPlayableRange(row);
      for (let offset = 0; offset < range.count; offset += 1) {
        const col = range.start + offset;
        for (let i = 0; i < 2; i += 1) {
          addParticle({
            x: col + 0.5 + rand(-0.3, 0.3),
            y: row + 0.5 + rand(-0.28, 0.28),
            vx: rand(-4.2, 4.2),
            vy: rand(-3.4, 1.8),
            gravity: 3.2,
            drag: 0.962,
            life: rand(0.32, 0.8),
            size: rand(0.025, 0.075),
            color: pick(["#eafff9", "#64f7d0", "#ffd36e", "#8eeaff"]),
            shape: Math.random() > 0.55 ? "square" : "circle",
            alpha: 0.95,
          });
        }
      }
    }
  }

  function pushHeroOutOfFallenBlocks() {
    if (state !== "playing" || !heroCollidesAt(hero.x, hero.y)) return false;

    let targetY = null;
    for (let lift = 0.08; lift <= ROWS + 1; lift += 0.06) {
      const testY = hero.y - lift;
      if (testY < -0.5) break;
      if (!heroCollidesAt(hero.x, testY)) {
        targetY = testY;
        break;
      }
    }

    if (targetY === null) {
      for (const dx of [-1, 1, -2, 2]) {
        const testX = clamp(hero.x + dx, HERO.width / 2, COLS - HERO.width / 2);
        for (let lift = 0; lift <= ROWS; lift += 0.1) {
          const testY = hero.y - lift;
          if (testY < -0.5) break;
          if (!heroCollidesAt(testX, testY)) {
            hero.x = testX;
            targetY = testY;
            break;
          }
        }
        if (targetY !== null) break;
      }
    }

    if (targetY === null) return false;

    hero.y = targetY;
    hero.vy = 0;
    hero.grounded = false;
    hero.squash = Math.max(hero.squash, 0.2);
    spawnLandingDust(hero.x, hero.y, 10);
    for (let i = 0; i < 10; i += 1) {
      addParticle({
        x: hero.x + rand(-0.35, 0.35),
        y: hero.y - rand(0.1, 0.9),
        vx: rand(-2.2, 2.2),
        vy: rand(-3.8, 1),
        gravity: 3.5,
        drag: 0.95,
        life: rand(0.3, 0.65),
        size: rand(0.02, 0.06),
        color: pick(["#64f7d0", "#eafff9"]),
        shape: "circle",
        alpha: 0.85,
      });
    }
    return true;
  }

  function processCompletedRows(completedRows) {
    const resolvedRows = [];
    const clearedRows = [];
    const spikeRows = [];

    for (const row of completedRows) {
      let changed = false;
      let hadSpike = false;

      // One line-clear event damages sturdy cells by one layer. A row that is
      // entirely sturdy therefore stays full and needs a second clear event.
      for (let col = 0; col < COLS; col += 1) {
        if (!isPlayableCell(row, col)) continue;
        const block = grid[row][col];
        if (!block) continue;

        if (block.material === "stone") continue;
        if (block.material === "sturdy" && (block.durability ?? 2) > 1) {
          block.durability = (block.durability ?? 2) - 1;
          block.hitAt = gameTime;
          changed = true;
          continue;
        }

        if (block.material === "spike") hadSpike = true;
        grid[row][col] = null;
        changed = true;
      }

      if (!changed) continue;

      let remaining = 0;
      for (let col = 0; col < COLS; col += 1) {
        if (!isPlayableCell(row, col)) continue;
        const block = grid[row][col];
        if (!block) continue;
        remaining += 1;
        if (block.material === "stone") block.stoneFlashAt = gameTime;
      }

      resolvedRows.push(row);
      if (hadSpike) spikeRows.push(row);
      if (remaining === 0) clearedRows.push(row);
    }

    return { resolvedRows, clearedRows, spikeRows };
  }

  function resolveCompletedRows() {
    const completedRows = findCompletedRows();
    if (completedRows.length === 0) {
      return { rows: 0, gained: 0, cleared: 0, spikeRows: 0, spikeBonus: 0, remaining: false };
    }

    const { resolvedRows, clearedRows, spikeRows } = processCompletedRows(completedRows);
    if (resolvedRows.length === 0) {
      return { rows: 0, gained: 0, cleared: 0, spikeRows: 0, spikeBonus: 0, remaining: false };
    }

    const clearedSet = new Set(clearedRows);
    const nextGrid = createEmptyGrid();
    const dropTime = gameTime;
    let writeRow = ROWS - 1;
    let movedAnyBlock = false;

    for (let oldRow = ROWS - 1; oldRow >= 0; oldRow -= 1) {
      if (clearedSet.has(oldRow)) continue;
      const newRow = writeRow;
      for (let col = 0; col < COLS; col += 1) {
        const block = grid[oldRow][col];
        if (!block) continue;
        const drop = newRow - oldRow;
        const nextBlock = { ...block };
        if (drop > 0) {
          nextBlock.dropOffset = drop;
          nextBlock.dropAt = dropTime;
          movedAnyBlock = true;
        } else {
          delete nextBlock.dropOffset;
          delete nextBlock.dropAt;
        }
        nextGrid[newRow][col] = nextBlock;
      }
      writeRow -= 1;
    }
    grid = nextGrid;

    for (const row of resolvedRows) {
      rowClearEffects.push({
        row,
        partial: !clearedSet.has(row),
        start: gameTime,
        duration: ROW_CLEAR_EFFECT_TIME,
      });
    }
    spawnLineClearBurst(resolvedRows);

    const baseGain = resolvedRows.length;
    const spikeBefore = spikeRowsCleared;
    spikeRowsCleared += spikeRows.length;
    const spikeBonus =
      Math.floor(spikeRowsCleared / 2) - Math.floor(spikeBefore / 2);
    const totalGain = baseGain + spikeBonus;
    const missing = Math.max(0, MAX_STAMINA - stamina);
    const gained = Math.min(totalGain, missing);
    if (gained > 0) {
      setStamina(stamina + gained, { animate: true });
      audio.staminaGain();
    }
    audio.lineClear(resolvedRows.length);
    updateSpikeProgressUI();

    const impaired = resolvedRows.length - clearedRows.length;
    let gainLabel = gained > 0 ? `体力 +${gained}` : "体力已满";
    if (spikeBonus > 0) {
      gainLabel += ` · 尖刺奖励 +${spikeBonus}`;
    } else if (spikeRows.length > 0) {
      gainLabel += ` · 尖刺行 ${spikeRowsCleared % 2}/2`;
    }
    let toastText = `消除 ${resolvedRows.length} 行 · ${gainLabel}`;
    if (impaired > 0) toastText += " · 特殊方块残留";
    if (gained > 0 && gained < totalGain) toastText += "（上限 3）";
    showToast(toastText, "success", 2600);

    pushHeroOutOfFallenBlocks();
    updateAltitudeDisplay(computeAltitude());

    if (movedAnyBlock) {
      // A short, soft shake sells the drop without obscuring the clear flash.
      dom.canvasShell.classList.remove("is-shaking");
      void dom.canvasShell.offsetWidth;
      dom.canvasShell.classList.add("is-shaking");
      window.setTimeout(() => dom.canvasShell.classList.remove("is-shaking"), 280);
    }

    return {
      rows: resolvedRows.length,
      gained,
      cleared: clearedRows.length,
      spikeRows: spikeRows.length,
      spikeBonus,
      remaining: impaired > 0,
    };
  }

  function placeSelectedPiece() {
    if (!currentShape || state !== "playing" || paused || isDealing) return false;
    if (!ghost) return false;
    if (!ghost.valid) {
      audio.error();
      showToast(ghost.reason || "这里放不下", "error");
      shakeBoard(true);
      return false;
    }

    const shape = currentShape;
    const origin = { row: ghost.row, col: ghost.col };
    const option = selectedOption();
    const type = option.type;
    const material = option.material || "normal";
    const info = typeInfo(type);
    const materialData = materialInfo(material);
    const color = materialData.color || info.color;
    const now = gameTime;
    const cellPositions = [];

    for (const cell of shape.cells) {
      const row = origin.row + cell.row;
      const col = origin.col + cell.col;
      grid[row][col] = {
        type,
        material,
        color,
        durability: material === "sturdy" ? 2 : null,
        time: now,
      };
      cellPositions.push({ row, col });
    }

    placedCount += 1;
    isDealing = true;
    hideToast();
    ghost = null;
    currentShape = null;
    selectedIndex = -1;
    if (pointer.lastType !== "mouse") pointer.inside = false;
    audio.place();
    shakeBoard(false);
    spawnPlacementBurst(cellPositions, color);

    const clearResult = resolveCompletedRows();
    dealTimer = clearResult.rows > 0 ? 0.68 : 0.34;
    setDraftBusy(true);
    if (clearResult.rows > 0) {
      const gainedLabel = clearResult.gained > 0 ? `体力 +${clearResult.gained}` : "体力已满";
      let hint = `消除 ${clearResult.rows} 行 · ${gainedLabel}`;
      if (clearResult.spikeBonus > 0) hint += ` · 尖刺 +${clearResult.spikeBonus}`;
      else if (clearResult.remaining) hint += " · 方块残留";
      setDraftHint(hint);
    } else {
      setDraftHint("方块已固定 · 抽取中", true);
    }
    updateToolAvailability(false);

    const materialName = materialData.name || info.name;
    const placementText = `已放置 ${type} 形${materialName}方块。这是第 ${placedCount} 个方块。`;
    if (clearResult.rows > 0) {
      const gainText = clearResult.gained > 0 ? `恢复 ${clearResult.gained} 点体力。` : "体力已满。";
      announce(`${placementText}消除 ${clearResult.rows} 行，${gainText}`);
    } else {
      announce(placementText);
    }

    // The hero may be mid-air; do not pause physics while the next hand is dealt.
    return true;
  }

  function handleBoardPointerDown(event) {
    if (state !== "playing" || paused || isDealing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!currentShape) return;
    pointer.lastType = event.pointerType || "mouse";
    const cell = getCellUnderPointer(event.clientX, event.clientY);

    pointer.x = cell.x;
    pointer.y = cell.y;
    pointer.inside = true;
    updateGhostFromPointer();
    if (ghost) {
      placeSelectedPiece();
    }
  }

  function handleBoardPointerMove(event) {
    if (state !== "playing" || paused) return;
    if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const cell = getCellUnderPointer(event.clientX, event.clientY);
    pointer.x = cell.x;
    pointer.y = cell.y;
    pointer.inside = true;
    updateGhostFromPointer();
  }

  function handleBoardPointerLeave() {
    pointer.inside = false;
    ghost = null;
  }

  /* ---------------------------------------------------------------------- */
  /* Turn flow                                                              */
  /* ---------------------------------------------------------------------- */

  function dealNextRound() {
    isDealing = false;
    dealTimer = 0;
    turn += 1;
    currentOptions = drawOptionTypes();
    selectedIndex = 0;
    pieceRotation = 0;
    rebuildCurrentShape();
    buildDraftCards(true);
    updateTurnDisplay();
    updateToolAvailability(true);
    setDraftHint(defaultPlacementHint());
    audio.deal();
    updateGhostFromPointer();
    if (!hasPlaceableHand()) triggerDefeat();
  }

  function startNewRun(level = difficulty) {
    const nextDifficulty = clamp(
      Math.round(Number(level) || difficulty || 1),
      1,
      DIFFICULTIES.length
    );
    closeAllOverlaysForRun();
    difficulty = nextDifficulty;
    const config = difficultyInfo();
    applyBoardDimensionsForDifficulty();
    boardMask = config.pyramid ? createPyramidMask() : null;
    state = "playing";
    paused = false;
    elapsed = 0;
    turn = 1;
    placedCount = 0;
    previousOptions = [];
    lastSpecialTurn = -999;
    specialDryTurns = 0;
    spikeRowsCleared = 0;
    currentOptions = drawOptionTypes();
    selectedIndex = 0;
    pieceRotation = 0;
    isDealing = false;
    dealTimer = 0;
    winTriggered = false;
    escapeTime = 0;
    victoryShown = false;
    lastRunStats = null;
    milestoneShown = new Set();
    currentAltitude = -1;
    stamina = MAX_STAMINA;
    lastNoStaminaAt = -10;
    grid = createEmptyGrid();
    rowClearEffects = [];
    particles.length = 0;
    ghost = null;
    pointer.inside = false;
    resetHero();
    hero.spikeContact = false;
    rebuildCurrentShape();
    clearHeldInputs();
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    physicsAccumulator = 0;
    hideToast();
    dom.winFlash.classList.remove("is-active");
    dom.canvasShell.classList.remove("is-wrong", "is-shaking", "is-hurt");
    buildDraftCards(true);
    updateToolAvailability(true);
    updateLevelUI();
    updateHud(true);
    updateTurnDisplay(true);
    setDraftHint(defaultPlacementHint());
    updateAltitudeDisplay(0, true);
    if (!hasPlaceableHand()) {
      triggerDefeat();
      return;
    }
    showToast(
      `难度 ${difficulty} · ${config.name} · 第一块需贴底`,
      "success",
      3000
    );
    announce(
      `难度 ${difficulty}，${config.name}开始。第一块方块需要放在棋盘底部。`
    );
    audio.init();
    audio.select();
  }

  function closeAllOverlaysForRun() {
    overlayStack.slice().forEach((overlay) => {
      closeOverlay(overlay, { restoreFocus: false });
    });
    dom.app.inert = false;
    paused = false;
  }

  function returnToMenu() {
    state = "menu";
    paused = false;
    overlayStack.slice().forEach((overlay) => {
      closeOverlay(overlay, { restoreFocus: false });
    });
    boardMask = null;
    lastSpecialTurn = -999;
    specialDryTurns = 0;
    spikeRowsCleared = 0;
    COLS = BASE_BOARD_SIZE;
    ROWS = BASE_BOARD_SIZE;
    syncBoardSizeUI();
    if (dom.chamberName) dom.chamberName.textContent = "ASCENT CHAMBER";
    if (dom.missionCode) dom.missionCode.textContent = "MISSION 01";
    if (dom.canvas) dom.canvas.setAttribute("aria-label", "12乘12方格棋盘");
    grid = createEmptyGrid();
    rowClearEffects = [];
    particles.length = 0;
    ghost = null;
    currentOptions = [];
    selectedIndex = -1;
    currentShape = null;
    stamina = MAX_STAMINA;
    lastNoStaminaAt = -10;
    winTriggered = false;
    resetHero();
    hero.spikeContact = false;
    clearHeldInputs();
    hideToast();
    dom.pieceList.innerHTML = "";
    updateToolAvailability(false);
    setDraftHint(defaultPlacementHint(), true);
    currentAltitude = 0;
    updateAltitudeDisplay(0, true);
    updateStaminaUI(stamina, { animate: false });
    turn = 1;
    updateTurnDisplay(true);
    updateBestDisplay();
    openOverlay(dom.menuOverlay);
    announce("已回到首页。");
  }

  /* ---------------------------------------------------------------------- */
  /* Ending a run                                                           */
  /* ---------------------------------------------------------------------- */

  function triggerDefeat() {
    if (state !== "playing" || winTriggered) return;
    state = "lost";
    paused = false;
    isDealing = false;
    dealTimer = 0;
    currentShape = null;
    selectedIndex = -1;
    ghost = null;
    pointer.inside = false;
    clearHeldInputs();
    setDraftBusy(true);
    updateToolAvailability(false);
    hideToast();
    setDraftHint("三块都无处落脚 · 本局结束", true);
    dom.canvasShell.classList.remove("is-wrong", "is-shaking");
    void dom.canvasShell.offsetWidth;
    dom.canvasShell.classList.add("is-wrong", "is-shaking");
    window.setTimeout(() => {
      dom.canvasShell.classList.remove("is-wrong", "is-shaking");
    }, 420);
    audio.defeat();

    const stats = calculateRunStats();
    lastRunStats = stats;
    dom.defeatEyebrow.textContent = `LEVEL ${difficulty} · NO PLACE LEFT`;
    dom.defeatBlocks.textContent = String(stats.blocks);
    dom.defeatTime.textContent = stats.displayTime;
    dom.defeatLevel.textContent = `${difficulty} · ${difficultyInfo().name}`;
    overlayStack.slice().forEach((overlay) => {
      if (overlay !== dom.defeatOverlay) closeOverlay(overlay, { restoreFocus: false });
    });
    openOverlay(dom.defeatOverlay, null);
    announce(
      `没有可以放置方块的位置。本局结束，使用 ${stats.blocks} 个方块，用时 ${stats.displayTime}。`
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Winning and records                                                    */
  /* ---------------------------------------------------------------------- */

  function calculateRunStats() {
    return {
      blocks: placedCount,
      time: Math.max(1, elapsed),
      displayTime: formatTime(elapsed),
    };
  }

  function saveRunRecord(stats) {
    const previous = bestRecord;
    const isNew = !previous ||
      stats.blocks < previous.blocks ||
      (stats.blocks === previous.blocks && stats.time < previous.time);

    if (isNew) {
      bestRecord = {
        blocks: stats.blocks,
        time: Math.round(stats.time * 10) / 10,
        date: new Date().toISOString(),
      };
      writeStorage(STORAGE_BEST, bestRecord);
      updateBestDisplay();
    }
    return { isNew, previous };
  }

  function triggerWin() {
    if (winTriggered || state !== "playing") return;
    winTriggered = true;
    state = "escaping";
    paused = false;
    escapeTime = 0;
    victoryShown = false;
    currentShape = null;
    selectedIndex = -1;
    ghost = null;
    pointer.inside = false;
    clearHeldInputs();
    setDraftBusy(true);
    updateToolAvailability(false);
    hideToast();
    setDraftHint("你跃出了方格", true);
    updateAltitudeDisplay(ROWS, true);
    dom.winFlash.classList.remove("is-active");
    void dom.winFlash.offsetWidth;
    dom.winFlash.classList.add("is-active");
    audio.win();
    lastRunStats = calculateRunStats();
    const record = saveRunRecord(lastRunStats);
    lastRunStats.previousBest = record.previous;
    lastRunStats.isNewRecord = record.isNew;
    spawnVictoryBurst(hero.x, Math.max(1.4, hero.y - 0.2));
    announce(`跃出成功！用了 ${lastRunStats.blocks} 个方块，用时 ${lastRunStats.displayTime}。`);
  }

  function updateEscaping(dt) {
    escapeTime += dt;
    hero.animTime += dt;
    hero.y -= (3.2 + escapeTime * 7.8) * dt;
    hero.x += Math.sin(escapeTime * 14) * 0.07 * dt;
    hero.vy = -6;
    hero.squash *= Math.exp(-dt * 10);

    if (Math.random() < dt * 28) {
      particles.push({
        x: hero.x + rand(-0.3, 0.3),
        y: hero.y + rand(0.1, 0.9),
        vx: rand(-1.4, 1.4),
        vy: rand(-1.4, 1.8),
        gravity: 1.2,
        drag: 0.96,
        life: rand(0.35, 0.9),
        maxLife: 0.9,
        size: rand(0.03, 0.085),
        color: pick(["#64f7d0", "#ffd36e", "#ff82b8", "#7ee7ff", "#ffffff"]),
        shape: Math.random() > 0.45 ? "square" : "circle",
        alpha: 0.9,
      });
    }

    if (!victoryShown && escapeTime > 1.28) {
      showVictory();
    }
  }

  function showVictory() {
    if (victoryShown) return;
    victoryShown = true;
    state = "won";
    overlayStack.slice().forEach((overlay) => {
      if (overlay !== dom.victoryOverlay) closeOverlay(overlay, { restoreFocus: false });
    });
    const stats = lastRunStats || calculateRunStats();
    dom.resultBlocks.textContent = String(stats.blocks);
    dom.resultTime.textContent = stats.displayTime;

    if (dom.victoryEyebrow) {
      dom.victoryEyebrow.textContent = `LEVEL ${difficulty} · ESCAPE COMPLETE`;
    }

    if (stats.isNewRecord) {
      dom.recordBanner.textContent = "新纪录！最佳成绩已保存";
      dom.recordBanner.classList.remove("is-muted");
    } else if (stats.previousBest) {
      dom.recordBanner.textContent = `最佳记录：${stats.previousBest.blocks} 块 · ${formatTime(stats.previousBest.time)}`;
      dom.recordBanner.classList.add("is-muted");
    } else {
      dom.recordBanner.textContent = "星图已留下你的轨迹";
      dom.recordBanner.classList.add("is-muted");
    }

    buildConfetti();
    openOverlay(dom.victoryOverlay, null);
    updateBestDisplay();
    announce(`你跃出了方格。使用 ${stats.blocks} 个方块，用时 ${stats.displayTime}。`);
  }

  function buildConfetti() {
    dom.confetti.innerHTML = "";
    if (reducedMotion) return;
    const colors = ["#64f7d0", "#ffd36e", "#ff82b8", "#5edbff", "#b59bff", "#ffffff"];
    const count = window.innerWidth < 600 ? 30 : 48;
    for (let i = 0; i < count; i += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      const size = rand(5, 10);
      piece.style.left = `${rand(2, 98)}%`;
      piece.style.width = `${size}px`;
      piece.style.height = `${rand(size * 1.2, size * 2.3)}px`;
      piece.style.background = pick(colors);
      piece.style.borderRadius = Math.random() > 0.5 ? "999px" : "2px";
      piece.style.setProperty("--delay", `${rand(0, 0.8).toFixed(2)}s`);
      piece.style.setProperty("--duration", `${rand(2.8, 4.5).toFixed(2)}s`);
      piece.style.setProperty("--drift", `${rand(-120, 120).toFixed(0)}px`);
      piece.style.setProperty("--spin", `${rand(220, 860).toFixed(0)}deg`);
      piece.style.opacity = "0";
      dom.confetti.appendChild(piece);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Particles                                                              */
  /* ---------------------------------------------------------------------- */

  function addParticle(particle) {
    particles.push({
      gravity: 0,
      drag: 1,
      alpha: 1,
      shape: "circle",
      ...particle,
      maxLife: particle.maxLife || particle.life,
    });
    if (particles.length > 320) {
      particles.splice(0, particles.length - 320);
    }
  }

  function spawnPlacementBurst(cells, color) {
    cells.forEach((cell) => {
      const cx = cell.col + 0.5;
      const cy = cell.row + 0.5;
      for (let i = 0; i < 5; i += 1) {
        addParticle({
          x: cx + rand(-0.25, 0.25),
          y: cy + rand(-0.25, 0.25),
          vx: rand(-2.4, 2.4),
          vy: rand(-3.2, 0.6),
          gravity: 5.5,
          drag: 0.965,
          life: rand(0.28, 0.65),
          size: rand(0.025, 0.055),
          color: Math.random() > 0.35 ? color : "#fff4d7",
          shape: Math.random() > 0.5 ? "square" : "circle",
          alpha: 0.9,
        });
      }
    });
    addParticle({
      x: cells.reduce((sum, cell) => sum + cell.col + 0.5, 0) / cells.length,
      y: cells.reduce((sum, cell) => sum + cell.row + 0.5, 0) / cells.length,
      vx: 0,
      vy: 0,
      life: 0.32,
      size: 0.38,
      color,
      shape: "ring",
      alpha: 0.45,
    });
  }

  function spawnJumpDust(x, y) {
    for (let i = 0; i < 7; i += 1) {
      addParticle({
        x: x + rand(-0.3, 0.3),
        y: y - 0.02,
        vx: rand(-2.0, 2.0),
        vy: rand(-0.4, -1.9),
        gravity: 5,
        drag: 0.94,
        life: rand(0.2, 0.45),
        size: rand(0.02, 0.05),
        color:Math.random() > 0.4 ? "#caeeff" : "#64f7d0",
        shape: "circle",
        alpha: 0.75,
      });
    }
  }

  function spawnLandingDust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      addParticle({
        x: x + rand(-0.3, 0.3),
        y: y - 0.02,
        vx: rand(-1.7, 1.7),
        vy: rand(-0.5, -1.8),
        gravity: 4.5,
        drag: 0.93,
        life: rand(0.22, 0.5),
        size: rand(0.018, 0.05),
        color: Math.random() > 0.5 ? "#dfeeff" : "#8be9e2",
        shape: "circle",
        alpha: 0.65,
      });
    }
  }

  function spawnVictoryBurst(x, y) {
    for (let i = 0; i < 52; i += 1) {
      addParticle({
        x: x + rand(-0.7, 0.7),
        y: y + rand(-0.7, 0.8),
        vx: rand(-5.5, 5.5),
        vy: rand(-7.5, 2.5),
        gravity: 4.5,
        drag: 0.985,
        life: rand(0.5, 1.35),
        size: rand(0.025, 0.08),
        color: pick(["#64f7d0", "#ffd36e", "#ff82b8", "#77e7ff", "#ffffff", "#b59bff"]),
        shape: Math.random() > 0.55 ? "square" : "circle",
        alpha: 0.95,
      });
    }
    addParticle({
      x,
      y: 0.4,
      vx: 0,
      vy: 0,
      life: 0.65,
      size: 0.9,
      color: "#a7ffe7",
      shape: "ring",
      alpha: 0.35,
    });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (particle.shape !== "ring") {
        particle.vy += particle.gravity * dt;
        particle.vx *= Math.pow(particle.drag, dt * 60);
        particle.vy *= Math.pow(particle.drag, dt * 60);
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
      } else {
        particle.size += dt * 2.4;
      }
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Game loop                                                              */
  /* ---------------------------------------------------------------------- */

  function updatePlaying(dt) {
    if (isDealing) {
      dealTimer -= dt;
      if (dealTimer <= 0 && state === "playing") {
        dealNextRound();
      }
    }

    if (state !== "playing" || paused) return;

    physicsAccumulator = Math.min(physicsAccumulator + dt, FIXED_STEP * 8);
    let steps = 0;
    while (physicsAccumulator >= FIXED_STEP && steps < 8 && state === "playing") {
      updateHeroPhysics(FIXED_STEP);
      physicsAccumulator -= FIXED_STEP;
      steps += 1;
    }

    if (state !== "playing") return;

    updateHeroVisuals(dt);
    updateParticles(dt);
    updateAltitudeDisplay(computeAltitude());
  }

  function frame(now) {
    window.requestAnimationFrame(frame);
    const rawDelta = lastFrameTime === 0 ? 1 / 60 : (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = clamp(rawDelta, 0, 0.05);
    gameTime += dt;

    if (state === "playing" && !paused) {
      elapsed += dt;
      updatePlaying(dt);
    } else if (state === "escaping") {
      updateEscaping(dt);
      updateParticles(dt);
    } else if (state === "menu") {
      hero.animTime += dt;
      updateParticles(dt);
    }

    render();
  }

  /* ---------------------------------------------------------------------- */
  /* Canvas sizing and drawing helpers                                      */
  /* ---------------------------------------------------------------------- */

  function resizeCanvas() {
    const rect = dom.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
    if (
      dom.canvas.width !== Math.round(width * dpr) ||
      dom.canvas.height !== Math.round(height * dpr)
    ) {
      dom.canvas.width = Math.round(width * dpr);
      dom.canvas.height = Math.round(height * dpr);
    }
    view.width = width;
    view.height = height;
    view.dpr = dpr;
    view.cell = Math.min(width, height) / COLS;
    view.ox = (width - view.cell * COLS) / 2;
    view.oy = (height - view.cell * ROWS) / 2;
  }

  function screenX(x) {
    return view.ox + x * view.cell;
  }

  function screenY(y) {
    return view.oy + y * view.cell;
  }

  function roundRectPath(context, x, y, width, height, radius) {
    const r = Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function drawBoardBackground() {
    const { width: w, height: h, ox, oy, cell } = view;
    ctx.save();
    const background = ctx.createLinearGradient(0, 0, w, h);
    background.addColorStop(0, "#0a1224");
    background.addColorStop(0.52, "#080d1a");
    background.addColorStop(1, "#050912");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);

    const topGlow = ctx.createRadialGradient(w * 0.5, oy + cell * 0.5, 0, w * 0.5, oy + cell * 0.5, h * 0.82);
    topGlow.addColorStop(0, "rgba(67, 226, 215, 0.12)");
    topGlow.addColorStop(0.36, "rgba(48, 146, 183, 0.055)");
    topGlow.addColorStop(1, "rgba(10, 16, 30, 0)");
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, w, h);

    const bottomGlow = ctx.createRadialGradient(w * 0.5, h + cell * 1.2, 0, w * 0.5, h + cell * 1.2, cell * 6);
    bottomGlow.addColorStop(0, "rgba(60, 152, 184, 0.12)");
    bottomGlow.addColorStop(1, "rgba(5, 9, 18, 0)");
    ctx.fillStyle = bottomGlow;
    ctx.fillRect(0, h * 0.45, w, h * 0.55);

    ambientStars.forEach((star) => {
      const alpha = 0.12 + (Math.sin(gameTime * star.speed + star.phase) + 1) * 0.08;
      ctx.fillStyle = `rgba(198, 234, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(star.x * w, star.y * h, star.size * Math.max(0.7, view.cell / 54), 0, TAU);
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(160, 205, 255, 0.04)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.05, oy + cell * 0.55);
    ctx.lineTo(w * 0.22, oy + cell * 0.55);
    ctx.moveTo(w * 0.78, oy + cell * 0.55);
    ctx.lineTo(w * 0.95, oy + cell * 0.55);
    ctx.stroke();

    ctx.restore();
  }

  function drawGrid() {
    const { ox, oy, cell } = view;
    ctx.save();

    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        if (!isPlayableCell(row, col)) continue;
        if (boardMask) {
          ctx.fillStyle = "rgba(70, 123, 152, 0.032)";
          ctx.fillRect(ox + col * cell, oy + row * cell, cell, cell);
        }
        if ((row + col) % 2 === 0) {
          ctx.fillStyle = boardMask
            ? "rgba(183, 221, 255, 0.03)"
            : "rgba(183, 221, 255, 0.018)";
          ctx.fillRect(ox + col * cell, oy + row * cell, cell, cell);
        }
      }
    }

    ctx.strokeStyle = boardMask
      ? "rgba(158, 198, 255, 0.105)"
      : "rgba(158, 198, 255, 0.075)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let col = 0; col <= COLS; col += 1) {
      const x = Math.round(ox + col * cell) + 0.5;
      ctx.moveTo(x, oy);
      ctx.lineTo(x, oy + ROWS * cell);
    }
    for (let row = 0; row <= ROWS; row += 1) {
      const y = Math.round(oy + row * cell) + 0.5;
      ctx.moveTo(ox, y);
      ctx.lineTo(ox + COLS * cell, y);
    }
    ctx.stroke();

    ctx.strokeStyle = boardMask
      ? "rgba(162, 221, 255, 0.12)"
      : "rgba(162, 221, 255, 0.085)";
    ctx.beginPath();
    for (let col = 0; col <= COLS; col += 3) {
      const x = Math.round(ox + col * cell) + 0.5;
      ctx.moveTo(x, oy);
      ctx.lineTo(x, oy + ROWS * cell);
    }
    for (let row = 0; row <= ROWS; row += 3) {
      const y = Math.round(oy + row * cell) + 0.5;
      ctx.moveTo(ox, y);
      ctx.lineTo(ox + COLS * cell, y);
    }
    ctx.stroke();

    if (boardMask) {
      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
          if (isPlayableCell(row, col)) continue;
          const x = ox + col * cell;
          const y = oy + row * cell;
          const voidGradient = ctx.createLinearGradient(x, y, x + cell, y + cell);
          voidGradient.addColorStop(0, "rgba(5, 9, 17, 0.9)");
          voidGradient.addColorStop(1, "rgba(2, 5, 11, 0.95)");
          ctx.fillStyle = voidGradient;
          ctx.fillRect(x, y, cell, cell);

          ctx.strokeStyle = "rgba(133, 173, 206, 0.07)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(x + cell * 0.14, y + cell * 0.82);
          ctx.lineTo(x + cell * 0.82, y + cell * 0.14);
          ctx.stroke();
        }
      }

      ctx.strokeStyle = "rgba(100, 247, 208, 0.34)";
      ctx.lineWidth = Math.max(1.2, cell * 0.035);
      ctx.shadowColor = "rgba(100, 247, 208, 0.32)";
      ctx.shadowBlur = cell * 0.18;
      ctx.beginPath();
      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
          if (isPlayableCell(row, col)) continue;
          const x = ox + col * cell;
          const y = oy + row * cell;
          if (isPlayableCell(row - 1, col)) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + cell, y);
          }
          if (isPlayableCell(row + 1, col)) {
            ctx.moveTo(x, y + cell);
            ctx.lineTo(x + cell, y + cell);
          }
          if (isPlayableCell(row, col - 1)) {
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + cell);
          }
          if (isPlayableCell(row, col + 1)) {
            ctx.moveTo(x + cell, y);
            ctx.lineTo(x + cell, y + cell);
          }
        }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.strokeStyle = "rgba(197, 235, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, cell * COLS - 1, cell * ROWS - 1);
    ctx.restore();
  }

  function drawExitZone() {
    const { oy, cell } = view;
    const range = rowPlayableRange(0);
    if (range.count === 0) return;
    const zoneX = screenX(range.start);
    const zoneWidth = range.count * cell;
    const zoneHeight = cell * 1.1;
    ctx.save();

    ctx.beginPath();
    ctx.rect(zoneX, oy, zoneWidth, zoneHeight);
    ctx.clip();
    const gradient = ctx.createLinearGradient(0, oy, 0, oy + zoneHeight);
    gradient.addColorStop(0, "rgba(100, 247, 208, 0.145)");
    gradient.addColorStop(0.48, "rgba(94, 219, 255, 0.04)");
    gradient.addColorStop(1, "rgba(94, 219, 255, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(zoneX, oy, zoneWidth, zoneHeight);

    const beamOffset = ((gameTime * 0.055) % 1) * cell * 1.4;
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = "#b6fff0";
    ctx.lineWidth = 1;
    for (let x = zoneX - cell; x < zoneX + zoneWidth + cell; x += cell * 2.2) {
      ctx.beginPath();
      ctx.moveTo(x + beamOffset, oy + zoneHeight);
      ctx.lineTo(x + beamOffset + cell * 0.55, oy);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(gameTime * 2.3) * 0.08;
    ctx.strokeStyle = "#97ffe8";
    ctx.lineWidth = Math.max(1, cell * 0.026);
    ctx.lineCap = "round";
    const marks = range.count >= 8 ? 3 : 1;
    for (let i = 0; i < marks; i += 1) {
      const cx = marks === 1
        ? zoneX + zoneWidth / 2
        : zoneX + zoneWidth * (0.28 + i * 0.22);
      const cy = oy + cell * 0.72;
      const s = cell * 0.11;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx, cy - s * 0.75);
      ctx.lineTo(cx + s, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlacementGuide() {
    if (state !== "playing" || placedCount > 0) return;
    const { ox, oy, cell } = view;
    const rowTop = oy + (ROWS - 1) * cell;
    ctx.save();
    ctx.fillStyle = "rgba(100, 247, 208, 0.035)";
    ctx.fillRect(ox, rowTop, COLS * cell, cell);
    ctx.strokeStyle = `rgba(100, 247, 208, ${(0.2 + Math.sin(gameTime * 2.4) * 0.06).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.setLineDash([cell * 0.2, cell * 0.14]);
    ctx.beginPath();
    ctx.moveTo(ox + cell * 0.16, rowTop + 0.5);
    ctx.lineTo(ox + COLS * cell - cell * 0.16, rowTop + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawStartPad() {
    const { cell } = view;
    const centerX = COLS / 2;
    const padLeft = centerX - 1.75;
    const padWidth = 3.5;
    const y = screenY(ROWS) - Math.max(1, cell * 0.018);
    ctx.save();
    const gradient = ctx.createLinearGradient(
      screenX(padLeft + 0.05),
      0,
      screenX(padLeft + padWidth - 0.05),
      0
    );
    gradient.addColorStop(0, "rgba(100, 247, 208, 0)");
    gradient.addColorStop(0.25, "rgba(100, 247, 208, 0.5)");
    gradient.addColorStop(0.5, "rgba(255, 255, 255, 0.74)");
    gradient.addColorStop(0.75, "rgba(100, 247, 208, 0.5)");
    gradient.addColorStop(1, "rgba(100, 247, 208, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(screenX(padLeft), y - cell * 0.045, cell * padWidth, Math.max(1.5, cell * 0.045));
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#64f7d0";
    ctx.font = `500 ${Math.max(6, cell * 0.12)}px "Bahnschrift", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("S T A R T", screenX(centerX), y - cell * 0.18);
    ctx.restore();
  }

  function drawMaterialOverlay(block, size, radius) {
    const material = block.material;
    if (!material || material === "normal") return;
    const flash = block.hitAt && gameTime - block.hitAt < 0.4
      ? 1 - (gameTime - block.hitAt) / 0.4
      : 0;
    const stoneFlash = block.stoneFlashAt && gameTime - block.stoneFlashAt < 0.45
      ? 1 - (gameTime - block.stoneFlashAt) / 0.45
      : 0;

    ctx.save();

    if (material === "sturdy") {
      const durability = block.durability ?? 2;
      const sheen = ctx.createLinearGradient(0, 0, size, size);
      sheen.addColorStop(0, "rgba(255, 255, 255, 0.2)");
      sheen.addColorStop(0.42, "rgba(255, 255, 255, 0.03)");
      sheen.addColorStop(1, "rgba(20, 43, 68, 0.14)");
      ctx.fillStyle = sheen;
      roundRectPath(ctx, size * 0.04, size * 0.04, size * 0.92, size * 0.92, radius);
      ctx.fill();

      ctx.strokeStyle = "rgba(241, 250, 255, 0.72)";
      ctx.lineWidth = Math.max(1, size * 0.035);
      roundRectPath(ctx, size * 0.13, size * 0.13, size * 0.74, size * 0.74, radius * 0.55);
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
      const rivet = Math.max(0.8, size * 0.055);
      [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(size * x, size * y, rivet, 0, TAU);
        ctx.fill();
      });

      ctx.strokeStyle = "rgba(24, 49, 78, 0.55)";
      ctx.lineWidth = Math.max(0.8, size * 0.032);
      ctx.beginPath();
      ctx.moveTo(size * 0.14, size * 0.62);
      ctx.lineTo(size * 0.82, size * 0.38);
      ctx.stroke();

      if (durability > 1) {
        ctx.fillStyle = "rgba(12, 34, 60, 0.62)";
        ctx.font = `800 ${Math.max(8, size * 0.42)}px "Bahnschrift", "DIN Alternate", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("2", size * 0.5, size * 0.55);
      } else {
        ctx.strokeStyle = "rgba(12, 24, 38, 0.9)";
        ctx.lineWidth = Math.max(1.1, size * 0.052);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(size * 0.32, size * 0.08);
        ctx.lineTo(size * 0.49, size * 0.4);
        ctx.lineTo(size * 0.38, size * 0.57);
        ctx.lineTo(size * 0.53, size * 0.94);
        ctx.moveTo(size * 0.65, size * 0.12);
        ctx.lineTo(size * 0.56, size * 0.43);
        ctx.lineTo(size * 0.73, size * 0.7);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 157, 168, 0.55)";
        ctx.lineWidth = Math.max(0.8, size * 0.025);
        ctx.beginPath();
        ctx.moveTo(size * 0.3, size * 0.1);
        ctx.lineTo(size * 0.47, size * 0.41);
        ctx.lineTo(size * 0.36, size * 0.58);
        ctx.stroke();
      }
    } else if (material === "stone") {
      ctx.fillStyle = "rgba(21, 28, 33, 0.2)";
      roundRectPath(ctx, 0, 0, size, size, radius);
      ctx.fill();

      ctx.fillStyle = "rgba(27, 35, 41, 0.55)";
      ctx.beginPath();
      ctx.moveTo(size * 0.14, size * 0.28);
      ctx.lineTo(size * 0.37, size * 0.13);
      ctx.lineTo(size * 0.67, size * 0.2);
      ctx.lineTo(size * 0.86, size * 0.46);
      ctx.lineTo(size * 0.69, size * 0.78);
      ctx.lineTo(size * 0.37, size * 0.85);
      ctx.lineTo(size * 0.14, size * 0.61);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(238, 244, 247, 0.27)";
      ctx.lineWidth = Math.max(0.7, size * 0.025);
      ctx.beginPath();
      ctx.moveTo(size * 0.18, size * 0.3);
      ctx.lineTo(size * 0.37, size * 0.2);
      ctx.lineTo(size * 0.6, size * 0.25);
      ctx.stroke();

      ctx.strokeStyle = "rgba(16, 22, 27, 0.8)";
      ctx.lineWidth = Math.max(1, size * 0.045);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(size * 0.48, size * 0.16);
      ctx.lineTo(size * 0.43, size * 0.39);
      ctx.lineTo(size * 0.58, size * 0.53);
      ctx.lineTo(size * 0.45, size * 0.82);
      ctx.stroke();

      ctx.fillStyle = "rgba(225, 232, 234, 0.18)";
      ctx.beginPath();
      ctx.arc(size * 0.7, size * 0.3, Math.max(0.5, size * 0.05), 0, TAU);
      ctx.arc(size * 0.29, size * 0.62, Math.max(0.4, size * 0.04), 0, TAU);
      ctx.fill();
    } else if (material === "spike") {
      const spikes = [
        [0.04, 0.72, 0.24, 0.14, 0.44, 0.72],
        [0.29, 0.75, 0.5, 0.06, 0.71, 0.75],
        [0.56, 0.72, 0.76, 0.14, 0.96, 0.72],
      ];
      ctx.fillStyle = "rgba(255, 245, 244, 0.96)";
      ctx.lineWidth = Math.max(0.8, size * 0.03);
      spikes.forEach(([x1, y1, x2, y2, x3, y3]) => {
        ctx.strokeStyle = "rgba(47, 10, 23, 0.78)";
        ctx.beginPath();
        ctx.moveTo(size * x1, size * y1);
        ctx.lineTo(size * x2, size * y2);
        ctx.lineTo(size * x3, size * y3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.save();
        ctx.strokeStyle = "rgba(255, 120, 136, 0.65)";
        ctx.lineWidth = Math.max(0.6, size * 0.018);
        ctx.beginPath();
        ctx.moveTo(size * x1, size * y1);
        ctx.lineTo(size * x2, size * y2);
        ctx.stroke();
        ctx.restore();
      });

      ctx.strokeStyle = "rgba(53, 8, 22, 0.55)";
      ctx.lineWidth = Math.max(0.8, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(size * 0.12, size * 0.86);
      ctx.lineTo(size * 0.5, size * 0.7);
      ctx.lineTo(size * 0.88, size * 0.86);
      ctx.stroke();
    }

    if (flash > 0) {
      ctx.globalAlpha = flash * 0.3;
      ctx.fillStyle = "#ffffff";
      roundRectPath(ctx, 0, 0, size, size, radius);
      ctx.fill();
    }

    if (stoneFlash > 0) {
      ctx.globalAlpha = stoneFlash * 0.35;
      ctx.strokeStyle = "#fff0d2";
      ctx.lineWidth = Math.max(1, size * 0.05);
      roundRectPath(ctx, -size * 0.015, -size * 0.015, size * 1.03, size * 1.03, radius + 1);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBlocks() {
    const { cell } = view;
    const inset = cell * 0.045;
    const radius = Math.max(2, cell * 0.13);

    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const block = grid[row][col];
        if (!block) continue;
        let drawRow = row;
        if (block.dropOffset && Number.isFinite(block.dropAt)) {
          const dropAge = gameTime - block.dropAt;
          if (dropAge < BLOCK_DROP_TIME) {
            const progress = clamp(dropAge / BLOCK_DROP_TIME, 0, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            drawRow = row - block.dropOffset * (1 - eased);
          }
        }
        const x = screenX(col) + inset;
        const y = screenY(drawRow) + inset;
        const size = cell - inset * 2;
        const age = gameTime - block.time;
        let scale = 1;
        if (age < 0.28) {
          scale = 0.76 + 0.24 * Math.min(1, age / 0.2);
        }

        ctx.save();
        ctx.translate(x + size / 2, y + size / 2);
        ctx.scale(scale, scale);
        ctx.translate(-size / 2, -size / 2);

        const gradient = ctx.createLinearGradient(0, 0, size, size);
        gradient.addColorStop(0, shadeHex(block.color, 0.24));
        gradient.addColorStop(0.46, block.color);
        gradient.addColorStop(1, shadeHex(block.color, -0.22));
        ctx.fillStyle = gradient;
        roundRectPath(ctx, 0, 0, size, size, radius);
        ctx.fill();

        ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
        ctx.lineWidth = Math.max(0.8, cell * 0.014);
        ctx.stroke();

        ctx.strokeStyle = hexToRgba(block.color, 0.32);
        ctx.lineWidth = Math.max(1, cell * 0.03);
        roundRectPath(ctx, -inset * 0.36, -inset * 0.36, size + inset * 0.72, size + inset * 0.72, radius + inset * 0.35);
        ctx.stroke();

        const gloss = ctx.createLinearGradient(0, 0, 0, size * 0.5);
        gloss.addColorStop(0, "rgba(255, 255, 255, 0.26)");
        gloss.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = gloss;
        roundRectPath(ctx, inset * 0.6, inset * 0.55, size - inset * 1.2, size * 0.42, radius * 0.65);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
        ctx.beginPath();
        ctx.arc(size * 0.25, size * 0.23, Math.max(0.7, cell * 0.018), 0, TAU);
        ctx.fill();

        drawMaterialOverlay(block, size, radius);

        if (age < 0.22) {
          ctx.globalAlpha = (1 - age / 0.22) * 0.32;
          ctx.fillStyle = "#ffffff";
          roundRectPath(ctx, 0, 0, size, size, radius);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  function drawRowClearEffects() {
    if (rowClearEffects.length === 0) return;
    rowClearEffects = rowClearEffects.filter((effect) => gameTime - effect.start < effect.duration);
    if (rowClearEffects.length === 0) return;

    const { cell } = view;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const effect of rowClearEffects) {
      const range = rowPlayableRange(effect.row);
      if (range.count === 0) continue;
      const startX = screenX(range.start);
      const width = range.count * cell;
      const progress = clamp((gameTime - effect.start) / effect.duration, 0, 1);
      const fade = Math.pow(1 - progress, 1.7);
      const y = screenY(effect.row + 0.5);
      const bandHeight = cell * (0.14 + progress * 0.62);
      const gradient = ctx.createLinearGradient(startX, 0, startX + width, 0);
      gradient.addColorStop(0, "rgba(100, 247, 208, 0)");
      gradient.addColorStop(0.18, `rgba(100, 247, 208, ${(0.55 * fade).toFixed(3)})`);
      gradient.addColorStop(0.48, `rgba(255, 255, 255, ${(0.88 * fade).toFixed(3)})`);
      gradient.addColorStop(0.75, `rgba(255, 211, 110, ${(0.42 * fade).toFixed(3)})`);
      gradient.addColorStop(1, "rgba(100, 247, 208, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(startX, y - bandHeight / 2, width, bandHeight);

      ctx.strokeStyle = `rgba(235, 255, 250, ${(0.68 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, cell * 0.028);
      ctx.beginPath();
      ctx.moveTo(startX + cell * 0.1, y);
      ctx.lineTo(startX + width - cell * 0.1, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGhost() {
    if (!ghost || state !== "playing" || paused) return;
    const { cell } = view;
    const color = ghost.valid ? selectedColor() : "#ff6d9f";
    const inset = cell * 0.08;
    ctx.save();
    ctx.setLineDash([cell * 0.16, cell * 0.11]);
    ctx.lineWidth = Math.max(1.2, cell * 0.035);
    ctx.strokeStyle = hexToRgba(color, 0.92);
    ctx.fillStyle = hexToRgba(color, ghost.valid ? 0.14 : 0.1);
    for (const shapeCell of ghost.shape.cells) {
      const row = ghost.row + shapeCell.row;
      const col = ghost.col + shapeCell.col;
      const x = screenX(col) + inset;
      const y = screenY(row) + inset;
      const size = cell - inset * 2;
      roundRectPath(ctx, x, y, size, size, Math.max(2, cell * 0.12));
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (ghost.valid && ghost.support) {
      const pulse = 0.72 + (Math.sin(gameTime * 5.2) + 1) * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(218, 255, 246, ${pulse.toFixed(3)})`;
      ctx.shadowColor = "#64f7d0";
      ctx.shadowBlur = cell * 0.28;

      for (const anchor of ghost.support.anchors) {
        ctx.beginPath();
        ctx.arc(screenX(anchor.x), screenY(anchor.y), Math.max(1.1, cell * 0.042), 0, TAU);
        ctx.fill();
      }

      if (ghost.support.touchesBottom) {
        for (const shapeCell of ghost.shape.cells) {
          const row = ghost.row + shapeCell.row;
          if (row !== ROWS - 1) continue;
          const col = ghost.col + shapeCell.col;
          const width = cell * 0.62;
          const height = Math.max(1.2, cell * 0.028);
          ctx.fillRect(screenX(col) + (cell - width) / 2, screenY(ROWS) - height * 2.2, width, height);
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = hexToRgba(color, 0.65);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.9;
    const centerX = screenX(ghost.col + ghost.shape.width / 2);
    const centerY = screenY(ghost.row + ghost.shape.height / 2);
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * 0.08, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawHeroShadow() {
    if (state === "escaping") return;
    const below = findSurfaceBelow();
    const distance = below - hero.y;
    if (distance > 4.5) return;
    const alpha = clamp(0.22 * (1 - distance / 4.5), 0, 0.22);
    const width = view.cell * (0.48 - distance * 0.035);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.ellipse(screenX(hero.x), screenY(below) - view.cell * 0.035, Math.max(4, width), Math.max(1.5, view.cell * 0.085), 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function findSurfaceBelow() {
    const startRow = Math.max(0, Math.floor(hero.y));
    const minCol = Math.floor(clamp(hero.x - HERO.width / 2, 0, COLS - 0.001));
    const maxCol = Math.floor(clamp(hero.x + HERO.width / 2 - 0.001, 0, COLS - 0.001));
    for (let row = startRow; row < ROWS; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        if (grid[row][col]) return row;
      }
    }
    return ROWS;
  }

  function drawHero() {
    const cell = view.cell;
    const u = cell;
    const cx = screenX(hero.x);
    let feetY = screenY(hero.y);
    const activeRun = state === "playing" && !paused;
    const running = hero.grounded && Math.abs(hero.vx) > 0.35;
    const idleBob = hero.grounded && Math.abs(hero.vx) < 0.2
      ? Math.sin(hero.animTime * 3.1) * u * 0.012
      : 0;
    if (!paused) feetY += idleBob;

    let scaleX = 1;
    let scaleY = 1;
    if (!hero.grounded || state === "escaping") {
      const stretch = clamp(Math.abs(hero.vy) * 0.006, 0, 0.07);
      scaleY = 1 + stretch;
      scaleX = 1 - stretch * 0.55;
    }
    const squash = hero.squash;
    if (squash > 0) {
      scaleY *= 1 - squash * 0.55;
      scaleX *= 1 + squash * 0.38;
    } else if (squash < 0) {
      scaleY *= 1 + Math.abs(squash) * 0.4;
      scaleX *= 1 - Math.abs(squash) * 0.25;
    }

    const lean = clamp(hero.vx * 0.013, -0.1, 0.1);
    const hop = running ? Math.abs(Math.sin(hero.animTime * 11.5)) * u * 0.018 : 0;
    const blink = hero.blink > 0;

    ctx.save();
    ctx.translate(cx, feetY - hop);
    if (state === "escaping") {
      ctx.globalAlpha = 1 - clamp((escapeTime - 0.8) / 0.55, 0, 1);
      ctx.translate(0, -Math.sin(escapeTime * 8) * u * 0.03);
    }
    ctx.rotate(lean + (state === "escaping" ? Math.sin(escapeTime * 9) * 0.06 : 0));
    ctx.scale(hero.facing, 1);
    ctx.scale(scaleX, scaleY);

    // Jetpack glow and flame.
    if (!hero.grounded && state !== "menu") {
      const flame = 0.8 + Math.sin(hero.animTime * 26) * 0.15;
      const flameGradient = ctx.createLinearGradient(-u * 0.24, -u * 0.48, -u * 0.24, -u * 0.05);
      flameGradient.addColorStop(0, "rgba(255, 211, 110, 0.8)");
      flameGradient.addColorStop(0.48, "rgba(100, 247, 208, 0.85)");
      flameGradient.addColorStop(1, "rgba(94, 219, 255, 0)");
      ctx.fillStyle = flameGradient;
      ctx.beginPath();
      ctx.moveTo(-u * 0.34, -u * 0.45);
      ctx.quadraticCurveTo(-u * 0.46 - u * 0.03 * flame, -u * 0.18, -u * 0.27, -u * 0.04);
      ctx.quadraticCurveTo(-u * 0.14, -u * 0.2, -u * 0.17, -u * 0.45);
      ctx.closePath();
      ctx.fill();
    }

    // Backpack.
    ctx.fillStyle = "#263f5f";
    roundRectPath(ctx, -u * 0.35, -u * 0.79, u * 0.19, u * 0.4, u * 0.07);
    ctx.fill();
    ctx.fillStyle = "#64f7d0";
    ctx.globalAlpha = 0.82;
    roundRectPath(ctx, -u * 0.315, -u * 0.7, u * 0.075, u * 0.16, u * 0.03);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Trailing scarf.
    const scarfWave = Math.sin(hero.animTime * (hero.grounded ? 3.2 : 9)) * u * 0.045;
    const scarfGradient = ctx.createLinearGradient(-u * 0.08, -u * 0.76, -u * 0.65, -u * 0.42);
    scarfGradient.addColorStop(0, "#ffb477");
    scarfGradient.addColorStop(1, "#ff779f");
    ctx.strokeStyle = scarfGradient;
    ctx.lineWidth = Math.max(1.8, u * 0.075);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-u * 0.1, -u * 0.7);
    ctx.bezierCurveTo(-u * 0.34, -u * 0.72 + scarfWave, -u * 0.48, -u * 0.52 - scarfWave, -u * 0.71, -u * 0.55 + scarfWave * 0.5);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 229, 190, 0.45)";
    ctx.lineWidth = Math.max(0.8, u * 0.022);
    ctx.beginPath();
    ctx.moveTo(-u * 0.12, -u * 0.73);
    ctx.bezierCurveTo(-u * 0.34, -u * 0.75 + scarfWave, -u * 0.45, -u * 0.6 - scarfWave, -u * 0.64, -u * 0.6 + scarfWave * 0.5);
    ctx.stroke();

    // Boots.
    ctx.fillStyle = "#162942";
    roundRectPath(ctx, -u * 0.23, -u * 0.14, u * 0.19, u * 0.16, u * 0.065);
    ctx.fill();
    roundRectPath(ctx, u * 0.04, -u * 0.14, u * 0.19, u * 0.16, u * 0.065);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    roundRectPath(ctx, -u * 0.2, -u * 0.12, u * 0.11, u * 0.025, u * 0.012);
    ctx.fill();

    // Body capsule.
    const bodyGradient = ctx.createLinearGradient(-u * 0.3, -u * 0.96, u * 0.3, -u * 0.14);
    bodyGradient.addColorStop(0, "#fbffff");
    bodyGradient.addColorStop(0.46, "#e7f7f5");
    bodyGradient.addColorStop(1, "#b9dbdd");
    ctx.fillStyle = bodyGradient;
    ctx.strokeStyle = "rgba(8, 22, 33, 0.38)";
    ctx.lineWidth = Math.max(1, u * 0.022);
    roundRectPath(ctx, -u * 0.3, -u * 0.95, u * 0.6, u * 0.77, u * 0.25);
    ctx.fill();
    ctx.stroke();

    // Soft rim light.
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = Math.max(0.8, u * 0.013);
    ctx.beginPath();
    ctx.arc(0, -u * 0.56, u * 0.225, Math.PI * 1.06, Math.PI * 1.72);
    ctx.stroke();

    // Little side arm.
    ctx.fillStyle = "#d7eeee";
    roundRectPath(ctx, u * 0.24, -u * 0.62, u * 0.14, u * 0.27, u * 0.07);
    ctx.fill();
    ctx.strokeStyle = "rgba(8, 22, 33, 0.26)";
    ctx.lineWidth = Math.max(0.7, u * 0.016);
    ctx.stroke();

    // Visor.
    const visorGradient = ctx.createLinearGradient(-u * 0.2, -u * 0.85, u * 0.24, -u * 0.58);
    visorGradient.addColorStop(0, "#10263a");
    visorGradient.addColorStop(0.58, "#102f44");
    visorGradient.addColorStop(1, "#071722");
    ctx.fillStyle = visorGradient;
    roundRectPath(ctx, -u * 0.21, -u * 0.82, u * 0.47, u * 0.29, u * 0.13);
    ctx.fill();
    ctx.strokeStyle = "rgba(144, 255, 236, 0.23)";
    ctx.lineWidth = Math.max(0.7, u * 0.015);
    ctx.stroke();

    // Eyes or a blink.
    if (blink) {
      ctx.strokeStyle = "#bffff1";
      ctx.lineWidth = Math.max(1, u * 0.027);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-u * 0.09, -u * 0.66);
      ctx.lineTo(-u * 0.015, -u * 0.66);
      ctx.moveTo(u * 0.065, -u * 0.66);
      ctx.lineTo(u * 0.135, -u * 0.66);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#d6fff7";
      ctx.shadowColor = "#64f7d0";
      ctx.shadowBlur = u * 0.1;
      ctx.beginPath();
      ctx.ellipse(-u * 0.055, -u * 0.665, u * 0.034, u * 0.05, 0, 0, TAU);
      ctx.ellipse(u * 0.105, -u * 0.665, u * 0.034, u * 0.05, 0, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#0c2e3b";
      ctx.beginPath();
      ctx.arc(-u * 0.045, -u * 0.66, u * 0.012, 0, TAU);
      ctx.arc(u * 0.115, -u * 0.66, u * 0.012, 0, TAU);
      ctx.fill();
    }

    // Face glint.
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.beginPath();
    ctx.ellipse(-u * 0.145, -u * 0.79, u * 0.1, u * 0.035, -0.28, 0, TAU);
    ctx.fill();

    // Antenna.
    ctx.strokeStyle = "#c3e7e4";
    ctx.lineWidth = Math.max(1, u * 0.022);
    ctx.beginPath();
    ctx.moveTo(u * 0.06, -u * 0.95);
    ctx.lineTo(u * 0.115, -u * 1.0);
    ctx.stroke();
    ctx.fillStyle = "#ffd36e";
    ctx.shadowColor = "#ffd36e";
    ctx.shadowBlur = u * 0.16;
    ctx.beginPath();
    ctx.arc(u * 0.115, -u * 1.0, Math.max(1, u * 0.034), 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();

    // Landing flash at feet.
    if (activeRun && hero.landFlash > 0) {
      ctx.save();
      ctx.globalAlpha = hero.landFlash * 0.34;
      ctx.strokeStyle = "#bafff0";
      ctx.lineWidth = Math.max(1, u * 0.03);
      ctx.beginPath();
      ctx.ellipse(cx, feetY, u * (0.25 + hero.landFlash * 0.4), u * 0.08, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    if (particles.length === 0) return;
    const cell = view.cell;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const particle of particles) {
      const x = screenX(particle.x);
      const y = screenY(particle.y);
      const lifeRatio = clamp(particle.life / particle.maxLife, 0, 1);
      const alpha = clamp(particle.alpha * Math.min(1, lifeRatio * 1.8), 0, 1);
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      if (particle.shape === "ring") {
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = Math.max(1, cell * 0.025);
        ctx.beginPath();
        ctx.arc(x, y, particle.size * cell, 0, TAU);
        ctx.stroke();
      } else if (particle.shape === "square") {
        ctx.fillStyle = particle.color;
        const size = particle.size * cell;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((particle.x + particle.y) * 2 + gameTime * 3);
        ctx.fillRect(-size / 2, -size / 2, size, size);
        ctx.restore();
      } else {
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(x, y, particle.size * cell, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawEscapeBeam() {
    if (state !== "escaping" && state !== "won") return;
    const { width: w, cell } = view;
    const progress = clamp(escapeTime / 1.3, 0, 1);
    const alpha = Math.max(0, 1 - progress) * 0.74;
    if (alpha <= 0) return;
    const x = screenX(hero.x);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const beam = ctx.createLinearGradient(0, 0, 0, screenY(ROWS));
    beam.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    beam.addColorStop(0.24, `rgba(112, 255, 229, ${alpha * 0.8})`);
    beam.addColorStop(1, "rgba(94, 219, 255, 0)");
    ctx.fillStyle = beam;
    ctx.fillRect(x - cell * 0.95, 0, cell * 1.9, screenY(ROWS));
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, cell * 0.045);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, screenY(ROWS) * (1 - progress * 0.3));
    ctx.stroke();
    ctx.restore();
    void w;
  }

  function drawTopExitEdge() {
    const { oy, cell } = view;
    const range = rowPlayableRange(0);
    if (range.count === 0) return;
    const exitLeft = screenX(range.start);
    const exitWidth = range.count * cell;
    ctx.save();
    const lineGradient = ctx.createLinearGradient(exitLeft, 0, exitLeft + exitWidth, 0);
    lineGradient.addColorStop(0, "rgba(100, 247, 208, 0.18)");
    lineGradient.addColorStop(0.2, "rgba(100, 247, 208, 0.82)");
    lineGradient.addColorStop(0.52, "#e7fff9");
    lineGradient.addColorStop(0.8, "rgba(100, 247, 208, 0.82)");
    lineGradient.addColorStop(1, "rgba(100, 247, 208, 0.18)");
    ctx.strokeStyle = lineGradient;
    ctx.lineWidth = Math.max(1.5, cell * 0.045);
    ctx.shadowColor = "rgba(100, 247, 208, 0.6)";
    ctx.shadowBlur = cell * 0.45;
    ctx.beginPath();
    ctx.moveTo(exitLeft + 1, oy + 1);
    ctx.lineTo(exitLeft + exitWidth - 1, oy + 1);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "rgba(198, 255, 241, 0.52)";
    ctx.font = `500 ${Math.max(6, cell * 0.11)}px "Bahnschrift", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("EXIT", exitLeft + exitWidth / 2, oy + cell * 0.05);
    ctx.restore();
  }

  function drawVignette() {
    const { width: w, height: h } = view;
    ctx.save();
    const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.max(w, h) * 0.78);
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(0.62, "rgba(1, 4, 10, 0.04)");
    vignette.addColorStop(1, "rgba(0, 3, 8, 0.55)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.28);
    topShade.addColorStop(0, "rgba(0, 3, 8, 0.22)");
    topShade.addColorStop(1, "rgba(0, 3, 8, 0)");
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, w, h * 0.28);
    ctx.restore();
  }

  function drawFloatingDust() {
    const { width: w, height: h } = view;
    ctx.save();
    ambientDust.forEach((dust) => {
      const x = ((dust.x + gameTime * dust.drift) % 1) * w;
      const y = ((dust.y - gameTime * dust.drift * 0.45 + 1) % 1) * h;
      const alpha = 0.04 + (Math.sin(gameTime * 0.6 + dust.phase) + 1) * 0.04;
      ctx.fillStyle = `rgba(168, 236, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, dust.size, 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }

  function render() {
    if (!view.width) return;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    drawBoardBackground();
    drawGrid();
    drawExitZone();
    drawFloatingDust();
    drawPlacementGuide();
    drawStartPad();
    drawBlocks();
    drawRowClearEffects();
    drawGhost();
    drawHeroShadow();
    drawHero();
    drawParticles();
    drawEscapeBeam();
    drawTopExitEdge();
    drawVignette();
  }

  /* ---------------------------------------------------------------------- */
  /* Input handling                                                         */
  /* ---------------------------------------------------------------------- */

  function onKeyDown(event) {
    if (event.key === "Tab") {
      trapFocus(event);
      return;
    }

    if (event.key === "Escape") {
      if (closeTopOverlay()) {
        event.preventDefault();
        return;
      }
      if (overlayStack.length > 0) {
        // Escape intentionally does not dismiss the main menu or victory screen.
        return;
      }
    }

    if (overlayStack.length > 0) {
      return;
    }

    if (event.repeat && event.code === "KeyR") {
      event.preventDefault();
      return;
    }

    if (isEditableTarget(event.target)) return;

    if (state !== "playing" || paused) {
      return;
    }

    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        input.keyboardLeft = true;
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        input.keyboardRight = true;
        event.preventDefault();
        break;
      case "Space":
        if (!event.repeat) requestJump();
        event.preventDefault();
        break;
      case "Digit1":
      case "Numpad1":
        selectOption(0);
        event.preventDefault();
        break;
      case "Digit2":
      case "Numpad2":
        selectOption(1);
        event.preventDefault();
        break;
      case "Digit3":
      case "Numpad3":
        selectOption(2);
        event.preventDefault();
        break;
      case "KeyR":
        if (!event.repeat) rotatePiece();
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  function onKeyUp(event) {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        input.keyboardLeft = false;
        break;
      case "ArrowRight":
      case "KeyD":
        input.keyboardRight = false;
        break;
      default:
        break;
    }
  }

  function bindEvents() {
    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", () => {
      clearHeldInputs();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearHeldInputs();
      lastFrameTime = 0;
    });

    dom.canvas.addEventListener("pointerdown", (event) => {
      if (event.cancelable) event.preventDefault();
      try {
        dom.canvas.setPointerCapture?.(event.pointerId);
      } catch (error) {
        /* Some synthetic or interrupted pointers cannot be captured. */
      }
      handleBoardPointerDown(event);
    });
    dom.canvas.addEventListener("pointermove", handleBoardPointerMove);
    dom.canvas.addEventListener("pointerleave", handleBoardPointerLeave);
    dom.canvas.addEventListener("pointercancel", handleBoardPointerLeave);
    dom.canvas.addEventListener("contextmenu", (event) => event.preventDefault());

    dom.pieceList.addEventListener("click", (event) => {
      const card = event.target.closest(".piece-card");
      if (!card) return;
      const index = Number(card.dataset.pieceIndex);
      if (Number.isFinite(index)) selectOption(index);
      // Pointer users benefit from having game keys work immediately.
      if (event.detail > 0) card.blur();
    });

    $$('[data-action="rotate"]').forEach((button) => {
      button.addEventListener("click", () => rotatePiece());
    });

    const jumpButton = $(".touch-jump");
    if (jumpButton) {
      jumpButton.addEventListener("pointerdown", (event) => {
        if (state !== "playing" || paused) return;
        event.preventDefault();
        jumpButton.classList.add("is-pressed");
        try {
          jumpButton.setPointerCapture?.(event.pointerId);
        } catch (error) {
          /* Pointer capture is best-effort. */
        }
        requestJump();
      });
      const releaseJump = () => jumpButton.classList.remove("is-pressed");
      jumpButton.addEventListener("pointerup", releaseJump);
      jumpButton.addEventListener("pointercancel", releaseJump);
      jumpButton.addEventListener("lostpointercapture", releaseJump);
      jumpButton.addEventListener("contextmenu", (event) => event.preventDefault());
    }

    $$('[data-hold="left"], [data-hold="right"]').forEach((button) => {
      const direction = button.dataset.hold;
      let activePointer = null;
      const press = (event) => {
        if (state !== "playing" || paused) return;
        event.preventDefault();
        if (activePointer !== null) return;
        activePointer = event.pointerId;
        try {
          button.setPointerCapture?.(event.pointerId);
        } catch (error) {
          /* Pointer capture is best-effort. */
        }
        button.classList.add("is-pressed");
        if (direction === "left") input.touchLeft = true;
        else input.touchRight = true;
      };
      const release = () => {
        if (activePointer === null) return;
        activePointer = null;
        button.classList.remove("is-pressed");
        if (direction === "left") input.touchLeft = false;
        else input.touchRight = false;
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
      button.addEventListener("contextmenu", (event) => event.preventDefault());
    });

    function openDifficultySelect() {
      if (state !== "menu" || isOverlayOpen(dom.difficultyOverlay)) return;
      openOverlay(dom.difficultyOverlay, dom.startBtn);
    }

    function chooseDifficulty(level) {
      const value = Number(level);
      if (!Number.isFinite(value) || value < 1 || value > DIFFICULTIES.length) return;
      startNewRun(value);
    }

    dom.startBtn.addEventListener("click", openDifficultySelect);
    dom.difficultyClose.addEventListener("click", () => closeOverlay(dom.difficultyOverlay));
    dom.difficultyOverlay.addEventListener("click", (event) => {
      if (event.target === dom.difficultyOverlay) closeOverlay(dom.difficultyOverlay);
    });
    dom.difficultyList.addEventListener("click", (event) => {
      const option = event.target.closest(".difficulty-option");
      if (!option) return;
      chooseDifficulty(option.dataset.difficulty);
    });

    dom.soundBtn.addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      writeStorage(STORAGE_SOUND, soundEnabled);
      syncSoundUI();
      if (soundEnabled) {
        audio.init();
        audio.select();
      }
    });

    function openHelp(trigger) {
      if (state === "escaping" || state === "won" || state === "lost") return;
      dom.helpDone.innerHTML = state === "menu"
        ? "关闭教程 <span aria-hidden=\"true\">→</span>"
        : "继续攀爬 <span aria-hidden=\"true\">→</span>";
      openOverlay(dom.helpOverlay, trigger);
    }

    dom.helpBtn.addEventListener("click", () => openHelp(dom.helpBtn));
    dom.tutorialBtn.addEventListener("click", () => openHelp(dom.tutorialBtn));
    dom.helpClose.addEventListener("click", () => closeOverlay(dom.helpOverlay));
    dom.helpDone.addEventListener("click", () => closeOverlay(dom.helpOverlay));
    dom.helpOverlay.addEventListener("click", (event) => {
      if (event.target === dom.helpOverlay) closeOverlay(dom.helpOverlay);
    });

    dom.restartBtn.addEventListener("click", () => {
      if (state !== "playing") return;
      openOverlay(dom.confirmOverlay, dom.restartBtn);
    });
    dom.cancelRestart.addEventListener("click", () => closeOverlay(dom.confirmOverlay));
    dom.confirmOverlay.addEventListener("click", (event) => {
      if (event.target === dom.confirmOverlay) closeOverlay(dom.confirmOverlay);
    });
    dom.confirmRestart.addEventListener("click", () => {
      closeOverlay(dom.confirmOverlay, { restoreFocus: false });
      startNewRun();
    });

    dom.againBtn.addEventListener("click", () => {
      closeOverlay(dom.victoryOverlay, { restoreFocus: false });
      startNewRun();
    });
    dom.menuBtn.addEventListener("click", () => {
      closeOverlay(dom.victoryOverlay, { restoreFocus: false });
      returnToMenu();
    });

    dom.defeatRetry.addEventListener("click", () => {
      closeOverlay(dom.defeatOverlay, { restoreFocus: false });
      startNewRun();
    });
    dom.defeatMenu.addEventListener("click", () => {
      closeOverlay(dom.defeatOverlay, { restoreFocus: false });
      returnToMenu();
    });

    if (typeof ResizeObserver !== "undefined") {
      const resizeObserver = new ResizeObserver(() => resizeCanvas());
      resizeObserver.observe(dom.canvasShell);
    }
    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("orientationchange", () => {
      window.setTimeout(resizeCanvas, 120);
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Boot                                                                   */
  /* ---------------------------------------------------------------------- */

  function init() {
    buildAltitudeTicks();
    syncSoundUI();
    updateBestDisplay();
    resetHero();
    dom.pieceList.innerHTML = "";
    setDraftHint(defaultPlacementHint(), true);
    updateToolAvailability(false);
    updateTurnDisplay(true);
    updateAltitudeDisplay(0, true);
    updateStaminaUI(stamina, { animate: false });
    updateLevelUI();
    resizeCanvas();
    bindEvents();

    // The menu is the first interactive screen. Keep everything behind it inert.
    openOverlay(dom.menuOverlay);
    dom.app.inert = true;

    window.requestAnimationFrame((timeStamp) => {
      lastFrameTime = timeStamp;
      window.requestAnimationFrame(frame);
    });
  }

  init();
})();
