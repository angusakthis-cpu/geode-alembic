"use strict";

/**
 * GEODE ALEMBIC - Foundation Architecture
 * Logical Resolution: 1000x600
 */

// ============================================================================
// 1. CONFIGURATION
// ============================================================================
const CONFIG = Object.freeze({
  TITLE: "GEODE ALEMBIC",
  WIDTH: 1000,
  HEIGHT: 600,
  MAX_DELTA_TIME: 0.05,
  COLORS: Object.freeze({
    BACKGROUND: "#10141f",
    GRID: "#192033",
    PRIMARY: "#7dd3fc",
    ACCENT: "#c084fc",
    TEXT: "#e6edf3",
    MUTED: "#8b949e",
  }),
});

// ============================================================================
// 2. GAME STATES
// ============================================================================
const GAME_STATES = Object.freeze({
  BOOT: "BOOT",
  TITLE: "TITLE",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  GAME_OVER: "GAME_OVER",
});

const state = {
  current: GAME_STATES.TITLE,
  frameCount: 0,
  elapsedTime: 0,
  deltaTime: 0,
  lastTimestamp: 0,
  fps: 0,
  fpsAccumulator: 0,
  fpsFrames: 0,
  entities: [],
  systems: {},
};

// ============================================================================
// 3. INPUT HANDLING
// ============================================================================
const input = {
  keys: new Set(),
  justPressed: new Set(),
  pointer: {
    x: 0,
    y: 0,
    isDown: false,
  },
};

function handleKeyDown(event) {
  if (!input.keys.has(event.code)) {
    input.justPressed.add(event.code);
  }
  input.keys.add(event.code);
}

function handleKeyUp(event) {
  input.keys.delete(event.code);
}

function updatePointerPosition(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = CONFIG.WIDTH / rect.width;
  const scaleY = CONFIG.HEIGHT / rect.height;
  input.pointer.x = (event.clientX - rect.left) * scaleX;
  input.pointer.y = (event.clientY - rect.top) * scaleY;
}

function initInput(canvas) {
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  canvas.addEventListener("pointermove", (event) => {
    updatePointerPosition(canvas, event);
  });

  canvas.addEventListener("pointerdown", (event) => {
    updatePointerPosition(canvas, event);
    input.pointer.isDown = true;
  });

  window.addEventListener("pointerup", () => {
    input.pointer.isDown = false;
  });
}

function clearFrameInput() {
  input.justPressed.clear();
}

// ============================================================================
// 4. UPDATE LOGIC
// ============================================================================
function update(dt) {
  state.frameCount += 1;
  state.elapsedTime += dt;

  // Placeholder state machine routing for future phases
  switch (state.current) {
    case GAME_STATES.BOOT:
      state.current = GAME_STATES.TITLE;
      break;
    case GAME_STATES.TITLE:
    case GAME_STATES.PLAYING:
    case GAME_STATES.PAUSED:
    case GAME_STATES.GAME_OVER:
    default:
      break;
  }

  clearFrameInput();
}

// ============================================================================
// 5. RENDERING LOGIC
// ============================================================================
function renderBackground(ctx) {
  ctx.fillStyle = CONFIG.COLORS.BACKGROUND;
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  ctx.strokeStyle = CONFIG.COLORS.GRID;
  ctx.lineWidth = 1;
  const step = 50;

  ctx.beginPath();
  for (let x = step; x < CONFIG.WIDTH; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CONFIG.HEIGHT);
  }
  for (let y = step; y < CONFIG.HEIGHT; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(CONFIG.WIDTH, y);
  }
  ctx.stroke();
}

function renderFoundationOverlay(ctx) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = CONFIG.COLORS.PRIMARY;
  ctx.font = "bold 48px system-ui, sans-serif";
  ctx.fillText(CONFIG.TITLE, CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 24);

  ctx.fillStyle = CONFIG.COLORS.MUTED;
  ctx.font = "16px monospace";
  ctx.fillText(
    `FOUNDATION READY  |  ${CONFIG.WIDTH}x${CONFIG.HEIGHT}  |  STATE: ${state.current}  |  FPS: ${state.fps}`,
    CONFIG.WIDTH / 2,
    CONFIG.HEIGHT / 2 + 24
  );

  ctx.restore();
}

function render(ctx) {
  renderBackground(ctx);
  renderFoundationOverlay(ctx);
}

// ============================================================================
// 6. MAIN ANIMATION LOOP
// ============================================================================
function createGameLoop(ctx) {
  function gameLoop(timestamp) {
    if (state.lastTimestamp === 0) {
      state.lastTimestamp = timestamp;
    }

    const rawDelta = (timestamp - state.lastTimestamp) / 1000;
    state.lastTimestamp = timestamp;
    state.deltaTime = Math.min(rawDelta, CONFIG.MAX_DELTA_TIME);

    state.fpsAccumulator += rawDelta;
    state.fpsFrames += 1;
    if (state.fpsAccumulator >= 1) {
      state.fps = state.fpsFrames;
      state.fpsAccumulator = 0;
      state.fpsFrames = 0;
    }

    update(state.deltaTime);
    render(ctx);

    window.requestAnimationFrame(gameLoop);
  }

  return gameLoop;
}

// ============================================================================
// 7. INITIALIZATION
// ============================================================================
function init() {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    throw new Error("Could not find #game-canvas element.");
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D rendering context.");
  }

  canvas.width = CONFIG.WIDTH;
  canvas.height = CONFIG.HEIGHT;

  initInput(canvas);

  const loop = createGameLoop(ctx);
  window.requestAnimationFrame(loop);
}

window.addEventListener("DOMContentLoaded", init);
