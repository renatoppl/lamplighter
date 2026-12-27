import { createWater } from './water.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The distant valley is scenic only. The original village owns gameplay geometry.
// Shaped to echo art/panorama.jpeg: broad, interlocking snow-capped alpine massifs on the left
// catching warm twilight sunset light, a massive tiered rocky & snow-crowned summit mountain
// right-center crowned by the Great Lantern Tree, and framing snowy alpine ridges on the right.
const peaks = [
  // Hero Summit Massif (broad rocky/snow summit crown at 35, -445 -> height ~208 > 200 for opening.test.mjs)
  { x: 35, z: -445, rx: 225, rz: 190, h: 208, sharp: 1.04, ridgeFreq: 5, rot: 0.22, plateau: 0.085 },
  // Broad terraced shoulders descending south/SW/SE so the lantern switchback climbs real rock faces
  { x: -16, z: -372, rx: 155, rz: 120, h: 122, sharp: 1.08, ridgeFreq: 5, rot: -0.35 },
  { x: 108, z: -392, rx: 165, rz: 128, h: 138, sharp: 1.06, ridgeFreq: 5, rot: 0.4 },
  { x: 42, z: -312, rx: 135, rz: 108, h: 82, sharp: 1.12, ridgeFreq: 4, rot: 0.15 },
  { x: 132, z: -485, rx: 190, rz: 155, h: 162, sharp: 1.08, ridgeFreq: 6, rot: 0.28 },
  { x: 38, z: -535, rx: 215, rz: 165, h: 186, sharp: 1.05, ridgeFreq: 5, rot: -0.18 },

  // Left Snow-Capped Alpine Range (sweeping jagged snow massifs catching warm apricot twilight)
  { x: -245, z: -478, rx: 235, rz: 180, h: 198, sharp: 1.12, ridgeFreq: 7, rot: -0.32 },
  { x: -395, z: -490, rx: 255, rz: 195, h: 176, sharp: 1.12, ridgeFreq: 6, rot: -0.45 },
  { x: -545, z: -435, rx: 245, rz: 195, h: 152, sharp: 1.10, ridgeFreq: 6, rot: -0.25 },
  // Misty mid-left saddle & distant alpine peaks behind the pass
  { x: -128, z: -550, rx: 185, rz: 155, h: 132, sharp: 1.14, ridgeFreq: 6, rot: 0.12 },
  { x: -105, z: -665, rx: 245, rz: 175, h: 164, sharp: 1.15, ridgeFreq: 6, rot: -0.2 },
  { x: -255, z: -650, rx: 265, rz: 175, h: 182, sharp: 1.15, ridgeFreq: 7, rot: 0.3 },

  // Far-Right Framing Snow-Capped Alpine Range
  { x: 255, z: -512, rx: 230, rz: 185, h: 176, sharp: 1.12, ridgeFreq: 7, rot: 0.35 },
  { x: 405, z: -520, rx: 250, rz: 195, h: 160, sharp: 1.10, ridgeFreq: 6, rot: 0.42 },
  { x: 545, z: -455, rx: 240, rz: 190, h: 138, sharp: 1.08, ridgeFreq: 5, rot: 0.25 },
];

const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const noise = (x, z) =>
  Math.sin(x * 0.027 + Math.sin(z * 0.019) * 1.8) * Math.cos(z * 0.024) +
  0.34 * Math.sin(x * 0.097 + z * 0.071) +
  0.15 * Math.cos(x * 0.21 - z * 0.12);

// Multi-octave ridged noise for crisp alpine arêtes, rocky spurs & glacial facets
function ridgedNoise(x, z) {
  const r1 = 1 - Math.abs(Math.sin(x * 0.019 + Math.cos(z * 0.015) * 1.55));
  const r2 = 1 - Math.abs(Math.cos(z * 0.039 - Math.sin(x * 0.029) * 1.25));
  const r3 = 1 - Math.abs(Math.sin((x + z) * 0.068));
  return r1 * r1 * 0.56 + r2 * r2 * 0.30 + r3 * r3 * 0.14;
}

