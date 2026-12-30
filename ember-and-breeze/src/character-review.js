import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {isMobileDevice} from './mobile.js';

// Standalone Meshy character & asset studio. No World, puzzle state, controls or save code is imported.
const MOBILE=isMobileDevice();
const CHAR_DIR=MOBILE?'assets/characters/mobile':'assets/characters';
const $=id=>document.getElementById(id), canvas=$('review-canvas');
const renderer=new THREE.WebGLRenderer({canvas,antialias:!MOBILE,powerPreference:MOBILE?'default':'high-performance'});
renderer.setPixelRatio(MOBILE?Math.min(devicePixelRatio,1.25):Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=!MOBILE;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(32,1,.01,100);
scene.background=new THREE.Color(0x29332d);scene.fog=new THREE.Fog(0x29332d,8,18);
const orbit=new OrbitControls(camera,canvas);orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.minDistance=.5;orbit.maxDistance=10;orbit.maxPolarAngle=Math.PI*.93;
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(800,600),.48,.6,.85);composer.addPass(bloom);composer.addPass(new OutputPass());
const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x424b40,roughness:.94}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const hemi=new THREE.HemisphereLight(0xe0e8ee,0x9b9e86,1.6);scene.add(hemi);
RectAreaLightUniformsLib.init();const softbox=new THREE.RectAreaLight(0xffead2,5,4,4);softbox.position.set(-3,5,5);softbox.lookAt(0,1.5,0);scene.add(softbox);
const key=new THREE.DirectionalLight(0xffead2,.45);key.position.set(-3,6,5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-3,right:3,top:4,bottom:-2,near:.1,far:18});key.shadow.normalBias=.003;key.shadow.bias=-.00004;key.shadow.radius=4;scene.add(key);
const fill=new THREE.DirectionalLight(0xa8c3da,.9);fill.position.set(3,2,4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xf3e6c8,1.5);rim.position.set(1,4,-3);scene.add(rim);

const BASE=import.meta.env?.BASE_URL??'./';
const assetUrl=p=>`${BASE}${p.replace(/^\/+/,'')}`;

const WORLD_ASSETS={
  'cottage-tall':{label:'Tall Cottage',eyebrow:'02 / WILLOWMERE VILLAGE',path:'assets/village/cottage-tall.glb',targetHeight:3.1,subtitle:'Willowmere · Meshy two-story timber cottage'},
  'cottage-cozy':{label:'Cozy Cottage',eyebrow:'02 / WILLOWMERE VILLAGE',path:'assets/village/cottage-cozy.glb',targetHeight:2.6,subtitle:'Willowmere · Meshy thatched stone cottage'},
  'village-lamp':{label:'Village Lamp',eyebrow:'02 / WILLOWMERE VILLAGE',path:'assets/village/village-lamp.glb',targetHeight:3.0,subtitle:'Willowmere · Meshy forged-iron lantern post'},
  'stone-bridge':{label:'Stone Bridge',eyebrow:'02 / WILLOWMERE VILLAGE',path:'assets/village/stone-bridge.glb',targetHeight:1.6,subtitle:'Willowmere · Meshy mossy stone arch bridge'},
  'summit-tree':{label:'Summit Tree',eyebrow:'03 / ENVIRONMENT',path:'assets/environment/summit-tree.glb',targetHeight:3.1,subtitle:'Great Beacon · Meshy summit lantern tree'},
  'village-oak':{label:'Village Oak',eyebrow:'03 / ENVIRONMENT',path:'assets/environment/village-oak.glb',targetHeight:3.1,subtitle:'Willowmere · Meshy storybook oak tree'},
  'pine-tall':{label:'Alpine Pine',eyebrow:'03 / ENVIRONMENT',path:'assets/environment/pine-tall.glb',targetHeight:3.2,subtitle:'Whispering Forest · Meshy alpine pine'},
  'pine-snow':{label:'Snow Pine',eyebrow:'03 / ENVIRONMENT',path:'assets/environment/pine-snow.glb',targetHeight:3.2,subtitle:'Alpine Valley · Meshy snow-dusted pine'},
  'temple-exterior':{label:'Temple Ruin',eyebrow:'04 / GOTHIC TEMPLE',path:'assets/temple/temple-exterior.glb',targetHeight:3.0,subtitle:'Willowmere West · Meshy ruined Gothic temple exterior'},
  'gothic-pillar':{label:'Gothic Pillar',eyebrow:'04 / GOTHIC TEMPLE',path:'assets/temple/gothic-pillar.glb',targetHeight:3.3,subtitle:'Gothic Temple · Meshy clustered stone column'},
  'candelabra':{label:'Candelabra',eyebrow:'04 / GOTHIC TEMPLE',path:'assets/temple/candelabra.glb',targetHeight:3.0,subtitle:'Gothic Temple · Meshy wrought-iron standing candelabra'},
  'sanctuary-table':{label:'Star Table',eyebrow:'04 / GOTHIC TEMPLE',path:'assets/temple/sanctuary-table.glb',targetHeight:1.9,subtitle:'Gothic Temple · Meshy carved sanctuary stone table'},
};
const worldAssetCache={};

