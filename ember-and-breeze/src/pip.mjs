import {pathLength} from './navigation.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class PipBrain {
  constructor(position){this.position=position;this.mode='idle';this.target=-1;this.path=[];this.timer=0;this.think=0;this.walking=false;this.facing=0;this.invitation=null;this.invitationTime=0;}
  invite(player,navigate){
    if(this.target>=0||this.mode==='puff')return 'busy';
    this.invitation={x:player.x,z:player.z};this.invitationTime=8;
    this.path=navigate(this.position,this.invitation);this.mode='called';
    return 'coming';
  }
  update(dt,{lamps,player,navigate,blocked}){
    const events=[];this.walking=false;this.think-=dt;this.invitationTime=Math.max(0,this.invitationTime-dt);
    if(this.target>=0&&!lamps[this.target]?.lit){this.target=-1;this.mode='idle';this.path=[];this.think=0;}
    if(this.mode==='puff'){this.timer-=dt;if(this.timer<=0){this.mode='idle';this.think=0;}return events;}
    if(this.mode==='inhale'){
      this.timer-=dt;
      if(this.timer<=0){const lamp=lamps[this.target],a=Math.atan2(lamp.x-this.position.x,lamp.z-this.position.z),snapped=Math.round(a/(Math.PI/4))*Math.PI/4;events.push({type:'puff',index:this.target,direction:{x:Math.sin(snapped),z:Math.cos(snapped)}});this.target=-1;this.mode='puff';this.timer=1.2;this.path=[];}
      return events;
    }
    if(this.target<0&&this.think<=0){
      this.think=.7;let best=null;
      lamps.forEach((lamp,index)=>{
        if(!lamp.lit||lamp.unreachable||distance(this.position,lamp)>28)return;
        // Keep the final approach on Pip's side of the flame. Grid rounding at the
        // lamp's blocked center must not turn a west-side invitation into a south puff.
        const d=distance(this.position,lamp),approach=d>1.2?{x:lamp.x+(this.position.x-lamp.x)/d*1.15,z:lamp.z+(this.position.z-lamp.z)/d*1.15}:this.position;
        let route=navigate(this.position,blocked(approach.x,approach.z)?lamp:approach);
        if(!route.length&&d>1.8)route=navigate(this.position,lamp);
        const end=route.at(-1)||this.position;
        if(distance(end,lamp)>1.8||!route.length&&distance(this.position,lamp)>1.8)return;
        const length=pathLength(this.position,route);
        if(!best||length<best.length-.01)best={index,route,length};
      });
      if(best){this.target=best.index;this.path=best.route;this.mode='approach';this.invitation=null;events.push({type:'notice',index:best.index});}
      else if(this.mode!=='called'&&this.mode!=='rest'&&distance(this.position,player)>4){this.path=navigate(this.position,player);this.mode='follow';}
    }
    if(this.mode==='rest'&&this.invitationTime<=0){this.mode='idle';this.invitation=null;}
    if(this.path.length){
      const goal=this.path[0],d=distance(this.position,goal),step=Math.min(d,dt*(this.mode==='approach'?2.1:3.5));
      if(d>.001){const x=this.position.x+(goal.x-this.position.x)/d*step,z=this.position.z+(goal.z-this.position.z)/d*step;
        if(!blocked(x,z)){this.facing=Math.atan2(goal.x-this.position.x,goal.z-this.position.z);this.position.x=x;this.position.z=z;this.walking=true;}else{this.path=[];this.target=-1;this.mode='idle';this.think=0;return events;}}
      if(d<.1||step===d)this.path.shift();
      if(this.mode==='follow'&&distance(this.position,player)<2.2){this.path=[];this.mode='idle';}
    }
    if(!this.path.length){
      if(this.target>=0){const lamp=lamps[this.target];if(distance(this.position,lamp)<=1.8){this.mode='inhale';this.timer=1.5;this.facing=Math.atan2(lamp.x-this.position.x,lamp.z-this.position.z);events.push({type:'inhale',index:this.target});}else{this.target=-1;this.mode='idle';this.think=0;}}
      else if(this.mode==='called'){this.mode='rest';events.push({type:'arrive'});}
    }
    return events;
  }
}
