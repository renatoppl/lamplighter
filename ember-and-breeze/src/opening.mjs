import { CatmullRomCurve3, Vector3, MathUtils } from 'three';

export const VALLEY_DURATION=21;
export const OPENING_DURATION=28;
const positionPath=new CatmullRomCurve3([
  new Vector3(67,82,190),new Vector3(57,76,155),new Vector3(40,60,108),new Vector3(22,39,61),new Vector3(10.7,28,32.25)
],false,'centripetal');
const targetPath=new CatmullRomCurve3([
  new Vector3(16,35,-260),new Vector3(10,29,-125),new Vector3(1,11,-30),new Vector3(-1,3,-5),new Vector3(-2,1,0)
],false,'centripetal');

export function valleyPose(progress,aspect=1.6){
  const p=MathUtils.clamp(progress,0,1);
  const raw=MathUtils.clamp((p-.17)/.83,0,1);
  const t=raw*raw*(3-2*raw);
  const position=positionPath.getPoint(t),target=targetPath.getPoint(t);
  const portrait=MathUtils.clamp((1-aspect)/.5,0,1),far=1-t;
  position.x-=portrait*32*far;
  position.z+=portrait*32*far;
  position.y+=portrait*7*far;
  return {position,target,fov:MathUtils.lerp(50+portrait*12,41,t),progress:p,travel:t,fog:MathUtils.lerp(.001,.018,Math.pow(t,2.5))};
}

export function portraitPose(aspect=1.6){
  const narrow=MathUtils.clamp((1.25-aspect)/.4,0,1);
  return {
    position:new Vector3(MathUtils.lerp(2.5,1.7,narrow),2.6,MathUtils.lerp(18.8,20,narrow)),
    target:new Vector3(MathUtils.lerp(-1.4,.95,narrow),MathUtils.lerp(1.35,.15,narrow),11),
    fov:aspect<.6?47:41,travel:1,fog:.018
  };
}

export function openingPose(progress,aspect=1.6){
  const elapsed=MathUtils.clamp(progress,0,1)*OPENING_DURATION;
  if(elapsed<=VALLEY_DURATION)return {...valleyPose(elapsed/VALLEY_DURATION,aspect),progress};
  const from=valleyPose(1,aspect),to=portraitPose(aspect);
  const t=MathUtils.smoothstep(elapsed,VALLEY_DURATION,OPENING_DURATION);
  return {position:from.position.lerp(to.position,t),target:from.target.lerp(to.target,t),
    fov:MathUtils.lerp(from.fov,to.fov,t),travel:1,fog:.018,progress};
}

export class OpeningFlight {
  constructor(){this.elapsed=0;this.active=true;this.paused=false;}
  get progress(){return Math.min(1,this.elapsed/OPENING_DURATION);}
  advance(dt){if(this.active&&!this.paused){this.elapsed=Math.min(OPENING_DURATION,this.elapsed+Math.max(0,dt));if(this.elapsed>=OPENING_DURATION)this.active=false;}return this.progress;}
  restart(){this.elapsed=0;this.active=true;this.paused=false;}
  skip(){this.elapsed=OPENING_DURATION;this.active=false;this.paused=false;}
}
