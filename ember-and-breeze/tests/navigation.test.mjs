import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { World } from '../src/world.js';
import { LAMPS, TEMPLE_PORTAL } from '../src/puzzle.mjs';

export function grove() {
  const w = {
    location: 'village',
    hero: { position: new Vector3(0, 0, 11) },
    gateOpen: 0,
    colliders: [
      { x: 0, z: 0, r: 1.85 },
      ...LAMPS.map(l => ({ x: l.x, z: l.z, r: 0.43 })),
      { x: -8.7, z: -13.7, r: 2.52 },
      { x: 8.8, z: -13.4, r: 2.76 },
      { x: -21.2, z: -9.6, r: 4.3 },
      { x: -23.4, z: -12.2, r: 3.4 },
    ],
  };
  for (const name of ['streamX', 'collision', 'findPath']) w[name] = World.prototype[name];
  return w;
}

test('the village route respects the closed north gate and opens onto the northern threshold', () => {
  const w = grove();
  for (const target of LAMPS) {
    const path = w.findPath(target);
    assert.ok(path.length);
    assert.ok(path.every(p => !w.collision(p.x, p.z)));
    w.hero.position.copy(path.at(-1));
  }
  assert.equal(w.findPath({ x: 0, z: -19 }).length, 0);
  w.gateOpen = 1;
  const openPath = w.findPath({ x: 0, z: -19 });
  assert.ok(openPath.length);
  assert.ok(openPath.every(p => !w.collision(p.x, p.z)));
  assert.ok(w.findPath({ x: 0, z: 11 }, openPath.at(-1)).length, 'the player can walk back into the village');
});

test('fountain, river bridge, and Gothic Temple forecourt navigation remain safe for either character', () => {
  const w = grove();
  w.hero.position.set(0, 0, 8);
  const around = w.findPath({ x: 0, z: -10 });
  assert.ok(around.some(p => Math.abs(p.x) > 2));
  assert.ok(around.every(p => Math.hypot(p.x, p.z) > 2));

  const toTemple = w.findPath({ x: TEMPLE_PORTAL.x, z: TEMPLE_PORTAL.z });
  assert.ok(toTemple.length, 'path reaches the Gothic Temple doorway across the stone bridge');
  for (const p of toTemple) {
    if (Math.abs(p.x - w.streamX(p.z)) < 1.65) assert.ok(Math.abs(p.z - 1.5) <= 1.15);
  }
});
