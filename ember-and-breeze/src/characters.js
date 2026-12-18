import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Small sculpted storybook figures. All detail is local geometry; no remote assets.
const materials=new Map();
const ball=new THREE.SphereGeometry(1,24,18);
function material(color,metalness=0){const key=`${color}:${metalness}`;if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,roughness:metalness?.48:.84,metalness,side:THREE.DoubleSide}));return materials.get(key);}
const skin=material(0xe4b58c),blush=material(0xcb9074),hair=material(0x49382b),hairLight=material(0x654b34),ink=material(0x263a32),gold=material(0xc6a462,.5),thread=material(0xd2bd80),coat=material(0x285b47),lining=material(0x75906a),cloth=material(0x456f53),boot=material(0x544535),cream=material(0xd9c59c),fur=material(0x9d7950),furLight=material(0xb89564),horn=material(0xbda777),hoof=material(0x3b3d31);
function mesh(parent,geometry,m,x=0,y=0,z=0){const o=new THREE.Mesh(geometry,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function oval(p,x,y,z,sx,sy,sz,m){const o=mesh(p,ball,m,x,y,z);o.scale.set(sx,sy,sz);return o;}
function group(parent,x=0,y=0,z=0,animated=false){const g=new THREE.Group();g.position.set(x,y,z);g.userData.animated=animated;parent.add(g);return g;}
function tube(p,points,r,m,segments=24){return mesh(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v))),segments,r,8,false),m);}
function ring(p,x,y,z,r,t,m,rx=0){const o=mesh(p,new THREE.TorusGeometry(r,t,8,36),m,x,y,z);o.rotation.x=rx;return o;}

// A loft follows a bent centreline; varying radius and fluting soften the silhouette.
function loft(p,rings,m,{segments=40,folds=0,depth=1,arc=Math.PI*2,start=0}={}){
  const positions=[],indices=[];
  for(let j=0;j<rings.length;j++){const [x,y,z,r]=rings[j];for(let i=0;i<=segments;i++){const a=start+i/segments*arc,f=r*(1+folds*Math.cos(a*10));positions.push(x+Math.sin(a)*f,y,z+Math.cos(a)*f*depth);if(j<rings.length-1&&i<segments){const k=j*(segments+1)+i;indices.push(k,k+segments+1,k+1,k+1,k+segments+1,k+segments+2);}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return mesh(p,g,m);
}
function star(p,x,y,z,size,m=thread,rotation=0){const points=[];for(let i=0;i<10;i++){const a=i*Math.PI/5+rotation;points.push([x+Math.sin(a)*size*(i%2?.43:1),y+Math.cos(a)*size*(i%2?.43:1),z]);}points.push(points[0]);tube(p,points,.006,m,30);}
function leaf(p,x,y,z,size,angle,m=lining){const o=oval(p,x,y,z,size*.42,size,size*.12,m);o.rotation.z=angle;return o;}
function eye(p,x,y,z,size,eyes){const g=group(p,x,y,z,true);oval(g,0,0,0,size*1.05,size*.9,size*.3,material(0xffead0));oval(g,0,0,size*.28,size*.58,size*.7,size*.23,material(0x556747));oval(g,0,0,size*.48,size*.31,size*.52,size*.15,ink);oval(g,-size*.18,size*.28,size*.61,size*.14,size*.17,size*.08,material(0xffffff));eyes.push(g);return g;}
function finger(p,x,y,z,angle){const o=oval(p,x,y,z,.025,.07,.029,skin);o.rotation.z=angle;}

// Batch rigid details per animated part, keeping eyes, legs, cape and staff movable.
function batchPart(root){
  root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),batches=new Map(),animated=[];
  function visit(o){for(const c of [...o.children]){if(c.userData.animated){animated.push(c);continue;}if(c.isMesh&&!c.material.transparent){const key=c.material.uuid;if(!batches.has(key))batches.set(key,[]);batches.get(key).push(c);}visit(c);}}
  visit(root);
  for(const pieces of batches.values()){if(pieces.length<2)continue;const geometries=pieces.map(o=>{const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));g.deleteAttribute('uv');return g;});const joined=mergeGeometries(geometries);if(joined){const result=mesh(root,joined,pieces[0].material);result.name='Sculpted details';pieces.forEach(o=>o.removeFromParent());}geometries.forEach(g=>g.dispose());}
  animated.forEach(batchPart);
}