const loader=new GLTFLoader();
let riggedLamplighter,riggedFaun,staffRigGroup,staffFlameSprite,staffLight;
let lamplighterMixer,faunMixer,lamplighterActions={},faunActions={},lamplighterActiveClip='Idle',faunActiveClip='Idle';
let lamplighterLeftHand=null;
let lamplighterSkeletonHelper=null,faunSkeletonHelper=null;
let riggedManifest={lamplighterRigged:{glbBytes:0,staffBytes:0},faunRigged:{glbBytes:0}};
let riggedLamplighterBytes=0,riggedStaffBytes=0,riggedFaunBytes=0,meshyBytes=0;
let riggedLamplighterLoadMs=0,riggedFaunLoadMs=0;

let meshyModel,meshyManifest,meshyLoadMs=0;
let active='meshy-rigged',loading=true,benchmark=null,last=performance.now(),quality=MOBILE?'low':'high',lighting='studio';
if($('quality'))$('quality').value=quality;
const views={front:[0,1.72,7.2], 'three-quarter':[3.5,2.4,6.5], side:[7.2,1.9,0],back:[0,1.9,-7.2],face:[0,2.55,1.70],profile:[-1.75,2.55,.20],hands:[.3,1.8,2.7]};
let currentView='three-quarter';

function updateReference(){
  const box=$('reference-box'), reference=$('reference-image'), caption=$('reference-caption');
  const isWorld=Boolean(WORLD_ASSETS[active]);
  if(box)box.hidden=isWorld;
  if(isWorld)return;
  if(active==='faun-rigged'){
    reference.src=assetUrl('review/refs/faun-ref.jpg');
    reference.alt='Supplied Pip the Faun reference: front, side and back';
    caption.textContent='YOUR ORIGINAL FAUN TURNAROUND';
  }else{
    reference.src=assetUrl('review/refs/lamplighter-ref.jpg');
    reference.alt='Supplied lamplighter reference: front, side and back';
    caption.textContent='YOUR ORIGINAL CHARACTER TURNAROUND';
  }
}

function setView(view){
  currentView=view;
  const isFaun=active==='faun-rigged';
  const isWorld=Boolean(WORLD_ASSETS[active]);
  const face=view==='face'||view==='profile';
  canvas.parentElement.classList.toggle('close-view',face||view==='hands');
  const pos=[...views[view]];
  const targetY=isWorld?1.45:isFaun?(face?1.86:1.18):(face?2.52:1.55);
  if(isFaun){
    if(face){pos[1]=1.88;pos[2]=view==='face'?1.95:pos[2];}
    else{pos[0]*=.82;pos[1]*=.78;pos[2]*=.82;}
  }else if(isWorld&&!face){
    pos[0]*=1.08;pos[1]*=1.05;pos[2]*=1.08;
  }
  camera.position.set(...pos);
  orbit.target.set(0,targetY,0);
  orbit.update();
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  updateReference();
}

