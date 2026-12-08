// Sprout Bot — 3D renderer (three.js). Drag to rotate the garden, pinch to zoom.
// Same interface as the 2D renderer in render.js, which stays as a fallback
// for phones without WebGL.
import * as THREE from '../vendor/three/three.min.js';

const STEP = 0.5;      // world height of one terrain step
const BASE = 0.35;     // soil below height 0
const GAP = 0.96;      // tile size, leaving thin seams between tiles
const TOPS = [0x8fcf6b, 0x9fd677, 0xafdc84, 0xbfe391, 0xcfe99e, 0xdcefb0];
const PX_PER_STEP = 18; // the animation code gives hop height in 2D pixels

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85 }, opts));

class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

    this.scene.add(new THREE.HemisphereLight(0xf4fff0, 0x7a5a3a, 1.9));
    this.sun = new THREE.DirectionalLight(0xfff6e0, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.controls = new THREE.OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.12, enablePan: false,
      minPolarAngle: 0.2, maxPolarAngle: 1.38, rotateSpeed: 0.8,
    });
    this.userMoved = false;
    this.controls.addEventListener('start', () => { this.userMoved = true; });

    this.mats = {
      soil: mat(0xa07a52), soilDark: mat(0x8a5f3a), soilWet: mat(0x6e4b2e),
      stem: mat(0x3f8a35), leaf: mat(0x5cb84a), petal: mat(0xff8fb1), centre: mat(0xffd34d),
    };
    this.fogMat = new THREE.MeshStandardMaterial({ color: 0xe6ece4, roughness: 1, transparent: true, opacity: 0.92 });
    this.field = new THREE.Group();
    this.scene.add(this.field);
    this.bot = this.makeBot();
    this.bot.root.scale.setScalar(1.35);
    this.scene.add(this.bot.root);
    this.level = null;
  }

  // ---------- garden ----------
  setLevel(level) {
    this.level = level;
    this.field.clear();
    this.plants = new Map();
    this.tiles = new Map();
    let maxH = 0;
    const fogGeo = new THREE.BoxGeometry(1.0, 0.32, 1.0);
    const dirtGeo = new THREE.BoxGeometry(GAP, 1, GAP);
    const grassGeo = new THREE.BoxGeometry(GAP, 0.1, GAP);
    const grassMats = TOPS.map(c => mat(c));

    level.heights.forEach((row, y) => row.forEach((h, x) => {
      if (h === null) return;
      maxH = Math.max(maxH, h);
      const top = h * STEP;
      const dirtH = top - 0.1 + BASE;
      const dirt = new THREE.Mesh(dirtGeo, this.mats.soil);
      dirt.scale.y = dirtH;
      dirt.position.set(x, -BASE + dirtH / 2, y);
      const grass = new THREE.Mesh(grassGeo, grassMats[Math.min(h, TOPS.length - 1)]);
      grass.position.set(x, top - 0.05, y);
      for (const m of [dirt, grass]) { m.castShadow = true; m.receiveShadow = true; this.field.add(m); }
      // fog cloud shown over tiles the bot has not sensed yet (Explorer)
      const fog = new THREE.Mesh(fogGeo, this.fogMat);
      fog.position.set(x, 0.0, y);
      fog.visible = false;
      this.field.add(fog);
      this.tiles.set(x + ',' + y, { meshes: [dirt, grass], fog, wasHidden: null });
    }));

    for (const s of level.seeds) {
      const plant = this.makePlant();
      plant.root.position.set(s.x, level.heights[s.y][s.x] * STEP, s.y);
      plant.root.scale.setScalar(1.3);
      this.field.add(plant.root);
      this.plants.set(s.x + ',' + s.y, plant);
    }

    // camera framing
    const cx = (level.width - 1) / 2, cz = (level.depth - 1) / 2;
    this.target = new THREE.Vector3(cx, maxH * STEP * 0.4, cz);
    this.radius = Math.hypot(level.width, level.depth) / 2 + 0.4 + maxH * STEP * 0.3;
    this.controls.target.copy(this.target);
    this.controls.minDistance = this.radius * 1.2;
    this.controls.maxDistance = this.radius * 6;

    // the sun follows the garden so its shadows always fit
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -this.radius - 1; sc.right = sc.top = this.radius + 1;
    sc.near = 0.5; sc.far = 40; sc.updateProjectionMatrix();
    this.sun.target.position.copy(this.target);
    this.sun.position.copy(this.target).add(new THREE.Vector3(-4, 10, 5));

    this.resetView();
  }

  resetView() {
    if (!this.level) return;
    this.userMoved = false;
    // same corner view as the original flat version: looking from the south-east
    const polar = 0.95, azimuth = Math.PI / 4;
    this.viewDir = new THREE.Vector3(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar),
      Math.sin(polar) * Math.cos(azimuth));
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.level && !this.userMoved) {
      const vfov = THREE.MathUtils.degToRad(this.camera.fov);
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
      // the corner view hides the far corners' bounding sphere slack, so frame a bit tighter
      const dist = this.radius / Math.sin(Math.min(vfov, hfov) / 2) * 0.86;
      this.camera.position.copy(this.target).addScaledVector(this.viewDir, dist);
      this.controls.update();
    }
  }

  makePlant() {
    const m = this.mats, root = new THREE.Group();
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.04, 20), m.soilDark);
    soil.position.y = 0.02; soil.receiveShadow = true;
    root.add(soil);

    const sprout = new THREE.Group();
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.2, 6), m.stem);
    s1.position.y = 0.12; sprout.add(s1);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6), m.leaf);
      leaf.scale.set(1, 0.35, 0.55); leaf.position.set(side * 0.06, 0.22, 0); leaf.rotation.z = side * 0.4;
      sprout.add(leaf);
    }
    sprout.traverse(o => { o.castShadow = true; });
    root.add(sprout);

    const flower = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.45, 6), m.stem);
    stem.position.y = 0.24; flower.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 6), m.leaf);
    leaf.scale.set(1, 0.3, 0.5); leaf.position.set(-0.07, 0.16, 0); leaf.rotation.z = 0.5; flower.add(leaf);
    const head = new THREE.Group(); head.position.y = 0.48; flower.add(head);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), m.petal);
      p.scale.set(1, 0.45, 0.75); p.position.set(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08); p.rotation.y = -a;
      head.add(p);
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), m.centre);
    c.position.y = 0.02; head.add(c);
    head.rotation.x = 0.35;
    flower.traverse(o => { o.castShadow = true; });
    root.add(flower);
    return { root, soil, sprout, flower, head, bloomT: 0 };
  }

  // ---------- the bot (faces -z, i.e. north, before rotation) ----------
  makeBot() {
    const root = new THREE.Group();   // position + heading
    const body = new THREE.Group();   // hop squash
    root.add(body);
    const teal = mat(0x4fb3a2, { roughness: 0.5 }), tealDark = mat(0x2f7f72, { roughness: 0.6 });
    const orange = mat(0xe07b39, { roughness: 0.5 }), tyre = mat(0x3b4a52);
    const white = mat(0xfffdf6, { roughness: 0.4 }), ink = mat(0x23342a, { roughness: 0.3 });

    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), tyre);
      w.rotation.z = Math.PI / 2; w.position.set(side * 0.19, 0.1, 0);
      body.add(w);
    }
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.42, 28), teal);
    pot.position.y = 0.37; body.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.04, 10, 28), tealDark);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.58; body.add(rim);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 24), mat(0x5cbcad));
    lid.position.y = 0.575; body.add(lid);

    const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), white);
    face.scale.set(1.15, 0.8, 0.4); face.position.set(0, 0.4, -0.2); body.add(face);
    const eyes = [];
    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), ink);
      e.scale.set(1, 1.3, 0.6); e.position.set(side * 0.06, 0.41, -0.255);
      body.add(e); eyes.push(e);
    }
    const spout = new THREE.Group();
    spout.position.set(0.13, 0.3, -0.18); spout.rotation.x = -1.05; body.add(spout);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.32, 10), orange);
    tube.position.y = 0.16; spout.add(tube);
    const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), mat(0xc96526));
    nozzle.position.y = 0.33; spout.add(nozzle);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), this.mats.stem);
    antenna.position.y = 0.68; body.add(antenna);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), this.mats.leaf);
    leaf.scale.set(1, 0.3, 0.5); leaf.position.set(0.07, 0.79, 0); leaf.rotation.z = 0.4;
    body.add(leaf);
    body.traverse(o => { if (o.isMesh) o.castShadow = true; });

    // water drops, in the bot's frame
    const dropMat = mat(0x46aae6, { roughness: 0.2, transparent: true, opacity: 0.9 });
    const drops = [];
    for (let i = 0; i < 6; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), dropMat);
      d.scale.y = 1.5; d.visible = false; root.add(d); drops.push(d);
    }

    // "?" bubble when a command does nothing
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fffdf6'; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#23342a'; g.font = 'bold 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', 32, 34);
    const puzzled = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
    puzzled.scale.set(0.3, 0.3, 1); puzzled.position.set(0.25, 1.0, 0); puzzled.visible = false;
    root.add(puzzled);

    return { root, body, eyes, leaf, drops, puzzled };
  }

  /** bot: {x, y, h, angle (0 = north), lift (2D px), squash, splash, puzzled}; bloomed: Set of "x,y" */
  draw(b, bloomed, time, revealed) {
    if (!this.level) return;
    const bot = this.bot;
    const lift = (b.lift || 0) / PX_PER_STEP * STEP;
    const bob = Math.sin(time / 300) * 0.012;
    bot.root.position.set(b.x, b.h * STEP + lift, b.y);
    bot.root.rotation.y = -b.angle;
    bot.body.position.y = bob;
    const s = b.squash || 0;
    bot.body.scale.set(1 + s, 1 - s, 1 + s);
    const blink = (time % 2600) < 120 ? 0.25 : 1;
    for (const e of bot.eyes) e.scale.y = 1.3 * blink;
    bot.leaf.rotation.x = Math.sin(time / 400) * 0.2;

    const sp = b.splash || 0;
    bot.drops.forEach((d, i) => {
      d.visible = sp > 0;
      if (!d.visible) return;
      const t = 1 - sp;
      d.position.set(0.13 + ((i % 3) - 1) * 0.04, 0.45 - t * 0.45 + (i % 2) * 0.05, -0.5 - t * 0.12 - (i % 2) * 0.03);
    });
    bot.puzzled.visible = (b.puzzled || 0) > 0.05;
    bot.puzzled.material.opacity = Math.min(1, b.puzzled || 0);

    for (const [k, t] of this.tiles) {
      const hidden = !!revealed && !revealed.has(k);
      if (hidden === t.wasHidden) continue;
      t.wasHidden = hidden;
      for (const m of t.meshes) m.visible = !hidden;
      t.fog.visible = hidden;
      t.fog.position.y = 0.16 + ((t.fog.position.x * 7 + t.fog.position.z * 3) % 3) * 0.03;
    }

    for (const [k, p] of this.plants) {
      p.root.visible = !revealed || revealed.has(k);
      const on = bloomed.has(k);
      p.bloomT += ((on ? 1 : 0) - p.bloomT) * 0.25;   // grow the flower in smoothly
      p.flower.visible = p.bloomT > 0.02;
      p.flower.scale.setScalar(Math.max(0.001, p.bloomT));
      p.sprout.visible = p.bloomT < 0.6;
      p.soil.material = on ? this.mats.soilWet : this.mats.soilDark;
      const sway = Math.sin(time / 550 + p.root.position.x * 1.7 + p.root.position.z);
      p.sprout.rotation.z = sway * 0.08;
      p.head.rotation.y = time / 3000;
      p.flower.rotation.z = sway * 0.05;
    }

    this.controls.update();
    this.gl.render(this.scene, this.camera);
  }
}

if (webglAvailable()) {
  window.Renderer = Renderer3D;
  window.Renderer3DActive = true;
}
