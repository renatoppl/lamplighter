import * as THREE from 'three';
import {LAMPS,BRIDGE_RECEIVERS} from './puzzle.mjs';

const stone=new THREE.MeshStandardMaterial({color:0xa5b4a4,roughness:.92});
const pale=new THREE.MeshStandardMaterial({color:0xd0c9ab,roughness:.95});
const moss=new THREE.MeshStandardMaterial({color:0x6d8b73,roughness:1});
const dark=new THREE.MeshStandardMaterial({color:0x516e68,roughness:1});
function mesh(parent,geometry,material,x,y,z){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.receiveShadow=true;parent.add(m);return m;}
function box(parent,x,y,z,w,h,d,material=stone){return mesh(parent,new THREE.BoxGeometry(w,h,d),material,x,y,z);}
function cylinder(parent,x,y,z,r,h,material=stone,n=12){return mesh(parent,new THREE.CylinderGeometry(r,r*1.04,h,n),material,x,y,z);}
function curve(parent,points,r,material){const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return mesh(parent,new THREE.TubeGeometry(path,32,r,6,false),material,0,0,0);}
function ring(parent,x,z,r,material){const m=mesh(parent,new THREE.RingGeometry(r-.04,r,64),material,x,.12,z);m.rotation.x=-Math.PI/2;return m;}
function label(parent,text,x,z,width=4){const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');ctx.fillStyle='#ede4c9';ctx.font='28px Georgia';ctx.textAlign='center';ctx.fillText(text,256,58);const p=mesh(parent,new THREE.PlaneGeometry(width,width*96/512),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,side:THREE.DoubleSide}),x,.14,z);p.rotation.x=-Math.PI/2;}
function arch(parent,x,z,rotation=0,scale=1){
  const g=new THREE.Group();g.position.set(x,Math.abs(x)>10?-1.2:-5.8,z);g.rotation.y=rotation;g.scale.setScalar(scale);parent.add(g);
  for(const side of [-1,1]){box(g,side*2.2,1,0,.75,2,1.2,dark);box(g,side*2.2,2.1,0,.95,.25,1.4,pale);}
  for(let i=0;i<13;i++){const a=(i+.5)/13*Math.PI,m=box(g,Math.cos(a)*2.2,2.1+Math.sin(a)*2.2,0,.58,.67,1.25,i%3?pale:stone);m.rotation.z=a-Math.PI/2;}
}

// Built before the world's static batching; walkability lives in World.collision.
export function buildBridgesScenery(scene){
  const g=new THREE.Group();g.name='Sunken Bridges — old aqueduct';scene.add(g);
  box(g,0,-.28,-52,4.6,.6,10,pale);
  cylinder(g,0,-2.5,-61,6.7,4.7,dark,48);
  cylinder(g,0,-.12,-61,6.65,.32,stone,48);
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2,x=Math.sin(a),z=Math.cos(a);curve(g,[[x*5,.065,-61+z*5],[x*5.6,.065,-61+z*5.6],[x*6.5,.065,-61+z*6.5]],.012,dark);}
  for(let i=0;i<18;i++){const a=i*2.4,x=Math.sin(a)*6.35,z=-61+Math.cos(a)*6.35;if(Math.abs(x)<2)continue;for(let j=0;j<3;j++){const blade=box(g,x+j*.07,.16,z,.035,.32+j*.07,.035,moss);blade.rotation.z=.25-j*.24;}}
  ring(g,0,-61,5.9,new THREE.MeshBasicMaterial({color:0x7c9789,side:THREE.DoubleSide}));
  box(g,0,-2.5,-79,12,4.7,8,dark);
  box(g,0,-.12,-79,12,.32,8,stone);
  for(let z=-49;z>=-83;z-=.8){if(z<-66.5&&z>-75)continue;for(const x of [-.6,.05,.7])cylinder(g,x,.035,z,.3,.06,(Math.round(-z)%3)?pale:moss,7);}
  for(const side of [-1,1]){
    cylinder(g,side*9,-2.5,-61,1.6,4.7,dark,12);cylinder(g,side*9,-.05,-61,1.72,.2,pale,12);
    for(let i=0;i<6;i++){const a=(i/5*Math.PI)+Math.PI*(side<0?1:0),x=Math.sin(a)*6.2,z=-61+Math.cos(a)*6.2;if(Math.abs(x)<2.5)continue;box(g,x,.32,z,.55,.65,.55,moss);}
    // Ruined arches give the basin its history without blocking either invitation pad.
    for(let i=0;i<3;i++)arch(g,side*(14+i*5.5),-70-i*.7,0,1.2);
    for(let i=0;i<5;i++){const x=side*(12+i*4.7),z=-72-i*.6;box(g,x,1.6+i%2*.5,z,1,3.8+i%2,1.4,moss);box(g,x,3.6+i%2*.5,z,1.5,.3,1.8,pale);}
    for(let i=0;i<10;i++){const x=side*(13+i*.9),z=-55-Math.sin(i*1.7)*3;const b=mesh(g,new THREE.IcosahedronGeometry(1,1),moss,x,-.8,z);b.scale.set(1.4,1+i%3*.4,1.6);}
    for(let i=0;i<12;i++){const x=side*(7.5+i*.9),z=-80-Math.sin(i)*2;const b=mesh(g,new THREE.IcosahedronGeometry(1,1),dark,x,-1.2,z);b.scale.set(1.5,1.7,1.4);}
    for(let z=-49;z>=-55;z-=2){cylinder(g,side*2.3,.5,z,.12,1,pale);}
    curve(g,[[side*2.3,.9,-49],[side*2.3,.7,-52],[side*2.3,.9,-55]],.045,dark);
    for(let z=-77;z>=-83;z-=2){cylinder(g,side*5.7,.55,z,.15,1.1,pale);}
    curve(g,[[side*5.7,1,-77],[side*5.7,.8,-80],[side*5.7,1,-83]],.05,dark);
  }
  for(let i=0;i<36;i++){
    const side=i%2?1:-1,x=side*(12+Math.sin(i*2.3)*3+i%4),z=-58-(i%7)*3.5;
    const leaf=mesh(g,new THREE.CircleGeometry(.22+(i%4)*.13,12,.18,Math.PI*1.85),moss,x,-1.62,z);leaf.rotation.x=-Math.PI/2;
    if(i%5===0){const bloom=mesh(g,new THREE.IcosahedronGeometry(.14,0),pale,x,-1.48,z);bloom.scale.y=.6;}
  }
  // The new bridge rests on two ancient arches; the missing deck is the puzzle.
  arch(g,0,-69,Math.PI/2,.9);arch(g,0,-73,Math.PI/2,.9);
  for(const x of [-1,1])cylinder(g,x,.45,-82.9,.14,.9,pale);
  curve(g,[[-5,.8,-83.2],[0,.8,-83.6],[5,.8,-83.2]],.06,dark);
  label(g,'THE SUNKEN BRIDGES',0,-55.8,5.1);
  label(g,'SING  ·  WAIT  ·  KINDLE',0,-58,4.7);
  label(g,'THE GREAT BEACON',0,-81.5,4.5);
  for(const side of [-1,1]){
    const color=LAMPS[side<0?7:6].color,material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,side:THREE.DoubleSide});
    ring(g,side*2.25,-61,.8,material);
    // Arrows continue through the middle lamp toward the receiving island.
    curve(g,[[side*.9,.12,-61],[side*5.7,.12,-61]],.035,new THREE.MeshBasicMaterial({color:LAMPS[side<0?6:7].color,transparent:true,opacity:.6}));
    label(g,side<0?'PEARL →':'← AMBER',side*2.5,-59.6,2);
    for(const dz of [-.45,.45])curve(g,[[side*5,.12,-61+dz],[side*5.7,.12,-61]],.035,new THREE.MeshBasicMaterial({color:LAMPS[side<0?6:7].color}));
  }
}

