# GEODE ALEMBIC (v1.0.0)

A 2D HTML5 Canvas fantasy arcade puzzle-routing game set inside a glowing underground crystalline geode cavern.

## Game Description

In **GEODE ALEMBIC**, you channel arcane vapor from a crystal emitter through angled quartz bumpers into interconnected glass alembic chambers. By routing vapor indirectly, managing flask temperatures, and avoiding resonant crystal hazards, you distill pure alchemical elixir to unlock deeper caverns.

## Gameplay Objective

- Route vapor particles through angled quartz bumpers so they rebound indirectly into active alembic nodes.
- Fill each alembic node to complete condensation and unlock the next node in the sequence.
- Collect elixir in linked flasks while keeping flask temperatures in the safe zone for maximum purity and score.
- Complete all required nodes in **Level 1** to unlock **Level 2**.

## Core Features

- **Underground Crystalline Environment:** Multi-layered offscreen-cached cavern silhouettes, glowing purple/violet/cyan/emerald crystal clusters, animated facet reflections, and floating dust particles.
- **Physics-Based Vapor & Quartz Bumpers:** Pooled vapor particles with gravity, glowing trails, and oriented-rectangle collision/rebound physics.
- **Multi-Node Alembic Condensation:** Sequential node activation (`LOCKED` -> `ACTIVE` -> `COMPLETE`) with animated node-to-node vapor transfers.
- **Flasks, Purity & Temperature Management:** Animated liquid filling, bounce-based purity calculation, and `SAFE` / `WARNING` / `CRITICAL` (`OVERHEATED`) temperature states with gradual cooling and recovery.
- **Resonant Crystal Shards (Level 2):** Staggered `DORMANT` -> `WARNING` -> `ACTIVE` -> `RECOVERY` hazards that disrupt vapor on contact.
- **Arcade Scoring & Persistence:** Centralized `scoreSystem` with floating bonus indicators, `localStorage` high scores, level unlocking, and audio settings persistence.
- **Web Audio Synthesizer:** Procedural ambient cave drone and rate-limited crystal/alembic/elixir SFX with mute toggle and master volume slider.

## Levels

- **Level 1: Crystal Apprentice** — Single-screen introductory stage with 2 connected alembic nodes, 4 angled quartz bumpers, and no active resonant shard hazards.
- **Level 2: Resonant Geode** — Advanced stage with 3 interconnected alembic nodes, 5 angled quartz bumpers, and 3 active resonant crystal shard hazards (12 disruptions trigger Resonant Overload).

## Game Controls

### Mouse / Pointer
- **Hover:** Highlight interactive quartz bumpers.
- **Click:** Select a bumper and rotate it.
- **Drag & Release:** Reposition a selected bumper within the cavern arena.

### Keyboard
- **Arrow Left / Right** or **A / D:** Rotate the selected bumper.
- **Arrow Up / Down** or **W / S:** Cycle between bumpers.
- **Space:** Start game (menu), rotate selected bumper (playing), resume (paused), or restart (win/lose).
- **P:** Pause / Resume.
- **R:** Restart current level.
- **Escape:** Return to Main Menu.

## Gameplay Rules

1. Direct vapor paths (`0` bumper rebounds) do not condense into alembic nodes; vapor must rebound off at least one quartz bumper.
2. Overheated flasks (`>= 85°C`) temporarily reject elixir collection until they cool to `<= 55°C`.
3. Completing all alembic nodes in a level awards a completion bonus and unlocks the next level.

## Technology Stack

- **HTML5** (`index.html`)
- **CSS3** (`style.css`) — Responsive `1000x600` aspect-ratio container and crystal-themed UI overlays
- **Vanilla JavaScript (ES6+)** (`script.js`) — HTML5 Canvas 2D rendering, `requestAnimationFrame` delta-time loop, Web Audio API, and `localStorage` persistence

## Installation & Setup

No build tools or package dependencies are required. Clone or download the repository to your local machine.

## How to Run Locally

Open `index.html` directly in a modern web browser, or serve the project directory with any static file server (e.g., VS Code Live Server or `npx serve .`).

## Project Folder Structure

```text
Geode Alembic/
├── index.html        # Entry point, canvas container, menu, HUD, and overlays
├── style.css         # Responsive layout and crystal-themed UI styling
├── script.js         # Game engine, environment, physics, audio, HUD, and state
├── README.md         # Project documentation
└── assets/
    ├── images/       # Reserved for future sprite/image assets
    └── sounds/       # Reserved for future external audio assets
```

## Screenshots

_Screenshots placeholder: Add gameplay captures of the Main Menu, Level 1: Crystal Apprentice, and Level 2: Resonant Geode here._

## Known Limitations

- Audio synthesis uses the browser Web Audio API and requires a user interaction (e.g., clicking `PLAY`) to unlock audio playback in modern browsers.
- Progression and settings are stored locally in `localStorage` (`geode_alembic_progress`).

## Release Notes

### v1.0.0
- Public release of **GEODE ALEMBIC** with two complete playable levels (**Level 1: Crystal Apprentice** and **Level 2: Resonant Geode**).
- Added `v1.0.0` version badge and **About / Credits** menu section.
- Includes full keyboard/mouse controls, multi-node alembic condensation, flask purity & temperature management, resonant crystal hazards, Web Audio SFX, and `localStorage` progression.