export function valleyHeight(x, z) {
  const villageBlend = smooth(50, 78, Math.hypot(x, z));
  const foothills = 4.6 + noise(x, z) * 4.6;
  const left = 46 * Math.exp(-((x + 255) ** 2 / 32000 + (z + 130) ** 2 / 95000));
  const right = 54 * Math.exp(-((x - 285) ** 2 / 32000 + (z + 150) ** 2 / 115000));
  let mountain = 0;
  for (const p of peaks) {
    const ox = x - p.x;
    const oz = z - p.z;
    const c = Math.cos(p.rot || 0);
    const s = Math.sin(p.rot || 0);
    const dx = (ox * c - oz * s) / p.rx;
    const dz = (ox * s + oz * c) / p.rz;
    const r = Math.hypot(dx, dz);
    if (r >= 1.28) continue;

    const a = Math.atan2(dz, dx);
    // Crisp radial alpine arête ridges radiating down the mountain shoulders
    const arete = 1 - Math.abs(Math.sin(a * p.ridgeFreq * 0.5 + r * 2.2));
    const ridgeWarp =
      1 +
      (0.18 * Math.sin(a * p.ridgeFreq + r * 4.8) +
        0.10 * Math.cos(a * (p.ridgeFreq * 2 - 1) - r * 3.6) -
        0.10 * arete) *
        smooth(0.06, 0.34, r);

    const rEff = p.plateau ? Math.max(0, (r - p.plateau) / (1 - p.plateau)) : r;
    const falloff = Math.pow(Math.max(0, 1 - rEff * ridgeWarp), p.sharp);
    const crags =
      (ridgedNoise(x * 0.95, z * 0.95) - 0.34) *
      30 *
      smooth(p.plateau ? p.plateau + 0.02 : 0.04, 0.26, r) *
      (1 - smooth(0.72, 1.08, r));
    mountain = Math.max(mountain, falloff * p.h + crags);
  }
  const valleyCarve = 1 - 0.82 * Math.exp(-((x + 18 + Math.sin(z * 0.013) * 20) ** 2) / 2800);
  const height =
    -0.72 +
    villageBlend *
      (Math.max(mountain, (foothills + left + right) * valleyCarve) +
        noise(x, z) * 1.8 * smooth(50, 150, -z));
  const basin = smooth(46, 55, -z) * (1 - smooth(86, 104, -z)) * (1 - smooth(35, 52, Math.abs(x)));
  return THREE.MathUtils.lerp(height, -5, basin);
}

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
}
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function softCloud() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (const [x, y, r, alpha] of [
    [66, 68, 50, 0.24],
    [116, 58, 58, 0.30],
    [166, 64, 54, 0.24],
    [198, 74, 36, 0.14],
  ]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(182,196,228,${alpha})`);
    g.addColorStop(1, 'rgba(182,196,228,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

// Tileable procedural rock/meadow micro-detail bump texture so mountain cliffs catch raking twilight light
function createTerrainDetailBump() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const n1 = Math.sin(u * 4 + Math.cos(v * 3)) * Math.cos(v * 4 - Math.sin(u * 5));
      const n2 = Math.sin(u * 11 - v * 9) * 0.45 + Math.cos(u * 17 + v * 13) * 0.25;
      const val = clamp(Math.floor(128 + (n1 * 0.55 + n2 * 0.45) * 92), 0, 255);
      const i = (y * size + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = val;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(52, 54);
  return tex;
}

// Extract the single mesh geometry + material from a Meshy GLB for zero-overhead THREE.InstancedMesh
function extractPrimaryMesh(gltfScene) {
  let found = null;
  gltfScene.traverse(o => {
    if (!found && o.isMesh && o.geometry) found = o;
  });
  if (!found) return null;
  const mat = Array.isArray(found.material) ? found.material[0] : found.material;
  return { geometry: found.geometry, material: mat };
}

export class Landscape {
  constructor(scene, glow) {
    this.group = new THREE.Group();
    this.group.name = 'Scenic valley — not a playable region';
    scene.add(this.group);
    this.glow = glow;
    this.random = rng(135909);
    this.mist = [];
    this.birds = [];
    this.summitLanterns = [];
    this.routeLanterns = [];
    this.skyUniforms = { time: { value: 0 } };

    this.buildSky();
    this.buildTerrain();
    this.buildRiver();
    this.buildRoute();
    this.planForestPlacements();
    this.buildFallbackForest();
    this.buildSummitFallback(glow);
    this.buildAtmosphere();
    this.assetsReady = this.loadEnvironmentAssets(glow);
  }

  buildSky() {
    // True linear-space colors (OutputPass applies ACESFilmicToneMapping + sRGB gamma)
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        varying vec3 direction;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * vnoise(p);
            p = p * 2.04 + vec2(17.1, 31.7);
            a *= 0.5;
          }
          return v;
        }

        float starLayer(vec2 uv, float density, float thresh, float t) {
          vec2 gv = floor(uv * density);
          vec2 lv = fract(uv * density) - 0.5;
          float h = hash21(gv);
          if (h < thresh) return 0.0;
          vec2 offset = vec2(hash21(gv + 13.7), hash21(gv + 71.3)) - 0.5;
          float d = length(lv - offset * 0.62);
          float size = mix(0.045, 0.125, fract(h * 19.3));
          float core = smoothstep(size, 0.0, d);
          float twinkle = 0.72 + 0.28 * sin(t * (1.1 + fract(h * 37.1) * 2.2) + h * 62.8);
          return core * core * twinkle * smoothstep(thresh, 1.0, h);
        }

        void main() {
          vec3 d = normalize(direction);

          // Rich deep storybook twilight indigo-violet sky (true linear RGB -> sRGB matches art/panorama.jpeg)
          vec3 zenith  = vec3(0.0055, 0.0085, 0.042);
          vec3 midSky  = vec3(0.022,  0.024,  0.095);
          vec3 horizon = vec3(0.088,  0.056,  0.142);

          float elev = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.24, elev));
          col = mix(col, zenith, smoothstep(0.18, 0.62, elev));

          // Bounded warm rose-plum to apricot-gold twilight sunset on the left horizon (capped below bloom blowout!)
          vec3 sunsetDir = normalize(vec3(-0.68, 0.05, -0.73));
          float sunDot = max(0.0, dot(d, sunsetDir));
          float lowHorizon = exp(-abs(d.y - 0.02) * 11.0);
          float midGlow = smoothstep(0.32, 0.0, elev) * pow(sunDot, 2.4);
          col = mix(col, vec3(0.24, 0.095, 0.165), midGlow * 0.68);
          col = mix(col, vec3(0.58, 0.25, 0.145), pow(sunDot, 4.5) * lowHorizon * 0.88);
          col += vec3(0.24, 0.13, 0.065) * pow(sunDot, 14.0) * lowHorizon;

          // Subtle diagonal Milky Way stardust arch sweeping from left-center right behind the Great Lantern Tree
          vec2 skyUV = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
          float mwDist = abs(d.y - (0.36 * d.x + 0.25));
          float mwMask = exp(-mwDist * mwDist * 30.0) * smoothstep(0.05, 0.22, elev) * smoothstep(-0.1, 0.45, -d.z);
          float mwCloud = fbm(skyUV * vec2(5.4, 7.0) + vec2(1.4, -0.7));
          float mwCore = smoothstep(0.28, 0.80, mwCloud);
          float mwRift = 1.0 - 0.52 * smoothstep(0.45, 0.72, fbm(skyUV * vec2(10.0, 12.0) + vec2(4.1, 2.3)));
          col += vec3(0.052, 0.046, 0.125) * mwMask * mwCore * mwRift;
          col += vec3(0.058, 0.040, 0.098) * mwMask * pow(mwCloud, 2.3) * 0.92;

          // Crisp multi-layer twinkling twilight starfield (bright hero stars + dense fine stardust + Milky Way core)
          float starFade = smoothstep(0.03, 0.16, elev) * (1.0 - 0.58 * pow(sunDot, 3.5) * lowHorizon);
          float starsHero = starLayer(skyUV, 48.0, 0.952, time);
          float starsMid  = starLayer(skyUV + vec2(3.7, 1.9), 102.0, 0.954, time * 0.8);
          float starsFine = starLayer(skyUV + vec2(8.1, 5.2), 172.0, 0.942, time * 0.6);
          float starsMW   = starLayer(skyUV + vec2(12.3, 4.7), 220.0, 0.88, time * 0.5) * mwMask * 1.6;
          vec3 starCol = mix(vec3(0.78, 0.86, 1.0), vec3(1.0, 0.91, 0.76), hash21(floor(skyUV * 48.0)));
          col += starCol * (starsHero * 1.75 + starsMid * 1.05 + starsFine * 0.58 + starsMW * 0.65) * starFade;

          // Painterly twilight cloud ribbons catching muted plum-rose rim light
          float cloudBand = smoothstep(0.02, 0.11, elev) * (1.0 - smoothstep(0.18, 0.42, elev));
          float cloud = fbm(vec2(skyUV.x * 2.7 + time * 0.0035, elev * 10.0));
          float cloudMask = smoothstep(0.47, 0.77, cloud) * cloudBand;
          vec3 cloudDark = vec3(0.018, 0.020, 0.058);
          vec3 cloudLit  = vec3(0.28,  0.145, 0.205);
          vec3 cloudCol  = mix(cloudDark, cloudLit, pow(sunDot, 1.8) * 0.88);
          col = mix(col, cloudCol, cloudMask * 0.58);

          // Fine dither grain to prevent smooth twilight banding
          float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          col += (grain - 0.5) * 0.0025;

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1380, 44, 28), mat);
    this.sky.renderOrder = -10;
    this.group.add(this.sky);
  }

  buildTerrain() {
    const geo = new THREE.PlaneGeometry(1480, 1340, 300, 280);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -310);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, valleyHeight(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();

    // Painterly twilight alpine coloration matching art/panorama.jpeg:
    // lush mossy valley -> deep pine forest floor -> craggy sunlit/shadowed granite cliffs ->
    // sweeping snow-capped alpine massifs with warm sunset highlights and cool indigo shadows
    const norm = geo.attributes.normal;
    const colors = [];
    const cMeadow = new THREE.Color(0x3a563b);
    const cForest = new THREE.Color(0x223b32);
    const cRockShadow = new THREE.Color(0x283146);
    const cRockLit = new THREE.Color(0x525260);
    const cSnowShadow = new THREE.Color(0x889ec4);
    const cSnowMid = new THREE.Color(0xcbd6ec);
    const cSnowWarm = new THREE.Color(0xf6dfd4);
    const tmp = new THREE.Color();
    const rockTmp = new THREE.Color();
    const snowTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norm.getY(i);
      const nx = norm.getX(i);
      const n = noise(x, z);
      const r = ridgedNoise(x * 1.05, z * 1.05);

      // Base valley meadow -> deeper evergreen twilight woodland floor
      const forestMix = smooth(3, 30, y) * 0.72 + smooth(55, 170, -z) * 0.28;
      tmp.copy(cMeadow).lerp(cForest, clamp(forestMix, 0, 1));

      // Exposed craggy alpine granite rock on steep slopes & rocky mountain flanks
      const steepRock = smooth(0.88, 0.56, ny);
      const altRock = smooth(36, 94, y);
      const rockMix = clamp(Math.max(steepRock * smooth(10, 42, y), altRock * 0.94), 0, 1);
      // Warm twilight bounce on left-facing (-X) rock facets, deep indigo slate on shadowed (+X) faces
      const sunFace = clamp((-nx + 0.35) * 0.75, 0, 1);
      rockTmp.copy(cRockShadow).lerp(cRockLit, clamp(r * 0.55 + sunFace * 0.55, 0, 1));
      tmp.lerp(rockTmp, rockMix);

      // Sweeping snowfields with bold craggy granite ribs breaking through (matching art/panorama.jpeg)
      const isLeftAlpine = smooth(-75, -180, x);
      const isRightAlpine = smooth(155, 250, x);
      const alpineBoost = Math.max(isLeftAlpine * 44, isRightAlpine * 32);
      const snowLine = 114 - alpineBoost + n * 12 - r * 14;
      const altSnow = smooth(snowLine, snowLine + 38, y);
      // Exposed rocky arêtes & steep cliff faces poke dark craggy granite right through the snowfields
      const rockRib = smooth(0.54, 0.82, r) * (1 - smooth(178, 208, y));
      const cragBreakup = smooth(0.34, 0.72, ny + (y > 160 ? 0.14 : 0) - rockRib * 0.42);
      const snowMix = clamp(altSnow * cragBreakup, 0, 1);

      snowTmp.copy(cSnowShadow).lerp(cSnowMid, clamp(sunFace * 0.85 + smooth(115, 195, y) * 0.3, 0, 1));
      if (nx < -0.05 && snowMix > 0.15) {
        snowTmp.lerp(cSnowWarm, clamp(-nx * (0.45 + isLeftAlpine * 0.35), 0, 0.55));
      }
      tmp.lerp(snowTmp, snowMix);

      tmp.offsetHSL(n * 0.006, -0.015, clamp(n * 0.02, -0.035, 0.035));
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const detailBump = createTerrainDetailBump();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02,
      bumpMap: detailBump,
      bumpScale: 2.2,
    });
    this.terrain = new THREE.Mesh(geo, terrainMat);
    this.terrain.receiveShadow = true;
    this.group.add(this.terrain);
  }

  riverX(z) {
    if (z >= -45 && z <= 45) return -12.4 + Math.sin(z * 0.15) * 1.5;
    if (z < -45) {
      // North of Sunken Bridges, stay in the low flat valley floor curving gently west into the valley mist
      const t = smooth(92, 215, -z);
      return THREE.MathUtils.lerp(-18, -72, t) + Math.sin(z * 0.045) * 9;
    }
    const blend = smooth(40, 95, Math.abs(z));
    return THREE.MathUtils.lerp(-12.4, -28 + Math.sin(z * 0.014) * 24 + Math.sin(z * 0.006) * 16, blend);
  }

  buildRiver() {
    // Only render scenic distant river south of Willowmere (z > 42) and a low valley-floor stream
    // emerging quietly from the NW edge of the Sunken Bridges pond into the flat misty valley (never uphill!).
    const buildSegment = (zStart, zEnd, steps, maxElev = 999) => {
      const p = [];
      const uv = [];
      const indices = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const z = THREE.MathUtils.lerp(zStart, zEnd, t);
        const x = this.riverX(z);
        const width = 2.8 + Math.abs(z) * 0.005;
        const rawC = valleyHeight(x, z);
        const cY = Math.min(Math.max(rawC, -0.55), maxElev);
        for (const side of [-1, 1]) {
          const xx = x + side * width;
          const y = Math.min(Math.max(cY, valleyHeight(xx, z) - 0.12), maxElev) + 0.14;
          p.push(xx, y, z);
          uv.push(side === -1 ? 0 : 1, i * 0.12);
        }
        if (i < steps) {
          const k = i * 2;
          indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    };

    this.riverMaterial = createWater();
    // South scenic stream winding away into the foreground valley (north of village flows into Sunken Bridges basin)
    this.group.add(new THREE.Mesh(buildSegment(260, 42, 110), this.riverMaterial));
  }

  buildRoute() {
    // Winding illuminated mountain switchback road climbing gracefully from the Sunken Bridges overlook
    // up the broad south face of the Hero Summit Mountain to the Great Lantern Tree!
    const route = [
      [0, -96],
      [10, -138],
      [-4, -178],
      [24, -216],
      [-10, -252],
      [44, -286],
      [82, -316],
      [42, -342],
      [-4, -366],
      [34, -390],
      [74, -408],
      [50, -424],
      [24, -432],
      [34, -440],
    ];
    const curve = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const segs = 560;
    const points = curve.getPoints(segs);
    this.routeSamples = curve.getPoints(140);

    // 4-vertex cross-section (left skirt, left deck, right deck, right skirt) so the road
    // sits solidly embedded into rocky slopes with zero air gaps and zero terrain clipping!
    const verts = [];
    const colors = [];
    const indices = [];
    const cValleyRoad = new THREE.Color(0x746d5c);
    const cStoneRoad = new THREE.Color(0x82817e);
    const cSnowRoad = new THREE.Color(0xc2cde0);
    const cSkirtDark = new THREE.Color(0x363c4b);
    const cSkirtSnow = new THREE.Color(0x8292b0);
    const colTmp = new THREE.Color();

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = points[i];
      const tangent = curve.getTangent(u);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const halfW = THREE.MathUtils.lerp(1.9, 1.32, smooth(0.35, 0.92, u));
      const skirtW = halfW + 2.0;

      const lx = p.x - normal.x * halfW;
      const lz = p.z - normal.z * halfW;
      const rx = p.x + normal.x * halfW;
      const rz = p.z + normal.z * halfW;

      const slx = p.x - normal.x * skirtW;
      const slz = p.z - normal.z * skirtW;
      const srx = p.x + normal.x * skirtW;
      const srz = p.z + normal.z * skirtW;

      const hC = valleyHeight(p.x, p.z);
      const hL = valleyHeight(lx, lz);
      const hR = valleyHeight(rx, rz);
      const deckY = Math.max(hC, hL, hR) + 0.72;

      const snowT = smooth(112, 165, deckY);
      const stoneT = smooth(24, 65, deckY);
      colTmp.copy(cValleyRoad).lerp(cStoneRoad, stoneT).lerp(cSnowRoad, snowT);
      const deckR = colTmp.r, deckG = colTmp.g, deckB = colTmp.b;

      const skirtCol = cSkirtDark.clone().lerp(cSkirtSnow, snowT * 0.75);

      // 0: outer left skirt, 1: left deck edge, 2: right deck edge, 3: outer right skirt
      verts.push(
        slx, Math.min(valleyHeight(slx, slz) - 2.6, deckY - 3.6), slz,
        lx, deckY, lz,
        rx, deckY, rz,
        srx, Math.min(valleyHeight(srx, srz) - 2.6, deckY - 3.6), srz
      );
      colors.push(
        skirtCol.r, skirtCol.g, skirtCol.b,
        deckR, deckG, deckB,
        deckR, deckG, deckB,
        skirtCol.r, skirtCol.g, skirtCol.b
      );

      if (i < segs) {
        const k = i * 4;
        const kn = (i + 1) * 4;
        for (let s = 0; s < 3; s++) {
          indices.push(k + s, kn + s, k + s + 1, k + s + 1, kn + s, kn + s + 1);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.group.add(
      new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.94,
          side: THREE.DoubleSide,
        })
      )
    );

    // 28 warm golden twilight lanterns lining the winding switchbacks up to the Great Lantern Tree
    const lampCount = 28;
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 3.8, 6), material(0x283534), lampCount);
    const bulbs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.58, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0b4, fog: false }),
      lampCount
    );
    const o = new THREE.Object3D();
    for (let i = 0; i < lampCount; i++) {
      const u = (i + 0.7) / (lampCount + 0.6);
      const p = curve.getPoint(u);
      const tangent = curve.getTangent(u);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const side = i % 2 === 0 ? 2.4 : -2.4;
      const lx = p.x + normal.x * side;
      const lz = p.z + normal.z * side;
      const ly = Math.max(valleyHeight(lx, lz), valleyHeight(p.x, p.z)) + 0.5;
      o.position.set(lx, ly + 1.9, lz);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      posts.setMatrixAt(i, o.matrix);

      o.position.set(lx, ly + 4.0, lz);
      o.updateMatrix();
      bulbs.setMatrixAt(i, o.matrix);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: 0xffd06e,
          transparent: true,
          opacity: 0.84,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        })
      );
      halo.position.set(lx, ly + 4.0, lz);
      const haloSize = 5.4 + u * 5.2;
      halo.scale.set(haloSize, haloSize, 1);
      this.group.add(halo);
      this.routeLanterns.push({ sprite: halo, baseScale: haloSize, phase: i * 1.13 });
    }
    this.group.add(posts, bulbs);
  }

  nearRoute(x, z, clearance = 8.5) {
    if (!this.routeSamples) return false;
    const c2 = clearance * clearance;
    for (let i = 0; i < this.routeSamples.length; i++) {
      const p = this.routeSamples[i];
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < c2) return true;
    }
    return false;
  }

  planForestPlacements() {
    this.pineTallSlots = [];
    this.pineSnowSlots = [];
    this.oakSlots = [];
    this.farPineSlots = [];
    const random = this.random;

    // 1. Curated storybook village oaks framing Willowmere & meadow clearings (echoing art/panorama.jpeg)
    const heroOaks = [
      [30, -14, 9.6],
      [34, 15, 9.0],
      [-31, 18, 9.4],
      [-34, -9, 10.2],
      [25, -36, 9.2],
      [-28, -34, 8.8],
      [42, -55, 10.6],
      [-40, -52, 9.8],
      [52, 24, 10.2],
      [-48, 28, 10.4],
      [62, -18, 11.2],
      [-58, -22, 10.8],
      [18, -118, 10.5],
      [-24, -124, 10.2],
    ];
    for (const [x, z, s] of heroOaks) {
      const y = valleyHeight(x, z);
      this.oakSlots.push({ x, y: y - 0.4, z, s, rot: (random() - 0.5) * 0.42, tint: random() });
    }

    // 2. Hero framing Meshy alpine pines around Willowmere perimeter (replacing old cartoon bubble ring!)
    //    and framing the bottom-right & bottom-left foreground slopes of the panorama vista
    const perimeterPines = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + (random() - 0.5) * 0.08;
      const r = 30 + random() * 19;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      // Keep north playable corridor, south camera approach & stream clear
      if (z < -18 && Math.abs(x) < 16) continue;
      if (z > 13 && Math.abs(x) < 22) continue;
      if (Math.abs(x - this.riverX(z)) < 5.5) continue;
      perimeterPines.push([x, z, 8.2 + random() * 5.6]);
    }
    // Foreground right & left framing alpine spruce clusters (clear of camera flight (67,82,190)->(11,28,32))
    const framingPines = [
      [118, 88, 14.5], [134, 72, 16.0], [148, 96, 15.2], [108, 112, 13.5],
      [126, 128, 15.8], [154, 118, 16.5], [168, 80, 14.8], [100, 66, 13.2],
      [116, 46, 14.0], [138, 42, 15.5], [160, 52, 14.2], [92, 42, 12.6],
      [-64, 86, 14.2], [-82, 74, 15.6], [-96, 98, 14.8], [-54, 108, 13.0],
      [-74, 118, 15.0], [-108, 66, 15.2], [-44, 64, 12.4], [-86, 46, 13.8],
    ];
    for (const [x, z, s] of [...perimeterPines, ...framingPines]) {
      const y = valleyHeight(x, z);
      this.pineTallSlots.push({ x, y: y - 0.65, z, s, rot: random() * 6.28, tint: random() });
    }

    // 3. Scatter lush, dense alpine forest across valley floor & mountain foothills BELOW the alpine treeline!
    //    Above y ≈ 56, pure craggy rock & snow peaks rise cleanly without stray polka-dot trees,
    //    leaving the Great Summit Lantern Tree as the lone sacred tree above the snowline (matching art/panorama.jpeg!).
    let attempts = 0;
    const maxNearTall = 2250;
    const maxNearSnow = 520;
    const maxFarLod = 1800;

    while (
      (this.pineTallSlots.length < maxNearTall ||
        this.pineSnowSlots.length < maxNearSnow ||
        this.farPineSlots.length < maxFarLod) &&
      attempts++ < 95000
    ) {
      const x = (random() - 0.5) * 1160;
      const z = 195 - random() * 820;
      const y = valleyHeight(x, z);

      // Clean alpine treeline: dense dark forest up to y ≈ 56 (slightly higher in sheltered gullies),
      // ZERO stray trees high up on the bare snowy alpine peaks!
      const treeline = 52 + noise(x * 0.7, z * 0.7) * 9;
      if (y > treeline) continue;

      // Keep playable Willowmere, Forest, Sunken Bridges basin, river, and winding switchback road clear
      if (Math.hypot(x, z) < 40) continue;
      if (Math.abs(x) < 46 && z < -45 && z > -104) continue;
      if (z > -195 && Math.abs(x - this.riverX(z)) < 7.5) continue;
      if (this.nearRoute(x, z, 8.8)) continue;
      // Keep the camera flight corridor from (67,82,190) to (10.7,28,32) clean right underneath
      if (z > 42 && x > 22 && x < 86) continue;

      // Subtle meadow breathing pockets right near the foreground/village, continuous lush pine canopy across hills
      const grove = noise(x * 0.45, z * 0.45);
      if (z > -130 && Math.abs(x) < 110 && grove < -0.55 && random() < 0.55) continue;

      const camDist = Math.hypot(x - 67, z - 190);
      const isSnowZone = y > 38;
      const s = 8.4 + random() * 9.2;
      const slot = { x, y: y - 0.75, z, s, rot: random() * 6.28, tint: random() };

      // Strict distance boundary: NEVER allow primitive farPineSlots anywhere near foreground or midground!
      const isMeshyZone = z > -330 || camDist < 480;
      if (isMeshyZone) {
        if (isSnowZone) {
          if (this.pineSnowSlots.length < maxNearSnow) this.pineSnowSlots.push(slot);
        } else {
          if (this.pineTallSlots.length < maxNearTall) this.pineTallSlots.push(slot);
        }
      } else if (this.farPineSlots.length < maxFarLod && z <= -330 && camDist >= 480) {
        this.farPineSlots.push({ ...slot, snow: isSnowZone });
      }
    }
  }

  // Far-distance twilight spruce LOD (strictly >460u from camera behind valley mist)
  buildFallbackForest() {
    this.fallbackForest = new THREE.Group();
    this.group.add(this.fallbackForest);

    const farCount = this.farPineSlots.length;
    if (!farCount) return;

    const tierGeos = [
      new THREE.ConeGeometry(0.36, 0.46, 7),
      new THREE.ConeGeometry(0.28, 0.40, 7),
      new THREE.ConeGeometry(0.19, 0.34, 7),
    ];
    tierGeos[0].translate(0, 0.38, 0);
    tierGeos[1].translate(0, 0.62, 0);
    tierGeos[2].translate(0, 0.84, 0);

    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.085, 0.24, 5), material(0x2d2c28), farCount);
    const tierMeshes = tierGeos.map(g => new THREE.InstancedMesh(g, material(0xffffff, { roughness: 0.94 }), farCount));
    const o = new THREE.Object3D();
    const palette = [0x18302c, 0x1d3832, 0x223f37, 0x1a3330];

    for (let i = 0; i < farCount; i++) {
      const t = this.farPineSlots[i];
      const baseCol = new THREE.Color(palette[i % palette.length]).offsetHSL((t.tint - 0.5) * 0.02, 0, (t.tint - 0.5) * 0.02);
      o.position.set(t.x, t.y + t.s * 0.12, t.z);
      o.rotation.set(0, t.rot, 0);
      o.scale.set(t.s, t.s, t.s);
      o.updateMatrix();
      trunks.setMatrixAt(i, o.matrix);

      o.position.set(t.x, t.y, t.z);
      o.updateMatrix();
      for (let k = 0; k < 3; k++) {
        tierMeshes[k].setMatrixAt(i, o.matrix);
        const c = k === 2 && t.snow ? baseCol.clone().lerp(new THREE.Color(0x637a9c), 0.32) : baseCol;
        tierMeshes[k].setColorAt(i, c);
      }
    }
    this.group.add(trunks, ...tierMeshes);
  }

  buildSummitFallback(glow) {
    const y = valleyHeight(35, -445);
    const g = new THREE.Group();
    // Plant deeply into the broad summit plateau so the roots fuse seamlessly into snowy alpine rock
    g.position.set(35, y - 5.5, -445);
    this.group.add(g);
    this.beacon = g;

    // Sculpted snow-capped summit crag knoll directly cradling the Great Lantern Tree roots (zero floating gap!)
    const rockMat = material(0x464d5e, { roughness: 0.95 });
    const snowCapMat = material(0xd2dced, { roughness: 0.92 });
    const rootKnoll = new THREE.Mesh(new THREE.DodecahedronGeometry(14.5, 1), rockMat);
    rootKnoll.scale.set(1.35, 0.52, 1.15);
    rootKnoll.position.set(0, -1.8, 0);
    g.add(rootKnoll);

    const snowMound = new THREE.Mesh(new THREE.DodecahedronGeometry(13.2, 1), snowCapMat);
    snowMound.scale.set(1.28, 0.36, 1.08);
    snowMound.position.set(0, 0.4, 0.4);
    g.add(snowMound);

    for (const [rx, ry, rz, sx, sy, sz] of [
      [-12, -2.5, 4, 8.5, 4.8, 7.2],
      [13, -2.8, 3, 9.0, 4.6, 7.5],
      [2, -3.0, 10, 10.5, 4.4, 6.8],
      [-5, -2.2, -9, 10.0, 5.0, 8.0],
    ]) {
      const crag = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
      crag.position.set(rx, ry, rz);
      crag.scale.set(sx, sy, sz);
      crag.rotation.set(rx * 0.1, rz * 0.1, 0);
      g.add(crag);
    }

    // Warm golden hollow heart-glow nestled in the Great Lantern Tree trunk
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false })
    );
    heart.scale.set(0.85, 1.4, 0.85);
    heart.position.set(-1.3, 8.8, 5.2);
    g.add(heart);

    this.beaconGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0xffd572,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    this.beaconGlow.position.set(-1.3, 9.2, 6.5);
    this.beaconGlow.scale.set(22, 22, 1);
    g.add(this.beaconGlow);

    // Subtle warm crown radiance behind the tree against the starry Milky Way sky
    const crownGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0xffce72,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    crownGlow.position.set(0, 21, -2);
    crownGlow.scale.set(78, 54, 1);
    g.add(crownGlow);

    // 14 hanging golden lanterns suspended beneath the sweeping Great Lantern Tree boughs (scaled for 36u tree)
    const lanternAnchorCoords = [
      [-23.5, 18.2, 1.6, 3.8],
      [-19.2, 17.0, -2.0, 4.3],
      [-14.8, 23.8, 5.0, 4.7],
      [-10.6, 23.0, -3.2, 4.0],
      [-7.0, 25.8, 6.2, 4.5],
      [-2.8, 27.8, 6.5, 5.0],
      [2.5, 27.4, 5.8, 4.6],
      [7.4, 25.0, 4.9, 4.2],
      [11.9, 22.6, -2.8, 4.5],
      [16.0, 21.4, 3.7, 4.0],
      [20.5, 17.0, 2.0, 4.2],
      [24.2, 17.8, -1.2, 3.6],
      [-9.0, 20.2, 7.8, 4.0],
      [9.4, 19.8, 7.2, 4.1],
    ];

    const cordMat = new THREE.MeshBasicMaterial({ color: 0x3b352c, fog: false });
    const lanternCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, fog: false });
    const lanternCapMat = new THREE.MeshBasicMaterial({ color: 0x4b3f2f, fog: false });

    lanternAnchorCoords.forEach(([x, topY, z, cordLen], idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, topY, z);
      g.add(pivot);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, cordLen, 5), cordMat);
      cord.position.y = -cordLen * 0.5;
      pivot.add(cord);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.72, 6), lanternCapMat);
      cap.position.y = -cordLen + 0.3;
      pivot.add(cap);

      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.45, 1.35, 6), lanternCoreMat);
      lantern.position.y = -cordLen - 0.55;
      pivot.add(lantern);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color: 0xffcb66,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        })
      );
      halo.position.y = -cordLen - 0.55;
      halo.scale.set(7.8, 7.8, 1);
      pivot.add(halo);

      this.summitLanterns.push({ pivot, halo, phase: idx * 0.87 });
    });
  }

  async loadEnvironmentAssets(glow) {
    // Skip GLB network loading in Node unit tests where window/fetch of local assets isn't available
    if (typeof window === 'undefined') return false;
    const base = import.meta.env?.BASE_URL ?? './';
    const loader = new GLTFLoader();
    try {
      const [summitGltf, pineTallGltf, pineSnowGltf, oakGltf] = await Promise.all([
        loader.loadAsync(`${base}assets/environment/summit-tree.glb`),
        loader.loadAsync(`${base}assets/environment/pine-tall.glb`),
        loader.loadAsync(`${base}assets/environment/pine-snow.glb`),
        loader.loadAsync(`${base}assets/environment/village-oak.glb`),
      ]);

      // 1. Mount hero Great Summit Lantern Tree rooted cleanly in the summit snow-rock knoll (36u tall x ~56u wide)
      const summitRoot = summitGltf.scene;
      summitRoot.scale.setScalar(36);
      summitRoot.traverse(o => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = true;
          if (o.material) {
            o.material.fog = true;
            o.material.roughness = Math.max(o.material.roughness ?? 0.85, 0.82);
          }
        }
      });
      this.beacon.add(summitRoot);

      // 2. Mount instanced Meshy alpine pines & storybook village oaks
      const mountInstanced = (gltfScene, slots, { xScale = 1, zScale = 1, tintPalette }) => {
        if (!slots.length) return;
        const primary = extractPrimaryMesh(gltfScene);
        if (!primary) return;
        const mat = primary.material.clone();
        mat.roughness = Math.max(mat.roughness ?? 0.88, 0.84);
        const inst = new THREE.InstancedMesh(primary.geometry, mat, slots.length);
        inst.castShadow = false;
        inst.receiveShadow = true;
        const o = new THREE.Object3D();
        const col = new THREE.Color();
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          const wJitter = 0.94 + s.tint * 0.16;
          o.position.set(s.x, s.y, s.z);
          o.rotation.set(0, s.rot, 0);
          o.scale.set(s.s * xScale * wJitter, s.s, s.s * zScale * wJitter);
          o.updateMatrix();
          inst.setMatrixAt(i, o.matrix);
          col.setHex(tintPalette[i % tintPalette.length]).offsetHSL((s.tint - 0.5) * 0.018, 0, (s.tint - 0.5) * 0.045);
          inst.setColorAt(i, col);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        this.group.add(inst);
      };

      mountInstanced(pineTallGltf.scene, this.pineTallSlots, {
        xScale: 1.08,
        zScale: 1.08,
        tintPalette: [0xc6dbd4, 0xb8d0c8, 0xd4e2dc, 0xaec8c0],
      });
      mountInstanced(pineSnowGltf.scene, this.pineSnowSlots, {
        xScale: 1.08,
        zScale: 1.08,
        tintPalette: [0xdce6f2, 0xcfdced, 0xe8eff8],
      });
      mountInstanced(oakGltf.scene, this.oakSlots, {
        zScale: 0.92,
        tintPalette: [0xd0dec8, 0xc2d4bc, 0xdce4ce],
      });

      return true;
    } catch (err) {
      console.warn('Could not load Meshy environment assets; keeping fallback trees.', err);
      return false;
    }
  }

  buildAtmosphere() {
    const cloud = softCloud();
    // Layered painterly silver-indigo valley mist weaving between pine ridges and mountain foothills
    for (let i = 0; i < 64; i++) {
      const x = (this.random() - 0.5) * 820;
      const z = -75 - this.random() * 520;
      const y = valleyHeight(x, z) + 5 + this.random() * 16;
      const isLeft = x < -60;
      const tint = isLeft ? 0xb6bcdc : 0x90a4cb;
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: cloud,
          color: tint,
          transparent: true,
          opacity: 0.14 + this.random() * 0.17,
          depthWrite: false,
          fog: false,
        })
      );
      s.position.set(x, y, z);
      s.scale.set(92 + this.random() * 145, 16 + this.random() * 26, 1);
      this.group.add(s);
      this.mist.push({ sprite: s, x, z, phase: this.random() * 6.28 });
    }

    for (let i = 0; i < 8; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-0.8, 0, 0),
        new THREE.Vector3(0, -0.16, 0),
        new THREE.Vector3(0.8, 0, 0),
      ]);
      const bird = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x3b4462, transparent: true, opacity: 0.5 }));
      bird.position.set(-35 + i * 5, 63 + Math.sin(i) * 4, -100 - i * 9);
      this.group.add(bird);
      this.birds.push({ bird, x: bird.position.x, z: bird.position.z, phase: i });
    }
  }

  update(time, camera, motion = 1) {
    this.skyUniforms.time.value = time * motion;
    this.sky.position.copy(camera.position);
    this.riverMaterial.uniforms.time.value = time * motion;

    // Gentle warm pulse on the Great Lantern Tree heart and hanging canopy lanterns
    this.beaconGlow.material.opacity = 0.76 + Math.sin(time * 1.1) * 0.11 * motion;
    for (const l of this.summitLanterns) {
      l.pivot.rotation.z = Math.sin(time * 0.85 + l.phase) * 0.065 * motion;
      l.pivot.rotation.x = Math.cos(time * 0.65 + l.phase) * 0.04 * motion;
      l.halo.material.opacity = 0.80 + Math.sin(time * 2.1 + l.phase) * 0.12 * motion;
    }
    for (const rl of this.routeLanterns) {
      const pulse = 0.92 + Math.sin(time * 1.8 + rl.phase) * 0.08 * motion;
      rl.sprite.scale.set(rl.baseScale * pulse, rl.baseScale * pulse, 1);
    }

    for (const m of this.mist) {
      m.sprite.position.x = m.x + Math.sin(time * 0.025 + m.phase) * 10 * motion;
    }
    for (const { bird, x, z, phase } of this.birds) {
      bird.position.x = x + Math.sin(time * 0.045 + phase) * 12 * motion;
      bird.position.z = z + Math.cos(time * 0.035 + phase) * 6 * motion;
      const p = bird.geometry.attributes.position;
      p.setY(0, Math.sin(time * 2.1 + phase) * 0.25 * motion);
      p.setY(2, Math.sin(time * 2.1 + phase) * 0.25 * motion);
      p.needsUpdate = true;
    }
  }
}
