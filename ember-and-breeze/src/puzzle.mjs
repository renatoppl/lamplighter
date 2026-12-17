export const LAMPS = [
  { name:'Sun', symbol:'☼', x:-4.5, z:6, color:0xffbf74, note:440, area:'village' },
  { name:'Leaf', symbol:'❧', x:0, z:-7.5, color:0xd4eda0, note:293.66, area:'village' },
  { name:'Star', symbol:'✧', x:6.5, z:-3, color:0xffe7a8, note:329.63, area:'village' },
  { name:'Acorn', symbol:'◇', x:0, z:-34, color:0xf6d49a, note:392, area:'forest' },
  { name:'Crown', symbol:'♧', x:0, z:-44, color:0xcceac1, note:523.25, area:'forest', unreachable:true },
  { name:'Reed', symbol:'❦', x:0, z:-61, color:0xffdd9b, note:440, area:'bridges' },
  { name:'Amber', symbol:'☾', x:-9, z:-61, color:0xffc982, note:587.33, area:'bridges', unreachable:true },
  { name:'Pearl', symbol:'✥', x:9, z:-61, color:0xbcece4, note:659.25, area:'bridges', unreachable:true },
];
export const VILLAGE_LAMPS=[0,1,2], RELAY=3, RECEIVER=4, BRIDGE_RELAY=5, BRIDGE_RECEIVERS=[6,7];
export const freshSave=()=>({version:3,lamps:LAMPS.map(()=>false),charged:[false,false,false],villageOpen:false,forestOpen:false,spans:[false,false],area:'village',x:0,z:11,completed:false,pendingReceiver:null});
export function areaAt(z){return z<-51?'bridges':z<-22?'forest':'village';}
export function completeRelay(state,receiver){
  if(receiver===RECEIVER&&state.villageOpen){state.lamps[receiver]=true;state.forestOpen=true;}
  const span=BRIDGE_RECEIVERS.indexOf(receiver);
  if(span>=0&&state.forestOpen){state.lamps[receiver]=true;state.spans[span]=true;}
}
export function replayBridges(state){
  if(!state.forestOpen)return false;
  state.spans=[false,false];[BRIDGE_RELAY,...BRIDGE_RECEIVERS].forEach(i=>state.lamps[i]=false);
  state.completed=false;state.pendingReceiver=null;state.area='bridges';state.x=0;state.z=-57;
  return true;
}
export function validateSave(raw){
  const validBools=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(v=>typeof v==='boolean');
  if(!raw||![2,3].includes(raw.version)||!validBools(raw.lamps,raw.version===2?5:LAMPS.length)||!validBools(raw.charged,3)||raw.version===3&&!validBools(raw.spans,2))return freshSave();
  const state=freshSave();state.charged=raw.charged.map((v,i)=>v||raw.lamps[i]);
  state.villageOpen=raw.villageOpen===true||state.charged.every(Boolean);
  state.forestOpen=state.villageOpen&&(raw.forestOpen===true||raw.lamps[RECEIVER]);
  state.lamps=raw.version===2?[...raw.lamps,false,false,false]:[...raw.lamps];
  state.spans=raw.version===3&&state.forestOpen?raw.spans.map((v,i)=>v||raw.lamps[BRIDGE_RECEIVERS[i]]):[false,false];
  // A saved spark in flight has already been earned. Reload completes its arrival.
  if(raw.version===3)completeRelay(state,raw.pendingReceiver);
  if(state.forestOpen)state.lamps[RECEIVER]=true;
  state.spans.forEach((v,i)=>{state.lamps[BRIDGE_RECEIVERS[i]]=v;});
  if(!state.villageOpen)state.lamps[RELAY]=false;
  if(!state.forestOpen)state.lamps[BRIDGE_RELAY]=false;
  state.x=Number.isFinite(raw.x)?Math.max(-18,Math.min(18,raw.x)):0;
  const north=state.spans.every(Boolean)?-82:state.forestOpen?(state.spans[0]?-70.5:-66.5):state.villageOpen?-38:-14.5;
  state.z=Number.isFinite(raw.z)?Math.max(north,Math.min(18,raw.z)):11;
  state.area=areaAt(state.z);state.completed=raw.version===3&&state.spans.every(Boolean)&&raw.completed===true;
  return state;
}
export function kindle(state,index){
  const lamp=LAMPS[index];
  if(!lamp||lamp.unreachable||lamp.area==='forest'&&!state.villageOpen||lamp.area==='bridges'&&!state.forestOpen||state.lamps[index])return false;
  state.lamps[index]=true;
  if(index<3){state.charged[index]=true;if(state.charged.every(Boolean))state.villageOpen=true;}
  return true;
}
export function relayTarget(index,direction){
  // A generous 90° receiving fan accepts the cardinal direction and both diagonals.
  if(index===RELAY&&direction.z<-.6)return RECEIVER;
  if(index===BRIDGE_RELAY&&Math.abs(direction.x)>.6)return direction.x<0?BRIDGE_RECEIVERS[0]:BRIDGE_RECEIVERS[1];
  return -1;
}
export function puff(state,index,direction){
  if(!LAMPS[index]||!state.lamps[index])return {extinguished:false,relay:false,receiver:-1};
  state.lamps[index]=false;
  const receiver=relayTarget(index,direction),allowed=index===RELAY?state.villageOpen:index===BRIDGE_RELAY&&state.forestOpen;
  const relay=receiver>=0&&allowed;
  if(relay)completeRelay(state,receiver);
  return {extinguished:true,relay,receiver:relay?receiver:-1};
}
export function nearestLamp(x,z,radius=2.8){
  let found=-1,closest=radius;
  LAMPS.forEach((lamp,i)=>{if(lamp.unreachable)return;const d=Math.hypot(x-lamp.x,z-lamp.z);if(d<closest){found=i;closest=d;}});
  return found;
}
export function objective(state){
  if(state.completed)return {label:'THE SUNKEN BRIDGES · COMPLETE',title:'A little closer to the sky',text:'Two little winds restored the crossing. Rest here with Pip and the mountain.',hint:'This is the end of this playable milestone. You can walk all the way back to Willowmere. The terraces and summit will come after playtesting.'};
  if(state.area==='bridges'){
    if(state.spans.every(Boolean))return {label:'THE SUNKEN BRIDGES',title:'The mountain, again',text:'Both spans are restored. Cross the aqueduct to the beacon overlook.',hint:'Walk north across the two restored stone spans. They stay open, even after reloading. The overlook at the far end is this milestone’s resting place.'};
    const remaining=state.spans[0]?'Pearl':state.spans[1]?'Amber':'Amber and Pearl';
    return {label:'THE SUNKEN BRIDGES',title:state.spans.some(Boolean)?'One more little wind':'One flame, two ways',text:`Wake ${remaining} across the water. Invite Pip to a crescent, then kindle the Reed. His spark travels away from him.`,hint:`The Reed is the middle lamp. Stand in the right-hand crescent to send its spark left to Amber; stand in the left-hand crescent to send it right to Pearl. Press Space, wait for Pip to arrive, then E. Each receiver restores one stone span permanently. You can do either first. Follow the colored lines from each receiver to its span.`};
  }
  if(state.forestOpen)return {label:'THE WHISPERING FOREST',title:'Beyond the first crossing',text:'The Crown is awake. Cross the bridge and follow the stone path to Sunken Bridges.',hint:'Walk north past the Crown lantern and through the stone posts. The next courtyard waits beyond the trees. You can always return to the village.'};
  if(state.area==='forest')return {label:'THE WHISPERING FOREST',title:'A spark beyond reach',text:'Stand in the crescent beside the Acorn lamp. Sing to invite Pip, then kindle it.',hint:'Stand in the marked crescent south of the Acorn lamp. Press Space and wait for Pip to join you. Press E. His northward puff carries a spark across the gap. If it misses, let him finish, invite him back, and try again.'};
  if(state.villageOpen)return {label:'THE WAY IS OPEN',title:'Beyond the willow',text:'All three sparks are remembered. Walk through the arch into the forest.',hint:'Follow the glowing ground lines north to the open arch. Walk through; the forest is now a real place to explore.'};
  return {label:'WILLOWMERE',title:'Three sparks for the gate',text:'Kindle the Sun, Leaf and Star lamps. Follow their lines to the arch.',hint:'Walk beside a lamp and press E. Each spark fills one socket above the arch permanently. Pip will puff out flames, but the gate remembers. There is no hurry.'};
}
