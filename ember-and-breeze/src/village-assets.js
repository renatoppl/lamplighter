import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Painterly mossy meadow + woven cobblestone courtyard texture & matching bump map for Willowmere (110x110u)
export function createVillageGroundTextures() {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  const rand = rng(42197);

  // World coord -> texture pixel (PlaneGeometry 110x110 rotated -PI/2 around X)
  const wx = x => ((x + 55) / 110) * size;
  const wz = z => ((z + 55) / 110) * size;
  const ws = u => (u / 110) * size;

  // 1. Lush mossy twilight woodland meadow base
  ctx.fillStyle = '#486040';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#686868';
  bctx.fillRect(0, 0, size, size);

  // Soft painterly dappled moss & clover ground variation
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 54;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const palette = [
      'rgba(52, 76, 46, 0.24)',
      'rgba(82, 102, 58, 0.20)',
      'rgba(40, 62, 42, 0.24)',
      'rgba(96, 108, 66, 0.14)',
    ];
    g.addColorStop(0, palette[i % palette.length]);
    g.addColorStop(1, 'rgba(52, 76, 46, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft dark ambient occlusion shadow rings under cottages & trees
  const drawAO = (x, z, r, alpha = 0.34) => {
    const px = wx(x), py = wz(z), pr = ws(r);
    const g = ctx.createRadialGradient(px, py, pr * 0.15, px, py, pr);
    g.addColorStop(0, `rgba(20, 30, 22, ${alpha})`);
    g.addColorStop(1, 'rgba(20, 30, 22, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const [cx, cz, cr] of [
    [-8.7, -13.7, 5.2], [8.8, -13.4, 5.4], [16, -5.7, 5.2], [16.6, 7, 4.4], [-18.8, 7.6, 4.4], [-21.2, -9.6, 8.2], [0, 0, 3.2],
  ]) {
    drawAO(cx, cz, cr, 0.38);
  }

  // 2. Soft feathered mossy-earth roadbed under all cobblestone lanes & central courtyard
  const strokeRoadbed = (drawPath, widthUnits) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Outer mossy border
    ctx.strokeStyle = 'rgba(72, 82, 56, 0.65)';
    ctx.lineWidth = ws(widthUnits + 1.4);
    drawPath(ctx);
    ctx.stroke();
    // Warm mortar dirt base
    ctx.strokeStyle = '#5c5b48';
    ctx.lineWidth = ws(widthUnits);
    drawPath(ctx);
    ctx.stroke();
    ctx.restore();

    bctx.save();
    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';
    bctx.strokeStyle = '#383838';
    bctx.lineWidth = ws(widthUnits + 0.3);
    drawPath(bctx);
    bctx.stroke();
    bctx.restore();
  };

  // North-south main village lane (z: -17.5..18)
  strokeRoadbed(c => { c.beginPath(); c.moveTo(wx(0), wz(-17.5)); c.lineTo(wx(0), wz(17.5)); }, 3.3);
  // East-west bridge lane (x: -18..17.5, z: 1.4)
  strokeRoadbed(c => { c.beginPath(); c.moveTo(wx(-18.5), wz(1.4)); c.lineTo(wx(17.5), wz(1.4)); }, 2.7);
  // Curved mossy cobblestone forecourt branching from the west bridge bank up to the Ruined Gothic Temple portal
  strokeRoadbed(c => {
    c.beginPath();
    c.moveTo(wx(-15.0), wz(1.4));
    c.quadraticCurveTo(wx(-16.2), wz(-1.6), wx(-16.2), wz(-5.6));
  }, 3.1);
  // Circular stone apron right outside the Gothic Temple steps
  ctx.save();
  ctx.fillStyle = '#5c5b49';
  ctx.beginPath();
  ctx.arc(wx(-16.2), wz(-5.4), ws(2.6), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Central fountain cobblestone ring plaza (r = 5.4..8.6)
  strokeRoadbed(c => { c.beginPath(); c.arc(wx(0), wz(0), ws(7.0), 0, Math.PI * 2); }, 3.2);
  // Inner paved apron right around fountain pool
  ctx.save();
  ctx.fillStyle = '#5c5b49';
  ctx.beginPath();
  ctx.arc(wx(0), wz(0), ws(4.6), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Draw individual hand-painted rounded mossy cobblestones along lanes & plaza
  const drawCobble = (x, z, rx, rz, angle, toneBias = 0) => {
    const px = wx(x), py = wz(z), prx = ws(rx), prz = ws(rz);
    const l = 54 + Math.floor((rand() - 0.5) * 14 + toneBias);
    const h = 44 + Math.floor((rand() - 0.5) * 14);
    const s = 14 + Math.floor(rand() * 10);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.fillStyle = `hsl(${h}, ${s}%, ${l}%)`;
    ctx.beginPath();
    ctx.roundRect(-prx, -prz, prx * 2, prz * 2, Math.min(prx, prz) * 0.45);
    ctx.fill();
    // Subtle sunlit top highlight
    ctx.fillStyle = 'rgba(235, 228, 198, 0.15)';
    ctx.beginPath();
    ctx.roundRect(-prx * 0.72, -prz * 0.72, prx * 1.35, prz * 1.15, Math.min(prx, prz) * 0.35);
    ctx.fill();
    ctx.restore();

    bctx.save();
    bctx.translate(px, py);
    bctx.rotate(angle);
    const bVal = 175 + Math.floor(rand() * 55);
    bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.beginPath();
    bctx.roundRect(-prx * 0.9, -prz * 0.9, prx * 1.8, prz * 1.8, Math.min(prx, prz) * 0.45);
    bctx.fill();
    bctx.restore();
  };

  // North-south cobblestone lane
  for (let z = -17.2; z <= 17.2; z += 0.62) {
    const rowShift = (Math.round(z / 0.62) % 2) * 0.28;
    for (let x = -1.35; x <= 1.35; x += 0.62) {
      if (Math.hypot(x, z) < 2.2) continue;
      drawCobble(
        x + rowShift * 0.5 + (rand() - 0.5) * 0.1,
        z + (rand() - 0.5) * 0.1,
        0.24 + rand() * 0.08,
        0.22 + rand() * 0.08,
        (rand() - 0.5) * 0.35
      );
    }
  }

  // East-west bridge cobblestone lane
  for (let x = -17.4; x <= 17.0; x += 0.62) {
    if (Math.abs(x - (-12.06)) < 2.4) continue; // under stone arch bridge
    const rowShift = (Math.round(x / 0.62) % 2) * 0.25;
    for (let dz = -0.95; dz <= 0.95; dz += 0.6) {
      drawCobble(
        x + (rand() - 0.5) * 0.1,
        1.4 + dz + rowShift * 0.4 + (rand() - 0.5) * 0.1,
        0.24 + rand() * 0.08,
        0.21 + rand() * 0.07,
        (rand() - 0.5) * 0.35
      );
    }
  }

  // Cobblestones along the west forecourt path leading up to the Ruined Gothic Temple portal
  for (let t = 0; t <= 1; t += 0.085) {
    const px = THREE.MathUtils.lerp(-15.0, -16.2, t) + Math.sin(t * Math.PI) * -0.45;
    const pz = THREE.MathUtils.lerp(1.2, -5.4, t);
    for (let dx = -0.95; dx <= 0.95; dx += 0.62) {
      drawCobble(px + dx + (rand() - 0.5) * 0.1, pz + (rand() - 0.5) * 0.12, 0.25 + rand() * 0.07, 0.22 + rand() * 0.07, (rand() - 0.5) * 0.35, 1);
    }
  }

  // Radial cobblestone rings around central fountain courtyard (r = 5.5..8.4)
  for (let r = 5.65; r <= 8.35; r += 0.66) {
    const count = Math.round((2 * Math.PI * r) / 0.68);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.04;
      drawCobble(
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.25 + rand() * 0.07,
        0.21 + rand() * 0.06,
        a + Math.PI * 0.5 + (rand() - 0.5) * 0.18,
        2
      );
    }
  }

  // Inner courtyard ring right around fountain base (r = 2.4..4.4)
  for (let r = 2.55; r <= 4.35; r += 0.62) {
    const count = Math.round((2 * Math.PI * r) / 0.66);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      drawCobble(Math.cos(a) * r, Math.sin(a) * r, 0.24 + rand() * 0.06, 0.21 + rand() * 0.05, a + Math.PI * 0.5, 4);
    }
  }

  // Subtle moss tufts creeping over cobblestone mortar joints
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2;
    const r = 5.2 + rand() * 3.6;
    const px = wx(Math.cos(a) * r);
    const py = wz(Math.sin(a) * r);
    const rad = 2.5 + rand() * 6.5;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(72, 102, 54, 0.42)');
    g.addColorStop(1, 'rgba(72, 102, 54, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

// Tileable weathered mossy stone texture for fountain, garden wall, and northern stone arch
export function createMossyStoneBump() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const rand = rng(7123);
  ctx.fillStyle = '#585858';
  ctx.fillRect(0, 0, size, size);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const shift = (row % 2) * 24;
    for (let col = -1; col < 6; col++) {
      const x = col * 48 + shift;
      const v = 145 + Math.floor(rand() * 65);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, 44, 28, 6);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function prepPropMaterials(root, { roughnessFloor = 0.78, castShadow = true, receiveShadow = true } = {}) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = castShadow;
    o.receiveShadow = receiveShadow;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      m.roughness = Math.max(m.roughness ?? roughnessFloor, roughnessFloor);
      m.shadowSide = THREE.FrontSide;
    }
  });
}