function resize(){const r=canvas.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();composer.setSize(r.width,r.height);}
new ResizeObserver(resize).observe(canvas);resize();setView(currentView);

function stats(root){
  let triangles=0,vertices=0,meshes=0;
  const materials=new Set(),textures=new Set();
  root.traverseVisible(o=>{
    if((!o.isMesh&&!o.isSprite)||o.userData.helper)return;
    meshes++;
    if(o.geometry){triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;vertices+=o.geometry.attributes.position.count;}
    for(const m of (Array.isArray(o.material)?o.material:[o.material])){
      materials.add(m);
      for(const k of ['map','normalMap','roughnessMap','metalnessMap'])if(m[k])textures.add(m[k]);
    }
  });
  let textureBytes=0;
  textures.forEach(t=>{if(t.image)textureBytes+=t.image.width*t.image.height*4*4/3;});
  return {triangles:Math.round(triangles),vertices,meshes,materials:materials.size,estimatedTextureMiB:+(textureBytes/1048576).toFixed(2)};
}

function rootFor(name){
  if(name==='meshy-rigged')return riggedLamplighter;
  if(name==='faun-rigged')return riggedFaun;
  if(WORLD_ASSETS[name])return worldAssetCache[name]?.group||null;
  return meshyModel;
}

function playClip(which, clipName){
  const isFaun=which==='faun-rigged';
  const mixer=isFaun?faunMixer:lamplighterMixer;
  const actions=isFaun?faunActions:lamplighterActions;
  if(!mixer)return;
  if(isFaun)faunActiveClip=clipName; else lamplighterActiveClip=clipName;
  if(clipName==='T-Pose'){
    Object.values(actions).forEach(a=>a.stop());
    const root=isFaun?riggedFaun:riggedLamplighter;
    root?.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)o.skeleton.pose();});
  }else if(actions[clipName]){
    const next=actions[clipName];
    Object.entries(actions).forEach(([k,a])=>{if(k!==clipName&&a.isRunning())a.fadeOut(.22);});
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(.22).play();
  }
  const targetWrapper=isFaun?riggedFaun:riggedLamplighter;
  if(targetWrapper)targetWrapper.rotation.y=(clipName==='Idle')?0.76:0;
  renderAnimButtons();
}

function renderAnimButtons(){
  const sec=$('anim-section'), box=$('anim-buttons'), staffRow=$('staff-toggle-row');
  const isRigged=active==='meshy-rigged'||active==='faun-rigged';
  sec.hidden=!isRigged;
  if(!isRigged)return;
  const isFaun=active==='faun-rigged';
  staffRow.style.display=isFaun?'none':'flex';
  const clips=isFaun?[['Idle','Idle'],['Walking','Walk'],['Running','Run'],['Puff','Puff'],['T-Pose','T-Pose']]:[['Idle','Idle'],['Walking','Walk'],['Running','Run'],['Kindle','Kindle (Light)'],['T-Pose','T-Pose']];
  const current=isFaun?faunActiveClip:lamplighterActiveClip;
  box.innerHTML='';
  for(const [id,label] of clips){
    const btn=document.createElement('button');
    btn.textContent=label;
    if(id===current)btn.classList.add('active');
    btn.onclick=()=>playClip(active,id);
    box.appendChild(btn);
  }
}

function updateSkeletonVisibility(){
  const show=$('show-skeleton').checked;
  if(lamplighterSkeletonHelper)lamplighterSkeletonHelper.visible=show&&active==='meshy-rigged';
  if(faunSkeletonHelper)faunSkeletonHelper.visible=show&&active==='faun-rigged';
}

