/* helix.js — 3D 双螺旋小视窗：36 个碱基对，转动并高亮当前基因座 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const THREE = window.THREE;
  const V3 = THREE.Vector3;

  class Helix {
    constructor() {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(30, 0.55, 0.1, 50);
      this.camera.position.set(0, 0, 10.4);
      this.group = new THREE.Group();
      this.scene.add(this.group);
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 1.6));
      const dl = new THREE.DirectionalLight(0xffffff, 2.2);
      dl.position.set(3, 5, 6);
      this.scene.add(dl);
      const N = DNAF.SEQ_LEN, R = 0.62, rise = 0.105, twist = 0.6, off = 2.45;
      this.N = N;
      const pt = (i, side) => {
        const a = i * twist + (side ? off : 0);
        return new V3(Math.cos(a) * R, (i - N / 2 + 0.5) * rise, Math.sin(a) * R);
      };
      const ca = [], cb = [];
      for (let i = -2; i <= N + 1; i += 0.5) { ca.push(pt(i, 0)); cb.push(pt(i, 1)); }
      const bbMat = new THREE.MeshStandardMaterial({ color: 0xdfe7ff, roughness: 0.35, metalness: 0.3 });
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ca), 160, 0.075, 8), bbMat));
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cb), 160, 0.075, 8), bbMat));
      this.rungs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 }), N * 2);
      this.mids = [];
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), s = new V3();
      for (let i = 0; i < N; i++) {
        const A = pt(i, 0), B = pt(i, 1), mid = A.clone().lerp(B, 0.5);
        this.mids.push(mid);
        [[A, mid], [mid, B]].forEach((seg, k) => {
          const dir = seg[1].clone().sub(seg[0]);
          const len = dir.length();
          q.setFromUnitVectors(up, dir.normalize());
          m.compose(seg[0].clone().lerp(seg[1], 0.5), q, s.set(1, len, 1));
          this.rungs.setMatrixAt(i * 2 + k, m);
        });
      }
      this.group.add(this.rungs);
      this.halos = [];
      const hm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let k = 0; k < 3; k++) {
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), hm);
        h.visible = false;
        this.group.add(h);
        this.halos.push(h);
      }
      this.hl = -1;
      this.setSequence(DNAF.genome.randomSeq());
    }

    setSequence(seq) {
      const c = new THREE.Color();
      for (let i = 0; i < this.N; i++) {
        c.set(DNAF.BASE_COLORS[seq[i]]);
        this.rungs.setColorAt(i * 2, c);
        c.set(DNAF.BASE_COLORS[DNAF.COMPLEMENT[seq[i]]]);
        this.rungs.setColorAt(i * 2 + 1, c);
      }
      this.rungs.instanceColor.needsUpdate = true;
    }

    setHighlight(gi) { this.hl = gi; }

    update(t) {
      this.group.rotation.y = t * 0.35;
      for (let k = 0; k < 3; k++) {
        const h = this.halos[k];
        const on = this.hl >= 0;
        h.visible = on;
        if (on) {
          h.position.copy(this.mids[this.hl * 3 + k]);
          h.scale.setScalar(1 + 0.25 * Math.sin(t * 6 + k));
        }
      }
    }

    render(renderer, x, y, w, h) {
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      renderer.setScissorTest(true);
      renderer.clearDepth();
      renderer.render(this.scene, this.camera);
      renderer.setScissorTest(false);
    }
  }

  DNAF.Helix = Helix;
})();