function cloneWithFreshMaterials(template) {
  const clone = template.clone(true);
  clone.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
  });
  return clone;
}

export async function loadVillageAssets(world) {
  // Skip network GLB loading in Node unit tests
  if (typeof window === 'undefined') return false;
  const base = import.meta.env?.BASE_URL ?? './';
  const loader = new GLTFLoader();
  try {
    const [tallGltf, cozyGltf, lampGltf, bridgeGltf, oakGltf, pineGltf, templeExtGltf] = await Promise.all([
      loader.loadAsync(`${base}assets/village/cottage-tall.glb`),
      loader.loadAsync(`${base}assets/village/cottage-cozy.glb`),
      loader.loadAsync(`${base}assets/village/village-lamp.glb`),
      loader.loadAsync(`${base}assets/village/stone-bridge.glb`),
      loader.loadAsync(`${base}assets/environment/village-oak.glb`),
      loader.loadAsync(`${base}assets/environment/pine-tall.glb`),
      loader.loadAsync(`${base}assets/temple/temple-exterior.glb`),
    ]);

    const villageRoot = new THREE.Group();
    villageRoot.name = 'Meshy storybook Willowmere assets';
    (world.exteriorGroup || world.scene).add(villageRoot);

    // 1. Mount Meshy Storybook Cottages (tall 2-story + cozy 1-story) with warm twilight window glow
    const cottageTemplates = {
      tall: tallGltf.scene,
      cozy: cozyGltf.scene,
    };
    for (const spec of world.cottageSpecs || []) {
      const isTall = spec.variant === 'tall';
      const mesh = cloneWithFreshMaterials(cottageTemplates[isTall ? 'tall' : 'cozy']);
      prepPropMaterials(mesh, { roughnessFloor: 0.82, castShadow: true, receiveShadow: true });

      const g = new THREE.Group();
      g.position.set(spec.x, -0.06, spec.z);
      // Meshy 3/4 isometric houses face roughly +Z (rotated ~35-45 deg in source art); calibrate gently toward plaza
      g.rotation.y = spec.rotation + (isTall ? -0.45 : 0.45);

      const height = (isTall ? 8.1 : 6.1) * spec.scale;
      mesh.scale.setScalar(height);
      g.add(mesh);

      // Subtle warm amber twilight interior/window glow illuminating the facade & front cobbles
      const glowHeight = isTall ? 2.8 * spec.scale : 2.1 * spec.scale;
      const frontDist = isTall ? 2.55 * spec.scale : 2.85 * spec.scale;
      const warmLight = new THREE.PointLight(0xffbd64, isTall ? 4.2 : 3.4, 11.5, 1.8);
      warmLight.position.set(0, glowHeight, frontDist);
      g.add(warmLight);

      // Soft golden window aura sprites matching art/panorama.jpeg's cozy lit village windows
      const glowAnchors = isTall
        ? [
            [0.2, 4.15 * spec.scale, 2.05 * spec.scale, 2.6],
            [0.2, 2.1 * spec.scale, 2.15 * spec.scale, 2.2],
            [-1.75 * spec.scale, 3.6 * spec.scale, 0.3, 2.0],
          ]
        : [
            [-0.1, 2.2 * spec.scale, 2.65 * spec.scale, 2.2],
            [1.85 * spec.scale, 1.9 * spec.scale, 0.5 * spec.scale, 2.1],
            [1.85 * spec.scale, 1.9 * spec.scale, -1.0 * spec.scale, 1.9],
          ];
      for (const [gx, gy, gz, gs] of glowAnchors) {
        const s = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: world.texture,
            color: 0xffc666,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        s.position.set(gx, gy, gz);
        s.scale.set(gs, gs, 1);
        g.add(s);
      }

      villageRoot.add(g);
    }

    // 2. Mount Ruined Gothic Temple Exterior on the west side of Willowmere (echoing art/panorama.jpeg!)
    if (world.templeAnchor) {
      const templeMesh = cloneWithFreshMaterials(templeExtGltf.scene);
      prepPropMaterials(templeMesh, { roughnessFloor: 0.86, castShadow: true, receiveShadow: true });
      const tg = new THREE.Group();
      tg.position.set(world.templeAnchor.x, -0.08, world.templeAnchor.z);
      // Orient the pointed Gothic arched entrance & rose window warmly toward the bridge & village plaza
      tg.rotation.y = world.templeAnchor.rotation;
      templeMesh.scale.setScalar(13.4);
      tg.add(templeMesh);

      // Warm golden sanctuary glow beckoning from the arched Temple doorway & stained glass at twilight
      const doorLight = new THREE.PointLight(0xffc66e, 9.5, 16, 1.7);
      doorLight.position.set(0.2, 2.7, 6.2);
      tg.add(doorLight);

      const roseGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: world.texture,
          color: 0xffd584,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      roseGlow.position.set(0.3, 6.4, 5.5);
      roseGlow.scale.set(4.8, 4.8, 1);
      tg.add(roseGlow);

      const portalGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: world.texture,
          color: 0xffcf78,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      portalGlow.position.set(0.3, 2.2, 5.8);
      portalGlow.scale.set(3.8, 4.4, 1);
      tg.add(portalGlow);

      villageRoot.add(tg);
    }

    // 3. Mount Curved Mossy Stone Arch Bridge over Willowmere stream
    if (world.bridgeAnchor) {
      const bridgeMesh = cloneWithFreshMaterials(bridgeGltf.scene);
      prepPropMaterials(bridgeMesh, { roughnessFloor: 0.88, castShadow: true, receiveShadow: true });
      const bg = new THREE.Group();
      bg.position.set(world.bridgeAnchor.x, -0.05, world.bridgeAnchor.z);
      // stone-bridge.glb normalized bounds: width X=[-0.683..0.683], height Y=[0..1.0], span Z=[-1.838..1.838]
      // Rotate +PI/2 so its span bridges across X (west bank -> east bank) matching world.elevation(x, z)
      bridgeMesh.rotation.y = Math.PI / 2;
      bridgeMesh.scale.set(1.78, 0.92, 1.54);
      bg.add(bridgeMesh);
      villageRoot.add(bg);
    }

    // 3. Mount Ornate Forged-Iron Meshy Village Lamps on all 8 puzzle lamps
    for (const lamp of world.lamps) {
      const lampMesh = cloneWithFreshMaterials(lampGltf.scene);
      prepPropMaterials(lampMesh, { roughnessFloor: 0.56, castShadow: true, receiveShadow: true });
      lampMesh.scale.setScalar(4.32);
      lamp.g.add(lampMesh);
      lamp.meshyMaterials = [];
      lampMesh.traverse(o => {
        if (o.isMesh && o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            m.emissive = new THREE.Color(0x000000);
            m.emissiveIntensity = 0;
            lamp.meshyMaterials.push(m);
          }
        }
      });
      if (lamp.proceduralPost) lamp.proceduralPost.visible = false;
    }

    // 4. Replace inner Willowmere & Whispering Forest procedural sphere-trees with Meshy pines & camera-oriented oaks
    //    (keeps 100% of existing world.colliders intact for navigation & puzzle tests!)
    let oakSeed = 91823;
    const tRand = () => {
      oakSeed = (oakSeed * 1664525 + 1013904223) >>> 0;
      return oakSeed / 4294967296;
    };
    const oakTemplate = oakGltf.scene;
    const pineTemplate = pineGltf.scene;
    for (const t of world.villageTreeSpecs || []) {
      const usePine = t.kind === 'pine';
      const treeMesh = cloneWithFreshMaterials(usePine ? pineTemplate : oakTemplate);
      prepPropMaterials(treeMesh, { roughnessFloor: 0.86, castShadow: true, receiveShadow: true });
      const tg = new THREE.Group();
      tg.position.set(t.x, -0.18, t.z);
      // village-oak.glb is shallow along Z, so keep hero village oaks facing cleanly toward the plaza/camera (+Z ± 0.25)
      // while volumetric 360-deg alpine pines rotate freely!
      tg.rotation.y = usePine ? tRand() * Math.PI * 2 : (tRand() - 0.5) * 0.45;
      const baseH = usePine ? 9.6 : 8.2;
      const h = baseH * t.size;
      treeMesh.scale.set(h, h, h * (usePine ? 1.08 : 0.92));
      tg.add(treeMesh);
      villageRoot.add(tg);
    }

    // Hide the procedural placeholder cottages, wooden bridge, and inner sphere-trees cleanly
    if (world.proceduralVillageGroup) {
      world.proceduralVillageGroup.visible = false;
    }

    return true;
  } catch (err) {
    console.warn('Could not load Meshy village assets; keeping procedural Willowmere placeholders.', err);
    return false;
  }
}
