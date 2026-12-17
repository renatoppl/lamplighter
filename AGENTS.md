# Working on The Lamplighter

- Keep development local. Do not register, synchronize, upload, push, or publish the game unless the user explicitly asks.
- The original playable village is preserved by Git tag `village-prototype-v1` (commit `66bc04e`). Do not move or replace that tag.
- The working game lives in `ember-and-breeze/`. Run its dev server on loopback, normally port 5173, and leave it available when the user is playing and reviewing changes.
- The approved opening is preserved at tag `valley-opening-v1` (commit `52d8750`). The current milestone is the two-action gameplay loop, autonomous Pip, a visible village circuit, and one forest clearing with a single spark puzzle. Stop for playtesting there; do not build later environments.
- Read `ember-and-breeze/docs/DESIGN.md` before changing gameplay. It records the current milestone and the larger planned journey.
