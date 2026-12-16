# The Lamplighter & the Little Wind

A playable 3D storybook adventure set in Willowmere. Original procedural scenery and characters draw on the supplied green, whimsical lamplighter and faun illustrations. The game is a complete first chapter: three lantern puzzles, a cooperative faun, an opening willow arch and a gentle ending.

## Play without installing anything

Open `dist/The Lamplighter.html` in a modern browser such as Chrome, Safari or Edge. This single file contains the complete game, all models, procedural graphics, and synthesized music. It works offline; if Google Fonts is unavailable, it uses the browser’s serif and sans-serif fonts. Sound starts after you press Begin. No account or game engine installation is required.

The game remains local; publication was not authorized. No hosting service is needed for the standalone edition.

## Run

```sh
npm install
npm run dev
```

Open the local address printed by Vite. `npm run build` produces the static game and its self-contained HTML edition in `dist/`. `npm test` checks every possible lantern pattern, saved-game validation, and navigation around the fountain and over the bridge.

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
