# The Lamplighter & the Little Wind

A local, playable 3D storybook prototype: a mountain-and-valley opening, Willowmere village, and one adjacent forest clearing. Kindle lamps, invite an autonomous faun named Pip, and carry one spark across the forest water. This is a short milestone for playtesting, not the full mountain journey.

## Play locally

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173/. The server binds to loopback only. Nothing is uploaded or published.

Alternatively, open `../Play-Lamplighter.html` (or the built `dist/The Lamplighter.html`) in a modern browser. The standalone file contains the models, graphics and synthesized music. It works offline with fallback fonts; Google Fonts is optional. Sound begins after pressing Begin.

## Two abilities

- **E — Kindle:** light a lamp within staff reach.
- **Space — Lantern Song:** invite an idle Pip to your current position. Wait there for him. A faun already investigating a flame finishes that intention first.

WASD/arrows move, clicking the ground walks around obstacles, and dragging rotates the camera. J opens the journal; Escape pauses. Touch controls provide movement, Kindle and Lantern Song. The F action has been removed.

Pip chooses the nearest reachable lit lamp by path distance, commits to it, walks over, visibly inhales for 1.5 seconds, and puffs without any player command. Motes, a target ring and a short intention caption show his choice. He cannot reach the Crown lamp across the forest water.

## The playable route

1. Kindle Sun, Leaf and Star in the village. Each ground connection carries a spark to one gate socket. **The gate remembers each spark**, even after Pip extinguishes its lamp. No simultaneous-light timer is involved.
2. Walk through the opened arch. The forest clearing is a real adjacent area, and you can return to the village.
3. Stand in the marked crescent south of the Acorn lamp. Sing, wait for Pip, then kindle. His northward puff carries the spark to the unreachable Crown lamp. North-facing diagonals also work. A missed puff costs nothing: invite Pip back and try again.
4. Cross the new bridge and reach the overlook. This is the milestone endpoint. Keep exploring or start again from the pause menu.

Progress saves locally in a new `willowmere-journey-v2` slot. The original `willowmere-evening-v1` prototype save is left intact. Open gates and the forest bridge stay open after reloading. Pause menus and the opening replay freeze gameplay, including Pip's inhale and pending spark arrivals.

## Opening and accessibility

The 21-second opening holds on the distant Great Beacon and descends into the village. Pause, continue, skip (Escape), or replay it from the title screen or pause menu. System reduced-motion preference skips the automatic flight; a requested replay starts paused. Graphic detail and gentler motion are available in the pause menu. Plain-language hints and a journal explain the rules.

## Restore points and plan

- `village-prototype-v1` — `66bc04e`, original village prototype.
- `valley-opening-v1` — `52d8750`, approved opening before gameplay changes.

For a separate comparison checkout, run `git worktree add ../lamplighter-opening valley-opening-v1` from the parent repository. This leaves current work untouched.

See [the design plan](docs/DESIGN.md). Further bridges, terraces and the summit remain planned scenery and future work.

## Validation and implementation

`npm test` checks remembered circuits, relay directions, saved progress, locked and open traversal, autonomous Pip, song invitations, and the opening camera. `npm run build` builds Vite assets and a self-contained HTML edition. Copy the latter to `../Play-Lamplighter.html` when delivering an updated local build.

Three.js renders procedural cottages, forest, terrain, lanterns and characters. Static scenery is batched; foliage is instanced. Bloom, fog and particles supply the atmosphere. Music is an original pentatonic Web Audio score with synthesized bells, reverb and wind. WebGL2 and a modern browser are required. This milestone is single-player.
