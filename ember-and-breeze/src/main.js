import './style.css';
import * as THREE from 'three';
import { World } from './world.js';
import { Music } from './music.js';
import { LAMPS,CHAPTERS,freshSave,validateSave,isSolved,nearestLamp } from './puzzle.mjs';

const $=id=>document.getElementById(id);
const SAVE_KEY='willowmere-evening-v1';
let saved=null;try{saved=JSON.parse(localStorage.getItem(SAVE_KEY));}catch{}
let state=validateSave(saved),world,music=new Music(),started=false,paused=false,modal=null,previousFocus=null,near=-1,destination=null,keys=new Set(),solvedAt=0,subtitleTimer,saveAt=0,chimeAt=0,blowing=null,finishSeen=state.completed;
let analog={x:0,y:0};let lastTime=performance.now();let path=[];
let openingWasActive=true,openingCaption=-1;

function syncOpening(){
  const active=world.opening.active,p=world.opening.progress;
  $('game').classList.toggle('opening',active);
  $('opening-progress-fill').style.width=`${p*100}%`;
  $('pause-opening').textContent=world.opening.paused?'Continue journey':'Pause view';
  const beat=p<.36?0:p<.8?1:2;
  if(beat!==openingCaption){const copy=[['THE GREAT BEACON','A light beyond the valley.','And a small beginning, far below.'],['WILLOWMERE VALLEY','Through the whispering green.','The old paths are waiting.'],['CHAPTER ONE','Every journey has a first light.','Welcome to Willowmere.']][beat];$('opening-kicker').textContent=copy[0];$('opening-title').textContent=copy[1];$('opening-line').textContent=copy[2];openingCaption=beat;}
  if(openingWasActive&&!active){if(started)$('world').focus();else $('begin').focus();}
  openingWasActive=active;
}
function replayOpening(){if(!world)return;closeModal();keys.clear();analog={x:0,y:0};destination=null;world.replayOpening();if(world.reducedMotion)world.opening.paused=true;openingCaption=-1;syncOpening();$('pause-opening').focus();}
$('pause-opening').addEventListener('click',()=>{world.opening.paused=!world.opening.paused;syncOpening();});
$('skip-opening').addEventListener('click',()=>{world.skipOpening();syncOpening();});
$('replay-opening').addEventListener('click',replayOpening);
$('replay-from-pause').addEventListener('click',replayOpening);

function save(){if(!world)return;state.x=world.hero.position.x;state.z=world.hero.position.z;try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));}catch{}}
function say(text,seconds=6){clearTimeout(subtitleTimer);$('subtitle').textContent=text;$('subtitle').classList.remove('hidden');subtitleTimer=setTimeout(()=>$('subtitle').classList.add('hidden'),seconds*1000);}
function ui(){
  const chapter=CHAPTERS[Math.min(state.stage,2)];$('chapter-label').textContent=state.stage===3?'THE WILLOW WAKES':chapter.label;$('objective-title').textContent=state.stage===3?'Follow the little lights':chapter.title;$('objective-description').textContent=state.stage===3?'The archway is awake. Your friend is coming too.':chapter.description;
  $('lamp-progress').innerHTML=LAMPS.map((l,i)=>`<span class="rune-dot ${state.lamps[i]?'lit':''}" title="${l.name}: ${state.lamps[i]?'lit':'resting'}" aria-label="${l.name}: ${state.lamps[i]?'lit':'resting'}">${l.symbol}</span>`).join('');
  $('journal-runes').innerHTML=LAMPS.map((l,i)=>`<div><span class="rune-dot ${state.lamps[i]?'lit':''}">${l.symbol}</span>${l.name}</div>`).join('');
  $('journal-chapter').textContent=state.stage===3?'The evening remembers':chapter.title;$('journal-text').textContent=state.stage===3?'The willow arch at the far end of the lane has opened. Follow the cobblestones north and step into its light.':chapter.clue;
  $('hint-button').textContent=state.stage===3?'Where does the path lead?':'A whisper of a hint  ✧';
}
function openModal(id){if(!started&&id==='pause-overlay')return;closeModal();previousFocus=document.activeElement;modal=id;paused=true;keys.clear();analog={x:0,y:0};$('stick').style.transform='';$(id).classList.remove('hidden');const focus=$(id).querySelector('button');focus?.focus();}
function closeModal(){if(modal){$(modal).classList.add('hidden');modal=null;paused=false;if(started)$('world').focus();else previousFocus?.focus();} $('restart-confirm').classList.add('hidden');}
function hint(){say(state.stage===3?'Beyond the fountain, the willow arch is glowing. Walk through it.':CHAPTERS[state.stage].hint,10);world.chime();music.chime();}
async function audioToggle(force=false){try{if(music.on&&!force){music.stop();}else await music.start();$('sound-off').classList.toggle('hidden',music.on);$('sound').setAttribute('aria-label',music.on?'Mute sound':'Enable sound');$('sound-note').textContent=music.on?'Sound is on':'Best with sound';}catch{say('The grove is quiet for now. Tap the sound button to try again.');}}