function lamplighter(root,body,glow){
  const cape=group(body,0,1.65,-.06,true);root.userData.cape=cape;
  loft(cape,[[0,-1.32,-.03,.62],[0,-1.14,-.02,.59],[0,-.65,0,.48],[0,-.2,0,.37],[0,0,0,.29]],coat,{depth:.75,folds:.045,start:.65,arc:Math.PI*2-1.3});
  for(const side of [-1,1])tube(cape,[[side*.18,0,.17],[side*.24,-.23,.23],[side*.32,-.65,.29],[side*.4,-1.13,.34],[side*.39,-1.3,.34]],.012,thread);
  // Constellations on the back stay readable while wandering away from the camera.
  for(const [x,y,z,s] of [[0,-.42,-.319,.065],[-.22,-.77,-.352,.045],[.23,-1.03,-.399,.05],[.08,-1.19,-.461,.035]])star(cape,x,y,z,s);
  const backMoon=mesh(cape,new THREE.TorusGeometry(.075,.012,8,28,Math.PI*1.4),thread,.12,-.76,-.38);backMoon.rotation.z=.4;
  const hem=[];for(let i=0;i<=40;i++){const a=.7+i/40*(Math.PI*2-1.4);hem.push([Math.sin(a)*.6,-1.25,-.03+Math.cos(a)*.45]);}tube(cape,hem,.008,thread,50);
  loft(body,[[0,.36,0,.39],[0,.48,0,.4],[0,.83,0,.32],[0,1.14,0,.28],[0,1.49,0,.33],[0,1.58,0,.24]],cloth,{depth:.76,folds:.035});
  // Embroidered front panels with a winding botanical motif.
  for(const side of [-1,1]){
    tube(body,[[side*.12,.39,.309],[side*.11,.65,.283],[side*.09,.95,.252],[side*.09,1.34,.264],[side*.13,1.49,.25]],.009,thread);
    tube(body,[[side*.25,.39,.25],[side*.21,.65,.239],[side*.17,.95,.211],[side*.18,1.34,.239]],.008,thread);
    for(let i=0;i<5;i++){const y=.49+i*.17,x=side*(.18-(y-.49)*.07),z=.302-(y-.49)*.09;leaf(body,x,y,z,.036,side*.9,thread);}
    // Generous sleeves and pale turned-back cuffs.
    const sleeve=oval(body,side*.33,1.27,.025,.17,.34,.17,coat);sleeve.rotation.z=side*.28;
    const cuff=oval(body,side*.41,1.02,.08,.125,.105,.14,lining);cuff.rotation.z=side*.2;
    oval(body,side*.43,.94,.13,.095,.12,.08,skin);
    for(let f=0;f<3;f++)finger(body,side*.43+(f-1)*.032,.91,.184,side*.1);
    ring(body,side*.41,1.055,.08,.112,.008,thread,Math.PI/2);
  }
  // Belt, satchel, collar folds and twin cloak clasps.
  loft(body,[[0,1.04,0,.302],[0,1.13,0,.302]],boot,{depth:.81});
  const buckle=ring(body,0,1.085,.258,.06,.014,gold);buckle.scale.x=1.25;tube(body,[[0,1.04,.28],[0,1.13,.28]],.008,gold);
  oval(body,-.32,.92,-.06,.14,.19,.1,boot);tube(body,[[-.28,1.1,.04],[-.39,.93,.04],[-.31,.82,.04]],.009,gold);
  loft(body,[[0,1.47,0,.33],[0,1.61,0,.24],[0,1.64,0,.18]],lining,{depth:.77});
  for(const x of [-.18,.18]){oval(body,x,1.5,.22,.047,.047,.02,gold);ring(body,x,1.5,.239,.033,.005,thread);}
  tube(body,[[-.18,1.5,.24],[0,1.44,.28],[.18,1.5,.24]],.009,gold);
  const head=group(body,0,1.86,.015,true);root.userData.head=head;
  oval(head,0,-.08,-.015,.23,.28,.215,skin);
  oval(head,0,.075,-.075,.254,.216,.207,hair);
  for(const side of [-1,1]){
    oval(head,side*.23,-.075,0,.065,.105,.06,skin);
    oval(head,side*.13,-.135,.165,.073,.055,.045,blush);
    eye(head,side*.097,-.035,.198,.057,root.userData.eyes);
    tube(head,[[side*.04,.035,.202],[side*.1,.053,.203],[side*.16,.034,.182]],.018,hair);
    oval(head,side*.21,.035,.04,.065,.14,.085,hairLight);
  }
  oval(head,0,-.09,.23,.043,.058,.06,skin);
  tube(head,[[-.075,-.18,.183],[0,-.204,.208],[.077,-.171,.183]],.011,material(0x815b43));
  // Overlapping swept curls, instead of a flat cap of hair.
  for(let i=0;i<7;i++){const x=-.2+i*.063;const curl=oval(head,x,.12+Math.sin(i*.85)*.028,.14-Math.abs(x)*.22,.075,.1,.087,i%3?hair:hairLight);curl.rotation.z=-.7+i*.14;}
  const hat=group(head,0,.21,-.02);
  // Wavy, slightly tipped brim, with its visible stitched rim.
  const brim=new THREE.TorusGeometry(.48,.13,12,64);brim.rotateX(Math.PI/2);const b=mesh(hat,brim,coat);b.scale.set(1,.22,.84);b.rotation.z=-.09;
  loft(hat,[[0,-.015,0,.5],[0,.025,0,.5],[0,.09,0,.31]],coat,{depth:.85});
  const brimline=[];for(let i=0;i<=64;i++){const a=i/64*Math.PI*2;brimline.push([Math.sin(a)*.602,-.018-Math.sin(a)*.045,Math.cos(a)*.501]);}tube(hat,brimline,.008,thread,64);
  loft(hat,[[0,.04,0,.32],[-.015,.2,-.01,.287],[-.055,.39,-.01,.237],[-.12,.58,0,.18],[-.22,.72,.015,.12],[-.36,.77,.03,.075],[-.5,.71,.055,.025],[-.53,.67,.06,.004]],coat,{depth:.9,segments:48});
  loft(hat,[[0,.105,0,.316],[-.01,.19,0,.297]],lining,{depth:.92});
  for(const [x,y,z,s] of [[-.08,.34,.223,.04],[-.2,.57,.158,.035],[.095,.27,.245,.03]])star(hat,x,y,z,s);
  const moon=mesh(hat,new THREE.TorusGeometry(.048,.009,8,24,Math.PI*1.35),thread,-.16,.46,.209);moon.rotation.z=-.5;
  tube(hat,[[.2,.1,.2],[.32,.32,.1],[.34,.54,.06],[.43,.66,.07]],.013,hairLight);
  for(let i=0;i<5;i++)leaf(hat,.32+(i%2?.045:-.025),.28+i*.065,.12,.06,i%2?-.7:.65);
  for(let i=0;i<4;i++)oval(hat,.22+i*.03,.16+i*.015,.24,.019,.019,.02,material(i%2?0xd2c18a:0xa2a66f));
  const staff=group(body,.52,0,.26,true);root.userData.staff=staff;staff.rotation.z=-.08;
  tube(staff,[[0,.09,0],[-.02,.55,.01],[.005,1.3,0],[.04,2,.01],[.02,2.55,0]],.034,hairLight,36);
  tube(staff,[[.02,.15,.025],[.01,1,.028],[.05,1.8,.03],[.03,2.45,.025]],.009,gold);
  for(let i=0;i<6;i++)ring(staff,0,1.02+i*.032,0,.04,.009,boot,Math.PI/2);
  for(const y of [2.47,2.88])ring(staff,.02,y,0,y<2.5?.115:.16,.016,gold,Math.PI/2);
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2,c=Math.cos(a),s=Math.sin(a);tube(staff,[[.02+c*.06,2.42,s*.06],[.02+c*.17,2.64,s*.17],[.02+c*.16,2.89,s*.16],[.02+c*.23,3.04,s*.23]],.014,gold);oval(staff,.02+c*.23,3.04,s*.23,.024,.034,.024,gold);}
  oval(staff,.02,2.68,0,.069,.16,.069,new THREE.MeshBasicMaterial({color:0xffdda0}));
  const light=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xffdba3,transparent:true,opacity:.45,depthWrite:false}));light.position.set(.02,2.7,0);light.scale.setScalar(.65);staff.add(light);
  for(const side of [-1,1]){
    const leg=group(body,side*.19,.47,0,true);root.userData.legs.push(leg);
    oval(leg,0,-.13,0,.12,.23,.12,material(0x535944));oval(leg,0,-.28,.035,.13,.16,.14,boot);oval(leg,0,-.375,.11,.145,.09,.23,boot);
    for(let i=0;i<3;i++){const cuff=ring(leg,0,-.17-i*.05,0,.122,.018,material(0x817657),Math.PI/2);cuff.scale.z=.9;}
    tube(leg,[[-.1,-.39,.26],[0,-.414,.31],[.1,-.39,.26]],.01,thread);
  }
}

