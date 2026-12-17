import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {World} from '../src/world.js';
import {LAMPS} from '../src/puzzle.mjs';
export function grove(){const w={hero:{position:new Vector3(0,0,11)},gateOpen:0,forestOpen:false,spans:[false,false],colliders:[{x:0,z:0,r:1.85},...LAMPS.map(l=>({x:l.x,z:l.z,r:.43})),{x:-8.7,z:-13.7,r:2.52},{x:8.8,z:-13.4,r:2.76},{x:-4,z:-18,r:.87},{x:5,z:-19,r:.81},{x:-5,z:-21,r:.9},{x:4,z:-23,r:.87}]};for(const name of ['streamX','collision','findPath'])w[name]=World.prototype[name];return w;}
test('the complete route respects the closed gate, open corridor, water and unlocked bridge',()=>{
  const w=grove();for(const target of LAMPS.slice(0,3)){const path=w.findPath(target);assert.ok(path.length);assert.ok(path.every(p=>!w.collision(p.x,p.z)));w.hero.position.copy(path.at(-1));}
  assert.equal(w.findPath({x:0,z:-30}).length,0);
  w.gateOpen=1;let path=w.findPath({x:0,z:-31.6});assert.ok(path.length);assert.ok(path.every(p=>!w.collision(p.x,p.z)));w.hero.position.copy(path.at(-1));
  assert.equal(w.findPath({x:0,z:-47.5}).length,0);
  w.forestOpen=true;path=w.findPath({x:0,z:-47.5});assert.ok(path.length);assert.ok(path.every(p=>!w.collision(p.x,p.z)));w.hero.position.copy(path.at(-1));
  assert.ok(w.findPath({x:0,z:11}).length,'the player can walk back to the village');
});
test('fountain and river navigation remains safe for either character',()=>{
  const w=grove();w.hero.position.set(0,0,8);const around=w.findPath({x:0,z:-10});assert.ok(around.some(p=>Math.abs(p.x)>2));assert.ok(around.every(p=>Math.hypot(p.x,p.z)>2));
  const across=w.findPath({x:-17,z:-5});assert.ok(across.length);for(const p of across)if(Math.abs(p.x-w.streamX(p.z))<1.65)assert.ok(Math.abs(p.z-1.5)<=1);
});

test('Sunken Bridges cannot be bypassed, each span opens independently, and the complete journey allows backtracking',()=>{
  const w=grove();w.gateOpen=1;w.forestOpen=true;w.hero.position.set(0,0,-47.5);
  let path=w.findPath({x:2.25,z:-61});assert.ok(path.length);assert.ok(path.every(p=>!w.collision(p.x,p.z)));w.hero.position.copy(path.at(-1));
  assert.equal(w.findPath({x:0,z:-78}).length,0);assert.equal(w.findPath({x:9,z:-61}).length,0,'receiver island is unreachable');
  w.spans=[false,true];assert.equal(w.findPath({x:0,z:-78}).length,0,'far span alone cannot be reached');
  w.spans=[true,false];path=w.findPath({x:0,z:-69});assert.ok(path.length);assert.equal(w.findPath({x:0,z:-78}).length,0);
  w.spans=[true,true];path=w.findPath({x:0,z:-82});assert.ok(path.length);assert.ok(path.every(p=>!w.collision(p.x,p.z)));w.hero.position.copy(path.at(-1));
  assert.ok(w.findPath({x:0,z:11}).length,'entire route back to Willowmere is connected');
});