function begin(){
  if(started)return;started=true;world.started=true;$('game').classList.add('playing');$('intro').classList.add('leaving');$('scene-caption').classList.add('hidden');setTimeout(()=>$('intro').classList.add('hidden'),1000);['objective','location','controls','touch-controls'].forEach(id=>$(id).classList.remove('hidden'));audioToggle(true);$('begin').blur();ui();
  say(state.stage===0?'“A little spark?” Pip asks. “I can help with the breeze.”':'The grove remembers where you left your light.',7);
  if(isSolved(state.stage,state.lamps))solvedAt=world.time+1.5;
}
function action(type){
  if(!started||paused||world.opening.active||near<0||blowing!==null||state.stage===3)return;
  const i=near;if(type==='light'&&!state.lamps[i]){state.lamps[i]=true;world.setLamp(i,true);music.kindle(LAMPS[i].note);world.hero.userData.staff.rotation.z=-.35;changed();}
  if(type==='wind'&&state.lamps[i]){blowing={index:i,end:world.time+.7};world.blow(i);music.wind();say(['“Pfff… goodnight, little flame.”','“Even the dark has a place in the song.”','Pip sends a small, silvery breeze.'][Math.floor(Math.random()*3)],3.5);}
}
function changed(){save();ui();solvedAt=isSolved(state.stage,state.lamps)?world.time+1.8:0;}
function advance(){
  if(state.stage>=3)return;state.stage++;solvedAt=0;world.setStage(state.stage);music.success();world.chime();save();ui();
  const cards=[null,{eyebrow:'THE FIRST MELODY',title:'The village takes a breath.',text:'Warm windows. A familiar song. But in the fountain, the stars are still missing. Pip tilts his head. “Shall we make a little room for the dark?”'},{eyebrow:'THE SECOND MELODY',title:'A sky beneath your feet.',text:'The Moon and Star find each other in the water. Beneath the willow, three roots begin to stir. A leaf. A shell. A little sun.'},{eyebrow:'THE GARDEN REMEMBERS',title:'Nothing shines alone.',text:'Spark and breeze, light and rest. Together, you have woken the willow. The path ahead is open — and Pip is already waiting.'}];
  const card=cards[state.stage];$('card-eyebrow').textContent=card.eyebrow;$('card-title').textContent=card.title;$('card-text').textContent=card.text;openModal('chapter-card');
}
function restart(){closeModal();state=freshSave();finishSeen=false;blowing=null;solvedAt=0;destination=null;world.hero.position.set(0,0,11);world.pip.position.set(-2,0,12);world.gateOpen=0;world.setStage(0);state.lamps.forEach((v,i)=>world.setLamp(i,v));save();ui();say('A new evening. The same little friend.',5);}

