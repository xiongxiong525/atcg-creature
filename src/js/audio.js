/* audio.js — 极简合成音效：每个碱基一个音高 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const NOTES = [523.25, 587.33, 659.25, 783.99]; // A T C G → C5 D5 E5 G5

  const AudioFX = {
    ctx: null,
    master: null,
    enabled: true,

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
    },

    blip(freq, dur, type, vol, delay) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.12));
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + (dur || 0.12) + 0.03);
    },

    base(i) { this.blip(NOTES[i], 0.13, 'triangle', 0.16); },

    play(name) {
      if (name === 'random') { for (let i = 0; i < 8; i++) this.blip(NOTES[(i * 3) % 4] * (i < 4 ? 1 : 2), 0.1, 'triangle', 0.1, i * 0.045); }
      else if (name === 'mutate') { this.blip(880, 0.06, 'square', 0.05); this.blip(1174, 0.09, 'square', 0.05, 0.05); }
      else if (name === 'evolve') { [0, 1, 2, 3].forEach((i) => this.blip(NOTES[i] * 2, 0.16, 'sine', 0.1, i * 0.09)); }
      else if (name === 'save') { this.blip(659.25, 0.12, 'sine', 0.12); this.blip(987.77, 0.2, 'sine', 0.12, 0.1); }
      else if (name === 'lethal') { this.blip(110, 0.5, 'sawtooth', 0.08); this.blip(82.4, 0.6, 'sawtooth', 0.08, 0.12); }
      else if (name === 'tick') { this.blip(1500, 0.03, 'square', 0.02); }
    },
  };

  DNAF.audio = AudioFX;
})();