export class BridgeMechanisms {
  constructor(scene,glow){
    this.group=new THREE.Group();scene.add(this.group);this.spans=[];this.channels=[];this.mist=[];
    this.water=new THREE.ShaderMaterial({uniforms:{time:{value:0}},side:THREE.DoubleSide,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p;uniform float time;void main(){float a=sin(p.x*1.8+sin(p.y*.7+time*.25)*.8+time*.5);float b=sin(p.y*2.4-p.x*.3-time*.4);float glint=pow(max(0.,a*b),14.);vec3 col=mix(vec3(.025,.085,.08),vec3(.07,.20,.17),.5+.5*sin(p.y*.15));gl_FragColor=vec4(col+glint*vec3(.10,.14,.10),1.);}`});
    const water=mesh(this.group,new THREE.PlaneGeometry(130,80,1,1),this.water,0,-1.65,-68);water.rotation.x=-Math.PI/2;
    for(let i=0;i<2;i++){
      const group=new THREE.Group();this.group.add(group);const color=LAMPS[BRIDGE_RECEIVERS[i]].color;
      for(let j=0;j<8;j++){box(group,0,-.09,-67.2-i*4-j*.51,3.2,.26,.47,j%3?stone:pale);}
      for(const x of [-1.6,1.6]){for(const z of [-67.2-i*4,-70.6-i*4]){cylinder(group,x,.53,z,.09,1.1,pale);}curve(group,[[x,1.03,-67.1-i*4],[x,.85,-69-i*4],[x,1.03,-70.9-i*4]],.035,new THREE.MeshBasicMaterial({color}));}
      const socket=mesh(this.group,new THREE.OctahedronGeometry(.22),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0}),i===0?-1.95:1.95,.7,-67);
      cylinder(this.group,socket.position.x,.25,-67,.23,.5,dark);
      const side=i===0?-1:1,channel=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.2});
      curve(this.group,[[side*9,.2,-61],[side*7,-.6,-65],[side*3,-.7,-69-i*4],[side*1.7,.05,-69-i*4]],.055,channel);
      this.spans.push({group,socket,level:0,active:false});this.channels.push(channel);
    }
    for(let i=0;i<14;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xb4dfcf,transparent:true,opacity:.12,depthWrite:false}));const x=(i%2?-1:1)*(7+i*1.8),z=-56-(i%5)*6;s.position.set(x,-.5,z);s.scale.set(13,3.8,1);this.group.add(s);this.mist.push({s,x,z,phase:i*2.1});}
  }
  sync(spans,animate=true){spans.forEach((active,i)=>{const s=this.spans[i];s.active=active;if(!animate)s.level=active?1:0;s.socket.material.emissiveIntensity=active?2:0;this.channels[i].opacity=active?.8:.18;});}
  update(dt,time,motion){
    this.water.uniforms.time.value=time*motion;
    for(const s of this.spans){s.level=THREE.MathUtils.damp(s.level,s.active?1:0,2.5,dt);s.group.visible=s.level>.015;s.group.position.y=-1.5*(1-s.level);}
    for(const m of this.mist){m.s.position.x=m.x+Math.sin(time*.08+m.phase)*1.6*motion;}
  }
}
