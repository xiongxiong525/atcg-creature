/* geo.js — 几何工具：动态管状体（躯干 / 肢体 / 尾巴）、鳍翼网格、两段骨骼 IK */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const THREE = window.THREE;
  const { clamp, lerp, smoothstep } = DNAF;
  const TAU = Math.PI * 2;

  // 两端收圆的轮廓
  function capProfile(u, a) {
    if (u < a) { const k = 1 - u / a; return Math.sqrt(Math.max(0, 1 - k * k)); }
    if (u > 1 - a) { const k = (u - (1 - a)) / a; return Math.sqrt(Math.max(0, 1 - k * k)); }
    return 1;
  }
  // 分节起伏
  function segMod(s, n, depth) {
    const v = Math.abs(Math.sin(Math.PI * n * s));
    return 1 - (depth === undefined ? 0.2 : depth) * (1 - Math.pow(v, 0.55));
  }
  // 躯干粗细沿体轴的分布
  function bodyProfile(prof, s) {
    if (prof === 1) return lerp(0.72, 1.22, s);
    if (prof === 2) return 0.78 + 0.48 * Math.sin(Math.PI * s);
    if (prof === 3) return lerp(1.22, 0.72, s);
    return 1;
  }

  const COS = {}, SIN = {};
  function trig(rad) {
    if (!COS[rad]) {
      COS[rad] = new Float32Array(rad);
      SIN[rad] = new Float32Array(rad);
      for (let j = 0; j < rad; j++) { COS[rad][j] = Math.cos((j / rad) * TAU); SIN[rad][j] = Math.sin((j / rad) * TAU); }
    }
    return rad;
  }

  // 可逐帧更新的管状网格。环 i 的截面：中心 c[i]，沿 N 方向半径 rx，沿 B 方向半径 ry（B = T × N）
  class Tube {
    constructor(rings, radial, material) {
      this.rings = rings;
      this.radial = radial;
      const n = (rings + 1) * radial;
      this.pos = new Float32Array(n * 3);
      this.col = new Float32Array(n * 3);
      this.c = new Float32Array((rings + 1) * 3);
      this.n = new Float32Array((rings + 1) * 3);
      this.b = new Float32Array((rings + 1) * 3);
      this.t = new Float32Array((rings + 1) * 3);
      this.rx = new Float32Array(rings + 1);
      this.ry = new Float32Array(rings + 1);
      const geo = new THREE.BufferGeometry();
      this.posAttr = new THREE.BufferAttribute(this.pos, 3);
      this.posAttr.setUsage(THREE.DynamicDrawUsage);
      this.colAttr = new THREE.BufferAttribute(this.col, 3);
      geo.setAttribute('position', this.posAttr);
      geo.setAttribute('color', this.colAttr);
      const idx = [];
      for (let i = 0; i < rings; i++) {
        for (let j = 0; j < radial; j++) {
          const j2 = (j + 1) % radial;
          const a = i * radial + j, b = i * radial + j2, c = (i + 1) * radial + j, d = (i + 1) * radial + j2;
          idx.push(a, b, c, b, d, c);
        }
      }
      geo.setIndex(idx);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 40);
      this.geo = geo;
      this.mesh = new THREE.Mesh(geo, material);
      this.mesh.frustumCulled = false;
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.hint = new THREE.Vector3(0, 1, 0);
    }

    // 沿控制点（Catmull-Rom）采样中心线，radiusFn(u) 返回半径或 [rx, ry]
    setPath(pts, radiusFn) {
      const R = this.rings, m = pts.length;
      for (let i = 0; i <= R; i++) {
        const u = i / R;
        const f = u * (m - 1);
        let k = Math.floor(f);
        if (k > m - 2) k = m - 2;
        const tt = f - k;
        const p0 = pts[k > 0 ? k - 1 : 0], p1 = pts[k], p2 = pts[k + 1], p3 = pts[k + 2 < m ? k + 2 : m - 1];
        const t2 = tt * tt, t3 = t2 * tt;
        const a0 = -0.5 * t3 + t2 - 0.5 * tt, a1 = 1.5 * t3 - 2.5 * t2 + 1, a2 = -1.5 * t3 + 2 * t2 + 0.5 * tt, a3 = 0.5 * t3 - 0.5 * t2;
        this.c[i * 3] = a0 * p0.x + a1 * p1.x + a2 * p2.x + a3 * p3.x;
        this.c[i * 3 + 1] = a0 * p0.y + a1 * p1.y + a2 * p2.y + a3 * p3.y;
        this.c[i * 3 + 2] = a0 * p0.z + a1 * p1.z + a2 * p2.z + a3 * p3.z;
        const r = radiusFn(u);
        if (typeof r === 'number') { this.rx[i] = r; this.ry[i] = r; }
        else { this.rx[i] = r[0]; this.ry[i] = r[1]; }
      }
    }

    update() {
      const R = this.rings, rad = this.radial, c = this.c, T = this.t, N = this.n, B = this.b, pos = this.pos;
      for (let i = 0; i <= R; i++) {
        const i0 = i > 0 ? i - 1 : 0, i1 = i < R ? i + 1 : R;
        let x = c[i1 * 3] - c[i0 * 3], y = c[i1 * 3 + 1] - c[i0 * 3 + 1], z = c[i1 * 3 + 2] - c[i0 * 3 + 2];
        let l = Math.sqrt(x * x + y * y + z * z);
        if (l < 1e-9) { x = 0; y = 0; z = 1; l = 1; }
        T[i * 3] = x / l; T[i * 3 + 1] = y / l; T[i * 3 + 2] = z / l;
      }
      const h = this.hint;
      let nx = h.x, ny = h.y, nz = h.z;
      for (let i = 0; i <= R; i++) {
        const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
        const d = nx * tx + ny * ty + nz * tz;
        nx -= d * tx; ny -= d * ty; nz -= d * tz;
        let l = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (l < 1e-6) {
          nx = ty; ny = -tx; nz = 0; l = Math.sqrt(nx * nx + ny * ny);
          if (l < 1e-6) { nx = 1; ny = 0; nz = 0; l = 1; }
        }
        nx /= l; ny /= l; nz /= l;
        N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = nz;
        B[i * 3] = ty * nz - tz * ny; B[i * 3 + 1] = tz * nx - tx * nz; B[i * 3 + 2] = tx * ny - ty * nx;
      }
      trig(rad);
      const C = COS[rad], S = SIN[rad];
      for (let i = 0; i <= R; i++) {
        const cx = c[i * 3], cy = c[i * 3 + 1], cz = c[i * 3 + 2];
        const Nx = N[i * 3], Ny = N[i * 3 + 1], Nz = N[i * 3 + 2];
        const Bx = B[i * 3], By = B[i * 3 + 1], Bz = B[i * 3 + 2];
        const rx = this.rx[i], ry = this.ry[i];
        for (let j = 0; j < rad; j++) {
          const cs = C[j] * rx, sn = S[j] * ry;
          const k = (i * rad + j) * 3;
          pos[k] = cx + Nx * cs + Bx * sn;
          pos[k + 1] = cy + Ny * cs + By * sn;
          pos[k + 2] = cz + Nz * cs + Bz * sn;
        }
      }
      this.posAttr.needsUpdate = true;
      this.geo.computeVertexNormals();
    }

    setColors(fn) {
      const col = new THREE.Color();
      const R = this.rings, rad = this.radial;
      for (let i = 0; i <= R; i++) {
        for (let j = 0; j < rad; j++) {
          fn(i / R, (j / rad) * TAU, col);
          const k = (i * rad + j) * 3;
          this.col[k] = col.r; this.col[k + 1] = col.g; this.col[k + 2] = col.b;
        }
      }
      this.colAttr.needsUpdate = true;
    }

    // 表面上一点：th = 0 指向 +N（背侧），th = π/2 指向 +B，th = π 为腹侧
    surface(u, th, outP, outNrm) {
      const R = this.rings;
      let f = u * R;
      if (f < 0) f = 0;
      if (f > R) f = R;
      let i = Math.floor(f);
      if (i >= R) i = R - 1;
      const k = f - i, a = i * 3, b = a + 3;
      const c = this.c, N = this.n, B = this.b;
      const rx = this.rx[i] + (this.rx[i + 1] - this.rx[i]) * k;
      const ry = this.ry[i] + (this.ry[i + 1] - this.ry[i]) * k;
      const cs = Math.cos(th), sn = Math.sin(th);
      const nx = N[a] + (N[b] - N[a]) * k, ny = N[a + 1] + (N[b + 1] - N[a + 1]) * k, nz = N[a + 2] + (N[b + 2] - N[a + 2]) * k;
      const bx = B[a] + (B[b] - B[a]) * k, by = B[a + 1] + (B[b + 1] - B[a + 1]) * k, bz = B[a + 2] + (B[b + 2] - B[a + 2]) * k;
      const cx = c[a] + (c[b] - c[a]) * k, cy = c[a + 1] + (c[b + 1] - c[a + 1]) * k, cz = c[a + 2] + (c[b + 2] - c[a + 2]) * k;
      if (outP) outP.set(cx + nx * cs * rx + bx * sn * ry, cy + ny * cs * rx + by * sn * ry, cz + nz * cs * rx + bz * sn * ry);
      if (outNrm) {
        const irx = cs / Math.max(rx, 1e-5), iry = sn / Math.max(ry, 1e-5);
        outNrm.set(nx * irx + bx * iry, ny * irx + by * iry, nz * irx + bz * iry);
        if (outNrm.lengthSq() < 1e-12) outNrm.set(nx, ny, nz);
        outNrm.normalize();
      }
    }
    centerAt(u, out) {
      const R = this.rings;
      let f = u * R;
      if (f < 0) f = 0;
      if (f > R) f = R;
      let i = Math.floor(f);
      if (i >= R) i = R - 1;
      const k = f - i, a = i * 3, b = a + 3, c = this.c;
      return out.set(c[a] + (c[b] - c[a]) * k, c[a + 1] + (c[b + 1] - c[a + 1]) * k, c[a + 2] + (c[b + 2] - c[a + 2]) * k);
    }
    tangentAt(u, out) {
      const R = this.rings;
      let i = Math.round(u * R);
      if (i < 0) i = 0;
      if (i > R) i = R;
      const a = i * 3, t = this.t;
      return out.set(t[a], t[a + 1], t[a + 2]);
    }
    normalAt(u, out) {
      const R = this.rings;
      let i = Math.round(u * R);
      if (i < 0) i = 0;
      if (i > R) i = R;
      const a = i * 3, n = this.n;
      return out.set(n[a], n[a + 1], n[a + 2]);
    }
  }

  // 鳍 / 翼：一片沿 +X 展开、弦沿 Z 的薄片，前缘在 +Z
  function finGeometry(o) {
    const span = o.span, chord = o.chord, sweep = o.sweep || 0;
    const taper = o.taper === undefined ? 0.8 : o.taper;
    const sc = o.scallops || 0, scDepth = o.scDepth === undefined ? 0.22 : o.scDepth;
    const seg = o.segments || 12, camber = o.camber === undefined ? 0.05 : o.camber;
    const pos = [], idx = [];
    for (let k = 0; k <= seg; k++) {
      const f = k / seg, x = span * f;
      const ch = chord * (1 - taper * f);
      const zc = -sweep * Math.pow(f, 1.4);
      const s1 = sc ? Math.abs(Math.sin(Math.PI * sc * f)) : 0;
      const y = camber * chord * Math.sin(Math.PI * f);
      pos.push(x, y, zc + ch * 0.5, x, y, zc - ch * 0.5 * (1 - scDepth * s1));
      if (k < seg) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // 鱼尾：竖直的叉形扇面，X 为向后，Y 为向上
  function tailFinGeometry(L, H, r0, fork) {
    const pts = [
      0, r0, 0,
      L * 0.55, H * 0.45, 0,
      L, H, 0,
      L * (1 - fork * 0.5), 0, 0,
      L, -H, 0,
      L * 0.55, -H * 0.45, 0,
      0, -r0, 0,
    ];
    const idx = [0, 1, 3, 1, 2, 3, 0, 3, 6, 3, 4, 6, 3, 5, 6];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // 克隆几何体并写入顶点色：fn(x, y, z, outColor)
  function tint(geo, fn) {
    const g = geo.clone();
    const p = g.attributes.position, n = p.count;
    const arr = new Float32Array(n * 3);
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      fn(p.getX(i), p.getY(i), p.getZ(i), col);
      arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  }

  const _ik = new THREE.Vector3(), _ik2 = new THREE.Vector3();
  // 两段骨骼 IK：给定根 H、目标 F、两段长度与弯曲朝向 pole，求中间关节
  function ik2(H, F, l1, l2, pole, out) {
    _ik.subVectors(F, H);
    let d = _ik.length();
    if (d < 1e-6) { _ik.set(0, -1, 0); d = 1e-6; }
    _ik.divideScalar(d);
    const dc = clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
    if (dc !== d) F.copy(H).addScaledVector(_ik, dc);
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _ik2.copy(pole).addScaledVector(_ik, -pole.dot(_ik));
    if (_ik2.lengthSq() < 1e-8) _ik2.set(1, 0, 0);
    _ik2.normalize();
    out.copy(H).addScaledVector(_ik, a).addScaledVector(_ik2, h);
  }

  DNAF.geo = {
    Tube: Tube,
    capProfile: capProfile,
    segMod: segMod,
    bodyProfile: bodyProfile,
    finGeometry: finGeometry,
    tailFinGeometry: tailFinGeometry,
    tint: tint,
    ik2: ik2,
    smoothstep: smoothstep,
  };
})();
