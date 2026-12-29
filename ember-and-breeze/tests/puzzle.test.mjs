import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAMPS,
  TEMPLE_CANDLES,
  freshSave,
  hasSavedProgress,
  validateSave,
  kindle,
  kindleTempleCandle,
  puff,
  nearestLamp,
  nearestTempleCandle,
} from '../src/puzzle.mjs';

test('each village spark is remembered after Pip extinguishes it, and the gate latches permanently', () => {
  const state = freshSave();
  assert.equal(hasSavedProgress(state), false);
  for (const index of [2, 0, 1]) {
    assert.equal(kindle(state, index), true);
    assert.equal(kindle(state, index), false);
    assert.equal(puff(state, index).extinguished, true);
    assert.equal(state.charged[index], true);
  }
  assert.equal(state.villageOpen, true);
  assert.equal(hasSavedProgress(state), true);
  assert.ok(state.lamps.every(v => !v));
  assert.equal(validateSave(JSON.parse(JSON.stringify(state))).villageOpen, true);
});

test('temple candelabras kindle independently and survive save serialization', () => {
  const state = freshSave();
  state.location = 'temple';
  for (let i = 0; i < TEMPLE_CANDLES.length; i++) {
    assert.equal(kindleTempleCandle(state, i), true);
    assert.equal(kindleTempleCandle(state, i), false);
  }
  assert.equal(state.templeVisited, true);
  const restored = validateSave(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.templeCandles, [true, true, true, true]);
  assert.equal(restored.location, 'temple');
});

test('interaction selects nearby village lamps and temple candelabras accurately', () => {
  LAMPS.forEach((l, i) => assert.equal(nearestLamp(l.x + 1, l.z), i));
  assert.equal(nearestLamp(0, 17), -1);
  TEMPLE_CANDLES.forEach((c, i) => assert.equal(nearestTempleCandle(c.x + 0.8, c.z), i));
  assert.equal(nearestTempleCandle(0, 0), -1);
});

test('saves validate v4 progress and migrate legacy v2/v3 village progress safely back to Willowmere', () => {
  const state = freshSave();
  for (let i = 0; i < 3; i++) kindle(state, i);
  state.templeCandles[1] = true;
  state.templeVisited = true;
  state.x = -14;
  state.z = -3;
  assert.deepEqual(validateSave(JSON.parse(JSON.stringify(state))), state);

  for (const raw of [null, {}, { ...state, version: 1 }, { ...state, charged: [true, 'yes', false] }]) {
    assert.deepEqual(validateSave(raw), freshSave());
  }

  // Legacy v3 save from removed post-gate area retains village sparks and returns safely to Willowmere
  const oldV3 = {
    version: 3,
    lamps: [false, false, false, false, true, false, true, true],
    charged: [true, true, true],
    villageOpen: true,
    forestOpen: true,
    spans: [true, true],
    area: 'bridges',
    x: 0,
    z: -82,
    completed: true,
  };
  const migrated = validateSave(oldV3);
  assert.equal(migrated.version, 4);
  assert.equal(migrated.villageOpen, true);
  assert.deepEqual(migrated.charged, [true, true, true]);
  assert.equal(migrated.location, 'village');
  assert.equal(migrated.x, 0);
  assert.equal(migrated.z, 11);
});
