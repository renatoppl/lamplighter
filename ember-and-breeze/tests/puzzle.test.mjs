import test from 'node:test';
import assert from 'node:assert/strict';
import {LAMPS,RELAY,RECEIVER,freshSave,validateSave,kindle,puff,nearestLamp} from '../src/puzzle.mjs';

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
  const state=freshSave();for(let i=0;i<3;i++)kindle(state,i);kindle(state,RELAY);puff(state,RELAY,{x:0,z:-1});state.area='forest';state.x=1;state.z=-47;state.completed=true;
  assert.deepEqual(validateSave(JSON.parse(JSON.stringify(state))),state);
  for(const raw of [null,{}, {...state,version:1},{...state,lamps:[]},{...state,charged:[true,'yes',false]}])assert.deepEqual(validateSave(raw),freshSave());
  const bad=validateSave({...freshSave(),x:Infinity,z:-999,area:'forest',forestOpen:true,completed:true});
  assert.equal(bad.x,0);assert.equal(bad.z,-14.5);assert.equal(bad.area,'village');assert.equal(bad.forestOpen,false);assert.equal(bad.completed,false);
});
