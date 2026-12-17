'use strict';

// Kampüs Patileri • Boğaziçi Pati Vakti - Ses & Mırlama Motoru (Web Audio API)
// Yarış durumu korumalı, mobil uyumlu ve harici dosya gerektirmeyen sentezleyici

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.bgmPlaying = false;
    this.purrGain = null;
    this.purrNodes = null;
    this.purrActive = false;
    this.purrStopTimer = null;
    this.bgmTimer = null;
    this.masterGain = null;
    this.unlocked = false;

    this.setupUnlockListeners();
    this.setupVisibilityGuard();
  }

  setupUnlockListeners() {
    const unlock = () => {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          this.unlocked = true;
        }).catch(() => {});
      } else {
        this.unlocked = true;
      }
      ['touchstart', 'touchend', 'click', 'keydown'].forEach(evt => {
        document.removeEventListener(evt, unlock);
      });
    };

    ['touchstart', 'touchend', 'click', 'keydown'].forEach(evt => {
      document.addEventListener(evt, unlock, { once: true, passive: true });
    });
  }

  setupVisibilityGuard() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.purrActive) {
        this.stopPurr();
      }
    });
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : 0.5, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : 0.5, this.ctx.currentTime);
    }
    if (this.isMuted && this.purrActive) {
      this.stopPurr();
    }
    return this.isMuted;
  }

  playMeow(type = 'normal') {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    try {
      const t = this.ctx.currentTime;
      if (type === 'hiss') {
        this.playHiss();
        return;
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1000, t);
      filter.Q.setValueAtTime(2.5, t);
      osc.type = 'sawtooth';

      if (type === 'baby' || type === 'kitten') {
        osc.frequency.setValueAtTime(650, t);
        osc.frequency.exponentialRampToValueAtTime(1100, t + 0.12);
        osc.frequency.exponentialRampToValueAtTime(800, t + 0.35);

        gain.gain.setValueAtTime(0.01, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.4);
      } else if (type === 'purr_chirp') {
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.linearRampToValueAtTime(620, t + 0.08);
        osc.frequency.linearRampToValueAtTime(500, t + 0.18);

        gain.gain.setValueAtTime(0.01, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.25);
      } else {
        osc.frequency.setValueAtTime(340, t);
        osc.frequency.exponentialRampToValueAtTime(580, t + 0.15);
        osc.frequency.exponentialRampToValueAtTime(320, t + 0.45);

        gain.gain.setValueAtTime(0.01, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.52);
      }
    } catch (e) {}
  }

  // Yarış durumu korumalı, gerçek 26 Hz + nefes ritimli kedi mırlaması
  startPurr() {
    if (this.isMuted) return;

    // Bekleyen durdurma zamanlayıcısı varsa iptal et
    if (this.purrStopTimer) {
      clearTimeout(this.purrStopTimer);
      this.purrStopTimer = null;
      if (this.purrActive && this.purrGain && this.ctx) {
        const t = this.ctx.currentTime;
        this.purrGain.gain.cancelScheduledValues(t);
        this.purrGain.gain.setValueAtTime(this.purrGain.gain.value, t);
        this.purrGain.gain.linearRampToValueAtTime(0.16, t + 0.2);
        return;
      }
    }

    if (this.purrActive) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;

    try {
      const t = this.ctx.currentTime;
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        output[i] = (b0 + b1 + b2) * 0.15;
      }

      const purrSource = this.ctx.createBufferSource();
      purrSource.buffer = noiseBuffer;
      purrSource.loop = true;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(135, t);

      // 26 Hz göğüs titreşimi LFO
      const lfo = this.ctx.createOscillator();
      lfo.frequency.setValueAtTime(26, t);
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.setValueAtTime(65, t);
      lfo.connect(lfoGain);
      lfoGain.connect(lowpass.frequency);

      // 0.65 Hz nefes alma-verme ritmi LFO (gerçekten bağlandı)
      const breathLfo = this.ctx.createOscillator();
      breathLfo.frequency.setValueAtTime(0.65, t);
      const breathGain = this.ctx.createGain();
      breathGain.gain.setValueAtTime(0.05, t);

      this.purrGain = this.ctx.createGain();
      this.purrGain.gain.setValueAtTime(0.01, t);
      this.purrGain.gain.linearRampToValueAtTime(0.16, t + 0.3);

      breathLfo.connect(breathGain);
      breathGain.connect(this.purrGain.gain);

      purrSource.connect(lowpass);
      lowpass.connect(this.purrGain);
      this.purrGain.connect(this.masterGain);

      purrSource.start(t);
      lfo.start(t);
      breathLfo.start(t);

      this.purrNodes = [purrSource, lfo, breathLfo];
      this.purrActive = true;
    } catch (e) {
      this.purrActive = false;
    }
  }

  stopPurr() {
    if (!this.purrActive) return;
    if (this.purrStopTimer) {
      clearTimeout(this.purrStopTimer);
    }

    try {
      if (this.purrGain && this.ctx) {
        const t = this.ctx.currentTime;
        this.purrGain.gain.cancelScheduledValues(t);
        this.purrGain.gain.setValueAtTime(Math.max(0.001, this.purrGain.gain.value), t);
        this.purrGain.gain.linearRampToValueAtTime(0.0005, t + 0.22);
      }

      const nodesToStop = this.purrNodes;
      this.purrStopTimer = setTimeout(() => {
        if (nodesToStop) {
          nodesToStop.forEach(n => {
            try { n.stop(); } catch (e) {}
            try { n.disconnect(); } catch (e) {}
          });
        }
        if (this.purrNodes === nodesToStop) {
          this.purrNodes = null;
          this.purrGain = null;
          this.purrActive = false;
        }
        this.purrStopTimer = null;
      }, 240);
    } catch (e) {
      this.purrActive = false;
      this.purrStopTimer = null;
    }
  }

  playCrunch() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const dt = t + i * 0.11;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(280 + Math.random() * 150, dt);
        osc.frequency.exponentialRampToValueAtTime(80, dt + 0.06);

        gain.gain.setValueAtTime(0.12, dt);
        gain.gain.exponentialRampToValueAtTime(0.001, dt + 0.07);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(dt);
        osc.stop(dt + 0.08);
      }
    } catch (e) {}
  }

  playSlurp() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const dt = t + i * 0.14;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(450 + i * 60, dt);
        osc.frequency.exponentialRampToValueAtTime(180, dt + 0.08);

        gain.gain.setValueAtTime(0.15, dt);
        gain.gain.exponentialRampToValueAtTime(0.001, dt + 0.09);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(dt);
        osc.stop(dt + 0.1);
      }
    } catch (e) {}
  }

  playHiss() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.25);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.15;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2800, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      noise.start(t);
      noise.stop(t + 0.26);
    } catch (e) {}
  }

  playSuccess() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const dt = t + idx * 0.08;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, dt);

        gain.gain.setValueAtTime(0.12, dt);
        gain.gain.exponentialRampToValueAtTime(0.001, dt + 0.35);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(dt);
        osc.stop(dt + 0.4);
      });
    } catch (e) {}
  }

  playCoin() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(987.77, t);
      osc.frequency.setValueAtTime(1318.51, t + 0.07);

      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    } catch (e) {}
  }

  playCameraSnap() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.05);

      setTimeout(() => {
        if (this.isMuted || !this.ctx || !this.masterGain) return;
        const t2 = this.ctx.currentTime;
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(220, t2);
        osc2.frequency.linearRampToValueAtTime(320, t2 + 0.2);
        gain2.gain.setValueAtTime(0.05, t2);
        gain2.gain.linearRampToValueAtTime(0.001, t2 + 0.2);
        osc2.connect(gain2);
        gain2.connect(this.masterGain);
        osc2.start(t2);
        osc2.stop(t2 + 0.22);
      }, 80);
    } catch (e) {}
  }

  playShipHorn() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(196, t);
      osc2.frequency.setValueAtTime(247, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(450, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.3);
      gain.gain.linearRampToValueAtTime(0.06, t + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.9);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 2.0);
      osc2.stop(t + 2.0);
    } catch (e) {}
  }

  playSeagull() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';

      osc.frequency.setValueAtTime(1400, t);
      osc.frequency.linearRampToValueAtTime(2100, t + 0.08);
      osc.frequency.linearRampToValueAtTime(1200, t + 0.22);

      gain.gain.setValueAtTime(0.01, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    } catch (e) {}
  }

  startBgm() {
    if (this.bgmPlaying) return;
    this.init();
    this.bgmPlaying = true;

    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23]
    ];

    let chordIdx = 0;
    const playChordStep = () => {
      if (!this.bgmPlaying) return;
      if (!this.isMuted && !document.hidden && this.ctx && this.masterGain) {
        try {
          const chord = chords[chordIdx];
          const t = this.ctx.currentTime;
          chord.forEach(freq => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const filter = this.ctx.createBiquadFilter();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);

            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(550, t);

            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.022, t + 0.6);
            gain.gain.linearRampToValueAtTime(0.015, t + 2.4);
            gain.gain.exponentialRampToValueAtTime(0.0005, t + 3.8);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.masterGain);

            osc.start(t);
            osc.stop(t + 4.0);
          });

          if (Math.random() < 0.22) {
            setTimeout(() => { if (this.bgmPlaying) this.playSeagull(); }, 1200);
          } else if (Math.random() < 0.1) {
            setTimeout(() => { if (this.bgmPlaying) this.playShipHorn(); }, 1800);
          }
        } catch (e) {}
      }

      chordIdx = (chordIdx + 1) % chords.length;
      this.bgmTimer = setTimeout(playChordStep, 4000);
    };

    playChordStep();
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

window.soundEngine = new SoundEngine();
