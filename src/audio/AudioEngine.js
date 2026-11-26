/**
 * AudioEngine — Hybrid Leonxlnx/earshot real-recorded/recipe SFX playback + Web Audio adaptive BGM.
 * Loads earshot manifest (multi-variation takes + seamless cathedral wind bed) and plays
 * zero-latency non-repeating randomized takes with procedural Web Audio fallback.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.ambienceGain = null;
    this.reverb = null;
    this.noiseBuffer = null;

    this.buffers = new Map(); // name -> AudioBuffer[]
    this.lastPick = new Map(); // name -> last idx played
    this.rawFiles = new Map(); // name -> string[] candidate URLs
    this.windSource = null;

    this.muted = false;
    this.sfxVol = 0.82;
    this.bgmVol = 0.45;

    this.mode = 'none'; // 'title' | 'explore' | 'boss' | 'victory' | 'gameover' | 'none'
    this.stepIndex = 0;
    this.seqTimer = null;
  }

  async loadManifest(url = './assets/audio/manifest.json') {
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      const data = await res.json();
      const entries = Array.isArray(data.sounds) ? data.sounds : (Array.isArray(data.files) ? data.files : []);
      for (const item of entries) {
        const rawName = item.name || '';
        // Group multi-take names like step_1, step_2 -> step
        const m = rawName.match(/^(.+)_(\d+)$/);
        const group = m ? m[1] : rawName;
        const candidates = [];
        if (item.files && item.files.length) {
          for (const f of item.files) candidates.push(`./assets/audio/${f}`);
        } else if (item.file) {
          candidates.push(`./assets/audio/${item.file}`);
        }
        if (!this.rawFiles.has(group)) this.rawFiles.set(group, []);
        this.rawFiles.get(group).push(candidates);
      }
      if (this.ctx) this._decodeAllQueued();
      return true;
    } catch {
      return false;
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.master);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmVol;
      this.bgmGain.connect(this.master);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.sfxVol * 0.24;
      this.ambienceGain.connect(this.master);

      this.reverb = this._createReverb(1.3, 2.8);
      const revWet = this.ctx.createGain();
      revWet.gain.value = 0.22;
      this.reverb.connect(revWet);
      revWet.connect(this.master);

      this.noiseBuffer = this._createNoiseBuffer(1.2);
      this._decodeAllQueued();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  async _decodeAllQueued() {
    if (!this.ctx || this._decodingStarted || this.rawFiles.size === 0) return;
    this._decodingStarted = true;
    const tasks = [];
    for (const [group, takeLists] of this.rawFiles.entries()) {
      tasks.push((async () => {
        const decoded = [];
        for (const candidates of takeLists) {
          for (const url of candidates) {
            try {
              const res = await fetch(url);
              if (!res.ok) continue;
              const arr = await res.arrayBuffer();
              const buf = await this.ctx.decodeAudioData(arr);
              decoded.push(buf);
              break;
            } catch {
              // try next format candidate (e.g. mp3 fallback)
            }
          }
        }
        if (decoded.length) {
          this.buffers.set(group, decoded);
          if (group === 'windBed' && (this.mode === 'explore' || this.mode === 'title')) {
            this._startWindBed();
          }
        }
      })());
    }
    await Promise.all(tasks);
  }

  _startWindBed() {
    if (!this.ctx || this.windSource) return;
    const bufs = this.buffers.get('windBed');
    if (!bufs || !bufs.length) return;
    const src = this.ctx.createBufferSource();
    src.buffer = bufs[0];
    src.loop = true;
    src.connect(this.ambienceGain);
    src.start();
    this.windSource = src;
  }

  _stopWindBed() {
    if (this.windSource) {
      try { this.windSource.stop(); } catch {}
      this.windSource = null;
    }
  }

  setVolumes(bgm, sfx, muted = this.muted) {
    this.bgmVol = bgm;
    this.sfxVol = sfx;
    this.muted = muted;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.03);
    this.bgmGain.gain.setTargetAtTime(bgm, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(sfx, now, 0.03);
    this.ambienceGain.gain.setTargetAtTime(sfx * 0.24, now, 0.05);
  }

  setMusicMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.stepIndex = 0;
    if (this.seqTimer) {
      clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
    if (mode === 'none') {
      this._stopWindBed();
      return;
    }
    this.unlock();

    if (mode === 'explore' || mode === 'title') this._startWindBed();
    else this._stopWindBed();

    if (mode === 'victory') {
      if (!this._playBuffer('victoryFanfare', 0.9, false)) {
        this._playVictoryFanfare();
      }
      return;
    }
    if (mode === 'gameover') {
      this._playGameOverDirge();
      return;
    }

    const bpmMs = mode === 'boss' ? 110 : 165;
    this.seqTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      if (this.mode === 'boss') this._tickBossStep();
      else if (this.mode === 'explore' || this.mode === 'title') this._tickExploreStep();
    }, bpmMs);
  }

  _playBuffer(name, vol = 0.9, jitterPitch = true) {
    if (!this.ctx || this.muted) return false;
    const list = this.buffers.get(name);
    if (!list || !list.length) return false;

    let idx = 0;
    if (list.length > 1) {
      const prev = this.lastPick.get(name) ?? -1;
      do {
        idx = Math.floor(Math.random() * list.length);
      } while (idx === prev);
      this.lastPick.set(name, idx);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = list[idx];
    if (jitterPitch) {
      src.playbackRate.value = 0.95 + Math.random() * 0.1;
    }
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
    return true;
  }

  // --- Sequencer patterns (D Phrygian / Dorian Gothic) ---
  _tickExploreStep() {
    const i = this.stepIndex % 32;
    this.stepIndex += 1;
    const arp = [146.83, 220.0, 261.63, 293.66, 233.08, 220.0, 174.61, 196.0,
                 146.83, 220.0, 261.63, 329.63, 293.66, 261.63, 220.0, 174.61,
                 130.81, 196.0, 233.08, 261.63, 220.0, 196.0, 155.56, 174.61,
                 146.83, 207.65, 220.0, 293.66, 261.63, 220.0, 164.81, 146.83];
    const freq = arp[i];
    if (i % 2 === 0 || i % 8 === 7) this._bgmPluck(freq, 0.28, 0.13);
    if (i % 16 === 0) this._bgmPad(i === 0 ? 73.42 : 65.41, 2.4, 0.16);
    if (i % 8 === 0) this._bgmBell(freq * 2, 0.85, 0.05);
  }

  _tickBossStep() {
    const i = this.stepIndex % 16;
    this.stepIndex += 1;
    const ostinato = [73.42, 73.42, 87.31, 73.42, 98.0, 73.42, 82.41, 77.78,
                      73.42, 73.42, 110.0, 98.0, 87.31, 82.41, 77.78, 69.3];
    this._bgmBassHit(ostinato[i], 0.14, 0.2);
    if (i % 4 === 0) this._bgmDrum(54, 0.22, 0.32);
    if (i % 4 === 2) this._bgmSnare(0.12, 0.14);
    const lead = [293.66, 0, 349.23, 0, 392.0, 349.23, 329.63, 0,
                  440.0, 0, 392.0, 349.23, 329.63, 293.66, 277.18, 0];
    if (lead[i] > 0) this._bgmBrass(lead[i], 0.22, 0.11);
    if (i % 8 === 0) this._bgmPad(73.42, 0.9, 0.13);
  }

  _playVictoryFanfare() {
    const notes = [[293.66, 0.0, 0.25], [349.23, 0.14, 0.25], [440.0, 0.28, 0.25], [587.33, 0.45, 1.1], [440.0, 0.45, 1.1]];
    for (const [f, delay, dur] of notes) {
      setTimeout(() => { if (this.ctx) this._bgmBrass(f, dur, 0.2); }, delay * 1000);
    }
  }

  _playGameOverDirge() {
    const notes = [[220.0, 0.0, 0.6], [196.0, 0.35, 0.6], [174.61, 0.7, 0.7], [146.83, 1.1, 1.4]];
    for (const [f, delay, dur] of notes) {
      setTimeout(() => { if (this.ctx) this._bgmPad(f, dur, 0.22); }, delay * 1000);
    }
  }

  // --- Sound Effects (earshot decoded buffers first, Web Audio procedural fallback) ---
  play(name) {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const gains = {
      step: 0.48,
      jump: 0.72,
      land: 0.76,
      dash: 0.75,
      slash1: 0.85,
      slash2: 0.85,
      slash3: 0.95,
      plunge: 0.92,
      runeWave: 0.9,
      hitFlesh: 0.9,
      hitArmor: 0.88,
      parrySuccess: 1.05,
      guardBlock: 0.82,
      playerHurt: 0.9,
      healFlask: 0.85,
      bonfireLit: 0.92,
      pickup: 0.72,
      crossbowShot: 0.85,
      bossRoar: 1.0,
      bossSlam: 1.0,
      crateBreak: 0.86,
      gateSlam: 0.95,
      uiClick: 0.65,
      victoryFanfare: 0.95,
    };
    const noJitter = name === 'pickup' || name === 'uiClick' || name === 'victoryFanfare' || name === 'healFlask';
    if (this._playBuffer(name, gains[name] ?? 0.85, !noJitter)) {
      return;
    }

    // Fallback Web Audio synth if buffer still decoding or absent
    const t = this.ctx.currentTime;
    switch (name) {
      case 'step':
        this._noiseBurst(t, 0.045, 420 + Math.random() * 140, 'bandpass', 0.14, false);
        break;
      case 'jump':
        this._sweep(t, 'triangle', 150, 340, 0.13, 0.18, true);
        break;
      case 'land':
        this._sweep(t, 'sine', 120, 42, 0.11, 0.26, false);
        break;
      case 'dash':
        this._noiseBurst(t, 0.18, 1200, 'bandpass', 0.24, true);
        break;
      case 'slash1':
        this._swordWhoosh(t, 1500, 520, 0.14, 0.28);
        break;
      case 'slash2':
        this._swordWhoosh(t, 1850, 680, 0.13, 0.28);
        break;
      case 'slash3':
        this._swordWhoosh(t, 1100, 260, 0.22, 0.36);
        break;
      case 'plunge':
        this._swordWhoosh(t, 900, 210, 0.2, 0.3);
        break;
      case 'runeWave':
        this._sweep(t, 'sawtooth', 320, 880, 0.2, 0.22, true);
        break;
      case 'hitFlesh':
        this._sweep(t, 'triangle', 200, 55, 0.11, 0.35, true);
        break;
      case 'hitArmor':
        this._metalPing(t, 1180, 0.22, 0.24);
        break;
      case 'parrySuccess':
        this._metalPing(t, 1046, 0.55, 0.36);
        this._metalPing(t, 1568, 0.5, 0.3);
        break;
      case 'guardBlock':
        this._metalPing(t, 520, 0.2, 0.24);
        break;
      case 'playerHurt':
        this._sweep(t, 'sawtooth', 220, 72, 0.22, 0.32, true);
        break;
      case 'healFlask':
        this._metalPing(t, 659.25, 0.35, 0.18);
        break;
      case 'bonfireLit':
        this._noiseBurst(t, 0.45, 650, 'bandpass', 0.28, true);
        break;
      case 'pickup':
        this._metalPing(t, 784, 0.25, 0.16);
        break;
      case 'crossbowShot':
        this._sweep(t, 'triangle', 640, 210, 0.09, 0.22, false);
        break;
      case 'bossRoar':
        this._sweep(t, 'sawtooth', 140, 48, 0.65, 0.38, true);
        break;
      case 'bossSlam':
      case 'gateSlam':
        this._sweep(t, 'sine', 135, 32, 0.38, 0.48, true);
        break;
      case 'crateBreak':
        this._noiseBurst(t, 0.14, 520, 'bandpass', 0.26, false);
        break;
      case 'uiClick':
        this._metalPing(t, 660, 0.09, 0.12);
        break;
    }
  }

  _connectSfx(node, sendReverb) {
    node.connect(this.sfxGain);
    if (sendReverb && this.reverb) node.connect(this.reverb);
  }

  _sweep(t, type, f0, f1, dur, vol, sendReverb) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    this._connectSfx(g, sendReverb);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _metalPing(t, freq, dur, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    this._connectSfx(g, true);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _swordWhoosh(t, f0, f1, dur, vol) {
    this._noiseBurst(t, dur, f0, 'bandpass', vol, true, f1);
  }

  _noiseBurst(t, dur, freq, filterType, vol, sendReverb, endFreq = null) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    this._connectSfx(g, sendReverb);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  _bgmPluck(freq, dur, vol) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(320, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bgmGain);
    if (this.reverb) g.connect(this.reverb);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bgmPad(freq, dur, vol) {
    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 1.004, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.bgmGain);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  _bgmBell(freq, dur, vol) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.bgmGain);
    if (this.reverb) g.connect(this.reverb);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bgmBassHit(freq, dur, vol) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bgmBrass(freq, dur, vol) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bgmGain);
    if (this.reverb) g.connect(this.reverb);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bgmDrum(freq, dur, vol) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 2.1, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bgmSnare(dur, vol) {
    const t = this.ctx.currentTime;
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 950;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.bgmGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  _createNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _createReverb(seconds, decay) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }
}
