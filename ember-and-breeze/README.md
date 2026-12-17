# The Lamplighter & the Little Wind

A playable 3D storybook prototype set in Willowmere. Original procedural scenery and characters draw on the supplied green, whimsical lamplighter and faun illustrations. A new opening reveals the mountain beacon, forest and valley before descending into the existing village with its three lantern puzzles.

## Current visual milestone

The 21-second opening holds on the distant Great Beacon, follows the forested valley and river, then settles into the village. Use **Pause view**, **Continue journey**, or **Skip to village** (Escape). **Watch the valley opening** on the title screen and pause menu replays it without resetting your progress. The opening is skipped automatically when the system requests reduced motion; an explicitly requested replay starts paused.

The landscape beyond the village is scenic only. The existing arch still leads to the prototype ending. The larger route, two proposed abilities (**Kindle** and **Lantern Song**), autonomous faun and permanent area gates are planned in [the design document](docs/DESIGN.md); those mechanics have not replaced the current puzzles in this visual pass.

The original version was committed before these changes: Git commit `66bc04e`, tag `village-prototype-v1`, in the parent folder. To inspect it safely alongside the current project, run `git worktree add ../lamplighter-original village-prototype-v1` from that folder. This leaves current work untouched.

## Play without installing anything

Open `dist/The Lamplighter.html` in a modern browser such as Chrome, Safari or Edge. This single file contains the complete game, all models, procedural graphics, and synthesized music. It works offline; if Google Fonts is unavailable, it uses the browser’s serif and sans-serif fonts. Sound starts after you press Begin. No account or game engine installation is required.

The game remains local; publication was not authorized. No hosting service is needed for the standalone edition.

## Run

```sh
npm install
npm run dev
```

Open the local address printed by Vite, normally http://127.0.0.1:5173/. `npm run build` produces the static game and its self-contained HTML edition in `dist/`. `npm test` checks lantern patterns, saved-game validation, navigation, opening controls and camera clearance above the valley.

## Play

- WASD or arrow keys: move. Click the ground to walk around obstacles. Drag the scene to rotate the camera.
- E: light a nearby lantern. F: invite Pip to blow a nearby lantern out.
- Space: play a chime and reveal the nearest lantern that needs attention.
- J: field journal and current riddle. Escape: pause.
- Touch: use the left stick to move, the star to chime, and the lantern action buttons.

The first verse needs all five lights. The second needs Moon and Star alone. The third needs Leaf, Shell and Sun. Walk through the illuminated arch at the north end of the village to complete the chapter. There are no timers, damage, or failure penalties. Progress saves locally; the pause menu can reset it after confirmation.

## Implementation

Three.js renders original modeled timber cottages, slate roofs, willow trees, bridge, stream, lanterns and animated characters. Scenery is batched by material; ground plants and cobblestones are instanced. Bloom, atmospheric fog, dynamic lantern light and particles supply the atmosphere. The audio is an original pentatonic Web Audio score with synthesized bell tones, reverb and soft wind. No external audio or image assets are required. Typography uses Google Fonts with local serif/sans-serif fallbacks.

WebGL2 and a modern browser are required. Graphic detail and gentler motion can be changed in the pause menu. The game is an authored first-chapter prototype, not a full commercial-length game. Pip follows automatically; this chapter is single player.
