import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { World } from '../src/world.js';
import { LAMPS } from '../src/puzzle.mjs';
function grove(){const w={hero:{position:new Vector3(0,0,11)},colliders:[{x:0,z:0,r:1.85},...LAMPS.map(l=>({x:l.x,z:l.z,r:.43}))]};for(const name of ['streamX','collision','findPath'])w[name]=World.prototype[name];return w;}
test('click navigation can reach every lantern and the ending without crossing obstacles',()=>{
  const w=grove();for(const target of [...LAMPS,{x:0,z:-16}]){const path=w.findPath(new Vector3(target.x,0,target.z));assert.ok(path.length);assert.ok(path.every(p=>!w.collision(p.x,p.z)));const end=path.at(-1);assert.ok(Math.hypot(end.x-target.x,end.z-target.z)<1.6);w.hero.position.copy(end);}
});
test('a route around the fountain remains clear and a river crossing uses the bridge',()=>{
  const w=grove();w.hero.position.set(0,0,8);const around=w.findPath(new Vector3(0,0,-10));assert.ok(around.some(p=>Math.abs(p.x)>2));assert.ok(around.every(p=>Math.hypot(p.x,p.z)>2));
  const across=w.findPath(new Vector3(-17,0,-5));assert.ok(across.length);for(const p of across){if(Math.abs(p.x-w.streamX(p.z))<1.65)assert.ok(Math.abs(p.z-1.5)<=1);}
});