$('begin').addEventListener('click',begin);$('sound').addEventListener('click',()=>audioToggle());$('journal-button').addEventListener('click',()=>openModal('journal-overlay'));$('help-button').addEventListener('click',()=>openModal('journal-overlay'));$('pause-button').addEventListener('click',()=>started?openModal('pause-overlay'):openModal('journal-overlay'));$('home').addEventListener('click',e=>{e.preventDefault();if(started)openModal('pause-overlay');});$('hint-button').addEventListener('click',hint);$('resume').addEventListener('click',closeModal);$('restart').addEventListener('click',()=>$('restart-confirm').classList.remove('hidden'));$('confirm-restart').addEventListener('click',restart);$('card-continue').addEventListener('click',()=>{closeModal();say(state.stage===3?'The willow arch glows at the far end of the path.':CHAPTERS[state.stage].clue,11);});$('keep-wandering').addEventListener('click',()=>{closeModal();say('Stay as long as you like. The evening is yours.',6);});$('play-again').addEventListener('click',restart);document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',closeModal));$('light-action').addEventListener('click',()=>action('light'));$('wind-action').addEventListener('click',()=>action('wind'));$('touch-chime').addEventListener('click',chime);
$('reduced-motion').checked=matchMedia('(prefers-reduced-motion: reduce)').matches;$('reduced-motion').addEventListener('change',e=>{world.reducedMotion=e.target.checked;});$('quality').addEventListener('change',e=>world.setQuality(e.target.value));
function chime(){if(!started||paused||world.opening.active||world.time-chimeAt<2)return;chimeAt=world.time;world.chime();music.chime();if(state.stage===3){say('The willow calls from beyond the fountain.',4);return;}const needed=CHAPTERS[state.stage].target;let closest=-1,d=Infinity;LAMPS.forEach((l,i)=>{if(state.lamps[i]!==needed[i]){const dist=Math.hypot(world.hero.position.x-l.x,world.hero.position.z-l.z);if(dist<d){closest=i;d=dist;}}});if(closest>=0){const l=LAMPS[closest];world.burst(new THREE.Vector3(l.x,4,l.z),0xe8e5b6,35);say(`${l.symbol} The ${l.name.toLowerCase()} lantern answers your chime.`,4);}}

document.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright','tab'].includes(key)&&key!=='tab')e.preventDefault();
  if(world?.opening.active){if(key==='escape'){world.skipOpening();syncOpening();}return;}
  if(e.key==='Tab'&&modal){const focusables=[...$(modal).querySelectorAll('button,input,select')].filter(n=>n.offsetParent!==null);const first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}return;}
  if(key==='escape'){if(modal==='chapter-card'||modal==='ending')return;if(modal)closeModal();else if(started)openModal('pause-overlay');return;}
  if(key==='j'&&!e.repeat){if(modal==='journal-overlay')closeModal();else if(!modal)openModal('journal-overlay');return;}
  if(paused||!started||e.target.matches('input,select'))return;
  keys.add(key);if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].includes(key))destination=null;
  if(!e.repeat){if(key==='e')action('light');if(key==='f')action('wind');if(key===' ')chime();}
});document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keys.clear();analog={x:0,y:0};save();});document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();save();if(world?.opening.active){world.opening.paused=true;syncOpening();}else if(started&&!modal)openModal('pause-overlay');}lastTime=performance.now();});

