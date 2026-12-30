import './style.css';
import * as THREE from 'three';
import { World } from './world.js';
import { Music } from './music.js';
import { PipBrain } from './pip.mjs';
import { applyDeviceClasses, isTouchUI } from './mobile.js';
import { onAssetProgress } from './asset-cache.js';
import {
  LAMPS,
  TEMPLE_CANDLES,
  TEMPLE_PORTAL,
  TEMPLE_EXIT,
  TEMPLE_TABLE,
  TEMPLE_LORE,
  freshSave,
  hasSavedProgress,
  validateSave,
  kindle,
  kindleTempleCandle,
  puff,
  nearestLamp,
  nearestTempleCandle,
  objective,
} from './puzzle.mjs';

const $ = id => document.getElementById(id);
applyDeviceClasses();
const TOUCH_UI = isTouchUI();
const SAVE_KEY = 'willowmere-journey-v4';
const LEGACY_KEYS = ['willowmere-journey-v3', 'willowmere-journey-v2'];

function loadRawSave() {
  try {
    for (const k of [SAVE_KEY, ...LEGACY_KEYS]) {
      const v = localStorage.getItem(k);
      if (v) return JSON.parse(v);
    }
  } catch {}
  return null;
}

let saved = loadRawSave();
let state = validateSave(saved);
let world,
  music = new Music(),
  started = false,
  paused = false,
  transitioning = false,
  modal = null,
  previousFocus = null;
let nearAction = null,
  destination = null,
  path = [],
  keys = new Set(),
  analog = { x: 0, y: 0 },
  lastTime = performance.now(),
  gameTime = 0,
  saveAt = 0,
  chimeAt = -10,
  subtitleTimer,
  loreIndex = 0;
let openingWasActive = true,
  openingCaption = -1,
  pipLabel = '';

function syncIntroSaveButtons() {
  const hasProgress = hasSavedProgress(state);
  $('begin-label').textContent = hasProgress ? 'Continue your wander' : 'Begin your wander';
  $('erase-save')?.classList.toggle('hidden', !hasProgress);
  if (!hasProgress) $('erase-save-confirm')?.classList.add('hidden');
}

function syncSoundLabel() {
  $('sound-off').classList.toggle('hidden', music.on);
  $('sound').setAttribute('aria-label', music.on ? 'Mute sound' : 'Enable sound');
  $('sound-note').textContent = music.on ? `♪ ${music.currentTrackTitle}` : 'Best with sound';
  const os = $('opening-sound');
  if (os) os.textContent = music.on ? `♪ ${music.currentTrackTitle}` : '♪ Sound';
}
music.onTrackChange = () => syncSoundLabel();

function syncMusicScene() {
  if (!world) return;
  if (world.opening.active) music.setScene('opening');
  else if (state.location === 'temple') music.setScene('temple');
  else music.setScene('village');
}

function syncOpening() {
  const active = world.opening.active,
    p = world.opening.progress;
  $('game').classList.toggle('opening', active);
  $('opening-progress-fill').style.width = `${p * 100}%`;
  $('pause-opening').textContent = world.opening.paused ? 'Continue journey' : 'Pause view';
  const beat = p < 0.27 ? 0 : p < 0.6 ? 1 : p < 0.82 ? 2 : 3;
  $('game').classList.toggle('meeting', active && beat === 3);
  if (beat !== openingCaption) {
    const copy = [
      ['THE GREAT BEACON', 'A light beyond the valley.', 'And a small beginning, far below.'],
      ['WILLOWMERE VALLEY', 'Through the whispering green.', 'The old paths are waiting.'],
      ['CHAPTER ONE', 'Every journey has a first light.', 'Welcome to Willowmere.'],
      ['THE LAMPLIGHTER & PIP', 'A little light. A little wind.', 'Neither has to travel alone.'],
    ][beat];
    $('opening-kicker').textContent = copy[0];
    $('opening-title').textContent = copy[1];
    $('opening-line').textContent = copy[2];
    openingCaption = beat;
  }
  syncMusicScene();
  if (openingWasActive && !active) {
    if (started) fadeToJourney();
    (started ? $('world') : $('begin')).focus();
  }
  openingWasActive = active;
}

