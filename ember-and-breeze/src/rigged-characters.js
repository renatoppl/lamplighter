import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { isMobileDevice } from './mobile.js';
import { loadGLB } from './asset-cache.js';

const IDLE_YAW_OFFSET = 0.76; // Compensates for Mixamo Idle's -43.5 deg root stance yaw
const PALM_GRIP_LOCAL = new THREE.Vector3(0.0, 0.126, 0.048);
const _cageWorld = new THREE.Vector3();

function prepShadows(root) {
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
        if (m) m.shadowSide = THREE.FrontSide;
      }
    }
  });
}

function buildStaffProp(staffTemplate, glowTexture) {
  // Built in character-space units (inherits clonedScene scale when parented to LeftHand)
  const group = new THREE.Group();
  const meshRoot = staffTemplate.clone(true);
  prepShadows(meshRoot);
  const box = new THREE.Box3().setFromObject(meshRoot);
  const size = new THREE.Vector3();
  box.getSize(size);
  const staffHeightCharSpace = 1.707;
  const scale = staffHeightCharSpace / Math.max(size.y, 0.001);
  meshRoot.scale.setScalar(scale);
  // Shift shaft so grip sits at 49% from bottom (keeping smooth wood outside fingers and tip near floor)
  meshRoot.position.y = -(box.min.y + size.y * 0.49) * scale;
  group.add(meshRoot);

  const cageY = (box.max.y - size.y * 0.06) * scale + meshRoot.position.y;
  const flameCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffeba8 })
  );
  flameCore.scale.set(1, 1.65, 1);
  flameCore.position.set(0, cageY, 0);
  group.add(flameCore);

  const flameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffd88a,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  flameSprite.position.set(0, cageY, 0);
  flameSprite.scale.setScalar(0.35);
  group.add(flameSprite);

  return { group, flameCore, flameSprite, cageY };
}

class RiggedActorController {
  constructor(actorRoot, gltf, { isFaun, targetHeight, measuredMinY, measuredHeight, staffTemplate, glowTexture, heroLight = null }) {
    this.actorRoot = actorRoot;
    this.isFaun = isFaun;
    this.heroLight = heroLight;

    // Clone skeleton cleanly so intro cast and gameplay cast animate independently
    const clonedScene = SkeletonUtils.clone(gltf.scene);
    prepShadows(clonedScene);

    const scale = targetHeight / Math.max(measuredHeight, 0.001);
    clonedScene.scale.setScalar(scale);
    clonedScene.position.y = -measuredMinY * scale;

    this.yawGroup = new THREE.Group();
    this.yawGroup.rotation.y = IDLE_YAW_OFFSET;
    this.yawGroup.add(clonedScene);
    actorRoot.add(this.yawGroup);

    this.mixer = new THREE.AnimationMixer(clonedScene);
    this.actions = {};
    for (const clip of gltf.animations) {
      this.actions[clip.name] = this.mixer.clipAction(clip);
    }

    this.state = 'Idle';
    this.oneShot = null;
    this.oneShotTimer = 0;
    this.staffPulse = 0;
    this.leftHand = null;
    this.staff = null;

    if (!isFaun && staffTemplate) {
      clonedScene.traverse(o => {
        if (!o.isBone) return;
        const bn = o.name.replace(/:/g, '');
        if (/LeftHand$/i.test(bn)) this.leftHand = o;
      });
      if (this.leftHand) {
        this.staff = buildStaffProp(staffTemplate, glowTexture);
        // Seat directly inside the curled palm pocket; +90 deg Z maps staff +Y to LeftHand -X (pinky->index)
        this.staff.group.position.copy(PALM_GRIP_LOCAL);
        this.staff.group.rotation.set(0, 0, Math.PI / 2);
        this.leftHand.add(this.staff.group);
      }
    }

    // Hide the procedural placeholder geometry once the rigged mesh is mounted
    if (actorRoot.userData.body) {
      actorRoot.userData.body.visible = false;
    }

    // Start cleanly in Idle
    if (this.actions.Idle) {
      this.actions.Idle.reset().play();
    }
    this.mixer.update(0.01);
    this.updateStaff(0);
  }