async function ensureWorldAsset(name){
  if(worldAssetCache[name])return worldAssetCache[name];
  const spec=WORLD_ASSETS[name];
  const status=$('load-status');
  status.textContent=`Loading ${spec.label}…`;
  status.classList.remove('loaded');
  const t0=performance.now();
  const url=assetUrl(spec.path);
  const res=await fetch(url,{cache:'no-store'});
  if(!res.ok)throw new Error(`${spec.label} HTTP ${res.status}`);
  const buf=await res.arrayBuffer();
  const dir=url.slice(0,url.lastIndexOf('/')+1);
  const gltf=await loader.parseAsync(buf,dir);
  const group=new THREE.Group();
  const model=gltf.scene;
  prepShadows(model);
  const box=new THREE.Box3().setFromObject(model);
  const size=new THREE.Vector3(), center=new THREE.Vector3();
  box.getSize(size);box.getCenter(center);
  const scale=spec.targetHeight/Math.max(size.y,.001);
  model.scale.setScalar(scale);
  model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
  if($('wireframe').checked){
    model.traverse(o=>{if(o.isMesh&&!o.userData.helper)for(const m of(Array.isArray(o.material)?o.material:[o.material]))m.wireframe=true;});
  }
  group.add(model);
  group.visible=false;
  scene.add(group);
  const entry={group,bytes:buf.byteLength,loadMs:performance.now()-t0};
  worldAssetCache[name]=entry;
  status.classList.add('loaded');
  return entry;
}

let faunPromise=null, meshyPromise=null;

async function ensureFaun(){
  if(riggedFaun)return riggedFaun;
  if(faunPromise)return faunPromise;
  faunPromise=(async()=>{
    const status=$('load-status');
    status.textContent='Loading Pip the Faun…';
    status.classList.remove('loaded');
    const t0=performance.now();
    const res=await fetch(assetUrl(`${CHAR_DIR}/pip.glb`),{cache:'no-store'});
    if(!res.ok)throw new Error('Rigged Faun HTTP '+res.status);
    const buf=await res.arrayBuffer();
    riggedFaunBytes=buf.byteLength;
    const fnGltf=await loader.parseAsync(buf,assetUrl(`${CHAR_DIR}/`));
    riggedFaunLoadMs=performance.now()-t0;
    const fnNorm=normalizeCharacter(fnGltf.scene, 2.35, 0.0, 1.8603, 0);
    riggedFaun=fnNorm.wrapper;
    riggedFaun.visible=false;
    if($('wireframe').checked){
      riggedFaun.traverse(o=>{if(o.isMesh&&!o.userData.helper)for(const m of(Array.isArray(o.material)?o.material:[o.material]))m.wireframe=true;});
    }
    scene.add(riggedFaun);
    faunSkeletonHelper=new THREE.SkeletonHelper(fnGltf.scene);
    faunSkeletonHelper.visible=false;
    faunSkeletonHelper.userData.helper=true;
    scene.add(faunSkeletonHelper);
    faunMixer=new THREE.AnimationMixer(fnGltf.scene);
    for(const clip of fnGltf.animations){faunActions[clip.name]=faunMixer.clipAction(clip);}
    playClip('faun-rigged','Idle');
    status.classList.add('loaded');
    return riggedFaun;
  })().catch(err=>{faunPromise=null;throw err;});
  return faunPromise;
}