function replayOpening() {
  if (!world) return;
  closeModal();
  keys.clear();
  analog = { x: 0, y: 0 };
  destination = null;
  path = [];
  world.replayOpening();
  if (world.reducedMotion) world.opening.paused = true;
  openingCaption = -1;
  syncOpening();
  $('pause-opening').focus();
}

$('opening-sound')?.addEventListener('click', () => audioToggle());
$('pause-opening').addEventListener('click', () => {
  world.opening.paused = !world.opening.paused;
  syncOpening();
});
$('skip-opening').addEventListener('click', () => {
  world.skipOpening();
  syncOpening();
});
$('replay-opening').addEventListener('click', replayOpening);
$('replay-from-pause').addEventListener('click', replayOpening);

function save() {
  if (!world) return;
  state.location = world.location;
  state.x = world.hero.position.x;
  state.z = world.hero.position.z;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {}
}

function clearSavedStorage() {
  try {
    for (const k of [SAVE_KEY, ...LEGACY_KEYS]) localStorage.removeItem(k);
  } catch {}
}

function say(text, seconds = 7) {
  clearTimeout(subtitleTimer);
  $('subtitle').textContent = text;
  $('subtitle').classList.remove('hidden');
  subtitleTimer = setTimeout(() => $('subtitle').classList.add('hidden'), seconds * 1000);
}

function ui() {
  const inTemple = state.location === 'temple';
  $('game').dataset.area = inTemple ? 'temple' : 'village';
  const o = objective(state);
  $('chapter-label').textContent = o.label;
  $('objective-title').textContent = o.title;
  $('objective-description').textContent = o.text;

  if (inTemple) {
    $('lamp-progress').innerHTML = TEMPLE_CANDLES.map((c, i) => {
      const lit = state.templeCandles[i];
      return `<span class="rune-dot ${lit ? 'lit' : ''}" title="${c.name}: ${lit ? 'lit' : 'unlit'}">${c.symbol}</span>`;
    }).join('');
    $('progress-caption').textContent = `${state.templeCandles.filter(Boolean).length} / ${TEMPLE_CANDLES.length} sanctuary vigils lit`;
    $('journal-runes').innerHTML = TEMPLE_CANDLES.map(
      (c, i) => `<div><span class="rune-dot ${state.templeCandles[i] ? 'lit' : ''}">${c.symbol}</span>${c.name}</div>`
    ).join('');
    $('location-name').textContent = 'The Old Temple';
    $('location-detail').textContent = 'HALL OF STARLIGHT & GLASS';
  } else {
    $('lamp-progress').innerHTML = LAMPS.map((l, i) => {
      const active = state.charged[i];
      return `<span class="rune-dot ${active ? 'lit' : ''}" title="${l.name}: ${active ? 'spark remembered' : 'waiting'}" aria-label="${l.name}: ${active ? 'spark remembered' : 'waiting'}">${l.symbol}</span>`;
    }).join('');
    $('progress-caption').textContent = `${state.charged.filter(Boolean).length} / 3 sparks remembered`;
    $('journal-runes').innerHTML = LAMPS.map(
      (l, i) => `<div><span class="rune-dot ${state.charged[i] ? 'lit' : ''}">${l.symbol}</span>${l.name}</div>`
    ).join('');
    $('location-name').textContent = 'Willowmere';
    $('location-detail').textContent = 'THE EVENING GARDEN';
  }
  $('journal-chapter').textContent = o.title;
  $('journal-text').textContent = o.hint;
}

function openModal(id) {
  if (!started && id === 'pause-overlay') return;
  closeModal();
  previousFocus = document.activeElement;
  modal = id;
  paused = true;
  keys.clear();
  analog = { x: 0, y: 0 };
  $('stick').style.transform = '';
  $(id).classList.remove('hidden');
  $(id).querySelector('button')?.focus();
}

