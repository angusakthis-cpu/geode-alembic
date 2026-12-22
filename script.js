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
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
});

const state = {
  current: GAME_STATES.TITLE,
  menuView: "main",
  selectedLevel: 1,
  activeLevelConfig: null,
  soundEnabled: true,
  frameCount: 0,
  elapsedTime: 0,
  deltaTime: 0,
  lastTimestamp: 0,
  fps: 0,
  fpsAccumulator: 0,
  fpsFrames: 0,
  rafId: null,
  dpr: 1,
  entities: [],
  systems: {},
};

const LEVELS = Object.freeze([
  {
    id: 1,
    name: "LEVEL 1: CRYSTAL APPRENTICE",
    objective: "CLICK BUMPERS TO ROTATE  |  ROUTE VAPOR TO BOTH ALEMBICS",
    accentColor: "#c084fc",
    ambientAlpha: 0.14,
    speedMultiplier: 1.0,
    hasHazards: false,
  },
  {
    id: 2,
    name: "LEVEL 2: RESONANT GEODE",
    objective: "ROUTE VAPOR THROUGH 3 ALEMBICS  |  AVOID RESONANT SHARDS",
    accentColor: "#22d3ee",
    ambientAlpha: 0.18,
    speedMultiplier: 1.15,
    hasHazards: true,
  },
]);

// ============================================================================
// 2B. REUSABLE COLLISION & MATH UTILITIES
// ============================================================================
const collision = Object.freeze({
  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  },

  rectIntersects(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  },

  circleIntersects(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const r = a.radius + b.radius;
    return dx * dx + dy * dy <= r * r;
  },

  circleRectIntersects(circle, rect) {
    const closestX = collision.clamp(circle.x, rect.x, rect.x + rect.width);
    const closestY = collision.clamp(circle.y, rect.y, rect.y + rect.height);
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy <= circle.radius * circle.radius;
  },

  pointInRect(px, py, rect) {
    return (
      px >= rect.x &&
      px <= rect.x + rect.width &&
      py >= rect.y &&
      py <= rect.y + rect.height
    );
  },
});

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
    dragOffsetX: 0,
    dragOffsetY: 0,
    didDrag: false,
  },
  selectedBumperId: null,
  hoveredBumperId: null,
  draggingBumperId: null,
};

function handleKeyDown(event) {
  if (event.repeat) {
    return;
  }
  if (!input.keys.has(event.code)) {
    input.justPressed.add(event.code);
  }
  input.keys.add(event.code);

  // Global & state-aware keyboard shortcuts
  if (event.code === "Escape" && state.current !== GAME_STATES.TITLE) {
    setGameState(GAME_STATES.TITLE);
    return;
  }

  if (event.code === "KeyP") {
    if (state.current === GAME_STATES.PLAYING) {
      setGameState(GAME_STATES.PAUSED);
    } else if (state.current === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.PLAYING);
    }
    return;
  }

  if (event.code === "KeyR" && state.current !== GAME_STATES.TITLE) {
    startGame(state.selectedLevel);
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    if (state.current === GAME_STATES.TITLE) {
      startGame(state.selectedLevel);
    } else if (state.current === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.PLAYING);
    } else if (
      state.current === GAME_STATES.LEVEL_COMPLETE ||
      state.current === GAME_STATES.GAME_OVER
    ) {
      startGame(state.selectedLevel);
    } else if (state.current === GAME_STATES.PLAYING) {
      rotateSelectedBumper(0.28);
    }
  }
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
    if (state.current !== GAME_STATES.PLAYING) {
      input.hoveredBumperId = null;
      return;
    }

    if (input.pointer.isDown && input.draggingBumperId) {
      const bumper = bumperSystem.bumpers.find((b) => b.id === input.draggingBumperId);
      if (bumper) {
        bumper.x = collision.clamp(
          input.pointer.x - input.pointer.dragOffsetX,
          70,
          CONFIG.WIDTH - 70
        );
        bumper.y = collision.clamp(
          input.pointer.y - input.pointer.dragOffsetY,
          140,
          CONFIG.HEIGHT - 70
        );
        input.pointer.didDrag = true;
      }
      return;
    }

    const hovered = findBumperAtPoint(input.pointer.x, input.pointer.y);
    input.hoveredBumperId = hovered ? hovered.id : null;
    canvas.style.cursor = hovered ? "grab" : "default";
  });

  canvas.addEventListener("pointerdown", (event) => {
    updatePointerPosition(canvas, event);
    input.pointer.isDown = true;
    input.pointer.didDrag = false;

    if (state.current === GAME_STATES.PLAYING) {
      const hit = findBumperAtPoint(input.pointer.x, input.pointer.y);
      if (hit) {
        input.selectedBumperId = hit.id;
        input.draggingBumperId = hit.id;
        input.pointer.dragOffsetX = input.pointer.x - hit.x;
        input.pointer.dragOffsetY = input.pointer.y - hit.y;
        canvas.style.cursor = "grabbing";
      } else {
        input.selectedBumperId = null;
      }
    }
  });

  window.addEventListener("pointerup", () => {
    if (
      state.current === GAME_STATES.PLAYING &&
      input.draggingBumperId &&
      !input.pointer.didDrag
    ) {
      rotateSelectedBumper(0.28);
    }
    input.pointer.isDown = false;
    input.draggingBumperId = null;
    canvas.style.cursor = input.hoveredBumperId ? "grab" : "default";
  });
}

function clearFrameInput() {
  input.justPressed.clear();
}

// ============================================================================
// 4. GEODE ENVIRONMENT SYSTEM
// ============================================================================
const CRYSTAL_PALETTES = Object.freeze({
  purple: {
    base: "#4c1d95",
    mid: "#7c3aed",
    edge: "#c4b5fd",
    glow: "rgba(167, 139, 250, 0.45)",
  },
  violet: {
    base: "#581c87",
    mid: "#a855f7",
    edge: "#e9d5ff",
    glow: "rgba(192, 132, 252, 0.45)",
  },
  cyan: {
    base: "#155e75",
    mid: "#06b6d4",
    edge: "#a5f3fc",
    glow: "rgba(34, 211, 238, 0.42)",
  },
  emerald: {
    base: "#065f46",
    mid: "#10b981",
    edge: "#a7f3d0",
    glow: "rgba(52, 211, 153, 0.42)",
  },
});

const environment = {
  staticBgCanvas: null,
  glowSprite: null,
  crystals: [],
  foregroundCrystals: [],
  dustParticles: [],
  lightPools: [],
};

function createGlowSprite() {
  const size = 64;
  const offscreen = document.createElement("canvas");
  offscreen.width = size;
  offscreen.height = size;
  const octx = offscreen.getContext("2d");

  const grad = octx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.3, "rgba(255, 255, 255, 0.45)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");

  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return offscreen;
}

function buildStaticCaveCanvas() {
  const offscreen = document.createElement("canvas");
  offscreen.width = CONFIG.WIDTH;
  offscreen.height = CONFIG.HEIGHT;
  const octx = offscreen.getContext("2d");

  // Layer 0: Deep underground cavern gradient
  const bgGrad = octx.createLinearGradient(0, 0, 0, CONFIG.HEIGHT);
  bgGrad.addColorStop(0, "#05060c");
  bgGrad.addColorStop(0.45, "#0b0f1d");
  bgGrad.addColorStop(0.85, "#11162b");
  bgGrad.addColorStop(1, "#070912");
  octx.fillStyle = bgGrad;
  octx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  // Layer 1: Far background cavern ridge & stalactites
  octx.fillStyle = "#0e1324";
  octx.beginPath();
  octx.moveTo(0, 0);
  octx.lineTo(0, 140);
  octx.lineTo(90, 95);
  octx.lineTo(170, 165);
  octx.lineTo(260, 80);
  octx.lineTo(360, 145);
  octx.lineTo(480, 70);
  octx.lineTo(610, 130);
  octx.lineTo(720, 75);
  octx.lineTo(840, 150);
  octx.lineTo(930, 90);
  octx.lineTo(CONFIG.WIDTH, 135);
  octx.lineTo(CONFIG.WIDTH, 0);
  octx.closePath();
  octx.fill();

  octx.beginPath();
  octx.moveTo(0, CONFIG.HEIGHT);
  octx.lineTo(0, 470);
  octx.lineTo(120, 515);
  octx.lineTo(240, 465);
  octx.lineTo(380, 520);
  octx.lineTo(520, 480);
  octx.lineTo(660, 525);
  octx.lineTo(800, 475);
  octx.lineTo(920, 510);
  octx.lineTo(CONFIG.WIDTH, 460);
  octx.lineTo(CONFIG.WIDTH, CONFIG.HEIGHT);
  octx.closePath();
  octx.fill();

  // Layer 2: Mid-ground framing rock walls
  octx.fillStyle = "#090c17";
  octx.beginPath();
  octx.moveTo(0, 0);
  octx.lineTo(165, 0);
  octx.lineTo(115, 130);
  octx.lineTo(65, 260);
  octx.lineTo(95, 410);
  octx.lineTo(150, 540);
  octx.lineTo(210, CONFIG.HEIGHT);
  octx.lineTo(0, CONFIG.HEIGHT);
  octx.closePath();
  octx.fill();

  octx.beginPath();
  octx.moveTo(CONFIG.WIDTH, 0);
  octx.lineTo(835, 0);
  octx.lineTo(885, 140);
  octx.lineTo(935, 285);
  octx.lineTo(900, 430);
  octx.lineTo(845, 545);
  octx.lineTo(790, CONFIG.HEIGHT);
  octx.lineTo(CONFIG.WIDTH, CONFIG.HEIGHT);
  octx.closePath();
  octx.fill();

  return offscreen;
}