  setState(name, { fade = 0.22, timeScale = 1, loop = true } = {}) {
    if (!this.actions[name]) return;
    if (this.state === name && this.actions[name].isRunning()) {
      this.actions[name].setEffectiveTimeScale(timeScale);
      return;
    }
    const next = this.actions[name];
    for (const [key, action] of Object.entries(this.actions)) {
      if (key !== name && action.isRunning()) {
        action.fadeOut(fade);
      }
    }
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1);
    next.fadeIn(fade);
    next.play();
    this.state = name;
  }

  triggerOneShot(name, { timeScale = 1.15, fade = 0.16 } = {}) {
    const action = this.actions[name];
    if (!action) return;
    this.oneShot = name;
    this.oneShotTimer = action.getClip().duration / timeScale;
    this.setState(name, { fade, timeScale, loop: false });
  }

  pulseStaff(amount = 1.0) {
    this.staffPulse = Math.max(this.staffPulse, amount);
  }

  update(dt, time, { walking = 0, running = false, reducedMotion = false, paused = false } = {}) {
    if (!paused) {
      if (this.oneShot) {
        this.oneShotTimer -= dt;
        // Let intentional player movement smoothly interrupt a finished or mid-action Kindle
        if (this.oneShotTimer <= 0 || (!this.isFaun && walking > 0.35 && this.oneShotTimer < 2.2)) {
          this.oneShot = null;
        }
      }

      if (!this.oneShot) {
        if (walking > 0.12) {
          const clip = running && this.actions.Running ? 'Running' : 'Walking';
          const speedScale = this.isFaun ? 1.05 : 1.15;
          this.setState(clip, { fade: 0.2, timeScale: speedScale, loop: true });
        } else {
          this.setState('Idle', { fade: 0.25, timeScale: reducedMotion ? 0.25 : 1, loop: true });
        }
      }

      this.mixer.update(dt);
    }

    // Smoothly compensate for Mixamo Idle's angled stance so every state faces forward
    const targetYaw = this.state === 'Idle' ? IDLE_YAW_OFFSET : 0;
    this.yawGroup.rotation.y = THREE.MathUtils.damp(this.yawGroup.rotation.y, targetYaw, 10, Math.max(dt, 0.001));

    if (this.staffPulse > 0) {
      this.staffPulse = Math.max(0, this.staffPulse - dt * 0.9);
    }
    this.updateStaff(time);
  }

  updateStaff(time) {
    if (!this.staff) return;
    const pulse = 0.92 + Math.sin(time * 5.2) * 0.08;
    const boost = (this.state === 'Kindle' ? 1.5 : 1.0) + this.staffPulse * 0.7;
    this.staff.flameSprite.scale.setScalar(0.35 * pulse * boost);
    this.staff.flameSprite.material.opacity = Math.min(1, 0.75 * boost);
    this.staff.flameCore.scale.set(1 * (0.95 + 0.1 * boost), 1.65 * (0.95 + 0.1 * boost), 1 * (0.95 + 0.1 * boost));

    // Keep the gameplay hero lantern PointLight anchored to the brass cage
    if (this.heroLight) {
      this.actorRoot.updateMatrixWorld(true);
      this.staff.flameCore.getWorldPosition(_cageWorld);
      this.actorRoot.worldToLocal(_cageWorld);
      this.heroLight.position.copy(_cageWorld);
      this.heroLight.intensity = 7.5 * pulse * boost;
    }
  }
}

export async function loadRiggedCast(world) {
  if (typeof window === 'undefined') return false;
  // Mobile loads 1024px/512px JPEG GLBs (~5.3 MB, 5.5x less VRAM); desktop keeps full 2048px originals.
  const dir = isMobileDevice() ? 'assets/characters/mobile' : 'assets/characters';
  try {
    const [llGltf, staffGltf, pipGltf] = await Promise.all([
      loadGLB(`${dir}/lamplighter.glb`),
      loadGLB(`${dir}/staff.glb`),
      loadGLB(`${dir}/pip.glb`),
    ]);

    const llOpts = {
      isFaun: false,
      targetHeight: 3.0915,
      measuredMinY: -0.0089,
      measuredHeight: 1.8521,
      staffTemplate: staffGltf.scene,
      glowTexture: world.texture,
    };
    const pipOpts = {
      isFaun: true,
      targetHeight: 2.15,
      measuredMinY: 0.0,
      measuredHeight: 1.8603,
      staffTemplate: null,
      glowTexture: world.texture,
    };

    world.hero.userData.rig = new RiggedActorController(world.hero, llGltf, { ...llOpts, heroLight: world.heroLight });
    world.introHero.userData.rig = new RiggedActorController(world.introHero, llGltf, llOpts);
    world.pip.userData.rig = new RiggedActorController(world.pip, pipGltf, pipOpts);
    world.introPip.userData.rig = new RiggedActorController(world.introPip, pipGltf, pipOpts);
    return true;
  } catch (err) {
    console.warn('Could not load rigged Meshy characters; using procedural fallback.', err);
    return false;
  }
}
