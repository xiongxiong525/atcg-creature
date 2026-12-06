/* core.js — 基础工具：碱基常量、随机数、弹簧 */
(function () {
  'use strict';
  const DNAF = (window.DNAF = window.DNAF || {});

  window.addEventListener('error', (e) => {
    console.error('[DNAF] ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno);
  });
  window.addEventListener('unhandledrejection', (e) => {
    console.error('[DNAF] promise: ' + (e.reason && e.reason.message ? e.reason.message : e.reason));
  });

  DNAF.BASES = ['A', 'T', 'C', 'G'];
  DNAF.BASE_IDX = { A: 0, T: 1, C: 2, G: 3 };
  DNAF.COMPLEMENT = { A: 'T', T: 'A', C: 'G', G: 'C' };
  DNAF.BASE_COLORS = { A: '#ff7a59', T: '#ffd166', C: '#2fd6a3', G: '#4cc9f0' };
  DNAF.GENE_COUNT = 12;
  DNAF.SEQ_LEN = 36;

  DNAF.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  DNAF.lerp = (a, b, t) => a + (b - a) * t;
  DNAF.smooth = (t) => t * t * (3 - 2 * t);
  DNAF.smoothstep = (a, b, x) => {
    const t = DNAF.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  DNAF.damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

  DNAF.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  DNAF.hashStr = function (s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  // 带过冲的弹簧，用于部件"生长"动画
  DNAF.Spring = class {
    constructor(v) {
      this.x = v === undefined ? 1 : v;
      this.v = 0;
      this.target = this.x;
      this.k = 150;
      this.d = 13;
    }
    snap(v) {
      this.x = v;
      this.v = 0;
      this.target = v;
    }
    update(dt) {
      const steps = dt > 0.02 ? 2 : 1;
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const a = -this.k * (this.x - this.target) - this.d * this.v;
        this.v += a * h;
        this.x += this.v * h;
      }
      return this.x;
    }
  };
})();
