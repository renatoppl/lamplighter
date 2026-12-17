import test from 'node:test';
import assert from 'node:assert/strict';
import {PipBrain} from '../src/pip.mjs';
import {World} from '../src/world.js';
import {LAMPS,freshSave,kindle,puff,RELAY} from '../src/puzzle.mjs';
import {Vector3} from 'three';
function clearing(){const w={hero:{position:new Vector3(0,0,-31.6)},gateOpen:1,forestOpen:false,colliders:LAMPS.map(l=>({x:l.x,z:l.z,r:.43}))};for(const name of ['streamX','collision','findPath'])w[name]=World.prototype[name];return w;}
test('Lantern Song draws an idle Pip to the player; a committed flame cannot be commanded away',()=>{
  const w=clearing(),brain=new PipBrain({x:4,z:-29}),state=freshSave();state.villageOpen=true;
  const navigate=(start,end)=>w.findPath(end,start),context=()=>({lamps:LAMPS.map((l,i)=>({...l,lit:state.lamps[i]})),player:w.hero.position,navigate,blocked:(x,z)=>w.collision(x,z)});
  assert.equal(brain.invite(w.hero.position,navigate),'coming');for(let t=0;t<80;t++)brain.update(.05,context());
  assert.ok(Math.hypot(brain.position.x,brain.position.z+31.6)<.6);assert.equal(brain.mode,'rest');
  kindle(state,RELAY);let event=null,inhaleTicks=0;
  for(let t=0;t<200&&!event;t++){
    const events=brain.update(.05,context());if(brain.mode==='inhale'){inhaleTicks++;assert.equal(brain.invite({x:8,z:-28},navigate),'busy');}
    event=events.find(e=>e.type==='puff');
  }
  assert.ok(event,'Pip reaches, inhales and puffs without a player command');assert.ok(inhaleTicks>=28,'inhale is visibly telegraphed for roughly 1.5 seconds');
  assert.equal(puff(state,event.index,event.direction).relay,true);assert.equal(state.forestOpen,true);
});
test('Pip ignores unreachable flames and does not retarget when a closer flame appears',()=>{
  const w=clearing(),brain=new PipBrain({x:0,z:-28});const lamps=LAMPS.map(l=>({...l,lit:false}));lamps[4].lit=true;
  const context={lamps,player:w.hero.position,navigate:(start,end)=>w.findPath(end,start),blocked:(x,z)=>w.collision(x,z)};
  brain.update(.1,context);assert.equal(brain.target,-1);
  lamps[3].lit=true;brain.think=0;brain.update(.1,context);assert.equal(brain.target,3);
  lamps[0]={...lamps[0],x:1,z:-28,lit:true};for(let i=0;i<10;i++)brain.update(.1,context);assert.equal(brain.target,3);
});
test('Pip chooses by reachable path distance and a stable lamp-order tie break',()=>{
  const brain=new PipBrain({x:0,z:0}),lamps=[{x:0,z:2,lit:true},{x:5,z:0,lit:true}];
  const navigate=(_start,lamp)=>lamp.x===0?[{x:8,z:2},{x:0,z:2}]:[{x:5,z:0}];
  brain.update(.01,{lamps,player:{x:0,z:0},navigate,blocked:()=>false});assert.equal(brain.target,1);
});

test('a sideways puff can be retried by inviting Pip south, with no manual puff control',()=>{
  const w=clearing(),brain=new PipBrain({x:3.3,z:-34}),state=freshSave();state.villageOpen=true;
  const navigate=(start,end)=>w.findPath(end,start),context=()=>({lamps:LAMPS.map((l,i)=>({...l,lit:state.lamps[i]})),player:w.hero.position,navigate,blocked:(x,z)=>w.collision(x,z)});
  function awaitPuff(){for(let i=0;i<300;i++){const event=brain.update(.05,context()).find(e=>e.type==='puff');if(event)return puff(state,event.index,event.direction);}assert.fail('Pip never puffed');}
  kindle(state,RELAY);assert.equal(awaitPuff().relay,false);assert.equal(state.forestOpen,false);
  for(let i=0;i<30;i++)brain.update(.05,context());
  assert.equal(brain.invite(w.hero.position,navigate),'coming');for(let i=0;i<100;i++)brain.update(.05,context());
  kindle(state,RELAY);assert.equal(awaitPuff().relay,true);assert.equal(state.forestOpen,true);
});

test('the two aqueduct crescents produce opposite puffs through normal song and autonomous approach',()=>{
  for(const order of [[-1,1],[1,-1]]){
    const w=clearing();w.forestOpen=true;w.spans=[false,false];w.hero.position.set(0,0,-57);
    const state=freshSave();state.villageOpen=true;state.forestOpen=true;const brain=new PipBrain({x:0,z:-56});
    const navigate=(start,end)=>w.findPath(end,start),context=()=>({lamps:LAMPS.map((l,i)=>({...l,lit:state.lamps[i]})),player:w.hero.position,navigate,blocked:(x,z)=>w.collision(x,z)});
    for(const side of order){
      w.hero.position.set(side*2.25,0,-61);assert.equal(brain.invite(w.hero.position,navigate),'coming');
      for(let i=0;i<160;i++){brain.update(.05,context());if(brain.mode==='rest')break;}
      assert.equal(brain.mode,'rest');assert.ok(Math.hypot(brain.position.x-side*2.25,brain.position.z+61)<.55);
      kindle(state,5);let event;
      for(let i=0;i<180&&!event;i++)event=brain.update(.05,context()).find(e=>e.type==='puff');
      assert.ok(event);assert.equal(puff(state,event.index,event.direction).receiver,side<0?7:6);
      w.spans=[...state.spans];for(let i=0;i<26;i++)brain.update(.05,context());
    }
    assert.deepEqual(state.spans,[true,true]);
  }
});