async function ensureMeshyStatic(){
  if(meshyModel)return meshyModel;
  if(meshyPromise)return meshyPromise;
  meshyPromise=(async()=>{
    const status=$('load-status');
    status.textContent='Loading Meshy Static…';
    status.classList.remove('loaded');
    const t0=performance.now();
    const [mBuf, mMeta]=await Promise.all([
      fetch(assetUrl('review/lamplighter-meshy-v1/lamplighter.glb'),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Meshy Static HTTP '+r.status);return r.arrayBuffer();}),
      fetch(assetUrl('review/lamplighter-meshy-v1/manifest.json'),{cache:'no-store'}).then(r=>r.json()).catch(()=>({glbBytes:0})),
    ]);
    meshyManifest=mMeta;
    meshyBytes=mBuf.byteLength;
    const mGltf=await loader.parseAsync(mBuf,assetUrl('review/lamplighter-meshy-v1/'));
    meshyLoadMs=performance.now()-t0;
    meshyModel=new THREE.Group();const mScene=mGltf.scene;prepShadows(mScene);
    const mBox=new THREE.Box3().setFromObject(mScene);const mSize=new THREE.Vector3();mBox.getSize(mSize);
    const mScale=3.0915/Math.max(mSize.y,.001);mScene.scale.setScalar(mScale);mScene.updateMatrixWorld(true);
    const scaledBox=new THREE.Box3().setFromObject(mScene);mScene.position.y=-scaledBox.min.y;mScene.position.x=.14;
    if($('wireframe').checked){
      mScene.traverse(o=>{if(o.isMesh&&!o.userData.helper)for(const m of(Array.isArray(o.material)?o.material:[o.material]))m.wireframe=true;});
    }
    meshyModel.add(mScene);scene.add(meshyModel);meshyModel.visible=false;
    status.classList.add('loaded');
    return meshyModel;
  })().catch(err=>{meshyPromise=null;throw err;});
  return meshyPromise;
}

async function setModel(name){
  active=name;
  for(const [k,obj] of [['meshy-rigged',riggedLamplighter],['faun-rigged',riggedFaun],['meshy',meshyModel]]){
    if(obj)obj.visible=k===name;
  }
  for(const [k,entry] of Object.entries(worldAssetCache)){
    entry.group.visible=k===name;
  }
  if(name==='faun-rigged'){
    try{
      const faun=await ensureFaun();
      if(active!==name)return;
      faun.visible=true;
    }catch(error){
      $('load-status').textContent='Could not load Pip the Faun.';
      console.error(error);
      return;
    }
  }else if(name==='meshy'){
    try{
      const stat=await ensureMeshyStatic();
      if(active!==name)return;
      stat.visible=true;
    }catch(error){
      $('load-status').textContent='Could not load Meshy Static.';
      console.error(error);
      return;
    }
  }else if(WORLD_ASSETS[name]){
    try{
      const entry=await ensureWorldAsset(name);
      if(active!==name)return;
      entry.group.visible=true;
    }catch(error){
      $('load-status').textContent=`Could not load ${WORLD_ASSETS[name].label}.`;
      console.error(error);
      return;
    }
  }
  if(staffRigGroup)staffRigGroup.visible=(name==='meshy-rigged')&&$('show-staff').checked;
  document.querySelectorAll('[data-model]').forEach(b=>b.classList.toggle('active',b.dataset.model===name));
  const worldSpec=WORLD_ASSETS[name];
  if($('panel-eyebrow'))$('panel-eyebrow').textContent=worldSpec?worldSpec.eyebrow:'01 / CHARACTERS';
  $('panel-heading').textContent=worldSpec?worldSpec.label:name==='faun-rigged'?'Pip the Faun':'The lamplighter';
  $('stage-subtitle').textContent=worldSpec?worldSpec.subtitle:name==='faun-rigged'?'Pip the Faun · Meshy 7.5 rigged + Puff animation':name==='meshy-rigged'?'Lamplighter · Meshy 7.5 rigged + separate staff':'Lamplighter · Meshy 7.5 static multi-view';
  updateSkeletonVisibility();
  renderAnimButtons();
  setView(currentView);
  updateStats();
}

function updateStats(){
  if(loading)return;
  const root=rootFor(active);
  if(!root)return;
  const s=stats(root);
  let bytesLabel='—', msLabel='—';
  if(active==='meshy-rigged'){
    const staffBytes=$('show-staff').checked?(riggedStaffBytes||riggedManifest.lamplighterRigged.staffBytes||0):0;
    const bodyBytes=riggedLamplighterBytes||riggedManifest.lamplighterRigged.glbBytes;
    bytesLabel=((bodyBytes+staffBytes)/1048576).toFixed(2)+' MiB';
    msLabel=Math.round(riggedLamplighterLoadMs)+' ms';
  }else if(active==='faun-rigged'){
    const b=riggedFaunBytes||riggedManifest.faunRigged.glbBytes;
    bytesLabel=(b/1048576).toFixed(2)+' MiB';
    msLabel=Math.round(riggedFaunLoadMs)+' ms';
  }else if(active==='meshy'){
    const b=meshyBytes||meshyManifest?.glbBytes||0;
    bytesLabel=(b/1048576).toFixed(2)+' MiB';
    msLabel=Math.round(meshyLoadMs)+' ms';
  }else if(worldAssetCache[active]){
    bytesLabel=(worldAssetCache[active].bytes/1048576).toFixed(2)+' MiB';
    msLabel=Math.round(worldAssetCache[active].loadMs)+' ms';
  }
  $('asset-stats').innerHTML=`<dt>Triangles</dt><dd>${s.triangles.toLocaleString()}</dd><dt>Material slots</dt><dd>${s.materials}</dd><dt>Model draw batches</dt><dd>${s.meshes}</dd><dt>GLB size</dt><dd>${bytesLabel}</dd><dt>Estimated textures¹</dt><dd>${s.estimatedTextureMiB} MiB</dd><dt>GLB fetch + parse²</dt><dd>${msLabel}</dd>`;
}

function setLighting(value){
  lighting=value;const game=value==='game';
  scene.background.set(game?0x243f40:0x29332d);scene.fog.color.copy(scene.background);
  hemi.color.set(game?0xb7d6c4:0xe0e8ee);hemi.groundColor.set(game?0x33492d:0x9b9e86);hemi.intensity=game?2.1:1.6;
  key.color.set(game?0xffd799:0xffead2);key.intensity=game?3.4:.45;softbox.intensity=game?0:5;
  key.position.set(...(game?[-18,29,10]:[-3,6,5]));key.shadow.camera.far=game?90:18;key.shadow.camera.updateProjectionMatrix();
  rim.color.set(game?0x9cd4d4:0xf3e6c8);rim.position.set(...(game?[12,15,-20]:[1,4,-3]));fill.intensity=game?0:.9;
}

function prototypeGlow(){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,250,215,1)');g.addColorStop(.12,'rgba(255,232,165,.72)');g.addColorStop(.4,'rgba(255,205,120,.22)');g.addColorStop(1,'rgba(255,190,100,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}

document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
document.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>setModel(b.dataset.model));
$('lighting').onchange=e=>setLighting(e.target.value);
$('quality').onchange=e=>{quality=e.target.value;renderer.setPixelRatio(quality==='low'?1:Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=quality!=='low';resize();};
$('show-staff').onchange=()=>{if(staffRigGroup)staffRigGroup.visible=(active==='meshy-rigged')&&$('show-staff').checked;updateStats();};
$('show-skeleton').onchange=updateSkeletonVisibility;
$('wireframe').onchange=e=>{for(const root of [riggedLamplighter,riggedFaun,meshyModel,...Object.values(worldAssetCache).map(v=>v.group)])root?.traverse(o=>{if(o.isMesh&&!o.userData.helper)for(const m of(Array.isArray(o.material)?o.material:[o.material]))m.wireframe=e.target.checked;});};

function prepShadows(root){
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;for(const m of(Array.isArray(o.material)?o.material:[o.material]))m.shadowSide=THREE.FrontSide;}});
}

