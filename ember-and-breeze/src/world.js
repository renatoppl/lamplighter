import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { findPath as navigate } from './navigation.mjs';
import { LAMPS } from './puzzle.mjs';
import { buildBridgesScenery, BridgeMechanisms } from './bridges.js';
import { Landscape } from './landscape.js';
import { OpeningFlight, openingPose, portraitPose } from './opening.mjs';
import { createCharacter, animateExpression } from './characters.js';
import { loadRiggedCast } from './rigged-characters.js';
import { createWater } from './water.js';
import { createVillageGroundTextures, createMossyStoneBump, loadVillageAssets } from './village-assets.js';

const C={ground:0x526c48,grass:0x667e47,moss:0x455e3d,bark:0x4b5140,wood:0x5a5140,stone:0x9b9c79,iron:0x344e47,gold:0xe0c18a,plaster:0xc5bfa0,roof:0x3e6258,leaf:0x638566};
let seed=8721;
function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
function between(a,b){return a+rand()*(b-a);}
const matCache=new Map();
function mat(color,roughness=1){const key=color+','+roughness;if(!matCache.has(key))matCache.set(key,new THREE.MeshStandardMaterial({color,roughness}));return matCache.get(key);}
function mesh(geo,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geo,typeof material==='number'?mat(material):material);m.position.set(x,y,z);if(parent)parent.add(m);return m;}
function sphere(parent,x,y,z,sx,sy,sz,color,detail=1){const m=mesh(new THREE.IcosahedronGeometry(1,detail),color,parent,x,y,z);m.scale.set(sx,sy,sz);return m;}
function box(parent,x,y,z,w,h,d,color){return mesh(new THREE.BoxGeometry(w,h,d),color,parent,x,y,z);}
function cyl(parent,x,y,z,r1,r2,h,color,n=10){return mesh(new THREE.CylinderGeometry(r1,r2,h,n),color,parent,x,y,z);}
function lineTube(parent,points,r,color){const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));return mesh(new THREE.TubeGeometry(curve,20,r,6,false),color,parent);}
function beam(parent,a,b,r,color){const v1=new THREE.Vector3(...a),v2=new THREE.Vector3(...b),m=cyl(parent,0,0,0,r,r,v1.distanceTo(v2),color,7);m.position.copy(v1).add(v2).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v2.sub(v1).normalize());return m;}
function glowTexture(){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,250,215,1)');g.addColorStop(.12,'rgba(255,232,165,.65)');g.addColorStop(.4,'rgba(255,205,120,.16)');g.addColorStop(1,'rgba(255,190,100,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}