function closeModal() {
  if (modal) {
    $(modal).classList.add('hidden');
    modal = null;
    paused = false;
    if (started) $('world').focus();
    else previousFocus?.focus();
  }
  $('restart-confirm').classList.add('hidden');
}

async function audioToggle(force = false) {
  try {
    syncMusicScene();
    if (music.on && !force) music.stop();
    else await music.start();
    syncSoundLabel();
  } catch {
    say('The grove is quiet for now. Tap the sound button to try again.');
  }
}

function makePip() {
  world.pipBrain = new PipBrain(world.pip.position);
}

function fadeToJourney() {
  if (world.hero.position.distanceTo(world.introHero.position) > 24 || state.location === 'temple') {
    $('game').classList.add('camera-fade');
    setTimeout(() => $('game').classList.remove('camera-fade'), 900);
  }
}

function begin() {
  if (started) return;
  fadeToJourney();
  started = true;
  world.started = true;
  if (state.location === 'temple') {
    world.setLocation('temple', { snapCamera: true });
  }
  $('game').classList.add('playing');
  $('intro').classList.add('leaving');
  $('scene-caption').classList.add('hidden');
  setTimeout(() => $('intro').classList.add('hidden'), 1000);
  ['objective', 'location', 'controls', 'touch-controls', 'pip-status'].forEach(id => $(id).classList.remove('hidden'));
  audioToggle(true);
  $('world').focus();
  ui();
  if (state.location === 'temple') {
    say(
      TOUCH_UI
        ? 'Moonlight falls through the broken vault. Tap Kindle beside the candelabras or Inspect at the stone table.'
        : 'Moonlight falls through the broken vault. Press E beside the candelabras or the carved stone table.',
      9
    );
  } else {
    say(
      hasSavedProgress(state)
        ? 'Your sparks are remembered. Pip is ready to wander.'
        : TOUCH_UI
          ? 'Use the stick or tap to wander. Tap Kindle near a lamp, ✧ Sing for Pip, or drag to turn the camera.'
          : 'E kindles a nearby lamp. Space sings to Pip. Cross the stone bridge to explore the Old Temple.',
      10
    );
  }
}

// Seamless Option A doorway fade between Willowmere exterior and soaring Gothic Temple interior
function transitionLocation(targetLocation) {
  if (transitioning || !world) return;
  transitioning = true;
  keys.clear();
  analog = { x: 0, y: 0 };
  destination = null;
  path = [];
  $('interact').classList.add('hidden');
  $('game').classList.remove('camera-fade');
  void $('game').offsetWidth;
  $('game').classList.add('camera-fade');
  music.chime();

  setTimeout(() => {
    state.location = targetLocation;
    if (targetLocation === 'temple') {
      state.templeVisited = true;
      world.hero.position.set(0, 0, 11.4);
      world.hero.rotation.y = Math.PI; // face north down the vaulted nave toward the Rose Window
      world.pip.position.set(-1.6, 0, 12.1);
      world.pip.rotation.y = Math.PI;
    } else {
      world.hero.position.set(-15.5, 0, -4.4);
      world.hero.rotation.y = 0.65; // face southeast back toward the stone bridge & village square
      world.pip.position.set(-14.3, 0, -3.5);
      world.pip.rotation.y = 0.65;
    }
    world.setLocation(targetLocation, { snapCamera: true });
    syncMusicScene();
    makePip();
    world.syncStory(state, false);
    save();
    ui();
    say(
      targetLocation === 'temple'
        ? 'The ruined hall opens overhead. Stained glass glows above an ancient stone table.'
        : 'Evening air greets you on the temple steps. The lanterns of Willowmere glimmer across the bridge.',
      8
    );
  }, 240);

  setTimeout(() => {
    $('game').classList.remove('camera-fade');
    transitioning = false;
  }, 900);
}

