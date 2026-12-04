import {getHexCorners,worldToAxial} from './hex.js';
import {size} from './world.js';
import {findRoute,navigationObstacles,navigationStamp} from './navigation.js';
import {militaryNavigation} from './war.js';

const estimates=new WeakMap();
function unitPath(state,unit){
  const local=militaryNavigation(unit);
  if(local||!state.kingdomId||!unit.goal||unit.side!=='ally')return local;
  const previous=estimates.get(unit),revision=navigationStamp(state);
  if(previous&&previous.revision===revision&&previous.goal===unit.goal)return previous;
  const plan=findRoute(state,unit,unit.goal);
  const info={points:plan.points,goal:unit.goal,status:plan.reached?'following':'blocked',revision};
  estimates.set(unit,info);
  return info;
}

export function drawNavigationDebug(canvas,state,pick){
  if(!pick?.screen)return;
  const g=canvas.getContext('2d'),rect=canvas.getBoundingClientRect();
  const bound=[pick.world({clientX:rect.left,clientY:rect.top}),
    pick.world({clientX:rect.right,clientY:rect.bottom}),
    pick.world({clientX:rect.right,clientY:rect.top}),
    pick.world({clientX:rect.left,clientY:rect.bottom})].map(p=>worldToAxial(p.x,p.y));
  const trace=(points)=>{
    g.beginPath();
    points.forEach((point,i)=>{const p=pick.screen(point);if(i)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);});
  };
  g.save();
  g.lineWidth=1;
  for(let r=Math.max(0,Math.min(...bound.map(p=>p.r))-1);r<=Math.min(size-1,Math.max(...bound.map(p=>p.r))+1);r++){
    for(let q=Math.max(0,Math.min(...bound.map(p=>p.q))-1);q<=Math.min(size-1,Math.max(...bound.map(p=>p.q))+1);q++){
      const i=r*size+q,water=state.cells[i].terrain==='agua';
      trace(getHexCorners(q,r));g.closePath();
      g.fillStyle=water?'#e83b484a':'#61ec9022';g.fill();
      g.strokeStyle=water?'#f0676c90':'#8de6aa75';g.stroke();
      for(const obstacle of navigationObstacles(state,i)){
        const p=pick.screen(obstacle),x=pick.screen({x:obstacle.x+1,y:obstacle.y}).x-p.x;
        const scale=Math.max(.15,pick.scale||Math.abs(x));
        g.fillStyle='#ff696660';
        if(obstacle.segment){
          trace([obstacle.segment.a,obstacle.segment.b]);
          g.lineWidth=Math.max(2,obstacle.radius*scale*2);g.strokeStyle=obstacle.site.open?'#7ed9f3aa':'#ff716bcc';g.stroke();g.lineWidth=1;
        }else if(obstacle.kind==='resource'){
          g.beginPath();g.arc(p.x,p.y,Math.max(1,obstacle.radius*scale),0,Math.PI*2);g.fill();
        }else g.fillRect(p.x-obstacle.width*scale,p.y-obstacle.depth*scale,2*obstacle.width*scale,2*obstacle.depth*scale);
      }
    }
  }
  g.font='11px monospace';
  for(const unit of state.war?.units||[]){
    const data=unitPath(state,unit);
    if(!data)continue;
    const stuck=data.status==='blocked'||data.stuck>.5;
    g.strokeStyle=stuck?'#ff8b67':unit.side==='ally'?'#86f5ff':'#ffca69';g.fillStyle=g.strokeStyle;
    trace([unit,...data.points]);g.stroke();
    if(data.goal){
      const p=pick.screen(data.goal);g.strokeRect(p.x-3,p.y-3,6,6);
    }
    const p=pick.screen(unit);
    if(stuck)g.fillText('!'+unit.id,p.x+4,p.y-4);
  }
  g.fillStyle='#1b2624e6';g.fillRect(10,canvas.height-130,315,27);
  g.fillStyle='#ecfff0';g.fillText('P · Suelo verde, obstáculos rojos, rutas cian',17,canvas.height-114);
  g.restore();
}
