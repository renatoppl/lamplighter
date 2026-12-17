# Working on The Lamplighter

- Keep development local. Do not register, synchronize, upload, push, or publish the game unless the user explicitly asks.
- The original playable village is preserved by Git tag `village-prototype-v1` (commit `66bc04e`). Do not move or replace that tag.
- The working game lives in `ember-and-breeze/`. Run its dev server on loopback, normally port 5173, and leave it available when the user is playing and reviewing changes.
- The current milestone is the opening landscape and camera journey into the existing village. Do not build the whole game or replace the puzzle systems as part of that visual milestone.
- Read `ember-and-breeze/docs/DESIGN.md` before changing gameplay. It distinguishes the proposed two-action design from the legacy prototype.
