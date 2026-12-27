import './style.css';
import * as THREE from 'three';
import { World } from './world.js';
import { Music } from './music.js';
import { PipBrain } from './pip.mjs';
import { LAMPS,RELAY,RECEIVER,BRIDGE_RELAY,BRIDGE_RECEIVERS,areaAt,completeRelay,replayBridges,freshSave,validateSave,kindle,puff,nearestLamp,objective } from './puzzle.mjs';

const $=id=>document.getElementById(id);
// A separate slot preserves the original prototype's saved journey.
const SAVE_KEY='willowmere-journey-v3';
let saved=null;try{saved=JSON.parse(localStorage.getItem(SAVE_KEY)||localStorage.getItem('willowmere-journey-v2'));}catch{}
let state=validateSave(saved),world,music=new Music(),started=false,paused=false,modal=null,previousFocus=null;
let near=-1,destination=null,path=[],keys=new Set(),analog={x:0,y:0},lastTime=performance.now(),gameTime=0,saveAt=0,chimeAt=-10,subtitleTimer,pendingRelay=0,arrivalTime=0;
let openingWasActive=true,openingCaption=-1,pipLabel='';

function syncOpening(){
  const active=world.opening.active,p=world.opening.progress;
  $('game').classList.toggle('opening',active);$('opening-progress-fill').style.width=`${p*100}%`;
  $('pause-opening').textContent=world.opening.paused?'Continue journey':'Pause view';
  const beat=p<.27?0:p<.6?1:p<.82?2:3;$('game').classList.toggle('meeting',active&&beat===3);
  if(beat!==openingCaption){const copy=[['THE GREAT BEACON','A light beyond the valley.','And a small beginning, far below.'],['WILLOWMERE VALLEY','Through the whispering green.','The old paths are waiting.'],['CHAPTER ONE','Every journey has a first light.','Welcome to Willowmere.'],['THE LAMPLIGHTER & PIP','A little light. A little wind.','Neither has to travel alone.']][beat];$('opening-kicker').textContent=copy[0];$('opening-title').textContent=copy[1];$('opening-line').textContent=copy[2];openingCaption=beat;}
  if(openingWasActive&&!active){if(started)fadeToJourney();(started?$('world'):$('begin')).focus();}openingWasActive=active;
}
function replayOpening(){if(!world)return;closeModal();keys.clear();analog={x:0,y:0};destination=null;path=[];world.replayOpening();if(world.reducedMotion)world.opening.paused=true;openingCaption=-1;syncOpening();$('pause-opening').focus();}
$('pause-opening').addEventListener('click',()=>{world.opening.paused=!world.opening.paused;syncOpening();});
$('skip-opening').addEventListener('click',()=>{world.skipOpening();syncOpening();});
$('replay-opening').addEventListener('click',replayOpening);$('replay-from-pause').addEventListener('click',replayOpening);

