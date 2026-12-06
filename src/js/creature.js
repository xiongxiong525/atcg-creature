/* creature.js — 程序化生物：表型参数 → 3D 形态与动画 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const THREE = window.THREE;
  const { clamp, lerp, smooth, damp, Spring } = DNAF;
  const { Tube, capProfile, segMod, bodyProfile, finGeometry, tailFinGeometry, tint, ik2 } = DNAF.geo;
  const { hsl, FAMILY_GENES } = DNAF.traits;
  const TAU = Math.PI * 2;
  const V3 = THREE.Vector3;

  const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _f = new V3(), _g = new V3();
  const _ta = new V3(), _tb = new V3(), _tu = new V3(), _ts = new V3();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3();
  const Y_AXIS = new V3(0, 1, 0), Z_AXIS = new V3(0, 0, 1);

  let SH = null;
  function shared() {
    if (SH) return SH;
    SH = {
      sphere: new THREE.SphereGeometry(1, 28, 18),
      sphereLo: new THREE.SphereGeometry(1, 14, 10),
      ico: new THREE.IcosahedronGeometry(1, 1),
      cone: new THREE.ConeGeometry(1, 1, 10, 1).translate(0, 0.5, 0),
      cone4: new THREE.ConeGeometry(1, 1, 5, 1).translate(0, 0.5, 0),
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 10, 1),
      plate: new THREE.SphereGeometry(1, 10, 6),
      skirt: new THREE.CylinderGeometry(1, 1.24, 0.3, 40, 1, true),
    };
    return SH;
  }

  const FAMILY_MATS = {
    body: ['body'],
    head: ['head', 'flesh'],
    eyes: ['eyeWhite', 'eyeDark', 'eyeComp'],
    mouth: ['mouth', 'tooth'],
    limbs: ['limbs'],
    fin: ['fin'],
    tail: ['tail'],
    skin: ['skin'],
    glow: [],
  };

  function makeMaterials(p) {
    const pg = p.pigment;
    const base = { roughness: 0.58, metalness: 0.04, envMapIntensity: 0.45 };
    const m = {};
    m.body = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.58, metalness: 0.04, envMapIntensity: 0.45 });
    m.head = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.04, envMapIntensity: 0.45 });
    m.limbs = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.04, envMapIntensity: 0.45 });
    m.tail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.04, envMapIntensity: 0.45 });
    m.flesh = new THREE.MeshStandardMaterial({ color: pg.c1, roughness: 0.6, metalness: 0.04, envMapIntensity: 0.45 });
    m.skin = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1, envMapIntensity: 0.6 });
    m.fin = new THREE.MeshStandardMaterial({ color: pg.c2.clone().lerp(pg.c1, 0.35), roughness: 0.45, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: 0.92, envMapIntensity: 0.5 });
    m.eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.25, metalness: 0, envMapIntensity: 0.8 });
    m.eyeDark = new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 0.15, metalness: 0.1, envMapIntensity: 1.0 });
    m.eyeComp = new THREE.MeshStandardMaterial({ color: hsl(pg.hue + 150, 0.55, 0.32), roughness: 0.22, metalness: 0.75, flatShading: true, envMapIntensity: 1.2 });
    m.mouth = new THREE.MeshStandardMaterial({ color: pg.c3, roughness: 0.38, metalness: 0.05, envMapIntensity: 0.6 });
    m.tooth = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.3 });
    m.glow = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: hsl(pg.hue + 60, 0.9, 0.6), emissiveIntensity: 2.2, roughness: 0.4 });
    m.bubble = new THREE.MeshStandardMaterial({ color: 0xcfefff, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.38, envMapIntensity: 1.2 });
    m.cell = new THREE.MeshStandardMaterial({ color: 0x9fd0ff, roughness: 0.35, transparent: true, opacity: 0.82, envMapIntensity: 0.8 });
    void base;
    return m;
  }

  // 体色：背深腹浅 + 花纹（渐变 / 斑点 / 条纹）
  function makeSkinColor(p) {
    const pg = p.pigment;
    return function (u, th, out) {
      const belly = 0.5 - 0.5 * Math.cos(th);
      out.copy(pg.c1).lerp(pg.belly, smooth(0.5, 1.0, belly) * 0.85);
      if (pg.pattern === 1) out.lerp(pg.c2, smooth(0.12, 0.95, u) * 0.8);
      else if (pg.pattern === 2) {
        const uu = u + 0.02 * Math.sin(th * 3), tt = th + 0.2 * Math.sin(u * 23);
        if (Math.sin(uu * 44) * Math.sin(tt * 6 + 1.2) > 0.36) out.lerp(pg.c2, 0.9);
      } else if (pg.pattern === 3) {
        if (Math.sin(u * 46 + 1.4 * Math.sin(th * 2)) > 0.15) out.lerp(pg.c2, 0.85);
      }
      return out;
    };
  }

  // ---------- 躯干静止形态 ----------
  // 注意：管状体 rx 沿 N（背腹方向），ry 沿 B（左右方向）

  function specBilateral(p, R) {
    const c = new Float32Array((R + 1) * 3), rx = new Float32Array(R + 1), ry = new Float32Array(R + 1);
    const L = p.bodyLen, g = p.girth, sh = p.torso;
    const arch = p.posture === 3 ? 1 : 0;
    for (let i = 0; i <= R; i++) {
      const s = i / R;
      const k = g * bodyProfile(sh.profile, s) * capProfile(s, 0.16) * (p.segments > 1 ? segMod(s, p.segments, 0.22) : 1);
      rx[i] = k * sh.ry;
      ry[i] = k * sh.rx;
      if (p.upright) {
        c[i * 3] = 0;
        c[i * 3 + 1] = p.bodyY + s * L * 0.94;
        c[i * 3 + 2] = Math.sin(s * Math.PI) * L * 0.06;
      } else {
        c[i * 3] = 0;
        c[i * 3 + 1] = p.bodyY + arch * Math.sin(s * Math.PI) * L * 0.2;
        c[i * 3 + 2] = (s - 0.5) * L;
      }
    }
    return { c: c, rx: rx, ry: ry, hint: p.upright ? [0, 0, -1] : [0, 1, 0] };
  }

  function specRadial(p, R) {
    const c = new Float32Array((R + 1) * 3), rx = new Float32Array(R + 1), ry = new Float32Array(R + 1);
    const g = p.girth * 1.3, sh = p.torso, post = p.posture, baseY = p.bodyY;
    const wide = sh.rx > 1.2 ? 1.25 : sh.rx < 0.8 ? 0.8 : 1;
    for (let i = 0; i <= R; i++) {
      const s = i / R;
      const prof = 0.6 + 0.4 * bodyProfile(sh.profile, s);
      let r, y;
      if (post === 0) { // 伞状：s=0 伞缘，s=1 伞顶
        r = g * Math.sqrt(Math.max(0, 1 - Math.pow(s, 2.2))) * prof * wide;
        y = baseY + s * g * 1.15 * sh.ry;
      } else if (post === 1) { // 星状：中央盘
        r = g * 0.85 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 2))) * sh.rx;
        y = baseY + (2 * s - 1) * g * 0.38 * sh.ry;
      } else if (post === 2) { // 球状
        r = g * Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 2))) * sh.rx;
        y = baseY + (2 * s - 1) * g * sh.ry;
      } else { // 花瓶状：顶部开口
        const rim = s > 0.86 ? 1 - 0.3 * ((s - 0.86) / 0.14) : 1;
        r = g * (0.42 + 0.58 * Math.pow(s, 1.3)) * rim * capProfile(s, 0.12);
        y = baseY + s * g * 2.1 * sh.ry;
      }
      rx[i] = r; ry[i] = r;
      c[i * 3] = 0; c[i * 3 + 1] = y; c[i * 3 + 2] = 0;
    }
    return { c: c, rx: rx, ry: ry, hint: [0, 0, 1] };
  }

  function specWorm(p, R) {
    const c = new Float32Array((R + 1) * 3), rx = new Float32Array(R + 1), ry = new Float32Array(R + 1);
    const L = p.bodyLen, g = p.girth * 0.6, sh = p.torso, post = p.posture, sz = p.size, baseY = p.bodyY;
    const dPhi = TAU * 1.5;
    for (let i = 0; i <= R; i++) {
      const s = i / R;
      const taper = lerp(0.5, 1, DNAF.smoothstep(0, 0.22, s)) * lerp(1, 0.78, DNAF.smoothstep(0.86, 1, s));
      const k = g * bodyProfile(sh.profile, s) * segMod(s, p.segments, 0.24) * taper * capProfile(s, 0.05);
      rx[i] = k * sh.ry;
      ry[i] = k * sh.rx;
      let x = 0, y = baseY, z;
      if (post === 0) {
        z = (s - 0.5) * L;
      } else if (post === 1) {
        x = Math.sin(s * TAU * 1.25) * L * 0.15 * (0.25 + 0.75 * Math.sin(Math.PI * s));
        z = (s - 0.5) * L;
      } else if (post === 2) {
        const phi = -Math.PI / 2 - (1 - s) * dPhi;
        const r = lerp(0.16, 0.8, s) * sz;
        y = baseY + g + 0.8 * sz + r * Math.sin(phi);
        z = r * Math.cos(phi);
        const nk = clamp((s - 0.8) / 0.2, 0, 1);
        z += nk * nk * L * 0.2;
        y += nk * 0.3 * sz;
      } else {
        const phi = -TAU * 2.1 * (1 - s);
        const r = lerp(0.2, 0.85, s) * sz;
        x = r * Math.cos(phi) - 0.35 * sz;
        z = r * Math.sin(phi) + 0.3 * sz;
        y = baseY + Math.pow(s, 4) * 0.55 * sz;
      }
      c[i * 3] = x; c[i * 3 + 1] = y; c[i * 3 + 2] = z;
    }
    let hint = [0, 1, 0];
    if (post === 2) { const phi0 = -Math.PI / 2 - dPhi; hint = [0, Math.sin(phi0), Math.cos(phi0)]; }
    if (post === 3) { const phi0 = -TAU * 2.1; hint = [Math.cos(phi0), 0, Math.sin(phi0)]; }
    return { c: c, rx: rx, ry: ry, hint: hint };
  }

  // ---------- 生物 ----------
  class Creature {
    constructor() {
      this.root = new THREE.Group();
      this.body = null;
      this.pheno = null;
      this.prevPheno = null;
      this.mats = null;
      this.skinColor = null;
      this.owned = [];
      this.parts = [];
      this.tubes = [];
      this.legs = [];
      this.tentacles = [];
      this.pods = [];
      this.fins = [];
      this.att = [];
      this.decors = [];
      this.eyes = [];
      this.arms = [];
      this.sway = [];
      this.headGroup = null;
      this.headR = 0.4;
      this.headDim = { w: 0.4, h: 0.4, l: 0.4 };
      this.neck = null;
      this.jaw = null;
      this.tail = null;
      this.embryo = null;
      this.cells = null;
      this.spec = null;
      this.morph = 1;
      this.fromC = null;
      this.fromRx = null;
      this.fromRy = null;
      this.slots = new Set();
      this.time = Math.random() * 40;
      this.gait = 0;
      this.highlight = -1;
      this.blink = 2 + Math.random() * 3;
      this.boundR = 2;
    }

    _own(o) { this.owned.push(o); return o; }

    _part(obj, family, slot, gs) {
      const part = { obj: obj, family: family, slot: slot, grow: new Spring(1), gs: gs || null };
      this.parts.push(part);
      obj.userData.family = family;
      this.slots.add(slot);
      return part;
    }

    _clear() {
      this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      for (const o of this.owned) {
        if (!o) continue;
        if (typeof o.dispose === 'function') o.dispose();
        else if (o.geo && typeof o.geo.dispose === 'function') o.geo.dispose();
      }
      this.owned.length = 0;
      this.root.clear();
      this.parts.length = 0; this.tubes.length = 0; this.legs.length = 0; this.tentacles.length = 0; this.pods.length = 0;
      this.fins.length = 0; this.att.length = 0; this.decors.length = 0; this.eyes.length = 0; this.arms.length = 0; this.sway.length = 0;
      this.headGroup = null; this.neck = null; this.jaw = null; this.tail = null; this.embryo = null; this.cells = null;
      if (this.mats) for (const k in this.mats) this.mats[k].dispose();
      this.mats = null;
    }

    dispose() {
      this._clear();
      if (this.body) this.body.geo.dispose();
      this.body = null;
    }

    setPhenotype(p, opts) {
      opts = opts || {};
      const instant = !!opts.instant;
      const prev = this.slots;
      const prevP = this.prevPheno;
      this._clear();
      this.pheno = p;
      this.prevPheno = p;
      this.slots = new Set();
      this.mats = makeMaterials(p);
      this.skinColor = makeSkinColor(p);
      if (p.lethal) {
        this._buildEmbryo(p);
        this.morph = 1;
        this.boundR = 1.3;
        this.box = { x: 1.4, y0: 0, y1: 2.5, z0: -1.4, z1: 1.4 };
        this.centerZ = 0;
        return;
      }
      this._buildBody(p, instant);
      if (p.plan === 'radial' && p.posture === 1) this._buildArms(p);
      this._buildDecor(p);
      this._buildHead(p);
      this._buildMouth(p);
      this._buildLimbs(p);
      this._buildTail(p);
      this._buildExtras(p);

      const changed = (fam) => prevP && FAMILY_GENES[fam].some((gi) => prevP.genes[gi].codon !== p.genes[gi].codon);
      for (const part of this.parts) {
        if (instant) part.grow.snap(1);
        else if (!prev.has(part.slot)) { part.grow.snap(0.001); part.grow.target = 1; }
        else if (changed(part.family)) { part.grow.snap(1.14); part.grow.target = 1; }
        else part.grow.snap(1);
      }
      if (this.fromC && !instant) {
        const b = this.body;
        b.c.set(this.fromC); b.rx.set(this.fromRx); b.ry.set(this.fromRy);
        this.morph = 0;
      } else this.morph = 1;

      let br = Math.max(p.bodyLen * 0.62, p.bodyY + p.girth * 1.5 + 0.5, 1.4);
      if (p.plan === 'radial') br = Math.max(br, p.girth * (p.posture === 1 ? 4.6 : 3.1) + p.bodyY * 0.6);
      if (p.limbs.kind === 'wing') br += p.limbs.len * 1.1;
      else if (p.limbs.kind === 'leg') br += 0.3;
      else br += 0.2;
      this.boundR = br;
      // 世界坐标包围盒（相机取景用）：头在 +z，尾在 -z
      const tailExt = p.tail.kind === 'none' ? 0 : p.tail.len * (p.tail.kind === 'fin' ? 1.5 : 1.05);
      const headExt = p.head.r * 0.9;
      const spanX = p.limbs.kind === 'wing' ? (1.3 + 0.3 * p.limbs.expr) * p.limbs.len : p.limbs.kind === 'fin' ? p.limbs.len * 0.8 : p.limbs.len * 0.55;
      const round = p.plan === 'radial' || (p.plan === 'worm' && p.posture >= 2); // 辐射对称或盘绕的蠕虫
      const R = p.plan === 'radial' ? (p.posture === 1 ? p.girth * 3.9 : p.girth * 1.9 + p.limbs.len * 0.5) : p.size * 1.3;
      const half = p.bodyLen * 0.5;
      this.box = {
        x: round ? Math.max(R, spanX, 0.6) : Math.max(p.girth * p.torso.rx * 1.2, spanX, 0.6),
        y0: 0,
        y1: p.bodyY + p.girth * Math.max(p.torso.ry, 1) * 1.5 + (p.limbs.kind === 'wing' ? p.limbs.len * 0.45 : 0) + 0.25,
        z0: round ? -R : -(half + tailExt),
        z1: round ? R : half + headExt,
      };
      this.centerZ = (this.box.z0 + this.box.z1) / 2;
    }

    // ---------- 构建 ----------
    _buildBody(p, instant) {
      const rings = p.plan === 'worm' ? 64 : p.plan === 'radial' ? 30 : 40;
      const radial = p.plan === 'worm' ? 14 : 18;
      if (this.body && (this.body.rings !== rings || this.body.radial !== radial)) {
        this.body.geo.dispose();
        this.body = null;
      }
      if (!this.body) { this.body = new Tube(rings, radial, this.mats.body); instant = true; }
      const b = this.body;
      this.root.add(b.mesh);
      b.mesh.userData.family = 'body';
      const spec = p.plan === 'radial' ? specRadial(p, rings) : p.plan === 'worm' ? specWorm(p, rings) : specBilateral(p, rings);
      this.spec = spec;
      if (!instant) {
        this.fromC = b.c.slice(); this.fromRx = b.rx.slice(); this.fromRy = b.ry.slice();
      } else this.fromC = null;
      b.c.set(spec.c); b.rx.set(spec.rx); b.ry.set(spec.ry);
      b.hint.set(spec.hint[0], spec.hint[1], spec.hint[2]);
      b.setColors(this.skinColor);
      b.update();
    }

    _buildArms(p) {
      const g = p.girth * 1.3, n = p.folds;
      for (let k = 0; k < n; k++) {
        const th = (k / n) * TAU;
        const tube = new Tube(12, 10, this.mats.body);
        const gs = { v: 1 };
        tube.setColors((u, t, out) => this.skinColor(0.5, th, out).lerp(p.pigment.c2, u * 0.45));
        this.root.add(tube.mesh); this.tubes.push(tube);
        this._part(tube.mesh, 'body', 'arm' + k, gs);
        const pts = [];
        for (let i = 0; i < 5; i++) pts.push(new V3());
        const r0 = g * 0.44;
        this.arms.push({ tube: tube, th: th, pts: pts, len: g * 2.5, base: g * 0.5, radFn: (u) => r0 * (1 - 0.8 * u) * (u > 0.85 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.85) / 0.15, 2))) : 1) * gs.v });
      }
    }

    _decor(geo, mat, entries, family, slot, wave) {
      const mesh = new THREE.InstancedMesh(geo, mat, entries.length);
      mesh.frustumCulled = false;
      mesh.boundingSphere = new THREE.Sphere(new V3(0, 1, 0), 40);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      for (let i = 0; i < entries.length; i++) mesh.setColorAt(i, entries[i].color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.root.add(mesh);
      const part = this._part(mesh, family, slot);
      this.decors.push({ mesh: mesh, entries: entries, wave: !!wave, part: part });
    }

    _buildDecor(p) {
      const sk = p.skin, S = shared(), pg = p.pigment;
      const rnd = DNAF.mulberry32(DNAF.hashStr(p.seq + '#decor'));
      const mul = p.plan === 'worm' ? 2.4 : p.plan === 'radial' ? 1.3 : 1;
      const jit = (amt) => (rnd() - 0.5) * 2 * amt;
      const colorVar = (c, amt) => c.clone().offsetHSL(jit(0.015), jit(0.04), jit(amt));
      if (sk.type === 1) { // 鳞片
        const n = Math.round(110 * sk.dens * mul);
        const e = [];
        const sz = 0.085 * sk.thick * p.size;
        for (let i = 0; i < n; i++) e.push({ u: 0.06 + 0.88 * ((i + rnd()) / n), th: rnd() * TAU, sx: sz * 0.9, sy: sz * 0.36, sz: sz * 1.15, tilt: -0.3, off: 0, color: colorVar(pg.c1, 0.07).lerp(pg.c2, rnd() * 0.35) });
        this._decor(S.plate, this.mats.skin, e, 'skin', 'decor-scale');
      } else if (sk.type === 2) { // 毛发
        const n = Math.round(170 * sk.dens * mul);
        const len = 0.2 * sk.thick * p.size;
        const e = [];
        for (let i = 0; i < n; i++) e.push({ u: 0.05 + 0.9 * rnd(), th: rnd() * TAU, sx: 0.03 * p.size, sy: len * (0.7 + 0.6 * rnd()), sz: 0.03 * p.size, tilt: 0.5 + rnd() * 0.3, off: -0.012, color: colorVar(pg.c1, 0.1).lerp(pg.belly, rnd() * 0.5) });
        this._decor(S.cone4, this.mats.skin, e, 'skin', 'decor-fur');
      } else if (sk.type === 3) { // 甲板
        const segK = p.plan === 'bilateral' && p.segments > 1 ? p.segments / 3 : p.plan === 'worm' ? 2 : 1;
        const rows = Math.max(2, Math.round((3 + 2 * sk.dens) * segK));
        const e = [];
        const sz = 0.2 * sk.thick * p.size;
        for (let i = 0; i < rows; i++) {
          for (let r = 0; r < 3; r++) {
            const th = [0, 1.15, -1.15][r] + jit(0.08);
            e.push({ u: 0.1 + 0.8 * (i / (rows - 1)), th: th < 0 ? th + TAU : th, sx: sz * (r === 0 ? 1.3 : 1), sy: sz * 0.26, sz: sz * 1.05, tilt: 0, off: 0.01, color: colorVar(pg.c1, 0.05).lerp(pg.c3, 0.25) });
          }
        }
        this._decor(S.plate, this.mats.skin, e, 'skin', 'decor-plate');
      }
      if (sk.spikes) { // 棘刺
        const n = Math.round((10 + 6 * sk.dens) * (p.plan === 'worm' ? 2 : 1));
        const len = 0.28 * sk.thick * p.size;
        const e = [];
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n;
          e.push({
            u: p.plan === 'radial' ? 0.1 + 0.8 * rnd() : 0.08 + 0.84 * f,
            th: p.plan === 'radial' ? rnd() * TAU : (i % 2 ? jit(0.5) : 0),
            sx: 0.05 * p.size, sy: len * (0.6 + 0.8 * Math.sin(Math.PI * f)), sz: 0.05 * p.size, tilt: -0.25, off: -0.02,
            color: pg.c3.clone().lerp(pg.c1, 0.3),
          });
        }
        this._decor(S.cone, this.mats.skin, e, 'skin', 'decor-spike');
      }
    }

    _eye(parent, pos, dir, r, compound) {
      const S = shared(), m = this.mats;
      const g = new THREE.Group();
      g.position.copy(pos);
      _c.copy(dir).normalize();
      _d.crossVectors(Y_AXIS, _c);
      if (_d.lengthSq() < 1e-6) _d.set(1, 0, 0);
      _d.normalize();
      _e.crossVectors(_c, _d);
      _m.makeBasis(_d, _e, _c);
      g.quaternion.setFromRotationMatrix(_m);
      if (compound) {
        const ball = new THREE.Mesh(S.ico, m.eyeComp);
        ball.scale.setScalar(r * 1.15);
        g.add(ball);
      } else {
        const ball = new THREE.Mesh(S.sphereLo, m.eyeWhite);
        ball.scale.setScalar(r);
        g.add(ball);
        const pupil = new THREE.Mesh(S.sphereLo, m.eyeDark);
        pupil.scale.set(r * 0.56, r * 0.56, r * 0.4);
        pupil.position.set(0, 0, r * 0.72);
        g.add(pupil);
        const shine = new THREE.Mesh(S.sphereLo, m.eyeWhite);
        shine.scale.setScalar(r * 0.16);
        shine.position.set(r * 0.22, r * 0.28, r * 1.05);
        g.add(shine);
      }
      parent.add(g);
      this.eyes.push({ g: g, blink: !compound });
      return g;
    }

    _buildHead(p) {
      if (p.plan === 'radial') { this._buildRadialEyes(p); return; }
      const h = p.head, S = shared(), m = this.mats, b = this.body, R = b.rings;
      const g = this.headGroup = new THREE.Group();
      this.root.add(g);
      this._part(g, 'head', 'head');
      const skin = this.skinColor;
      let w, hh, l, hr;
      if (h.present) {
        const d = [[1.0, 0.95, 1.05], [0.84, 0.74, 1.2], [1.12, 1.26, 1.08]][h.shape];
        w = d[0] * h.r; hh = d[1] * h.r; l = d[2] * h.r;
        if (h.variant === 3) w *= 1.28;
        if (h.variant === 2) l *= 1.4;
        hr = h.r;
        const geo = this._own(tint(S.sphere, (x, y, z, out) => skin(0.975 + z * 0.13, Math.atan2(-x, y), out)));
        const skull = new THREE.Mesh(geo, m.head);
        skull.scale.set(w, hh, l);
        skull.castShadow = true;
        g.add(skull);
        if (h.shape === 1) { // 楔形头：前端收尖
          const sn = new THREE.Mesh(geo, m.head);
          sn.scale.set(w * 0.62, hh * 0.55, l * 0.75);
          sn.position.set(0, -hh * 0.12, l * 0.72);
          sn.castShadow = true;
          g.add(sn);
        }
        if (h.variant === 2) { // 长吻
          const sn = new THREE.Mesh(geo, m.head);
          sn.scale.set(w * 0.6, hh * 0.5, l * 0.7);
          sn.position.set(0, -hh * 0.18, l * 0.95);
          sn.castShadow = true;
          g.add(sn);
        }
        if (p.skin.type === 2 && h.shape !== 1) { // 耳
          for (const sgn of [-1, 1]) {
            const ear = new THREE.Mesh(S.cone4, m.flesh);
            ear.scale.set(w * 0.26, hh * 0.6, w * 0.16);
            ear.position.set(sgn * w * 0.62, hh * 0.82, -l * 0.12);
            ear.rotation.z = -sgn * 0.35;
            g.add(ear);
          }
        }
        if (p.skin.spikes) { // 角
          for (const sgn of [-1, 1]) {
            const horn = new THREE.Mesh(S.cone, m.mouth);
            horn.scale.set(w * 0.13, hh * 0.95, w * 0.13);
            horn.position.set(sgn * w * 0.45, hh * 0.72, l * 0.25);
            horn.rotation.set(0.55, 0, -sgn * 0.3);
            g.add(horn);
          }
        }
        if (h.variant === 1) { // 长颈
          const t = new Tube(8, 12, m.head);
          t.setColors((u, th, out) => skin(0.93 + 0.07 * u, th, out));
          this.root.add(t.mesh);
          this.tubes.push(t);
          this._part(t.mesh, 'head', 'neck');
          this.neck = { tube: t, len: 0.9 * p.size };
        }
      } else {
        const ri = Math.round(R * 0.9);
        hr = Math.min(b.rx[ri], b.ry[ri]) * 0.95;
        w = hr * 0.92; hh = hr * 0.92; l = hr * 0.92;
      }
      this.headR = hr;
      this.headDim = { w: w, h: hh, l: l };
      this._headEyes(p, g, w, hh, l);
      if (p.tail.kind === 'cerci') { // 触角
        for (const sgn of [-1, 1]) {
          const ag = new THREE.Group();
          ag.position.set(sgn * w * 0.35, hh * 0.8, l * 0.35);
          const al = h.r * 1.3 + 0.25 * p.size;
          const st = new THREE.Mesh(S.cyl, m.mouth);
          st.scale.set(0.018 * p.size + 0.008, al, 0.018 * p.size + 0.008);
          st.position.y = al * 0.5;
          ag.add(st);
          const bulb = new THREE.Mesh(S.sphereLo, m.mouth);
          bulb.scale.setScalar(0.04 * p.size + 0.015);
          bulb.position.y = al;
          ag.add(bulb);
          ag.rotation.set(0.5, 0, -sgn * 0.45);
          g.add(ag);
          this.sway.push({ obj: ag, rx: 0.5, rz: -sgn * 0.45, ph: sgn * 1.3, amp: 0.16 });
        }
      }
    }

    _headEyes(p, g, w, hh, l) {
      const e = p.eyes;
      if (e.type === 0 || e.r <= 0) return;
      const list = [];
      if (e.type === 1) list.push([0, 0.6]);
      else {
        list.push([1.05, 0.2]);
        if (e.pairs >= 2) list.push([0.48, 0.62]);
        if (e.pairs >= 3) list.push([1.5, 0.5]);
      }
      const sgns = e.type === 1 ? [1] : [-1, 1];
      const r = Math.min(e.r, Math.min(w, hh) * 0.62);
      for (const it of list) {
        for (const sgn of sgns) {
          const ca = Math.cos(it[1]), sa = Math.sin(it[1]);
          const pos = new V3(Math.sin(it[0] * sgn) * ca * w, sa * hh, Math.cos(it[0]) * ca * l).multiplyScalar(0.88);
          const nrm = new V3(pos.x / (w * w), pos.y / (hh * hh), pos.z / (l * l)).normalize();
          let dir = nrm.clone().multiplyScalar(0.8).add(new V3(0, 0.05, 0.55)).normalize();
          if (e.stalk) {
            const sl = e.stalk * p.size * 1.3;
            const st = new THREE.Mesh(shared().cyl, this.mats.flesh);
            st.scale.set(r * 0.32, sl, r * 0.32);
            st.position.copy(pos).addScaledVector(nrm, sl * 0.5);
            st.quaternion.setFromUnitVectors(Y_AXIS, nrm);
            g.add(st);
            pos.addScaledVector(nrm, sl);
            dir = nrm.clone();
          }
          this._eye(g, pos, dir, r, e.type === 2);
        }
      }
    }

    _buildRadialEyes(p) {
      const e = p.eyes;
      if (e.type === 0 || e.r <= 0) return;
      const n = e.type === 1 ? 1 : Math.min(8, p.folds * (e.pairs >= 2 ? 2 : 1));
      const u = p.posture === 3 ? 0.7 : p.posture === 2 || p.posture === 1 ? 0.5 : 0.28;
      const r = e.r * 1.25;
      for (let k = 0; k < n; k++) {
        const th = ((k + 0.5) / n) * TAU;
        const g = new THREE.Group();
        this.root.add(g);
        this._part(g, 'eyes', 'eye' + k);
        this.body.surface(u, th, _a, _b);
        const dir = _b.clone().multiplyScalar(0.85).add(new V3(0, -0.25, 0.15)).normalize();
        this._eye(g, new V3(), dir, r, e.type === 2);
        this.att.push({ obj: g, u: u, th: th, mode: 'move', off: 0 });
      }
    }

    _buildMouth(p) {
      const mo = p.mouth;
      if (mo.type === 0 || mo.size <= 0) return;
      const S = shared(), m = this.mats;
      let g, w, hh, l;
      if (this.headGroup) {
        const d = this.headDim;
        w = d.w; hh = d.h; l = d.l;
        g = new THREE.Group();
        g.position.set(0, -0.26 * hh, 0.7 * l);
        this.headGroup.add(g);
        this._part(g, 'mouth', 'mouth');
      } else {
        g = new THREE.Group();
        this.root.add(g);
        this._part(g, 'mouth', 'mouth');
        w = p.girth * 1.2; hh = w; l = w;
        const vase = p.posture === 3;
        this.att.push({ obj: g, u: vase ? 1 : 0, th: 0, mode: 'center', dy: vase ? 0.06 : -0.1 });
      }
      const k = mo.size / p.size;
      const r = 0.2 * w * k;
      const tube = (rings, radial) => this._own(new Tube(rings, radial, m.mouth));
      const v = mo.variant;

      if (mo.type === 1) { // 喙
        if (v === 1 || v === 3) {
          const len = (v === 3 ? 0.95 : 0.72) * w * k;
          const hook = v === 3 ? 1.5 : 1.0;
          const rho = len / hook;
          const pts = [];
          for (let i = 0; i <= 6; i++) { const a = (i / 6) * hook; pts.push(new V3(0, -rho * (1 - Math.cos(a)), rho * Math.sin(a))); }
          const tb = tube(12, 8);
          tb.hint.set(1, 0, 0);
          tb.setPath(pts, (u) => r * (1 - 0.86 * Math.pow(u, 0.9)));
          tb.update();
          g.add(tb.mesh);
        } else {
          const len = (v === 2 ? 0.62 : 0.55) * w * k;
          const cone = new THREE.Mesh(S.cone, m.mouth);
          cone.rotation.x = Math.PI / 2;
          cone.scale.set(v === 2 ? r * 1.45 : r, len, v === 2 ? r * 0.42 : r);
          cone.position.z = -0.02;
          cone.castShadow = true;
          g.add(cone);
        }
      } else if (mo.type === 2) { // 颚
        if (v === 2) { // 巨颚：一对弯钩
          for (const sgn of [-1, 1]) {
            const pts = [];
            for (let i = 0; i <= 6; i++) { const f = i / 6; pts.push(new V3(sgn * w * k * (0.62 - 0.52 * Math.pow(f, 1.6)), -0.1 * hh + 0.16 * hh * f, (-0.45 + 0.95 * f) * l)); }
            const tb = tube(12, 7);
            tb.hint.set(0, 1, 0);
            tb.setPath(pts, (u) => r * 0.55 * (1 - 0.8 * u));
            tb.update();
            g.add(tb.mesh);
          }
        } else {
          const jaw = new THREE.Group();
          jaw.position.set(0, -0.02 * hh, -0.62 * l);
          g.add(jaw);
          const jm = new THREE.Mesh(S.sphere, m.mouth);
          jm.scale.set(w * 0.72, hh * 0.26, l * 0.72);
          jm.position.set(0, -hh * 0.14, l * 0.56);
          jm.castShadow = true;
          jaw.add(jm);
          this.jaw = jaw;
          const nt = v === 1 ? 5 : 7;
          for (let i = 0; i < nt; i++) {
            const a = (i / (nt - 1) - 0.5) * 2.2;
            const tx = Math.sin(a) * w * 0.66, tz = Math.cos(a) * l * 0.72;
            let tm;
            if (v === 1) { tm = new THREE.Mesh(S.box, m.tooth); tm.scale.set(w * 0.15, hh * 0.13, w * 0.15); tm.position.set(tx, 0, tz); }
            else {
              const fang = v === 3 && (i === 2 || i === 4);
              tm = new THREE.Mesh(S.cone, m.tooth);
              tm.scale.set(w * 0.065, hh * (fang ? 0.85 : 0.28), w * 0.065);
              tm.rotation.x = Math.PI;
              tm.position.set(tx, -0.03 * hh, tz);
            }
            g.add(tm);
            const lt = new THREE.Mesh(v === 1 ? S.box : S.cone, m.tooth);
            if (v === 1) { lt.scale.set(w * 0.13, hh * 0.1, w * 0.13); lt.position.set(tx * 0.9, -hh * 0.02, tz * 0.9); }
            else { lt.scale.set(w * 0.05, hh * 0.2, w * 0.05); lt.position.set(tx * 0.9, 0, tz * 0.9); }
            jaw.add(lt);
          }
        }
      } else if (mo.type === 3) { // 吸管
        const len = [0.95, 1.1, 0.8, 0.5][v] * w * k;
        const rr = len * 0.22;
        const pts = [];
        for (let i = 0; i <= 9; i++) {
          const f = i / 9;
          if (v === 1 && f > 0.4) {
            const q = (f - 0.4) / 0.6;
            const a = q * TAU * 1.3;
            const r2 = rr * (1 - 0.55 * q);
            pts.push(new V3(0, -rr + r2 * Math.cos(a), len * 0.4 + r2 * Math.sin(a)));
          } else {
            const fz = v === 1 ? Math.min(f, 0.4) / 0.4 : f;
            pts.push(new V3(0, -0.04 * hh * fz, len * (v === 1 ? 0.4 : 1) * fz));
          }
        }
        const tb = tube(18, 8);
        tb.hint.set(1, 0, 0);
        tb.setPath(pts, (u) => r * (0.45 - 0.22 * u));
        tb.update();
        g.add(tb.mesh);
        if (v === 2) {
          for (const sgn of [-1, 1]) {
            const tip = new THREE.Mesh(S.cone, m.mouth);
            tip.scale.set(r * 0.14, len * 0.5, r * 0.14);
            tip.position.set(0, -0.04 * hh, len);
            tip.rotation.set(Math.PI / 2 + 0.15, 0, -sgn * 0.45);
            g.add(tip);
          }
        } else if (v === 3) {
          const disc = new THREE.Mesh(S.sphere, m.mouth);
          disc.scale.set(r * 1.5, r * 1.5, r * 0.32);
          disc.position.set(0, -0.04 * hh, len);
          g.add(disc);
        }
      }
    }

    _addTentacle(o) {
      const skin = this.skinColor;
      const tube = new Tube(14, 7, this.mats[o.family === 'tail' ? 'tail' : 'limbs']);
      const gs = { v: 1 };
      const rad = o.rad;
      const u0 = o.u0 === undefined ? 0.5 : o.u0;
      tube.setColors((u, th, out) => skin(u0, th, out).lerp(this.pheno.pigment.c3, 0.15 + 0.55 * u));
      this.root.add(tube.mesh);
      this.tubes.push(tube);
      this._part(tube.mesh, o.family, o.slot, gs);
      const pts = [];
      for (let i = 0; i < 6; i++) pts.push(new V3());
      this.tentacles.push({ tube: tube, u: o.u, th: o.th, center: !!o.center, dir: o.dir.clone().normalize(), len: o.len, amp: o.amp, freq: o.freq || 1.5, phase: o.phase || 0, pts: pts, radFn: (u) => rad * (1 - 0.82 * u) * gs.v });
    }

    _buildLimbs(p) {
      const L = p.limbs, kind = L.kind, m = this.mats;
      if (kind === 'none') return;
      if (kind === 'leg') {
        if (p.plan === 'radial') this._buildFeet(p, L, p.folds * 2, p.posture === 1 ? 0.5 : 0.12, L.len * 0.75, false);
        else if (p.plan === 'worm') this._buildFeet(p, L, Math.min(p.segments, 10), 0, L.len * 0.42, true);
        else this._buildLegs(p, L);
      } else if (kind === 'tentacle') {
        const radial = p.plan === 'radial';
        const n = radial ? Math.min(12, Math.max(6, p.folds * 2)) : 6;
        const len = Math.min(2.8, L.len * (radial ? 1.5 : 1.3));
        for (let k = 0; k < n; k++) {
          let u, th;
          if (radial) { u = 0.03; th = ((k + 0.5) / n) * TAU; }
          else { u = [0.34, 0.52, 0.7][k >> 1]; th = (k & 1) ? Math.PI * 1.5 - 0.8 : Math.PI / 2 + 0.8; }
          this.body.surface(u, th, _a, _b);
          const dir = _b.clone().multiplyScalar(radial ? 0.34 : 0.45);
          dir.y -= radial ? 1 : 0.8;
          dir.z -= 0.2;
          this._addTentacle({ u: u, th: th, dir: dir, len: len * (0.85 + (0.3 * ((k * 37) % 10)) / 10), rad: L.rad * (radial ? 0.62 : 0.9), phase: k * 1.7, family: 'limbs', slot: 'tent' + k, amp: len * (radial ? 0.24 : 0.16) });
        }
      } else if (kind === 'fin') this._buildFins(p, L, false);
      else if (kind === 'wing') this._buildFins(p, L, true);
      else if (kind === 'cilia') {
        const S = shared();
        const rnd = DNAF.mulberry32(DNAF.hashStr(p.seq + '#cilia'));
        const radial = p.plan === 'radial';
        const n = Math.round(90 * (radial ? 1.3 : p.plan === 'worm' ? 2 : 1));
        const e = [];
        for (let i = 0; i < n; i++) {
          let u, th;
          if (radial) { u = 0.01 + 0.05 * rnd(); th = (i / n) * TAU; }
          else {
            u = 0.1 + (0.8 * ((i >> 1) + 0.5)) / (n >> 1);
            const s = (i & 1) ? -1 : 1;
            const off = 0.75 + (rnd() - 0.5) * 0.5;
            th = s > 0 ? Math.PI / 2 + off : Math.PI * 1.5 - off;
          }
          e.push({ u: u, th: th, sx: 0.013 * p.size, sy: 0.14 * p.size * (0.7 + 0.6 * rnd()), sz: 0.013 * p.size, tilt: 0, off: 0, color: p.pigment.belly.clone(), w: rnd() * TAU });
        }
        this._decor(S.cone4, m.limbs, e, 'limbs', 'cilia', true);
      } else if (kind === 'pseudopod') {
        const radial = p.plan === 'radial';
        const n = radial ? 5 : 4;
        for (let k = 0; k < n; k++) {
          const u = radial ? 0.15 : (k < 2 ? 0.28 : 0.72);
          const th = radial ? ((k + 0.5) / n) * TAU : (k & 1) ? Math.PI * 1.5 - 0.6 : Math.PI / 2 + 0.6;
          const tube = new Tube(8, 8, m.limbs);
          const gs = { v: 1 };
          tube.setColors((uu, t, out) => this.skinColor(u, t, out));
          this.root.add(tube.mesh);
          this.tubes.push(tube);
          this._part(tube.mesh, 'limbs', 'pod' + k, gs);
          const rad = L.rad * 2.2;
          const pts = [new V3(), new V3(), new V3()];
          this.pods.push({ tube: tube, u: u, th: th, len: L.len * 0.8 + 0.2 * p.size, phase: k * 1.3, pts: pts, radFn: (uu) => rad * (0.75 + 0.45 * uu) * (uu > 0.82 ? Math.sqrt(Math.max(0, 1 - Math.pow((uu - 0.82) / 0.18, 2))) : 1) * gs.v });
        }
      } else if (kind === 'bladder') {
        const S = shared();
        const radial = p.plan === 'radial';
        const r = (0.3 + 0.22 * L.expr) * p.size * (radial ? 1.2 : 1);
        const mesh = new THREE.Mesh(S.sphere, m.bubble);
        mesh.scale.setScalar(r);
        this.root.add(mesh);
        this._part(mesh, 'limbs', 'bladder');
        this.att.push({ obj: mesh, u: radial ? 0.97 : 0.55, th: 0, mode: 'out', off: r * 0.75 });
      }
    }

    _buildLegs(p, L) {
      const b = this.body, m = this.mats, S = shared();
      let us;
      if (p.upright) { us = [0.1]; for (let k = 1; k < L.pairs; k++) us.push(0.58 + 0.15 * (k - 1)); }
      else if (L.pairs === 2) us = [0.3, 0.72];
      else if (L.pairs === 3) us = [0.24, 0.5, 0.76];
      else us = [0.18, 0.4, 0.62, 0.84];
      const len = L.len, rad = L.rad;
      for (let k = 0; k < us.length; k++) {
        for (const sgn of [-1, 1]) {
          const th = sgn < 0 ? Math.PI / 2 + 0.5 : Math.PI * 1.5 - 0.5;
          const arm = p.upright && k > 0;
          const tube = new Tube(10, 8, m.limbs);
          const gs = { v: 1 };
          tube.hint.set(1, 0, 0);
          tube.setColors((u, t, out) => this.skinColor(clamp(us[k] * 0.9 + 0.05, 0, 1), t, out).lerp(p.pigment.c3, 0.2 + 0.5 * u));
          this.root.add(tube.mesh);
          this.tubes.push(tube);
          this._part(tube.mesh, 'limbs', 'limb' + (k * 2 + (sgn < 0 ? 0 : 1)), gs);
          b.surface(us[k], th, _a, _b);
          const side = _b.x >= 0 ? 1 : -1;
          const stance = arm ? 0 : len * (p.upright ? 0.22 : p.posture === 2 ? 0.7 : 0.45) + 0.06;
          const foot = new V3(_a.x + side * stance, 0, _a.z + (p.upright ? 0 : (us[k] - 0.5) * 0.25 * p.bodyLen));
          const leg = {
            tube: tube, u: us[k], th: th, side: side, l1: len * 0.5, l2: len * 0.5, arm: arm, foot: foot,
            phase: (k * (2 / L.pairs) + (sgn > 0 ? 0.5 : 0)) % 1, stride: len * 0.55, lift: len * 0.22, len: len,
            radFn: L.flat ? (u) => [rad * 0.6 * (1 - 0.4 * u) * gs.v, rad * 1.5 * (1 - 0.4 * u) * gs.v] : (u) => rad * (1 - 0.5 * u) * gs.v,
            claw: null, mode: 'leg',
          };
          if (L.claw && !arm) {
            const cm = new THREE.Mesh(S.cone, m.mouth);
            cm.scale.set(rad * 0.9, rad * 3.4, rad * 0.9);
            this.root.add(cm);
            this._part(cm, 'limbs', 'claw' + k + (sgn < 0 ? 'l' : 'r'));
            leg.claw = cm;
          }
          this.legs.push(leg);
        }
      }
    }

    _buildFeet(p, L, n, u, len, worm) {
      const m = this.mats;
      const total = worm ? n * 2 : n;
      for (let k = 0; k < total; k++) {
        let uu, th;
        if (worm) { uu = 0.1 + (0.8 * (k >> 1)) / (n - 1); th = (k & 1) ? Math.PI * 1.5 - 0.7 : Math.PI / 2 + 0.7; }
        else { uu = u; th = ((k + 0.5) / n) * TAU; }
        const tube = new Tube(6, 6, m.limbs);
        const gs = { v: 1 };
        const rad = L.rad * (worm ? 0.7 : 0.85);
        tube.setColors((x, t, out) => this.skinColor(uu, t, out).lerp(p.pigment.c3, 0.3 + 0.5 * x));
        this.root.add(tube.mesh);
        this.tubes.push(tube);
        this._part(tube.mesh, 'limbs', 'foot' + k, gs);
        this.legs.push({ tube: tube, u: uu, th: th, side: 1, mode: 'foot', len: len, phase: worm ? (k >> 1) / n : k / n, radFn: (x) => rad * (1 - 0.45 * x) * gs.v, claw: null });
      }
    }

    _buildFins(p, L, wing) {
      const m = this.mats;
      const span = wing ? (1.3 + 0.3 * L.expr) * L.len : L.len * 0.95;
      const add = (u, th, geo, o) => {
        const mesh = new THREE.Mesh(this._own(finGeometry(geo)), m.fin);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        const g = new THREE.Group();
        g.add(mesh);
        this.root.add(g);
        this._part(g, 'fin', o.slot);
        this.fins.push({ obj: g, u: u, th: th, amp: o.amp, freq: o.freq, phase: o.phase || 0, bias: o.bias || 0, yaw: o.yaw || 0, axis: o.axis || 'z' });
      };
      const LAT = [Math.PI / 2 - 0.2, Math.PI * 1.5 + 0.2];
      const WING = [0.6, TAU - 0.6];
      if (p.plan === 'radial') {
        const n = p.folds;
        for (let k = 0; k < n; k++) {
          const sp = span * (wing ? 0.75 : 0.6);
          add(wing ? 0.35 : 0.08, (k / n) * TAU, { span: sp, chord: sp * 0.55, sweep: sp * 0.1, taper: 0.7, scallops: wing ? 2 : 0 },
            { slot: 'fin' + k, amp: wing ? 0.6 : 0.45, freq: wing ? 2.4 : 1.8, phase: (k / n) * TAU, axis: 'y' });
        }
        return;
      }
      if (p.plan === 'worm') {
        const n = Math.min(p.segments, 8);
        for (let k = 0; k < n; k++) {
          const u = 0.14 + (0.72 * k) / (n - 1);
          if (!wing) add(u, 0, { span: span * 0.5, chord: span * 0.55, sweep: span * 0.2, taper: 0.95 }, { slot: 'crest' + k, amp: 0.1, freq: 1.6, phase: k * 0.7 });
          if (wing || L.layout >= 2) {
            for (const th of [Math.PI / 2, Math.PI * 1.5]) {
              add(u, th, { span: span * (wing ? 0.6 : 0.4), chord: span * 0.35, sweep: span * 0.1, taper: 0.6, scallops: wing ? 3 : 0 },
                { slot: 'lat' + k + (th > 3 ? 'r' : 'l'), amp: wing ? 0.35 : 0.5, freq: wing ? 1.8 : 2.6, phase: k * 0.9 });
            }
          }
        }
        return;
      }
      if (wing) {
        const lay = L.layout;
        const g0 = lay === 0 ? { span: span * 1.2, chord: span * 0.62, sweep: span * 0.15, taper: 0.7, scallops: 2, scDepth: 0.3 }
          : lay === 1 ? { span: span * 1.3, chord: span * 0.5, sweep: span * 0.3, taper: 0.75, scallops: 5, scDepth: 0.35 }
          : lay === 2 ? { span: span * 1.3, chord: span * 0.72, sweep: span * 0.1, taper: 0.55, scallops: 3, scDepth: 0.45 }
          : { span: span * 1.3, chord: span * 0.24, sweep: span * 0.1, taper: 0.5 };
        const fq = lay === 3 ? 9 : lay === 2 ? 2.2 : 2.6;
        const am = lay === 3 ? 0.42 : 0.78;
        WING.forEach((th, i) => {
          add(p.upright ? 0.8 : 0.64, th, g0, { slot: 'wing' + i, amp: am, freq: fq, bias: 0.12, phase: 0 });
          if (lay === 3) add(p.upright ? 0.68 : 0.54, th, g0, { slot: 'wing2' + i, amp: am, freq: fq, bias: 0.12, phase: Math.PI });
        });
      } else {
        const lay = L.layout;
        if (lay === 0) {
          LAT.forEach((th, i) => add(0.66, th, { span: span, chord: span * 0.5, sweep: span * 0.35, taper: 0.8 }, { slot: 'fin' + i, amp: 0.42, freq: 2.2 }));
        } else if (lay === 1) {
          add(0.5, 0, { span: span * 0.8, chord: span * 0.95, sweep: span * 0.25, taper: 0.9, scallops: 3 }, { slot: 'dorsal', amp: 0.07, freq: 1.4 });
          LAT.forEach((th, i) => add(0.68, th, { span: span * 0.6, chord: span * 0.34, sweep: span * 0.25, taper: 0.8 }, { slot: 'fin' + i, amp: 0.38, freq: 2.2 }));
        } else if (lay === 2) {
          LAT.forEach((th, i) => add(0.6, th, { span: span * 1.7, chord: span * 0.9, sweep: span * 0.2, taper: 0.4 }, { slot: 'fin' + i, amp: 0.3, freq: 1.4, bias: 0.05 }));
        } else {
          LAT.forEach((th, i) => {
            add(0.2, th, { span: span * 0.72, chord: span * 0.45, sweep: span * 0.3, taper: 0.8 }, { slot: 'fin' + i, amp: 0.55, freq: 4, phase: 0 });
            add(0.72, th, { span: span * 0.38, chord: span * 0.26, sweep: span * 0.2, taper: 0.8 }, { slot: 'fin2' + i, amp: 0.3, freq: 4, phase: Math.PI });
          });
        }
      }
    }

    _buildTail(p) {
      if (p.plan === 'radial') { this._buildRadialTail(p); return; }
      const t = p.tail, b = this.body, m = this.mats, S = shared();
      if (t.kind === 'none' || t.len <= 0.01) return;
      const u0 = 0.07;
      const ri = Math.round(u0 * b.rings);
      const r0 = Math.min(b.rx[ri], b.ry[ri]) * 0.74;
      const skin = this.skinColor;
      const tl = { u0: u0, list: [], tips: [], kind: t.kind, curl: t.curl, amp: 0.2 * t.len, freq: p.loco === 'swim' ? 2.6 : 1.4, upright: p.upright };
      const mk = (slot, len, radFn, spread) => {
        const tube = new Tube(14, 8, m.tail);
        const gs = { v: 1 };
        tube.setColors((u, th, out) => skin(0.03 * (1 - u), th, out).lerp(p.pigment.c3, 0.15 + 0.45 * u));
        this.root.add(tube.mesh);
        this.tubes.push(tube);
        this._part(tube.mesh, 'tail', slot, gs);
        const pts = [];
        for (let i = 0; i < 7; i++) pts.push(new V3());
        tl.list.push({ tube: tube, pts: pts, len: len, spread: spread || 0, radFn: (u) => radFn(u) * gs.v });
      };
      const k = t.kind;
      if (k === 'cerci') {
        mk('tailA', t.len, (u) => r0 * 0.42 * (1 - 0.9 * u), 0.42);
        mk('tailB', t.len, (u) => r0 * 0.42 * (1 - 0.9 * u), -0.42);
      } else if (k === 'whip') mk('tail', t.len, (u) => r0 * 0.6 * (1 - 0.92 * Math.pow(u, 0.7)), 0);
      else if (k === 'fin') mk('tail', t.len, (u) => r0 * (1 - 0.72 * u), 0);
      else if (k === 'spike') mk('tail', t.len, (u) => r0 * (1 - 0.68 * u), 0);
      else if (k === 'club') mk('tail', t.len, (u) => (u < 0.72 ? r0 * (1 - 0.62 * (u / 0.72)) : r0 * (0.38 + 0.95 * Math.pow(Math.sin(Math.PI * (u - 0.72) / 0.28), 0.7))), 0);
      else mk('tail', t.len * 0.8, (u) => r0 * (1 - 0.95 * Math.pow(u, 0.85)), 0);
      const tip = (geo, mat, f, kind, phi, scale) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.set(scale[0], scale[1], scale[2]);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        this.root.add(mesh);
        this._part(mesh, 'tail', 'tip' + tl.tips.length);
        tl.tips.push({ mesh: mesh, f: f, kind: kind, phi: phi || 0 });
      };
      if (k === 'fin') {
        tip(this._own(tailFinGeometry(t.len * 0.55, t.len * 0.5 * t.rad, r0 * 0.3, 0.8)), m.fin, 0.97, 'fin', 0, [1, 1, 1]);
      } else if (k === 'spike') {
        tip(S.cone, m.mouth, 1.0, 'tip', 0, [r0 * 0.3, t.len * 0.3, r0 * 0.3]);
        for (let i = 0; i < 4; i++) tip(S.cone, m.mouth, 0.25 + 0.18 * i, 'dorsal', 0, [r0 * 0.16, r0 * 0.75 * (1 - i * 0.15), r0 * 0.16]);
      } else if (k === 'club') {
        for (let i = 0; i < 6; i++) tip(S.cone, m.mouth, 0.86, 'ring', (i / 6) * TAU, [r0 * 0.2, r0 * 0.7, r0 * 0.2]);
        tip(S.cone, m.mouth, 1.0, 'tip', 0, [r0 * 0.26, r0 * 0.75, r0 * 0.26]);
      }
      this.tail = tl;
    }

    _buildRadialTail(p) {
      const t = p.tail, S = shared(), m = this.mats;
      if (t.kind === 'none' || t.len <= 0.01) return;
      const k = t.kind;
      const vase = p.posture === 3;
      const u = vase ? 0.98 : 0.02;
      const r = p.girth * 1.3;
      if (k === 'fin') { // 缘膜
        const mesh = new THREE.Mesh(S.skirt, m.fin);
        this.root.add(mesh);
        this._part(mesh, 'tail', 'frill');
        this.att.push({ obj: mesh, u: u, th: 0, mode: 'ring', dy: vase ? 0.1 : -0.1, flip: vase });
      } else if (k === 'spike') { // 缘刺
        const n = p.folds * 2;
        for (let i = 0; i < n; i++) {
          const th = ((i + 0.5) / n) * TAU;
          const cone = new THREE.Mesh(S.cone, m.mouth);
          cone.scale.set(r * 0.12, t.len * 0.55, r * 0.12);
          this.root.add(cone);
          this._part(cone, 'tail', 'spine' + i);
          this.att.push({ obj: cone, u: u, th: th, mode: 'out', off: -0.03, down: vase ? -0.8 : 0.85 });
        }
      } else {
        const n = k === 'club' ? p.folds : k === 'cerci' ? 2 : 1;
        const len = t.len * (k === 'club' ? 1.5 : k === 'whip' ? 1.3 : 1.0);
        const rad = r * (k === 'club' ? 0.13 : k === 'cone' ? 0.3 : 0.09);
        for (let i = 0; i < n; i++) {
          const th = n === 1 ? 0 : ((i + 0.5) / n) * TAU;
          const single = n === 1;
          const dir = new V3(0, vase ? 1 : -1, 0);
          if (!single) { this.body.surface(u, th, _a, _b); dir.addScaledVector(_b, vase ? 0.3 : 0.22); }
          this._addTentacle({ u: u, th: th, center: single, dir: dir, len: len * (0.85 + (0.3 * ((i * 53) % 10)) / 10), rad: rad, phase: i * 2.1, family: 'tail', slot: 'rtail' + i, amp: len * 0.14, u0: 0.3 });
        }
      }
    }

    _buildExtras(p) {
      if (!p.glow) return;
      const S = shared();
      const n = p.plan === 'radial' ? 16 : p.plan === 'worm' ? 22 : 14;
      const e = [];
      const r = 0.055 * p.size;
      for (let i = 0; i < n; i++) {
        const u = 0.1 + (0.8 * (i + 0.5)) / n;
        const th = p.plan === 'radial' ? (i / n) * TAU : (i & 1) ? Math.PI / 2 + 0.25 : Math.PI * 1.5 - 0.25;
        e.push({ u: u, th: th, sx: r, sy: r, sz: r, tilt: 0, off: r * 0.35, color: new THREE.Color(1, 1, 1) });
      }
      this._decor(S.sphereLo, this.mats.glow, e, 'glow', 'glow');
    }

    _buildEmbryo(p) {
      const S = shared();
      const g = this.embryo = new THREE.Group();
      const rnd = DNAF.mulberry32(DNAF.hashStr(p.seq));
      this.cells = [];
      for (let i = 0; i < 9; i++) {
        const mesh = new THREE.Mesh(S.sphere, this.mats.cell);
        const r = 0.22 + rnd() * 0.16;
        mesh.scale.setScalar(r);
        mesh.position.set((rnd() - 0.5) * 0.9, 0.5 + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.9);
        mesh.castShadow = true;
        g.add(mesh);
        this.cells.push({ mesh: mesh, r: r, ph: rnd() * TAU });
      }
      this.root.add(g);
    }

    // ---------- 逐帧更新 ----------
    update(dt) {
      const p = this.pheno;
      if (!p) return;
      this.time += dt;
      const t = this.time;
      this._applyHighlight(t);
      for (const part of this.parts) {
        const k = part.grow.update(dt);
        if (part.gs) part.gs.v = k;
        else part.obj.scale.setScalar(Math.max(0.001, k));
      }
      if (this.embryo) {
        this.embryo.rotation.y += dt * 0.3;
        for (const c of this.cells) c.mesh.scale.setScalar(c.r * (1 + 0.08 * Math.sin(t * 2 + c.ph)));
        return;
      }
      const loco = p.loco;
      this.gait += dt * ({ walk: 1.25, swim: 1.0, fly: 1.0, crawl: 0.8, float: 0.9, drift: 0.5, cilia: 0.7, amoeba: 0.6 }[loco] || 1);
      this._updateBody(dt);
      this._updateArms();
      this._updateHead(dt);
      this._updateAtt();
      this._updateFins();
      this._updateLegs();
      this._updateTentacles();
      this._updatePods();
      this._updateTail();
      for (const d of this.decors) this._updateDecor(d);
      const ry = this.root.rotation.y;
      if (loco === 'drift' || loco === 'cilia') {
        this.root.rotation.y = (ry + dt * (loco === 'cilia' ? 0.8 : 0.22)) % TAU;
      } else {
        let a = ry % TAU;
        if (a > Math.PI) a -= TAU;
        if (a < -Math.PI) a += TAU;
        this.root.rotation.y = damp(a, Math.sin(this.gait * 0.9) * (loco === 'swim' ? 0.07 : 0.03), 4, dt);
      }
    }

    _applyHighlight(t) {
      const m = this.mats;
      if (!m) return;
      const on = this.highlight >= 0;
      const pulse = 0.2 + 0.14 * Math.sin(t * 7);
      for (const fam in FAMILY_MATS) {
        const hit = on && FAMILY_GENES[fam].indexOf(this.highlight) >= 0;
        for (const key of FAMILY_MATS[fam]) {
          const mat = m[key];
          mat.emissive.setHex(hit ? 0xffd890 : 0x000000);
          mat.emissiveIntensity = hit ? pulse : 0;
        }
      }
      m.glow.emissiveIntensity = 2.0 + 1.2 * Math.sin(t * 2.4);
    }

    _updateBody(dt) {
      const p = this.pheno, b = this.body, R = b.rings, spec = this.spec, loco = p.loco, gt = this.gait;
      if (this.morph < 1) this.morph = Math.min(1, this.morph + dt / 0.32);
      const mk = smooth(this.morph);
      const fc = this.fromC, frx = this.fromRx, fry = this.fromRy;
      const br = 1 + 0.018 * Math.sin(this.time * 2.1);
      const radial = p.plan === 'radial';
      const pu = Math.pow(0.5 + 0.5 * Math.sin(gt * 3.4), 2.5);
      const L = p.bodyLen;
      for (let i = 0; i <= R; i++) {
        const s = i / R, i3 = i * 3;
        let x = spec.c[i3], y = spec.c[i3 + 1], z = spec.c[i3 + 2];
        let rx = spec.rx[i], ry = spec.ry[i];
        if (fc) {
          x = lerp(fc[i3], x, mk); y = lerp(fc[i3 + 1], y, mk); z = lerp(fc[i3 + 2], z, mk);
          rx = lerp(frx[i], rx, mk); ry = lerp(fry[i], ry, mk);
        }
        if (radial) {
          if (loco === 'float') {
            const k = 1 - 0.22 * pu * (1 - s);
            rx *= k; ry *= k;
            y += 0.1 * pu * (1 - s) - 0.04 * pu;
          } else if (loco === 'crawl') {
            y += Math.sin(gt * 3 + s * 3) * 0.02;
          } else {
            y += Math.sin(gt * 1.7) * 0.05;
            const k = 1 + 0.025 * Math.sin(gt * 2.2 + s * 4);
            rx *= k; ry *= k;
          }
        } else if (loco === 'swim') {
          x += Math.sin(gt * 5.0 - s * 5.2) * 0.05 * L * Math.pow(1 - s, 1.4) + Math.sin(gt * 2.5) * 0.02;
          y += Math.sin(gt * 2.5 + s * 2) * 0.03;
        } else if (loco === 'walk') {
          y += Math.sin(gt * TAU * 2) * 0.022;
          if (p.upright) z += Math.sin(gt * TAU * 2) * 0.015;
          else x += Math.sin(gt * TAU) * 0.035 * (s - 0.5);
        } else if (loco === 'fly') {
          y += Math.sin(gt * TAU * 2.4) * 0.07 + 0.04;
          z += Math.sin(gt * 1.3) * 0.03;
        } else if (loco === 'crawl') {
          const w = Math.sin(s * 15 - gt * 6);
          rx *= 1 + 0.08 * w; ry *= 1 + 0.06 * w;
          if (p.plan === 'worm' && p.posture === 0) y += Math.max(0, Math.sin(s * 9 - gt * 5)) * 0.16 * p.size;
        } else if (loco === 'float') {
          y += Math.sin(gt * 2.2) * 0.06;
        } else if (loco === 'amoeba') {
          rx *= 1 + 0.07 * Math.sin(gt * 3 + s * 6); ry *= 1 + 0.07 * Math.cos(gt * 2.6 + s * 5);
        } else {
          y += Math.sin(gt * 1.6 + s * 3) * 0.04;
        }
        b.c[i3] = x; b.c[i3 + 1] = y; b.c[i3 + 2] = z;
        b.rx[i] = rx * br; b.ry[i] = ry * br;
      }
      b.update();
    }

    _updateArms() {
      const b = this.body, gt = this.gait;
      for (const a of this.arms) {
        b.surface(0.5, a.th, _a, _b);
        const n = a.pts.length;
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1);
          a.pts[k].copy(_a).addScaledVector(_b, a.len * f - a.base);
          a.pts[k].y += Math.sin(gt * 2.6 - f * 2.2 + a.th) * 0.07 * f * a.len + f * f * 0.1;
        }
        a.tube.setPath(a.pts, a.radFn);
        a.tube.update();
      }
    }

    _updateHead(dt) {
      const g = this.headGroup;
      if (!g) return;
      const p = this.pheno, b = this.body, R = b.rings, t = this.time, i = R * 3;
      _a.set(b.c[i], b.c[i + 1], b.c[i + 2]);
      _b.set(b.t[i], b.t[i + 1], b.t[i + 2]);
      _c.set(b.n[i], b.n[i + 1], b.n[i + 2]);
      const F = _d, U = _e;
      if (p.upright) { F.set(0, 0.22, 1).normalize(); U.copy(_b); }
      else { F.copy(_b); U.copy(_c); }
      const yaw = Math.sin(t * 0.7) * 0.2 + Math.sin(t * 1.9) * 0.05;
      const pitch = Math.sin(t * 0.53 + 1) * 0.08;
      _f.crossVectors(U, F).normalize();
      F.applyAxisAngle(U, yaw);
      F.applyAxisAngle(_f, pitch);
      _f.crossVectors(U, F).normalize();
      _g.crossVectors(F, _f).normalize();
      _m.makeBasis(_f, _g, F);
      g.quaternion.setFromRotationMatrix(_m);
      const hr = this.headR;
      g.position.copy(_a).addScaledVector(_b, hr * 0.5 + (this.neck ? this.neck.len : 0));
      if (this.neck) {
        const nk = this.neck;
        const p0 = _a.clone().addScaledVector(_b, -0.08);
        const p2 = g.position.clone().addScaledVector(F, -hr * 0.35);
        const p1 = p0.clone().lerp(p2, 0.5).addScaledVector(U, 0.06 * nk.len);
        const r0 = Math.min(b.rx[R - 3], b.ry[R - 3]) * 0.78, r1 = hr * 0.52;
        nk.tube.hint.copy(U);
        nk.tube.setPath([p0, p1, p2], (u) => lerp(r0, r1, u));
        nk.tube.update();
      }
      if (this.jaw) this.jaw.rotation.x = 0.05 + Math.pow(Math.max(0, Math.sin(t * 1.1)), 8) * 0.5;
      for (const s of this.sway) {
        s.obj.rotation.x = s.rx + Math.sin(t * 1.7 + s.ph) * s.amp;
        s.obj.rotation.z = s.rz + Math.cos(t * 1.3 + s.ph) * s.amp * 0.7;
      }
      this.blink -= dt;
      let lid = 1;
      if (this.blink < 0.12) lid = this.blink < 0 ? 0.08 : Math.abs(this.blink - 0.06) / 0.06;
      if (this.blink < 0) this.blink = 1.5 + Math.random() * 4;
      for (const e of this.eyes) {
        if (!e.blink) continue;
        e.g.scale.y = Math.max(0.08, lid);
      }
    }

    _updateAtt() {
      const b = this.body;
      for (const a of this.att) {
        if (a.mode === 'center') {
          b.centerAt(a.u, a.obj.position);
          a.obj.position.y += a.dy;
        } else if (a.mode === 'ring') {
          b.centerAt(a.u, a.obj.position);
          const ri = Math.round(a.u * b.rings);
          a.obj.position.y += a.dy;
          a.obj.scale.set(b.ry[ri], a.flip ? -1 : 1, b.ry[ri]);
        } else {
          b.surface(a.u, a.th, _a, _b);
          a.obj.position.copy(_a).addScaledVector(_b, a.off || 0);
          if (a.mode === 'out') {
            if (a.down) { _b.multiplyScalar(1 - Math.abs(a.down)).addScaledVector(_f.set(0, -1, 0), a.down).normalize(); }
            b.tangentAt(a.u, _c);
            _d.crossVectors(_b, _c);
            if (_d.lengthSq() < 1e-8) _d.set(1, 0, 0);
            _d.normalize();
            _c.crossVectors(_d, _b).normalize();
            _m.makeBasis(_d, _b, _c);
            a.obj.quaternion.setFromRotationMatrix(_m);
          }
        }
      }
    }

    _updateFins() {
      const b = this.body, gt = this.gait;
      for (const f of this.fins) {
        b.surface(f.u, f.th, _a, _b);
        b.tangentAt(f.u, _c);
        f.obj.position.copy(_a).addScaledVector(_b, -0.02);
        _d.crossVectors(_c, _b).normalize();
        _e.crossVectors(_b, _d).normalize();
        _m.makeBasis(_b, _d, _e);
        f.obj.quaternion.setFromRotationMatrix(_m);
        const ang = f.bias + f.amp * Math.sin(gt * TAU * f.freq + f.phase);
        if (f.axis === 'y') _q.setFromAxisAngle(Y_AXIS, ang);
        else _q.setFromAxisAngle(Z_AXIS, ang * (_d.y >= 0 ? 1 : -1));
        f.obj.quaternion.multiply(_q);
        if (f.yaw) { _q.setFromAxisAngle(Y_AXIS, f.yaw); f.obj.quaternion.multiply(_q); }
      }
    }

    _updateLegs() {
      const b = this.body, gt = this.gait, loco = this.pheno.loco;
      for (const leg of this.legs) {
        b.surface(leg.u, leg.th, _a, _b);
        if (leg.mode === 'foot') {
          const ext = leg.len * (0.72 + 0.28 * Math.sin(gt * TAU * 1.4 + leg.phase * TAU));
          _d.set(_b.x * 0.55, _b.y * 0.55 - 0.85, _b.z * 0.55).normalize();
          _c.copy(_a).addScaledVector(_d, ext);
          _e.copy(_a).addScaledVector(_d, ext * 0.5).addScaledVector(_b, ext * 0.28);
          leg.tube.setPath([_a, _e, _c], leg.radFn);
          leg.tube.update();
          continue;
        }
        if (leg.arm) {
          const sw = Math.sin(gt * TAU + leg.phase * TAU);
          _c.set(_a.x + leg.side * 0.1, _a.y - leg.len * 0.72, _a.z + 0.16 + sw * 0.18);
          _d.set(leg.side * 0.5, -0.2, -0.9).normalize();
        } else if (loco === 'walk') {
          const ph = (gt + leg.phase) % 1;
          let dz, dy = 0;
          if (ph < 0.62) dz = lerp(leg.stride * 0.5, -leg.stride * 0.5, ph / 0.62);
          else {
            const k = (ph - 0.62) / 0.38;
            dz = lerp(-leg.stride * 0.5, leg.stride * 0.5, smooth(k));
            dy = Math.sin(k * Math.PI) * leg.lift;
          }
          _c.set(leg.foot.x, leg.foot.y + dy, leg.foot.z + dz);
          _d.set(leg.side * 0.9, 1, 0).normalize();
        } else {
          const ph = gt * TAU + leg.phase * TAU;
          _c.set(_a.x + leg.side * 0.08, _a.y - leg.len * 0.78, _a.z - 0.12 + Math.sin(ph) * leg.stride * 0.4);
          _d.set(leg.side * 0.7, 0.2, 1).normalize();
        }
        ik2(_a, _c, leg.l1, leg.l2, _d, _e);
        leg.tube.setPath([_a, _e, _c], leg.radFn);
        leg.tube.update();
        if (leg.claw) {
          _f.subVectors(_c, _e).normalize();
          leg.claw.position.copy(_c);
          leg.claw.quaternion.setFromUnitVectors(Y_AXIS, _f);
        }
      }
    }

    _updateTentacles() {
      const b = this.body, gt = this.gait;
      for (const tn of this.tentacles) {
        if (tn.center) b.centerAt(tn.u, _a);
        else b.surface(tn.u, tn.th, _a, _b);
        b.tangentAt(tn.u, _c);
        _d.crossVectors(tn.dir, _c);
        if (_d.lengthSq() < 1e-6) _d.set(1, 0, 0);
        _d.normalize();
        _e.crossVectors(_d, tn.dir).normalize();
        const n = tn.pts.length;
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1);
          const w1 = Math.sin(gt * tn.freq * 2 - f * 3.0 + tn.phase) * tn.amp * f;
          const w2 = Math.cos(gt * tn.freq * 1.4 - f * 2.4 + tn.phase * 1.7) * tn.amp * 0.6 * f;
          const curl = tn.amp * 1.5 * f * f * Math.sin(gt * tn.freq * 0.9 + tn.phase * 0.6);
          tn.pts[k].copy(_a).addScaledVector(tn.dir, tn.len * f).addScaledVector(_d, w1 + curl).addScaledVector(_e, w2);
        }
        tn.tube.setPath(tn.pts, tn.radFn);
        tn.tube.update();
      }
    }

    _updatePods() {
      const b = this.body, gt = this.gait;
      for (const pd of this.pods) {
        b.surface(pd.u, pd.th, _a, _b);
        _c.set(_b.x * 0.6, _b.y * 0.6 - 0.8, _b.z * 0.6).normalize();
        const ext = pd.len * (0.55 + 0.45 * Math.sin(gt * 2.4 + pd.phase));
        pd.pts[0].copy(_a);
        pd.pts[1].copy(_a).addScaledVector(_c, ext * 0.5).addScaledVector(_b, ext * 0.2);
        pd.pts[2].copy(_a).addScaledVector(_c, ext);
        pd.tube.setPath(pd.pts, pd.radFn);
        pd.tube.update();
      }
    }

    _tailPoint(tl, s, f, out) {
      const cp = Math.cos(s.spread), sp = Math.sin(s.spread);
      const dx = _tb.x * cp + _tu.x * sp, dy = _tb.y * cp + _tu.y * sp, dz = _tb.z * cp + _tu.z * sp;
      let along, lift;
      if (tl.curl) {
        const f2 = f * f, f6 = f2 * f2 * f2;
        along = s.len * (f - 0.3 * f2 - 0.3 * f6);
        lift = s.len * (0.5 * Math.pow(f, 2.2) + 0.35 * f6);
      } else { along = s.len * f; lift = 0; }
      const wag = Math.sin(this.gait * tl.freq * 2.2 - f * 2.6 + s.spread * 3) * tl.amp * f;
      return out.set(_ta.x + dx * along + _tu.x * lift + _ts.x * wag, _ta.y + dy * along + _tu.y * lift + _ts.y * wag, _ta.z + dz * along + _tu.z * lift + _ts.z * wag);
    }

    _updateTail() {
      const tl = this.tail;
      if (!tl) return;
      const b = this.body;
      b.centerAt(tl.u0, _ta);
      if (tl.upright) { _tb.set(0, -0.45, -0.9).normalize(); _tu.set(0, 0.9, -0.45).normalize(); }
      else { b.tangentAt(tl.u0, _tb).negate(); b.normalAt(tl.u0, _tu); }
      _ts.crossVectors(_tu, _tb).normalize();
      for (const s of tl.list) {
        const n = s.pts.length;
        for (let k = 0; k < n; k++) this._tailPoint(tl, s, k / (n - 1), s.pts[k]);
        s.tube.setPath(s.pts, s.radFn);
        s.tube.update();
      }
      const s0 = tl.list[0];
      const phase = this.gait * tl.freq * 2.2;
      for (const tp of tl.tips) {
        this._tailPoint(tl, s0, tp.f, _a);
        this._tailPoint(tl, s0, Math.max(0, tp.f - 0.05), _b);
        _b.subVectors(_a, _b).normalize();
        if (tp.kind === 'fin') {
          _c.crossVectors(_b, _tu).normalize();
          _d.crossVectors(_c, _b).normalize();
          _m.makeBasis(_b, _d, _c);
          tp.mesh.quaternion.setFromRotationMatrix(_m);
          _q.setFromAxisAngle(Y_AXIS, Math.sin(phase - 2.6) * 0.45);
          tp.mesh.quaternion.multiply(_q);
          tp.mesh.position.copy(_a);
        } else {
          const r = s0.radFn(tp.f);
          if (tp.kind === 'tip') { _c.copy(_b); tp.mesh.position.copy(_a); }
          else if (tp.kind === 'dorsal') { _c.copy(_tu).multiplyScalar(0.85).addScaledVector(_b, 0.5).normalize(); tp.mesh.position.copy(_a).addScaledVector(_tu, r * 0.7); }
          else {
            _c.copy(_tu).multiplyScalar(Math.cos(tp.phi)).addScaledVector(_ts, Math.sin(tp.phi)).addScaledVector(_b, 0.35).normalize();
            tp.mesh.position.copy(_a).addScaledVector(_c, r * 0.75);
          }
          tp.mesh.quaternion.setFromUnitVectors(Y_AXIS, _c);
        }
      }
    }

    _updateDecor(d) {
      const b = this.body, e = d.entries, mesh = d.mesh, gs = d.part.grow.x, gt = this.gait;
      for (let i = 0; i < e.length; i++) {
        const it = e[i];
        b.surface(it.u, it.th, _a, _b);
        b.tangentAt(it.u, _c);
        if (it.tilt) _d.copy(_b).multiplyScalar(Math.cos(it.tilt)).addScaledVector(_c, -Math.sin(it.tilt)).normalize();
        else _d.copy(_b);
        _e.crossVectors(_d, _c);
        if (_e.lengthSq() < 1e-8) _e.set(1, 0, 0);
        _e.normalize();
        _c.crossVectors(_e, _d).normalize();
        _m.makeBasis(_e, _d, _c);
        let sy = it.sy;
        if (d.wave) sy *= 0.55 + 0.45 * Math.sin(gt * 9 + it.w);
        _m.scale(_s.set(it.sx * gs, sy * gs, it.sz * gs));
        _m.setPosition(_a.x + _b.x * it.off, _a.y + _b.y * it.off, _a.z + _b.z * it.off);
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  DNAF.Creature = Creature;
})();
