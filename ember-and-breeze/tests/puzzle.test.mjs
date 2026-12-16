import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, LAMPS, isSolved,nearestLamp,validateSave,freshSave } from '../src/puzzle.mjs';

test('each verse has exactly one accepted constellation among all 32 possibilities',()=>{
  CHAPTERS.forEach((c,stage)=>{const solutions=[];for(let mask=0;mask<32;mask++){const lights=LAMPS.map((_,i)=>!!(mask&(1<<i)));if(isSolved(stage,lights))solutions.push(lights);}assert.deepEqual(solutions,[c.target]);});
  assert.equal(isSolved(3,[true,true,true,true,true]),false);
});
test('the complete route requires both lighting and extinguishing, and every next verse is achievable',()=>{
  let lights=freshSave().lamps,kindles=0,breezes=0;CHAPTERS.forEach((chapter,stage)=>{assert.equal(isSolved(stage,lights),false);chapter.target.forEach((target,i)=>{if(lights[i]!==target){target?kindles++:breezes++;lights[i]=target;}});assert.equal(isSolved(stage,lights),true);});assert.equal(kindles,8);assert.equal(breezes,5);
});
test('interaction uses real proximity and does not select distant lanterns',()=>{
  LAMPS.forEach((l,i)=>{assert.equal(nearestLamp(l.x+1,l.z),i);});assert.equal(nearestLamp(0,0),-1);assert.equal(nearestLamp(0,17),-1);
});
test('saved games resume with a valid stage and bounded finite coordinates',()=>{
  const good={...freshSave(),stage:2,lamps:[true,false,true,false,false],x:5,z:-3};assert.deepEqual(validateSave(good),good);
  for(const bad of [null,{}, {...good,stage:99},{...good,lamps:['yes',false,false,false,false]},{...good,lamps:[]},{...good,version:2}])assert.deepEqual(validateSave(bad),freshSave());
  assert.equal(validateSave({...good,x:Infinity}).x,0);assert.equal(validateSave({...good,z:-200}).z,-17);assert.equal(validateSave({...good,completed:true}).completed,false);assert.equal(validateSave({...good,stage:3,completed:true}).completed,true);
});
