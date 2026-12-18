import test from 'node:test';
import assert from 'node:assert/strict';
import { OpeningFlight, openingPose, valleyPose, portraitPose, OPENING_DURATION } from '../src/opening.mjs';
import { PerspectiveCamera, Vector3 } from 'three';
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

test('the valley descent retains its mountain hold and canopy clearance',()=>{
  for(const aspect of [390/844,1,1440/900,2560/1080]){
    const first=valleyPose(0,aspect),hold=valleyPose(.17,aspect),last=valleyPose(1,aspect);
    assert.deepEqual(first.position.toArray(),hold.position.toArray());
    last.position.toArray().forEach((v,i)=>assert.ok(Math.abs(v-[10.7,28,32.25][i])<1e-9));
    last.target.toArray().forEach((v,i)=>assert.ok(Math.abs(v-[-2,1,0][i])<1e-9));
    assert.equal(last.fov,41);
    for(let frame=0;frame<=210;frame++){
      const pose=valleyPose(frame/210,aspect);
      assert.ok([...pose.position.toArray(),...pose.target.toArray(),pose.fov,pose.fog].every(Number.isFinite));
      assert.ok(pose.position.y-valleyHeight(pose.position.x,pose.position.z)>18,'camera stays above the valley and its tree canopy');
      if(frame){const previous=valleyPose((frame-1)/210,aspect);assert.ok(pose.position.distanceTo(previous.position)<2.5,'camera stays below 25 world units per second without cuts');}
    }
  }
});

test('scenic terrain stays below the existing playable village',()=>{
  for(let x=-25;x<=25;x+=2)for(let z=-25;z<=25;z+=2)assert.equal(valleyHeight(x,z),-.72);
  assert.ok(valleyHeight(35,-445)>200,'the summit rises clearly above the village');
});


test('the extended flight settles on both characters in wide and narrow screens',()=>{
  for(const aspect of [390/844,543/724,1,1440/900,2560/1080]){
    const last=openingPose(1,aspect),portrait=portraitPose(aspect);
    assert.ok(last.position.distanceTo(portrait.position)<1e-9);
    assert.ok(last.target.distanceTo(portrait.target)<1e-9);
    const camera=new PerspectiveCamera(last.fov,aspect,.1,1800);camera.position.copy(last.position);camera.lookAt(last.target);camera.updateMatrixWorld();
    // Both silhouettes, including the bent hat, staff and hooves, fit in frame.
    for(const [x,y,z] of [[-.45,0,11],[.2,3.1,11],[.95,3.2,11],[1.2,0,11.25],[2.35,2.25,11.25]]){
      const p=new Vector3(x,y,z).project(camera);
      assert.ok(Math.abs(p.x)<.96&&Math.abs(p.y)<.94,`silhouette fits at aspect ${aspect}: ${p.toArray()}`);
    }
    for(let frame=1;frame<=280;frame++){
      const a=openingPose((frame-1)/280,aspect),b=openingPose(frame/280,aspect);
      assert.ok(b.position.y>2,'portrait approach stays above the ground');
      assert.ok(a.position.distanceTo(b.position)<2.5,'continuous dolly has no cuts');
      assert.ok(a.target.distanceTo(b.target)<6,'camera aim remains continuous');
    }
  }
});