function createCrystal(x, y, width, height, angle, paletteKey, phase) {
  return {
    x,
    y,
    width,
    height,
    angle,
    palette: CRYSTAL_PALETTES[paletteKey],
    phase,
    pulseSpeed: 1.1 + (phase % 0.7),
  };
}

function initEnvironment() {
  environment.staticBgCanvas = buildStaticCaveCanvas();
  environment.glowSprite = createGlowSprite();

  environment.crystals = [
    // Left floor cluster (purple & violet)
    createCrystal(95, 545, 26, 95, -0.22, "purple", 0.2),
    createCrystal(122, 550, 32, 120, 0.08, "violet", 1.1),
    createCrystal(152, 555, 22, 78, 0.34, "purple", 2.0),

    // Mid-left floor cluster (cyan)
    createCrystal(285, 560, 20, 68, -0.18, "cyan", 0.7),
    createCrystal(308, 562, 26, 92, 0.12, "cyan", 1.9),

    // Mid-right floor cluster (emerald)
    createCrystal(685, 560, 24, 84, -0.15, "emerald", 0.4),
    createCrystal(712, 562, 28, 98, 0.16, "emerald", 1.5),
    createCrystal(738, 565, 18, 60, 0.38, "cyan", 2.4),

    // Right floor cluster (violet & purple)
    createCrystal(865, 552, 24, 86, -0.28, "violet", 0.9),
    createCrystal(892, 548, 34, 126, -0.05, "purple", 1.7),
    createCrystal(922, 545, 24, 88, 0.24, "violet", 2.8),

    // Ceiling hanging crystals
    createCrystal(225, 38, 22, 76, Math.PI + 0.18, "cyan", 0.5),
    createCrystal(250, 32, 18, 58, Math.PI - 0.12, "violet", 1.8),
    createCrystal(745, 35, 24, 82, Math.PI - 0.16, "emerald", 1.2),
    createCrystal(772, 30, 18, 60, Math.PI + 0.2, "purple", 2.5),
  ];

  // Foreground framing crystals for depth
  environment.foregroundCrystals = [
    createCrystal(28, 595, 42, 150, 0.22, "purple", 0.3),
    createCrystal(972, 595, 44, 155, -0.24, "cyan", 1.4),
  ];

  // Atmospheric light pools behind major clusters
  environment.lightPools = [
    { x: 125, y: 505, radius: 155, color: "rgba(139, 92, 246, 0.16)", phase: 0.2 },
    { x: 300, y: 520, radius: 120, color: "rgba(6, 182, 212, 0.14)", phase: 1.3 },
    { x: 710, y: 515, radius: 135, color: "rgba(16, 185, 129, 0.14)", phase: 2.1 },
    { x: 890, y: 500, radius: 160, color: "rgba(168, 85, 247, 0.16)", phase: 0.8 },
  ];

  // Floating dust particles
  const dustColors = ["#c4b5fd", "#a5f3fc", "#a7f3d0", "#e9d5ff"];
  environment.dustParticles = Array.from({ length: 48 }, (_, i) => ({
    x: (i * 97) % CONFIG.WIDTH,
    y: (i * 61) % CONFIG.HEIGHT,
    radius: 1.2 + (i % 3) * 0.8,
    speedY: -6 - (i % 5) * 2.2,
    driftAmp: 8 + (i % 4) * 4,
    driftFreq: 0.6 + (i % 5) * 0.2,
    phase: i * 0.45,
    alpha: 0.25 + (i % 4) * 0.14,
    color: dustColors[i % dustColors.length],
  }));
}

function updateEnvironment(dt) {
  for (const p of environment.dustParticles) {
    p.y += p.speedY * dt;
    p.x += Math.sin(state.elapsedTime * p.driftFreq + p.phase) * p.driftAmp * dt;

    if (p.y < -12) {
      p.y = CONFIG.HEIGHT + 12;
    }
    if (p.x < -12) {
      p.x = CONFIG.WIDTH + 12;
    } else if (p.x > CONFIG.WIDTH + 12) {
      p.x = -12;
    }
  }
}

function drawCrystal(ctx, crystal, isForeground) {
  const { x, y, width, height, angle, palette, phase, pulseSpeed } = crystal;
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * pulseSpeed + phase);
  const halfW = width * 0.5;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (isForeground) {
    ctx.globalAlpha = 0.88;
  }

  // Main crystal body
  const bodyGrad = ctx.createLinearGradient(-halfW, 0, halfW, -height);
  bodyGrad.addColorStop(0, palette.base);
  bodyGrad.addColorStop(0.65, palette.mid);
  bodyGrad.addColorStop(1, palette.edge);

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-halfW, 0);
  ctx.lineTo(-halfW * 0.72, -height * 0.68);
  ctx.lineTo(0, -height);
  ctx.lineTo(halfW * 0.78, -height * 0.62);
  ctx.lineTo(halfW, 0);
  ctx.closePath();
  ctx.fill();

  // Left facet highlight for 3D depth
  ctx.fillStyle = `rgba(255, 255, 255, ${0.12 + pulse * 0.1})`;
  ctx.beginPath();
  ctx.moveTo(-halfW, 0);
  ctx.lineTo(-halfW * 0.72, -height * 0.68);
  ctx.lineTo(0, -height);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  // Subtle animated reflection band gliding along the facet
  const shimmerY = -height * (0.2 + 0.55 * pulse);
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + pulse * 0.25})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-halfW * 0.5, shimmerY);
  ctx.lineTo(halfW * 0.35, shimmerY - height * 0.12);
  ctx.stroke();

  // Glowing crystal edges
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = isForeground ? 1.8 : 1.3;
  ctx.globalAlpha = (isForeground ? 0.85 : 0.65) + pulse * 0.25;
  ctx.beginPath();
  ctx.moveTo(-halfW, 0);
  ctx.lineTo(-halfW * 0.72, -height * 0.68);
  ctx.lineTo(0, -height);
  ctx.lineTo(halfW * 0.78, -height * 0.62);
  ctx.lineTo(halfW, 0);
  ctx.stroke();

  ctx.restore();
}

function renderEnvironmentBackground(ctx) {
  if (environment.staticBgCanvas) {
    ctx.drawImage(environment.staticBgCanvas, 0, 0);
  }

  // Atmospheric radial light pools
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const pool of environment.lightPools) {
    const pulse = 0.85 + 0.15 * Math.sin(state.elapsedTime * 0.9 + pool.phase);
    const r = pool.radius * pulse;
    const grad = ctx.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, r);
    grad.addColorStop(0, pool.color);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(pool.x - r, pool.y - r, r * 2, r * 2);
  }
  ctx.restore();

  // Midground crystal formations
  for (const crystal of environment.crystals) {
    drawCrystal(ctx, crystal, false);
  }

  // Floating dust particles using pre-rendered glow sprite
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of environment.dustParticles) {
    const twinkle = 0.7 + 0.3 * Math.sin(state.elapsedTime * 2.2 + p.phase);
    ctx.globalAlpha = p.alpha * twinkle;
    if (environment.glowSprite) {
      const s = p.radius * 5;
      ctx.drawImage(environment.glowSprite, p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderEnvironmentForeground(ctx) {
  for (const crystal of environment.foregroundCrystals) {
    drawCrystal(ctx, crystal, true);
  }
}

// ============================================================================
// 4B. DYNAMIC VAPOR PARTICLE SYSTEM
// ============================================================================
const VAPOR_PALETTE = Object.freeze([
  "#22d3ee", // Cyan
  "#c084fc", // Violet
  "#e9d5ff", // Pale purple
]);

const vaporSystem = {
  emitter: { x: 500, y: 105, spreadX: 36 },
  bounds: { minX: 24, maxX: 976, minY: 52, maxY: 576 },
  gravity: 220,
  poolSize: 28,
  particles: [],
};

function createVaporParticle() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    ax: 0,
    ay: 0,
    radius: 6,
    alpha: 0.8,
    color: VAPOR_PALETTE[0],
    life: 0,
    maxLife: 3,
    trail: [],
    maxTrail: 7,
    bounces: 0,
    lastHitId: null,
  };
}

function resetVaporParticle(p, staggerLife = false) {
  const { emitter } = vaporSystem;
  const speedMult = state.activeLevelConfig ? state.activeLevelConfig.speedMultiplier : 1;

  p.x = emitter.x + (Math.random() - 0.5) * emitter.spreadX;
  p.y = emitter.y + (Math.random() - 0.5) * 10;
  p.vx = (Math.random() - 0.5) * 110 * speedMult;
  p.vy = (25 + Math.random() * 55) * speedMult;
  p.ax = 0;
  p.ay = vaporSystem.gravity;
  p.radius = 4.5 + Math.random() * 4.5;
  p.alpha = 0.55 + Math.random() * 0.35;
  p.color = VAPOR_PALETTE[Math.floor(Math.random() * VAPOR_PALETTE.length)];
  p.maxLife = 2.6 + Math.random() * 1.6;
  p.life = staggerLife ? Math.random() * p.maxLife : 0;
  p.trail.length = 0;
  p.bounces = 0;
  p.lastHitId = null;
}

function initVaporSystem() {
  vaporSystem.particles = Array.from({ length: vaporSystem.poolSize }, () => {
    const p = createVaporParticle();
    resetVaporParticle(p, true);
    return p;
  });
}

function updateVaporSystem(dt) {
  const { bounds } = vaporSystem;

  for (const p of vaporSystem.particles) {
    p.life += dt;
    if (p.life >= p.maxLife) {
      resetVaporParticle(p, false);
      continue;
    }

    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > p.maxTrail) {
      p.trail.shift();
    }

    p.vx += p.ax * dt;
    p.vy += p.ay * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Keep within horizontal gameplay boundaries
    if (p.x - p.radius < bounds.minX) {
      p.x = bounds.minX + p.radius;
      p.vx = Math.abs(p.vx) * 0.85;
    } else if (p.x + p.radius > bounds.maxX) {
      p.x = bounds.maxX - p.radius;
      p.vx = -Math.abs(p.vx) * 0.85;
    }

    // Respawn when reaching bottom boundary
    if (p.y - p.radius > bounds.maxY) {
      resetVaporParticle(p, false);
    }
  }
}

