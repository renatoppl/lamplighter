import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { findPath as navigate } from './navigation.mjs';
import { LAMPS, TEMPLE_PORTAL } from './puzzle.mjs';
import { Landscape } from './landscape.js';
import { OpeningFlight, openingPose, portraitPose } from './opening.mjs';
import { createCharacter, animateExpression } from './characters.js';
import { loadRiggedCast } from './rigged-characters.js';
import { createWater } from './water.js';
import { createVillageGroundTextures, createMossyStoneBump, loadVillageAssets } from './village-assets.js';
import { TempleInterior } from './temple-interior.js';
import { isMobileDevice } from './mobile.js';

const C = {
  ground: 0x526c48,
  grass: 0x667e47,
  moss: 0x455e3d,
  bark: 0x4b5140,
  wood: 0x5a5140,
  stone: 0x9b9c79,
  iron: 0x344e47,
  gold: 0xe0c18a,
  plaster: 0xc5bfa0,
  roof: 0x3e6258,
  leaf: 0x638566,
};
let seed = 8721;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function between(a, b) {
  return a + rand() * (b - a);
}
const matCache = new Map();
function mat(color, roughness = 1) {
  const key = color + ',' + roughness;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness }));
  return matCache.get(key);
}
function mesh(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof material === 'number' ? mat(material) : material);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function sphere(parent, x, y, z, sx, sy, sz, color, detail = 1) {
  const m = mesh(new THREE.IcosahedronGeometry(1, detail), color, parent, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}
function box(parent, x, y, z, w, h, d, color) {
  return mesh(new THREE.BoxGeometry(w, h, d), color, parent, x, y, z);
}
function cyl(parent, x, y, z, r1, r2, h, color, n = 10) {
  return mesh(new THREE.CylinderGeometry(r1, r2, h, n), color, parent, x, y, z);
}
function lineTube(parent, points, r, color) {
  const curve = new THREE.CatmullRomCurve3(points.map(v => new THREE.Vector3(...v)));
  return mesh(new THREE.TubeGeometry(curve, 20, r, 6, false), color, parent);
}
function beam(parent, a, b, r, color) {
  const v1 = new THREE.Vector3(...a),
    v2 = new THREE.Vector3(...b),
    m = cyl(parent, 0, 0, 0, r, r, v1.distanceTo(v2), color, 7);
  m.position.copy(v1).add(v2).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.sub(v1).normalize());
  return m;
}
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,215,1)');
  g.addColorStop(0.12, 'rgba(255,232,165,.65)');
  g.addColorStop(0.4, 'rgba(255,205,120,.16)');
  g.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.mobile = isMobileDevice();
    this.time = 0;
    this.started = false;
    this.reducedMotion = false;
    this.quality = this.mobile ? 'low' : 'high';
    this.location = 'village';
    this.lamps = [];
    this.colliders = [];
    this.particles = [];
    this.winds = [];
    this.waves = [];
    this.walking = 0;
    this.angle = 0;
    this.goalAngle = 0;
    this.gateOpen = 0;
    this.pipBrain = null;
    this.fireflyOffsets = [];
    this.leafClusters = [];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b2538);
    this.scene.fog = new THREE.FogExp2(0x243447, 0.018);
    this.opening = new OpeningFlight();
    this.valleyFog = new THREE.Color(0x27304f);
    this.villageFog = new THREE.Color(0x243447);
    this.templeFog = new THREE.Color(0x1a2232);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.mobile,
      powerPreference: this.mobile ? 'default' : 'high-performance',
    });
    this.renderer.setPixelRatio(this.mobile ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 1.6));
    this.renderer.shadowMap.enabled = !this.mobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(41, 1, 0.1, 1800);
    this.camera.position.set(24, 22, 34);
    this.look = new THREE.Vector3(0, 1, 0);
    this.camera.lookAt(this.look);

    this.composer = null;
    this.bloom = null;
    if (!this.mobile) this.ensureComposer();

    this.texture = glowTexture();

    // Dedicated exterior container so entering the Gothic Temple toggles exterior <-> interior seamlessly
    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = 'Willowmere & Scenic Valley Exterior';
    this.scene.add(this.exteriorGroup);

    this.exteriorLights = new THREE.Group();
    this.exteriorGroup.add(this.exteriorLights);
    this.exteriorLights.add(new THREE.HemisphereLight(0x96a8d4, 0x293b2f, 2.05));
    const sun = new THREE.DirectionalLight(0xffcfa0, 3.25);
    sun.position.set(-22, 27, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
    sun.shadow.normalBias = 0.06;
    sun.shadow.bias = -0.0002;
    sun.shadow.radius = 4;
    this.exteriorLights.add(sun, sun.target);
    this.sun = sun;
    const rim = new THREE.DirectionalLight(0x88b4dc, 1.55);
    rim.position.set(14, 16, -22);
    this.exteriorLights.add(rim);

    this.proceduralVillageGroup = new THREE.Group();
    this.proceduralVillageGroup.userData.noBatch = true;
    this.exteriorGroup.add(this.proceduralVillageGroup);
    this.cottageSpecs = [];
    this.villageTreeSpecs = [];
    this.bridgeAnchor = null;
    this.templeAnchor = { x: -21.2, z: -9.6, rotation: 0.68 };
    this.stoneBump = createMossyStoneBump();

    this.terrain();
    this.paths();
    this.water();
    this.village();
    this.shrine();
    this.forest();
    this.plants();
    this.details();
    this.batchScenery();

    this.landscape = new Landscape(this.exteriorGroup, this.texture);
    LAMPS.forEach((l, i) => this.createLamp(l, i));
    this.buildMechanics();
    this.makeFireflies();

    // Dedicated soaring Gothic Temple interior (Option A: seamless doorway fade)
    // Mobile defers loading temple interior GLBs until the player enters the temple.
    this.templeInterior = new TempleInterior(this.scene, this.texture, { lazy: this.mobile });

    // Companions stay at scene root so they travel seamlessly between Willowmere and the Temple interior
    this.hero = this.character(false);
    this.hero.position.set(0, 0, 11);
    this.hero.rotation.y = 0.3;
    this.scene.add(this.hero);
    this.pip = this.character(true);
    this.pip.position.set(-2, 0, 12);
    this.scene.add(this.pip);

    this.introCast = new THREE.Group();
    this.exteriorGroup.add(this.introCast);
    this.introHero = this.character(false);
    this.introHero.position.set(0.2, 0, 11);
    this.introHero.rotation.y = -0.84;
    this.introPip = this.character(true);
    this.introPip.position.set(1.75, 0, 11.25);
    this.introPip.rotation.y = -2.05;
    this.introCast.add(this.introHero, this.introPip);
    const portraitLight = new THREE.PointLight(0xffdca6, 4, 7, 2);
    portraitLight.position.set(0.75, 2.5, 12);
    this.introCast.add(portraitLight);

    this.heroLight = new THREE.PointLight(0xffdc92, 7, 7, 2);
    this.heroLight.position.set(0.4, 2.4, 0.3);
    this.hero.add(this.heroLight);

    this.charactersReady = loadRiggedCast(this);
    this.villageReady = loadVillageAssets(this);
    this.templeReady = this.templeInterior.assetsReady;

    this.resize();
    this.raycaster = new THREE.Raycaster();
    this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.applyOpeningPose();
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.21, 0.25, 40),
      new THREE.MeshBasicMaterial({ color: 0xe9d899, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.position.y = 0.08;
    this.scene.add(this.marker);
  }

  terrain() {
    const geo = new THREE.PlaneGeometry(110, 110, 70, 70);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        distance = Math.hypot(x, z);
      const isTemplePad = Math.hypot(x + 19, z + 7.5) < 9.5;
      p.setY(i, isTemplePad || (z < -16 && Math.abs(x) < 12) ? -0.12 : -0.14 + Math.sin(x * 0.27) * Math.cos(z * 0.3) * Math.max(0, distance - 12) * 0.022);
    }
    geo.computeVertexNormals();
    const groundTex = createVillageGroundTextures();
    const groundMat = groundTex.map
      ? new THREE.MeshStandardMaterial({ map: groundTex.map, bumpMap: groundTex.bumpMap, bumpScale: 0.24, roughness: 0.94 })
      : new THREE.MeshStandardMaterial({ color: C.ground, roughness: 1 });
    this.ground = mesh(geo, groundMat, this.exteriorGroup);
    this.ground.receiveShadow = true;
  }

  batchScenery() {
    const isNoBatch = o => {
      let cur = o;
      while (cur) {
        if (cur.userData?.noBatch) return true;
        cur = cur.parent;
      }
      return false;
    };
    this.exteriorGroup.updateMatrixWorld(true);
    const batches = new Map();
    this.exteriorGroup.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || isNoBatch(o) || o === this.gem || o === this.pool || o === this.portal || o.material.transparent || o.material.isShaderMaterial) return;
      const key = o.material.uuid + ',' + o.castShadow + ',' + o.receiveShadow;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(o);
    });
    for (const group of batches.values()) {
      if (group.length < 2) continue;
      const gs = group.map(o => {
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        if (!o.material.map) g.deleteAttribute('uv');
        g.deleteAttribute('color');
        return g;
      });
      const combined = mergeGeometries(gs);
      if (combined) {
        const m = new THREE.Mesh(combined, group[0].material);
        m.castShadow = group[0].castShadow;
        m.receiveShadow = group[0].receiveShadow;
        this.exteriorGroup.add(m);
        group.forEach(o => {
          o.removeFromParent();
          o.geometry.dispose();
        });
      }
      gs.forEach(g => g.dispose());
    }
  }

  paths() {
    const positions = [];
    for (let z = -17; z < 17; z += 0.96) {
      for (let x = -1.1; x <= 1.1; x += 0.88) positions.push([x + between(-0.18, 0.18), z + between(-0.22, 0.22), between(0.19, 0.3)]);
    }
    for (let i = 0; i < 120; i++) {
      const a = rand() * Math.PI * 2,
        r = between(5.8, 8.2);
      positions.push([Math.sin(a) * r, Math.cos(a) * r, between(0.19, 0.31)]);
    }
    for (let x = -17; x < 17; x += 0.92) {
      if (Math.abs(x - this.streamX(1.5)) < 2.8) continue;
      for (let j = 0; j < 2; j++) positions.push([x + between(-0.18, 0.18), 0.95 + j * 0.82, between(0.19, 0.3)]);
    }
    // Forecourt stones leading from west bridge end up to the Gothic Temple portal
    for (let t = 0; t <= 1; t += 0.12) {
      const px = THREE.MathUtils.lerp(-15.0, -16.1, t) - Math.sin(t * Math.PI) * 0.4;
      const pz = THREE.MathUtils.lerp(1.0, -5.2, t);
      for (const dx of [-0.65, 0.55]) positions.push([px + dx + between(-0.15, 0.15), pz + between(-0.15, 0.15), between(0.2, 0.32)]);
    }
    const g = new THREE.CylinderGeometry(1, 1.08, 0.1, 7),
      stones = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, bumpMap: this.stoneBump, bumpScale: 0.12, roughness: 0.95 }), positions.length),
      o = new THREE.Object3D();
    positions.forEach(([x, z, s], i) => {
      o.position.set(x, -0.044 + rand() * 0.014, z);
      o.rotation.set(0, rand() * 6.28, 0);
      o.scale.set(s, between(0.14, 0.26), s * between(0.7, 1.05));
      o.updateMatrix();
      stones.setMatrixAt(i, o.matrix);
      const c = new THREE.Color([0x7c7f68, 0x85846d, 0x6e7861, 0x8b8870][i % 4]);
      c.offsetHSL(0, 0, between(-0.06, 0.05));
      stones.setColorAt(i, c);
    });
    stones.receiveShadow = true;
    this.exteriorGroup.add(stones);
    const ring = mesh(
      new THREE.RingGeometry(8.62, 8.74, 100),
      new THREE.MeshStandardMaterial({ color: 0x62734e, roughness: 1, side: THREE.DoubleSide }),
      this.exteriorGroup,
      0,
      -0.025,
      0
    );
    ring.rotation.x = -Math.PI / 2;

    // Quiet golden threshold ring outside the Gothic Temple steps hinting it can be entered
    this.templePortalRing = mesh(
      new THREE.RingGeometry(0.92, 1.0, 44),
      new THREE.MeshBasicMaterial({ color: 0xffd78c, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
      this.exteriorGroup,
      TEMPLE_PORTAL.x,
      0.04,
      TEMPLE_PORTAL.z
    );
    this.templePortalRing.rotation.x = -Math.PI / 2;
  }

  streamX(z) {
    return -12.4 + Math.sin(z * 0.15) * 1.5;
  }

  water() {
    const verts = [],
      uv = [],
      indices = [];
    for (let i = 0; i <= 80; i++) {
      const z = -40 + i;
      const x = this.streamX(z);
      verts.push(x - 1.8, -0.07, z, x + 1.8, -0.07, z);
      uv.push(0, i / 8, 1, i / 8);
      if (i < 80) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.waterMat = createWater();
    mesh(geo, this.waterMat, this.exteriorGroup);

    const bankRockGeo = new THREE.DodecahedronGeometry(1, 0);
    const bankRockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, bumpMap: this.stoneBump, bumpScale: 0.12, roughness: 0.94 });
    const bankRocks = new THREE.InstancedMesh(bankRockGeo, bankRockMat, 130),
      bo = new THREE.Object3D();
    for (let i = 0; i < 130; i++) {
      const z = between(-30, 29),
        side = rand() > 0.5 ? 1 : -1;
      bo.position.set(this.streamX(z) + side * between(1.72, 2.15), -0.06, z);
      bo.rotation.set(rand() * 2, rand() * 6.28, rand() * 2);
      bo.scale.set(between(0.24, 0.62), between(0.12, 0.26), between(0.26, 0.58));
      bo.updateMatrix();
      bankRocks.setMatrixAt(i, bo.matrix);
      bankRocks.setColorAt(i, new THREE.Color([0x5a6d59, 0x6c7a67, 0x7f826b][i % 3]));
    }
    bankRocks.receiveShadow = true;
    this.exteriorGroup.add(bankRocks);

    this.bridgeAnchor = { x: this.streamX(1.5), z: 1.5 };
    const bridge = new THREE.Group();
    bridge.position.set(this.streamX(1.5), 0, 1.5);
    this.proceduralVillageGroup.add(bridge);
    for (let i = 0; i < 15; i++) {
      const x = -2.5 + i * 0.35;
      box(bridge, x, 0.22 + Math.sin((i / 14) * Math.PI) * 0.45, 0, 0.32, 0.15, 2.1, i % 3 ? 0x807257 : 0x958267).receiveShadow = true;
    }
    for (const z of [-1.03, 1.03]) {
      for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) cyl(bridge, x, 0.7 + Math.cos(x * 0.5) * 0.2, z, 0.065, 0.085, 1.3, C.wood);
      lineTube(bridge, [[-2.4, 1.15, z], [-1.2, 1.55, z], [0, 1.65, z], [1.2, 1.55, z], [2.4, 1.15, z]], 0.055, 0xa79671);
    }
  }

  cottage(x, z, scale, rotation, roofColor, variant = 'cozy') {
    this.cottageSpecs.push({ x, z, scale, rotation, variant });
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotation;
    g.scale.setScalar(scale);
    this.proceduralVillageGroup.add(g);
    this.colliders.push({ x, z, r: 2.4 * scale });
    box(g, 0, 0.3, 0, 4.3, 0.6, 3.7, 0x8b8c70).receiveShadow = true;
    const body = box(g, 0, 2.1, 0, 3.9, 3.5, 3.2, C.plaster);
    body.castShadow = true;
    body.receiveShadow = true;
    const roofGeo = new THREE.BufferGeometry();
    const v = [-2.5, 3.6, -2, 2.5, 3.6, -2, 0, 5.65, -2, -2.5, 3.6, 2, 2.5, 3.6, 2, 0, 5.65, 2];
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    roofGeo.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4]);
    roofGeo.computeVertexNormals();
    const roof = mesh(roofGeo, roofColor, g);
    roof.castShadow = true;
    for (let j = 0; j < 5; j++) {
      this.particles.push({
        type: 'smoke',
        origin: new THREE.Vector3(x + Math.cos(rotation) * scale * 1.1, 6 * scale, z - Math.sin(rotation) * scale * 1.1),
        phase: j / 5,
      });
    }
  }

  village() {
    this.cottage(-8.7, -13.7, 1.05, 0.38, 0x456b5c, 'tall');
    this.cottage(8.8, -13.4, 1.15, -0.42, 0x526e5a, 'cozy');
    this.cottage(16, -5.7, 1.12, -0.85, 0x425e55, 'tall');
    this.cottage(16.6, 7, 0.84, -1.1, 0x7a7660, 'cozy');
    // Moved west cottage south of the stone bridge so the Ruined Gothic Temple commands the northwest bank!
    this.cottage(-18.8, 7.6, 0.88, 0.95, 0x586e5d, 'cozy');

    // Ruined Gothic Temple exterior wall & stair colliders (keeps the player cleanly at the base of the stone steps!)
    this.colliders.push({ x: -21.2, z: -9.6, r: 4.5 }, { x: -23.4, z: -12.2, r: 3.5 }, { x: -17.6, z: -6.2, r: 1.75 });

    // Low stone garden wall and wooden fence
    for (let i = 0; i < 15; i++) {
      const x = 7 + i * 0.6,
        z = -9.3 + Math.sin(i * 0.15) * 0.4;
      const m = box(this.exteriorGroup, x, 0.38, z, 0.56, 0.68, 0.5, i % 2 ? 0x8b967a : 0x9b9f82);
      m.rotation.y = between(-0.06, 0.06);
      box(this.exteriorGroup, x, 0.77, z, 0.65, 0.13, 0.65, 0xadb095);
    }
    for (let i = 0; i < 7; i++) {
      const z = 5 + i * 0.85;
      box(this.exteriorGroup, 12.5, 0.7, z, 0.1, 1.4, 0.13, 0x8c8261);
      if (i < 6) {
        box(this.exteriorGroup, 12.5, 0.7, z + 0.4, 0.07, 0.1, 0.85, C.wood);
        box(this.exteriorGroup, 12.5, 1.1, z + 0.4, 0.07, 0.1, 0.85, C.wood);
      }
    }
  }

  tree(x, z, size = 1, willow = false, kind = 'oak') {
    this.villageTreeSpecs.push({ x, z, size, kind });
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(size);
    this.proceduralVillageGroup.add(g);
    if (Math.hypot(x, z) < 55) this.colliders.push({ x, z, r: 0.58 * size });
    const trunk = cyl(g, 0, 2.7, 0, 0.2, 0.5, 5.4, C.bark, 8);
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        r = between(1.1, 2.1),
        h = between(4.2, 6.3);
      beam(g, [0, 2.8, 0], [Math.cos(a) * r, h, Math.sin(a) * r], 0.14, C.bark);
      const leaf = sphere(
        g,
        Math.cos(a) * r,
        h + 0.3,
        Math.sin(a) * r,
        between(1.6, 2.1),
        between(0.9, 1.4),
        between(1.5, 2.2),
        [0x42664a, 0x4f714e, 0x5e7b56, 0x426858, 0x6a8059][i],
        2
      );
      leaf.castShadow = true;
      this.leafClusters.push({
        x: x + Math.cos(a) * r * size,
        y: (h + 0.3) * size,
        z: z + Math.sin(a) * r * size,
        sx: leaf.scale.x * size,
        sy: leaf.scale.y * size,
        sz: leaf.scale.z * size,
        color: leaf.material.color,
      });
    }
  }

  forest() {
    // Frame Willowmere cleanly (keeping the northwest Ruined Gothic Temple clearing at (-21.2, -9.6) completely open!)
    const trees = [
      [-23, 14, 1.0, true, 'pine'],
      [-16, -21, 1.35, false, 'pine'],
      [-9, -23, 1.15, true, 'pine'],
      [9, -24, 1.15, false, 'pine'],
      [14, -21, 1.45, false, 'pine'],
      [23, -12, 1.4, true, 'pine'],
      [24, 0, 1.3, false, 'pine'],
      [26, 11, 1.05, false, 'pine'],
      [-27, 2, 1.3, false, 'pine'],
      [-26, 21, 1.1, false, 'pine'],
      [28, 22, 0.9, false, 'pine'],
      [-29, -15, 1.4, false, 'pine'],
    ];
    trees.forEach(t => this.tree(...t));
    this.tree(-7, -19, 1.05, true, 'oak');
    this.tree(8, -19, 1.05, true, 'oak');

    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), this.leafClusters.length * 55),
      o = new THREE.Object3D();
    let index = 0;
    for (const c of this.leafClusters) {
      for (let j = 0; j < 55; j++) {
        const a = rand() * 6.28,
          yy = between(-0.85, 0.95),
          r = Math.sqrt(1 - yy * yy);
        o.position.set(c.x + Math.cos(a) * r * c.sx, c.y + yy * c.sy, c.z + Math.sin(a) * r * c.sz);
        o.rotation.set(rand() * 2, rand() * 6, rand());
        o.scale.set(between(0.16, 0.33), between(0.08, 0.17), between(0.2, 0.38));
        o.updateMatrix();
        leaves.setMatrixAt(index, o.matrix);
        const color = c.color.clone().offsetHSL(between(-0.015, 0.015), 0.02, between(-0.05, 0.12));
        leaves.setColorAt(index, color);
        index++;
      }
    }
    leaves.receiveShadow = true;
    this.proceduralVillageGroup.add(leaves);
  }

  plants() {
    const grassGeo = new THREE.BufferGeometry();
    grassGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.022, 0, 0, 0.022, 0, 0, 0.05, 0.21, 0, 0, 0, -0.022, 0, 0, 0.022, 0.04, 0.18, 0], 3));
    grassGeo.computeVertexNormals();
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 1 });
    const count = 10500,
      grass = new THREE.InstancedMesh(grassGeo, grassMat, count),
      o = new THREE.Object3D();
    let placed = 0;
    while (placed < count) {
      const x = between(-29, 29),
        z = between(-27, 27),
        r = Math.hypot(x, z);
      if (
        Math.abs(x) < 1.85 ||
        Math.abs(z - 1.4) < 1.45 ||
        (r > 5.4 && r < 8.6) ||
        Math.abs(x - this.streamX(z)) < 2.2 ||
        r < 4.5 ||
        Math.hypot(x + 20.5, z + 8.5) < 7.5 ||
        Math.hypot(x + 16.1, z + 5.2) < 3.2
      ) {
        continue;
      }
      o.position.set(x, -0.06, z);
      o.rotation.set(0, rand() * 6.28, 0);
      const s = between(0.55, 1.45);
      o.scale.set(s, s, s);
      o.updateMatrix();
      grass.setMatrixAt(placed, o.matrix);
      const col = new THREE.Color([0x536f44, 0x617c4c, 0x40603e, 0x6e8350][placed % 4]);
      grass.setColorAt(placed, col);
      placed++;
    }
    this.exteriorGroup.add(grass);

    const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.048, 0), mat(0xe5d3a3), 850);
    for (let i = 0; i < 850; i++) {
      const a = rand() * 6.28,
        r = between(8.7, 22),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      if (Math.abs(x) < 1.9 || Math.abs(z - 1.4) < 1.5 || Math.hypot(x + 20.5, z + 8.5) < 7.5) continue;
      o.position.set(x, between(0.14, 0.38), z);
      o.rotation.set(rand(), rand(), 0);
      o.scale.set(1, between(0.7, 1.4), 1);
      o.updateMatrix();
      flowers.setMatrixAt(i, o.matrix);
      flowers.setColorAt(i, new THREE.Color([0xeadca6, 0xc9badc, 0xd4abbc, 0xcbd5ad][i % 4]));
    }
    this.exteriorGroup.add(flowers);

    const shrubClusters = [];
    for (let i = 0; i < 58; i++) {
      const a = rand() * 6.28,
        r = between(9.5, 24),
        bx = Math.sin(a) * r,
        bz = Math.cos(a) * r;
      if (Math.abs(bx) < 2.4 || Math.abs(bz - 1.4) < 2.0 || Math.abs(bx - this.streamX(bz)) < 2.8) continue;
      if (Math.hypot(bx - 0.2, bz - 11) < 3.6 || Math.hypot(bx - 1.75, bz - 11.25) < 3.6 || (bz > 12 && bx > -2.5 && bx < 5.5)) continue;
      if (Math.hypot(bx + 20.5, bz + 8.5) < 8.5 || Math.hypot(bx + 16.0, bz + 2.5) < 4.5) continue;
      const tufts = 3 + Math.floor(rand() * 3);
      for (let t = 0; t < tufts; t++) {
        const ta = rand() * 6.28,
          tr = t === 0 ? 0 : between(0.22, 0.56);
        shrubClusters.push([bx + Math.cos(ta) * tr, between(0.16, 0.38), bz + Math.sin(ta) * tr, between(0.24, 0.54), between(0.2, 0.42), between(0.24, 0.52), t % 3]);
      }
    }
    const shrubMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), mat(0xffffff, 0.95), shrubClusters.length);
    shrubMesh.castShadow = true;
    shrubMesh.receiveShadow = true;
    shrubClusters.forEach(([x, y, z, sx, sy, sz, cIdx], i) => {
      o.position.set(x, y, z);
      o.rotation.set(rand() * 2, rand() * 6.28, rand() * 2);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      shrubMesh.setMatrixAt(i, o.matrix);
      const c = new THREE.Color([0x3b5b3c, 0x496843, 0x58724a][cIdx]);
      c.offsetHSL(between(-0.02, 0.02), 0, between(-0.04, 0.04));
      shrubMesh.setColorAt(i, c);
    });
    this.exteriorGroup.add(shrubMesh);

    for (let i = 0; i < 36; i++) {
      const a = rand() * 6.28,
        r = between(9, 20),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      if (Math.hypot(x + 20.5, z + 8.5) < 8) continue;
      cyl(this.exteriorGroup, x, 0.15, z, 0.025, 0.04, 0.3, 0xd3cba5, 6);
      mesh(new THREE.SphereGeometry(between(0.09, 0.2), 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), i % 3 ? 0xc3b391 : 0xd28e67, this.exteriorGroup, x, 0.27, z);
    }
  }

  shrine() {
    const g = new THREE.Group();
    this.exteriorGroup.add(g);
    this.colliders.push({ x: 0, z: 0, r: 1.85 });
    const fountainStone = c => new THREE.MeshStandardMaterial({ color: c, bumpMap: this.stoneBump, bumpScale: 0.12, roughness: 0.92 });
    cyl(g, 0, 0.05, 0, 2.15, 2.25, 0.25, fountainStone(0x848970), 40);
    cyl(g, 0, 0.27, 0, 1.9, 2, 0.25, fountainStone(0x727d65), 40);
    cyl(g, 0, 0.45, 0, 1.7, 1.85, 0.22, fountainStone(0x949378), 40);
    const rim = mesh(new THREE.TorusGeometry(1.65, 0.12, 8, 60), fountainStone(0x9d987c), g, 0, 0.62, 0);
    rim.rotation.x = Math.PI / 2;
    const water = mesh(
      new THREE.CircleGeometry(1.55, 60),
      new THREE.MeshStandardMaterial({ color: 0x4a9992, metalness: 0.55, roughness: 0.2, emissive: 0x368a7d, emissiveIntensity: 0.18 }),
      g,
      0,
      0.59,
      0
    );
    water.rotation.x = -Math.PI / 2;
    this.pool = water;
    cyl(g, 0, 0.9, 0, 0.3, 0.42, 0.65, fountainStone(0x898e75), 8);
    const bowl = mesh(new THREE.SphereGeometry(0.72, 20, 10, 0, 6.28, Math.PI / 2, Math.PI / 2), fountainStone(0x96947a), g, 0, 1.5, 0);
    bowl.rotation.x = Math.PI;
    const gem = mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: 0xffe2a7, emissive: 0xffcd70, emissiveIntensity: 1.05 }), g, 0, 1.85, 0);
    this.gem = gem;
    this.shrineLight = new THREE.PointLight(0xd1ecc6, 2.1, 7.5, 2);
    this.shrineLight.position.set(0, 2.45, 0);
    g.add(this.shrineLight);

    // Northern Willowmere gate threshold
    const gate = new THREE.Group();
    gate.position.set(0, 0, -16);
    this.exteriorGroup.add(gate);
    this.gate = gate;
    for (let side of [-1, 1]) {
      for (let k = 0; k < 7; k++) box(gate, side * 2.3, k * 0.55 + 0.25, 0, 0.75, 0.51, 0.85, fountainStone(k % 2 ? 0x848f77 : 0x6d7f6a)).rotation.y = between(-0.04, 0.04);
      sphere(gate, side * 2.3, 4, 0, 0.56, 0.65, 0.6, 0x5f7952);
    }
    const curve = new THREE.EllipseCurve(0, 3.6, 2.3, 2.1, 0, Math.PI, false, 0);
    const pts = curve.getPoints(30).map(p => new THREE.Vector3(p.x, p.y, 0));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.35, 8, false), fountainStone(0x788a6f), gate);
    for (let i = 0; i < 26; i++) {
      const a = (i / 25) * Math.PI;
      sphere(gate, Math.cos(a) * 2.35, 3.7 + Math.sin(a) * 2.15, 0.16, 0.36, 0.26, 0.36, i % 2 ? 0x5d7747 : 0x738c56);
    }
    this.portal = mesh(
      new THREE.PlaneGeometry(3.8, 4.8),
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 }, amount: { value: 0.12 } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 vUv;uniform float time;uniform float amount;void main(){float d=length((vUv-.5)*vec2(1.1,.85));float edge=smoothstep(.55,.15,d);float s=sin(vUv.y*25.-time+sin(vUv.x*12.+time)*.5)*.1;gl_FragColor=vec4(.65+s,.84+s,.62+s,edge*amount);}',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      gate,
      0,
      2.4,
      0.15
    );
    this.gateLight = new THREE.PointLight(0xe2f7b7, 0, 15);
    this.gateLight.position.set(0, 3, 0);
    gate.add(this.gateLight);
    for (let side of [-1, 1]) this.colliders.push({ x: side * 2.3, z: -16, r: 0.65 });
  }

  details() {
    const stringPoints = [[-10, 5, -10], [-5, 4.4, -10], [0, 4, -10], [5, 4.4, -10], [10, 5, -10]];
    lineTube(this.exteriorGroup, stringPoints, 0.018, 0x4c5845);
    for (let i = 0; i < 17; i++) {
      const x = -9.6 + i * 1.2,
        y = 4 + Math.pow(x / 10, 2);
      const b = mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd98e }), this.exteriorGroup, x, y - 0.12, -10);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, color: 0xffca7c, transparent: true, opacity: 0.5, depthWrite: false }));
      s.scale.setScalar(0.9);
      s.position.copy(b.position);
      this.exteriorGroup.add(s);
    }
    const bench = new THREE.Group();
    bench.position.set(9.5, 0, 2);
    bench.rotation.y = -0.8;
    this.exteriorGroup.add(bench);
    for (let j = 0; j < 3; j++) box(bench, 0, 0.65, (j - 1) * 0.18, 1.9, 0.12, 0.15, 0x8a7a5b);
    for (let x of [-0.7, 0.7]) {
      box(bench, x, 0.35, 0, 0.12, 0.7, 0.48, C.iron);
      box(bench, x, 1, -0.35, 0.1, 1.1, 0.1, C.iron);
    }
    for (let y of [1, 1.25]) box(bench, 0, y, -0.35, 1.9, 0.15, 0.1, 0x8a7a5b);
    for (let i = 0; i < 8; i++) {
      const x = between(11, 13),
        z = between(-7, -5);
      cyl(this.exteriorGroup, x, 0.22, z, 0.27, 0.17, 0.45, 0xb38b64);
      sphere(this.exteriorGroup, x, 0.5, z, 0.3, 0.25, 0.3, 0x809357);
    }
    const sign = new THREE.Group();
    sign.position.set(4.5, 0, 7.8);
    sign.rotation.y = -0.35;
    this.exteriorGroup.add(sign);
    cyl(sign, 0, 0.85, 0, 0.07, 0.1, 1.7, C.wood);
    box(sign, 0, 1.52, 0, 1.2, 0.48, 0.12, 0x736d50);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 100;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d9cf9d';
    ctx.font = '28px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText('Willowmere', 128, 62);
    mesh(new THREE.PlaneGeometry(1.1, 0.43), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }), sign, 0, 1.52, 0.065);

    const apronMat = new THREE.MeshStandardMaterial({ color: 0x7d846c, bumpMap: this.stoneBump, bumpScale: 0.12, roughness: 0.94 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.28,
        xx = Math.sin(a) * 3.1,
        zz = Math.cos(a) * 3.1;
      const stone = mesh(new THREE.DodecahedronGeometry(1, 0), apronMat, this.exteriorGroup, xx, 0.1, zz);
      stone.scale.set(0.34, 0.16, 0.28);
      stone.rotation.set(between(-0.2, 0.2), rand() * 6, between(-0.2, 0.2));
    }
  }

  buildMechanics() {
    // Three remembered Willowmere village spark circuits leading to the northern arch sockets
    const routes = [
      [[-4.5, 0.12, 6], [-8, 0.12, 5], [-9, 0.12, -8], [-3, 0.12, -12], [-0.85, 0.12, -16]],
      [[0, 0.12, -7.5], [-1, 0.12, -10], [0, 0.12, -16]],
      [[6.5, 0.12, -3], [7.7, 0.12, -7], [3, 0.12, -12], [0.85, 0.12, -16]],
    ];
    this.circuits = routes.map((points, i) => {
      const material = new THREE.MeshBasicMaterial({ color: 0x657b65 });
      lineTube(this.exteriorGroup, points, 0.045, material);
      const socket = mesh(
        new THREE.SphereGeometry(0.22, 14, 10),
        new THREE.MeshStandardMaterial({ color: 0x7e9277, emissive: LAMPS[i].color, emissiveIntensity: 0 }),
        this.exteriorGroup,
        (i - 1) * 0.85,
        4.5,
        -15.7
      );
      return { material, socket, curve: new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), charged: false };
    });
    this.sparkTravels = [];
    this.gateDoors = [];
    for (const side of [-1, 1]) {
      const door = new THREE.Group();
      door.position.set(side * 1.7, 0, -16);
      this.exteriorGroup.add(door);
      for (let i = 0; i < 4; i++) box(door, -side * (0.15 + i * 0.43), 1.6, 0, 0.09, 3.2, 0.12, 0x577654);
      for (let y of [0.5, 2.6]) box(door, -side * 0.8, y, 0, 1.7, 0.12, 0.14, 0x809368);
      this.gateDoors.push({ door, side });
    }
    this.pipIntent = mesh(
      new THREE.RingGeometry(0.65, 0.72, 40),
      new THREE.MeshBasicMaterial({ color: 0xdef6ce, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
      this.scene
    );
    this.pipIntent.rotation.x = -Math.PI / 2;
    this.pipIntent.visible = false;
    this.pipMotes = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 9 }, () => new THREE.Vector3())),
      new THREE.PointsMaterial({ color: 0xe1f4c8, size: 0.13, map: this.texture, transparent: true, opacity: 0.8, depthWrite: false })
    );
    this.scene.add(this.pipMotes);
    this.pipMotes.visible = false;
  }

  setLocation(loc, { snapCamera = true } = {}) {
    this.location = loc === 'temple' ? 'temple' : 'village';
    const inTemple = this.location === 'temple';
    this.exteriorGroup.visible = !inTemple;
    this.templeInterior.group.visible = inTemple;
    this.scene.background.set(inTemple ? 0x161d2b : 0x1b2538);
    if (inTemple) {
      this.templeInterior.ensureAssets();
      this.scene.fog.color.copy(this.templeFog);
      this.scene.fog.density = 0.009;
      this.goalAngle = 0;
      this.angle = 0;
      if (snapCamera) {
        this.camera.position.set(this.hero.position.x * 0.5, 3.6, Math.min(14.0, this.hero.position.z + 9.4));
        this.look.set(this.hero.position.x * 0.35, 3.0, this.hero.position.z - 8.5);
        this.camera.fov = 52;
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.look);
      }
    } else {
      this.scene.fog.color.copy(this.villageFog);
      this.scene.fog.density = 0.018;
      if (snapCamera && this.started && !this.opening.active) {
        const p = this.hero.position;
        this.camera.position.set(p.x * 0.8 + Math.sin(this.angle + 0.25) * 24, 22, p.z + Math.cos(this.angle + 0.25) * 24);
        this.look.set(p.x * 0.8, 0, p.z - 2);
        this.camera.fov = 41;
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.look);
      }
    }
  }

  syncStory(state, animate = true) {
    this.gateOpen = state.villageOpen ? 1 : 0;
    state.lamps.forEach((lit, i) => {
      if (this.lamps[i]) this.lamps[i].lit = lit;
    });
    state.charged.forEach((charged, i) => {
      const c = this.circuits[i];
      if (!c) return;
      if (charged && !c.charged && animate) this.travelSpark(c.curve, LAMPS[i].color, 1.7);
      c.charged = charged;
      c.material.color.set(charged ? LAMPS[i].color : 0x657b65);
      c.socket.material.emissiveIntensity = charged ? 1.8 : 0;
    });
    this.pool.material.emissiveIntensity = 0.2 + state.charged.filter(Boolean).length * 0.3;
    if (state.templeCandles) this.templeInterior.syncCandles(state.templeCandles);
  }

  travelSpark(curve, color, duration) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, color, transparent: true, depthWrite: false }));
    s.scale.setScalar(1.5);
    this.exteriorGroup.add(s);
    this.sparkTravels.push({ sprite: s, curve, elapsed: 0, duration });
  }

  createLamp(data, index) {
    const g = new THREE.Group();
    g.position.set(data.x, 0, data.z);
    this.exteriorGroup.add(g);
    this.colliders.push({ x: data.x, z: data.z, r: 0.43 });
    const proceduralPost = new THREE.Group();
    g.add(proceduralPost);
    cyl(proceduralPost, 0, 0.07, 0, 0.55, 0.64, 0.16, 0xb0ab83, 12);
    cyl(proceduralPost, 0, 0.24, 0, 0.24, 0.34, 0.3, C.iron);
    cyl(proceduralPost, 0, 1.7, 0, 0.065, 0.12, 2.8, C.iron);
    cyl(proceduralPost, 0, 0.6, 0, 0.14, 0.19, 0.3, C.iron);
    cyl(proceduralPost, 0, 2.92, 0, 0.2, 0.15, 0.12, C.iron);
    for (const side of [-1, 1]) lineTube(proceduralPost, [[0, 2.5, 0], [side * 0.4, 2.8, 0], [side * 0.48, 3.1, 0], [side * 0.32, 3.15, 0], [side * 0.3, 3.02, 0]], 0.025, C.iron);
    cyl(proceduralPost, 0, 3.16, 0, 0.32, 0.23, 0.1, C.iron, 6);
    cyl(proceduralPost, 0, 3.83, 0, 0.39, 0.32, 0.12, C.iron, 6);
    cyl(proceduralPost, 0, 4.03, 0, 0.03, 0.39, 0.32, C.iron, 6);
    sphere(proceduralPost, 0, 4.24, 0, 0.06, 0.12, 0.06, C.gold);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28;
      beam(proceduralPost, [Math.sin(a) * 0.23, 3.18, Math.cos(a) * 0.23], [Math.sin(a) * 0.3, 3.83, Math.cos(a) * 0.3], 0.018, C.iron);
    }
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: data.color, emissiveIntensity: 0, transparent: true, opacity: 0.14, roughness: 0.35, depthWrite: false, side: THREE.DoubleSide });
    cyl(g, 0, 3.58, 0, 0.32, 0.24, 0.56, glassMat, 6);
    const flame = mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshBasicMaterial({ color: data.color }), g, 0, 3.58, 0);
    flame.scale.y = 1.8;
    flame.visible = false;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, color: data.color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.position.set(0, 3.6, 0);
    sprite.scale.setScalar(3.4);
    g.add(sprite);
    const light = new THREE.PointLight(data.color, 0, 10, 2);
    light.position.set(0, 3.55, 0);
    g.add(light);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.font = '78px Georgia';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e8d5a4';
    ctx.fillText(data.symbol, 64, 68);
    mesh(new THREE.CircleGeometry(0.24, 32), 0x304a42, g, 0, 2.38, 0.17);
    const rune = mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, side: THREE.DoubleSide }), g, 0, 2.38, 0.185);
    rune.rotation.y = 0.08;
    const halo = mesh(new THREE.RingGeometry(0.58, 0.61, 50), new THREE.MeshBasicMaterial({ color: data.color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), g, 0, 0.02, 0);
    halo.rotation.x = -Math.PI / 2;
    this.lamps.push({ g, proceduralPost, glassMat, flame, sprite, light, halo, lit: false, level: 0, index, color: data.color, meshyMaterials: [] });
  }

  character(faun) {
    return createCharacter(faun, this.texture);
  }

  makeFireflies() {
    const n = 240,
      p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = between(-23, 23);
      p[i * 3 + 1] = between(0.4, 7);
      p[i * 3 + 2] = between(-23, 23);
      this.fireflyOffsets.push({ x: p[i * 3], y: p[i * 3 + 1], z: p[i * 3 + 2], phase: rand() * 6.28 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.fireflies = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xf8e9a7, size: 0.15, map: this.texture, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.exteriorGroup.add(this.fireflies);
    this.smokes = [];
    for (const p of this.particles) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, color: 0xb6c2ac, transparent: true, opacity: 0.04, depthWrite: false, blending: THREE.NormalBlending }));
      this.exteriorGroup.add(s);
      this.smokes.push({ sprite: s, ...p });
    }
  }

  setLamp(index, lit) {
    const lamp = this.lamps[index];
    if (!lamp) return;
    lamp.lit = lit;
    if (lit) this.burst(new THREE.Vector3(LAMPS[index].x, 3.55, LAMPS[index].z), LAMPS[index].color, 24);
  }

  kindleLamp(index) {
    const lamp = LAMPS[index];
    if (lamp) {
      this.hero.rotation.y = Math.atan2(lamp.x - this.hero.position.x, lamp.z - this.hero.position.z);
    }
    this.hero.userData.rig?.triggerOneShot('Kindle', { timeScale: 1.25 });
    this.hero.userData.rig?.pulseStaff(1.1);
  }

  kindleAt(x, z, color = 0xffd78c) {
    this.hero.rotation.y = Math.atan2(x - this.hero.position.x, z - this.hero.position.z);
    this.hero.userData.rig?.triggerOneShot('Kindle', { timeScale: 1.25 });
    this.hero.userData.rig?.pulseStaff(1.15);
    this.burst(new THREE.Vector3(x, 2.6, z), color, 26);
  }

  burst(position, color = 0xffe2a4, count = 30) {
    const pos = new Float32Array(count * 3),
      vel = [];
    for (let i = 0; i < count; i++) {
      pos.set(position.toArray(), i * 3);
      vel.push(new THREE.Vector3(between(-1, 1), between(0.2, 1.5), between(-1, 1)));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color, size: 0.19, map: this.texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.scene.add(points);
    this.winds.push({ points, vel, life: 2.3, max: 2.3 });
  }

  blow(index) {
    if (!LAMPS[index]) return;
    const target = new THREE.Vector3(LAMPS[index].x, 3.55, LAMPS[index].z),
      from = this.pip.position.clone().add(new THREE.Vector3(0, 1.48, 0));
    const pos = new Float32Array(48 * 3),
      vel = [];
    for (let i = 0; i < 48; i++) {
      const p = from.clone().lerp(target, rand() * 0.5);
      p.x += between(-0.2, 0.2);
      p.y += between(-0.2, 0.2);
      p.z += between(-0.2, 0.2);
      pos.set(p.toArray(), i * 3);
      vel.push(target.clone().sub(from).multiplyScalar(0.7).add(new THREE.Vector3(between(-0.3, 0.3), between(-0.2, 0.2), between(-0.3, 0.3))));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xd9edcf, size: 0.18, map: this.texture, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.scene.add(points);
    this.winds.push({ points, vel, life: 1.3, max: 1.3 });
    this.pip.lookAt(target.x, 0, target.z);
    this.pip.userData.blowUntil = this.time + 1.2;
    if (this.pip.userData.rig && this.pip.userData.rig.oneShot !== 'Puff') this.pip.userData.rig.triggerOneShot('Puff', { timeScale: 1.15 });
  }

  chime() {
    const ring = mesh(
      new THREE.RingGeometry(0.96, 1, 80),
      new THREE.MeshBasicMaterial({ color: 0xe8d7a0, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
      this.scene,
      this.hero.position.x,
      0.1,
      this.hero.position.z
    );
    ring.rotation.x = -Math.PI / 2;
    this.waves.push({ ring, life: 2.8 });
    this.burst(this.hero.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 0xe9e0b1, 18);
    this.hero.userData.rig?.pulseStaff(1.25);
  }

  collision(x, z) {
    if (this.location === 'temple') {
      return this.templeInterior ? this.templeInterior.collision(x, z) : x < -10.5 || x > 10.5 || z < -14.2 || z > 14.3;
    }
    if (x < -24.5 || x > 21 || z > 20 || z < -21.5) return true;
    if (z < -14.8 && z > -17.6 && !this.gateOpen) return true;
    if (z <= -17.5 && Math.abs(x) > 2.8) return true;
    if (Math.abs(x - this.streamX(z)) < 1.65 && Math.abs(z - 1.5) > 1.15) return true;
    return this.colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 0.25);
  }

  findPath(target, start = this.hero.position) {
    return navigate(start, target, (x, z) => this.collision(x, z)).map(p => new THREE.Vector3(p.x, 0, p.z));
  }

  elevation(x, z) {
    if (this.location === 'temple') return 0;
    const d = (x - this.streamX(1.5)) / 2.8;
    return Math.abs(z - 1.5) < 1.2 && Math.abs(d) < 1 ? 0.13 + Math.cos((d * Math.PI) / 2) * 0.58 : 0;
  }

  walk(dx, dz, dt) {
    const p = this.hero.position,
      speed = 4.1,
      move = new THREE.Vector3(dx, 0, dz);
    if (move.length() > 1) move.normalize();
    move.multiplyScalar(speed * dt);
    let moved = false;
    if (!this.collision(p.x + move.x, p.z)) {
      p.x += move.x;
      moved = true;
    }
    if (!this.collision(p.x, p.z + move.z)) {
      p.z += move.z;
      moved = true;
    }
    if (move.length() > 0.002 && moved) {
      const a = Math.atan2(move.x, move.z);
      this.hero.rotation.y += Math.atan2(Math.sin(a - this.hero.rotation.y), Math.cos(a - this.hero.rotation.y)) * Math.min(1, dt * 12);
      this.walking = 1;
    } else this.walking = 0;
  }

  clickGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(p, this.camera);
    const target = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floor, target)) return null;
    const inBounds = this.location === 'temple'
      ? Math.abs(target.x) < 11 && Math.abs(target.z) < 14.6
      : target.x > -24.5 && target.x < 21.5 && target.z < 20.5 && target.z > -22;
    if (inBounds) {
      this.marker.position.set(target.x, 0.08, target.z);
      this.marker.material.opacity = 0.8;
      return target;
    }
    return null;
  }

  ensureComposer() {
    if (this.composer) return this.composer;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.48, 0.6, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    return this.composer;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth,
      h = this.canvas.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
  }

  setQuality(q) {
    this.quality = q;
    const lowDpr = this.mobile ? Math.min(devicePixelRatio, 1.25) : 1;
    const highDpr = Math.min(devicePixelRatio, 1.6);
    this.renderer.setPixelRatio(q === 'low' ? lowDpr : highDpr);
    this.renderer.shadowMap.enabled = q !== 'low';
    if (q !== 'low') this.ensureComposer();
    this.resize();
  }

  applyOpeningPose() {
    const pose = openingPose(this.opening.progress, this.camera.aspect);
    this.camera.position.copy(pose.position);
    this.look.copy(pose.target);
    this.camera.fov = pose.fov;
    this.camera.updateProjectionMatrix();
    this.scene.fog.density = pose.fog;
    this.scene.fog.color.copy(this.valleyFog).lerp(this.villageFog, pose.travel);
    this.camera.lookAt(this.look);
  }

  replayOpening() {
    if (this.location === 'temple') this.setLocation('village', { snapCamera: false });
    this.opening.restart();
    this.applyOpeningPose();
  }

  skipOpening() {
    this.opening.skip();
    this.applyOpeningPose();
  }

  update(dt, paused = false) {
    const showingCast = this.opening.active || !this.started;
    const inTemple = this.location === 'temple' && !showingCast;
    const cutToJourney = this.wasShowingCast && !showingCast && this.hero.position.distanceTo(this.introHero.position) > 24;
    this.wasShowingCast = showingCast;

    this.introCast.visible = showingCast;
    this.hero.visible = this.pip.visible = !showingCast;

    this.time += dt;
    const t = this.time,
      motion = this.reducedMotion ? 0.15 : 1;

    if (!inTemple) {
      this.waterMat.uniforms.time.value = t * motion;
      this.portal.material.uniforms.time.value = t * motion;
      this.portal.material.uniforms.amount.value = THREE.MathUtils.lerp(this.portal.material.uniforms.amount.value, this.gateOpen ? 0.045 : 0.34, dt);
      this.gateLight.intensity = THREE.MathUtils.lerp(this.gateLight.intensity, this.gateOpen ? 30 : 0, dt);
      this.gem.rotation.y = t * 0.35;
      this.gem.position.y = 1.85 + Math.sin(t) * 0.07 * motion;
      if (this.templePortalRing) {
        this.templePortalRing.material.opacity = 0.26 + Math.sin(t * 2.1) * 0.1 * motion;
        this.templePortalRing.scale.setScalar(1 + Math.sin(t * 1.6) * 0.04 * motion);
      }
      this.lamps.forEach(l => {
        l.level = THREE.MathUtils.lerp(l.level, l.lit ? 1 : 0, Math.min(1, dt * 4));
        l.glassMat.emissiveIntensity = l.level * 1.45;
        l.glassMat.opacity = 0.08 + l.level * 0.48;
        l.flame.visible = l.level > 0.01;
        l.flame.scale.y = 1.8 + Math.sin(t * 5 + l.index) * 0.2 * motion;
        l.sprite.material.opacity = l.level * 0.72;
        l.light.intensity = l.level * (13 + Math.sin(t * 4 + l.index) * 0.8);
        l.halo.material.opacity = 0.12 + l.level * 0.26;
        if (l.meshyMaterials?.length) {
          for (const m of l.meshyMaterials) {
            m.emissive.setHex(l.color);
            m.emissiveIntensity = l.level * 0.22;
          }
        }
      });
      const p = this.fireflies.geometry.attributes.position;
      for (let i = 0; i < this.fireflyOffsets.length; i++) {
        const f = this.fireflyOffsets[i];
        p.setXYZ(i, f.x + Math.sin(t * 0.21 + f.phase) * 1.4 * motion, f.y + Math.sin(t * 0.4 + f.phase) * 0.6 * motion, f.z + Math.cos(t * 0.16 + f.phase) * 1.4 * motion);
      }
      p.needsUpdate = true;
      this.smokes.forEach(s => {
        const v = (t * 0.08 + s.phase) % 1;
        s.sprite.position.copy(s.origin).add(new THREE.Vector3(v * 1.3, 2 * v, Math.sin(v * 4) * 0.4));
        s.sprite.scale.setScalar(0.7 + v * 1.8);
        s.sprite.material.opacity = Math.sin(v * Math.PI) * 0.035;
      });
      for (const { door, side } of this.gateDoors) door.rotation.y = THREE.MathUtils.lerp(door.rotation.y, this.gateOpen ? side * 1.5 : 0, Math.min(1, dt * 2));
      for (let i = this.sparkTravels.length - 1; i >= 0; i--) {
        const s = this.sparkTravels[i];
        s.elapsed += dt;
        s.sprite.position.copy(s.curve.getPoint(Math.min(1, s.elapsed / s.duration)));
        if (s.elapsed >= s.duration) {
          this.burst(s.sprite.position, 0xe8ebbc, 12);
          s.sprite.removeFromParent();
          s.sprite.material.dispose();
          this.sparkTravels.splice(i, 1);
        }
      }
    } else {
      this.templeInterior.update(dt, t, motion);
    }

    for (let i = this.winds.length - 1; i >= 0; i--) {
      const w = this.winds[i];
      w.life -= dt;
      const p = w.points.geometry.attributes.position;
      w.vel.forEach((v, j) => {
        p.setXYZ(j, p.getX(j) + v.x * dt, p.getY(j) + v.y * dt, p.getZ(j) + v.z * dt);
      });
      p.needsUpdate = true;
      w.points.material.opacity = Math.max(0, w.life / w.max);
      if (w.life <= 0) {
        this.scene.remove(w.points);
        w.points.geometry.dispose();
        w.points.material.dispose();
        this.winds.splice(i, 1);
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      w.ring.scale.setScalar(1 + (2.8 - w.life) * 6);
      w.ring.material.opacity = Math.max(0, w.life / 4);
      if (w.life <= 0) {
        this.scene.remove(w.ring);
        w.ring.geometry.dispose();
        w.ring.material.dispose();
        this.waves.splice(i, 1);
      }
    }
    this.marker.material.opacity = Math.max(0, this.marker.material.opacity - dt * 0.6);

    for (const actor of [this.hero, this.pip, this.introHero, this.introPip]) {
      if (!actor.userData.rig) animateExpression(actor, t, motion, actor === this.pip && this.pipBrain?.mode === 'inhale');
    }
    if (this.introHero.userData.rig) this.introHero.userData.rig.update(dt, t, { walking: 0, reducedMotion: this.reducedMotion, paused });
    else {
      this.introHero.userData.body.position.y = Math.sin(t * 1.7) * 0.014 * motion;
      this.introHero.userData.cape.rotation.x = Math.sin(t * 0.9) * 0.028 * motion;
    }
    if (this.introPip.userData.rig) this.introPip.userData.rig.update(dt, t, { walking: 0, reducedMotion: this.reducedMotion, paused });
    else {
      this.introPip.userData.body.position.y = Math.sin(t * 2 + 0.5) * 0.023 * motion;
      this.introPip.userData.tail.rotation.y = Math.sin(t * 2) * 0.25 * motion;
    }
    const walk = paused ? 0 : this.walking;
    if (this.hero.userData.rig) this.hero.userData.rig.update(dt, t, { walking: walk, reducedMotion: this.reducedMotion, paused });
    else {
      this.hero.userData.body.position.y = Math.sin(t * 10) * 0.055 * walk;
      this.hero.userData.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 10 + i * Math.PI) * 0.5 * walk));
      this.hero.userData.cape.rotation.x = Math.sin(t * 3) * 0.035 * motion + walk * 0.08;
      this.hero.userData.staff.rotation.z = -0.08 + Math.sin(t * 4) * 0.025 * motion;
    }
    if (this.pipBrain) {
      const brain = this.pipBrain,
        moving = !paused && !this.opening.active && brain.walking;
      this.pip.rotation.y = brain.facing;
      if (this.pip.userData.rig) {
        if (brain.mode === 'inhale' && this.pip.userData.lastPipMode !== 'inhale') {
          this.pip.userData.rig.triggerOneShot('Puff', { timeScale: 1.0 });
        }
        this.pip.userData.lastPipMode = brain.mode;
        this.pip.userData.rig.update(dt, t, { walking: moving ? 1 : 0, reducedMotion: this.reducedMotion, paused });
      } else {
        this.pip.userData.body.position.y = moving ? Math.abs(Math.sin(t * 8)) * 0.1 : Math.sin(t * 2) * 0.025 * motion;
        this.pip.userData.body.scale.setScalar(brain.mode === 'inhale' ? 1 + 0.08 * (1 - brain.timer / 1.5) : 1);
        this.pip.userData.legs.forEach((l, i) => (l.rotation.x = moving ? Math.sin(t * 9 + i * Math.PI) * 0.5 : 0));
        this.pip.userData.tail.rotation.y = Math.sin(t * 4) * 0.3 * motion;
      }
      const target = !inTemple && brain.target >= 0 ? LAMPS[brain.target] : null;
      this.pipIntent.visible = !!target;
      this.pipMotes.visible = !!target;
      if (target) {
        this.pipIntent.position.set(target.x, 0.13, target.z);
        this.pipIntent.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
        const pos = this.pipMotes.geometry.attributes.position;
        for (let i = 0; i < 9; i++) {
          const f = (i / 9 + t * 0.35) % 1;
          pos.setXYZ(i, THREE.MathUtils.lerp(this.pip.position.x, target.x, f), 1 + Math.sin(f * Math.PI) * 1.2, THREE.MathUtils.lerp(this.pip.position.z, target.z, f));
        }
        pos.needsUpdate = true;
      }
    }

    this.hero.position.y = this.elevation(this.hero.position.x, this.hero.position.z);
    this.pip.position.y = this.elevation(this.pip.position.x, this.pip.position.z);

    if (this.opening.active) {
      if (!paused) this.opening.advance(dt);
      this.applyOpeningPose();
    } else {
      this.angle = THREE.MathUtils.lerp(this.angle, this.goalAngle, Math.min(1, dt * 3));
      let desired, look, targetFov, targetFogDensity;
      if (!this.started) {
        const pose = portraitPose(this.camera.aspect);
        desired = pose.position;
        look = pose.target;
        targetFov = pose.fov;
        targetFogDensity = 0.018;
      } else if (inTemple) {
        // Soaring cathedral camera framing both companions cleanly in the lower third with the Rose Window towering above!
        const p = this.hero.position;
        const orbit = THREE.MathUtils.clamp(this.angle, -0.85, 0.85);
        const dist = this.camera.aspect < 0.8 ? 10.6 : 9.4;
        desired = new THREE.Vector3(
          THREE.MathUtils.clamp(p.x * 0.55 + Math.sin(orbit) * dist, -9.2, 9.2),
          3.6,
          THREE.MathUtils.clamp(p.z + Math.cos(orbit) * dist, -4.5, 14.3)
        );
        look = new THREE.Vector3(p.x * 0.35, 3.0, p.z - 8.5);
        targetFov = this.camera.aspect < 0.8 ? 58 : 52;
        targetFogDensity = 0.008;
      } else {
        const p = this.hero.position,
          portrait = this.camera.aspect < 0.9,
          overlook = THREE.MathUtils.smoothstep(-p.z, 17, 21),
          distance = portrait ? 27 : 24;
        desired = new THREE.Vector3(
          p.x * 0.8 + Math.sin(this.angle + 0.25) * distance,
          THREE.MathUtils.lerp(portrait ? 25 : 22, 16, overlook),
          p.z + Math.cos(this.angle + 0.25) * distance
        );
        look = new THREE.Vector3(p.x * 0.8, THREE.MathUtils.lerp(0, 14, overlook), p.z - 2 - overlook * 45);
        targetFov = THREE.MathUtils.lerp(41, 52, overlook);
        targetFogDensity = THREE.MathUtils.lerp(0.018, 0.004, overlook);
      }

      if (cutToJourney) {
        this.camera.position.copy(desired);
        this.look.copy(look);
      }
      this.camera.position.lerp(desired, Math.min(1, dt * 1.4));
      this.look.lerp(look, Math.min(1, dt * 2.0));
      this.camera.lookAt(this.look);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 2.2, dt);
      this.camera.updateProjectionMatrix();
      this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetFogDensity, Math.min(1, dt * 2.5));
      this.scene.fog.color.lerp(inTemple ? this.templeFog : this.villageFog, Math.min(1, dt * 3));
    }

    if (!inTemple) {
      if (this.started && !this.opening.active) {
        this.sun.position.set(this.hero.position.x - 18, 29, this.hero.position.z + 10);
        this.sun.target.position.set(this.hero.position.x, 0, this.hero.position.z);
      } else {
        this.sun.position.set(-18, 29, 10);
        this.sun.target.position.set(0, 0, 0);
      }
      this.landscape.update(t, this.camera, motion);
    }

    if (this.quality === 'low' || !this.composer) this.renderer.render(this.scene, this.camera);
    else this.composer.render();
  }
}