function computeNearAction() {
  const hx = world.hero.position.x,
    hz = world.hero.position.z;
  if (state.location === 'temple') {
    if (Math.hypot(hx - TEMPLE_EXIT.x, hz - TEMPLE_EXIT.z) < TEMPLE_EXIT.radius) {
      return { type: 'exit-temple', label: '◇  Arched Doorway', verb: 'Return to Willowmere', disabled: false };
    }
    const cIdx = nearestTempleCandle(hx, hz);
    if (cIdx >= 0) {
      const c = TEMPLE_CANDLES[cIdx];
      return {
        type: 'temple-candle',
        index: cIdx,
        label: `${c.symbol}  ${c.name}`,
        verb: state.templeCandles[cIdx] ? 'Already burning' : 'Kindle',
        disabled: state.templeCandles[cIdx],
      };
    }
    if (Math.hypot(hx - TEMPLE_TABLE.x, hz - TEMPLE_TABLE.z) < TEMPLE_TABLE.radius) {
      return { type: 'temple-table', label: '✦  Carved Star-Table', verb: 'Inspect', disabled: false };
    }
    return null;
  }

  // Exterior Willowmere interactions
  if (Math.hypot(hx - TEMPLE_PORTAL.x, hz - TEMPLE_PORTAL.z) < TEMPLE_PORTAL.radius) {
    return { type: 'enter-temple', label: '✧  The Old Temple', verb: 'Enter', disabled: false };
  }
  const lIdx = nearestLamp(hx, hz);
  if (lIdx >= 0) {
    return {
      type: 'lamp',
      index: lIdx,
      label: `${LAMPS[lIdx].symbol}  ${LAMPS[lIdx].name} lamp`,
      verb: state.lamps[lIdx] ? 'Already glowing' : 'Kindle',
      disabled: state.lamps[lIdx],
    };
  }
  return null;
}

function action() {
  if (!started || paused || transitioning || world.opening.active || !nearAction) return;
  if (nearAction.type === 'enter-temple') {
    transitionLocation('temple');
    return;
  }
  if (nearAction.type === 'exit-temple') {
    transitionLocation('village');
    return;
  }
  if (nearAction.type === 'temple-table') {
    const line = TEMPLE_LORE[loreIndex % TEMPLE_LORE.length];
    loreIndex++;
    world.hero.userData.rig?.pulseStaff(0.9);
    music.chime();
    say(line, 9);
    return;
  }
  if (nearAction.type === 'temple-candle') {
    const idx = nearAction.index;
    if (!kindleTempleCandle(state, idx)) return;
    const c = TEMPLE_CANDLES[idx];
    world.kindleAt(c.x, c.z, c.color);
    world.syncStory(state);
    music.kindle(c.note);
    if (state.templeCandles.every(Boolean)) {
      music.success();
      world.burst(new THREE.Vector3(TEMPLE_TABLE.x, 1.9, TEMPLE_TABLE.z), 0xffe4a0, 48);
      say('All four vigils burn. The carved peak on the stone table hums faintly in answer.', 9);
    } else {
      say(`${c.name} awakens, warming the shadowed stone.`, 5);
    }
    save();
    ui();
    return;
  }
  if (nearAction.type === 'lamp') {
    const idx = nearAction.index;
    const wasOpen = state.villageOpen;
    if (!kindle(state, idx)) return;
    world.kindleLamp(idx);
    world.setLamp(idx, true);
    world.syncStory(state);
    music.kindle(LAMPS[idx].note);
    world.pipBrain.think = 0;
    if (!wasOpen && state.villageOpen) {
      music.success();
      world.burst(new THREE.Vector3(0, 4, -16), 0xe7f3ba, 55);
      say('Three sparks remembered. The northern arch opens toward the valley and Great Beacon.', 9);
    } else {
      say('The gate keeps this spark, even when Pip blows the flame out.', 5);
    }
    save();
    ui();
  }
}

function chime() {
  if (!started || paused || transitioning || world.opening.active || gameTime - chimeAt < 0.8) return;
  chimeAt = gameTime;
  world.chime();
  music.chime();
  const result = world.pipBrain.invite(world.hero.position, (start, end) => world.findPath(end, start));
  say(result === 'busy' ? 'Pip hears you, but wants to finish with this flame first.' : 'Pip heard your Lantern Song. Wait here and he will come to you.', 5);
}