function renderVaporSystem(ctx) {
  const { emitter } = vaporSystem;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // Designated Alembic Vapor Source glow
  if (environment.glowSprite) {
    ctx.globalAlpha = 0.55;
    ctx.drawImage(environment.glowSprite, emitter.x - 32, emitter.y - 32, 64, 64);
  }
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = "#a5f3fc";
  ctx.beginPath();
  ctx.arc(emitter.x, emitter.y, 6, 0, Math.PI * 2);
  ctx.fill();

  // Render vapor particles and trails
  for (const p of vaporSystem.particles) {
    const lifeRatio = 1 - p.life / p.maxLife;
    const currentAlpha = p.alpha * lifeRatio;

    // Smooth vapor trail
    for (let i = 0; i < p.trail.length; i += 1) {
      const t = p.trail[i];
      const trailRatio = (i + 1) / p.trail.length;
      ctx.globalAlpha = currentAlpha * trailRatio * 0.35;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, p.radius * trailRatio * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft outer glow via pre-rendered sprite
    if (environment.glowSprite) {
      const glowSize = p.radius * 4.2;
      ctx.globalAlpha = currentAlpha * 0.6;
      ctx.drawImage(
        environment.glowSprite,
        p.x - glowSize / 2,
        p.y - glowSize / 2,
        glowSize,
        glowSize
      );
    }

    // Core vapor orb
    ctx.globalAlpha = currentAlpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================================
// 4C. ANGLED QUARTZ BUMPER SYSTEM
// ============================================================================
const LEVEL_BUMPERS = Object.freeze({
  1: [
    { id: "b1-1", x: 430, y: 240, length: 130, thickness: 18, angle: 0.42, palette: "violet" },
    { id: "b1-2", x: 610, y: 310, length: 140, thickness: 18, angle: -0.48, palette: "cyan" },
    { id: "b1-3", x: 370, y: 400, length: 135, thickness: 18, angle: 0.36, palette: "purple" },
    { id: "b1-4", x: 585, y: 470, length: 145, thickness: 18, angle: -0.32, palette: "violet" },
  ],
  2: [
    { id: "b2-1", x: 560, y: 220, length: 125, thickness: 18, angle: -0.52, palette: "cyan" },
    { id: "b2-2", x: 360, y: 295, length: 135, thickness: 18, angle: 0.46, palette: "emerald" },
    { id: "b2-3", x: 590, y: 375, length: 130, thickness: 18, angle: -0.38, palette: "violet" },
    { id: "b2-4", x: 395, y: 455, length: 140, thickness: 18, angle: 0.34, palette: "cyan" },
    { id: "b2-5", x: 620, y: 505, length: 115, thickness: 18, angle: -0.45, palette: "purple" },
  ],
});

const bumperSystem = {
  bumpers: [],
  sparks: [],
};

function createQuartzBumper(cfg) {
  return {
    id: cfg.id,
    x: cfg.x,
    y: cfg.y,
    length: cfg.length,
    thickness: cfg.thickness,
    angle: cfg.angle,
    palette: CRYSTAL_PALETTES[cfg.palette] || CRYSTAL_PALETTES.violet,
    restitution: 0.92,
    hitFlash: 0,
  };
}

function initBumperSystem(levelId) {
  const layout = LEVEL_BUMPERS[levelId] || LEVEL_BUMPERS[1];
  bumperSystem.bumpers = layout.map(createQuartzBumper);
  bumperSystem.sparks = [];
}

function spawnImpactSparks(x, y, color) {
  for (let i = 0; i < 6; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const speed = 55 + Math.random() * 95;
    bumperSystem.sparks.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 1.8 + Math.random() * 1.8,
      life: 0,
      maxLife: 0.28 + Math.random() * 0.18,
      color,
    });
  }
}

function resolveBumperCollisions() {
  for (const p of vaporSystem.particles) {
    for (const b of bumperSystem.bumpers) {
      const cos = Math.cos(-b.angle);
      const sin = Math.sin(-b.angle);
      const dx = p.x - b.x;
      const dy = p.y - b.y;

      // Transform particle center into bumper local space
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;

      const halfLen = b.length * 0.5;
      const halfThick = b.thickness * 0.5;
      const closestX = collision.clamp(localX, -halfLen, halfLen);
      const closestY = collision.clamp(localY, -halfThick, halfThick);

      const distX = localX - closestX;
      const distY = localY - closestY;
      const distSq = distX * distX + distY * distY;

      if (distSq >= p.radius * p.radius) {
        continue;
      }

      // Compute local normal and prevent trapping when center is inside rect
      let lnx = 0;
      let lny = 0;
      let overlap = 0;

      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        lnx = distX / dist;
        lny = distY / dist;
        overlap = p.radius - dist + 0.5;
      } else {
        const penX = halfLen - Math.abs(localX);
        const penY = halfThick - Math.abs(localY);
        if (penX < penY) {
          lnx = localX >= 0 ? 1 : -1;
          overlap = penX + p.radius + 0.5;
        } else {
          lny = localY >= 0 ? 1 : -1;
          overlap = penY + p.radius + 0.5;
        }
      }

      // Rotate normal back to world space
      const wCos = Math.cos(b.angle);
      const wSin = Math.sin(b.angle);
      const wnx = lnx * wCos - lny * wSin;
      const wny = lnx * wSin + lny * wCos;

      // Push particle out of bumper
      p.x += wnx * overlap;
      p.y += wny * overlap;

      // Reflect velocity if moving into the bumper surface
      const vn = p.vx * wnx + p.vy * wny;
      if (vn < 0) {
        p.vx = (p.vx - 2 * vn * wnx) * b.restitution;
        p.vy = (p.vy - 2 * vn * wny) * b.restitution;
        p.bounces += 1;
        p.lastHitId = b.id;
        b.hitFlash = 1;
        if (p.bounces === 1) {
          awardPoints(15, p.x, p.y - 10, "+15 ROUTE", "#67e8f9");
        }
        playTone("bumper", 520 + Math.random() * 140, 0.12, "triangle", 0.12, 55);
        spawnImpactSparks(p.x - wnx * p.radius, p.y - wny * p.radius, b.palette.edge);
      }
    }
  }
}

function findBumperAtPoint(px, py) {
  for (const b of bumperSystem.bumpers) {
    const cos = Math.cos(-b.angle);
    const sin = Math.sin(-b.angle);
    const dx = px - b.x;
    const dy = py - b.y;
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;

    if (
      Math.abs(localX) <= b.length * 0.5 + 10 &&
      Math.abs(localY) <= b.thickness * 0.5 + 14
    ) {
      return b;
    }
  }
  return null;
}

function rotateSelectedBumper(deltaAngle) {
  if (bumperSystem.bumpers.length === 0) {
    return;
  }
  let target = bumperSystem.bumpers.find((b) => b.id === input.selectedBumperId);
  if (!target) {
    target = bumperSystem.bumpers[0];
    input.selectedBumperId = target.id;
  }
  target.angle += deltaAngle;
  target.hitFlash = 0.7;
  spawnImpactSparks(target.x, target.y, target.palette.edge);
}

