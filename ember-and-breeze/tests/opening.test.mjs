import test from 'node:test';
import assert from 'node:assert/strict';
import { OpeningFlight, openingPose, OPENING_DURATION } from '../src/opening.mjs';
import { valleyHeight } from '../src/landscape.js';

test('the opening can pause, finish, skip and replay independently of game progress',()=>{
  const flight=new OpeningFlight();
  flight.advance(5);
  flight.paused=true;
  flight.advance(30);
  assert.equal(flight.elapsed,5);
  assert.equal(flight.active,true);
  flight.paused=false;
  flight.advance(OPENING_DURATION);
  assert.equal(flight.progress,1);
  assert.equal(flight.active,false);
  flight.restart();
  assert.equal(flight.progress,0);
  assert.equal(flight.active,true);
  assert.equal(flight.paused,false);
  flight.skip();
  assert.equal(flight.progress,1);
  assert.equal(flight.active,false);
});

test('desktop and portrait flights hold on the mountain then reach the same village framing',()=>{
  for(const aspect of [390/844,1,1440/900,2560/1080]){
    const first=openingPose(0,aspect),hold=openingPose(.17,aspect),last=openingPose(1,aspect);
    assert.deepEqual(first.position.toArray(),hold.position.toArray());
    last.position.toArray().forEach((v,i)=>assert.ok(Math.abs(v-[10.7,28,32.25][i])<1e-9));
    last.target.toArray().forEach((v,i)=>assert.ok(Math.abs(v-[-2,1,0][i])<1e-9));
    assert.equal(last.fov,41);
    for(let frame=0;frame<=210;frame++){
      const pose=openingPose(frame/210,aspect);
      assert.ok([...pose.position.toArray(),...pose.target.toArray(),pose.fov,pose.fog].every(Number.isFinite));
      assert.ok(pose.position.y-valleyHeight(pose.position.x,pose.position.z)>18,'camera stays above the valley and its tree canopy');
      if(frame){const previous=openingPose((frame-1)/210,aspect);assert.ok(pose.position.distanceTo(previous.position)<2.5,'camera stays below 25 world units per second without cuts');}
    }
  }
});

test('scenic terrain stays below the existing playable village',()=>{
  for(let x=-25;x<=25;x+=2)for(let z=-25;z<=25;z+=2)assert.equal(valleyHeight(x,z),-.72);
  assert.ok(valleyHeight(35,-445)>200,'the summit rises clearly above the village');
});
