# The Lamplighter & the Little Wind

A local, playable 3D storybook prototype: a mountain-and-valley opening, Willowmere village, an adjacent forest clearing, and the Sunken Bridges aqueduct. Kindle lamps, invite an autonomous faun named Pip, and carry sparks across water. This is a short milestone for playtesting, not the full mountain journey.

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

Pip chooses the nearest reachable lit lamp by path distance, commits to it, walks over, visibly inhales for 1.5 seconds, and puffs without any player command. Motes, a target ring and a short intention caption show his choice. He cannot reach the Crown, Amber or Pearl receiver lamps. Invite him to the side opposite the receiver you want to wake; his puff sends the spark away from him.

## The playable route

1. Kindle Sun, Leaf and Star in the village. Each ground connection carries a spark to one gate socket. **The gate remembers each spark**, even after Pip extinguishes its lamp. No simultaneous-light timer is involved.
2. Walk through the opened arch. The forest clearing is a real adjacent area, and you can return to the village.
3. Stand in the marked crescent south of the Acorn lamp. Sing, wait for Pip, then kindle. His northward puff carries the spark to the unreachable Crown lamp. North-facing diagonals also work. A missed puff costs nothing: invite Pip back and try again.
4. Cross the forest bridge and continue north through the stone posts into **Sunken Bridges**.
5. The central Reed lantern sends sparks to two island receivers. Stand in one of the side crescents, sing, wait for Pip, then kindle. The right crescent sends a spark left to Amber; the left crescent sends it right to Pearl. Each receiver permanently restores one span. Either order works.
6. Cross the restored aqueduct to the mountain viewpoint. This is the new milestone endpoint. Keep exploring, or choose **Replay the two winds** in the ending or pause menu to retry only the aqueduct. **Start a fresh evening** still restarts the whole journey.

Progress saves locally in `willowmere-journey-v3`. Existing `willowmere-journey-v2` progress is imported automatically without changing the old slot; the original `willowmere-evening-v1` slot is also left intact. The opened gate, forest bridge and individual aqueduct spans remain restored after reloading. A spark earned just before a reload still reaches its receiver. Pause menus and the opening replay freeze gameplay, including Pip's inhale and pending spark arrivals.

## Opening and accessibility

The 28-second opening holds on the distant Great Beacon, descends into the village, then settles beside the lamplighter and Pip. The title screen holds this close view so you can see their faces, clothing and horns. Separate introduction models keep saved gameplay positions intact. Pause, continue, skip (Escape), or replay it from the title screen or pause menu. System reduced-motion preference skips the automatic flight; a requested replay starts paused. Graphic detail and gentler motion are available in the pause menu. Plain-language hints and a journal explain the rules.

Water uses slow world-space ripples, soft highlights and shoreline rings. The aqueduct adds distorted scene reflections in **Enchanted** detail; **Gentle on my device** avoids the extra reflection render.

## Restore points and plan

- `village-prototype-v1` — `66bc04e`, original village prototype.
- `valley-opening-v1` — `52d8750`, approved opening before gameplay changes.
- `first-crossing-v1` — `db5317b`, approved village-to-forest gameplay with autonomous Pip.
- `sunken_bridge` — `580f946`, approved complete Sunken Bridges milestone before the character and water improvements.

For a separate comparison checkout, run `git worktree add ../lamplighter-opening valley-opening-v1` from the parent repository. This leaves current work untouched.

See [the design plan](docs/DESIGN.md). The terraces and summit remain planned scenery and future work. Development pauses at the Sunken Bridges viewpoint for feedback.

## Validation and implementation

`npm test` checks remembered circuits, relay directions, saved progress, locked and open traversal, autonomous Pip, song invitations, and the opening camera. `npm run build` builds Vite assets and a self-contained HTML edition. Copy the latter to `../Play-Lamplighter.html` when delivering an updated local build.

Three.js renders procedural cottages, forest, terrain, lanterns and characters. Static scenery is batched; foliage is instanced. Bloom, fog and particles supply the atmosphere. Music is an original pentatonic Web Audio score with synthesized bells, reverb and wind. WebGL2 and a modern browser are required. This milestone is single-player.
