import * as THREE from 'three';

// The distant valley is scenic only. The original village owns gameplay geometry.
const peaks=[
  {x:35,z:-445,rx:165,rz:139,h:228},
  {x:7,z:-453,rx:83,rz:95,h:203},
  {x:64,z:-458,rx:90,rz:91,h:210},
  {x:42,z:-481,rx:105,rz:87,h:205},
  {x:-88,z:-472,rx:136,rz:137,h:158},
  {x:157,z:-510,rx:149,rz:129,h:183},
  {x:-235,z:-560,rx:180,rz:170,h:130},
  {x:285,z:-630,rx:190,rz:165,h:150},
];
const clamp=THREE.MathUtils.clamp;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const noise=(x,z)=>Math.sin(x*.027+Math.sin(z*.019)*1.8)*Math.cos(z*.024)+.34*Math.sin(x*.097+z*.071)+.15*Math.cos(x*.21-z*.12);

export function valleyHeight(x,z){
  const villageBlend=smooth(50,78,Math.hypot(x,z));
  const foothills=5+noise(x,z)*5.5;
  const left=67*Math.exp(-((x+210)**2/24000+(z+120)**2/88000));
  const right=80*Math.exp(-((x-240)**2/26000+(z+145)**2/120000));
  let mountain=0;
  for(const p of peaks){const dx=(x-p.x)/p.rx,dz=(z-p.z)/p.rz,r=Math.hypot(dx,dz),a=Math.atan2(dz,dx);const ridge=1+(.24*Math.sin(a*5+r*8)+.1*Math.sin(a*11-r*5))*smooth(.03,.28,r);const relief=(Math.sin(x*.11+z*.075)*3+Math.cos(z*.12-x*.09)*2)*smooth(.025,.2,r)*(1-smooth(.7,1,r));mountain=Math.max(mountain,Math.pow(Math.max(0,1-r*ridge),1.2)*p.h+relief);}
  const valleyCarve=1-.83*Math.exp(-((x+18+Math.sin(z*.013)*20)**2)/2200);
  const height= -.72+villageBlend*(Math.max(mountain,(foothills+left+right)*valleyCarve)+noise(x,z)*1.8*smooth(50,140,-z));
  const basin=smooth(46,55,-z)*(1-smooth(86,104,-z))*(1-smooth(35,52,Math.abs(x)));
  return THREE.MathUtils.lerp(height,-5,basin);
}

