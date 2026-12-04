import {resourceIcon,resourceDetails} from './resource-icons.js';

const bursts=new Map();
export function clearPickups(){
  for(const entry of bursts.values())entry.node.remove();
  bursts.clear();
}
export function pickup(key,amount,total,point){
  const now=performance.now();
  let entry=bursts.get(key);
  if(!entry){
    const node=document.createElement('div');node.className='pickup';
    node.append(resourceIcon(key),document.createElement('strong'),document.createElement('small'));
    document.getElementById('hud').append(node);
    entry={node,amount:0,stamp:now};bursts.set(key,entry);
  }
  entry.amount=(now-entry.stamp<1600?entry.amount:0)+amount;
  entry.stamp=now;entry.point=point;
  entry.node.querySelector('strong').textContent='+'+entry.amount+' '+resourceDetails[key].name;
  entry.node.querySelector('small').textContent='Almacén: '+total;
}
export function paintPickups(time,pick){
  let stack=0;
  for(const [key,entry] of bursts){
    const age=(time-entry.stamp)/1000;
    if(age>2.7){entry.node.remove();bursts.delete(key);continue;}
    const p=pick.screen(entry.point);
    entry.node.style.left=Math.max(60,Math.min(innerWidth-65,p.x))+'px';
    entry.node.style.top=(p.y-40-18*age-42*stack++)+'px';
    entry.node.style.opacity=Math.min(1,2.7-age);
  }
}