function normalizeCharacter(gltfScene, targetHeight, measuredMinY, measuredHeight, xOffset=0){
  const wrapper=new THREE.Group();
  prepShadows(gltfScene);
  const scale=targetHeight/Math.max(measuredHeight,.001);
  gltfScene.scale.setScalar(scale);
  gltfScene.position.y=-measuredMinY*scale;
  gltfScene.position.x=xOffset;
  wrapper.add(gltfScene);
  return {wrapper, scale};
}

function updateStaffGlow(nowMs){
  if(!staffRigGroup||!staffRigGroup.visible)return;
  const pulse=.92+Math.sin(nowMs*.006)*.08;
  const kindleBoost=lamplighterActiveClip==='Kindle'?1.45:1.0;
  if(staffFlameSprite){
    staffFlameSprite.scale.setScalar(.35*pulse*kindleBoost);
    staffFlameSprite.material.opacity=Math.min(1,.75*kindleBoost);
  }
  if(staffLight){
    staffLight.intensity=2.4*pulse*kindleBoost;
  }
}

try{
  const glowTex=prototypeGlow();
  const rStart=performance.now();
  const [rMeta, llBuf, stBuf]=await Promise.all([
    fetch(assetUrl('assets/characters/manifest.json'),{cache:'no-store'}).then(r=>r.json()),
    fetch(assetUrl(`${CHAR_DIR}/lamplighter.glb`),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Rigged Lamplighter HTTP '+r.status);return r.arrayBuffer();}),
    fetch(assetUrl(`${CHAR_DIR}/staff.glb`),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Staff HTTP '+r.status);return r.arrayBuffer();}),
  ]);
  riggedManifest=rMeta;
  riggedLamplighterBytes=llBuf.byteLength;
  riggedStaffBytes=stBuf.byteLength;
  const [llGltf, stGltf]=await Promise.all([
    loader.parseAsync(llBuf,assetUrl(`${CHAR_DIR}/`)),
    loader.parseAsync(stBuf,assetUrl(`${CHAR_DIR}/`)),
  ]);
  riggedLamplighterLoadMs=performance.now()-rStart;

  // 1. Setup Rigged Lamplighter (measured skinned bounds: minY=-0.0089, H=1.8521 -> target 3.0915)
  const llNorm=normalizeCharacter(llGltf.scene, 3.0915, -0.0089, 1.8521, 0);
  riggedLamplighter=llNorm.wrapper;
  scene.add(riggedLamplighter);
  llGltf.scene.traverse(o=>{
    if(o.isBone&&/LeftHand$/i.test(o.name.replace(/:/g,'')))lamplighterLeftHand=o;
  });
  lamplighterSkeletonHelper=new THREE.SkeletonHelper(llGltf.scene);
  lamplighterSkeletonHelper.visible=false;
  lamplighterSkeletonHelper.userData.helper=true;
  scene.add(lamplighterSkeletonHelper);
  lamplighterMixer=new THREE.AnimationMixer(llGltf.scene);
  for(const clip of llGltf.animations){lamplighterActions[clip.name]=lamplighterMixer.clipAction(clip);}

  // 2. Setup Standalone Staff prop parented directly inside LeftHand palm pocket
  staffRigGroup=new THREE.Group();
  const stScene=stGltf.scene;
  prepShadows(stScene);
  const stBox=new THREE.Box3().setFromObject(stScene);
  const stSize=new THREE.Vector3();stBox.getSize(stSize);
  const stScale=1.707/Math.max(stSize.y,.001);
  stScene.scale.setScalar(stScale);
  stScene.position.y=-(stBox.min.y+stSize.y*.49)*stScale;
  staffRigGroup.add(stScene);
  const cageY=(stBox.max.y-stSize.y*.06)*stScale+stScene.position.y;
  const flameCore=new THREE.Mesh(new THREE.SphereGeometry(.032,16,12),new THREE.MeshBasicMaterial({color:0xffe9a6}));
  flameCore.scale.set(1,1.65,1);flameCore.position.set(0,cageY,0);flameCore.userData.helper=true;
  staffRigGroup.add(flameCore);
  staffFlameSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffd88a,transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending}));
  staffFlameSprite.position.set(0,cageY,0);staffFlameSprite.scale.setScalar(.35);staffFlameSprite.userData.helper=true;
  staffRigGroup.add(staffFlameSprite);
  staffLight=new THREE.PointLight(0xffcb70,2.4,5.5,1.8);
  staffLight.position.set(0,cageY,0);
  staffRigGroup.add(staffLight);
  staffRigGroup.position.set(0.0,0.126,0.048);
  staffRigGroup.rotation.set(0,0,Math.PI/2);
  if(lamplighterLeftHand)lamplighterLeftHand.add(staffRigGroup);else scene.add(staffRigGroup);

  playClip('meshy-rigged','Idle');

  loading=false;$('load-status').classList.add('loaded');setModel('meshy-rigged');
}catch(error){
  $('load-status').textContent='The model could not load. See browser console for details.';
  console.error(error);
}