function eraseAndRestart({ enterVillage = true } = {}) {
  closeModal();
  clearSavedStorage();
  saved = null;
  state = freshSave();
  destination = null;
  path = [];
  gameTime = 0;
  saveAt = 0;
  chimeAt = -10;
  loreIndex = 0;
  if (world.location === 'temple') world.setLocation('village', { snapCamera: false });
  world.hero.position.set(0, 0, 11);
  world.hero.rotation.y = 0.3;
  world.pip.position.set(-1.4, 0, 12);
  makePip();
  world.syncStory(state, false);
  syncIntroSaveButtons();
  ui();
  if (enterVillage && started) {
    say('Saved progress erased. A fresh evening begins in Willowmere.', 8);
  }
}

function updatePip(dt) {
  const activeLamps = state.location === 'village' ? LAMPS.map((lamp, i) => ({ ...lamp, lit: state.lamps[i] })) : [];
  const events = world.pipBrain.update(dt, {
    lamps: activeLamps,
    player: world.hero.position,
    navigate: (start, end) => world.findPath(end, start),
    blocked: (x, z) => world.collision(x, z),
  });
  for (const event of events) {
    if (event.type === 'puff' && state.location === 'village') {
      puff(state, event.index);
      world.blow(event.index);
      music.wind();
      world.syncStory(state);
      save();
      ui();
    }
    if (event.type === 'arrive') {
      say(state.location === 'temple' ? 'Pip gazes up at the stained glass with a soft hum.' : 'Pip answers with a happy little hum.', 4);
    }
  }
  const b = world.pipBrain,
    target = b.target >= 0 && LAMPS[b.target] ? LAMPS[b.target].name.toLowerCase() + ' lamp' : '';
  const label =
    b.mode === 'inhale'
      ? `Pip is taking a breath at the ${target}…`
      : b.mode === 'approach'
        ? `Pip is curious about the ${target}.`
        : b.mode === 'puff'
          ? 'Pip sends a little breeze.'
          : b.mode === 'called'
            ? 'Pip is coming to your song.'
            : b.mode === 'rest'
              ? 'Pip is waiting where you sang.'
              : state.location === 'temple'
                ? 'Pip is admiring the stained glass.'
                : TOUCH_UI
                  ? 'Pip is wandering. Tap ✧ to invite him.'
                  : 'Pip is wandering. Space invites him over.';
  if (label !== pipLabel) {
    $('pip-thought').textContent = label;
    pipLabel = label;
  }
  $('pip-breath').style.width = b.mode === 'inhale' ? `${(1 - b.timer / 1.5) * 100}%` : '0%';
}

$('begin').addEventListener('click', begin);
$('erase-save')?.addEventListener('click', () => $('erase-save-confirm').classList.toggle('hidden'));
$('cancel-erase-save')?.addEventListener('click', () => $('erase-save-confirm').classList.add('hidden'));
$('confirm-erase-save')?.addEventListener('click', () => eraseAndRestart({ enterVillage: false }));
$('sound').addEventListener('click', () => {
  audioToggle();
  if (started) $('world').focus();
});
$('journal-button').addEventListener('click', () => openModal('journal-overlay'));
$('help-button').addEventListener('click', () => openModal('journal-overlay'));
$('pause-button').addEventListener('click', () => openModal(started ? 'pause-overlay' : 'journal-overlay'));
$('home').addEventListener('click', e => {
  e.preventDefault();
  if (started) openModal('pause-overlay');
});
$('hint-button').addEventListener('click', () => {
  say(objective(state).hint, 14);
  if (started) $('world').focus();
});
$('resume').addEventListener('click', closeModal);
$('restart').addEventListener('click', () => $('restart-confirm').classList.remove('hidden'));
$('confirm-restart').addEventListener('click', () => eraseAndRestart({ enterVillage: true }));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
$('light-action').addEventListener('click', () => {
  action();
  $('world').focus();
});
$('touch-action')?.addEventListener('click', () => {
  action();
  $('world').focus();
});
$('touch-chime').addEventListener('click', () => {
  chime();
  $('world').focus();
});
$('reduced-motion').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
$('reduced-motion').addEventListener('change', e => {
  world.reducedMotion = e.target.checked;
});
$('quality').addEventListener('change', e => world.setQuality(e.target.value));

