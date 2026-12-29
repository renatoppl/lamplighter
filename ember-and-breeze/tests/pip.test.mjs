import test from 'node:test';
import assert from 'node:assert/strict';
import { PipBrain } from '../src/pip.mjs';
import { World } from '../src/world.js';
import { LAMPS, freshSave, kindle, puff } from '../src/puzzle.mjs';
import { Vector3 } from 'three';

function plaza() {
  const w = {
    location: 'village',
    hero: { position: new Vector3(0, 0, 8) },
    gateOpen: 0,
    colliders: [{ x: 0, z: 0, r: 1.85 }, ...LAMPS.map(l => ({ x: l.x, z: l.z, r: 0.43 }))],
  };
  for (const name of ['streamX', 'collision', 'findPath']) w[name] = World.prototype[name];
  return w;
}

test('Lantern Song draws an idle Pip to the player; a committed flame cannot be commanded away', () => {
  const w = plaza(),
    brain = new PipBrain({ x: 3.5, z: 8 }),
    state = freshSave();
  const navigate = (start, end) => w.findPath(end, start),
    context = () => ({
      lamps: LAMPS.map((l, i) => ({ ...l, lit: state.lamps[i] })),
      player: w.hero.position,
      navigate,
      blocked: (x, z) => w.collision(x, z),
    });

  assert.equal(brain.invite(w.hero.position, navigate), 'coming');
  for (let t = 0; t < 80; t++) brain.update(0.05, context());
  assert.ok(Math.hypot(brain.position.x, brain.position.z - 8) < 0.7);
  assert.equal(brain.mode, 'rest');

  kindle(state, 0);
  let event = null,
    inhaleTicks = 0;
  for (let t = 0; t < 240 && !event; t++) {
    const events = brain.update(0.05, context());
    if (brain.mode === 'inhale') {
      inhaleTicks++;
      assert.equal(brain.invite({ x: 5, z: 8 }, navigate), 'busy');
    }
    event = events.find(e => e.type === 'puff');
  }
  assert.ok(event, 'Pip reaches, inhales and puffs without a player command');
  assert.ok(inhaleTicks >= 28, 'inhale is visibly telegraphed for roughly 1.5 seconds');
  assert.equal(puff(state, event.index).extinguished, true);
  assert.equal(state.charged[0], true, 'gate remembers the village spark even after Pip extinguishes it');
});

test('Pip does not retarget when a closer flame appears and chooses by reachable path distance', () => {
  const brain = new PipBrain({ x: 0, z: 0 }),
    lamps = [
      { x: 0, z: 2, lit: true },
      { x: 5, z: 0, lit: true },
    ];
  const navigate = (_start, lamp) => (lamp.x === 0 ? [{ x: 8, z: 2 }, { x: 0, z: 2 }] : [{ x: 5, z: 0 }]);
  brain.update(0.01, { lamps, player: { x: 0, z: 0 }, navigate, blocked: () => false });
  assert.equal(brain.target, 1);

  lamps[0] = { x: 1, z: 0, lit: true };
  for (let i = 0; i < 10; i++) brain.update(0.05, { lamps, player: { x: 0, z: 0 }, navigate: (_s, l) => [l], blocked: () => false });
  assert.equal(brain.target, 1, 'Pip finishes his committed flame');
});
