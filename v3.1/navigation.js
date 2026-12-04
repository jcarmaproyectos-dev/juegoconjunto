import {HEX_SIZE,findHexPath,getHexNeighbors} from './hex.js';
import {axial,center,id,indexAt,nodesFor,size} from './world.js';
import {randomFrom} from './terrain-art.js';

const step=10, tileMargin=78, tileStride=8192;
const caches=new WeakMap();
const edgeKeys=new Set(['wall','palisade','gate','tower','keep','barracks']);
const directions=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p.y);
const gridKey=(x,y)=>x*tileStride+y;
const cellIndex=({q,r})=>q>=0&&q<size&&r>=0&&r<size?id(q,r):-1;

function cache(state){
  let entry=caches.get(state);
  if(!entry){entry={revision:0,tiles:new Map(),corridors:new Map()};caches.set(state,entry);}
  return entry;
}
export function navigationStamp(state){return cache(state).revision;}
export function invalidateNavigation(state){
  const entry=cache(state);
  entry.revision++;
  entry.tiles.clear();
  entry.corridors.clear();
}

function decorFor(state,i){
  const cell=state.cells[i], {terrain}=cell;
  if((terrain!=='bosque'||!cell.reserve)&&terrain!=='sierra')return [];
  const rand=randomFrom(i*181+state.seed), p=center(i), list=[];
  for(let j=0;j<(terrain==='bosque'?16:8);j++){
    const dx=(rand()-.5)*HEX_SIZE*1.48,dy=(rand()-.5)*HEX_SIZE*1.48;
    if(Math.abs(dx)+Math.abs(dy)>HEX_SIZE*1.15)continue;
    const factor=terrain==='bosque'?.86+rand()*.64:.8+rand()*.8;
    const x=p.x+dx,y=p.y+dy;
    if(indexAt(x,y)!==i)continue;
    list.push({x,y,j,factor,terrain});
  }
  return list;
}
function tile(state,i){
  const tiles=cache(state).tiles, cell=state.cells[i];
  const cached=tiles.get(i);
  if(cached?.cell===cell)return cached;
  const decor=decorFor(state,i);
  const obstacles=decor.map(p=>({kind:'resource',x:p.x,y:p.y,radius:(p.terrain==='bosque'?5:p.j%3===0?13:7)*p.factor,cellIndex:i}));
  for(const node of nodesFor(state,i)){
    if(node.remaining<=0||!['wood','stone','ore'].includes(node.resource))continue;
    obstacles.push({kind:'resource',x:node.x,y:node.y,radius:node.resource==='wood'?8:10,cellIndex:i});
  }
  for(const site of cell.structures||[]){
    if(site.hp===0)continue;
    const kind=site.key==='gate'?'gate':edgeKeys.has(site.key)?'fortification':'building';
    const segment=site.segment;
    obstacles.push({kind,site,x:site.x,y:site.y,cellIndex:i,segment,
      width:site.key==='keep'?31:site.key==='tower'?15:17,depth:site.key==='keep'?22:12,
      radius:site.key==='palisade'?4:6});
  }
  const value={cell,decor,obstacles};
  tiles.set(i,value);
  return value;
}
export function navigationDecor(state,i){return tile(state,i).decor;}
export function navigationObstacles(state,i){return tile(state,i).obstacles;}
function nearIndices(state,i,x,y,radius){
  const p=center(i);
  if(Math.abs(x-p.x)+Math.abs(y-p.y)<tileMargin-radius)return [i];
  return [i,...getHexNeighbors(...Object.values(axial(i))).map(cellIndex).filter(j=>j>=0)];
}
export function doorGap(site,x,y,radius=0){
  if(!site.segment)return true;
  const {a,b}=site.segment, length=Math.hypot(b.x-a.x,b.y-a.y);
  return Math.abs(((x-site.x)*(b.x-a.x)+(y-site.y)*(b.y-a.y))/length)<20-radius;
}
function hits(obstacle,x,y,radius){
  if(obstacle.segment){
    const {a,b}=obstacle.segment, dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)<obstacle.radius+radius;
  }
  if(obstacle.kind==='resource')return Math.hypot(x-obstacle.x,y-obstacle.y)<obstacle.radius+radius;
  return Math.abs(x-obstacle.x)<obstacle.width+radius&&Math.abs(y-obstacle.y)<obstacle.depth+radius;
}
function authorized(state,obstacle,side){
  return side==='ally'&&Boolean(state.cells[obstacle.cellIndex].owned);
}
export function authorizedGateAt(state,x,y,{side='ally',radius=5}={}){
  const i=indexAt(x,y);
  if(i<0)return null;
  for(const j of nearIndices(state,i,x,y,radius)){
    const gate=tile(state,j).obstacles.find(o=>o.kind==='gate'&&o.site.hp!==0&&authorized(state,o,side)&&doorGap(o.site,x,y,radius)&&hits(o,x,y,radius));
    if(gate)return gate.site;
  }
  return null;
}
export function collisionAt(state,x,y,{side='ally',radius=5}={}){
  if(!Number.isFinite(x)||!Number.isFinite(y))return {kind:'bounds'};
  const i=indexAt(x,y);
  if(i<0)return {kind:'bounds'};
  if(state.cells[i].terrain==='agua')return {kind:'water',cellIndex:i};
  for(const j of nearIndices(state,i,x,y,radius)){
    for(const obstacle of tile(state,j).obstacles){
      if(obstacle.site?.hp===0)continue;
      if(obstacle.kind==='gate'&&(obstacle.site.open||authorized(state,obstacle,side))&&doorGap(obstacle.site,x,y,radius))continue;
      if(hits(obstacle,x,y,radius))return obstacle;
    }
  }
  return null;
}
function segmentBlocker(state,a,b,options){
  const samples=Math.max(1,Math.ceil(distance(a,b)/5));
  for(let i=1;i<=samples;i++){
    const x=a.x+(b.x-a.x)*i/samples,y=a.y+(b.y-a.y)*i/samples;
    const blocker=collisionAt(state,x,y,options);
    if(blocker)return blocker;
  }
  return null;
}
export function clearSegment(state,from,to,options){
  return finite(from)&&finite(to)&&!segmentBlocker(state,from,to,options);
}
export function nearestWalkable(state,p,options={}){
  if(!finite(p))return null;
  if(!collisionAt(state,p.x,p.y,options))return {x:p.x,y:p.y};
  const limit=options.limit??100;
  for(let r=5;r<=limit;r+=5){
    const samples=Math.max(8,Math.ceil(Math.PI*r/5));
    for(let i=0;i<samples;i++){
      const angle=i/samples*Math.PI*2;
      const x=p.x+r*Math.cos(angle),y=p.y+r*Math.sin(angle);
      if(!collisionAt(state,x,y,options))return {x,y};
    }
  }
  return null;
}

