# The Lamplighter & the Little Wind — direction and next steps

Working design, 16 December 2026. The supplied GDD is inspiration, not a fixed specification. Development and review stay local. The original village is preserved at Git tag `village-prototype-v1` (`66bc04e`).

## The journey

Carry a chain of small lights from Willowmere to the Great Beacon on the mountain. The summit appears in the opening shot, then returns at natural viewpoints throughout the journey. It is the same geographical landmark, gradually becoming closer and more imposing.

The emotional arc is curiosity, companionship, reliance, and shared wonder. Pip is affectionate and distracted, never malicious. The world should invite lingering, not demand fast reactions.

```mermaid
flowchart LR
  V[Willowmere village] --> F[Whispering forest]
  F --> B[Sunken bridges]
  B --> T[Misty terraces]
  T --> S[Summit and Great Beacon]
```

| Environment | Visual identity | What the player learns | Status |
| --- | --- | --- | --- |
| Willowmere | Warm windows, moss, iron lanterns, familiar cobbles | Light a lamp; see that lamps awaken a connected gate | Playable: three remembered sparks open the gate |
| Whispering forest | Tall trunks, roots, moths, shafts of green light | Pip chooses a lamp; Lantern Song invites attention | Playable first clearing with one spark crossing |
| Sunken bridges | Broken aqueducts over a wide, misty valley | A puff can carry a spark across a gap | Planned only |
| Misty terraces | Switchback paths, low walls, sheltered gardens | Shape Pip’s approach; send a gust through fog | Planned only |
| Summit | Pale stone, snow, wind, a quiet beacon above the clouds | Combine familiar rules in a generous final sequence | Distant silhouette only |

Each solved courtyard permanently opens its exit. Walk through into the next place; there is no separate constellation-selection screen. Revisit a completed courtyard without needing to solve it again. A gate that has opened stays open even if Pip subsequently extinguishes a lamp.

## Two player actions

Movement and camera controls are separate from the two abilities.

| Input | Working name | Intended behavior |
| --- | --- | --- |
| E | **Kindle** | Light an unlit lamp within staff reach. The player cannot extinguish it directly. |
| Space | **Lantern Song** | A soft musical pulse and visible ripple from the staff. An undistracted Pip looks toward the player and approaches. It invites, rather than orders. |

Lantern Song is a working name, open to revision. It should not reveal the answer by highlighting a secretly incorrect lamp. Its meaning must be consistent: the staff sings and the world answers. Pip’s reaction makes it clear whether he heard the invitation. If already attracted to a flame, he glances back but finishes that intention. During his inhale he does not abruptly change target.

Menus, journal, and accessibility settings are not additional character abilities. A third button to rotate wind vanes would violate the two-action goal; either defer vanes or make their eventual interaction use the same contextual Kindle button after playtesting.

## Pip’s readable behavior

1. Notice the nearest reachable lit lamp within the current courtyard. Use walking-path distance, with a stable tie-break, rather than random choice.
2. Perk his ears and show drifting motes toward that target. Once selected, commit to it unless it becomes unreachable or goes dark.
3. Walk an unobstructed route. At the lamp, visibly inhale for about 1.5 seconds before puffing.
4. A puff extinguishes the flame and carries its spark forward. Direction is determined by the approach, aligned to readable paths or cardinal directions, with a generous receiving area.
5. With no lamp to investigate, accept a Lantern Song invitation or follow at an affectionate distance.

The first clearing now provides a small test courtyard for this behavior. Playtest it before adding fog, chains of relays, or timing puzzles. Consider avoiding tight timing puzzles entirely: route and angle can supply the deduction while retaining a relaxing pace. Never make progression depend on frame-perfect execution.

## Teach rules through visible cause and effect

- First lamp: one flame visibly travels down a ground connection to a gate socket. No riddle is needed.
- First small courtyard: three lamps, three gate sockets. Every kindled lamp permanently fills one socket, and the gate opens after all three have contributed. This onboarding circuit remembers sparks; it does not require simultaneous flames. That lets Pip puff without turning the lesson into a race.
- Pip’s arrival: he notices a flame, approaches, inhales, and puffs. Let the player watch from a safe position.
- First cooperative discovery: a puff carries a spark over a low fence into an unreachable lamp. Build the geometry so the effect is clear without precise aiming.
- Lantern Song: introduce when Pip is idle, close enough to react visibly. Avoid introducing it as a universal hint button.
- Optional journal and plain-language hints remain available. The GDD’s wordless ideal should not prevent accessible explanations when a player needs one.

## Approved milestone: the opening visuals

The opening begins high above the valley. The mountain and its small summit beacon establish the destination; the forest and river establish the scale. The camera holds long enough to read the scene, then makes one gentle descent into the existing village. The familiar title screen and playable prototype follow.

Opening beats:

1. **Vista:** a quiet wide shot of the summit, layered ridges, forest, river, and the village below.
2. **Descent:** the valley gradually fills the frame; the mountain recedes above the roofs as the village becomes tangible.
3. **Arrival:** settle into the existing village camera without a cut or sudden rotation.

Provide pause, skip, and replay for review. Respect reduced-motion preference by avoiding the automatic flight. Keep saved-game progression untouched. Support both desktop and narrow browser layouts.

This approved version is preserved at `valley-opening-v1` (`52d8750`). Its legacy mechanics remain available in that Git snapshot.

## Milestones after visual review

1. Approve or revise the landscape composition, mountain silhouette, colors, scale, and camera pace.
2. Replace the first village puzzle with a simple visible circuit. Build only Kindle and Lantern Song plus readable autonomous Pip in an isolated test courtyard.
3. Build one adjacent forest clearing and a real gate transition. Prove that solving one area opens another and progress persists.
4. Add one unreachable lamp and one spark-gust puzzle. Playtest predictability and readability before expanding the route.
5. Only then decide which later environments and mechanics deserve production.


## Current playable milestone: the first crossing

The user approved the opening and authorized the next gameplay steps. This build covers a short village-to-forest loop and stops at the overlook for playtesting.

- **Kindle and Lantern Song** are the only character abilities; the direct F puff command and answer-revealing Space hint are removed.
- **Pip acts autonomously**, using reachable path distance, a committed target, visible intention motes and a 1.5-second inhale. Song invites him to the player's current position when free. He follows at a distance otherwise.
- **Three village sparks are remembered** independently. This is a deliberate relaxation of the suggested simultaneous circuit, so the first lesson has no hurry. Ground connections and gate sockets show what remains to do.
- **The village gate latches open**, giving access to a continuous forest clearing. Backtracking remains possible.
- **One cooperative forest crossing** uses an Acorn relay and unreachable Crown lamp. The crescent marks a south-side invitation position. A northward puff (including either north diagonal) carries its spark across the gap; the bridge then opens permanently. A miss is retryable without reset.
- **The overlook ends the milestone**. No later area is playable yet.
- **Saving is versioned separately** so old prototype progress is retained. The pause menu can restart this new journey after confirmation.

Review questions for playtesting: Does Space have one clear meaning? Can the player predict Pip's next action? Is the village circuit readable without hints? Does the crescent teach the puff direction naturally? Does the walk into the forest feel like progress toward the mountain?
