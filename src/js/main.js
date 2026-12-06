/* main.js — 场景、渲染循环、相机、状态管理 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const THREE = window.THREE;
  const { clamp, damp } = DNAF;
  const G = DNAF.genome, T = DNAF.traits;

  const canvas = document.getElementById('stage');
  const area = document.getElementById('stageArea');
  const helixBox = document.getElementById('helixBox');
  const GAL_KEY = 'dna-forge-gallery-v1';
  const FLOW = { walk: 0.9, swim: 0.8, fly: 2.2, crawl: 0.25, float: 0.2, drift: 0.1, cilia: 0.4, amoeba: 0.12 };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    document.getElementById('hud').textContent = '无法创建 WebGL 上下文，3D 舞台不可用。请换用较新的 Chrome / Edge / Firefox。';
    throw e;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;
  renderer.setClearColor(0x05070d, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);

  // 程序化的环境反射（柔光箱），让材质有点光泽
  (function () {
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 8), new THREE.MeshBasicMaterial({ color: 0x5d6b82, side: THREE.BackSide })));
    const panel = (hex, x, y, z, s) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial({ color: hex }));
      m.material.color.multiplyScalar(3);
      m.position.set(x, y, z);
      es.add(m);
    };
    panel(0xffffff, 0, 12, 2, 9);
    panel(0xffe2b8, -12, 3, 6, 6);
    panel(0x9cc4ff, 12, 2, -6, 6);
    scene.environment = pm.fromScene(es, 0.04).texture;
    pm.dispose();
  })();

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function parseHash() {
    const out = {};
    try {
      const q = new URLSearchParams(location.hash.replace(/^#/, ''));
      out.dna = q.get('dna');
      out.env = q.get('env');
    } catch (_) {}
    return out;
  }

  const App = {
    seq: '',
    pheno: null,
    envKey: 'auto',
    resolvedEnv: 'reef',
    history: [],
    future: [],
    lastCommitted: '',
    listeners: [],
    flow: 0,
    helixOn: true,
    cam: { az: 0.6, pol: 1.3, dist: 9, tAz: 0.6, tPol: 1.3, tDist: 9, ty: 1, tTy: 1, tz: 0, tTz: 0, bound: 2.2, zoom: 1, idle: 0, auto: true },

    onChange(fn) { this.listeners.push(fn); },
    emit() {
      for (const fn of this.listeners) fn(this);
      clearTimeout(this.hashTimer);
      this.hashTimer = setTimeout(() => this.writeHash(), 400);
    },
    writeHash() {
      const h = '#dna=' + this.seq + (this.envKey !== 'auto' ? '&env=' + this.envKey : '');
      try { history.replaceState(null, '', h); } catch (_) { location.hash = h; }
    },

    init() {
      this.env = new DNAF.Environment(scene);
      this.creature = new DNAF.Creature();
      scene.add(this.creature.root);
      this.helix = new DNAF.Helix();
      this.seq = G.randomSeq();
      const h = parseHash();
      if (h.dna && G.isValidSeq(h.dna)) this.seq = h.dna;
      if (h.env && (h.env === 'auto' || T.ENVS[h.env])) this.envKey = h.env;
      this.lastCommitted = this.seq;
      this.resize();
      this.apply(true);
      this.cam.dist = this.cam.tDist;
      this.cam.ty = this.cam.tTy;
      this.cam.tz = this.cam.tTz;
      this.bindPointer();
      window.addEventListener('resize', () => this.resize());
      requestAnimationFrame(frame);
    },

    resolveEnv(p) {
      if (this.envKey !== 'auto') return this.envKey;
      const list = T.habitats(p);
      if (!list.length) return this.resolvedEnv || 'reef';
      const best = list[0];
      if (this.resolvedEnv && this.resolvedEnv !== best.key) {
        const cur = list.find((x) => x.key === this.resolvedEnv);
        if (cur && best.score - cur.score < 8) return this.resolvedEnv;
      }
      return best.key;
    },

    apply(instant) {
      const p = this.pheno = T.buildPhenotype(this.seq);
      this.creature.setPhenotype(p, { instant: instant });
      this.helix.setSequence(this.seq);
      const wasLethal = this.wasLethal;
      this.wasLethal = p.lethal;
      if (p.lethal && !wasLethal) DNAF.audio.play('lethal');
      this.resolvedEnv = this.resolveEnv(p);
      this.env.set(this.resolvedEnv);
      this.fit();
      this.emit();
    },

    change(seq) {
      if (seq === this.seq) return false;
      this.seq = seq;
      this.apply(false);
      return true;
    },
    setSequence(seq) { return G.isValidSeq(seq) && this.change(seq); },
    setBase(pos, b) { return this.change(this.seq.substr(0, pos) + b + this.seq.substr(pos + 1)); },
    commit() {
      if (this.lastCommitted === this.seq) return;
      this.history.push(this.lastCommitted);
      if (this.history.length > 200) this.history.shift();
      this.future.length = 0;
      this.lastCommitted = this.seq;
      this.emit();
    },
    undo() {
      if (!this.history.length) return;
      this.future.push(this.seq);
      this.seq = this.history.pop();
      this.lastCommitted = this.seq;
      this.apply(false);
    },
    redo() {
      if (!this.future.length) return;
      this.history.push(this.seq);
      this.seq = this.future.pop();
      this.lastCommitted = this.seq;
      this.apply(false);
    },
    mutate() {
      if (DNAF.ui.spinning) return;
      if (this.change(G.mutate(this.seq, 1))) { this.commit(); DNAF.audio.play('mutate'); }
    },
    setEnv(key) {
      this.envKey = key;
      this.resolvedEnv = this.resolveEnv(this.pheno);
      this.env.set(this.resolvedEnv);
      this.emit();
    },
    setHighlight(gi) {
      this.creature.highlight = gi;
      this.helix.setHighlight(gi);
    },

    // 相机取景：让生物完整落在舞台中央
    fit() {
      const box = this.creature.box;
      this.cam.box = box || null;
      this.cam.bound = this.creature.boundR;
      this.cam.tTy = box ? Math.max(0.45, (box.y0 + box.y1) / 2) : 1;
      this.cam.tTz = this.creature.centerZ || 0;
      this.updateDist();
    },
    updateDist() {
      const w = area.clientWidth || 1, h = area.clientHeight || 1;
      const fov = (camera.fov * Math.PI) / 180;
      const t = Math.tan(fov / 2), aspect = w / h;
      const c = this.cam, box = c.box;
      if (!box) {
        c.tDist = ((c.bound * 1.18) / (2 * t) + 0.6) * c.zoom;
        return;
      }
      // 把包围盒 8 个角点投影到相机坐标系，求"全部落在视锥内"的最小距离。
      // 相机缓慢自转，所以四个方位角都校验一次，转动时也不会被裁切。
      const sp = Math.sin(c.tPol), cp = Math.cos(c.tPol);
      let need = 0;
      for (let k = 0; k < 4; k++) {
        const az = c.tAz + (k * Math.PI) / 2;
        const sa = Math.sin(az), ca = Math.cos(az);
        const fx = -sa * sp, fy = -cp, fz = -ca * sp;      // 视线方向
        const rx = ca, rz = -sa;                            // 屏幕右方向
        const ux = -sa * cp, uy = sp, uz = -ca * cp;        // 屏幕上方向
        for (let i = 0; i < 8; i++) {
          const px = (i & 1 ? 1 : -1) * box.x;
          const py = (i & 2 ? box.y1 : box.y0) - c.tTy;
          const pz = (i & 4 ? box.z1 : box.z0) - c.tTz;
          const depth = px * fx + py * fy + pz * fz;
          const hx = px * rx + pz * rz;
          const vy = px * ux + py * uy + pz * uz;
          need = Math.max(need, Math.abs(hx) / (t * aspect) - depth, Math.abs(vy) / t - depth);
        }
      }
      c.tDist = (need * 1.05 + 0.3) * c.zoom;
    },
    resize() {
      const w = area.clientWidth, h = area.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      this.helixOn = h >= 360 && w >= 420;
      helixBox.style.display = this.helixOn ? '' : 'none';
      this.updateDist();
    },
    updateCamera(dt) {
      const c = this.cam;
      c.idle += dt;
      if (c.idle > 6 && c.auto) c.tAz += dt * 0.12;
      c.az = damp(c.az, c.tAz, 10, dt);
      c.pol = damp(c.pol, c.tPol, 10, dt);
      c.dist = damp(c.dist, c.tDist, 5, dt);
      c.ty = damp(c.ty, c.tTy, 5, dt);
      c.tz = damp(c.tz, c.tTz, 5, dt);
      const sp = Math.sin(c.pol);
      camera.position.set(Math.sin(c.az) * sp * c.dist, c.ty + Math.cos(c.pol) * c.dist, c.tz + Math.cos(c.az) * sp * c.dist);
      camera.lookAt(0, c.ty, c.tz);
    },

    bindPointer() {
      const pts = new Map();
      let moved = 0, pinch = 0;
      canvas.addEventListener('pointerdown', (e) => {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        moved = 0;
        canvas.classList.add('drag');
        this.cam.idle = 0;
        DNAF.ui.hidePopover();
      });
      canvas.addEventListener('pointermove', (e) => {
        const p = pts.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        p.x = e.clientX; p.y = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        if (pts.size === 1) {
          this.cam.tAz -= dx * 0.007;
          this.cam.tPol = clamp(this.cam.tPol - dy * 0.007, 0.3, 1.5);
        } else if (pts.size === 2) {
          const a = Array.from(pts.values());
          const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
          if (pinch > 0 && d > 0) { this.cam.zoom = clamp((this.cam.zoom * pinch) / d, 0.45, 2.6); this.updateDist(); }
          pinch = d;
        }
        this.cam.idle = 0;
      });
      const up = (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.delete(e.pointerId);
        pinch = 0;
        if (!pts.size) canvas.classList.remove('drag');
        if (moved < 6 && e.type === 'pointerup') {
          const fam = this.pick(e.clientX, e.clientY);
          if (fam) DNAF.ui.showPopover(e.clientX, e.clientY, fam);
        }
      };
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.cam.zoom = clamp(this.cam.zoom * Math.exp(e.deltaY * 0.0012), 0.45, 2.6);
        this.updateDist();
        this.cam.idle = 0;
      }, { passive: false });
      canvas.addEventListener('dblclick', () => {
        const c = this.cam;
        c.tAz = 0.6; c.tPol = 1.3; c.zoom = 1; c.idle = 0;
        this.updateDist();
      });
    },

    pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(this.creature.root, true);
      for (const h of hits) {
        let o = h.object;
        while (o && !o.userData.family) o = o.parent;
        if (o) return o.userData.family;
      }
      return null;
    },

    render() {
      const w = area.clientWidth, h = area.clientHeight;
      if (!w || !h) return;
      renderer.setViewport(0, 0, w, h);
      renderer.clear();
      renderer.render(scene, camera);
      if (this.helixOn) this.helix.render(renderer, helixBox.offsetLeft, h - helixBox.offsetTop - helixBox.offsetHeight, helixBox.offsetWidth, helixBox.offsetHeight);
    },

    snapshot() {
      this.render();
      const w = 320, h = 240;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      const sw = canvas.width, sh = canvas.height;
      const ar = w / h;
      let cw = sw * 0.8, ch = cw / ar;
      if (ch > sh) { ch = sh; cw = sh * ar; }
      x.drawImage(canvas, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
      try { return c.toDataURL('image/jpeg', 0.82); } catch (_) { return ''; }
    },

    // 图鉴（localStorage）
    galleryLoad() {
      try { const v = JSON.parse(localStorage.getItem(GAL_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; }
    },
    gallerySave(entry) {
      try {
        const list = this.galleryLoad();
        list.unshift(entry);
        if (list.length > 24) list.length = 24;
        localStorage.setItem(GAL_KEY, JSON.stringify(list));
        return true;
      } catch (_) { return false; }
    },
    galleryRemove(id) {
      try { localStorage.setItem(GAL_KEY, JSON.stringify(this.galleryLoad().filter((x) => x.id !== id))); } catch (_) {}
    },
    save() {
      const p = this.pheno;
      return this.gallerySave({ id: p.id + '-' + Date.now().toString(36), name: p.name, common: p.commonName, seq: this.seq, env: this.envKey, thumb: this.snapshot(), time: Date.now() });
    },
    loadEntry(it) {
      if (!it || !G.isValidSeq(it.seq)) return;
      this.change(it.seq);
      this.commit();
      if (it.env && (it.env === 'auto' || T.ENVS[it.env])) this.setEnv(it.env);
    },
    shareUrl() {
      const base = location.href.split('#')[0];
      return base + '#dna=' + this.seq + (this.envKey !== 'auto' ? '&env=' + this.envKey : '');
    },

    // 自然选择：每 45ms 演化一代，便于观察适应度曲线
    evolveAsync(envKey, gens, onGen, onDone) {
      const popSize = 28;
      const start = this.seq;
      let pop = [start];
      while (pop.length < popSize) pop.push(G.mutate(start, 2 + ((Math.random() * 4) | 0)));
      const hist = [];
      const startScore = T.fitness(T.buildPhenotype(start), envKey).score;
      let g = 0;
      const step = () => {
        const scored = pop.map((s) => ({ s: s, f: T.fitness(T.buildPhenotype(s), envKey).score }));
        scored.sort((a, b) => b.f - a.f);
        hist.push(scored[0].f);
        onGen(hist, g);
        if (g >= gens) {
          onDone({ best: scored[0].s, score: scored[0].f, hist: hist, startScore: startScore, gens: gens });
          return;
        }
        g++;
        const elites = scored.slice(0, 6).map((x) => x.s);
        const next = elites.slice(0, 2);
        while (next.length < popSize) {
          let child = G.crossover(elites[(Math.random() * 6) | 0], elites[(Math.random() * 6) | 0]);
          if (Math.random() < 0.85) child = G.mutate(child, 1 + ((Math.random() * 3) | 0));
          next.push(child);
        }
        pop = next;
        setTimeout(step, 45);
      };
      step();
    },
  };

  let last = performance.now(), clock = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    clock += dt;
    App.updateCamera(dt);
    App.creature.update(dt);
    const p = App.pheno;
    const flow = p && !p.lethal ? FLOW[p.loco] * (0.5 + p.traits.speed / 100) : 0;
    App.flow = damp(App.flow, flow, 3, dt);
    App.env.update(clock, dt, App.flow);
    App.helix.update(clock);
    App.render();
  }

  DNAF.app = App;
  DNAF.ui.init(App);
  App.init();
})();