export class World {
  constructor(canvas){
    this.canvas=canvas;this.time=0;this.started=false;this.reducedMotion=false;this.quality='high';this.lamps=[];this.colliders=[];this.particles=[];this.winds=[];this.waves=[];this.walking=0;this.angle=0;this.goalAngle=0;this.gateOpen=0;this.forestOpen=false;this.spans=[false,false];this.pipBrain=null;this.bloomLevel=0;this.fireflyOffsets=[];this.leafClusters=[];
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x1b2538);this.scene.fog=new THREE.FogExp2(0x243447,.018);this.opening=new OpeningFlight();this.valleyFog=new THREE.Color(0x27304f);this.villageFog=new THREE.Color(0x243447);
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.16;this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.camera=new THREE.PerspectiveCamera(41,1,.1,1800);this.camera.position.set(24,22,34);this.look=new THREE.Vector3(0,1,0);this.camera.lookAt(this.look);
    this.composer=new EffectComposer(this.renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));this.bloom=new UnrealBloomPass(new THREE.Vector2(800,600),.48,.6,.85);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());
    this.texture=glowTexture();this.scene.add(new THREE.HemisphereLight(0x96a8d4,0x293b2f,2.05));
    const sun=new THREE.DirectionalLight(0xffcfa0,3.25);sun.position.set(-22,27,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-30,right:30,top:30,bottom:-30,near:1,far:90});sun.shadow.normalBias=.06;sun.shadow.bias=-.0002;sun.shadow.radius=4;this.scene.add(sun,sun.target);this.sun=sun;
    const rim=new THREE.DirectionalLight(0x88b4dc,1.55);rim.position.set(14,16,-22);this.scene.add(rim);
    this.proceduralVillageGroup=new THREE.Group();this.proceduralVillageGroup.userData.noBatch=true;this.scene.add(this.proceduralVillageGroup);
    this.cottageSpecs=[];this.villageTreeSpecs=[];this.bridgeAnchor=null;this.stoneBump=createMossyStoneBump();
    this.terrain();this.paths();this.water();this.village();this.shrine();this.forest();this.plants();this.details();buildBridgesScenery(this.scene);this.batchScenery();this.landscape=new Landscape(this.scene,this.texture);
    LAMPS.forEach((l,i)=>this.createLamp(l,i));this.hero=this.character(false);this.hero.position.set(0,0,11);this.hero.rotation.y=.3;this.scene.add(this.hero);this.pip=this.character(true);this.pip.position.set(-2,0,12);this.scene.add(this.pip);
    this.introCast=new THREE.Group();this.scene.add(this.introCast);
    this.introHero=this.character(false);this.introHero.position.set(.2,0,11);this.introHero.rotation.y=-.84;
    this.introPip=this.character(true);this.introPip.position.set(1.75,0,11.25);this.introPip.rotation.y=-2.05;
    this.introCast.add(this.introHero,this.introPip);
    const portraitLight=new THREE.PointLight(0xffdca6,4,7,2);portraitLight.position.set(.75,2.5,12);this.introCast.add(portraitLight);
    this.buildMechanics();this.bridges=new BridgeMechanisms(this.scene,this.texture);
    this.heroLight=new THREE.PointLight(0xffdc92,7,6,2);this.heroLight.position.set(.4,2.4,.3);this.hero.add(this.heroLight);
    this.charactersReady=loadRiggedCast(this);this.villageReady=loadVillageAssets(this);
    this.makeFireflies();this.resize();this.raycaster=new THREE.Raycaster();this.floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);this.applyOpeningPose();
    this.marker=new THREE.Mesh(new THREE.RingGeometry(.21,.25,40),new THREE.MeshBasicMaterial({color:0xe9d899,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));this.marker.rotation.x=-Math.PI/2;this.marker.position.y=.08;this.scene.add(this.marker);
  }
  terrain(){
    const geo=new THREE.PlaneGeometry(110,110,70,70);geo.rotateX(-Math.PI/2);const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),distance=Math.hypot(x,z);p.setY(i,z<-23&&Math.abs(x)<14?-.14:-.14+Math.sin(x*.27)*Math.cos(z*.3)*Math.max(0,distance-12)*.024);if(z<-48)p.setY(i,THREE.MathUtils.lerp(-.14,-5,THREE.MathUtils.smoothstep(-z,48,55)));}
    geo.computeVertexNormals();
    const groundTex=createVillageGroundTextures();
    const groundMat=groundTex.map
      ? new THREE.MeshStandardMaterial({map:groundTex.map,bumpMap:groundTex.bumpMap,bumpScale:.24,roughness:.94})
      : new THREE.MeshStandardMaterial({color:C.ground,roughness:1});
    this.ground=mesh(geo,groundMat,this.scene);this.ground.receiveShadow=true;
  }
  batchScenery(){
    const isNoBatch=o=>{let cur=o;while(cur){if(cur.userData?.noBatch)return true;cur=cur.parent;}return false;};
    this.scene.updateMatrixWorld(true);const batches=new Map();
    this.scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||isNoBatch(o)||o===this.gem||o===this.pool||o===this.portal||o.material.transparent||o.material.isShaderMaterial)return;const key=o.material.uuid+','+o.castShadow+','+o.receiveShadow;if(!batches.has(key))batches.set(key,[]);batches.get(key).push(o);});
    for(const group of batches.values()){if(group.length<2)continue;const gs=group.map(o=>{let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);if(!o.material.map)g.deleteAttribute('uv');g.deleteAttribute('color');return g;});const combined=mergeGeometries(gs);if(combined){const m=new THREE.Mesh(combined,group[0].material);m.castShadow=group[0].castShadow;m.receiveShadow=group[0].receiveShadow;this.scene.add(m);group.forEach(o=>{o.removeFromParent();o.geometry.dispose();});}gs.forEach(g=>g.dispose());}
  }
  paths(){
    // Subtle low-profile mossy cobblestone relief accents layered cleanly over the painted cobblestone plaza
    const positions=[];for(let z=-17;z<17;z+=.96){for(let x=-1.1;x<=1.1;x+=.88)positions.push([x+between(-.18,.18),z+between(-.22,.22),between(.19,.30)]);}
    for(let i=0;i<120;i++){const a=rand()*Math.PI*2,r=between(5.8,8.2);positions.push([Math.sin(a)*r,Math.cos(a)*r,between(.19,.31)]);}
    for(let x=-17;x<17;x+=.92){if(Math.abs(x-this.streamX(1.5))<2.8)continue;for(let j=0;j<2;j++)positions.push([x+between(-.18,.18),.95+j*.82,between(.19,.30)]);}
    const g=new THREE.CylinderGeometry(1,1.08,.10,7),stones=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({color:0xffffff,bumpMap:this.stoneBump,bumpScale:.12,roughness:.95}),positions.length),o=new THREE.Object3D();
    positions.forEach(([x,z,s],i)=>{o.position.set(x,-.044+rand()*.014,z);o.rotation.set(0,rand()*6.28,0);o.scale.set(s,between(.14,.26),s*between(.70,1.05));o.updateMatrix();stones.setMatrixAt(i,o.matrix);const c=new THREE.Color([0x7c7f68,0x85846d,0x6e7861,0x8b8870][i%4]);c.offsetHSL(0,0,between(-.06,.05));stones.setColorAt(i,c);});stones.receiveShadow=true;this.scene.add(stones);
    const ring=mesh(new THREE.RingGeometry(8.62,8.74,100),new THREE.MeshStandardMaterial({color:0x62734e,roughness:1,side:THREE.DoubleSide}),this.scene,0,-.025,0);ring.rotation.x=-Math.PI/2;
  }
  streamX(z){return -12.4+Math.sin(z*.15)*1.5;}
  water(){
    const verts=[],uv=[],indices=[];for(let i=0;i<=80;i++){const z=-40+i;const x=this.streamX(z);verts.push(x-1.8,-.07,z,x+1.8,-.07,z);uv.push(0,i/8,1,i/8);if(i<80){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
    this.waterMat=createWater();mesh(geo,this.waterMat,this.scene);
    const bankRockGeo=new THREE.DodecahedronGeometry(1,0);
    const bankRockMat=new THREE.MeshStandardMaterial({color:0xffffff,bumpMap:this.stoneBump,bumpScale:.12,roughness:.94});
    const bankRocks=new THREE.InstancedMesh(bankRockGeo,bankRockMat,130),bo=new THREE.Object3D();
    for(let i=0;i<130;i++){const z=between(-30,29),side=rand()>.5?1:-1;bo.position.set(this.streamX(z)+side*between(1.72,2.15),-.06,z);bo.rotation.set(rand()*2,rand()*6.28,rand()*2);bo.scale.set(between(.24,.62),between(.12,.26),between(.26,.58));bo.updateMatrix();bankRocks.setMatrixAt(i,bo.matrix);bankRocks.setColorAt(i,new THREE.Color([0x5a6d59,0x6c7a67,0x7f826b][i%3]));}bankRocks.receiveShadow=true;this.scene.add(bankRocks);
    this.bridgeAnchor={x:this.streamX(1.5),z:1.5};
    const bridge=new THREE.Group();bridge.position.set(this.streamX(1.5),0,1.5);this.proceduralVillageGroup.add(bridge);
    for(let i=0;i<15;i++){const x=-2.5+i*.35;box(bridge,x,.22+Math.sin((i/14)*Math.PI)*.45,0,.32,.15,2.1, i%3?0x807257:0x958267).receiveShadow=true;}
    for(const z of [-1.03,1.03]){for(const x of [-2.4,-1.2,0,1.2,2.4])cyl(bridge,x,.7+Math.cos(x*.5)*.2,z,.065,.085,1.3,C.wood);lineTube(bridge,[[-2.4,1.15,z],[-1.2,1.55,z],[0,1.65,z],[1.2,1.55,z],[2.4,1.15,z]],.055,0xa79671);}
  }
  cottage(x,z,scale,rotation,roofColor,variant='cozy'){
    this.cottageSpecs.push({x,z,scale,rotation,variant});
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;g.scale.setScalar(scale);this.proceduralVillageGroup.add(g);this.colliders.push({x,z,r:2.4*scale});
    box(g,0,.3,0,4.3,.6,3.7,0x8b8c70).receiveShadow=true;const body=box(g,0,2.1,0,3.9,3.5,3.2,C.plaster);body.castShadow=true;body.receiveShadow=true;
    const roofGeo=new THREE.BufferGeometry();const v=[-2.5,3.6,-2,2.5,3.6,-2,0,5.65,-2,-2.5,3.6,2,2.5,3.6,2,0,5.65,2];roofGeo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));roofGeo.setIndex([0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4]);roofGeo.computeVertexNormals();const roof=mesh(roofGeo,roofColor,g);roof.castShadow=true;
    // Individual courses give the mossy slate roof its scalloped silhouette.
    for(let side of [-1,1])for(let row=0;row<7;row++)for(let col=0;col<9;col++){const t=(row+.5)/7,xx=side*t*2.5,yy=5.69-t*2.05;const tile=box(g,xx,yy,-1.8+col*.45+(row%2)*.05,.49,.075,.48,[roofColor,0x4e7463,0x58796a,0x3d5d52][Math.floor(rand()*4)]);tile.rotation.z=-side*.69;}
    for(const xx of [-1.9,0,1.9])box(g,xx,2.1,1.63,.14,3.5,.12,C.wood);for(const yy of [.6,1.6,3.55])box(g,0,yy,1.65,3.95,.13,.12,C.wood);
    beam(g,[-1.83,1.7,1.68],[-.1,3.48,1.68],.07,C.wood);beam(g,[.1,3.48,1.68],[1.83,1.7,1.68],.07,C.wood);
    box(g,-.65,1.13,1.7,.88,1.7,.13,0x405348);const doorTop=mesh(new THREE.CircleGeometry(.44,24,0,Math.PI),0x405348,g,-.65,1.98,1.78);for(let k=0;k<5;k++)box(g,-1.02+k*.18,1.3,1.79,.012,1.6,.015,0x798165);sphere(g,-.38,1.15,1.83,.045,.045,.045,0xe4bb76);box(g,-.65,.2,2.1,1.3,.2,.65,0xb4ad88);
    const windowMat=new THREE.MeshStandardMaterial({color:0xffd58b,emissive:0xf7ba57,emissiveIntensity:1.6,roughness:.5});box(g,1.05,2.5,1.72,.8,.9,.08,windowMat);box(g,1.05,2.5,1.8,.055,.93,.07,C.wood);box(g,1.05,2.5,1.8,.84,.055,.07,C.wood);for(let side of [-1,1])box(g,1.05+side*.51,2.5,1.75,.19,1.1,.1,0x5c7761);
    box(g,1.05,1.93,1.9,1.2,.22,.4,C.wood);for(let j=0;j<9;j++)sphere(g,.6+j*.12,2.15+rand()*.15,1.95,.14,.12,.14,j%3===0?0xd6b9c2:0x71874e);
    box(g,1.1,4.7,-.7,.7,2,.7,0x93957e);box(g,1.1,5.75,-.7,.87,.18,.87,0xaba88c);
    const round=mesh(new THREE.CircleGeometry(.38,32),windowMat,g,0,4.45,2.03);box(g,0,4.45,2.06,.045,.76,.02,C.wood);box(g,0,4.45,2.06,.76,.045,.02,C.wood);
    for(let j=0;j<16;j++){const zz=between(-1.5,1.5);sphere(g,-2.02,between(.2,3.5),zz,.18,.3,.3,0x597748);}
    for(let j=0;j<5;j++)this.particles.push({type:'smoke',origin:new THREE.Vector3(x+Math.cos(rotation)*scale*1.1,6*scale,z-Math.sin(rotation)*scale*1.1),phase:j/5});
  }
  village(){
    this.cottage(-8.7,-13.7,1.05,.38,0x456b5c,'tall');this.cottage(8.8,-13.4,1.15,-.42,0x526e5a,'cozy');this.cottage(16,-5.7,1.12,-.85,0x425e55,'tall');this.cottage(16.6,7,.84,-1.1,0x7a7660,'cozy');this.cottage(-18,-7,.86,.8,0x586e5d,'cozy');
    // A low garden wall and its weathered caps.
    for(let i=0;i<15;i++){const x=7+i*.6,z=-9.3+Math.sin(i*.15)*.4;const m=box(this.scene,x,.38,z,.56,.68,.5,i%2?0x8b967a:0x9b9f82);m.rotation.y=between(-.06,.06);box(this.scene,x,.77,z,.65,.13,.65,0xadb095);}
    for(let i=0;i<7;i++){const z=5+i*.85;box(this.scene,12.5,.7,z,.1,1.4,.13,0x8c8261);if(i<6){box(this.scene,12.5,.7,z+.4,.07,.1,.85,C.wood);box(this.scene,12.5,1.1,z+.4,.07,.1,.85,C.wood);}}
  }
  tree(x,z,size=1,willow=false,kind='oak'){
    this.villageTreeSpecs.push({x,z,size,kind});
    const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(size);this.proceduralVillageGroup.add(g);if(Math.hypot(x,z)<55)this.colliders.push({x,z,r:.58*size});
    const trunk=cyl(g,0,2.7,0,.2,.5,5.4,C.bark,8);trunk.rotation.z=.08;trunk.castShadow=true;
    for(let i=0;i<4;i++){const a=i/4*6.28;beam(g,[0,.2,0],[Math.sin(a)*.85,.02,Math.cos(a)*.85],.19,C.bark);}
    for(let i=0;i<5;i++){const a=i*2.4,r=between(1.1,2.1),h=between(4.2,6.3);beam(g,[0,2.8,0],[Math.cos(a)*r,h,Math.sin(a)*r],.14,C.bark);const leaf=sphere(g,Math.cos(a)*r,h+.3,Math.sin(a)*r,between(1.6,2.1),between(.9,1.4),between(1.5,2.2),[0x42664a,0x4f714e,0x5e7b56,0x426858,0x6a8059][i],2);leaf.castShadow=true;this.leafClusters.push({x:x+Math.cos(a)*r*size,y:(h+.3)*size,z:z+Math.sin(a)*r*size,sx:leaf.scale.x*size,sy:leaf.scale.y*size,sz:leaf.scale.z*size,color:leaf.material.color});
      if(willow)for(let j=0;j<5;j++){const xx=Math.cos(a)*r+between(-1,1),zz=Math.sin(a)*r+between(-1,1);lineTube(g,[[xx,h,zz],[xx+.25,h-1,zz+.2],[xx+.1,h-between(2,3.7),zz+.3]],.028,0x79945a);for(let k=0;k<4;k++)sphere(g,xx+.15,h-.5-k*.55,zz+.25,.17,.35,.14,0x74945c);}
    }
  }
  forest(){
    const trees=[[-19,5,1.25,true,'pine'],[-21,14,.95,true,'pine'],[-20,-17,1.45,false,'pine'],[-16,-21,1.35,false,'pine'],[-9,-23,1.15,true,'pine'],[9,-24,1.15,false,'pine'],[14,-21,1.45,false,'pine'],[23,-12,1.4,true,'pine'],[24,0,1.3,false,'pine'],[26,11,1.05,false,'pine'],[-25,-1,1.35,false,'pine'],[-26,23,1.1,false,'pine'],[28,22,.9,false,'pine']];
    trees.forEach(t=>this.tree(...t));
    // Outer forest ring is now populated by instanced Meshy alpine pines & oaks in Landscape
    this.tree(-7,-19,1.05,true,'oak');this.tree(8,-19,1.05,true,'oak');
    this.clearingScenery();
    const leaves=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),mat(0xffffff),this.leafClusters.length*55),o=new THREE.Object3D();let index=0;for(const c of this.leafClusters)for(let j=0;j<55;j++){const a=rand()*6.28,yy=between(-.85,.95),r=Math.sqrt(1-yy*yy);o.position.set(c.x+Math.cos(a)*r*c.sx,c.y+yy*c.sy,c.z+Math.sin(a)*r*c.sz);o.rotation.set(rand()*2,rand()*6,rand());o.scale.set(between(.16,.33),between(.08,.17),between(.2,.38));o.updateMatrix();leaves.setMatrixAt(index,o.matrix);const color=c.color.clone().offsetHSL(between(-.015,.015),.02,between(-.05,.12));leaves.setColorAt(index,color);index++;}leaves.receiveShadow=true;this.proceduralVillageGroup.add(leaves);
  }
  plants(){
    const grassGeo=new THREE.BufferGeometry();grassGeo.setAttribute('position',new THREE.Float32BufferAttribute([-.022,0,0,.022,0,0,.05,.21,0,0,0,-.022,0,0,.022,.04,.18,0],3));grassGeo.computeVertexNormals();const grassMat=new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:1});
    const count=10500,grass=new THREE.InstancedMesh(grassGeo,grassMat,count),o=new THREE.Object3D();let placed=0;
    while(placed<count){const x=between(-29,29),z=between(-27,27),r=Math.hypot(x,z);if(Math.abs(x)<1.85||Math.abs(z-1.4)<1.45||(r>5.4&&r<8.6)||Math.abs(x-this.streamX(z))<2.2||r<4.5)continue;o.position.set(x,-.06,z);o.rotation.set(0,rand()*6.28,0);const s=between(.55,1.45);o.scale.set(s,s,s);o.updateMatrix();grass.setMatrixAt(placed,o.matrix);const col=new THREE.Color([0x536f44,0x617c4c,0x40603e,0x6e8350][placed%4]);grass.setColorAt(placed,col);placed++;}this.scene.add(grass);
    const flowers=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.048,0),mat(0xe5d3a3),850);for(let i=0;i<850;i++){const a=rand()*6.28,r=between(8.7,22),x=Math.sin(a)*r,z=Math.cos(a)*r;if(Math.abs(x)<1.9||Math.abs(z-1.4)<1.5)continue;o.position.set(x,between(.14,.38),z);o.rotation.set(rand(),rand(),0);o.scale.set(1,between(.7,1.4),1);o.updateMatrix();flowers.setMatrixAt(i,o.matrix);flowers.setColorAt(i,new THREE.Color([0xeadca6,0xc9badc,0xd4abbc,0xcbd5ad][i%4]));}this.scene.add(flowers);
    // Natural clustered multi-tuft storybook foliage shrubs (replacing smooth bare egg-spheres)
    const shrubClusters=[];
    for(let i=0;i<62;i++){
      const a=rand()*6.28,r=between(9.5,24),bx=Math.sin(a)*r,bz=Math.cos(a)*r;
      if(Math.abs(bx)<2.4||Math.abs(bz-1.4)<2.0||Math.abs(bx-this.streamX(bz))<2.8)continue;
      if(Math.hypot(bx-.2,bz-11)<3.6||Math.hypot(bx-1.75,bz-11.25)<3.6||(bz>12&&bx>-2.5&&bx<5.5))continue;
      const tufts=3+Math.floor(rand()*3);
      for(let t=0;t<tufts;t++){
        const ta=rand()*6.28,tr=t===0?0:between(.22,.56);
        shrubClusters.push([bx+Math.cos(ta)*tr,between(.16,.38),bz+Math.sin(ta)*tr,between(.24,.54),between(.2,.42),between(.24,.52),t%3]);
      }
    }
    const shrubMesh=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,1),mat(0xffffff,.95),shrubClusters.length);
    shrubMesh.castShadow=true;shrubMesh.receiveShadow=true;
    shrubClusters.forEach(([x,y,z,sx,sy,sz,cIdx],i)=>{
      o.position.set(x,y,z);o.rotation.set(rand()*2,rand()*6.28,rand()*2);o.scale.set(sx,sy,sz);o.updateMatrix();
      shrubMesh.setMatrixAt(i,o.matrix);
      const c=new THREE.Color([0x3b5b3c,0x496843,0x58724a][cIdx]);c.offsetHSL(between(-.02,.02),0,between(-.04,.04));
      shrubMesh.setColorAt(i,c);
    });
    this.scene.add(shrubMesh);
    for(let i=0;i<42;i++){const a=rand()*6.28,r=between(9,20),x=Math.sin(a)*r,z=Math.cos(a)*r;cyl(this.scene,x,.15,z,.025,.04,.3,0xd3cba5,6);const cap=mesh(new THREE.SphereGeometry(between(.09,.2),8,5,0,Math.PI*2,0,Math.PI/2),i%3?0xc3b391:0xd28e67,this.scene,x,.27,z);}
  }
  shrine(){
    const g=new THREE.Group();this.scene.add(g);this.colliders.push({x:0,z:0,r:1.85});
    const fountainStone=c=>new THREE.MeshStandardMaterial({color:c,bumpMap:this.stoneBump,bumpScale:.12,roughness:.92});
    cyl(g,0,.05,0,2.15,2.25,.25,fountainStone(0x848970),40);cyl(g,0,.27,0,1.9,2,.25,fountainStone(0x727d65),40);cyl(g,0,.45,0,1.7,1.85,.22,fountainStone(0x949378),40);
    const rim=mesh(new THREE.TorusGeometry(1.65,.12,8,60),fountainStone(0x9d987c),g,0,.62,0);rim.rotation.x=Math.PI/2;const water=mesh(new THREE.CircleGeometry(1.55,60),new THREE.MeshStandardMaterial({color:0x4a9992,metalness:.55,roughness:.2,emissive:0x368a7d,emissiveIntensity:.18}),g,0,.59,0);water.rotation.x=-Math.PI/2;this.pool=water;
    cyl(g,0,.9,0,.3,.42,.65,fountainStone(0x898e75),8);const bowl=mesh(new THREE.SphereGeometry(.72,20,10,0,6.28,Math.PI/2,Math.PI/2),fountainStone(0x96947a),g,0,1.5,0);bowl.rotation.x=Math.PI;const gem=mesh(new THREE.OctahedronGeometry(.22),new THREE.MeshStandardMaterial({color:0xffe2a7,emissive:0xffcd70,emissiveIntensity:1.05}),g,0,1.85,0);this.gem=gem;
    this.shrineLight=new THREE.PointLight(0xd1ecc6,2.1,7.5,2);this.shrineLight.position.set(0,2.45,0);g.add(this.shrineLight);
    // The threshold at the end of the lane.
    const gate=new THREE.Group();gate.position.set(0,0,-16);this.scene.add(gate);this.gate=gate;
    for(let side of [-1,1]){for(let k=0;k<7;k++)box(gate,side*2.3,k*.55+.25,0,.75,.51,.85,fountainStone(k%2?0x848f77:0x6d7f6a)).rotation.y=between(-.04,.04);sphere(gate,side*2.3,4,0,.56,.65,.6,0x5f7952);}
    const curve=new THREE.EllipseCurve(0,3.6,2.3,2.1,0,Math.PI,false,0);const pts=curve.getPoints(30).map(p=>new THREE.Vector3(p.x,p.y,0));mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),30,.35,8,false),fountainStone(0x788a6f),gate);
    for(let i=0;i<26;i++){const a=i/25*Math.PI;sphere(gate,Math.cos(a)*2.35,3.7+Math.sin(a)*2.15,.16,.36,.26,.36,i%2?0x5d7747:0x738c56);}
    this.portal=mesh(new THREE.PlaneGeometry(3.8,4.8),new THREE.ShaderMaterial({uniforms:{time:{value:0},amount:{value:.12}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUv;uniform float time;uniform float amount;void main(){float d=length((vUv-.5)*vec2(1.1,.85));float edge=smoothstep(.55,.15,d);float s=sin(vUv.y*25.-time+sin(vUv.x*12.+time)*.5)*.1;gl_FragColor=vec4(.65+s,.84+s,.62+s,edge*amount);}',transparent:true,depthWrite:false,side:THREE.DoubleSide}),gate,0,2.4,.15);
    this.gateLight=new THREE.PointLight(0xe2f7b7,0,15);this.gateLight.position.set(0,3,0);gate.add(this.gateLight);
    for(let side of [-1,1])this.colliders.push({x:side*2.3,z:-16,r:.65});
  }
  details(){
    // Strings of warm lights above the lane.
    const stringPoints=[[-10,5,-10],[-5,4.4,-10],[0,4,-10],[5,4.4,-10],[10,5,-10]];lineTube(this.scene,stringPoints,.018,0x4c5845);
    for(let i=0;i<17;i++){const x=-9.6+i*1.2,y=4+Math.pow(x/10,2);const b=mesh(new THREE.SphereGeometry(.075,8,6),new THREE.MeshBasicMaterial({color:0xffd98e}),this.scene,x,y-.12,-10);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.texture,color:0xffca7c,transparent:true,opacity:.5,depthWrite:false}));s.scale.setScalar(.9);s.position.copy(b.position);this.scene.add(s);}
    // A tiny bench, a notice board, and abandoned gardening pots.
    const bench=new THREE.Group();bench.position.set(9.5,0,2);bench.rotation.y=-.8;this.scene.add(bench);for(let j=0;j<3;j++)box(bench,0,.65,(j-1)*.18,1.9,.12,.15,0x8a7a5b);for(let x of [-.7,.7]){box(bench,x,.35,0,.12,.7,.48,C.iron);box(bench,x,1,-.35,.1,1.1,.1,C.iron);}for(let y of [1,1.25])box(bench,0,y,-.35,1.9,.15,.1,0x8a7a5b);
    for(let i=0;i<8;i++){const x=between(11,13),z=between(-7,-5);cyl(this.scene,x,.22,z,.27,.17,.45,0xb38b64);sphere(this.scene,x,.5,z,.3,.25,.3,0x809357);}
    const sign=new THREE.Group();sign.position.set(4.5,0,7.8);sign.rotation.y=-.35;this.scene.add(sign);cyl(sign,0,.85,0,.07,.1,1.7,C.wood);box(sign,0,1.52,0,1.2,.48,.12,0x736d50);const c=document.createElement('canvas');c.width=256;c.height=100;const ctx=c.getContext('2d');ctx.fillStyle='#d9cf9d';ctx.font='28px Georgia';ctx.textAlign='center';ctx.fillText('Willowmere',128,62);const label=mesh(new THREE.PlaneGeometry(1.1,.43),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true}),sign,0,1.52,.065);
    // Low weathered mossy stones around the fountain apron.
    const apronMat=new THREE.MeshStandardMaterial({color:0x7d846c,bumpMap:this.stoneBump,bumpScale:.12,roughness:.94});
    for(let i=0;i<5;i++){const a=i/5*6.28,xx=Math.sin(a)*3.1,zz=Math.cos(a)*3.1;const stone=mesh(new THREE.DodecahedronGeometry(1,0),apronMat,this.scene,xx,.10,zz);stone.scale.set(.34,.16,.28);stone.rotation.set(between(-.2,.2),rand()*6,between(-.2,.2));}
  }
  clearingScenery(){
    // A small, traversable clearing immediately beyond the village arch.
    const floor=mesh(new THREE.CircleGeometry(11,64),0x526f54,this.scene,0,.025,-33);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
    box(this.scene,0,-.06,-23,5.3,.2,14,0x667b55).receiveShadow=true;
    const overlook=mesh(new THREE.CircleGeometry(6.8,40),0x697d64,this.scene,0,.03,-45);overlook.rotation.x=-Math.PI/2;overlook.receiveShadow=true;
    for(let z=-18;z>-49;z-=.75){if(z<-38.5&&z>-42.2)continue;for(let x of [-.6,.05,.7]){const stone=cyl(this.scene,x+between(-.1,.1),.06,z,.28,.32,.1,0x9caa88,7);stone.rotation.y=rand()*6;}}
    for(let side of [-1,1])for(let i=0;i<6;i++){this.tree(side*(10.5+rand()*2),-25-i*4,between(1.2,1.6),i%3===0,'pine');const rock=sphere(this.scene,side*9.5,.45,-27-i*2.3,.8,.6,1.1,0x708572);this.colliders.push({x:rock.position.x,z:rock.position.z,r:.85});}
    for(let i=0;i<70;i++){const side=i%2?1:-1,x=side*between(4,9),z=between(-37,-26);cyl(this.scene,x,.22,z,.025,.04,.42,0xc1c7a1,6);sphere(this.scene,x,.43,z,.16,.08,.16,i%3?0xa0bb9c:0xd3bba0);}
    const water=mesh(new THREE.PlaneGeometry(23,3.6),(this.forestWater=createWater({bankAxis:1})),this.scene,0,.065,-40.4);water.rotation.x=-Math.PI/2;
    for(let side of [-1,1])for(let x=-10;x<=10;x+=1.25){if(Math.abs(x)<2)continue;sphere(this.scene,x,.22,-40.4+side*1.9,.7,.4,.5,0x7d9986);}
    for(let x of [-5,5]){cyl(this.scene,x,1.2,-47.5,.2,.3,2.4,0x8c9e84,7);sphere(this.scene,x,2.5,-47.5,.4,.4,.4,0xc6c7a5);}
    for(const side of [-1,1])lineTube(this.scene,[[side*5,.7,-48],[side*3,.6,-48]],.08,0x637b60);
  }
  buildMechanics(){
    const routes=[[[ -4.5,.12,6],[-8,.12,5],[-9,.12,-8],[-3,.12,-12],[-.85,.12,-16]],[[0,.12,-7.5],[-1,.12,-10],[0,.12,-16]],[[6.5,.12,-3],[7.7,.12,-7],[3,.12,-12],[.85,.12,-16]]];
    this.circuits=routes.map((points,i)=>{const material=new THREE.MeshBasicMaterial({color:0x657b65});lineTube(this.scene,points,.045,material);const socket=mesh(new THREE.SphereGeometry(.22,14,10),new THREE.MeshStandardMaterial({color:0x7e9277,emissive:LAMPS[i].color,emissiveIntensity:0}),this.scene,(i-1)*.85,4.5,-15.7);return {material,socket,curve:new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),charged:false};});
    this.sparkTravels=[];this.gateDoors=[];
    for(const side of [-1,1]){const door=new THREE.Group();door.position.set(side*1.7,0,-16);this.scene.add(door);for(let i=0;i<4;i++)box(door,-side*(.15+i*.43),1.6,0,.09,3.2,.12,0x577654);for(let y of [.5,2.6])box(door,-side*.8,y,0,1.7,.12,.14,0x809368);this.gateDoors.push({door,side});}
    this.forestBridge=new THREE.Group();this.scene.add(this.forestBridge);this.forestBridge.visible=false;
    for(let i=0;i<10;i++)box(this.forestBridge,0,.15,-38.6-i*.4,3.1,.18,.34,0x9b9e78).receiveShadow=true;
    for(const x of [-1.6,1.6]){beam(this.forestBridge,[x,.3,-38.3],[x,.3,-42.6],.11,0x6c866e);for(let z of [-38.5,-40.5,-42.5])cyl(this.forestBridge,x,.8,z,.055,.075,1.45,0x98aa83);beam(this.forestBridge,[x,1.5,-38.4],[x,1.5,-42.5],.04,0xc1c59b);}
    const ring=mesh(new THREE.RingGeometry(1.1,1.2,64,1,.15,Math.PI*1.7),new THREE.MeshBasicMaterial({color:0xd9d49b,transparent:true,opacity:.65,side:THREE.DoubleSide}),this.scene,0,.13,-31.6);ring.rotation.x=-Math.PI/2;this.songCircle=ring;
    lineTube(this.scene,[[0,.13,-35],[0,.13,-38]],.045,new THREE.MeshBasicMaterial({color:0xbdc8a0}));
    for(const x of [-.6,.6])lineTube(this.scene,[[x,.13,-37.3],[0,.13,-38]],.045,new THREE.MeshBasicMaterial({color:0xbdc8a0}));
    const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');ctx.fillStyle='#ebdfb5';ctx.font='24px Georgia';ctx.textAlign='center';ctx.fillText('SING  ·  WAIT FOR PIP  ·  KINDLE',256,55);
    const label=mesh(new THREE.PlaneGeometry(5.8,1.1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,side:THREE.DoubleSide}),this.scene,0,.14,-29);label.rotation.x=-Math.PI/2;
    this.pipIntent=mesh(new THREE.RingGeometry(.65,.72,40),new THREE.MeshBasicMaterial({color:0xdef6ce,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false}),this.scene);this.pipIntent.rotation.x=-Math.PI/2;this.pipIntent.visible=false;
    this.pipMotes=new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({length:9},()=>new THREE.Vector3())),new THREE.PointsMaterial({color:0xe1f4c8,size:.13,map:this.texture,transparent:true,opacity:.8,depthWrite:false}));this.scene.add(this.pipMotes);this.pipMotes.visible=false;
  }
  syncStory(state,animate=true){
    this.gateOpen=state.villageOpen?1:0;this.forestOpen=state.forestOpen;
    this.forestBridge.visible=state.forestOpen;this.spans=[...state.spans];this.bridges.sync(this.spans,animate);
    state.lamps.forEach((lit,i)=>{this.lamps[i].lit=lit;});
    state.charged.forEach((charged,i)=>{const c=this.circuits[i];if(charged&&!c.charged&&animate)this.travelSpark(c.curve,LAMPS[i].color,1.7);c.charged=charged;c.material.color.set(charged?LAMPS[i].color:0x657b65);c.socket.material.emissiveIntensity=charged?1.8:0;});
    this.pool.material.emissiveIntensity=.2+state.charged.filter(Boolean).length*.3;
  }
  travelSpark(curve,color,duration){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.texture,color,transparent:true,depthWrite:false}));s.scale.setScalar(1.5);this.scene.add(s);this.sparkTravels.push({sprite:s,curve,elapsed:0,duration});}
  relaySpark(index,direction,receiver){const lamp=LAMPS[index],target=LAMPS[receiver],from=new THREE.Vector3(lamp.x,3.5,lamp.z),to=target?new THREE.Vector3(target.x,3.5,target.z):from.clone().add(new THREE.Vector3(direction.x*7,-1,direction.z*7)),mid=from.clone().lerp(to,.5);mid.y+=1.2;this.travelSpark(new THREE.CatmullRomCurve3([from,mid,to]),target?.color||0xe5f5bd,1.4);}

  createLamp(data,index){
    const g=new THREE.Group();g.position.set(data.x,0,data.z);this.scene.add(g);this.colliders.push({x:data.x,z:data.z,r:.43});
    const proceduralPost=new THREE.Group();g.add(proceduralPost);
    cyl(proceduralPost,0,.07,0,.55,.64,.16,0xb0ab83,12);cyl(proceduralPost,0,.24,0,.24,.34,.3,C.iron);cyl(proceduralPost,0,1.7,0,.065,.12,2.8,C.iron);cyl(proceduralPost,0,.6,0,.14,.19,.3,C.iron);cyl(proceduralPost,0,2.92,0,.2,.15,.12,C.iron);
    for(const side of [-1,1])lineTube(proceduralPost,[[0,2.5,0],[side*.4,2.8,0],[side*.48,3.1,0],[side*.32,3.15,0],[side*.3,3.02,0]],.025,C.iron);
    cyl(proceduralPost,0,3.16,0,.32,.23,.1,C.iron,6);cyl(proceduralPost,0,3.83,0,.39,.32,.12,C.iron,6);cyl(proceduralPost,0,4.03,0,.03,.39,.32,C.iron,6);sphere(proceduralPost,0,4.24,0,.06,.12,.06,C.gold);
    for(let i=0;i<6;i++){const a=i/6*6.28;beam(proceduralPost,[Math.sin(a)*.23,3.18,Math.cos(a)*.23],[Math.sin(a)*.3,3.83,Math.cos(a)*.3],.018,C.iron);}
    const glassMat=new THREE.MeshStandardMaterial({color:0xffe4a8,emissive:data.color,emissiveIntensity:0,transparent:true,opacity:.14,roughness:.35,depthWrite:false,side:THREE.DoubleSide});cyl(g,0,3.58,0,.32,.24,.56,glassMat,6);
    const flame=mesh(new THREE.SphereGeometry(.11,10,10),new THREE.MeshBasicMaterial({color:data.color}),g,0,3.58,0);flame.scale.y=1.8;flame.visible=false;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:this.texture,color:data.color,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));sprite.position.set(0,3.6,0);sprite.scale.setScalar(3.4);g.add(sprite);const light=new THREE.PointLight(data.color,0,10,2);light.position.set(0,3.55,0);g.add(light);
    const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');ctx.font='78px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#e8d5a4';ctx.fillText(data.symbol,64,68);const plate=mesh(new THREE.CircleGeometry(.24,32),0x304a42,g,0,2.38,.17);const rune=mesh(new THREE.PlaneGeometry(.4,.4),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,side:THREE.DoubleSide}),g,0,2.38,.185);rune.rotation.y=.08;
    const halo=mesh(new THREE.RingGeometry(.58,.61,50),new THREE.MeshBasicMaterial({color:data.color,transparent:true,opacity:.12,side:THREE.DoubleSide,depthWrite:false}),g,0,.02,0);halo.rotation.x=-Math.PI/2;
    this.lamps.push({g,proceduralPost,glassMat,flame,sprite,light,halo,lit:false,level:0,index,color:data.color,meshyMaterials:[]});
  }
  character(faun){return createCharacter(faun,this.texture);}
  makeFireflies(){
    const n=240,p=new Float32Array(n*3);for(let i=0;i<n;i++){p[i*3]=between(-23,23);p[i*3+1]=between(.4,7);p[i*3+2]=between(-23,23);this.fireflyOffsets.push({x:p[i*3],y:p[i*3+1],z:p[i*3+2],phase:rand()*6.28});}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(p,3));this.fireflies=new THREE.Points(geo,new THREE.PointsMaterial({color:0xf8e9a7,size:.15,map:this.texture,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending}));this.scene.add(this.fireflies);
    this.smokes=[];for(const p of this.particles){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.texture,color:0xb6c2ac,transparent:true,opacity:.04,depthWrite:false,blending:THREE.NormalBlending}));this.scene.add(s);this.smokes.push({sprite:s,...p});}
  }
  setLamp(index,lit){const lamp=this.lamps[index];lamp.lit=lit;if(lit)this.burst(new THREE.Vector3(LAMPS[index].x,3.5,LAMPS[index].z),LAMPS[index].color,24);}
  kindleLamp(index){const lamp=LAMPS[index];if(lamp){this.hero.rotation.y=Math.atan2(lamp.x-this.hero.position.x,lamp.z-this.hero.position.z);}this.hero.userData.rig?.triggerOneShot('Kindle',{timeScale:1.25});this.hero.userData.rig?.pulseStaff(1.1);}
  burst(position,color=0xffe2a4,count=30){const pos=new Float32Array(count*3),vel=[];for(let i=0;i<count;i++){pos.set(position.toArray(),i*3);vel.push(new THREE.Vector3(between(-1,1),between(.2,1.5),between(-1,1)));}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));const points=new THREE.Points(geo,new THREE.PointsMaterial({color,size:.19,map:this.texture,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));this.scene.add(points);this.winds.push({points,vel,life:2.3,max:2.3});}
  blow(index){const target=new THREE.Vector3(LAMPS[index].x,3.5,LAMPS[index].z),from=this.pip.position.clone().add(new THREE.Vector3(0,1.48,0));const pos=new Float32Array(48*3),vel=[];for(let i=0;i<48;i++){const p=from.clone().lerp(target,rand()*.5);p.x+=between(-.2,.2);p.y+=between(-.2,.2);p.z+=between(-.2,.2);pos.set(p.toArray(),i*3);vel.push(target.clone().sub(from).multiplyScalar(.7).add(new THREE.Vector3(between(-.3,.3),between(-.2,.2),between(-.3,.3))));}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));const points=new THREE.Points(geo,new THREE.PointsMaterial({color:0xd9edcf,size:.18,map:this.texture,transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending}));this.scene.add(points);this.winds.push({points,vel,life:1.3,max:1.3});this.pip.lookAt(target.x,0,target.z);this.pip.userData.blowUntil=this.time+1.2;if(this.pip.userData.rig&&this.pip.userData.rig.oneShot!=='Puff')this.pip.userData.rig.triggerOneShot('Puff',{timeScale:1.15});}
  chime(){const ring=mesh(new THREE.RingGeometry(.96,1,80),new THREE.MeshBasicMaterial({color:0xe8d7a0,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}),this.scene,this.hero.position.x,.1,this.hero.position.z);ring.rotation.x=-Math.PI/2;this.waves.push({ring,life:2.8});this.burst(this.hero.position.clone().add(new THREE.Vector3(0,1.8,0)),0xe9e0b1,18);this.hero.userData.rig?.pulseStaff(1.25);}
  collision(x,z){
    if(x<-21||x>21||z>20||z<-83)return true;
    if(z<-14.8&&z>-17.6&&!this.gateOpen)return true;
    if(z<=-17.5&&z>-25.5&&Math.abs(x)>2.5)return true;
    if(z<=-25.5&&z>-38.5&&Math.abs(x)>9.2)return true;
    if(z<=-38.5&&z>-42.3&&(!this.forestOpen||Math.abs(x)>1.35))return true;
    if(z<=-42.3&&z>-49&&Math.abs(x)>5.8)return true;
    if(z<=-49&&z>-55.5&&Math.abs(x)>2)return true;
    if(z<=-55.5&&z>-67&&Math.hypot(x,z+61)>6.3)return true;
    if(z<=-67&&z>-71&&(!this.spans?.[0]||Math.abs(x)>1.35))return true;
    if(z<=-71&&z>-75&&(!this.spans?.[1]||Math.abs(x)>1.35))return true;
    if(z<=-75&&Math.abs(x)>5.5)return true;
    if(z>-48&&Math.abs(x-this.streamX(z))<1.65&&Math.abs(z-1.5)>1)return true;
    return this.colliders.some(c=>Math.hypot(x-c.x,z-c.z)<c.r+.25);
  }
  findPath(target,start=this.hero.position){return navigate(start,target,(x,z)=>this.collision(x,z)).map(p=>new THREE.Vector3(p.x,0,p.z));}
  elevation(x,z){const d=(x-this.streamX(1.5))/2.8;return Math.abs(z-1.5)<1.2&&Math.abs(d)<1?.13+Math.cos(d*Math.PI/2)*.58:0;}
  walk(dx,dz,dt){const p=this.hero.position,speed=4.1,move=new THREE.Vector3(dx,0,dz);if(move.length()>1)move.normalize();move.multiplyScalar(speed*dt);let moved=false;if(!this.collision(p.x+move.x,p.z)){p.x+=move.x;moved=true;}if(!this.collision(p.x,p.z+move.z)){p.z+=move.z;moved=true;}if(move.length()>.002&&moved){const a=Math.atan2(move.x,move.z);this.hero.rotation.y+=Math.atan2(Math.sin(a-this.hero.rotation.y),Math.cos(a-this.hero.rotation.y))*Math.min(1,dt*12);this.walking=1;}else this.walking=0;}
  clickGround(clientX,clientY){const rect=this.canvas.getBoundingClientRect();const p=new THREE.Vector2((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(p,this.camera);const target=new THREE.Vector3();if(this.raycaster.ray.intersectPlane(this.floor,target)&&Math.abs(target.x)<22&&target.z<21&&target.z>-84){this.marker.position.set(target.x,.08,target.z);this.marker.material.opacity=.8;return target;}return null;}
  resize(){const w=this.canvas.clientWidth,h=this.canvas.clientHeight;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);this.composer.setSize(w,h);}
  setQuality(q){this.quality=q;this.renderer.setPixelRatio(q==='low'?1:Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=q!=='low';this.resize();}
  applyOpeningPose(){const pose=openingPose(this.opening.progress,this.camera.aspect);this.camera.position.copy(pose.position);this.look.copy(pose.target);this.camera.fov=pose.fov;this.camera.updateProjectionMatrix();this.scene.fog.density=pose.fog;this.scene.fog.color.copy(this.valleyFog).lerp(this.villageFog,pose.travel);this.camera.lookAt(this.look);}
  replayOpening(){this.opening.restart();this.applyOpeningPose();}
  skipOpening(){this.opening.skip();this.applyOpeningPose();}
  update(dt,paused=false){
    const showingCast=this.opening.active||!this.started;
    const cutToJourney=this.wasShowingCast&&!showingCast&&this.hero.position.distanceTo(this.introHero.position)>24;this.wasShowingCast=showingCast;
    this.bridges.waterSurface.reflectionEnabled=!showingCast&&this.hero.position.z<-46&&this.quality!=='low';
    this.introCast.visible=showingCast;this.hero.visible=this.pip.visible=!showingCast;
    this.time+=dt;this.bridges.update(dt,this.time,this.reducedMotion?.15:1);const t=this.time,motion=this.reducedMotion?.15:1;this.waterMat.uniforms.time.value=t*motion;this.forestWater.uniforms.time.value=t*motion;this.portal.material.uniforms.time.value=t*motion;this.portal.material.uniforms.amount.value=THREE.MathUtils.lerp(this.portal.material.uniforms.amount.value,this.gateOpen?.045:.34,dt);this.gateLight.intensity=THREE.MathUtils.lerp(this.gateLight.intensity,this.gateOpen?30:0,dt);
    this.gem.rotation.y=t*.35;this.gem.position.y=1.85+Math.sin(t)*.07*motion;
    this.lamps.forEach(l=>{l.level=THREE.MathUtils.lerp(l.level,l.lit?1:0,Math.min(1,dt*4));l.glassMat.emissiveIntensity=l.level*1.45;l.glassMat.opacity=.08+l.level*.48;l.flame.visible=l.level>.01;l.flame.scale.y=1.8+Math.sin(t*5+l.index)*.2*motion;l.sprite.material.opacity=l.level*.72;l.light.intensity=l.level*(13+Math.sin(t*4+l.index)*.8);l.halo.material.opacity=.12+l.level*.26;if(l.meshyMaterials?.length){for(const m of l.meshyMaterials){m.emissive.setHex(l.color);m.emissiveIntensity=l.level*.22;}}});
    const p=this.fireflies.geometry.attributes.position;for(let i=0;i<this.fireflyOffsets.length;i++){const f=this.fireflyOffsets[i];p.setXYZ(i,f.x+Math.sin(t*.21+f.phase)*1.4*motion,f.y+Math.sin(t*.4+f.phase)*.6*motion,f.z+Math.cos(t*.16+f.phase)*1.4*motion);}p.needsUpdate=true;
    this.smokes.forEach(s=>{const v=(t*.08+s.phase)%1;s.sprite.position.copy(s.origin).add(new THREE.Vector3(v*1.3,2*v,Math.sin(v*4)*.4));s.sprite.scale.setScalar(.7+v*1.8);s.sprite.material.opacity=Math.sin(v*Math.PI)*.035;});
    for(let i=this.winds.length-1;i>=0;i--){const w=this.winds[i];w.life-=dt;const p=w.points.geometry.attributes.position;w.vel.forEach((v,j)=>{p.setXYZ(j,p.getX(j)+v.x*dt,p.getY(j)+v.y*dt,p.getZ(j)+v.z*dt);});p.needsUpdate=true;w.points.material.opacity=Math.max(0,w.life/w.max);if(w.life<=0){this.scene.remove(w.points);w.points.geometry.dispose();w.points.material.dispose();this.winds.splice(i,1);}}
    for(let i=this.waves.length-1;i>=0;i--){const w=this.waves[i];w.life-=dt;w.ring.scale.setScalar(1+(2.8-w.life)*6);w.ring.material.opacity=Math.max(0,w.life/4);if(w.life<=0){this.scene.remove(w.ring);w.ring.geometry.dispose();w.ring.material.dispose();this.waves.splice(i,1);}}
    this.marker.material.opacity=Math.max(0,this.marker.material.opacity-dt*.6);
    for(const actor of [this.hero,this.pip,this.introHero,this.introPip])if(!actor.userData.rig)animateExpression(actor,t,motion,actor===this.pip&&this.pipBrain?.mode==='inhale');
    if(this.introHero.userData.rig){this.introHero.userData.rig.update(dt,t,{walking:0,reducedMotion:this.reducedMotion,paused});}
    else{this.introHero.userData.body.position.y=Math.sin(t*1.7)*.014*motion;this.introHero.userData.cape.rotation.x=Math.sin(t*.9)*.028*motion;}
    if(this.introPip.userData.rig){this.introPip.userData.rig.update(dt,t,{walking:0,reducedMotion:this.reducedMotion,paused});}
    else{this.introPip.userData.body.position.y=Math.sin(t*2+.5)*.023*motion;this.introPip.userData.tail.rotation.y=Math.sin(t*2)*.25*motion;}
    const walk=paused?0:this.walking;
    if(this.hero.userData.rig){this.hero.userData.rig.update(dt,t,{walking:walk,reducedMotion:this.reducedMotion,paused});}
    else{this.hero.userData.body.position.y=Math.sin(t*10)*.055*walk;this.hero.userData.legs.forEach((l,i)=>l.rotation.x=Math.sin(t*10+i*Math.PI)*.5*walk);this.hero.userData.cape.rotation.x=Math.sin(t*3)*.035*motion+walk*.08;this.hero.userData.staff.rotation.z=-.08+Math.sin(t*4)*.025*motion;}
    if(this.pipBrain){
      const brain=this.pipBrain,moving=!paused&&!this.opening.active&&brain.walking;
      this.pip.rotation.y=brain.facing;
      if(this.pip.userData.rig){
        if(brain.mode==='inhale'&&this.pip.userData.lastPipMode!=='inhale'){this.pip.userData.rig.triggerOneShot('Puff',{timeScale:1.0});}
        this.pip.userData.lastPipMode=brain.mode;
        this.pip.userData.rig.update(dt,t,{walking:moving?1:0,reducedMotion:this.reducedMotion,paused});
      }else{
        this.pip.userData.body.position.y=moving?Math.abs(Math.sin(t*8))*.1:Math.sin(t*2)*.025*motion;
        this.pip.userData.body.scale.setScalar(brain.mode==='inhale'?1+.08*(1-brain.timer/1.5):1);
        this.pip.userData.legs.forEach((l,i)=>l.rotation.x=moving?Math.sin(t*9+i*Math.PI)*.5:0);
        this.pip.userData.tail.rotation.y=Math.sin(t*4)*.3*motion;
      }
      const target=brain.target>=0?LAMPS[brain.target]:null;
      this.pipIntent.visible=!!target;this.pipMotes.visible=!!target;
      if(target){this.pipIntent.position.set(target.x,.13,target.z);this.pipIntent.scale.setScalar(1+Math.sin(t*3)*.08);const pos=this.pipMotes.geometry.attributes.position;for(let i=0;i<9;i++){const f=((i/9+t*.35)%1);pos.setXYZ(i,THREE.MathUtils.lerp(this.pip.position.x,target.x,f),1+Math.sin(f*Math.PI)*1.2,THREE.MathUtils.lerp(this.pip.position.z,target.z,f));}pos.needsUpdate=true;}
    }
    for(const {door,side} of this.gateDoors)door.rotation.y=THREE.MathUtils.lerp(door.rotation.y,this.gateOpen?side*1.5:0,Math.min(1,dt*2));
    for(let i=this.sparkTravels.length-1;i>=0;i--){const s=this.sparkTravels[i];s.elapsed+=dt;s.sprite.position.copy(s.curve.getPoint(Math.min(1,s.elapsed/s.duration)));if(s.elapsed>=s.duration){this.burst(s.sprite.position,0xe8ebbc,12);s.sprite.removeFromParent();s.sprite.material.dispose();this.sparkTravels.splice(i,1);}}
    this.hero.position.y=this.elevation(this.hero.position.x,this.hero.position.z);this.pip.position.y=this.elevation(this.pip.position.x,this.pip.position.z);
    if(this.opening.active){if(!paused)this.opening.advance(dt);this.applyOpeningPose();}
    else{
    this.angle=THREE.MathUtils.lerp(this.angle,this.goalAngle,Math.min(1,dt*3));let desired,look;
    if(!this.started){const pose=portraitPose(this.camera.aspect);desired=pose.position;look=pose.target;}
    else{const p=this.hero.position,portrait=this.camera.aspect<.9,narrow=this.camera.aspect<.6,forest=THREE.MathUtils.smoothstep(-p.z,19,28),basin=THREE.MathUtils.smoothstep(-p.z,49,57),vista=THREE.MathUtils.smoothstep(-p.z,77,82),distance=THREE.MathUtils.lerp(THREE.MathUtils.lerp(THREE.MathUtils.lerp(portrait?27:24,portrait?23:19,forest),narrow?40:portrait?28:25,basin),portrait?44:40,vista);desired=new THREE.Vector3(p.x*.8*(1-basin)+Math.sin(this.angle+.25)*distance,THREE.MathUtils.lerp(THREE.MathUtils.lerp(THREE.MathUtils.lerp(portrait?25:22,portrait?35:31,forest),narrow?48:portrait?35:31,basin),16,vista),p.z+Math.cos(this.angle+.25)*distance);look=new THREE.Vector3(p.x*.8*(1-basin),THREE.MathUtils.lerp(0,26,vista),p.z-2-basin*4-vista*100);}

    if(cutToJourney){this.camera.position.copy(desired);this.look.copy(look);}
    this.camera.position.lerp(desired,Math.min(1,dt*.8));this.look.lerp(look,Math.min(1,dt*1.5));this.camera.lookAt(this.look);const vista=this.started?THREE.MathUtils.smoothstep(-this.hero.position.z,77,82):0;this.camera.fov=THREE.MathUtils.damp(this.camera.fov,(this.started?THREE.MathUtils.lerp(41,62,vista):portraitPose(this.camera.aspect).fov),1.2,dt);this.camera.updateProjectionMatrix();this.scene.fog.density=THREE.MathUtils.lerp(.018,.0018,vista);this.scene.fog.color.copy(this.villageFog).lerp(this.valleyFog,vista);
    }
    if(this.started&&!this.opening.active){this.sun.position.set(this.hero.position.x-18,29,this.hero.position.z+10);this.sun.target.position.set(this.hero.position.x,0,this.hero.position.z);}else{this.sun.position.set(-18,29,10);this.sun.target.position.set(0,0,0);}
    this.landscape.update(t,this.camera,motion);
    if(this.quality==='low')this.renderer.render(this.scene,this.camera);else this.composer.render();
  }
}
