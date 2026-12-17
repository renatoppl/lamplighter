import { CatmullRomCurve3, Vector3, MathUtils } from 'three';

export const OPENING_DURATION=21;
const positionPath=new CatmullRomCurve3([
  new Vector3(67,82,190),new Vector3(57,76,155),new Vector3(40,60,108),new Vector3(22,39,61),new Vector3(10.7,28,32.25)
],false,'centripetal');
const targetPath=new CatmullRomCurve3([
  new Vector3(16,35,-260),new Vector3(10,29,-125),new Vector3(1,11,-30),new Vector3(-1,3,-5),new Vector3(-2,1,0)
],false,'centripetal');

export function openingPose(progress,aspect=1.6){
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

export class OpeningFlight {
  constructor(){this.elapsed=0;this.active=true;this.paused=false;}
  get progress(){return Math.min(1,this.elapsed/OPENING_DURATION);}
  advance(dt){if(this.active&&!this.paused){this.elapsed=Math.min(OPENING_DURATION,this.elapsed+Math.max(0,dt));if(this.elapsed>=OPENING_DURATION)this.active=false;}return this.progress;}
  restart(){this.elapsed=0;this.active=true;this.paused=false;}
  skip(){this.elapsed=OPENING_DURATION;this.active=false;this.paused=false;}
}
