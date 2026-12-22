# GEODE ALEMBIC

A 2D HTML5 Canvas arcade game foundation built for modular, multi-phase development.

## Project Structure

- `index.html` — Entry point containing the responsive game container and `<canvas>` element.
- `style.css` — Responsive aspect-ratio-locked layout (`1000x600`) and dark presentation styling.
- `script.js` — Core engine foundation with configuration, state management, input handling, update loop, rendering pipeline, and `requestAnimationFrame` loop.
- `assets/images/` — Directory for future sprite sheets, backgrounds, and UI graphics.
- `assets/sounds/` — Directory for future sound effects and music.

## Technical Foundation

- **Logical Resolution:** `1000x600`
- **Loop:** `window.requestAnimationFrame` with clamped `deltaTime` and FPS tracking
- **Architecture:** Separated `input`, `update(dt)`, and `render(ctx)` modules

## Running Locally

Open `index.html` directly in a modern web browser, or serve the directory with any static file server.
