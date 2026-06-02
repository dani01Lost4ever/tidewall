# TIDEWALL

A tide-driven **lane-defense** game (Plants vs. Zombies–style) with a pixel-art coastal theme.
You defend a lighthouse on the **left** from sea creatures emerging on the **right** and marching
down the lanes toward it.

## The hook: the TIDE

A waterline oscillates across the board's columns on a repeating timer. Each cell is **DRY** or
**FLOODED** depending on where the waterline currently sits. Every defender has a **habitat**:

| Habitat | Works on | Slice unit |
| --- | --- | --- |
| **Land** | dry cells only | Oyster (producer), Harpooner (shooter) |
| **Water** | flooded cells only | Netter (snarer / slow) |
| **Amphibious** | both | _(reserved for later content)_ |

A land defender that the tide floods goes **inert** (disabled) until the water recedes — but it stays
alive and still blocks the lane. The strategy is planning placements around the tide schedule.

## Stack

- **Phaser 4** (WebGL renderer) for rendering, input, and the game loop.
- **TypeScript** (strict) for everything.
- **Vite** for dev/build, **Vitest** for headless unit tests, **ESLint** + **Prettier** for hygiene.

## Architecture in one paragraph

The game logic lives in a **pure-TypeScript core** (`src/core/`) that **never imports Phaser** and is
fully unit-testable in Node — including the tide. Phaser is a thin **view layer** (`src/view/`,
`src/scenes/`) that reads core state each frame and renders it. The core advances in a
**fixed timestep** (`world.step(dtMs)`); the view drives it with a delta accumulator. An ESLint rule
mechanically forbids `phaser` imports, DOM access, `Date.now()`, and `Math.random()` inside `src/core`.

```
src/
  config/   data-driven content: defenders, enemies, waves, tide, board
  core/     pure simulation (grid + terrain, tide, economy, entities, systems, World)
  view/     Phaser render helpers (coords, palette, sprite pools, renderers)
  scenes/   Boot, Preload, Menu, Game, Hud
  ui/       shared input state (defender selection)
```

See `docs`/the architecture plan for the full data model and tick order.

## Getting started

```bash
npm install      # install dependencies (includes Phaser 4)
npm run dev      # start the dev server, then open the printed URL
```

## How to play

1. Click a defender in the top palette to select it (cost shown in pearls).
2. Click a board cell to place it — if you can afford it and the cell is empty.
3. **Oyster** generates pearl drops on dry land — click the pearls to bank them.
4. **Harpooner** fires down its lane while on dry land; it goes inert when flooded.
5. **Netter** slows enemies in its lane while its cell is flooded; inert when dry.
6. Watch the **tide gauge**: as the water rises and falls, your land and water defenders trade off.
7. Survive the wave to win. If a creature reaches the lighthouse, it's game over.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload. |
| `npm run build` | Type-check, then produce a production build in `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm test` | Run the headless core unit tests once (Vitest, Node env). |
| `npm run test:watch` | Run the tests in watch mode. |
| `npm run typecheck` | `tsc --noEmit` strict type-check. |
| `npm run lint` | ESLint (includes the core-purity guard). |
| `npm run format` | Prettier write. |

## Phaser 4 reference

Implementation follows the official AI-agent skill docs shipped with Phaser at
`node_modules/phaser/skills/<subsystem>/` (e.g. `game-setup-and-config`, `scenes`,
`scale-and-responsive`, `graphics-and-shapes`, `input-keyboard-mouse-touch`). We use only the stable
high-level API (rectangles, text, scenes, input, tweens) — no custom WebGL pipelines or filters.