document.addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key) && !e.target.matches('button,input,select')) e.preventDefault();
  if (world?.opening.active) {
    if (key === 'escape') {
      world.skipOpening();
      syncOpening();
    }
    return;
  }
  if (e.key === 'Tab' && modal) {
    const focusables = [...$(modal).querySelectorAll('button,input,select')].filter(n => n.offsetParent !== null),
      first = focusables[0],
      last = focusables.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
    return;
  }
  if (key === 'escape') {
    if (modal) closeModal();
    else if (started) openModal('pause-overlay');
    return;
  }
  if (key === 'j' && !e.repeat) {
    if (modal === 'journal-overlay') closeModal();
    else if (!modal) openModal('journal-overlay');
    return;
  }
  if (paused || transitioning || !started || e.target.matches('input,select,button')) return;
  keys.add(key);
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(key)) {
    destination = null;
    path = [];
  }
  if (!e.repeat) {
    if (key === 'e') action();
    if (key === ' ') chime();
  }
});
document.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  keys.clear();
  analog = { x: 0, y: 0 };
  save();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    save();
    if (world?.opening.active) {
      world.opening.paused = true;
      syncOpening();
    } else if (started && !modal) openModal('pause-overlay');
  }
  lastTime = performance.now();
});

let pointer = null;
$('world').addEventListener('pointerdown', e => {
  if (!started || paused || transitioning || world.opening.active) return;
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, dragged: false };
  $('world').setPointerCapture(e.pointerId);
});
$('world').addEventListener('pointermove', e => {
  if (!pointer || pointer.id !== e.pointerId) return;
  if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 8) pointer.dragged = true;
  if (pointer.dragged) {
    world.goalAngle -= (e.clientX - pointer.lastX) * 0.006;
    destination = null;
  }
  pointer.lastX = e.clientX;
});
$('world').addEventListener('pointerup', e => {
  if (pointer && pointer.id === e.pointerId && !pointer.dragged) {
    const target = world.clickGround(e.clientX, e.clientY);
    path = target ? world.findPath(target) : [];
    destination = path.shift() || null;
    $('world').focus();
  }
  pointer = null;
});
$('world').addEventListener('pointercancel', () => (pointer = null));

