export const LAMPS = [
  { name:'Moon', symbol:'☾', x:-6.5, z:-4, color:0xffde94, note:261.63 },
  { name:'Leaf', symbol:'❧', x:0, z:-7.5, color:0xd4eda0, note:293.66 },
  { name:'Star', symbol:'✧', x:6.5, z:-3, color:0xffe7a8, note:329.63 },
  { name:'Shell', symbol:'◒', x:5, z:5.5, color:0xb9e4d4, note:392 },
  { name:'Sun', symbol:'☼', x:-4.5, z:6, color:0xffbf74, note:440 },
];
export const CHAPTERS = [
  { label:'THE SLEEPING GROVE', title:'Wake the lanterns', description:'Five little flames. One village waiting to dream.', clue:'Carry your spark to all five lanterns. Even the smallest light has a part in the evening song.', hint:'Walk close to each lantern and press E to kindle it. The five symbols show which lights are awake.', target:[true,true,true,true,true] },
  { label:'A SONG IN THE DARK', title:'Make room for the stars', description:'Not every light needs to shine at once.', clue:'“When Moon and Star alone keep watch, the sky remembers its reflection.” Let every other lantern rest.', hint:'Keep Moon ☾ and Star ✧ glowing. Near Leaf, Shell and Sun, press F so Pip can blow them out.', target:[true,false,true,false,false] },
  { label:'THE LITTLE WIND', title:'Bring the garden home', description:'The earth has a melody of its own.', clue:'“The leaf unfurls. The shell holds a song. The sun warms the garden. Let the sky rest, and the earth shall bloom.”', hint:'Light Leaf ❧, Shell ◒ and Sun ☼ with E. Ask Pip to extinguish Moon ☾ and Star ✧ with F.', target:[false,true,false,true,true] },
];
export function isSolved(stage, states){ return !!CHAPTERS[stage] && CHAPTERS[stage].target.every((value,i)=>value===states[i]); }
export function nearestLamp(x,z,radius=2.8){ let found=-1,closest=radius; LAMPS.forEach((lamp,i)=>{const d=Math.hypot(x-lamp.x,z-lamp.z);if(d<closest){found=i;closest=d;}});return found; }
export const freshSave=()=>({version:1,stage:0,lamps:[false,false,false,false,false],x:0,z:11,completed:false});
export function validateSave(raw){
  if(!raw||raw.version!==1||!Number.isInteger(raw.stage)||raw.stage<0||raw.stage>3||!Array.isArray(raw.lamps)||raw.lamps.length!==5||raw.lamps.some(v=>typeof v!=='boolean'))return freshSave();
  return {version:1,stage:raw.stage,lamps:[...raw.lamps],x:Number.isFinite(raw.x)?Math.max(-18,Math.min(18,raw.x)):0,z:Number.isFinite(raw.z)?Math.max(-17,Math.min(17,raw.z)):11,completed:raw.stage===3&&raw.completed===true};
}