function percentile(a,p){const b=[...a].sort((x,y)=>x-y);return b[Math.min(b.length-1,Math.floor(b.length*p))];}
function benchmarkControls(disabled){orbit.enabled=!disabled;orbit.enableDamping=!disabled;document.querySelectorAll('button,select,input').forEach(e=>e.disabled=disabled);}
$('benchmark').onclick=async()=>{if(loading||benchmark)return;benchmarkControls(true);$('benchmark').disabled=true;$('benchmark-status').textContent='Loading Meshy Static for comparison…';try{await ensureMeshyStatic();}catch(err){$('benchmark-status').textContent='Could not load Meshy Static.';benchmarkControls(false);return;}setView('three-quarter');$('wireframe').checked=false;for(const root of[riggedLamplighter,riggedFaun,meshyModel])root?.traverse(o=>{if(o.isMesh&&!o.userData.helper)for(const m of(Array.isArray(o.material)?o.material:[o.material]))m.wireframe=false;});benchmark={part:'meshy',warm:45,frames:[],cpu:[],results:{},previous:active,cameraStart:camera.position.toArray(),targetStart:orbit.target.toArray()};await setModel('meshy');$('benchmark-status').textContent='Measuring Meshy Static… keep this tab visible.';};

function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min((now-last)/1000,.05);const dtMs=now-last;last=now;
  if(lamplighterMixer&&active==='meshy-rigged')lamplighterMixer.update(dt);
  if(faunMixer&&active==='faun-rigged')faunMixer.update(dt);
  updateStaffGlow(now);
  orbit.update();
  const t=performance.now();
  renderer.info.autoReset=false;renderer.info.reset();
  if(quality==='high'&&lighting==='game')composer.render();else renderer.render(scene,camera);
  const cpu=performance.now()-t;
  $('render-stats').textContent=`${renderer.info.render.calls} DRAW CALLS · ${renderer.info.render.triangles.toLocaleString()} TRIANGLES`;
  if(benchmark){
    if(document.hidden){benchmark.warm=45;return;}
    if(benchmark.warm>0){benchmark.warm--;return;}
    benchmark.frames.push(dtMs);benchmark.cpu.push(cpu);
    if(benchmark.frames.length>=180){
      benchmark.results[benchmark.part]={...stats(rootFor(benchmark.part)),rafMedianMs:+percentile(benchmark.frames,.5).toFixed(2),rafP95Ms:+percentile(benchmark.frames,.95).toFixed(2),renderSubmissionMedianMs:+percentile(benchmark.cpu,.5).toFixed(2),renderSubmissionP95Ms:+percentile(benchmark.cpu,.95).toFixed(2),sceneDrawCalls:renderer.info.render.calls};
      if(benchmark.part==='meshy'){benchmark.part='meshy-rigged';benchmark.warm=45;benchmark.frames=[];benchmark.cpu=[];setModel('meshy-rigged');$('benchmark-status').textContent='Measuring rigged Meshy Lamplighter…';}
      else{
        const report={cameraStart:benchmark.cameraStart,cameraEnd:camera.position.toArray(),target:benchmark.targetStart,timestamp:new Date().toISOString(),viewport:[canvas.clientWidth,canvas.clientHeight],pixelRatio:renderer.getPixelRatio(),quality,lighting,userAgent:navigator.userAgent,measurements:benchmark.results};
        $('benchmark-report').hidden=false;$('benchmark-report').textContent=JSON.stringify(report,null,2);$('benchmark-status').textContent='Comparison complete · 180 frames per model after warm-up.';benchmarkControls(false);setModel(benchmark.previous);benchmark=null;
      }
    }
  }
}
requestAnimationFrame(frame);