let joystickId = null;
function joystickMove(e) {
  if (e.pointerId !== joystickId) return;
  const r = $('joystick').getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / 34,
    y = (e.clientY - r.top - r.height / 2) / 34;
  const d = Math.hypot(x, y);
  if (d > 1) {
    x /= d;
    y /= d;
  }
  analog = { x, y };
  $('stick').style.transform = `translate(${x * 27}px,${y * 27}px)`;
  destination = null;
}
$('joystick').addEventListener('pointerdown', e => {
  e.stopPropagation();
  joystickId = e.pointerId;
  $('joystick').setPointerCapture(e.pointerId);
  joystickMove(e);
});
$('joystick').addEventListener('pointermove', joystickMove);
for (const event of ['pointerup', 'pointercancel']) {
  $('joystick').addEventListener(event, () => {
    joystickId = null;
    analog = { x: 0, y: 0 };
    $('stick').style.transform = '';
  });
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  if (started && !paused && !transitioning && !world.opening.active) {
    gameTime += dt;
    let dx = analog.x + (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0),
      dz = analog.y + (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (destination) {
      const p = world.hero.position,
        d = Math.hypot(destination.x - p.x, destination.z - p.z);
      if (d < 0.16) destination = path.shift() || null;
      else {
        dx = (destination.x - p.x) / d;
        dz = (destination.z - p.z) / d;
      }
    } else {
      const a = state.location === 'temple' ? THREE.MathUtils.clamp(world.angle, -0.85, 0.85) : world.angle + 0.25;
      const xx = dx * Math.cos(a) + dz * Math.sin(a),
        zz = -dx * Math.sin(a) + dz * Math.cos(a);
      dx = xx;
      dz = zz;
    }
    const before = world.hero.position.clone();
    world.walk(dx, dz, dt);
    if (destination && before.distanceTo(world.hero.position) < 0.001 && Math.hypot(dx, dz) > 0.1) destination = null;

    nearAction = computeNearAction();
    $('interact').classList.toggle('hidden', !nearAction);
    const touchBtn = $('touch-action');
    if (touchBtn) touchBtn.classList.toggle('hidden', !nearAction);
    if (nearAction) {
      $('near-label').textContent = nearAction.label;
      $('light-action').disabled = nearAction.disabled;
      $('light-label').textContent = nearAction.verb;
      if (touchBtn) {
        touchBtn.disabled = nearAction.disabled;
        $('touch-action-label').textContent = nearAction.verb;
      }
    }
    updatePip(dt);
    if (gameTime - saveAt > 4) {
      save();
      saveAt = gameTime;
    }
  } else world.walking = 0;

  world.update(dt, paused);
  syncOpening();
  if (import.meta.env.DEV) {
    $('world').dataset.qa = JSON.stringify({
      started,
      paused,
      location: state.location,
      lamps: state.lamps,
      charged: state.charged,
      villageOpen: state.villageOpen,
      templeCandles: state.templeCandles,
      templeVisited: state.templeVisited,
      x: +world.hero.position.x.toFixed(2),
      z: +world.hero.position.z.toFixed(2),
      near: nearAction?.type || null,
      opening: world.opening.active,
      openingProgress: +world.opening.progress.toFixed(3),
      pip: { mode: world.pipBrain.mode, target: world.pipBrain.target, x: +world.pip.position.x.toFixed(2), z: +world.pip.position.z.toFixed(2) },
    });
  }
  requestAnimationFrame(frame);
}

async function init() {
  const stopProgress = onAssetProgress(({ loaded, total, ratio }) => {
    const fill = $('loading-fill');
    const detail = $('loading-detail');
    if (fill) fill.style.width = `${Math.round(ratio * 100)}%`;
    if (detail && total > 0) detail.textContent = `Loading models (${loaded} / ${total})`;
  });
  try {
    await new Promise(r => setTimeout(r, 70));
    world = new World($('world'));
    $('quality').value = world.quality;
    $('world').addEventListener('webglcontextlost', e => {
      e.preventDefault();
      $('error-text').textContent = 'Graphics memory was interrupted by your device. Tap Try again to resume your journey.';
      $('error').classList.remove('hidden');
    });
    const templeStartup = state.location === 'temple' ? world.templeInterior.ensureAssets({ track: true }) : world.templeReady;
    await Promise.all([world.charactersReady, world.landscape.assetsReady, world.villageReady, templeStartup]);
    stopProgress();
    world.syncStory(state, false);
    if (state.location === 'temple') {
      world.hero.position.set(state.x, 0, state.z);
      world.pip.position.set(Math.max(-8, state.x - 1.4), 0, Math.min(13, state.z + 1));
    } else {
      if (world.collision(state.x, state.z)) {
        state.x = 0;
        state.z = 11;
      }
      world.hero.position.set(state.x, 0, state.z);
      const px = state.x - 1.4,
        pz = state.z + 1;
      world.pip.position.set(world.collision(px, pz) ? state.x : px, 0, pz);
    }
    makePip();
    world.reducedMotion = $('reduced-motion').checked;
    if (world.reducedMotion) world.skipOpening();
    if (TOUCH_UI) $('pip-thought').textContent = 'Tap ✧ to invite him over.';
    syncIntroSaveButtons();
    syncOpening();
    ui();
    const onResize = () => world.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    window.visualViewport?.addEventListener('resize', onResize);
    $('loading').classList.add('loaded');
    $('loading').setAttribute('aria-hidden', 'true');
    lastTime = performance.now();
    requestAnimationFrame(frame);
  } catch (error) {
    stopProgress();
    console.error(error);
    $('loading').classList.add('hidden');
    $('error').classList.remove('hidden');
  }
}
init();
