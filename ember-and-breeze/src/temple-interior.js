import * as THREE from 'three';
import { TEMPLE_CANDLES, TEMPLE_EXIT, TEMPLE_TABLE } from './puzzle.mjs';
import { isMobileDevice } from './mobile.js';
import { loadGLB } from './asset-cache.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// High-resolution luminous Gothic stained-glass Rose Window texture matching art/temple.jpeg
function createRoseWindowTexture() {
  if (typeof document === 'undefined') return null;
  const size = isMobileDevice() ? 512 : 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.47;

  ctx.fillStyle = '#181e24';
  ctx.fillRect(0, 0, size, size);

  // Soft twilight celestial backlight behind leaded cathedral glass
  const bg = ctx.createRadialGradient(cx, cy, R * 0.04, cx, cy, R);
  bg.addColorStop(0, '#ffe8a8');
  bg.addColorStop(0.26, '#c89254');
  bg.addColorStop(0.58, '#466a8a');
  bg.addColorStop(0.84, '#443e72');
  bg.addColorStop(1, '#1d2438');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  const jewelPalette = [
    '#d99b42', '#3d968a', '#7c56a8', '#c86e56', '#3d74b8', '#52985e', '#cfa84a', '#9c5286',
  ];

  // Outer 16-petal stained-glass lancet ring with leaded mosaic facets
  const outerPetals = 16;
  for (let i = 0; i < outerPetals; i++) {
    const a0 = (i / outerPetals) * Math.PI * 2;
    const a1 = ((i + 1) / outerPetals) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * R * 0.56, cy + Math.sin(a0) * R * 0.56);
    ctx.arc(cx, cy, R * 0.94, a0 + 0.03, a1 - 0.03);
    ctx.lineTo(cx + Math.cos(a1) * R * 0.56, cy + Math.sin(a1) * R * 0.56);
    ctx.closePath();
    ctx.fillStyle = jewelPalette[i % jewelPalette.length];
    ctx.globalAlpha = 0.82;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#1b1f24';
    ctx.stroke();

    // Inner cross-mullion spoke inside each outer petal for authentic cathedral leaded glass
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(am) * R * 0.56, cy + Math.sin(am) * R * 0.56);
    ctx.lineTo(cx + Math.cos(am) * R * 0.74, cy + Math.sin(am) * R * 0.74);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#1c2026';
    ctx.stroke();

    // Jewel trefoil rosette near outer tip
    ctx.beginPath();
    ctx.arc(cx + Math.cos(am) * R * 0.81, cy + Math.sin(am) * R * 0.81, R * 0.068, 0, Math.PI * 2);
    ctx.fillStyle = jewelPalette[(i + 3) % jewelPalette.length];
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#1b1f24';
    ctx.stroke();
    ctx.restore();
  }

  // Middle 12-petal stained-glass ring
  const midPetals = 12;
  for (let i = 0; i < midPetals; i++) {
    const a0 = (i / midPetals) * Math.PI * 2;
    const a1 = ((i + 1) / midPetals) * Math.PI * 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * R * 0.22, cy + Math.sin(a0) * R * 0.22);
    ctx.arc(cx, cy, R * 0.56, a0 + 0.04, a1 - 0.04);
    ctx.lineTo(cx + Math.cos(a1) * R * 0.22, cy + Math.sin(a1) * R * 0.22);
    ctx.closePath();
    ctx.fillStyle = jewelPalette[(i + 2) % jewelPalette.length];
    ctx.globalAlpha = 0.86;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#1b1f24';
    ctx.stroke();
    ctx.restore();
  }

  // Concentric stone tracery rings & central golden sun/beacon starburst
  for (const frac of [0.22, 0.39, 0.56, 0.74, 0.94, 0.99]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * frac, 0, Math.PI * 2);
    ctx.lineWidth = frac > 0.95 ? 28 : frac === 0.39 || frac === 0.74 ? 7 : 16;
    ctx.strokeStyle = '#1e2328';
    ctx.stroke();
  }
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 0.21);
  core.addColorStop(0, '#fff7d4');
  core.addColorStop(0.55, '#e8b358');
  core.addColorStop(1, '#9c622e');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.21, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tall pointed Gothic lancet stained-glass window texture (emerald-cool left aisle vs amber-gold right aisle)
