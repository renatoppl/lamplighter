export const LAMPS = [
  { name:'Sun', symbol:'☼', x:-4.5, z:6, color:0xffbf74, note:440, area:'village' },
  { name:'Leaf', symbol:'❧', x:0, z:-7.5, color:0xd4eda0, note:293.66, area:'village' },
  { name:'Star', symbol:'✧', x:6.5, z:-3, color:0xffe7a8, note:329.63, area:'village' },
  { name:'Acorn', symbol:'◇', x:0, z:-34, color:0xf6d49a, note:392, area:'forest' },
  { name:'Crown', symbol:'♧', x:0, z:-44, color:0xcceac1, note:523.25, area:'forest', unreachable:true },
];
export const VILLAGE_LAMPS=[0,1,2], RELAY=3, RECEIVER=4;
export const freshSave=()=>({version:2,lamps:LAMPS.map(()=>false),charged:[false,false,false],villageOpen:false,forestOpen:false,area:'village',x:0,z:11,completed:false});
export function validateSave(raw){
  const validBools=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(v=>typeof v==='boolean');
  if(!raw||raw.version!==2||!validBools(raw.lamps,5)||!validBools(raw.charged,3))return freshSave();
  const charged=raw.charged.map((v,i)=>v||raw.lamps[i]);
  const villageOpen=raw.villageOpen===true||charged.every(Boolean);
  const forestOpen=villageOpen&&(raw.forestOpen===true||raw.lamps[RECEIVER]);
  const area=villageOpen&&raw.area==='forest'?'forest':'village';
  const x=Number.isFinite(raw.x)?Math.max(-18,Math.min(18,raw.x)):0;
  const z=Number.isFinite(raw.z)?Math.max(villageOpen?(forestOpen?-48:-38):-14.5,Math.min(18,raw.z)):11;
  return {version:2,lamps:[...raw.lamps],charged,villageOpen,forestOpen,area,x,z,completed:forestOpen&&raw.completed===true};
}
export function kindle(state,index){
  const lamp=LAMPS[index];
  if(!lamp||lamp.unreachable||lamp.area==='forest'&&!state.villageOpen||state.lamps[index])return false;
  state.lamps[index]=true;
  if(index<3){state.charged[index]=true;if(state.charged.every(Boolean))state.villageOpen=true;}
  return true;
}
export function puff(state,index,direction){
  if(!state.lamps[index])return {extinguished:false,relay:false};
  state.lamps[index]=false;
  // The engraved channel accepts the three north-facing directions: no exact aiming.
  const relay=index===RELAY&&state.villageOpen&&direction.z<-.6;
  if(relay){state.lamps[RECEIVER]=true;state.forestOpen=true;}
  return {extinguished:true,relay};
}
export function nearestLamp(x,z,radius=2.8){
  let found=-1,closest=radius;
  LAMPS.forEach((lamp,i)=>{if(lamp.unreachable)return;const d=Math.hypot(x-lamp.x,z-lamp.z);if(d<closest){found=i;closest=d;}});
  return found;
}
export function objective(state){
  if(state.completed)return {label:'A FIRST JOURNEY',title:'Stay a little longer',text:'You and Pip opened the way. The mountain is waiting.',hint:'This is the end of this playable milestone. Wander back, experiment with Pip, or start a fresh evening.'};
  if(state.forestOpen)return {label:'THE WHISPERING FOREST',title:'Follow the spark',text:'Pip woke the Crown lantern. Cross the little bridge to the overlook.',hint:'Walk north over the bridge of light, beyond the Crown lantern. You can return to the village whenever you like.'};
  if(state.area==='forest')return {label:'THE WHISPERING FOREST',title:'A spark beyond reach',text:'Stand in the crescent beside the Acorn lamp. Sing to invite Pip, then kindle it.',hint:'Stand in the marked crescent south of the Acorn lamp. Press Space and wait for Pip to join you. Press E. His northward puff carries a spark across the gap. If it misses, let him finish, invite him back, and try again.'};
  if(state.villageOpen)return {label:'THE WAY IS OPEN',title:'Beyond the willow',text:'All three sparks are remembered. Walk through the arch into the forest.',hint:'Follow the glowing ground lines north to the open arch. Walk through; the forest is now a real place to explore.'};
  return {label:'WILLOWMERE',title:'Three sparks for the gate',text:'Kindle the Sun, Leaf and Star lamps. Follow their lines to the arch.',hint:'Walk beside a lamp and press E. Each spark fills one socket above the arch permanently. Pip will puff out flames, but the gate remembers. There is no hurry.'};
}
