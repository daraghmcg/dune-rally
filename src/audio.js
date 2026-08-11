const MUTE_KEY = 'dune-rally:muted';

function noteFreq(semitonesFromA4) {
  return 440 * Math.pow(2, semitonesFromA4 / 12);
}

const NOTES = {
  C4: noteFreq(-9), F4: noteFreq(-4), A4: noteFreq(0), G4: noteFreq(-2),
  C5: noteFreq(3), E5: noteFreq(7), G5: noteFreq(10), C6: noteFreq(15),
};

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
    this.noiseBuffer = null;
    this._engineOn = false;
  }

  unlock() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.ctx.destination);

    this.noiseBuffer = this._makeNoiseBuffer(2);

    this._buildEngine();
    this._buildDrift();
    this._buildWeather();

    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _makeNoiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    return src;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  // --- continuous engine drone ---
  _buildEngine() {
    const ctx = this.ctx;
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    filter.Q.value = 0.7;
    const gainA = ctx.createGain();
    gainA.gain.value = 0.16;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.06;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    oscA.connect(gainA).connect(filter);
    oscB.connect(gainB).connect(filter);
    filter.connect(engineGain).connect(this.master);

    oscA.frequency.value = 55;
    oscB.frequency.value = 110;
    oscA.start();
    oscB.start();

    this.engine = { oscA, oscB, filter, engineGain };
  }

  setEngineRunning(running) {
    if (!this.ctx) return;
    this._engineOn = running;
    this.engine.engineGain.gain.setTargetAtTime(running ? 0.5 : 0, this.ctx.currentTime, 0.15);
  }

  setEngine(speedRatio, throttleOn) {
    if (!this.ctx || !this._engineOn) return;
    const r = Math.max(0, Math.min(1.3, speedRatio));
    const freq = 55 + r * 230;
    const boost = throttleOn ? 25 : 0;
    this.engine.oscA.frequency.setTargetAtTime(freq + boost, this.ctx.currentTime, 0.05);
    this.engine.oscB.frequency.setTargetAtTime((freq + boost) * 2.003, this.ctx.currentTime, 0.05);
    this.engine.filter.frequency.setTargetAtTime(400 + r * 2400 + boost * 20, this.ctx.currentTime, 0.08);
  }

  // --- drift / tire screech loop ---
  _buildDrift() {
    const ctx = this.ctx;
    const src = this._noiseSource();
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2200;
    filter.Q.value = 1.1;
    const driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    src.connect(filter).connect(driftGain).connect(this.master);
    src.start();
    this.drift = { driftGain };
  }

  setDrift(driftAmount) {
    if (!this.ctx || !this._engineOn) return;
    const g = Math.max(0, Math.min(1, (Math.abs(driftAmount) - 0.04) / 0.5)) * 0.32;
    this.drift.driftGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08);
  }

  // --- weather ambience: wind (sandstorm) + rain loops ---
  _buildWeather() {
    const ctx = this.ctx;

    const windSrc = this._noiseSource();
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 500;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(this.master);
    windSrc.start();

    const rainSrc = this._noiseSource();
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 3200;
    rainFilter.Q.value = 0.5;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(this.master);
    rainSrc.start();

    this.weatherFx = { windGain, rainGain };
  }

  setWeather(kind, intensity01) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const amt = Math.max(0, Math.min(1, intensity01));
    this.weatherFx.windGain.gain.setTargetAtTime(kind === 'sand' ? amt * 0.22 : 0, t, 0.6);
    this.weatherFx.rainGain.gain.setTargetAtTime(kind === 'rain' ? amt * 0.14 : 0, t, 0.6);
  }

  // --- one-shot helpers ---
  _tone(freq, { duration = 0.15, type = 'sine', gain = 0.25, delay = 0, glideTo = null } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  _burst({ duration = 0.18, gain = 0.35, filterFreq = 900, filterType = 'lowpass', delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = this._noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, filterFreq * 0.3), t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  playImpact(strength = 1) {
    const s = Math.max(0.3, Math.min(1.4, strength));
    this._burst({ duration: 0.16 * s, gain: 0.3 * s, filterFreq: 700 });
    this._tone(90, { duration: 0.14 * s, type: 'sine', gain: 0.22 * s });
  }

  playCheckpoint() {
    this._tone(NOTES.C5, { duration: 0.11, type: 'triangle', gain: 0.2 });
    this._tone(NOTES.E5, { duration: 0.16, type: 'triangle', gain: 0.2, delay: 0.07 });
  }

  playLapComplete(isBest) {
    const notes = isBest ? [NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6] : [NOTES.C5, NOTES.E5, NOTES.G5];
    notes.forEach((f, i) => this._tone(f, { duration: 0.22, type: 'triangle', gain: 0.22, delay: i * 0.09 }));
  }

  playVictory() {
    [NOTES.G4, NOTES.C5, NOTES.E5].forEach((f) => this._tone(f, { duration: 0.35, type: 'sawtooth', gain: 0.14, delay: 0 }));
    this._tone(NOTES.C6, { duration: 0.3, type: 'triangle', gain: 0.18, delay: 0.12 });
  }

  playKO() {
    this._tone(NOTES.A4, { duration: 0.18, type: 'sawtooth', gain: 0.2 });
    this._tone(NOTES.F4, { duration: 0.28, type: 'sawtooth', gain: 0.2, delay: 0.14 });
  }

  playBoost() {
    this._burst({ duration: 0.32, gain: 0.18, filterFreq: 2200, filterType: 'highpass' });
    this._tone(220, { duration: 0.35, type: 'sawtooth', gain: 0.15, glideTo: 760 });
  }

  playMenuMove() {
    this._tone(800, { duration: 0.045, type: 'square', gain: 0.08 });
  }

  playMenuConfirm() {
    this._tone(1000, { duration: 0.05, type: 'square', gain: 0.1 });
    this._tone(1400, { duration: 0.09, type: 'square', gain: 0.1, delay: 0.05 });
  }

  playMenuDeny() {
    this._tone(180, { duration: 0.08, type: 'square', gain: 0.16 });
    this._tone(150, { duration: 0.12, type: 'square', gain: 0.16, delay: 0.1 });
  }
}

export const audio = new AudioEngine();