function handleGameplayKeyboardInput(dt) {
  if (input.keys.has("ArrowLeft") || input.keys.has("KeyA")) {
    rotateSelectedBumper(-1.8 * dt);
  }
  if (input.keys.has("ArrowRight") || input.keys.has("KeyD")) {
    rotateSelectedBumper(1.8 * dt);
  }
  if (input.justPressed.has("ArrowUp") || input.justPressed.has("KeyW")) {
    const idx = bumperSystem.bumpers.findIndex((b) => b.id === input.selectedBumperId);
    const nextIdx = idx <= 0 ? bumperSystem.bumpers.length - 1 : idx - 1;
    if (bumperSystem.bumpers[nextIdx]) {
      input.selectedBumperId = bumperSystem.bumpers[nextIdx].id;
    }
  }
  if (input.justPressed.has("ArrowDown") || input.justPressed.has("KeyS")) {
    const idx = bumperSystem.bumpers.findIndex((b) => b.id === input.selectedBumperId);
    const nextIdx = (idx + 1) % bumperSystem.bumpers.length;
    if (bumperSystem.bumpers[nextIdx]) {
      input.selectedBumperId = bumperSystem.bumpers[nextIdx].id;
    }
  }
}

function updateBumperSystem(dt) {
  for (const b of bumperSystem.bumpers) {
    if (b.hitFlash > 0) {
      b.hitFlash = Math.max(0, b.hitFlash - dt * 3.5);
    }
  }

  resolveBumperCollisions();

  for (let i = bumperSystem.sparks.length - 1; i >= 0; i -= 1) {
    const s = bumperSystem.sparks[i];
    s.life += dt;
    if (s.life >= s.maxLife) {
      bumperSystem.sparks.splice(i, 1);
      continue;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
}

function renderBumperSystem(ctx) {
  for (const b of bumperSystem.bumpers) {
    const halfLen = b.length * 0.5;
    const halfThick = b.thickness * 0.5;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    // Quartz body
    const grad = ctx.createLinearGradient(-halfLen, -halfThick, halfLen, halfThick);
    grad.addColorStop(0, b.palette.base);
    grad.addColorStop(0.5, b.palette.mid);
    grad.addColorStop(1, b.palette.base);
    ctx.fillStyle = grad;
    ctx.fillRect(-halfLen, -halfThick, b.length, b.thickness);

    // Subtle crystal reflection highlight
    ctx.fillStyle = `rgba(255, 255, 255, ${0.14 + b.hitFlash * 0.35})`;
    ctx.fillRect(-halfLen + 4, -halfThick + 2, b.length - 8, halfThick * 0.6);

    // Glowing crystal edge & selection/hover feedback
    const isSelected = input.selectedBumperId === b.id;
    const isHovered = input.hoveredBumperId === b.id;
    ctx.strokeStyle =
      b.hitFlash > 0.1 || isSelected
        ? "#ffffff"
        : isHovered
        ? "#67e8f9"
        : b.palette.edge;
    ctx.lineWidth = 1.6 + b.hitFlash * 1.4 + (isSelected ? 1.2 : 0);
    ctx.strokeRect(-halfLen, -halfThick, b.length, b.thickness);

    ctx.restore();
  }

  // Impact sparks
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const s of bumperSystem.sparks) {
    const alpha = 1 - s.life / s.maxLife;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// 4D. ALEMBIC CONDENSATION NODE SYSTEM
// ============================================================================
const NODE_STATES = Object.freeze({
  LOCKED: "LOCKED",
  ACTIVE: "ACTIVE",
  COMPLETE: "COMPLETE",
});

const LEVEL_NODES = Object.freeze({
  1: [
    {
      id: "n1-1",
      label: "ALEMBIC I",
      x: 265,
      y: 465,
      radius: 34,
      target: 5,
      liquidColor: "#22d3ee",
      initialState: NODE_STATES.ACTIVE,
      nextNodeId: "n1-2",
    },
    {
      id: "n1-2",
      label: "ALEMBIC II",
      x: 745,
      y: 505,
      radius: 34,
      target: 5,
      liquidColor: "#c084fc",
      initialState: NODE_STATES.LOCKED,
      nextNodeId: null,
    },
  ],
  2: [
    {
      id: "n2-1",
      label: "ALEMBIC I",
      x: 230,
      y: 360,
      radius: 32,
      target: 5,
      liquidColor: "#22d3ee",
      initialState: NODE_STATES.ACTIVE,
      nextNodeId: "n2-2",
    },
    {
      id: "n2-2",
      label: "ALEMBIC II",
      x: 500,
      y: 485,
      radius: 32,
      target: 5,
      liquidColor: "#c084fc",
      initialState: NODE_STATES.LOCKED,
      nextNodeId: "n2-3",
    },
    {
      id: "n2-3",
      label: "ALEMBIC III",
      x: 785,
      y: 390,
      radius: 32,
      target: 5,
      liquidColor: "#10b981",
      initialState: NODE_STATES.LOCKED,
      nextNodeId: null,
    },
  ],
});

const alembicSystem = {
  nodes: [],
  transfers: [],
  levelComplete: false,
};

function createAlembicNode(cfg) {
  return {
    id: cfg.id,
    label: cfg.label,
    x: cfg.x,
    y: cfg.y,
    radius: cfg.radius,
    target: cfg.target,
    progress: 0,
    liquidColor: cfg.liquidColor,
    state: cfg.initialState,
    dependsOn: cfg.dependsOn || [],
    nextNodeId: cfg.nextNodeId,
    flash: 0,
    entryY: cfg.y - cfg.radius - 6,
    exitY: cfg.y + cfg.radius + 6,
  };
}

function initAlembicSystem(levelId) {
  const layout = LEVEL_NODES[levelId] || LEVEL_NODES[1];
  alembicSystem.nodes = layout.map(createAlembicNode);
  alembicSystem.transfers = [];
  alembicSystem.levelComplete = false;
}

function areDependenciesMet(node) {
  if (!node.dependsOn || node.dependsOn.length === 0) {
    return true;
  }
  return node.dependsOn.every((depId) => {
    const dep = alembicSystem.nodes.find((n) => n.id === depId);
    return dep && dep.state === NODE_STATES.COMPLETE;
  });
}

function spawnNodeTransfer(fromNode, toNode) {
  alembicSystem.transfers.push({
    fromX: fromNode.x,
    fromY: fromNode.y,
    toX: toNode.x,
    toY: toNode.y,
    progress: 0,
    color: fromNode.liquidColor,
    targetNodeId: toNode.id,
  });
}

function updateAlembicSystem(dt) {
  for (const node of alembicSystem.nodes) {
    if (node.flash > 0) {
      node.flash = Math.max(0, node.flash - dt * 3);
    }
  }

  // Update node-to-node vapor transfer pulses
  for (let i = alembicSystem.transfers.length - 1; i >= 0; i -= 1) {
    const tr = alembicSystem.transfers[i];
    tr.progress += dt * 1.8;
    if (tr.progress >= 1) {
      const target = alembicSystem.nodes.find((n) => n.id === tr.targetNodeId);
      if (target && target.state === NODE_STATES.LOCKED && areDependenciesMet(target)) {
        target.state = NODE_STATES.ACTIVE;
        target.flash = 1;
      }
      alembicSystem.transfers.splice(i, 1);
    }
  }

  for (const p of vaporSystem.particles) {
    // Only indirect rebounds (bounces > 0) can condense into an active alembic
    if (p.bounces <= 0) {
      continue;
    }

    for (const node of alembicSystem.nodes) {
      if (node.state !== NODE_STATES.ACTIVE || !areDependenciesMet(node)) {
        continue;
      }

      if (collision.circleIntersects(p, node)) {
        node.progress = Math.min(node.target, node.progress + 1);
        node.flash = 1;
        collectElixirForNode(node.id, p);
        spawnImpactSparks(p.x, p.y, node.liquidColor);
        resetVaporParticle(p, false);

        if (node.progress >= node.target) {
          node.state = NODE_STATES.COMPLETE;
          playTone("nodeComplete", 660, 0.28, "sine", 0.18, 120);
          awardObjective(`node:${node.id}`, 250, node.x, node.y - 24, "+250 NODE");
          if (node.nextNodeId) {
            const nextNode = alembicSystem.nodes.find((n) => n.id === node.nextNodeId);
            if (nextNode && nextNode.state === NODE_STATES.LOCKED) {
              spawnNodeTransfer(node, nextNode);
            }
          }
          alembicSystem.levelComplete = alembicSystem.nodes.every(
            (n) => n.state === NODE_STATES.COMPLETE
          );
          if (alembicSystem.levelComplete) {
            handleLevelComplete();
          }
        }
        break;
      }
    }
  }
}

function renderAlembicSystem(ctx) {
  // Draw connection conduits between sequential nodes
  ctx.save();
  for (const node of alembicSystem.nodes) {
    if (!node.nextNodeId) {
      continue;
    }
    const nextNode = alembicSystem.nodes.find((n) => n.id === node.nextNodeId);
    if (!nextNode) {
      continue;
    }
    ctx.strokeStyle =
      node.state === NODE_STATES.COMPLETE ? "#22d3ee" : "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = node.state === NODE_STATES.COMPLETE ? 2.5 : 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(node.x, node.y);
    ctx.lineTo(nextNode.x, nextNode.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Render animated node-to-node vapor transfer pulses
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const tr of alembicSystem.transfers) {
    const x = tr.fromX + (tr.toX - tr.fromX) * tr.progress;
    const y = tr.fromY + (tr.toY - tr.fromY) * tr.progress;
    ctx.fillStyle = tr.color;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Draw each glass alembic chamber
  for (const node of alembicSystem.nodes) {
    const fillRatio = node.progress / node.target;
    const isLocked = node.state === NODE_STATES.LOCKED;
    const isComplete = node.state === NODE_STATES.COMPLETE;

    ctx.save();

    // Chamber glass backdrop
    ctx.fillStyle = "rgba(10, 14, 26, 0.78)";
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();

    // Liquid level clipped inside the glass chamber
    if (fillRatio > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius - 3, 0, Math.PI * 2);
      ctx.clip();

      const liquidHeight = (node.radius * 2 - 6) * fillRatio;
      const liquidTop = node.y + node.radius - 3 - liquidHeight;
      ctx.fillStyle = node.liquidColor;
      ctx.globalAlpha = isComplete ? 0.85 : 0.65;
      ctx.fillRect(
        node.x - node.radius,
        liquidTop,
        node.radius * 2,
        liquidHeight + 4
      );
      ctx.restore();
    }

    // Entry & exit port markers
    ctx.fillStyle = isLocked ? "#475569" : "#a5f3fc";
    ctx.beginPath();
    ctx.arc(node.x, node.entryY, 4, 0, Math.PI * 2);
    ctx.arc(node.x, node.exitY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Crystal-inspired outer border
    ctx.strokeStyle = isComplete
      ? "#34d399"
      : isLocked
      ? "rgba(148, 163, 184, 0.35)"
      : node.flash > 0.1
      ? "#ffffff"
      : node.liquidColor;
    ctx.lineWidth = 2 + node.flash * 2;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Label & activation state text
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e6edf3";
    ctx.font = "bold 11px monospace";
    ctx.fillText(node.label, node.x, node.y - 6);
    ctx.fillStyle = isComplete ? "#34d399" : isLocked ? "#64748b" : "#a5f3fc";
    ctx.font = "10px monospace";
    ctx.fillText(
      isComplete ? "COMPLETE" : `${node.state} ${node.progress}/${node.target}`,
      node.x,
      node.y + 10
    );

    ctx.restore();
  }
}

// ============================================================================
// 4E. FLASK & ELIXIR COLLECTION SYSTEM
// ============================================================================
const LEVEL_FLASKS = Object.freeze({
  1: [
    { id: "f1-1", nodeId: "n1-1", label: "FLASK I", x: 155, y: 505, capacity: 5, elixirColor: "#22d3ee" },
    { id: "f1-2", nodeId: "n1-2", label: "FLASK II", x: 855, y: 505, capacity: 5, elixirColor: "#c084fc" },
  ],
  2: [
    { id: "f2-1", nodeId: "n2-1", label: "FLASK I", x: 135, y: 495, capacity: 5, elixirColor: "#22d3ee" },
    { id: "f2-2", nodeId: "n2-2", label: "FLASK II", x: 500, y: 545, capacity: 5, elixirColor: "#c084fc" },
    { id: "f2-3", nodeId: "n2-3", label: "FLASK III", x: 870, y: 495, capacity: 5, elixirColor: "#10b981" },
  ],
});

const flaskSystem = {
  flasks: [],
  totalScore: 0,
};

const TEMP_THRESHOLDS = Object.freeze({
  MIN: 20,
  WARNING: 60,
  CRITICAL: 85,
  RECOVERY: 55,
  MAX: 100,
});

function createFlask(cfg) {
  return {
    id: cfg.id,
    nodeId: cfg.nodeId,
    label: cfg.label,
    x: cfg.x,
    y: cfg.y,
    width: 44,
    height: 62,
    capacity: cfg.capacity,
    amount: 0,
    displayAmount: 0,
    puritySum: 0,
    purityAvg: 0,
    elixirColor: cfg.elixirColor,
    flash: 0,
    isFull: false,
    temperature: TEMP_THRESHOLDS.MIN,
    tempState: "SAFE",
    overheated: false,
  };
}

function initFlaskSystem(levelId) {
  const layout = LEVEL_FLASKS[levelId] || LEVEL_FLASKS[1];
  flaskSystem.flasks = layout.map(createFlask);
  flaskSystem.totalScore = 0;
}

function getTempState(temp) {
  if (temp >= TEMP_THRESHOLDS.CRITICAL) {
    return "CRITICAL";
  }
  if (temp >= TEMP_THRESHOLDS.WARNING) {
    return "WARNING";
  }
  return "SAFE";
}

function getTempColor(tempState) {
  if (tempState === "CRITICAL") {
    return "#ef4444";
  }
  if (tempState === "WARNING") {
    return "#f59e0b";
  }
  return "#22d3ee";
}

function collectElixirForNode(nodeId, particle) {
  const flask = flaskSystem.flasks.find((f) => f.nodeId === nodeId);
  if (!flask || flask.isFull || flask.amount >= flask.capacity) {
    return false;
  }

  // Prevent collection when overheated
  if (flask.overheated) {
    flask.flash = 0.8;
    playTone("overheat", 180, 0.2, "sawtooth", 0.1, 250);
    spawnImpactSparks(flask.x, flask.y - flask.height * 0.4, "#ef4444");
    return false;
  }

  // Increase temperature on condensation
  flask.temperature = Math.min(TEMP_THRESHOLDS.MAX, flask.temperature + 22);
  flask.tempState = getTempState(flask.temperature);
  if (flask.temperature >= TEMP_THRESHOLDS.CRITICAL) {
    flask.overheated = true;
  }

  const tempPenalty = flask.tempState === "WARNING" ? 10 : flask.tempState === "CRITICAL" ? 20 : 0;
  const purity = Math.max(40, Math.min(100, 65 + particle.bounces * 12 - tempPenalty));

  flask.amount += 1;
  flask.puritySum += purity;
  flask.purityAvg = Math.round(flask.puritySum / flask.amount);
  flask.flash = 1;
  flask.isFull = flask.amount >= flask.capacity;

  const tempBonus = flask.tempState === "SAFE" ? 25 : 0;
  const basePoints = Math.round(100 * (purity / 100)) + tempBonus;
  awardPoints(basePoints, flask.x, flask.y - 36, `+${basePoints} ELIXIR`, flask.elixirColor);
  playTone("collect", 784, 0.16, "sine", 0.14, 70);
  spawnImpactSparks(flask.x, flask.y - flask.height * 0.35, flask.elixirColor);
  return true;
}

function updateFlaskSystem(dt) {
  let peakFlask = flaskSystem.flasks[0] || null;

  for (const flask of flaskSystem.flasks) {
    if (flask.flash > 0) {
      flask.flash = Math.max(0, flask.flash - dt * 3);
    }
    flask.displayAmount += (flask.amount - flask.displayAmount) * Math.min(1, dt * 6);

    // Gradual cooling
    flask.temperature = Math.max(TEMP_THRESHOLDS.MIN, flask.temperature - dt * 11);
    if (flask.overheated && flask.temperature <= TEMP_THRESHOLDS.RECOVERY) {
      flask.overheated = false;
    }
    flask.tempState = getTempState(flask.temperature);
    if (flask.tempState !== "SAFE" && Math.random() < dt * 2.5) {
      spawnImpactSparks(
        flask.x + (Math.random() - 0.5) * 18,
        flask.y - flask.height * 0.5,
        getTempColor(flask.tempState)
      );
    }

    if (peakFlask && flask.temperature > peakFlask.temperature) {
      peakFlask = flask;
    }
  }

  const hudTemp = document.getElementById("hud-temp-label");
  if (hudTemp && peakFlask) {
    const rounded = Math.round(peakFlask.temperature);
    const statusText = peakFlask.overheated ? "OVERHEATED" : peakFlask.tempState;
    hudTemp.textContent = `TEMP: ${rounded}°C [${statusText}]`;
    hudTemp.className = `temp-${peakFlask.tempState.toLowerCase()}`;
  }
}

function renderFlaskSystem(ctx) {
  for (const flask of flaskSystem.flasks) {
    const halfW = flask.width * 0.5;
    const halfH = flask.height * 0.5;
    const fillRatio = flask.displayAmount / flask.capacity;

    ctx.save();

    // Link line to corresponding alembic node
    const linkedNode = alembicSystem.nodes.find((n) => n.id === flask.nodeId);
    if (linkedNode) {
      ctx.strokeStyle = flask.amount > 0 ? flask.elixirColor : "rgba(148, 163, 184, 0.2)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(linkedNode.x, linkedNode.exitY);
      ctx.lineTo(flask.x, flask.y - halfH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Transparent glass flask body
    ctx.fillStyle = "rgba(12, 18, 34, 0.72)";
    ctx.beginPath();
    ctx.moveTo(flask.x - 10, flask.y - halfH);
    ctx.lineTo(flask.x + 10, flask.y - halfH);
    ctx.lineTo(flask.x + 10, flask.y - halfH + 14);
    ctx.lineTo(flask.x + halfW, flask.y + halfH - 8);
    ctx.lineTo(flask.x + halfW - 6, flask.y + halfH);
    ctx.lineTo(flask.x - halfW + 6, flask.y + halfH);
    ctx.lineTo(flask.x - halfW, flask.y + halfH - 8);
    ctx.lineTo(flask.x - 10, flask.y - halfH + 14);
    ctx.closePath();
    ctx.fill();

    // Animated elixir liquid clipped inside flask
    if (fillRatio > 0.01) {
      ctx.save();
      ctx.clip();
      const liquidH = (flask.height - 14) * fillRatio;
      const liquidTop = flask.y + halfH - liquidH;
      ctx.fillStyle = flask.elixirColor;
      ctx.globalAlpha = flask.isFull ? 0.88 : 0.7;
      ctx.fillRect(flask.x - halfW, liquidTop, flask.width, liquidH + 2);
      ctx.restore();
    }

    // Crystal-inspired flask border
    ctx.strokeStyle = flask.flash > 0.1 ? "#ffffff" : flask.elixirColor;
    ctx.lineWidth = 1.6 + flask.flash * 1.5;
    ctx.stroke();

    // Labels: Flask name, capacity, purity, and temperature bar
    const tempColor = getTempColor(flask.tempState);
    const tempRatio = (flask.temperature - TEMP_THRESHOLDS.MIN) / (TEMP_THRESHOLDS.MAX - TEMP_THRESHOLDS.MIN);
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(flask.x - 20, flask.y + halfH + 3, 40, 4);
    ctx.fillStyle = tempColor;
    ctx.fillRect(flask.x - 20, flask.y + halfH + 3, 40 * Math.max(0, Math.min(1, tempRatio)), 4);

    ctx.textAlign = "center";
    ctx.fillStyle = flask.overheated ? "#ef4444" : "#e6edf3";
    ctx.font = "bold 10px monospace";
    ctx.fillText(
      flask.overheated
        ? `${flask.label} [HOT!]`
        : flask.isFull
        ? `${flask.label} [FULL]`
        : `${flask.label} ${flask.amount}/${flask.capacity}`,
      flask.x,
      flask.y + halfH + 17
    );
    ctx.fillStyle = "#a5f3fc";
    ctx.font = "9px monospace";
    ctx.fillText(`PURITY: ${flask.purityAvg}%`, flask.x, flask.y + halfH + 28);

    ctx.restore();
  }
}

// ============================================================================
// 4F. RESONANT CRYSTAL SHARD HAZARD SYSTEM (LEVEL 2+)
// ============================================================================
const HAZARD_STATES = Object.freeze({
  DORMANT: "DORMANT",
  WARNING: "WARNING",
  ACTIVE: "ACTIVE",
  RECOVERY: "RECOVERY",
});

const LEVEL_HAZARDS = Object.freeze({
  1: [],
  2: [
    { id: "h2-1", x: 470, y: 270, radius: 26, phase: 0.0 },
    { id: "h2-2", x: 640, y: 390, radius: 26, phase: 1.7 },
    { id: "h2-3", x: 345, y: 420, radius: 24, phase: 3.1 },
  ],
});

const hazardSystem = {
  shards: [],
  disruptions: 0,
  maxDisruptions: 12,
};

function createResonantShard(cfg) {
  return {
    id: cfg.id,
    x: cfg.x,
    y: cfg.y,
    radius: cfg.radius,
    cycleTime: 5.0,
    timer: cfg.phase % 5.0,
    state: HAZARD_STATES.DORMANT,
    hitFlash: 0,
  };
}

function initHazardSystem(levelId) {
  const hasHazards = state.activeLevelConfig ? state.activeLevelConfig.hasHazards : false;
  const layout = hasHazards ? LEVEL_HAZARDS[levelId] || [] : [];
  hazardSystem.shards = layout.map(createResonantShard);
  hazardSystem.disruptions = 0;
}

function updateHazardSystem(dt) {
  if (hazardSystem.shards.length === 0) {
    return;
  }

  for (const shard of hazardSystem.shards) {
    shard.timer = (shard.timer + dt) % shard.cycleTime;
    if (shard.hitFlash > 0) {
      shard.hitFlash = Math.max(0, shard.hitFlash - dt * 3.5);
    }

    if (shard.timer < 2.0) {
      shard.state = HAZARD_STATES.DORMANT;
    } else if (shard.timer < 3.2) {
      shard.state = HAZARD_STATES.WARNING;
    } else if (shard.timer < 4.5) {
      shard.state = HAZARD_STATES.ACTIVE;
    } else {
      shard.state = HAZARD_STATES.RECOVERY;
    }

    if (shard.state === HAZARD_STATES.ACTIVE) {
      for (const p of vaporSystem.particles) {
        if (collision.circleIntersects(p, shard)) {
          shard.hitFlash = 1;
          hazardSystem.disruptions += 1;
          spawnImpactSparks(p.x, p.y, "#e879f9");
          resetVaporParticle(p, false);
          if (hazardSystem.disruptions >= hazardSystem.maxDisruptions) {
            handleGameOver("VAPOR DESTABILIZED BY RESONANT CRYSTAL SHARDS");
            return;
          }
        }
      }
    }
  }
}

function renderHazardSystem(ctx) {
  if (hazardSystem.shards.length === 0) {
    return;
  }

  for (const shard of hazardSystem.shards) {
    ctx.save();

    // Cyan warning indicator ring
    if (shard.state === HAZARD_STATES.WARNING) {
      const warnPulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 14);
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.45 + warnPulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(shard.x, shard.y, shard.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active magenta/violet energy wave
    if (shard.state === HAZARD_STATES.ACTIVE) {
      const wave = (state.elapsedTime * 2) % 1;
      ctx.strokeStyle = `rgba(232, 121, 249, ${1 - wave})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(shard.x, shard.y, shard.radius + wave * 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crystal shard diamond body
    const r = shard.radius * 0.72;
    ctx.fillStyle =
      shard.state === HAZARD_STATES.ACTIVE
        ? "#c026d3"
        : shard.state === HAZARD_STATES.WARNING
        ? "#7e22ce"
        : "rgba(88, 28, 135, 0.55)";
    ctx.beginPath();
    ctx.moveTo(shard.x, shard.y - r);
    ctx.lineTo(shard.x + r * 0.75, shard.y);
    ctx.lineTo(shard.x, shard.y + r);
    ctx.lineTo(shard.x - r * 0.75, shard.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle =
      shard.hitFlash > 0.1
        ? "#ffffff"
        : shard.state === HAZARD_STATES.ACTIVE
        ? "#f0abfc"
        : shard.state === HAZARD_STATES.WARNING
        ? "#22d3ee"
        : "#a855f7";
    ctx.lineWidth = 1.6 + shard.hitFlash * 1.4;
    ctx.stroke();

    ctx.restore();
  }
}

// ============================================================================
// 4G. CENTRALIZED SCORING & PROGRESSION SYSTEM
// ============================================================================
const PROGRESS_STORAGE_KEY = "geode_alembic_progress";

const scoreSystem = {
  currentScore: 0,
  displayScore: 0,
  unlockedLevel: 1,
  levelScores: { 1: 0, 2: 0 },
  awardedObjectives: new Set(),
  floatingTexts: [],
};

function loadProgression() {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return;
    }
    if (typeof parsed.unlockedLevel === "number" && parsed.unlockedLevel >= 1) {
      scoreSystem.unlockedLevel = Math.min(LEVELS.length, Math.floor(parsed.unlockedLevel));
    }
    if (parsed.levelScores && typeof parsed.levelScores === "object") {
      scoreSystem.levelScores = { ...scoreSystem.levelScores, ...parsed.levelScores };
    }
    if (typeof parsed.soundEnabled === "boolean") {
      state.soundEnabled = parsed.soundEnabled;
    }
    if (typeof parsed.volume === "number" && !Number.isNaN(parsed.volume)) {
      audioSystem.volume = collision.clamp(parsed.volume, 0, 1);
    }
  } catch {
    // Ignore corrupted storage and fall back to defaults
  }
}

function saveProgression() {
  try {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        unlockedLevel: scoreSystem.unlockedLevel,
        levelScores: scoreSystem.levelScores,
        soundEnabled: state.soundEnabled,
        volume: audioSystem.volume,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function resetProgression() {
  if (!window.confirm("Reset all unlocked levels and high scores?")) {
    return;
  }
  scoreSystem.unlockedLevel = 1;
  scoreSystem.levelScores = { 1: 0, 2: 0 };
  saveProgression();
  refreshLevelButtons();
}

function initScoreForLevel() {
  scoreSystem.currentScore = 0;
  scoreSystem.displayScore = 0;
  scoreSystem.awardedObjectives.clear();
  scoreSystem.floatingTexts = [];
}

function awardPoints(points, x, y, label, color = "#a5f3fc") {
  if (points <= 0) {
    return;
  }
  scoreSystem.currentScore += points;
  flaskSystem.totalScore = scoreSystem.currentScore;
  if (typeof x === "number" && typeof y === "number") {
    scoreSystem.floatingTexts.push({
      x,
      y,
      text: label || `+${points}`,
      color,
      life: 0,
      maxLife: 1.0,
    });
  }
}

function awardObjective(objectiveKey, points, x, y, label, color = "#34d399") {
  if (scoreSystem.awardedObjectives.has(objectiveKey)) {
    return false;
  }
  scoreSystem.awardedObjectives.add(objectiveKey);
  awardPoints(points, x, y, label, color);
  return true;
}

function updateScoreSystem(dt) {
  scoreSystem.displayScore +=
    (scoreSystem.currentScore - scoreSystem.displayScore) * Math.min(1, dt * 10);

  for (let i = scoreSystem.floatingTexts.length - 1; i >= 0; i -= 1) {
    const ft = scoreSystem.floatingTexts[i];
    ft.life += dt;
    ft.y -= 28 * dt;
    if (ft.life >= ft.maxLife) {
      scoreSystem.floatingTexts.splice(i, 1);
    }
  }
}

function renderScoreSystem(ctx) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 12px monospace";
  for (const ft of scoreSystem.floatingTexts) {
    const alpha = 1 - ft.life / ft.maxLife;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}

// ============================================================================
// 4H. WEB AUDIO & AMBIENT SOUND SYSTEM
// ============================================================================
const audioSystem = {
  ctx: null,
  masterGain: null,
  ambientOsc: null,
  volume: 0.7,
  lastPlayed: {},
};

function ensureAudioContext() {
  if (!audioSystem.ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    audioSystem.ctx = new AudioCtx();
    audioSystem.masterGain = audioSystem.ctx.createGain();
    audioSystem.masterGain.gain.value = state.soundEnabled ? audioSystem.volume : 0;
    audioSystem.masterGain.connect(audioSystem.ctx.destination);
  }
  if (audioSystem.ctx.state === "suspended") {
    audioSystem.ctx.resume().catch(() => {});
  }
  return audioSystem.ctx;
}

function setMasterVolume(normalized) {
  audioSystem.volume = collision.clamp(normalized, 0, 1);
  if (audioSystem.masterGain && audioSystem.ctx) {
    audioSystem.masterGain.gain.setTargetAtTime(
      state.soundEnabled ? audioSystem.volume : 0,
      audioSystem.ctx.currentTime,
      0.02
    );
  }
}

function startAmbientAudio() {
  const ctx = ensureAudioContext();
  if (!ctx || audioSystem.ambientOsc) {
    return;
  }
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = 65.41; // Deep C2 cave drone
  gain.gain.value = 0.06;
  osc.connect(gain);
  gain.connect(audioSystem.masterGain);
  osc.start();
  audioSystem.ambientOsc = osc;
}

function playTone(key, freq, duration, type = "sine", gainVal = 0.14, cooldownMs = 65) {
  if (!state.soundEnabled) {
    return;
  }
  const nowMs = performance.now();
  if (audioSystem.lastPlayed[key] && nowMs - audioSystem.lastPlayed[key] < cooldownMs) {
    return;
  }
  audioSystem.lastPlayed[key] = nowMs;

  const ctx = ensureAudioContext();
  if (!ctx || !audioSystem.masterGain) {
    return;
  }
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  gain.gain.setValueAtTime(gainVal, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioSystem.masterGain);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

// ============================================================================
// 5. UPDATE LOGIC
// ============================================================================
function update(dt) {
  state.frameCount += 1;
  state.elapsedTime += dt;

  updateEnvironment(dt);

  // Placeholder state machine routing for future phases
  switch (state.current) {
    case GAME_STATES.BOOT:
      state.current = GAME_STATES.TITLE;
      break;
    case GAME_STATES.TITLE:
      break;
    case GAME_STATES.PLAYING:
      handleGameplayKeyboardInput(dt);
      updateVaporSystem(dt);
      updateBumperSystem(dt);
      updateAlembicSystem(dt);
      updateFlaskSystem(dt);
      updateHazardSystem(dt);
      updateScoreSystem(dt);
      updateHud();
      break;
    case GAME_STATES.PAUSED:
    case GAME_STATES.GAME_OVER:
    default:
      break;
  }

  clearFrameInput();
}

// ============================================================================
// 6. RENDERING LOGIC
// ============================================================================
function renderFoundationOverlay(ctx) {
  if (state.current === GAME_STATES.PAUSED) {
    ctx.save();
    ctx.fillStyle = "rgba(6, 8, 16, 0.65)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#a5f3fc";
    ctx.font = "bold 34px system-ui, sans-serif";
    ctx.fillText("PAUSED", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 14);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "14px monospace";
    ctx.fillText("PRESS P OR SPACE TO RESUME  |  R TO RESTART  |  ESC FOR MENU", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 22);
    ctx.restore();
    return;
  }

  if (state.current !== GAME_STATES.PLAYING) {
    return;
  }

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const activeLevel = LEVELS.find((lvl) => lvl.id === state.selectedLevel) || LEVELS[0];
  ctx.fillStyle = CONFIG.COLORS.MUTED;
  ctx.font = "13px monospace";
  ctx.fillText(
    `${activeLevel.objective}  |  SCORE: ${Math.round(scoreSystem.displayScore)}  |  FPS: ${state.fps}`,
    CONFIG.WIDTH / 2,
    CONFIG.HEIGHT - 24
  );

  ctx.restore();
}

// ============================================================================
// 7. MENU & STATE MANAGEMENT
// ============================================================================
function setMenuView(viewName) {
  state.menuView = viewName;
  const panels = {
    main: document.getElementById("menu-main"),
    levels: document.getElementById("menu-levels"),
    howto: document.getElementById("menu-howto"),
    settings: document.getElementById("menu-settings"),
    about: document.getElementById("menu-about"),
  };

  Object.entries(panels).forEach(([key, panel]) => {
    if (panel) {
      panel.classList.toggle("active", key === viewName);
    }
  });
}

function setGameState(nextState) {
  state.current = nextState;
  const menuOverlay = document.getElementById("menu-overlay");
  const hudOverlay = document.getElementById("hud-overlay");
  const completeOverlay = document.getElementById("level-complete-overlay");
  const gameOverOverlay = document.getElementById("game-over-overlay");

  const isTitle = nextState === GAME_STATES.TITLE;
  if (menuOverlay) {
    menuOverlay.classList.toggle("active", isTitle);
  }
  if (hudOverlay) {
    hudOverlay.classList.toggle("active", nextState === GAME_STATES.PLAYING);
  }
  if (completeOverlay) {
    completeOverlay.classList.toggle("active", nextState === GAME_STATES.LEVEL_COMPLETE);
  }
  if (gameOverOverlay) {
    gameOverOverlay.classList.toggle("active", nextState === GAME_STATES.GAME_OVER);
  }
  if (isTitle) {
    setMenuView("main");
  }
}

function handleGameOver(reason) {
  const reasonEl = document.getElementById("gameover-reason");
  if (reasonEl && reason) {
    reasonEl.textContent = reason;
  }
  setGameState(GAME_STATES.GAME_OVER);
}

function handleLevelComplete() {
  playTone("levelComplete", 880, 0.45, "triangle", 0.2, 300);
  awardObjective(
    `level:${state.selectedLevel}:complete`,
    500,
    CONFIG.WIDTH / 2,
    CONFIG.HEIGHT / 2,
    "+500 LEVEL CLEAR"
  );

  const prevBest = scoreSystem.levelScores[state.selectedLevel] || 0;
  scoreSystem.levelScores[state.selectedLevel] = Math.max(prevBest, scoreSystem.currentScore);
  if (state.selectedLevel >= scoreSystem.unlockedLevel && state.selectedLevel < LEVELS.length) {
    scoreSystem.unlockedLevel = state.selectedLevel + 1;
  }
  saveProgression();
  refreshLevelButtons();

  const flasks = flaskSystem.flasks;
  const avgPurity = flasks.length
    ? Math.round(flasks.reduce((sum, f) => sum + f.purityAvg, 0) / flasks.length)
    : 0;

  const completeTitle = document.getElementById("complete-title");
  const completeStats = document.getElementById("complete-stats");
  const btnNext = document.getElementById("btn-next-level");

  if (completeTitle && state.activeLevelConfig) {
    completeTitle.textContent = `${state.activeLevelConfig.name} COMPLETE`;
  }
  if (completeStats) {
    completeStats.textContent = `SCORE: ${scoreSystem.currentScore}  |  BEST: ${scoreSystem.levelScores[state.selectedLevel]}  |  AVG PURITY: ${avgPurity}%`;
  }
  if (btnNext) {
    const hasNext = LEVELS.some((lvl) => lvl.id === state.selectedLevel + 1);
    btnNext.style.display = hasNext ? "block" : "none";
  }

  setGameState(GAME_STATES.LEVEL_COMPLETE);
}

function updateHud() {
  const scoreEl = document.getElementById("hud-score-label");
  const nodesEl = document.getElementById("hud-nodes-label");
  const purityEl = document.getElementById("hud-purity-label");
  const hazardEl = document.getElementById("hud-hazard-label");

  if (scoreEl) {
    scoreEl.textContent = `SCORE: ${Math.round(scoreSystem.displayScore)}`;
  }

  if (nodesEl) {
    const doneCount = alembicSystem.nodes.filter((n) => n.state === NODE_STATES.COMPLETE).length;
    nodesEl.textContent = `NODES: ${doneCount}/${alembicSystem.nodes.length}`;
  }

  if (purityEl) {
    const activeFlasks = flaskSystem.flasks.filter((f) => f.amount > 0);
    const avgPurity = activeFlasks.length
      ? Math.round(activeFlasks.reduce((s, f) => s + f.purityAvg, 0) / activeFlasks.length)
      : 0;
    purityEl.textContent = `PURITY: ${avgPurity}%`;
  }

  if (hazardEl) {
    const hasHazards = state.activeLevelConfig ? state.activeLevelConfig.hasHazards : false;
    hazardEl.style.display = hasHazards ? "inline-block" : "none";
    if (hasHazards) {
      hazardEl.textContent = `SHARDS: ${hazardSystem.shards.length} (${hazardSystem.disruptions}/${hazardSystem.maxDisruptions})`;
    }
  }
}

function loadLevel(levelId) {
  const levelConfig = LEVELS.find((lvl) => lvl.id === levelId) || LEVELS[0];
  state.selectedLevel = levelConfig.id;
  state.activeLevelConfig = levelConfig;
  state.entities = [];
  initVaporSystem();
  initBumperSystem(levelConfig.id);
  initAlembicSystem(levelConfig.id);
  initFlaskSystem(levelConfig.id);
  initHazardSystem(levelConfig.id);
  initScoreForLevel();

  const hudLabel = document.getElementById("hud-level-label");
  if (hudLabel) {
    hudLabel.textContent = levelConfig.name;
  }
}

function startGame(levelId) {
  startAmbientAudio();
  loadLevel(levelId);
  setGameState(GAME_STATES.PLAYING);
}

function toggleSound() {
  state.soundEnabled = !state.soundEnabled;
  setMasterVolume(audioSystem.volume);
  saveProgression();
  const soundBtn = document.getElementById("btn-sound-toggle");
  if (soundBtn) {
    soundBtn.textContent = `SOUND: ${state.soundEnabled ? "ON" : "OFF"}`;
    soundBtn.setAttribute("aria-pressed", String(state.soundEnabled));
  }
}

function refreshLevelButtons() {
  const levelList = document.getElementById("level-list");
  if (!levelList) {
    return;
  }
  levelList.innerHTML = "";
  LEVELS.forEach((level) => {
    const isUnlocked = level.id <= scoreSystem.unlockedLevel;
    const best = scoreSystem.levelScores[level.id] || 0;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "crystal-btn";
    btn.disabled = !isUnlocked;
    btn.textContent = isUnlocked
      ? `${level.name}${best > 0 ? ` (BEST: ${best})` : ""}`
      : `${level.name} [LOCKED]`;
    if (isUnlocked) {
      btn.addEventListener("click", () => startGame(level.id));
    }
    levelList.appendChild(btn);
  });
}

function initMenu() {
  const btnPlay = document.getElementById("btn-play");
  const btnLevels = document.getElementById("btn-levels");
  const btnHowTo = document.getElementById("btn-howto");
  const btnSettings = document.getElementById("btn-settings");
  const btnAbout = document.getElementById("btn-about");
  const btnSound = document.getElementById("btn-sound-toggle");
  const volumeSlider = document.getElementById("volume-slider");
  const btnResetProgress = document.getElementById("btn-reset-progress");
  const btnHudMenu = document.getElementById("btn-hud-menu");
  const btnNextLevel = document.getElementById("btn-next-level");
  const btnRestartLevel = document.getElementById("btn-restart-level");
  const btnCompleteMenu = document.getElementById("btn-complete-menu");
  const btnRetryLevel = document.getElementById("btn-retry-level");
  const btnGameOverMenu = document.getElementById("btn-gameover-menu");
  const levelList = document.getElementById("level-list");

  if (btnPlay) {
    btnPlay.addEventListener("click", () => startGame(state.selectedLevel));
  }
  if (btnLevels) {
    btnLevels.addEventListener("click", () => setMenuView("levels"));
  }
  if (btnHowTo) {
    btnHowTo.addEventListener("click", () => setMenuView("howto"));
  }
  if (btnSettings) {
    btnSettings.addEventListener("click", () => setMenuView("settings"));
  }
  if (btnAbout) {
    btnAbout.addEventListener("click", () => setMenuView("about"));
  }
  if (btnSound) {
    btnSound.textContent = `SOUND: ${state.soundEnabled ? "ON" : "OFF"}`;
    btnSound.setAttribute("aria-pressed", String(state.soundEnabled));
    btnSound.addEventListener("click", toggleSound);
  }
  if (volumeSlider) {
    volumeSlider.value = String(Math.round(audioSystem.volume * 100));
    volumeSlider.addEventListener("input", (e) => {
      setMasterVolume(Number(e.target.value) / 100);
      saveProgression();
    });
  }
  if (btnResetProgress) {
    btnResetProgress.addEventListener("click", resetProgression);
  }
  if (btnHudMenu) {
    btnHudMenu.addEventListener("click", () => setGameState(GAME_STATES.TITLE));
  }
  if (btnNextLevel) {
    btnNextLevel.addEventListener("click", () => startGame(state.selectedLevel + 1));
  }
  if (btnRestartLevel) {
    btnRestartLevel.addEventListener("click", () => startGame(state.selectedLevel));
  }
  if (btnCompleteMenu) {
    btnCompleteMenu.addEventListener("click", () => setGameState(GAME_STATES.TITLE));
  }
  if (btnRetryLevel) {
    btnRetryLevel.addEventListener("click", () => startGame(state.selectedLevel));
  }
  if (btnGameOverMenu) {
    btnGameOverMenu.addEventListener("click", () => setGameState(GAME_STATES.TITLE));
  }

  document.querySelectorAll("[data-back]").forEach((btn) => {
    btn.addEventListener("click", () => setMenuView(btn.dataset.back || "main"));
  });

  if (levelList) {
    refreshLevelButtons();
  }

  setGameState(GAME_STATES.TITLE);
}

function renderGameplayLayer(ctx) {
  if (state.current !== GAME_STATES.PLAYING || !state.activeLevelConfig) {
    return;
  }

  // Dedicated gameplay rendering layer (entities & level-specific atmosphere)
  ctx.save();
  ctx.strokeStyle = state.activeLevelConfig.accentColor;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 48, CONFIG.WIDTH - 36, CONFIG.HEIGHT - 66);
  ctx.restore();

  renderVaporSystem(ctx);
  renderBumperSystem(ctx);
  renderAlembicSystem(ctx);
  renderFlaskSystem(ctx);
  renderHazardSystem(ctx);
  renderScoreSystem(ctx);
}

function render(ctx) {
  renderEnvironmentBackground(ctx);
  renderGameplayLayer(ctx);
  renderEnvironmentForeground(ctx);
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

    state.fpsAccumulator += state.deltaTime;
    state.fpsFrames += 1;
    if (state.fpsAccumulator >= 1) {
      state.fps = state.fpsFrames;
      state.fpsAccumulator = 0;
      state.fpsFrames = 0;
    }

    update(state.deltaTime);
    render(ctx);

    state.rafId = window.requestAnimationFrame(gameLoop);
  }

  return gameLoop;
}

// ============================================================================
// 9. CANVAS RESIZING & INITIALIZATION
// ============================================================================
function resizeCanvas(canvas, ctx) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.dpr = dpr;
  canvas.width = CONFIG.WIDTH * dpr;
  canvas.height = CONFIG.HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function init() {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    throw new Error("Could not find #game-canvas element.");
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D rendering context.");
  }

  resizeCanvas(canvas, ctx);
  window.addEventListener("resize", () => resizeCanvas(canvas, ctx));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (state.current === GAME_STATES.PLAYING) {
        setGameState(GAME_STATES.PAUSED);
      }
    } else {
      state.lastTimestamp = 0;
    }
  });

  loadProgression();
  initEnvironment();
  initInput(canvas);
  initMenu();

  if (state.rafId !== null) {
    window.cancelAnimationFrame(state.rafId);
  }
  const loop = createGameLoop(ctx);
  state.rafId = window.requestAnimationFrame(loop);
}

window.addEventListener("DOMContentLoaded", init);
