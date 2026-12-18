import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// A painted-water surface shared by the river, forest crossing and old aqueduct.
// World-space ripples keep their scale across differently sized meshes.
export function createWater({basin=false,bankAxis=0}={}){
  return new THREE.ShaderMaterial({
    name:'Quiet water',fog:true,side:THREE.DoubleSide,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{time:{value:0},basin:{value:basin?1:0},bankAxis:{value:bankAxis},reflectionMix:{value:0},tDiffuse:{value:null},color:{value:new THREE.Color()},textureMatrix:{value:new THREE.Matrix4()}}]),
    vertexShader:`
      varying vec3 waterPosition; varying vec2 waterUv;varying vec4 reflectionUv;uniform mat4 textureMatrix;
      #include <fog_pars_vertex>
      void main(){
        waterUv=uv;waterPosition=(modelMatrix*vec4(position,1.)).xyz;
        reflectionUv=textureMatrix*vec4(position,1.);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform float time;uniform float basin;uniform float bankAxis;
      varying vec3 waterPosition;varying vec2 waterUv;
      varying vec4 reflectionUv;uniform sampler2D tDiffuse;uniform float reflectionMix;
      #include <fog_pars_fragment>
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float waves(vec2 p){
        float slow=time*.18;
        return sin(p.x*.74+p.y*.31+slow)*.44+sin(p.y*1.13-p.x*.27-slow*.71)*.24+sin(p.x*2.1+p.y*.63+slow*.83+noise(p*.28)*2.)*.1;
      }
      float rectangle(vec2 p,vec2 size){vec2 q=abs(p)-size;return length(max(q,0.))+min(max(q.x,q.y),0.);}
      void main(){
        vec2 p=waterPosition.xz;
        float h=waves(p),dx=(waves(p+vec2(.06,0))-h)/.06,dz=(waves(p+vec2(0,.06))-h)/.06;
        vec3 n=normalize(vec3(-dx*.14,1.,-dz*.14));
        vec3 eye=normalize(cameraPosition-waterPosition),reflected=reflect(-eye,n);
        float fresnel=.20+.55*pow(1.-max(0.,dot(n,eye)),3.);
        float clouds=noise(reflected.xz*5.+p*.015+time*.006);
        vec3 sky=mix(vec3(.16,.28,.24),vec3(.47,.59,.48),smoothstep(.1,.95,reflected.y)*(.6+clouds*.4));
        // Soft upright dark shapes suggest the banks reflected in the water.
        float treeReflection=noise(vec2(p.x*.3+dx*.5,p.y*.055+dz*.4));
        sky*=.65+.35*smoothstep(.2,.7,treeReflection);
        if(reflectionMix>0.){
          vec2 ruv=reflectionUv.xy/reflectionUv.w+vec2(dx,dz)*.008;
          vec3 reflectedColor=texture2D(tDiffuse,ruv).rgb*.4;
          reflectedColor+=(texture2D(tDiffuse,ruv+vec2(.002,0)).rgb+texture2D(tDiffuse,ruv-vec2(.002,0)).rgb+texture2D(tDiffuse,ruv+vec2(0,.002)).rgb+texture2D(tDiffuse,ruv-vec2(0,.002)).rgb)*.15;
          sky=mix(sky,reflectedColor,reflectionMix);
        }
        float shore;
        if(basin>.5){
          shore=length(p-vec2(0,-61))-6.65;
          shore=min(shore,min(length(p-vec2(-9,-61))-1.72,length(p-vec2(9,-61))-1.72));
          shore=min(shore,rectangle(p-vec2(0,-79),vec2(6,4)));
          shore=min(shore,rectangle(p-vec2(0,-52),vec2(2.3,5)));
          // The old arch piers extend through the surface beyond the courtyard.
          for(int i=0;i<3;i++){
            float x=14.+float(i)*5.5,z=-70.-float(i)*.7;
            vec2 pier=vec2(abs(p.x)-x,p.y-z);
            shore=min(shore,min(rectangle(pier-vec2(2.64,0),vec2(.45,.72)),rectangle(pier+vec2(2.64,0),vec2(.45,.72))));
          }
        }else{
          float u=bankAxis>.5?waterUv.y:waterUv.x;shore=min(u,1.-u)*7.;
        }
        float shallows=exp(-max(shore,0.)*1.15);
        vec3 deep=mix(vec3(.035,.115,.105),vec3(.06,.17,.15),noise(p*.12));
        vec3 water=mix(deep,vec3(.16,.29,.22),shallows*.62);
        // Broken, drifting caustics stay underneath the reflected sky.
        float caustic=pow(max(0.,sin(p.x*2.3+h)*sin(p.y*2.8-h*.7)),9.);
        water+=vec3(.13,.18,.10)*caustic*(.07+shallows*.3);
        vec3 col=mix(water,sky,fresnel);
        float ribbon=sin(shore*9.-time*.43+noise(p*.9)*2.);
        float foam=pow(max(0.,ribbon),12.)*exp(-max(shore,0.)*2.)*smoothstep(-.06,.16,shore);
        col=mix(col,vec3(.56,.65,.48),foam*.3);
        vec3 sun=normalize(vec3(-.5,.85,.22));
        float sparkle=pow(max(0.,dot(reflect(-sun,n),eye)),110.);
        col+=vec3(.8,.71,.44)*sparkle*.45;
        // Long, rare highlights rather than a regular grid of white flecks.
        float silk=pow(max(0.,sin(p.y*4.2+sin(p.x*.5)+h*3.+time*.16)),24.);
        col+=vec3(.19,.23,.16)*silk*smoothstep(.57,.83,noise(p*.45+time*.015))*.22;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}

export function createReflectiveWater(geometry){
  const shader=createWater({basin:true});
  const surface=new Reflector(geometry,{textureWidth:768,textureHeight:768,clipBias:.003,multisample:0,shader});
  shader.dispose();surface.material.fog=true;surface.material.side=THREE.DoubleSide;
  const reflect=surface.onBeforeRender;surface.reflectionEnabled=true;
  surface.onBeforeRender=function(renderer,scene,camera){
    this.material.uniforms.reflectionMix.value=this.reflectionEnabled?.85:0;
    if(this.reflectionEnabled)reflect.call(this,renderer,scene,camera);
  };
  return surface;
}
