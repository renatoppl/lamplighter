// Shared by the lamplighter and Pip: both respect the same trees, water and gates.
export function findPath(start,target,blocked){
  const step=.65,key=(x,z)=>`${x},${z}`;
  const first={x:Math.round(start.x/step),z:Math.round(start.z/step)};
  const end={x:Math.round(target.x/step),z:Math.round(target.z/step)};
  if(blocked(end.x*step,end.z*step)){
    const candidates=[];
    for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){
      const x=end.x+dx,z=end.z+dz;
      if(!blocked(x*step,z*step))candidates.push({x,z,score:Math.hypot(dx,dz)+Math.hypot(x-first.x,z-first.z)*.025});
    }
    candidates.sort((a,b)=>a.score-b.score);
    if(!candidates.length)return [];
    Object.assign(end,candidates[0]);
  }
  const open=[{...first,g:0,f:0}],cost=new Map([[key(first.x,first.z),0]]),parents=new Map(),closed=new Set();let reached=null;
  for(let n=0;open.length&&n<11000;n++){
    open.sort((a,b)=>a.f-b.f);const current=open.shift(),k=key(current.x,current.z);
    if(closed.has(k))continue;closed.add(k);
    if(current.x===end.x&&current.z===end.z){reached=current;break;}
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      if(!dx&&!dz)continue;const x=current.x+dx,z=current.z+dz,nk=key(x,z);
      if(closed.has(nk)||blocked(x*step,z*step)||blocked((current.x+dx*.5)*step,(current.z+dz*.5)*step))continue;
      if(dx&&dz&&(blocked(x*step,current.z*step)||blocked(current.x*step,z*step)))continue;
      const g=current.g+Math.hypot(dx,dz);if(g>=(cost.get(nk)??Infinity))continue;
      cost.set(nk,g);parents.set(nk,current);open.push({x,z,g,f:g+Math.hypot(x-end.x,z-end.z)});
    }
  }
  if(!reached)return [];
  const path=[];
  while(reached.x!==first.x||reached.z!==first.z){path.unshift({x:reached.x*step,z:reached.z*step});reached=parents.get(key(reached.x,reached.z));if(!reached)return [];}
  return path;
}
export function pathLength(start,path){let previous=start,length=0;for(const p of path){length+=Math.hypot(p.x-previous.x,p.z-previous.z);previous=p;}return length;}