function save(){if(!world)return;state.x=world.hero.position.x;state.z=world.hero.position.z;try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));}catch{}}
function say(text,seconds=7){clearTimeout(subtitleTimer);$('subtitle').textContent=text;$('subtitle').classList.remove('hidden');subtitleTimer=setTimeout(()=>$('subtitle').classList.add('hidden'),seconds*1000);}
function ui(){
  $('game').dataset.area=state.area;const o=objective(state);$('chapter-label').textContent=o.label;$('objective-title').textContent=o.title;$('objective-description').textContent=o.text;
  const indices=state.area==='bridges'?[BRIDGE_RECEIVERS[0],BRIDGE_RELAY,BRIDGE_RECEIVERS[1]]:state.area==='forest'?[RELAY,RECEIVER]:[0,1,2];
  $('lamp-progress').innerHTML=indices.map(i=>{const active=i<3?state.charged[i]:state.lamps[i];return `<span class="rune-dot ${active?'lit':''}" title="${LAMPS[i].name}: ${active?(i<3?'spark remembered':'lit'):'waiting'}" aria-label="${LAMPS[i].name}: ${active?(i<3?'spark remembered':'lit'):'waiting'}">${LAMPS[i].symbol}</span>`;}).join('');
  $('progress-caption').textContent=state.area==='bridges'?`${state.spans.filter(Boolean).length} / 2 stone spans restored`:state.area==='forest'?'Acorn → Crown':`${state.charged.filter(Boolean).length} / 3 sparks remembered`;
  $('journal-runes').innerHTML=indices.map(i=>`<div><span class="rune-dot ${(i<3?state.charged[i]:state.lamps[i])?'lit':''}">${LAMPS[i].symbol}</span>${LAMPS[i].name}</div>`).join('');
  $('replay-courtyard').classList.toggle('hidden',state.area!=='bridges');$('journal-chapter').textContent=o.title;$('journal-text').textContent=o.hint;
  $('location-name').textContent=state.area==='bridges'?'Sunken Bridges':state.area==='forest'?'Whispering Forest':'Willowmere';$('location-detail').textContent=state.area==='bridges'?'THE TWO WINDS':state.area==='forest'?'THE FIRST CROSSING':'THE EVENING GARDEN';
}
function openModal(id){if(!started&&id==='pause-overlay')return;closeModal();previousFocus=document.activeElement;modal=id;paused=true;keys.clear();analog={x:0,y:0};$('stick').style.transform='';$(id).classList.remove('hidden');$(id).querySelector('button')?.focus();}
function closeModal(){if(modal){$(modal).classList.add('hidden');modal=null;paused=false;if(started)$('world').focus();else previousFocus?.focus();}$('restart-confirm').classList.add('hidden');}
async function audioToggle(force=false){try{if(music.on&&!force)music.stop();else await music.start();$('sound-off').classList.toggle('hidden',music.on);$('sound').setAttribute('aria-label',music.on?'Mute sound':'Enable sound');$('sound-note').textContent=music.on?'Sound is on':'Best with sound';}catch{say('The grove is quiet for now. Tap the sound button to try again.');}}
function makePip(){world.pipBrain=new PipBrain(world.pip.position);}
function fadeToJourney(){if(world.hero.position.distanceTo(world.introHero.position)>24){$('game').classList.add('camera-fade');setTimeout(()=>$('game').classList.remove('camera-fade'),900);}}
function begin(){
  if(started)return;fadeToJourney();started=true;world.started=true;$('game').classList.add('playing');$('intro').classList.add('leaving');$('scene-caption').classList.add('hidden');setTimeout(()=>$('intro').classList.add('hidden'),1000);
  ['objective','location','controls','touch-controls','pip-status'].forEach(id=>$(id).classList.remove('hidden'));audioToggle(true);$('world').focus();ui();
  say(saved?'Your sparks are remembered. Pip is ready to wander.':'E kindles a nearby lamp. Space sings to Pip. Follow the three ground lines to wake the gate.',10);
}
function action(){
  if(!started||paused||world.opening.active||near<0||pendingRelay>0)return;
  const wasOpen=state.villageOpen;if(!kindle(state,near))return;
  world.kindleLamp(near);world.setLamp(near,true);world.syncStory(state);music.kindle(LAMPS[near].note);world.pipBrain.think=0;
  if(!wasOpen&&state.villageOpen){music.success();world.burst(new THREE.Vector3(0,4,-16),0xe7f3ba,55);say('Three sparks remembered. The arch stays open. Follow the lane into the forest.',9);}
  else if(near<3)say('The gate keeps this spark, even when Pip blows the flame out.',5);
  else say(`Pip has noticed the ${LAMPS[near].name}. His spark travels away from him.`,5);
  save();ui();
}
function chime(){
  if(!started||paused||world.opening.active||gameTime-chimeAt<.8)return;chimeAt=gameTime;world.chime();music.chime();
  const result=world.pipBrain.invite(world.hero.position,(start,end)=>world.findPath(end,start));
  say(result==='busy'?'Pip hears you, but wants to finish with this flame first.':'Pip heard your Lantern Song. Wait here and he will come to you.',5);
}
function restart(){
  closeModal();state=freshSave();saved=null;pendingRelay=0;arrivalTime=0;destination=null;path=[];gameTime=0;saveAt=0;chimeAt=-10;
  world.hero.position.set(0,0,11);world.pip.position.set(-1.4,0,12);makePip();world.syncStory(state,false);save();ui();say('A new evening. Kindle the three linked lamps; the gate remembers each spark.',8);
}
function replayCourtyard(){
  if(!replayBridges(state))return;
  closeModal();pendingRelay=0;arrivalTime=0;destination=null;path=[];chimeAt=-10;
  world.hero.position.set(state.x,0,state.z);world.pip.position.set(-1.4,0,-55.8);makePip();world.syncStory(state,false);save();ui();
  say('The two winds are ready to try again. Your village and forest crossings are still open.',8);
}
function updatePip(dt){
  const events=world.pipBrain.update(dt,{lamps:LAMPS.map((lamp,i)=>({...lamp,lit:state.lamps[i]})),player:world.hero.position,navigate:(start,end)=>world.findPath(end,start),blocked:(x,z)=>world.collision(x,z)});
  for(const event of events){
    if(event.type==='puff'){
      const before={forestOpen:state.forestOpen,spans:[...state.spans],lamps:[...state.lamps]},result=puff(state,event.index,event.direction);world.blow(event.index);music.wind();
      if(event.index===RELAY||event.index===BRIDGE_RELAY){
        world.relaySpark(event.index,event.direction,result.receiver);
        if(result.relay&&!before.lamps[result.receiver]){
          state.forestOpen=before.forestOpen;state.spans=before.spans;state.lamps[result.receiver]=false;state.pendingReceiver=result.receiver;pendingRelay=1.4;
          say('A little wind carries a little light…',4);
        }else if(!result.relay){
          say(event.index===RELAY?'The spark missed the Crown. Let Pip finish, then sing from the crescent south of the Acorn.':'The spark sailed between the islands. Invite Pip to either side of the Reed, wait, then kindle again.',8);
        }else if(event.index===BRIDGE_RELAY&&!state.spans.every(Boolean))say('This receiver already remembers its spark. Invite Pip to the opposite crescent for the other one.',8);
      }
      world.syncStory(state);save();ui();
    }
    if(event.type==='arrive')say(state.area==='village'?'Pip answers with a happy little hum.':`Pip is beside you. Kindle the ${state.area==='bridges'?'Reed':'Acorn'} when you are ready.`,4);
  }
  const b=world.pipBrain,target=b.target>=0?LAMPS[b.target].name.toLowerCase()+' lamp':'';
  const label=b.mode==='inhale'?`Pip is taking a breath at the ${target}…`:b.mode==='approach'?`Pip is curious about the ${target}.`:b.mode==='puff'?'Pip sends a little breeze.':b.mode==='called'?'Pip is coming to your song.':b.mode==='rest'?'Pip is waiting where you sang.':'Pip is wandering. Space invites him over.';
  if(label!==pipLabel){$('pip-thought').textContent=label;pipLabel=label;}
  $('pip-breath').style.width=b.mode==='inhale'?`${(1-b.timer/1.5)*100}%`:'0%';
}
$('begin').addEventListener('click',begin);$('sound').addEventListener('click',()=>{audioToggle();if(started)$('world').focus();});
$('journal-button').addEventListener('click',()=>openModal('journal-overlay'));$('help-button').addEventListener('click',()=>openModal('journal-overlay'));
$('pause-button').addEventListener('click',()=>openModal(started?'pause-overlay':'journal-overlay'));$('home').addEventListener('click',e=>{e.preventDefault();if(started)openModal('pause-overlay');});
$('hint-button').addEventListener('click',()=>{say(objective(state).hint,16);if(started)$('world').focus();});$('resume').addEventListener('click',closeModal);
$('restart').addEventListener('click',()=>$('restart-confirm').classList.remove('hidden'));$('confirm-restart').addEventListener('click',restart);
$('keep-wandering').addEventListener('click',()=>{closeModal();say('Stay as long as you like. The village is still there, behind you.',7);});$('play-again').addEventListener('click',replayCourtyard);$('replay-courtyard').addEventListener('click',replayCourtyard);
 document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',closeModal));$('light-action').addEventListener('click',()=>{action();$('world').focus();});$('touch-chime').addEventListener('click',()=>{chime();$('world').focus();});
