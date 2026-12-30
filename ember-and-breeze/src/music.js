import { isMobileDevice } from './mobile.js';

const TRACKS = {
  opening: { file: 'assets/audio/opening-vista.mp3', title: 'Twilight Canopy', volume: 0.68 },
  village: { file: 'assets/audio/willowmere-evening.mp3', title: 'Firefly Village', volume: 0.62 },
  temple: { file: 'assets/audio/temple-sanctuary.mp3', title: 'Sacred Sanctuary', volume: 0.66 },
};

export class Music {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.scene = 'village';
    this.timer = null;
    this.step = 0;
    this.decks = {};
    this.usingFallback = false;
    this.onTrackChange = null;
  }

  get currentTrackTitle() {
    return TRACKS[this.scene]?.title || 'Firefly Village';
  }

  _baseUrl() {
    return (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) ? import.meta.env.BASE_URL : './';
  }

  _ensureDeck(key) {
    if (this.decks[key] || !this.ctx || typeof Audio === 'undefined') return this.decks[key] || null;
    const spec = TRACKS[key];
    if (!spec) return null;

    const audio = new Audio(`${this._baseUrl()}${spec.file}`);
    audio.loop = true;
    audio.preload = isMobileDevice() ? 'metadata' : 'auto';
    audio.crossOrigin = 'anonymous';

    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    const source = this.ctx.createMediaElementSource(audio);
    source.connect(gain);
    gain.connect(this.musicBus);

    const deck = { key, audio, gain, source, targetVolume: spec.volume, failed: false, pauseTimer: null };
    audio.addEventListener('error', () => {
      deck.failed = true;
      if (this.scene === key && this.on) this._enableFallback();
    });
    this.decks[key] = deck;
    return deck;
  }

  _enableFallback() {
    this.usingFallback = true;
    if (this.on && !this.timer) {
      this.tick();
      this.timer = setInterval(() => this.tick(), 2400);
    }
  }

  _disableFallback() {
    this.usingFallback = false;
    clearInterval(this.timer);
    this.timer = null;
  }

  async start() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      this.ctx = new AudioContext();

      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 1;
      this.musicBus.connect(this.master);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);

      const length = this.ctx.sampleRate * 3.5;
      const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const a = impulse.getChannelData(c);
        for (let i = 0; i < length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
      }
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = impulse;
      this.wet = this.ctx.createGain();
      this.wet.gain.value = 0.34;
      this.reverb.connect(this.wet);
      this.wet.connect(this.sfxBus);

      this.ambient();
    }
    await this.ctx.resume();
    this.on = true;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(0.72, this.ctx.currentTime, 0.45);
    this._syncDecks(1.2);
    return true;
  }

  stop() {
    this.on = false;
    if (this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
    for (const deck of Object.values(this.decks)) {
      clearTimeout(deck.pauseTimer);
      deck.pauseTimer = setTimeout(() => {
        if (!this.on) deck.audio.pause();
      }, 900);
    }
    this._disableFallback();
  }

  setScene(scene) {
    const next = TRACKS[scene] ? scene : 'village';
    if (next === this.scene) return;
    this.scene = next;
    if (this.onTrackChange) this.onTrackChange(this.currentTrackTitle);
    if (this.on && this.ctx) this._syncDecks(1.8);
  }

  _syncDecks(fadeTime = 1.6) {
    if (!this.ctx || !this.on) return;
    const now = this.ctx.currentTime;
    const activeDeck = this._ensureDeck(this.scene);

    // Fade out every non-active deck smoothly and pause once silent
    for (const deck of Object.values(this.decks)) {
      if (deck.key === this.scene) continue;
      deck.gain.gain.cancelScheduledValues(now);
      deck.gain.gain.setTargetAtTime(0, now, fadeTime * 0.45);
      clearTimeout(deck.pauseTimer);
      deck.pauseTimer = setTimeout(() => {
        if (this.scene !== deck.key || !this.on) deck.audio.pause();
      }, Math.round(fadeTime * 1600));
    }

    if (activeDeck && !activeDeck.failed) {
      this._disableFallback();
      clearTimeout(activeDeck.pauseTimer);
      activeDeck.audio.play().catch(() => {
        if (!this.on) return;
        this._enableFallback();
      });
      activeDeck.gain.gain.cancelScheduledValues(now);
      activeDeck.gain.gain.setTargetAtTime(activeDeck.targetVolume, now, fadeTime * 0.45);
    } else {
      this._enableFallback();
    }
  }

  tone(freq, duration = 3, vol = 0.15, delay = 0, type = 'sine') {
    if (!this.ctx || !this.on) return;
    const now = this.ctx.currentTime + delay,
      o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    o.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverb);
    o.start(now);
    o.stop(now + duration + 0.1);
    if (type === 'sine' && freq > 200) {
      const overtone = this.ctx.createOscillator(),
        v = this.ctx.createGain();
      overtone.frequency.value = freq * 2.002;
      v.gain.setValueAtTime(vol * 0.13, now);
      v.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.45);
      overtone.connect(v);
      v.connect(this.reverb);
      overtone.start(now);
      overtone.stop(now + duration);
    }
  }

  // Fallback gentle procedural chime loop used only if streaming MP3s are unavailable
  tick() {
    const melody = [329.63, 392, 440, 523.25, 392, 293.66, 329.63, 261.63, 392, 440, 329.63, 293.66];
    this.tone(melody[this.step % melody.length], 5, 0.05);
    if (this.step % 3 === 0) {
      this.tone([130.81, 146.83, 174.61, 130.81][Math.floor(this.step / 3) % 4], 7, 0.03);
      this.tone(196, 7, 0.018, 0.4);
    }
    if (this.step % 2) this.tone(melody[(this.step + 4) % melody.length] * 2, 3, 0.015, 1.2);
    this.step++;
  }

  ambient() {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 5, this.ctx.sampleRate),
      data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + Math.random() * 0.04 - 0.02) / 1.02;
      data[i] = last;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 540;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.038;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    source.start();
  }

  kindle(freq) {
    this.tone(freq, 3, 0.16);
    this.tone(freq * 1.5, 2, 0.045, 0.12);
    this.tone(freq * 2, 2, 0.03, 0.25);
  }

  wind() {
    if (!this.ctx || !this.on) return;
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * 1.2, this.ctx.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
    const s = this.ctx.createBufferSource(),
      f = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain();
    s.buffer = b;
    f.type = 'bandpass';
    f.frequency.value = 800;
    f.Q.value = 0.8;
    g.gain.value = 0.055;
    s.connect(f);
    f.connect(g);
    g.connect(this.reverb);
    g.connect(this.sfxBus);
    s.start();
  }

  success() {
    [261.63, 329.63, 392, 523.25, 659.25].forEach((f, i) => this.tone(f, 5, 0.09, i * 0.22));
  }

  chime() {
    [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 3, 0.055, i * 0.13));
  }
}
