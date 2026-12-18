# Working on The Lamplighter

- Keep development local. Do not register, synchronize, upload, push, or publish the game unless the user explicitly asks.
- The original playable village is preserved by Git tag `village-prototype-v1` (commit `66bc04e`). Do not move or replace that tag.
- The working game lives in `ember-and-breeze/`. Run its dev server on loopback, normally port 5173, and leave it available when the user is playing and reviewing changes.
- The approved opening is preserved at tag `valley-opening-v1` (commit `52d8750`). The approved village-to-forest gameplay is preserved at tag `first-crossing-v1` (commit `db5317b`). The current milestone adds one Sunken Bridges courtyard with two directional receivers, permanent bridge spans, and a mountain viewpoint. Stop for playtesting there; do not build the terraces or summit.
- Read `ember-and-breeze/docs/DESIGN.md` before changing gameplay. It records the current milestone and the larger planned journey.
- The approved Sunken Bridges milestone is preserved at tag `sunken_bridge` (commit `580f946`). Do not move or replace it. The next review is visual: introduce both characters close to the camera, refine their models using the supplied illustrations, and improve water. Keep the playable route unchanged.