function material(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:1,...extra});}
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function softCloud(){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;const ctx=canvas.getContext('2d');
  for(const [x,y,r,alpha] of [[68,69,48,.28],[111,58,55,.32],[162,64,52,.28],[193,75,32,.18]]){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(240,245,222,${alpha})`);g.addColorStop(1,'rgba(240,245,222,0)');ctx.fillStyle=g;ctx.fillRect(0,0,256,128);}
  return new THREE.CanvasTexture(canvas);
}

export class Landscape {
  constructor(scene,glow){
    this.group=new THREE.Group();this.group.name='Scenic valley — not a playable region';scene.add(this.group);this.random=rng(135909);this.mist=[];this.birds=[];
    this.buildSky();this.buildTerrain();this.buildRiver();this.buildForest();this.buildRoute();this.buildBeacon(glow);this.buildAtmosphere();
  }
  buildSky(){
    const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{},vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
      varying vec3 direction;
      void main(){
        vec3 d=normalize(direction);
        vec3 horizon=vec3(.28,.40,.35),zenith=vec3(.055,.15,.19);
        float elevation=smoothstep(-.04,.7,d.y);
        vec3 col=mix(horizon,zenith,elevation);
        float warmth=pow(max(0.,dot(d,normalize(vec3(-.55,.17,-1.)))),6.);
        col+=vec3(.13,.08,.025)*warmth;
        float sun=pow(max(0.,dot(d,normalize(vec3(-.55,.17,-1.)))),2500.);
        col+=vec3(.9,.73,.43)*sun*.65;
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        col+=(grain-.5)*.007;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(1250,32,20),mat);this.sky.renderOrder=-10;this.group.add(this.sky);
  }
  buildTerrain(){
    const geo=new THREE.PlaneGeometry(1100,1200,220,240);geo.rotateX(-Math.PI/2);geo.translate(0,0,-300);const pos=geo.attributes.position,colors=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),y=valleyHeight(x,z);pos.setY(i,y);
      const n=noise(x,z),heightMix=smooth(55,145,y),c=new THREE.Color(0x546f50).lerp(new THREE.Color(0x657b78),heightMix);
      if(y>139+n*7)c.lerp(new THREE.Color(0xd4d9c1),smooth(139+n*7,187,y));
      c.offsetHSL(n*.008,-.025,clamp(n*.025,-.055,.055));colors.push(c.r,c.g,c.b);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    this.terrain=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));this.terrain.receiveShadow=true;this.group.add(this.terrain);
  }
  riverX(z){
    if(z>=-45&&z<=45)return -12.4+Math.sin(z*.15)*1.5;
    const blend=smooth(40,90,Math.abs(z));return THREE.MathUtils.lerp(-12.4,-22+Math.sin(z*.013)*21+Math.sin(z*.005)*18,blend);
  }
  buildRiver(){
    const p=[],uv=[],indices=[];
    for(let i=0;i<=260;i++){const z=280-i*2.2,x=this.riverX(z),width=3.1+Math.abs(z)*.007;for(let side of [-1,1]){const xx=x+side*width;p.push(xx,valleyHeight(xx,z)+.22,z);uv.push(side===-1?0:1,i*.1);}if(i<260&&(z>43||z<-41)){const k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    this.riverMaterial=new THREE.MeshStandardMaterial({color:0x8ab9ad,roughness:.24,metalness:.34,emissive:0x365a54,emissiveIntensity:.12,side:THREE.DoubleSide});this.group.add(new THREE.Mesh(g,this.riverMaterial));
    // Small irregular highlights follow the stream rather than forming a bright stripe.
    const shimmer=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xdce7c0,transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide}),180),o=new THREE.Object3D();
    for(let i=0;i<180;i++){const z=-270+this.random()*530,x=this.riverX(z)+(this.random()-.5)*3;if(Math.abs(z)<45){o.scale.set(0,0,0);}else{o.scale.set(1+this.random()*4,.1+this.random()*.22,1);}o.position.set(x,valleyHeight(x,z)+.25,z);o.rotation.set(-Math.PI/2,0,this.random()*.3);o.updateMatrix();shimmer.setMatrixAt(i,o.matrix);}this.group.add(shimmer);
  }
  buildForest(){
    const trees=[],random=this.random;let attempts=0;
    while(trees.length<8000&&attempts++<45000){const x=(random()-.5)*810,z=195-random()*840,y=valleyHeight(x,z);if(Math.abs(x)<49&&z<-47&&z>-108||Math.hypot(x,z)<50||y>125||Math.abs(x-this.riverX(z))<7||Math.abs(x)<8&&z>-180&&z<-45)continue;trees.push({x,y,z,s:4+random()*8,kind:random(),tint:random()});}
    const leaves=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),material(0xffffff),trees.length*2),trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.2,.35,1,5),material(0x53604a),trees.length),pine=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),material(0xffffff),trees.length*2),o=new THREE.Object3D();
    for(let i=0;i<trees.length;i++){const t=trees[i],c=new THREE.Color([0x244c3c,0x355c43,0x38634a,0x496d4e][i%4]).offsetHSL((t.tint-.5)*.035,0,(t.tint-.5)*.018);
      o.position.set(t.x,t.y+t.s*.3,t.z);o.rotation.set(0,t.tint*6,0);o.scale.set(t.s*.15,t.s*.65,t.s*.15);o.updateMatrix();trunks.setMatrixAt(i,o.matrix);
      for(let j=0;j<2;j++){const idx=i*2+j,s=t.s*(j?.29:.43);o.position.set(t.x+j*.7,t.y+t.s*(j?.87:.66),t.z);o.rotation.set(0,t.tint*6,0);o.scale.set(s,t.s*(j?.24:.3),s*.9);if(t.kind>.6)o.scale.setScalar(0);o.updateMatrix();leaves.setMatrixAt(idx,o.matrix);leaves.setColorAt(idx,c);
        o.position.set(t.x,t.y+t.s*(j?.86:.56),t.z);o.scale.set(t.s*(j?.24:.37),t.s*.7,t.s*(j?.24:.37));if(t.kind<=.6)o.scale.setScalar(0);o.updateMatrix();pine.setMatrixAt(idx,o.matrix);pine.setColorAt(idx,c.clone().offsetHSL(.015,0,-.02));
      }
    }
    this.group.add(leaves,trunks,pine);
  }
  buildRoute(){
    const route=[[-1,-43],[1,-70],[-4,-108],[4,-145],[28,-182],[-8,-219],[40,-256],[-7,-295],[62,-335],[12,-365],[65,-391],[34,-428],[35,-445]];
    const curve=new THREE.CatmullRomCurve3(route.map(([x,z])=>new THREE.Vector3(x,0,z)));const points=curve.getPoints(320),verts=[],indices=[];
    points.forEach((p,i)=>{const tangent=curve.getTangent(i/320),normal=new THREE.Vector3(-tangent.z,0,tangent.x);const width=i>190?1:1.45;for(const s of [-1,1]){const x=p.x+normal.x*width*s,z=p.z+normal.z*width*s;verts.push(x,valleyHeight(x,z)+.19,z);}if(i<320){const k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}});
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();this.group.add(new THREE.Mesh(geo,material(0x9a9d79,{side:THREE.DoubleSide})));
    const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.2,.3,2.5,5),material(0x6c8070),18),o=new THREE.Object3D();for(let i=0;i<18;i++){const p=curve.getPoint((i+1)/20);o.position.set(p.x+2.4,valleyHeight(p.x+2.4,p.z)+1.25,p.z);o.scale.set(1,1,1);o.updateMatrix();posts.setMatrixAt(i,o.matrix);}this.group.add(posts);
  }
  buildBeacon(glow){
    const y=valleyHeight(35,-445),g=new THREE.Group();g.position.set(35,y,-445);this.group.add(g);this.beacon=g;
    const stone=material(0x99b0a6),bronze=material(0x556d66);
    const plinth=new THREE.Mesh(new THREE.CylinderGeometry(3.5,5,3,8),stone);plinth.position.y=.8;g.add(plinth);
    const tower=new THREE.Mesh(new THREE.CylinderGeometry(1.7,2.7,12,8),stone);tower.position.y=7;g.add(tower);
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2;const post=new THREE.Mesh(new THREE.CylinderGeometry(.15,.18,5,6),bronze);post.position.set(Math.sin(a)*2.4,15,Math.cos(a)*2.4);g.add(post);}
    const roof=new THREE.Mesh(new THREE.ConeGeometry(3.3,3.7,8),bronze);roof.position.y=19;g.add(roof);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.45,10,8),stone);cap.position.y=21;g.add(cap);
    // A faint heart remains: a destination to kindle, not a beacon already restored.
    const heart=new THREE.Mesh(new THREE.OctahedronGeometry(.65),new THREE.MeshBasicMaterial({color:0xe1f7c6,fog:false}));heart.position.y=15;g.add(heart);
    this.beaconGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xdeefbb,transparent:true,opacity:.6,depthWrite:false,fog:false}));this.beaconGlow.position.y=15;this.beaconGlow.scale.set(16,16,1);g.add(this.beaconGlow);
    const rayMat=new THREE.MeshBasicMaterial({color:0xcef2c2,transparent:true,opacity:.045,depthWrite:false,side:THREE.DoubleSide,fog:false});const ray=new THREE.Mesh(new THREE.ConeGeometry(4,78,12,1,true),rayMat);ray.position.y=56;ray.rotation.z=Math.PI;g.add(ray);
  }
  buildAtmosphere(){
    const cloud=softCloud();for(let i=0;i<35;i++){const x=(this.random()-.5)*620,z=-70-this.random()*580,y=valleyHeight(x,z)+6+this.random()*9;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:cloud,color:0xd2dfcb,transparent:true,opacity:.18+this.random()*.2,depthWrite:false,fog:false}));s.position.set(x,y,z);s.scale.set(65+this.random()*110,12+this.random()*20,1);this.group.add(s);this.mist.push({sprite:s,x,z,phase:this.random()*6.28});}
    for(let i=0;i<8;i++){const geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.8,0,0),new THREE.Vector3(0,-.16,0),new THREE.Vector3(.8,0,0)]),bird=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0x354e48,transparent:true,opacity:.55}));bird.position.set(-35+i*5,63+Math.sin(i)*4,-100-i*9);this.group.add(bird);this.birds.push({bird,x:bird.position.x,z:bird.position.z,phase:i});}
  }
  update(time,camera,motion=1){
    this.sky.position.copy(camera.position);
    this.beaconGlow.material.opacity=.55+Math.sin(time*.65)*.09*motion;
    for(const m of this.mist){m.sprite.position.x=m.x+Math.sin(time*.025+m.phase)*8*motion;}
    for(const {bird,x,z,phase} of this.birds){bird.position.x=x+Math.sin(time*.045+phase)*12*motion;bird.position.z=z+Math.cos(time*.035+phase)*6*motion;const p=bird.geometry.attributes.position;p.setY(0,Math.sin(time*2.1+phase)*.25*motion);p.setY(2,Math.sin(time*2.1+phase)*.25*motion);p.needsUpdate=true;}
  }
}