$('reduced-motion').checked=matchMedia('(prefers-reduced-motion: reduce)').matches;$('reduced-motion').addEventListener('change',e=>{world.reducedMotion=e.target.checked;});$('quality').addEventListener('change',e=>world.setQuality(e.target.value));

document.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(key)&&!e.target.matches('button,input,select'))e.preventDefault();
  if(world?.opening.active){if(key==='escape'){world.skipOpening();syncOpening();}return;}
  if(e.key==='Tab'&&modal){const focusables=[...$(modal).querySelectorAll('button,input,select')].filter(n=>n.offsetParent!==null),first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}return;}
  if(key==='escape'){if(modal)closeModal();else if(started)openModal('pause-overlay');return;}
  if(key==='j'&&!e.repeat){if(modal==='journal-overlay')closeModal();else if(!modal)openModal('journal-overlay');return;}
  if(paused||!started||e.target.matches('input,select,button'))return;
  keys.add(key);if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].includes(key)){destination=null;path=[];}
  if(!e.repeat){if(key==='e')action();if(key===' ')chime();}
});
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keys.clear();analog={x:0,y:0};save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();save();if(world?.opening.active){world.opening.paused=true;syncOpening();}else if(started&&!modal)openModal('pause-overlay');}lastTime=performance.now();});
let pointer=null;
$('world').addEventListener('pointerdown',e=>{if(!started||paused||world.opening.active)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,dragged:false};$('world').setPointerCapture(e.pointerId);});
$('world').addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>8)pointer.dragged=true;if(pointer.dragged){world.goalAngle-=(e.clientX-pointer.lastX)*.006;destination=null;}pointer.lastX=e.clientX;});
$('world').addEventListener('pointerup',e=>{if(pointer&&pointer.id===e.pointerId&&!pointer.dragged){const target=world.clickGround(e.clientX,e.clientY);path=target?world.findPath(target):[];destination=path.shift()||null;$('world').focus();}pointer=null;});$('world').addEventListener('pointercancel',()=>pointer=null);
let joystickId=null;
function joystickMove(e){if(e.pointerId!==joystickId)return;const r=$('joystick').getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/34,y=(e.clientY-r.top-r.height/2)/34;const d=Math.hypot(x,y);if(d>1){x/=d;y/=d;}analog={x,y};$('stick').style.transform=`translate(${x*27}px,${y*27}px)`;destination=null;}
$('joystick').addEventListener('pointerdown',e=>{joystickId=e.pointerId;$('joystick').setPointerCapture(e.pointerId);joystickMove(e);});$('joystick').addEventListener('pointermove',joystickMove);for(const event of ['pointerup','pointercancel'])$('joystick').addEventListener(event,()=>{joystickId=null;analog={x:0,y:0};$('stick').style.transform='';});
function frame(now){
  const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;
  if(started&&!paused&&!world.opening.active){
    gameTime+=dt;
    let dx=analog.x+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),dz=analog.y+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);
    if(destination){const p=world.hero.position,d=Math.hypot(destination.x-p.x,destination.z-p.z);if(d<.16)destination=path.shift()||null;else{dx=(destination.x-p.x)/d;dz=(destination.z-p.z)/d;}}
    else{const a=world.angle+.25,xx=dx*Math.cos(a)+dz*Math.sin(a),zz=-dx*Math.sin(a)+dz*Math.cos(a);dx=xx;dz=zz;}
    const before=world.hero.position.clone();world.walk(dx,dz,dt);if(destination&&before.distanceTo(world.hero.position)<.001&&Math.hypot(dx,dz)>.1)destination=null;
    near=nearestLamp(world.hero.position.x,world.hero.position.z);$('interact').classList.toggle('hidden',near<0);
    if(near>=0){$('near-label').textContent=`${LAMPS[near].symbol}  ${LAMPS[near].name} lamp`;$('light-action').disabled=state.lamps[near]||pendingRelay>0;$('light-label').textContent=state.lamps[near]?'Already glowing':'Kindle';}
    const area=areaAt(world.hero.position.z);if(area!==state.area){state.area=area;ui();save();if(area==='forest'&&!state.forestOpen)say('The Crown lamp is beyond the water. The arrow beside the Acorn shows where a puff should go.',9);if(area==='bridges'&&!state.spans.every(Boolean))say('One Reed lamp. Two sleeping islands. The colored lines lead from each receiver to a missing span.',10);}
    updatePip(dt);
    if(pendingRelay>0){pendingRelay-=dt;if(pendingRelay<=0){
      const receiver=state.pendingReceiver;completeRelay(state,receiver);state.pendingReceiver=null;world.setLamp(receiver,true);world.syncStory(state);music.success();save();ui();
      say(receiver===RECEIVER?'Spark and breeze, together. Cross the bridge and follow the path beyond the trees.':state.spans.every(Boolean)?'Both winds are remembered. Cross the old aqueduct; the mountain is waiting.':`${LAMPS[receiver].name} remembers. One span restored. Invite Pip to the other crescent for the second.`,9);
    }}
    if(state.spans.every(Boolean)&&!state.completed&&world.hero.position.z<-81){arrivalTime+=dt;if(arrivalTime>5){state.completed=true;save();ui();music.success();openModal('ending');}}else arrivalTime=0;
    if(gameTime-saveAt>4){save();saveAt=gameTime;}
  }else world.walking=0;
  world.update(dt,paused);syncOpening();
  if(import.meta.env.DEV){const project=(x,z)=>{const p=new THREE.Vector3(x,.2,z).project(world.camera);return {x:Math.round((p.x+1)*world.canvas.clientWidth/2),y:Math.round((1-p.y)*world.canvas.clientHeight/2)};};$('world').dataset.qa=JSON.stringify({started,paused,lamps:state.lamps,charged:state.charged,villageOpen:state.villageOpen,forestOpen:state.forestOpen,spans:state.spans,pendingReceiver:state.pendingReceiver,area:state.area,x:+world.hero.position.x.toFixed(2),z:+world.hero.position.z.toFixed(2),near,completed:state.completed,opening:world.opening.active,openingProgress:+world.opening.progress.toFixed(3),pip:{mode:world.pipBrain.mode,target:world.pipBrain.target,x:+world.pip.position.x.toFixed(2),z:+world.pip.position.z.toFixed(2)},landmarks:LAMPS.map(l=>project(l.x,l.z)),gate:project(0,-19),crescent:project(0,-31.6),overlook:project(0,-47.5),bridges:project(0,-57),pads:[project(-2.25,-61),project(2.25,-61)],bridgeExit:project(0,-76),vista:project(0,-82)});}
  requestAnimationFrame(frame);
}
async function init(){
  try{
    await new Promise(r=>setTimeout(r,70));world=new World($('world'));await Promise.all([world.charactersReady,world.landscape.assetsReady,world.villageReady]);world.syncStory(state,false);
    if(world.collision(state.x,state.z)){state.x=0;state.z=state.area==='bridges'?-57:state.area==='forest'?-26:11;}
    world.hero.position.set(state.x,0,state.z);const px=state.x-1.4,pz=state.z+1;world.pip.position.set(world.collision(px,pz)?state.x:px,0,pz);makePip();
    world.reducedMotion=$('reduced-motion').checked;if(world.reducedMotion)world.skipOpening();syncOpening();ui();if(saved)$('begin-label').textContent='Continue your wander';
    window.addEventListener('resize',()=>world.resize());$('loading').classList.add('loaded');$('loading').setAttribute('aria-hidden','true');lastTime=performance.now();requestAnimationFrame(frame);
  }catch(error){console.error(error);$('loading').classList.add('hidden');$('error').classList.remove('hidden');}
}
init();
