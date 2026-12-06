/* env.js — 生态环境：天空、地面、粒子与布景（跑道式滚动） */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const THREE = window.THREE;
  const { mulberry32 } = DNAF;
  const TAU = Math.PI * 2;

  const VIS = {
    abyss: {
      top: '#020814', horizon: '#07223d', bottom: '#010409', fog: '#041527', fogNear: 7, fogFar: 36,
      ground: ['#0c1b28', '#16304a'], hemiSky: '#3b7fb8', hemiGround: '#04070b', hemiI: 1.0,
      sun: '#8fd0ff', sunI: 1.6, sunDir: [0.25, 1, 0.35], rim: '#2f7fd0', rimI: 0.9,
      part: { color: '#a8e0ff', size: 0.07, vy: 0.22, vx: 0, vz: 0, opacity: 0.5, add: true },
    },
    reef: {
      top: '#0a6fa8', horizon: '#1fa3c4', bottom: '#0b4a6b', fog: '#178fb5', fogNear: 10, fogFar: 44,
      ground: ['#d9c9a0', '#c9b486'], hemiSky: '#9fe8ff', hemiGround: '#3a5a4a', hemiI: 1.25,
      sun: '#fff6d8', sunI: 2.4, sunDir: [0.35, 1, 0.3], rim: '#6fe0ff', rimI: 0.7,
      part: { color: '#e8fbff', size: 0.06, vy: 0.35, vx: 0, vz: 0, opacity: 0.55, add: true },
    },
    grass: {
      top: '#4f9cf0', horizon: '#d5ecff', bottom: '#8fbf6a', fog: '#cfe6f5', fogNear: 18, fogFar: 72,
      ground: ['#5d9c45', '#4a8536'], hemiSky: '#cfe8ff', hemiGround: '#4a6a34', hemiI: 1.2,
      sun: '#fff1cf', sunI: 2.6, sunDir: [-0.45, 1, 0.5], rim: '#bfe0ff', rimI: 0.5,
      part: { color: '#fffbe0', size: 0.05, vy: 0.04, vx: 0.15, vz: 0, opacity: 0.6, add: false },
    },
    sky: {
      top: '#2f6fdc', horizon: '#e3f1ff', bottom: '#f4f9ff', fog: '#e9f3ff', fogNear: 22, fogFar: 90,
      ground: ['#ffffff', '#d6e8fb'], hemiSky: '#dcefff', hemiGround: '#b8cde6', hemiI: 1.35,
      sun: '#fff7e0', sunI: 2.8, sunDir: [-0.3, 1, 0.4], rim: '#cfe4ff', rimI: 0.6,
      part: { color: '#ffffff', size: 0.09, vy: 0.02, vx: 0.5, vz: 0, opacity: 0.45, add: false },
    },
    polar: {
      top: '#6fa8e6', horizon: '#e8f4ff', bottom: '#f2f8ff', fog: '#e3f0fb', fogNear: 16, fogFar: 70,
      ground: ['#f4f9ff', '#cfe4f7'], hemiSky: '#e6f3ff', hemiGround: '#9fb8d0', hemiI: 1.3,
      sun: '#eaf4ff', sunI: 2.2, sunDir: [0.5, 0.8, 0.3], rim: '#a8d8ff', rimI: 0.8,
      part: { color: '#ffffff', size: 0.06, vy: -0.55, vx: 0.12, vz: 0, opacity: 0.85, add: false },
    },
    desert: {
      top: '#e9a54c', horizon: '#ffe2b0', bottom: '#e0a060', fog: '#f6d7a6', fogNear: 16, fogFar: 70,
      ground: ['#e2b36c', '#cf9a52'], hemiSky: '#ffe9c4', hemiGround: '#a8743c', hemiI: 1.2,
      sun: '#fff0c8', sunI: 3.0, sunDir: [0.5, 1, -0.2], rim: '#ffd9a0', rimI: 0.5,
      part: { color: '#fff0cc', size: 0.05, vy: 0.03, vx: 1.2, vz: 0.2, opacity: 0.5, add: false },
    },
    volcano: {
      top: '#160b0b', horizon: '#5a1e12', bottom: '#120606', fog: '#34110b', fogNear: 9, fogFar: 44,
      ground: ['#1c1414', '#3a1408'], hemiSky: '#ff8a5a', hemiGround: '#1a0806', hemiI: 0.9,
      sun: '#ffb07a', sunI: 1.9, sunDir: [-0.3, 1, 0.4], rim: '#ff5a2a', rimI: 1.3,
      part: { color: '#ffb347', size: 0.07, vy: 0.7, vx: 0.1, vz: 0, opacity: 0.9, add: true },
    },
  };

  const G = {};
  function geos() {
    if (G.ready) return G;
    G.ico = new THREE.IcosahedronGeometry(1, 0);
    G.ico1 = new THREE.IcosahedronGeometry(1, 1);
    G.dod = new THREE.DodecahedronGeometry(1, 0);
    G.cone = new THREE.ConeGeometry(1, 1, 7, 1).translate(0, 0.5, 0);
    G.cyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1).translate(0, 0.5, 0);
    G.sphere = new THREE.SphereGeometry(1, 14, 10);
    G.box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    G.ready = true;
    return G;
  }

  function groundTexture(c1, c2, key) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const x = cv.getContext('2d');
    const rnd = mulberry32(DNAF.hashStr('ground-' + key));
    x.fillStyle = c1;
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 520; i++) {
      const px = rnd() * 512, py = rnd() * 512, r = 3 + rnd() * 22;
      x.globalAlpha = 0.05 + rnd() * 0.16;
      x.fillStyle = rnd() < 0.5 ? c2 : c1;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
        x.beginPath();
        x.ellipse(px + ox, py + oy, r * (key === 'sky' ? 2.4 : 1.3), r, rnd() * 3, 0, TAU);
        x.fill();
      }
    }
    if (key === 'desert' || key === 'reef') {
      x.globalAlpha = 0.12; x.strokeStyle = c2; x.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const y0 = (i / 14) * 512;
        x.beginPath();
        for (let px = 0; px <= 512; px += 16) { const y = y0 + Math.sin((px / 512) * TAU * 2 + i) * 9; if (px === 0) x.moveTo(px, y); else x.lineTo(px, y); }
        x.stroke();
      }
    }
    if (key === 'volcano') {
      x.globalAlpha = 0.9; x.strokeStyle = '#ff5a1e'; x.lineWidth = 2.5; x.shadowColor = '#ff5a1e'; x.shadowBlur = 10;
      for (let i = 0; i < 9; i++) {
        let px = rnd() * 512, py = rnd() * 512;
        x.beginPath(); x.moveTo(px, py);
        for (let k = 0; k < 9; k++) { px += (rnd() - 0.5) * 90; py += (rnd() - 0.5) * 90; x.lineTo(px, py); }
        x.stroke();
      }
      x.shadowBlur = 0;
    }
    if (key === 'grass') {
      x.globalAlpha = 0.5; x.strokeStyle = '#3f7a2c'; x.lineWidth = 1.5;
      for (let i = 0; i < 900; i++) { const px = rnd() * 512, py = rnd() * 512; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 5, py - 4 - rnd() * 7); x.stroke(); }
    }
    x.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function softSprite() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const x = cv.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildProps(key) {
    const g = geos();
    const rnd = mulberry32(DNAF.hashStr('props-' + key));
    const group = new THREE.Group();
    const items = [];
    const mats = [];
    const mat = (color, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.85, flatShading: true }, o || {})); mats.push(m); return m; };
    const mk = (geo, m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
    const lane = (min) => (rnd() < 0.5 ? -1 : 1) * ((min || 3) + rnd() * 12);
    const place = (obj, x, z, s) => { const w = new THREE.Group(); w.add(obj); w.position.set(x, 0, z); w.rotation.y = rnd() * TAU; if (s) w.scale.setScalar(s); group.add(w); items.push(w); return w; };

    if (key === 'abyss') {
      const rock = mat('#101c28'), glow = mat('#ff7a3c', { emissive: '#ff5a1e', emissiveIntensity: 1.6 }), worm = mat('#d8d0c0'), tip = mat('#e04848');
      for (let i = 0; i < 16; i++) { const r = 0.5 + rnd() * 1.3; place(mk(g.dod, rock, r, r * (0.5 + rnd() * 0.6), r, 0, r * 0.2, 0), lane(), -18 + rnd() * 36); }
      for (let i = 0; i < 6; i++) { const h = 1 + rnd() * 1.6; const w = new THREE.Group(); w.add(mk(g.cone, rock, 0.4, h, 0.4, 0, 0, 0)); w.add(mk(g.sphere, glow, 0.14, 0.14, 0.14, 0, h, 0)); place(w, lane(3.5), -18 + rnd() * 36); }
      for (let i = 0; i < 9; i++) { const w = new THREE.Group(); const n = 3 + ((rnd() * 4) | 0); for (let k = 0; k < n; k++) { const h = 0.5 + rnd() * 0.9; const x = (rnd() - 0.5) * 0.6, z = (rnd() - 0.5) * 0.6; w.add(mk(g.cyl, worm, 0.04, h, 0.04, x, 0, z)); w.add(mk(g.sphere, tip, 0.07, 0.1, 0.07, x, h, z)); } place(w, lane(2.6), -18 + rnd() * 36); }
    } else if (key === 'reef') {
      const cols = ['#ff6f91', '#ff9671', '#ffc75f', '#d65db1', '#845ec2', '#4dd4ac'].map((c) => mat(c));
      const rock = mat('#6f7f8a'), kelp = mat('#2f9e62');
      for (let i = 0; i < 20; i++) { const r = 0.3 + rnd() * 0.55; place(mk(g.ico, cols[(rnd() * cols.length) | 0], r, r * (0.8 + rnd() * 0.8), r, 0, r * 0.6, 0), lane(2.8), -18 + rnd() * 36); }
      for (let i = 0; i < 9; i++) { const w = new THREE.Group(); const c = cols[(rnd() * cols.length) | 0]; let y = 0; for (let k = 0; k < 3; k++) { const r = 0.34 - k * 0.09; w.add(mk(g.cone, c, r, 0.55, r, (rnd() - 0.5) * 0.3, y, (rnd() - 0.5) * 0.3)); y += 0.4; } place(w, lane(3), -18 + rnd() * 36); }
      for (let i = 0; i < 10; i++) { const h = 2.5 + rnd() * 2.5; const w = place(mk(g.cone, kelp, 0.13, h, 0.13, 0, 0, 0), lane(3.2), -18 + rnd() * 36); w.userData.sway = 0.05 + rnd() * 0.05; }
      for (let i = 0; i < 8; i++) { const r = 0.5 + rnd() * 0.9; place(mk(g.dod, rock, r, r * 0.6, r, 0, r * 0.15, 0), lane(), -18 + rnd() * 36); }
    } else if (key === 'grass') {
      const blade = mat('#4f9a3a'), bush = mat('#3f8a35'), trunk = mat('#7a5a3a'), leaf = mat('#4c9a40'), rock = mat('#8a8f8a');
      for (let i = 0; i < 70; i++) { const w = new THREE.Group(); for (let k = 0; k < 3; k++) w.add(mk(g.cone, blade, 0.05, 0.3 + rnd() * 0.3, 0.05, (rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3)); place(w, lane(2.2), -18 + rnd() * 36); }
      for (let i = 0; i < 12; i++) { const r = 0.35 + rnd() * 0.5; place(mk(g.ico1, bush, r, r * 0.8, r, 0, r * 0.55, 0), lane(3), -18 + rnd() * 36); }
      for (let i = 0; i < 7; i++) { const w = new THREE.Group(); const h = 1.6 + rnd() * 1.2; w.add(mk(g.cyl, trunk, 0.14, h, 0.14, 0, 0, 0)); w.add(mk(g.ico1, leaf, 0.9, 0.8, 0.9, 0, h + 0.3, 0)); w.add(mk(g.ico1, leaf, 0.6, 0.55, 0.6, 0.4, h + 0.8, 0.2)); place(w, lane(6), -18 + rnd() * 36); }
      for (let i = 0; i < 5; i++) { const r = 0.3 + rnd() * 0.5; place(mk(g.dod, rock, r, r * 0.6, r, 0, r * 0.2, 0), lane(), -18 + rnd() * 36); }
    } else if (key === 'sky') {
      const cloud = mat('#ffffff', { flatShading: false, roughness: 1 });
      for (let i = 0; i < 26; i++) {
        const w = new THREE.Group();
        const n = 3 + ((rnd() * 4) | 0);
        for (let k = 0; k < n; k++) { const r = 0.8 + rnd() * 1.2; w.add(mk(g.sphere, cloud, r * 1.5, r * 0.45, r, (rnd() - 0.5) * 3, -0.35 + rnd() * 0.3, (rnd() - 0.5) * 2)); }
        place(w, (rnd() - 0.5) * 30, -18 + rnd() * 36);
      }
    } else if (key === 'polar') {
      const ice = mat('#cfe9ff', { roughness: 0.25, transparent: true, opacity: 0.88 }), snow = mat('#ffffff');
      for (let i = 0; i < 16; i++) { const r = 0.5 + rnd() * 1.2; place(mk(g.box, ice, r, r * (0.6 + rnd() * 1.4), r * (0.7 + rnd() * 0.6), 0, -0.1, 0), lane(3), -18 + rnd() * 36); }
      for (let i = 0; i < 12; i++) { const r = 0.8 + rnd() * 1.4; place(mk(g.sphere, snow, r, r * 0.3, r, 0, 0, 0), lane(2.5), -18 + rnd() * 36); }
      for (let i = 0; i < 6; i++) { const h = 1.2 + rnd() * 1.6; place(mk(g.cone, ice, 0.3, h, 0.3, 0, 0, 0), lane(3.5), -18 + rnd() * 36); }
    } else if (key === 'desert') {
      const dune = mat('#d9a55c'), cactus = mat('#4f8a4a'), rock = mat('#a8754a');
      for (let i = 0; i < 14; i++) { const r = 1.6 + rnd() * 2.4; place(mk(g.sphere, dune, r, r * 0.22, r * 0.8, 0, 0, 0), lane(5), -18 + rnd() * 36); }
      for (let i = 0; i < 9; i++) { const w = new THREE.Group(); const h = 1.2 + rnd() * 1.3; w.add(mk(g.cyl, cactus, 0.16, h, 0.16, 0, 0, 0)); w.add(mk(g.cyl, cactus, 0.1, 0.5, 0.1, 0.3, h * 0.45, 0)); w.add(mk(g.cyl, cactus, 0.1, 0.4, 0.1, -0.3, h * 0.6, 0)); w.add(mk(g.sphere, cactus, 0.16, 0.12, 0.16, 0, h, 0)); place(w, lane(3), -18 + rnd() * 36); }
      for (let i = 0; i < 9; i++) { const r = 0.4 + rnd() * 0.8; place(mk(g.dod, rock, r, r * 0.7, r, 0, r * 0.25, 0), lane(), -18 + rnd() * 36); }
    } else if (key === 'volcano') {
      const rock = mat('#1c1515'), lava = mat('#ff6a1e', { emissive: '#ff4a10', emissiveIntensity: 2.2 }), vent = mat('#2a1a16');
      for (let i = 0; i < 16; i++) { const r = 0.6 + rnd() * 1.5; place(mk(g.dod, rock, r, r * (0.6 + rnd() * 0.9), r, 0, r * 0.25, 0), lane(3), -18 + rnd() * 36); }
      for (let i = 0; i < 7; i++) { const r = 0.7 + rnd() * 1.1; const o = mk(g.cyl, lava, r, 0.05, r, 0, 0, 0); o.castShadow = false; place(o, lane(3.4), -18 + rnd() * 36); }
      for (let i = 0; i < 6; i++) { const h = 1 + rnd() * 1.4; const w = new THREE.Group(); w.add(mk(g.cone, vent, 0.6, h, 0.6, 0, 0, 0)); w.add(mk(g.sphere, lava, 0.22, 0.12, 0.22, 0, h, 0)); place(w, lane(4), -18 + rnd() * 36); }
    }
    return { group: group, items: items, mats: mats };
  }

  class Environment {
    constructor(scene) {
      this.scene = scene;
      this.key = null;
      this.props = null;
      this.groundMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
      this.ground = new THREE.Mesh(new THREE.CircleGeometry(70, 72), this.groundMat);
      this.ground.rotation.x = -Math.PI / 2;
      this.ground.receiveShadow = true;
      scene.add(this.ground);
      this.skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vDir;',
          'void main(){ float h = normalize(vDir).y;',
          ' vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, bottom, pow(-h, 0.45));',
          ' gl_FragColor = vec4(c, 1.0);',
          ' #include <colorspace_fragment>',
          '}'].join('\n'),
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), this.skyMat);
      this.sky.frustumCulled = false;
      scene.add(this.sky);
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
      scene.add(this.hemi);
      this.sun = new THREE.DirectionalLight(0xffffff, 2);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const sc = this.sun.shadow.camera;
      sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = 1; sc.far = 40;
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 0.03;
      scene.add(this.sun);
      scene.add(this.sun.target);
      this.rim = new THREE.DirectionalLight(0xffffff, 0.6);
      this.rim.position.set(-4, 3, -7);
      scene.add(this.rim);
      scene.fog = new THREE.Fog(0xffffff, 10, 60);

      const N = 260;
      this.pN = N;
      this.pPos = new Float32Array(N * 3);
      const pg = new THREE.BufferGeometry();
      this.pAttr = new THREE.BufferAttribute(this.pPos, 3);
      this.pAttr.setUsage(THREE.DynamicDrawUsage);
      pg.setAttribute('position', this.pAttr);
      this.pMat = new THREE.PointsMaterial({ size: 0.06, map: softSprite(), transparent: true, depthWrite: false, opacity: 0.6, sizeAttenuation: true });
      this.points = new THREE.Points(pg, this.pMat);
      this.points.frustumCulled = false;
      scene.add(this.points);
      const r = mulberry32(7);
      for (let i = 0; i < N; i++) {
        this.pPos[i * 3] = (r() - 0.5) * 24;
        this.pPos[i * 3 + 1] = r() * 9;
        this.pPos[i * 3 + 2] = (r() - 0.5) * 28;
      }
    }

    set(key) {
      if (!VIS[key] || key === this.key) return;
      this.key = key;
      const v = VIS[key];
      const u = this.skyMat.uniforms;
      u.top.value.set(v.top); u.horizon.value.set(v.horizon); u.bottom.value.set(v.bottom);
      this.scene.fog.color.set(v.fog);
      this.scene.fog.near = v.fogNear;
      this.scene.fog.far = v.fogFar;
      if (this.groundMat.map) this.groundMat.map.dispose();
      this.groundMat.map = groundTexture(v.ground[0], v.ground[1], key);
      this.groundMat.needsUpdate = true;
      this.hemi.color.set(v.hemiSky); this.hemi.groundColor.set(v.hemiGround); this.hemi.intensity = v.hemiI;
      this.sun.color.set(v.sun); this.sun.intensity = v.sunI;
      const d = new THREE.Vector3(v.sunDir[0], v.sunDir[1], v.sunDir[2]).normalize().multiplyScalar(14);
      this.sun.position.copy(d);
      this.sun.target.position.set(0, 0, 0);
      this.rim.color.set(v.rim); this.rim.intensity = v.rimI;
      if (this.props) {
        this.scene.remove(this.props.group);
        for (const m of this.props.mats) m.dispose();
      }
      this.props = buildProps(key);
      this.scene.add(this.props.group);
      this.pMat.color.set(v.part.color);
      this.pMat.size = v.part.size;
      this.pMat.opacity = v.part.opacity;
      this.pMat.blending = v.part.add ? THREE.AdditiveBlending : THREE.NormalBlending;
      this.pMat.needsUpdate = true;
    }

    update(t, dt, flow) {
      const v = VIS[this.key];
      if (!v) return;
      const tile = 140 / 22;
      this.groundMat.map.offset.y -= (flow * dt) / tile;
      if (this.props) {
        for (const it of this.props.items) {
          it.position.z -= flow * dt;
          if (it.position.z < -18) it.position.z += 36;
          if (it.userData.sway) it.rotation.z = Math.sin(t * 0.9 + it.position.x) * it.userData.sway * 3;
        }
      }
      const p = this.pPos, N = this.pN;
      const vy = v.part.vy, vx = v.part.vx, vz = v.part.vz - flow * 0.6;
      for (let i = 0; i < N; i++) {
        const k = i * 3;
        p[k] += (vx + Math.sin(t * 0.7 + i) * 0.06) * dt;
        p[k + 1] += vy * dt;
        p[k + 2] += vz * dt;
        if (p[k] > 12) p[k] -= 24; else if (p[k] < -12) p[k] += 24;
        if (p[k + 1] > 9) p[k + 1] -= 9; else if (p[k + 1] < 0) p[k + 1] += 9;
        if (p[k + 2] > 14) p[k + 2] -= 28; else if (p[k + 2] < -14) p[k + 2] += 28;
      }
      this.pAttr.needsUpdate = true;
    }
  }

  DNAF.Environment = Environment;
  DNAF.ENV_VIS = VIS;
})();