function faun(root,body){
  oval(body,0,.78,-.035,.29,.34,.23,fur);oval(body,0,1.12,0,.245,.32,.205,cream);
  oval(body,0,1.26,.14,.18,.2,.09,cream);
  for(const side of [-1,1]){
    const arm=oval(body,side*.265,1.08,.025,.085,.275,.09,cream);arm.rotation.z=side*.2;
    oval(body,side*.32,.85,.08,.075,.095,.07,cream);
    for(let i=0;i<4;i++){const tuft=leaf(body,side*(.17+i*.026),.86-i*.06,.13,.105,side*.6,furLight);tuft.scale.z*=2;}
  }
  const head=group(body,0,1.63,.025,true);root.userData.head=head;
  oval(head,0,-.045,0,.27,.29,.235,cream);
  oval(head,0,.1,-.06,.275,.2,.22,fur);
  for(const side of [-1,1]){
    const ear=group(head,side*.25,.035,0,true);root.userData.ears.push(ear);ear.rotation.z=-side*.35;
    const outline=new THREE.Shape();outline.moveTo(0,0);outline.quadraticCurveTo(side*.13,.17,side*.32,.13);outline.quadraticCurveTo(side*.2,-.13,0,-.065);
    const eg=new THREE.ExtrudeGeometry(outline,{depth:.028,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.025,bevelThickness:.024,curveSegments:14});mesh(ear,eg,furLight);const inner=mesh(ear,new THREE.ShapeGeometry(outline,16),blush,side*.025,.01,.055);inner.scale.setScalar(.72);
    eye(head,side*.105,-.035,.215,.062,root.userData.eyes);
    tube(head,[[side*.045,.048,.223],[side*.12,.068,.207],[side*.18,.038,.185]],.019,fur);
    oval(head,side*.15,-.105,.185,.065,.057,.043,blush);
    // Broad ram horns curl outward, down and back inward, with tapered tips.
    const path=[];for(let i=0;i<=44;i++){const t=i/44,a=-.6+t*Math.PI*1.85,r=.23*(1-t*.59);path.push(new THREE.Vector3(side*(.22+Math.sin(a)*r),.24+Math.cos(a)*r,-.07+.075*t));}
    const curve=new THREE.CatmullRomCurve3(path),frames=curve.computeFrenetFrames(80,false),pos=[],idx=[];
    for(let i=0;i<=80;i++){const t=i/80,c=curve.getPointAt(t),r=.095*Math.pow(1-t,.75)+.006;for(let j=0;j<=12;j++){const a=j/12*Math.PI*2,v=c.clone().addScaledVector(frames.normals[i],Math.cos(a)*r).addScaledVector(frames.binormals[i],Math.sin(a)*r);pos.push(v.x,v.y,v.z);if(i<80&&j<12){const k=i*13+j;idx.push(k,k+13,k+1,k+1,k+13,k+14);}}}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setIndex(idx);geometry.computeVertexNormals();mesh(head,geometry,horn);
    for(let i=1;i<23;i++){const t=i/24,c=curve.getPointAt(t),r=.095*Math.pow(1-t,.75)+.008;const ridge=ring(head,c.x,c.y,c.z,r,.007,material(0x88764f));ridge.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),curve.getTangentAt(t));}
  }
  oval(head,0,-.14,.235,.125,.09,.085,cream);oval(head,0,-.095,.303,.055,.034,.025,material(0x806b4d));
  tube(head,[[-.065,-.192,.27],[0,-.207,.295],[.065,-.192,.27]],.009,material(0x846b50));
  const muzzle=oval(head,0,-.19,.295,.028,.02,.012,material(0x806b4d));muzzle.userData.animated=true;root.userData.muzzle=muzzle;
  for(let i=0;i<5;i++){const tuft=leaf(head,(i-2)*.028,-.295+Math.abs(i-2)*.018,.1,.085,(i-2)*.18,fur);tuft.scale.z*=2.5;}
  for(let i=0;i<9;i++){const x=(i%5-2)*.08,y=.17+Math.floor(i/5)*.055,z=.13-Math.floor(i/5)*.08;const curl=oval(head,x,y,z,.065,.073,.068,i%2?fur:furLight);curl.rotation.z=i*.8;}
  loft(body,[[0,1.32,0,.23],[0,1.39,0,.21]],coat,{depth:.83});
  leaf(body,-.15,1.29,.18,.12,-.6,coat);leaf(body,.12,1.28,.19,.12,.5,coat);
  oval(body,0,1.28,.219,.042,.046,.025,gold);
  const tail=group(body,0,.8,-.22,true);root.userData.tail=tail;tail.rotation.x=-.5;
  oval(tail,0,.025,-.13,.105,.1,.21,fur);leaf(tail,0,.08,-.27,.13,.1,cream).rotation.x=-.9;
  for(const side of [-1,1]){
    const leg=group(body,side*.17,.64,0,true);root.userData.legs.push(leg);
    oval(leg,side*.025,-.105,-.015,.135,.23,.15,fur);oval(leg,0,-.33,-.055,.083,.18,.095,furLight);
    for(let i=0;i<7;i++){const a=i/7*Math.PI*2;leaf(leg,Math.sin(a)*.085,-.25,Math.cos(a)*.08-.015,.105,Math.sin(a)*.25,fur);}
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2,x=Math.sin(a)*.12,z=Math.cos(a)*.137-.015;const y=-.08-(i%3)*.055;tube(leg,[[x,y,z],[x*1.04,y-.055,z],[x*.93,y-.1,z*.9]],.004,furLight,8);}
    // Two toes leave a real cleft, visible even in the long gameplay shot.
    for(const toe of [-1,1]){const h=oval(leg,toe*.054,-.535,.055,.049,.08,.14,hoof);h.rotation.z=-side*.035;}
    oval(leg,0,-.44,-.025,.08,.1,.08,furLight);
  }
}

export function createCharacter(isFaun,glow){
  const root=new THREE.Group(),body=group(root,0,0,0,true);
  root.name=isFaun?'Pip':'The lamplighter';root.userData={body,legs:[],eyes:[],ears:[],isFaun};
  if(isFaun)faun(root,body);else lamplighter(root,body,glow);
  batchPart(body);return root;
}

export function animateExpression(root,time,motion=1,blowing=false){
  const phase=(time+(root.userData.isFaun?1.7:0))%5.6;
  const blink=phase>5.37?Math.max(.08,Math.abs(phase-5.485)/.115):1;
  root.userData.eyes.forEach(g=>g.scale.y=motion>.2?blink:1);
  root.userData.head.rotation.z=Math.sin(time*.65+(root.userData.isFaun?1:0))*.025*motion;
  root.userData.ears.forEach((g,i)=>g.rotation.x=Math.sin(time*1.3+i)*.055*motion);
  if(root.userData.muzzle)root.userData.muzzle.scale.y=blowing?.04:.02;
}