function corridor(state,from,to){
  if(from<0||to<0||from===to||state.cells[to].terrain==='agua')return null;
  const stored=cache(state).corridors,key=from*size*size+to;
  if(stored.has(key))return stored.get(key);
  const route=findHexPath(axial(from),axial(to),point=>state.cells[cellIndex(point)]?.terrain!=='agua'&&cellIndex(point)>=0);
  const list=new Set();
  for(const point of route){
    const i=cellIndex(point);
    list.add(i);
    for(const neighbor of getHexNeighbors(point.q,point.r))list.add(cellIndex(neighbor));
  }
  if(stored.size>=96)stored.delete(stored.keys().next().value);
  stored.set(key,list.size?list:null);
  return stored.get(key);
}
class Queue{
  constructor(){this.items=[];}
  add(node){
    const a=this.items;let i=a.length;
    while(i&&node.priority<a[(i-1)>>1].priority){a[i]=a[(i-1)>>1];i=(i-1)>>1;}
    a[i]=node;
  }
  take(){
    const a=this.items,first=a[0],last=a.pop();
    if(!a.length)return first;
    let i=0;
    for(let next=1;next<a.length;next=i*2+1){
      if(next+1<a.length&&a[next+1].priority<a[next].priority)next++;
      if(a[next].priority>=last.priority)break;
      a[i]=a[next];i=next;
    }
    a[i]=last;
    return first;
  }
}
function pathTo(node){
  const points=[];
  for(let current=node;current?.parent;current=current.parent)points.push({x:current.x,y:current.y});
  return points.reverse();
}
function simplify(state,start,points,options){
  let previous=start;
  const route=[];
  for(let i=0;i<points.length;){
    let j=Math.min(points.length-1,i+12);
    while(j>i&&!clearSegment(state,previous,points[j],options))j--;
    previous=points[j];
    route.push(previous);
    i=j+1;
  }
  return route;
}
function physicalRoute(state,start,goal,options,allowed,maxVisits){
  const queue=new Queue(),seen=new Map(), blocked=new Map();
  const origin={...start,cost:0};
  let best=origin,bestDistance=distance(start,goal),lastReached=origin;
  const xStart=Math.round(start.x/step),yStart=Math.round(start.y/step);
  for(let y=yStart-2;y<=yStart+2;y++)for(let x=xStart-2;x<=xStart+2;x++){
    const p={x:x*step,y:y*step};
    if(!clearSegment(state,start,p,options))continue;
    const node={...p,gx:x,gy:y,cost:distance(start,p),parent:origin};
    node.priority=node.cost+distance(p,goal)*1.17;
    queue.add(node);seen.set(gridKey(x,y),node.cost);
  }
  for(let visits=0;queue.items.length&&visits<maxVisits;visits++){
    const current=queue.take(),h=distance(current,goal);
    if(seen.get(gridKey(current.gx,current.gy))!==current.cost)continue;
    if(h<bestDistance){bestDistance=h;best=current;}
    if(h<28&&clearSegment(state,current,goal,options)){
      lastReached={...goal,parent:current};break;
    }
    for(const [dx,dy] of directions){
      const gx=current.gx+dx,gy=current.gy+dy,k=gridKey(gx,gy);
      const cost=current.cost+step*(dx&&dy?Math.SQRT2:1);
      if((seen.get(k)??Infinity)<=cost||blocked.get(k))continue;
      const x=gx*step,y=gy*step;
      if((allowed&&!allowed.has(indexAt(x,y)))||collisionAt(state,x,y,options)){blocked.set(k,true);continue;}
      const p={x,y};
      if(!clearSegment(state,current,p,options))continue;
      const node={x,y,gx,gy,cost,parent:current,priority:cost+distance(p,goal)*1.17};
      seen.set(k,cost);queue.add(node);
    }
  }
  const reached=lastReached!==origin;
  const end=reached?lastReached:best;
  return {points:simplify(state,start,pathTo(end),options),reached,end};
}
export function findRoute(state,start,goal,options={}){
  if(!finite(start)||!finite(goal))return {points:[],reached:false,blocker:{kind:'bounds'}};
  const direct=segmentBlocker(state,start,goal,options);
  if(!direct)return {points:[{x:goal.x,y:goal.y}],reached:true,blocker:null};
  const blocking=collisionAt(state,goal.x,goal.y,options);
  const target=blocking?nearestWalkable(state,goal,{...options,limit:48})??goal:goal;
  if(clearSegment(state,start,target,options))return {points:[target],reached:!blocking,blocker:blocking};
  const allowed=corridor(state,indexAt(start.x,start.y),indexAt(target.x,target.y));
  const result=physicalRoute(state,start,target,options,allowed,Math.min(11000,Math.max(2400,Math.ceil(distance(start,target)*2.1))));
  const obstacle=result.reached?blocking:segmentBlocker(state,result.end,goal,options)||blocking||direct;
  return {points:result.points,reached:result.reached&&!blocking,blocker:obstacle};
}