function createLancetWindowTexture(warm = false) {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1b2026';
  ctx.fillRect(0, 0, w, h);

  // Pointed gothic lancet clip mask
  const drawArch = (inset = 16) => {
    ctx.beginPath();
    ctx.moveTo(inset, h - inset);
    ctx.lineTo(inset, h * 0.34);
    ctx.quadraticCurveTo(inset, inset * 1.4, w / 2, inset);
    ctx.quadraticCurveTo(w - inset, inset * 1.4, w - inset, h * 0.34);
    ctx.lineTo(w - inset, h - inset);
    ctx.closePath();
  };

  ctx.save();
  drawArch(18);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (warm) {
    grad.addColorStop(0, '#c98e3e');
    grad.addColorStop(0.45, '#e8b658');
    grad.addColorStop(0.8, '#bd6a38');
    grad.addColorStop(1, '#6f3e4e');
  } else {
    grad.addColorStop(0, '#367c9e');
    grad.addColorStop(0.42, '#4ea876');
    grad.addColorStop(0.75, '#2e7e72');
    grad.addColorStop(1, '#31497e');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Jewel-toned leaded mosaic cells
  const cells = warm
    ? ['#dfaa4e', '#c87e3c', '#b85a46', '#944a78', '#f2cf78', '#5e889c']
    : ['#46a076', '#32829c', '#7ca854', '#4e60a6', '#d6b252', '#2c7672'];
  const rand = rng(warm ? 991 : 447);
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 5; col++) {
      ctx.fillStyle = cells[Math.floor(rand() * cells.length)];
      ctx.globalAlpha = 0.56 + rand() * 0.30;
      ctx.fillRect(col * (w / 5) + 4, row * (h / 14) + 4, w / 5 - 8, h / 14 - 8);
    }
  }
  ctx.globalAlpha = 1;

  // Stylized glowing lantern motif in the middle pane (echoing art/temple.jpeg!)
  const lcx = w * 0.5;
  const lcy = h * 0.52;
  const lg = ctx.createRadialGradient(lcx, lcy, 8, lcx, lcy, 150);
  lg.addColorStop(0, 'rgba(255, 240, 175, 0.92)');
  lg.addColorStop(0.45, warm ? 'rgba(245, 175, 78, 0.52)' : 'rgba(120, 215, 165, 0.45)');
  lg.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(lcx, lcy, 150, 0, Math.PI * 2);
  ctx.fill();

  // Dark leaded diamond & stone mullions
  ctx.strokeStyle = '#1b1f24';
  ctx.lineWidth = 16;
  for (const x of [w * 0.34, w * 0.66]) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, h * 0.28);
    ctx.stroke();
  }
  for (let y = h * 0.36; y < h; y += 76) {
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Upper rosette tracery circle inside the pointed head
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.21, w * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer carved stone window frame
  drawArch(18);
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#262b30';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Weathered mossy cathedral flagstone floor texture + bump map matching art/temple.jpeg
function createCathedralFloorTextures() {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const size = 1024;
  const col = document.createElement('canvas');
  col.width = col.height = size;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = bump.height = size;
  const bctx = bump.getContext('2d');

  const rand = rng(63109);
  ctx.fillStyle = '#3c4539';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, size, size);

  // Hand-laid weathered stone flagstones with irregular seams
  const rows = 18;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rand() * 35;
    while (x < size) {
      const w = 48 + rand() * 64;
      const shade = 44 + Math.floor((rand() - 0.5) * 14);
      const hue = 46 + Math.floor((rand() - 0.5) * 18);
      const sat = 11 + Math.floor(rand() * 10);
      ctx.fillStyle = `hsl(${hue}, ${sat}%, ${shade}%)`;
      ctx.beginPath();
      ctx.roundRect(x + 3, r * rowH + 3, w - 6, rowH - 6, 5);
      ctx.fill();

      const bVal = 165 + Math.floor(rand() * 65);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.beginPath();
      bctx.roundRect(x + 4, r * rowH + 4, w - 8, rowH - 8, 5);
      bctx.fill();
      x += w;
    }
  }

  // Creeping green moss seams & weathered patina along aisles
  for (let i = 0; i < 380; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 8 + rand() * 34;
    const edgeBias = Math.abs(px / size - 0.5) * 2;
    const alpha = (0.14 + edgeBias * 0.24) * (0.6 + rand() * 0.6);
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, `rgba(62, 92, 50, ${alpha.toFixed(2)})`);
    g.addColorStop(1, 'rgba(62, 92, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.4, 3.2);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.4, 3.2);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

// Weathered carved ashlar stone wall texture + bump map
function createAshlarStoneTextures() {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const b = document.createElement('canvas');
  b.width = b.height = size;
  const bctx = b.getContext('2d');
  const rand = rng(22911);

  ctx.fillStyle = '#4c514a';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#383838';
  bctx.fillRect(0, 0, size, size);

  for (let row = 0; row < 12; row++) {
    const y = (row / 12) * size;
    const h = size / 12;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 9; col++) {
      const x = col * 64 + offset;
      const l = 48 + Math.floor((rand() - 0.5) * 14);
      ctx.fillStyle = `hsl(52, 10%, ${l}%)`;
      ctx.fillRect(x + 2, y + 2, 60, h - 4);
      const bv = 155 + Math.floor(rand() * 75);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 2, y + 2, 60, h - 4);
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 44;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(54, 78, 46, 0.22)');
    g.addColorStop(1, 'rgba(54, 78, 46, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  return { map, bumpMap };
}

// Soft vertical shaft gradient for diagonal volumetric light beams streaming through stained glass
function createGodRayTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255, 232, 175, 0.30)');
  g.addColorStop(0.5, 'rgba(255, 224, 156, 0.14)');
  g.addColorStop(1, 'rgba(255, 215, 130, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  // Soft horizontal edge feathering
  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createLinearGradient(0, 0, 128, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)');
  hg.addColorStop(0.28, 'rgba(0,0,0,1)');
  hg.addColorStop(0.72, 'rgba(0,0,0,1)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, 128, 256);

  return new THREE.CanvasTexture(c);
}

function makePointedArchCurve(span, springY, apexY, steps = 24) {
  const half = span * 0.5;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (t <= 0.5) {
      const u = t * 2;
      const x = THREE.MathUtils.lerp(-half, 0, u);
      const y = springY + (apexY - springY) * Math.sin(u * Math.PI * 0.5);
      pts.push(new THREE.Vector3(x, y, 0));
    } else {
      const u = (t - 0.5) * 2;
      const x = THREE.MathUtils.lerp(0, half, u);
      const y = apexY - (apexY - springY) * (1 - Math.cos(u * Math.PI * 0.5));
      pts.push(new THREE.Vector3(x, y, 0));
    }
  }
  return new THREE.CatmullRomCurve3(pts);
}

export class TempleInterior {
  constructor(scene, glowTexture, { lazy = false } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Soaring Ruined Gothic Temple Interior';
    this.group.visible = false;
    scene.add(this.group);

    this.glow = glowTexture;
    this.random = rng(88421);
    this.colliders = [];
    this.candelabras = [];
    this.dustOffsets = [];
    this.tableGlow = null;
    this.tableRing = null;
    this.allLit = false;

    this.stoneTex = createAshlarStoneTextures();
    this.stoneMat = new THREE.MeshStandardMaterial({
      color: 0x9b9f92,
      map: this.stoneTex.map,
      bumpMap: this.stoneTex.bumpMap,
      bumpScale: 0.22,
      roughness: 0.92,
    });
    this.darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x6e746a,
      map: this.stoneTex.map,
      bumpMap: this.stoneTex.bumpMap,
      bumpScale: 0.25,
      roughness: 0.94,
    });

    this.pillarSlots = [];
    this.fallbackPillars = new THREE.Group();
    this.group.add(this.fallbackPillars);

    this.fallbackTable = new THREE.Group();
    this.group.add(this.fallbackTable);

    this.buildLighting();
    this.buildArchitecture();
    this.buildWindows();
    this.buildBalustradesAndFoliage();
    this.buildCandelabras();
    this.buildSanctuaryTable();
    this.buildLightShaftsAndMotes();

    this._assetsPromise = null;
    this.assetsReady = lazy ? Promise.resolve(false) : this.ensureAssets({ track: true });
  }

  ensureAssets({ track = false } = {}) {
    if (!this._assetsPromise) this._assetsPromise = this.loadInteriorAssets({ track });
    return this._assetsPromise;
  }

  buildLighting() {
    // Rich twilight cathedral illumination: cool blue skylight from ruined vault + warm amber east window bounce
    this.hemi = new THREE.HemisphereLight(0x88a2ce, 0x303b2c, 1.35);
    this.group.add(this.hemi);

    // Warm golden diagonal light pouring from the right (east) amber stained-glass windows
    this.eastLight = new THREE.DirectionalLight(0xffcb82, 2.35);
    this.eastLight.position.set(16, 15, 2);
    this.group.add(this.eastLight);

    // Cool emerald-cyan stained-glass bounce from the left (west) windows
    this.westLight = new THREE.DirectionalLight(0x78c8b0, 1.1);
    this.westLight.position.set(-16, 12, -2);
    this.group.add(this.westLight);

    // Luminous violet-gold Rose Window backlight bathing the north sanctuary apse
    this.roseLight = new THREE.PointLight(0xd9c2ff, 18, 28, 1.5);
    this.roseLight.position.set(0, 10.5, -13.2);
    this.group.add(this.roseLight);

    // Soft moonlight shaft from the broken vaulted roof opening
    this.skyShaftLight = new THREE.PointLight(0xa8c6f2, 14, 26, 1.6);
    this.skyShaftLight.position.set(0, 15.5, -3.5);
    this.group.add(this.skyShaftLight);
  }

  buildArchitecture() {
    // 1. Weathered mossy cathedral flagstone floor (26u wide x 34u deep)
    const floorTex = createCathedralFloorTextures();
    const floorMat = floorTex.map
      ? new THREE.MeshStandardMaterial({
          map: floorTex.map,
          bumpMap: floorTex.bumpMap,
          bumpScale: 0.2,
          roughness: 0.9,
        })
      : new THREE.MeshStandardMaterial({ color: 0x5c6455, roughness: 0.92 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(25, 33, 24, 32), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // 2. Outer perimeter stone walls (North Apse, South Entrance Wall, West & East Aisle Walls)
    const wallH = 18.5;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(24.5, wallH, 1.2), this.stoneMat);
    northWall.position.set(0, wallH / 2, -16.0);
    northWall.receiveShadow = true;
    this.group.add(northWall);

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(24.5, wallH, 1.2), this.stoneMat);
    southWall.position.set(0, wallH / 2, 16.0);
    southWall.receiveShadow = true;
    this.group.add(southWall);

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, wallH, 33.0), this.stoneMat);
      sideWall.position.set(side * 12.0, wallH / 2, 0);
      sideWall.receiveShadow = true;
      this.group.add(sideWall);

      // Upper clerestory masonry walls above the nave arcades
      const clere = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 31.6), this.darkStoneMat);
      clere.position.set(side * 6.3, 14.2, 0);
      this.group.add(clere);
    }

    // 3. Pointed Gothic Nave Pillars (5 pairs at z = -12, -6, 0, +6, +12, x = ±6.2)
    const bayZs = [-12, -6, 0, 6, 12];
    const pillarRadius = 0.72;
    for (const z of bayZs) {
      for (const side of [-1, 1]) {
        const x = side * 6.2;
        this.pillarSlots.push({ x, y: 0, z, height: 11.4, fallen: false });
        this.colliders.push({ x, z, r: 0.92 });

        // Procedural fallback cylinder column (hidden once Meshy gothic-pillar.glb loads)
        const col = new THREE.Mesh(new THREE.CylinderGeometry(pillarRadius * 0.82, pillarRadius, 11.4, 12), this.stoneMat);
        col.position.set(x, 5.7, z);
        col.castShadow = true;
        col.receiveShadow = true;
        this.fallbackPillars.add(col);
      }

      // Soaring pointed transverse Gothic stone rib arch springing cleanly from atop the carved capitals
      const archCurve = makePointedArchCurve(12.4, 11.2, 18.2, 26);
      const archGeo = new THREE.TubeGeometry(archCurve, 28, 0.44, 8, false);
      const archMesh = new THREE.Mesh(archGeo, this.stoneMat);
      archMesh.position.z = z;
      this.group.add(archMesh);
    }

    // Pointed side-aisle arcade arches springing cleanly atop consecutive pillar capitals (no hanging overlap!)
    for (let i = 0; i < bayZs.length - 1; i++) {
      const z0 = bayZs[i];
      const z1 = bayZs[i + 1];
      const zm = (z0 + z1) * 0.5;
      for (const side of [-1, 1]) {
        const spanCurve = makePointedArchCurve(6.0, 11.1, 14.3, 18);
        const spanGeo = new THREE.TubeGeometry(spanCurve, 20, 0.36, 8, false);
        const spanMesh = new THREE.Mesh(spanGeo, this.stoneMat);
        spanMesh.rotation.y = Math.PI / 2;
        spanMesh.position.set(side * 6.2, 0, zm);
        this.group.add(spanMesh);

        // Outer aisle ceiling slabs
        const aisleRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.6, 6.2), this.darkStoneMat);
        aisleRoof.position.set(side * 9.0, 12.6, zm);
        this.group.add(aisleRoof);
      }

      // Diagonal vault ribs overhead — leave center-north bay (z = -6..0) partially ruined & open to starry twilight sky!
      const isBrokenBay = i === 1; // bay between z=-6 and z=0
      if (!isBrokenBay) {
        for (const diag of [-1, 1]) {
          const ribCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-6.1 * diag, 10.8, z0),
            new THREE.Vector3(0, 17.4, zm),
            new THREE.Vector3(6.1 * diag, 10.8, z1),
          ]);
          const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 20, 0.24, 6, false), this.darkStoneMat);
          this.group.add(rib);
        }
        // Stone vaulted roof ceiling panels on intact bays
        for (const side of [-1, 1]) {
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 6.2), this.darkStoneMat);
          panel.position.set(side * 3.1, 15.8, zm);
          panel.rotation.x = Math.PI / 2;
          panel.rotation.y = side * 0.42;
          panel.material.side = THREE.DoubleSide;
          this.group.add(panel);
        }
      } else {
        // Broken jagged stone roof rim framing the open twilight sky hole (matching art/temple.jpeg!)
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          const rx = Math.cos(a) * (4.2 + (k % 3) * 0.65);
          const rz = zm + Math.sin(a) * (2.6 + (k % 2) * 0.55);
          const jag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 + (k % 3) * 0.22, 0), this.darkStoneMat);
          jag.position.set(rx, 16.4 - Math.abs(rx) * 0.22, rz);
          jag.scale.set(1.2, 0.55, 1.0);
          this.group.add(jag);
        }
      }
    }

    // Starry twilight sky patch visible right above the broken vaulted ceiling!
    const skyPatch = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.MeshBasicMaterial({ color: 0x202b52, fog: false })
    );
    skyPatch.position.set(0, 22.5, -3);
    skyPatch.rotation.x = Math.PI / 2;
    this.group.add(skyPatch);

    // 4. Dramatic Fallen Broken Gothic Column on the right nave floor (signature detail from art/temple.jpeg!)
    this.pillarSlots.push({ x: 3.45, y: 0.56, z: 2.4, height: 3.6, fallen: true });
    this.colliders.push({ x: 3.45, z: 2.4, r: 1.55 });
    const fallenFallback = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 3.2, 10), this.stoneMat);
    fallenFallback.position.set(3.45, 0.5, 2.4);
    fallenFallback.rotation.set(Math.PI / 2, 0.15, 0.85);
    this.fallbackPillars.add(fallenFallback);

    // 5. South Entrance Wooden Arched Exit Portal (returning to Willowmere at z = +15.3)
    const doorArch = new THREE.Group();
    doorArch.position.set(0, 0, 15.25);
    this.group.add(doorArch);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x453a2e, roughness: 0.88 });
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.6, 0.28), woodMat);
    doorLeaf.position.set(0, 2.3, 0);
    doorArch.add(doorLeaf);
    const doorCurve = makePointedArchCurve(3.8, 3.6, 5.8, 18);
    doorArch.add(new THREE.Mesh(new THREE.TubeGeometry(doorCurve, 20, 0.34, 8, false), this.stoneMat));
    // Warm twilight glow peeking around the south exit threshold so players always spot the exit cleanly
    const exitGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: 0xffd78c,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    exitGlow.position.set(0, 2.6, -0.35);
    exitGlow.scale.set(4.8, 5.2, 1);
    doorArch.add(exitGlow);

    // Far north sanctuary wooden apse door directly beneath the lower lancet windows (matching art/temple.jpeg!)
    const apseDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 0.25), woodMat);
    apseDoor.position.set(0, 1.9, -15.3);
    this.group.add(apseDoor);
    const apseDoorArch = makePointedArchCurve(3.2, 2.9, 4.7, 16);
    const apseArchMesh = new THREE.Mesh(new THREE.TubeGeometry(apseDoorArch, 18, 0.28, 7, false), this.stoneMat);
    apseArchMesh.position.z = -15.25;
    this.group.add(apseArchMesh);
  }

  buildWindows() {
    // 1. Colossal Glowing Stained-Glass Rose Window centered high on the north apse wall (art/temple.jpeg hero!)
    const roseTex = createRoseWindowTexture();
    const roseMat = new THREE.MeshBasicMaterial({
      map: roseTex,
      color: 0xd8d0e4,
      fog: false,
    });
    const roseMesh = new THREE.Mesh(new THREE.CircleGeometry(4.7, 48), roseMat);
    roseMesh.position.set(0, 10.6, -15.22);
    this.group.add(roseMesh);

    const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(4.82, 0.36, 10, 48), this.stoneMat);
    roseFrame.position.set(0, 10.6, -15.18);
    this.group.add(roseFrame);

    // 9 glowing stained-glass apse lancets directly beneath the Rose Window
    const coolLancetTex = createLancetWindowTexture(false);
    const warmLancetTex = createLancetWindowTexture(true);
    const coolGlassMat = new THREE.MeshBasicMaterial({ map: coolLancetTex, color: 0xc8dcd6, fog: false });
    const warmGlassMat = new THREE.MeshBasicMaterial({ map: warmLancetTex, color: 0xe6d2b0, fog: false });

    for (let i = -4; i <= 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.2), i % 2 === 0 ? warmGlassMat : coolGlassMat);
      m.position.set(i * 1.12, 4.95, -15.22);
      this.group.add(m);
    }

    // 2. Tall Gothic Side-Aisle Stained-Glass Windows (4 emerald-teal on left wall, 4 amber-gold on right wall!)
    for (const z of [-9, -3, 3, 9]) {
      const leftWin = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.8), coolGlassMat);
      leftWin.position.set(-11.32, 6.1, z);
      leftWin.rotation.y = Math.PI / 2;
      this.group.add(leftWin);

      const rightWin = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.8), warmGlassMat);
      rightWin.position.set(11.32, 6.1, z);
      rightWin.rotation.y = -Math.PI / 2;
      this.group.add(rightWin);
    }
  }

  buildBalustradesAndFoliage() {
    // Low carved Gothic stone balustrades lining both sides of the nave (matching art/temple.jpeg!)
    const railZs = [-9, -3, 3, 9];
    for (const side of [-1, 1]) {
      const x = side * 6.2;
      for (const zm of railZs) {
        // Leave one open passage on the south-west & north-east bays so players can stroll into the side aisles!
        if ((side === -1 && zm === 3) || (side === 1 && zm === -3)) continue;
        const railGroup = new THREE.Group();
        railGroup.position.set(x, 0, zm);
        this.group.add(railGroup);

        const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 4.6), this.stoneMat);
        base.position.y = 0.12;
        railGroup.add(base);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 4.7), this.stoneMat);
        cap.position.y = 1.24;
        railGroup.add(cap);

        for (let b = -1.85; b <= 1.85; b += 0.62) {
          const baluster = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.96, 8), this.stoneMat);
          baluster.position.set(0, 0.68, b);
          railGroup.add(baluster);
        }
        // Balustrade colliders
        this.colliders.push({ x, z: zm - 1.2, r: 0.72 }, { x, z: zm, r: 0.72 }, { x, z: zm + 1.2, r: 0.72 });
      }
    }

    // Delicate trailing ivy curtains hanging high from the ruined roof opening (Meshy pillars already have sculpted ivy!)
    const rand = this.random;
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x3f6137, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rand() * 0.2;
      const rad = 3.4 + rand() * 2.0;
      const len = 2.4 + rand() * 3.2;
      const vine = new THREE.Mesh(new THREE.PlaneGeometry(0.32, len, 1, 4), vineMat);
      vine.position.set(Math.cos(a) * rad, 16.0 - len * 0.5, -3.0 + Math.sin(a) * (rad * 0.65));
      vine.rotation.y = rand() * Math.PI;
      this.group.add(vine);
    }

    // Weathered mossy stone rubble chunks tucked naturally beside the fallen column and outer walls
    for (const [rx, rz, sx, sy, sz] of [
      [-4.6, 1.2, 0.72, 0.34, 0.58],
      [-5.1, 0.5, 0.48, 0.26, 0.48],
      [4.9, 1.1, 0.62, 0.30, 0.52],
      [-5.2, -8.5, 0.68, 0.34, 0.56],
      [5.1, -9.2, 0.56, 0.28, 0.48],
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), this.stoneMat);
      rock.position.set(rx, sy * 0.45, rz);
      rock.scale.set(sx, sy, sz);
      rock.rotation.set(rx, rz, 0.2);
      this.group.add(rock);
    }
  }

  buildCandelabras() {
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2f32, roughness: 0.58, metalness: 0.45 });
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xefe3c2, roughness: 0.85 });

    TEMPLE_CANDLES.forEach((spec, idx) => {
      const g = new THREE.Group();
      g.position.set(spec.x, 0, spec.z);
      this.group.add(g);
      this.colliders.push({ x: spec.x, z: spec.z, r: 0.55 });

      const fallback = new THREE.Group();
      g.add(fallback);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 2.35, 8), ironMat);
      stem.position.y = 1.18;
      fallback.add(stem);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.08), ironMat);
      bar.position.y = 2.25;
      fallback.add(bar);
      for (const cx of [-0.36, -0.18, 0, 0.18, 0.36]) {
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 7), waxMat);
        candle.position.set(cx, 2.42 + (cx === 0 ? 0.08 : 0), 0);
        fallback.add(candle);
      }

      // 5 live flickering flames + warm halo + warm PointLight when kindled!
      const flames = [];
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, fog: false });
      const offsets = [
        [-0.30, 2.54, 0],
        [-0.15, 2.58, 0.09],
        [0, 2.72, 0],
        [0.15, 2.58, -0.09],
        [0.30, 2.54, 0],
      ];
      for (const [fx, fy, fz] of offsets) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), flameMat);
        fl.scale.set(0.85, 1.85, 0.85);
        fl.position.set(fx, fy, fz);
        fl.visible = false;
        g.add(fl);
        flames.push(fl);
      }

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: spec.color,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.position.set(0, 2.62, 0);
      halo.scale.set(2.8, 2.8, 1);
      g.add(halo);

      const light = new THREE.PointLight(spec.color, 0, 12, 1.8);
      light.position.set(0, 2.75, 0);
      g.add(light);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.60, 36),
        new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);

      this.candelabras.push({ g, fallback, flames, halo, light, ring, lit: false, level: 0, idx });
    });
  }

  buildSanctuaryTable() {
    // Low circular stepped stone dais beneath the Rose Window holding the carved Ancient Sanctuary Table
    const dais = new THREE.Group();
    dais.position.set(TEMPLE_TABLE.x, 0, TEMPLE_TABLE.z);
    this.group.add(dais);
    this.daisGroup = dais;
    this.colliders.push({ x: TEMPLE_TABLE.x, z: TEMPLE_TABLE.z, r: 1.65 });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.75, 0.16, 36), this.stoneMat);
    step1.position.y = 0.08;
    step1.receiveShadow = true;
    dais.add(step1);

    // Fallback stone altar cylinder (hidden once Meshy sanctuary-table.glb loads)
    const fbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 1.15, 16), this.stoneMat);
    fbBase.position.set(TEMPLE_TABLE.x, 0.72, TEMPLE_TABLE.z);
    const fbTop = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.4, 0.2, 24), this.stoneMat);
    fbTop.position.set(TEMPLE_TABLE.x, 1.32, TEMPLE_TABLE.z);
    this.fallbackTable.add(fbBase, fbTop);

    // Subtle enchanted mountain-peak & constellation glimmer hovering faintly above the carved table
    this.tableRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 0.98, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffdf96,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.tableRing.rotation.x = -Math.PI / 2;
    this.tableRing.position.set(0, 1.62, 0);
    dais.add(this.tableRing);

    this.tableGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: 0xffd782,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.tableGlow.position.set(0, 1.95, 0);
    this.tableGlow.scale.set(2.4, 2.4, 1);
    dais.add(this.tableGlow);

    this.tableLight = new THREE.PointLight(0xffd78c, 2.5, 9, 1.8);
    this.tableLight.position.set(0, 2.3, 0);
    dais.add(this.tableLight);
  }

  buildLightShaftsAndMotes() {
    // Diagonal translucent sun/twilight god-rays streaming from the right golden lancet windows & open sky vault
    const rayTex = createGodRayTexture();
    const rayMatWarm = new THREE.MeshBasicMaterial({
      map: rayTex,
      color: 0xffd78a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const rayMatSky = new THREE.MeshBasicMaterial({
      map: rayTex,
      color: 0xbfd4ff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });

    for (const z of [-9, -3, 3, 9]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 15.0), rayMatWarm);
      beam.position.set(7.2, 5.8, z);
      beam.rotation.z = -0.52;
      beam.rotation.y = 0.22;
      this.group.add(beam);
    }

    // Soft central beam from the broken vault ceiling down toward the nave & Rose Window sanctuary
    const skyBeam = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 17.0), rayMatSky);
    skyBeam.position.set(-0.5, 8.6, -3.5);
    skyBeam.rotation.z = -0.22;
    this.group.add(skyBeam);

    // Floating sunlit dust motes drifting lazily through the vaulted nave
    const n = 180;
    const p = new Float32Array(n * 3);
    const rand = this.random;
    for (let i = 0; i < n; i++) {
      const x = (rand() - 0.5) * 18;
      const y = 0.6 + rand() * 13.5;
      const z = (rand() - 0.5) * 28;
      p[i * 3] = x;
      p[i * 3 + 1] = y;
      p[i * 3 + 2] = z;
      this.dustOffsets.push({ x, y, z, phase: rand() * 6.28 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dustMotes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffe8b0,
        size: 0.14,
        map: this.glow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.group.add(this.dustMotes);
  }

  async loadInteriorAssets({ track = true } = {}) {
    if (typeof window === 'undefined') return false;
    try {
      const [pillarGltf, candGltf, tableGltf] = await Promise.all([
        loadGLB('assets/temple/gothic-pillar.glb', { track }),
        loadGLB('assets/temple/candelabra.glb', { track }),
        loadGLB('assets/temple/sanctuary-table.glb', { track }),
      ]);

      const prep = root => {
        root.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) if (m) m.roughness = Math.max(m.roughness ?? 0.84, 0.8);
        });
      };

      // 1. Mount 10 soaring Meshy Gothic pillars + 1 dramatic fallen broken column
      for (const slot of this.pillarSlots) {
        const mesh = pillarGltf.scene.clone(true);
        prep(mesh);
        const wrap = new THREE.Group();
        wrap.position.set(slot.x, slot.y, slot.z);
        if (slot.fallen) {
          mesh.scale.set(slot.height * 1.1, slot.height, slot.height * 1.1);
          wrap.rotation.set(Math.PI / 2 - 0.04, 0.25, 0.92);
        } else {
          mesh.scale.set(slot.height * 0.74, slot.height, slot.height * 0.74);
        }
        wrap.add(mesh);
        this.group.add(wrap);
      }
      this.fallbackPillars.visible = false;

      // 2. Mount 4 wrought-iron Meshy standing candelabras
      for (const c of this.candelabras) {
        const mesh = candGltf.scene.clone(true);
        prep(mesh);
        mesh.scale.setScalar(2.68);
        c.g.add(mesh);
        c.fallback.visible = false;
      }

      // 3. Mount hero carved stone Sanctuary Table on the central dais beneath the Rose Window
      const tableMesh = tableGltf.scene.clone(true);
      prep(tableMesh);
      tableMesh.position.set(0, 0.14, 0);
      tableMesh.scale.setScalar(1.42);
      this.daisGroup.add(tableMesh);
      this.fallbackTable.visible = false;

      return true;
    } catch (err) {
      console.warn('Could not load Meshy temple interior assets; keeping stone placeholders.', err);
      return false;
    }
  }

  syncCandles(states) {
    this.allLit = states.every(Boolean);
    this.candelabras.forEach((c, i) => {
      c.lit = states[i] === true;
    });
  }

  collision(x, z) {
    if (x < -10.5 || x > 10.5 || z < -14.2 || z > 14.3) return true;
    return this.colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 0.25);
  }

  update(dt, time, motion = 1) {
    for (const c of this.candelabras) {
      c.level = THREE.MathUtils.lerp(c.level, c.lit ? 1 : 0, Math.min(1, dt * 4.5));
      c.halo.material.opacity = c.level * (0.68 + Math.sin(time * 4.3 + c.idx) * 0.08 * motion);
      c.light.intensity = c.level * (9.5 + Math.sin(time * 5.1 + c.idx * 1.7) * 0.9 * motion);
      c.ring.material.opacity = 0.14 + c.level * 0.26;
      c.flames.forEach((fl, k) => {
        fl.visible = c.level > 0.02;
        fl.scale.y = (1.6 + Math.sin(time * 7.2 + c.idx * 2 + k) * 0.28 * motion) * c.level;
      });
    }

    // Sanctuary table gently brightens when all 4 nave candelabras are kindled!
    const targetGlow = this.allLit ? 0.68 : 0.20;
    const targetRing = this.allLit ? 0.65 : 0.22;
    this.tableGlow.material.opacity = THREE.MathUtils.lerp(
      this.tableGlow.material.opacity,
      targetGlow + Math.sin(time * 1.5) * 0.06 * motion,
      Math.min(1, dt * 3)
    );
    this.tableRing.material.opacity = THREE.MathUtils.lerp(this.tableRing.material.opacity, targetRing, Math.min(1, dt * 3));
    this.tableRing.rotation.z = time * 0.08 * motion;
    this.tableLight.intensity = THREE.MathUtils.lerp(this.tableLight.intensity, this.allLit ? 6.5 : 2.2, Math.min(1, dt * 3));

    const pos = this.dustMotes.geometry.attributes.position;
    for (let i = 0; i < this.dustOffsets.length; i++) {
      const f = this.dustOffsets[i];
      pos.setXYZ(
        i,
        f.x + Math.sin(time * 0.18 + f.phase) * 0.7 * motion,
        f.y + Math.sin(time * 0.27 + f.phase) * 0.45 * motion,
        f.z + Math.cos(time * 0.15 + f.phase) * 0.7 * motion
      );
    }
    pos.needsUpdate = true;
  }
}