let pointer=null;
$('world').addEventListener('pointerdown',e=>{if(!started||paused||world.opening.active)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,dragged:false};$('world').setPointerCapture(e.pointerId);});
$('world').addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;const d=Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y);if(d>8)pointer.dragged=true;if(pointer.dragged){world.goalAngle-=(e.clientX-pointer.lastX)*.006;destination=null;}pointer.lastX=e.clientX;});
$('world').addEventListener('pointerup',e=>{if(pointer&&pointer.id===e.pointerId&&!pointer.dragged){const target=world.clickGround(e.clientX,e.clientY);path=target?world.findPath(target):[];destination=path.shift()||null;$('world').focus();}pointer=null;});$('world').addEventListener('pointercancel',()=>pointer=null);
let joystickId=null;
function joystickMove(e){if(e.pointerId!==joystickId)return;const r=$('joystick').getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/34,y=(e.clientY-r.top-r.height/2)/34;const d=Math.hypot(x,y);if(d>1){x/=d;y/=d;}analog={x,y};$('stick').style.transform=`translate(${x*27}px,${y*27}px)`;destination=null;}
$('joystick').addEventListener('pointerdown',e=>{joystickId=e.pointerId;$('joystick').setPointerCapture(e.pointerId);joystickMove(e);});$('joystick').addEventListener('pointermove',joystickMove);for(const event of ['pointerup','pointercancel'])$('joystick').addEventListener(event,()=>{joystickId=null;analog={x:0,y:0};$('stick').style.transform='';});

function frame(now){
  const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;
  if(started&&!paused&&!world.opening.active){
    let dx=analog.x+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),dz=analog.y+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);
    if(destination){const p=world.hero.position,d=Math.hypot(destination.x-p.x,destination.z-p.z);if(d<.22){destination=path.shift()||null;}else{dx=(destination.x-p.x)/d;dz=(destination.z-p.z)/d;}}
    else{const a=world.angle+.25,xx=dx*Math.cos(a)+dz*Math.sin(a),zz=-dx*Math.sin(a)+dz*Math.cos(a);dx=xx;dz=zz;}
    const before=world.hero.position.clone();world.walk(dx,dz,dt);if(destination&&before.distanceTo(world.hero.position)<.001)destination=null;
    const nextNear=nearestLamp(world.hero.position.x,world.hero.position.z);near=nextNear;
    const show=near>=0&&state.stage<3;$('interact').classList.toggle('hidden',!show);
    if(show){$('near-label').textContent=`${LAMPS[near].symbol}  The ${LAMPS[near].name.toLowerCase()} lantern`;$('light-action').disabled=state.lamps[near]||blowing!==null;$('wind-action').disabled=!state.lamps[near]||blowing!==null;}
    if(blowing&&world.time>=blowing.end){const i=blowing.index;state.lamps[i]=false;world.setLamp(i,false);blowing=null;changed();}
    if(solvedAt&&world.time>solvedAt&&isSolved(state.stage,state.lamps))advance();
    if(state.stage===3&&!finishSeen&&Math.hypot(world.hero.position.x,world.hero.position.z+16)<1.6){finishSeen=true;state.completed=true;save();music.success();openModal('ending');}
    if(world.time-saveAt>4){save();saveAt=world.time;}
  }else world.walking=0;
  world.update(dt,paused);syncOpening();if(import.meta.env.DEV)$('world').dataset.qa=JSON.stringify({started,paused,stage:state.stage,lamps:state.lamps,x:+world.hero.position.x.toFixed(2),z:+world.hero.position.z.toFixed(2),near,completed:state.completed,opening:world.opening.active,openingProgress:+world.opening.progress.toFixed(3)});requestAnimationFrame(frame);
}

async function init(){
  try{await new Promise(r=>setTimeout(r,70));world=new World($('world'));world.hero.position.set(state.x,0,state.z);world.pip.position.set(state.x-1.4,0,state.z+1);world.reducedMotion=$('reduced-motion').checked;if(world.reducedMotion)world.skipOpening();syncOpening();state.lamps.forEach((v,i)=>{world.lamps[i].lit=v;world.lamps[i].level=v?1:0;});world.setStage(state.stage);ui();if(saved)$('begin-label').textContent='Continue your wander';window.addEventListener('resize',()=>world.resize());$('loading').classList.add('loaded');lastTime=performance.now();requestAnimationFrame(frame);
  }catch(error){console.error(error);$('loading').classList.add('hidden');$('error').classList.remove('hidden');}
}
init();
