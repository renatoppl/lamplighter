export const LAMPS = [
  { name: 'Sun', symbol: '☼', x: -4.5, z: 6, color: 0xffbf74, note: 440, area: 'village' },
  { name: 'Leaf', symbol: '❧', x: 0, z: -7.5, color: 0xd4eda0, note: 293.66, area: 'village' },
  { name: 'Star', symbol: '✧', x: 6.5, z: -3, color: 0xffe7a8, note: 329.63, area: 'village' },
];

export const VILLAGE_LAMPS = [0, 1, 2];

export const TEMPLE_CANDLES = [
  { name: 'West Vigil', symbol: '✦', x: -5.0, z: 5.8, color: 0xffd182, note: 392.0 },
  { name: 'East Vigil', symbol: '✦', x: 5.0, z: 5.8, color: 0xffd182, note: 440.0 },
  { name: 'Emerald Nave', symbol: '✧', x: -5.0, z: -3.5, color: 0xffe09c, note: 523.25 },
  { name: 'Amber Nave', symbol: '✧', x: 5.0, z: -3.5, color: 0xffe09c, note: 587.33 },
];

export const TEMPLE_PORTAL = { x: -16.0, z: -4.2, radius: 3.1 };
export const TEMPLE_EXIT = { x: 0, z: 13.8, radius: 2.8 };
export const TEMPLE_TABLE = { x: 0, z: -9.5, radius: 3.1 };

export const TEMPLE_LORE = [
  'The carved stone table mirrors the valley—and at its center rises a single peak crowned by light.',
  'Concentric rings of tarnished brass trace old paths between Willowmere and the Great Beacon.',
  'An inscription along the rim reads: "What sleeps beneath the glass answers what burns above the snow."',
  'Four iron stands surround the quiet nave, waiting for a warm hand and a curious breeze.',
];

export const freshSave = () => ({
  version: 4,
  lamps: LAMPS.map(() => false),
  charged: [false, false, false],
  villageOpen: false,
  templeCandles: TEMPLE_CANDLES.map(() => false),
  templeVisited: false,
  location: 'village',
  x: 0,
  z: 11,
});

export function hasSavedProgress(state) {
  if (!state) return false;
  return (
    state.charged?.some(Boolean) ||
    state.villageOpen ||
    state.templeVisited ||
    state.templeCandles?.some(Boolean) ||
    state.location === 'temple' ||
    Math.hypot((state.x ?? 0), (state.z ?? 11) - 11) > 2.5
  );
}

export function validateSave(raw) {
  const validBools = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every(v => typeof v === 'boolean');
  if (!raw || ![2, 3, 4].includes(raw.version) || !validBools(raw.charged, 3)) return freshSave();
  const state = freshSave();
  const rawLamps = Array.isArray(raw.lamps) ? raw.lamps : [];
  state.lamps = LAMPS.map((_, i) => rawLamps[i] === true);
  state.charged = [0, 1, 2].map(i => raw.charged[i] === true || state.lamps[i]);
  state.villageOpen = raw.villageOpen === true || state.charged.every(Boolean);

  if (raw.version === 4) {
    if (validBools(raw.templeCandles, TEMPLE_CANDLES.length)) {
      state.templeCandles = raw.templeCandles.slice(0, TEMPLE_CANDLES.length);
    }
    state.templeVisited = raw.templeVisited === true || state.templeCandles.some(Boolean);
    state.location = raw.location === 'temple' ? 'temple' : 'village';
  }

  if (state.location === 'temple') {
    state.x = Number.isFinite(raw.x) ? Math.max(-9.5, Math.min(9.5, raw.x)) : 0;
    state.z = Number.isFinite(raw.z) ? Math.max(-13.2, Math.min(13.2, raw.z)) : 10.8;
  } else {
    // Legacy v2/v3 saves that were out in the removed post-gate areas return safely to Willowmere
    const wasRemovedArea = raw.version < 4 && (raw.area === 'forest' || raw.area === 'bridges' || (Number.isFinite(raw.z) && raw.z < -21));
    if (wasRemovedArea) {
      state.x = 0;
      state.z = 11;
    } else {
      state.x = Number.isFinite(raw.x) ? Math.max(-23, Math.min(19, raw.x)) : 0;
      const northLimit = state.villageOpen ? -20.5 : -14.5;
      state.z = Number.isFinite(raw.z) ? Math.max(northLimit, Math.min(18, raw.z)) : 11;
    }
  }
  return state;
}

export function kindle(state, index) {
  const lamp = LAMPS[index];
  if (!lamp || state.lamps[index]) return false;
  state.lamps[index] = true;
  state.charged[index] = true;
  if (state.charged.every(Boolean)) state.villageOpen = true;
  return true;
}

export function kindleTempleCandle(state, index) {
  if (!TEMPLE_CANDLES[index] || state.templeCandles[index]) return false;
  state.templeCandles[index] = true;
  state.templeVisited = true;
  return true;
}

export function puff(state, index) {
  if (!LAMPS[index] || !state.lamps[index]) return { extinguished: false };
  state.lamps[index] = false;
  return { extinguished: true };
}

export function nearestLamp(x, z, radius = 2.8) {
  let found = -1;
  let closest = radius;
  LAMPS.forEach((lamp, i) => {
    const d = Math.hypot(x - lamp.x, z - lamp.z);
    if (d < closest) {
      found = i;
      closest = d;
    }
  });
  return found;
}

export function nearestTempleCandle(x, z, radius = 2.6) {
  let found = -1;
  let closest = radius;
  TEMPLE_CANDLES.forEach((c, i) => {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < closest) {
      found = i;
      closest = d;
    }
  });
  return found;
}

export function objective(state) {
  if (state.location === 'temple') {
    const litCount = state.templeCandles.filter(Boolean).length;
    if (litCount === TEMPLE_CANDLES.length) {
      return {
        label: 'THE OLD TEMPLE',
        title: 'Starlight answers the stone',
        text: 'All four vigils burn beneath the rose glass. Inspect the carved table to study its link to the mountain peak.',
        hint: 'Walk up to the carved stone table at the north end of the nave and press E to read its inscription, or step back through the south doorway to return to Willowmere.',
      };
    }
    return {
      label: 'THE OLD TEMPLE',
      title: 'A quiet hall of glass & stone',
      text: 'Explore the ruined sanctuary with Pip. Kindle the iron candelabras or inspect the carved stone table beneath the rose window.',
      hint: 'Press E beside any wrought-iron candelabra to light it, or beside the round carved table beneath the rose window. Walk to the south arched doorway and press E to step back into Willowmere.',
    };
  }
  if (state.villageOpen) {
    return {
      label: 'THE WAY IS OPEN',
      title: 'Willowmere is awake',
      text: 'All three sparks are remembered and the northern arch stands open. Cross the stone bridge to explore the Old Temple.',
      hint: 'Walk west across the curved stone bridge to enter the ruined Gothic temple, or look through the open northern arch toward the valley and Great Beacon ahead.',
    };
  }
  return {
    label: 'WILLOWMERE',
    title: 'Three sparks for the gate',
    text: 'Kindle the Sun, Leaf and Star lamps. Follow their lines to the arch, or cross the stone bridge to visit the Old Temple.',
    hint: 'Walk beside a lamp and press E. Each spark fills one socket above the arch permanently—Pip will puff out flames, but the gate remembers. You can also cross the stone arch bridge on the west bank to enter the Old Temple.',
  };
}
