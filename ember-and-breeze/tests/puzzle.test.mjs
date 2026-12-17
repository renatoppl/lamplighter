import test from 'node:test';
import assert from 'node:assert/strict';
import {LAMPS,RELAY,RECEIVER,freshSave,validateSave,kindle,puff,nearestLamp,replayBridges,BRIDGE_RELAY,BRIDGE_RECEIVERS} from '../src/puzzle.mjs';

test('each village spark is remembered after Pip extinguishes it, and the gate latches permanently',()=>{
  const state=freshSave();
  for(const index of [2,0,1]){assert.equal(kindle(state,index),true);assert.equal(kindle(state,index),false);puff(state,index,{x:1,z:0});assert.equal(state.charged[index],true);}
  assert.equal(state.villageOpen,true);assert.ok(state.lamps.every(v=>!v));
  assert.equal(validateSave(JSON.parse(JSON.stringify(state))).villageOpen,true);
});
test('the forest receiver needs a northward puff, accepts generous diagonals, and stays unlocked',()=>{
  for(const direction of [{x:0,z:-1},{x:.707,z:-.707},{x:-.707,z:-.707}]){
    const state=freshSave();state.villageOpen=true;kindle(state,RELAY);
    assert.equal(puff(state,RELAY,direction).relay,true);assert.equal(state.forestOpen,true);assert.equal(state.lamps[RECEIVER],true);
    kindle(state,RELAY);puff(state,RELAY,{x:1,z:0});assert.equal(state.forestOpen,true);
  }
  const state=freshSave();assert.equal(kindle(state,RELAY),false);state.villageOpen=true;
  assert.equal(kindle(state,RECEIVER),false);kindle(state,RELAY);assert.equal(puff(state,RELAY,{x:1,z:0}).relay,false);assert.equal(state.forestOpen,false);
});
test('interaction never selects the unreachable receiver or a distant lamp',()=>{
  LAMPS.slice(0,4).forEach((l,i)=>assert.equal(nearestLamp(l.x+1,l.z),i));
  assert.equal(nearestLamp(0,-44),-1);assert.equal(nearestLamp(0,17),-1);
});
test('new saves validate progress and preserve old prototype saves by rejecting the old schema',()=>{
  const state=freshSave();for(let i=0;i<3;i++)kindle(state,i);kindle(state,RELAY);puff(state,RELAY,{x:0,z:-1});state.area='forest';state.x=1;state.z=-47;state.completed=false;
  assert.deepEqual(validateSave(JSON.parse(JSON.stringify(state))),state);
  for(const raw of [null,{}, {...state,version:1},{...state,lamps:[]},{...state,charged:[true,'yes',false]}])assert.deepEqual(validateSave(raw),freshSave());
  const bad=validateSave({...freshSave(),x:Infinity,z:-999,area:'forest',forestOpen:true,completed:true});
  assert.equal(bad.x,0);assert.equal(bad.z,-14.5);assert.equal(bad.area,'village');assert.equal(bad.forestOpen,false);assert.equal(bad.completed,false);
});

test('both bridge receivers accept their cardinal and diagonal puffs in either order and remember partial progress',()=>{
  for(const order of [[-1,1],[1,-1]])for(const z of [0,-.707,.707]){
    const state=freshSave();state.villageOpen=true;state.forestOpen=true;
    for(const [step,side] of order.entries()){
      kindle(state,BRIDGE_RELAY);const result=puff(state,BRIDGE_RELAY,{x:side*(z===0?1:.707),z});
      assert.equal(result.receiver,side<0?6:7);assert.equal(state.spans.filter(Boolean).length,step+1);
      const restored=validateSave({...state,area:'bridges',x:2,z:-61});assert.deepEqual(restored.spans,state.spans);
      kindle(state,BRIDGE_RELAY);puff(state,BRIDGE_RELAY,{x:0,z:-1});assert.deepEqual(state.spans,restored.spans,'a miss never removes a restored span');
    }
    assert.equal(kindle(state,6),false);assert.equal(kindle(state,7),false);
  }
});
test('approved v2 journeys migrate without losing their crossing or treating the new area as completed',()=>{
  const old={version:2,lamps:[false,false,false,false,true],charged:[true,true,true],villageOpen:true,forestOpen:true,area:'forest',x:1,z:-47,completed:true};
  const next=validateSave(old);assert.equal(next.version,3);assert.equal(next.forestOpen,true);assert.equal(next.z,-47);assert.equal(next.completed,false);assert.deepEqual(next.spans,[false,false]);assert.equal(next.lamps.length,8);
  assert.equal(old.version,2,'migration leaves the legacy save object intact');
});
test('saving during a spark flight completes the earned crossing on reload',()=>{
  const state=freshSave();state.villageOpen=true;state.pendingReceiver=4;
  const forest=validateSave(state);assert.equal(forest.forestOpen,true);assert.equal(forest.pendingReceiver,null);
  forest.pendingReceiver=7;const bridge=validateSave(forest);assert.deepEqual(bridge.spans,[false,true]);assert.equal(bridge.lamps[7],true);
  const invalid=validateSave({...freshSave(),pendingReceiver:7});assert.deepEqual(invalid.spans,[false,false]);
});
test('new endpoint and restored progress survive serialization with safe position limits',()=>{
  const state=freshSave();state.villageOpen=true;state.forestOpen=true;state.lamps[4]=true;
  for(const x of [-1,1]){kindle(state,5);puff(state,5,{x,z:0});}
  state.completed=true;state.area='bridges';state.x=0;state.z=-82;
  assert.deepEqual(validateSave(JSON.parse(JSON.stringify(state))),state);
  assert.equal(validateSave({...state,spans:[false,false],lamps:[false,false,false,false,true,false,false,false]}).completed,false);
});

test('replaying the aqueduct resets only its puzzle and returns both characters to a safe starting area',()=>{
  const state=freshSave();assert.equal(replayBridges(state),false);
  [0,1,2].forEach(i=>kindle(state,i));kindle(state,3);puff(state,3,{x:0,z:-1});
  for(const x of [-1,1]){kindle(state,5);puff(state,5,{x,z:0});}
  state.completed=true;state.z=-82;assert.equal(replayBridges(state),true);
  assert.equal(state.villageOpen,true);assert.equal(state.forestOpen,true);assert.deepEqual(state.charged,[true,true,true]);
  assert.deepEqual(state.spans,[false,false]);assert.equal(state.completed,false);assert.equal(state.z,-57);
  assert.deepEqual(validateSave(state),state);
});
