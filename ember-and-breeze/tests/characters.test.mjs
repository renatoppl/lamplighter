import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createCharacter, animateExpression } from '../src/characters.js';

test('batched character details retain their animated parts and a safe silhouette',()=>{
  for(const faun of [false,true]){
    const actor=createCharacter(faun,null);
    const animated=[...actor.userData.eyes,...actor.userData.legs,actor.userData.head,faun?actor.userData.tail:actor.userData.staff];
    if(faun)animated.push(actor.userData.muzzle,...actor.userData.ears);
    for(const part of animated){let ancestor=part;while(ancestor.parent)ancestor=ancestor.parent;assert.equal(ancestor,actor,'batching must not detach an animated feature');}
    for(const time of [0,1.5,3,5.485,10]){
      animateExpression(actor,time,1,faun);
      const bounds=new Box3().setFromObject(actor);
      assert.ok(bounds.min.y>-.05&&bounds.min.y<.08,'feet rest on the ground');
      assert.ok(bounds.max.y<(faun?2.4:3.3),'horns and hat stay inside the close-up framing');
      assert.ok(bounds.min.z>-.8&&bounds.max.z<.6,'fur, mouth and cloth detail do not expand into the camera');
      assert.ok(bounds.max.x-bounds.min.x<(faun?1.5:1.9));
    }
  }
});
