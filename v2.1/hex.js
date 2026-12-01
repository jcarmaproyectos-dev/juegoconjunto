// Pointy-top axial coordinates. World units are independent of the camera zoom.
export const HEX_SIZE=128;
export const directions=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
export const axialToCube=(q,r)=>({x:q,y:-q-r,z:r});
export const cubeToAxial=(x,y,z)=>({q:x,r:z});
export function cubeRound(x,y,z){
  let a=Math.round(x),b=Math.round(y),c=Math.round(z);
  const dx=Math.abs(a-x),dy=Math.abs(b-y),dz=Math.abs(c-z);
  if(dx>dy&&dx>dz)a=-b-c;else if(dy>dz)b=-a-c;else c=-a-b;
  return {x:a||0,y:b||0,z:c||0};
}
export const axialToWorld=(q,r,radius=HEX_SIZE)=>({x:Math.sqrt(3)*radius*(q+r/2),y:1.5*radius*r});
export function worldToAxial(x,y,radius=HEX_SIZE){
  const r=2*y/(3*radius),q=x/(Math.sqrt(3)*radius)-r/2;
  const c=cubeRound(q,-q-r,r);return cubeToAxial(c.x,c.y,c.z);
}
export const getHexNeighbors=(q,r)=>directions.map(([dq,dr])=>({q:q+dq,r:r+dr}));
export const getHexDistance=(a,b)=>(Math.abs(a.q-b.q)+Math.abs(a.r-b.r)+Math.abs(a.q+a.r-b.q-b.r))/2;
export function getHexRadius(q,r,n){
  const out=[];
  for(let dq=-n;dq<=n;dq++)for(let dr=Math.max(-n,-dq-n);dr<=Math.min(n,-dq+n);dr++)out.push({q:q+dq,r:r+dr});
  return out;
}
export const getHexRing=(q,r,n)=>getHexRadius(q,r,n).filter(p=>getHexDistance(p,{q,r})===n);
export function getHexLine(a,b){
  const n=getHexDistance(a,b);
  return Array.from({length:n+1},(_,i)=>{
    const t=n?i/n:0,q=a.q+(b.q-a.q)*t,r=a.r+(b.r-a.r)*t;
    const c=cubeRound(q,-q-r,r);return cubeToAxial(c.x,c.y,c.z);
  });
}
export function getHexCorners(q,r,radius=HEX_SIZE){
  const center=axialToWorld(q,r,radius);
  return Array.from({length:6},(_,i)=>({x:center.x+radius*Math.cos((i*60-30)*Math.PI/180),y:center.y+radius*Math.sin((i*60-30)*Math.PI/180)}));
}
export const getHexEdges=(q,r)=>{const p=getHexCorners(q,r);return p.map((v,i)=>[v,p[(i+1)%6]]);};
export const getHexAtCursor=(x,y,screenToWorld)=>{const p=screenToWorld(x,y);return worldToAxial(p.x,p.y);};
export const getChunkForHex=(q,r,width=8)=>({q:Math.floor(q/width),r:Math.floor(r/width)});
const key=p=>p.q+','+p.r;
export function getTerritoryBoundary(hexes){
  const membership=new Set(hexes.map(key)),edges=[];
  for(const {q,r} of hexes){
    const polygon=getHexEdges(q,r),adj=getHexNeighbors(q,r);
    for(let i=0;i<6;i++)if(!membership.has(key(adj[i])))edges.push(polygon[(6-i)%6]);
  }
  return edges;
}
function search(start,passable,end){
  const queue=[start],parents=new Map([[key(start),null]]);
  for(let i=0;i<queue.length;i++){
    const p=queue[i];
    if(end&&key(p)===key(end)){
      const path=[];for(let h=p;h;h=parents.get(key(h)))path.push(h);
      return path.reverse();
    }
    for(const h of getHexNeighbors(p.q,p.r)){
      if(!parents.has(key(h))&&passable(h)){parents.set(key(h),p);queue.push(h);}
    }
  }
  return end?[]:queue;
}
// The caller bounds the searchable world through passable.
export const findHexPath=(a,b,passable)=>search(a,passable,b);
export const getConnectedTerritory=(a,owns)=>owns(a)?search(a,owns):[];
