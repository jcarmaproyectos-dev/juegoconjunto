// The painter works in integral sprite pixels. The world and picking share the
// axial transform with the simulation; only the canvas camera changes with zoom.
import {HEX_SIZE as R, axialToWorld, worldToAxial} from './hex.js';
import {size, nodesFor, buildings, indexAt} from './world.js';
import {navigationDecor} from './navigation.js';
import {caravanPosition} from './caravan.js';
import {paintPerson} from './actors.js';
import {factionPalette, paintOrchardTree, paintIberianBuilding, paintBanner, paintBattleUnit, paintBattleDamage} from './iberian-art.js';
import {populationAt} from './population.js';
import {seasonFor} from './calendar.js';
import {terrainColors as colors, edgeNeighbors as neighbors, paintGround, paintTransition} from './terrain-art.js';

const sprites=new Map(), terrains=new Map();
const orchardTrees=new Set(['olive','almond','palm','cypress','citrus']);
const orchardBiomes={olivar:'olive',almendral:'almond',palmeral:'palm',naranjal:'citrus',encinar:'oak'};
const fortifications=new Set(['wall','gate','tower','palisade','keep','castle']);
const industry=new Set(['forge','kiln','smith','bakery']);
const corners=Array.from({length:6},(_,i)=>[(Math.cos((i*60-90)*Math.PI/180)*R),(Math.sin((i*60-90)*Math.PI/180)*R)]);
function rng(seed){let n=seed|0;return()=>{n=Math.imul(n,1664525)+1013904223|0;return(n>>>0)/4294967296;};}
function polygon(g,pts,color){g.fillStyle=color;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();}
function paintWallPath(g,site,project,scale,{preview=false,valid=true}={}){
  const [ax,ay]=project(site.segment.a.x,site.segment.a.y),[bx,by]=project(site.segment.b.x,site.segment.b.y);
  const dx=bx-ax,dy=by-ay,length=Math.hypot(dx,dy)||1;
  const gap=site.key==='gate'&&(site.open||preview)?Math.min(.42,20*scale/length):0;
  const spans=gap?[[0,.5-gap],[.5+gap,1]]:[[0,1]];
  const palette=factionPalette(site.faction);
  const wall=site.key==='palisade'?'#9b683c':palette.rock;
  g.save();
  if(preview)g.globalAlpha=.72;
  for(const [a,b] of spans){
    const from=[ax+a*dx,ay+a*dy],to=[ax+b*dx,ay+b*dy];
    if(site.hp===0&&!preview){
      g.strokeStyle='#7d695b';g.lineWidth=Math.max(2,scale*4);g.setLineDash([6*scale,9*scale]);
      g.beginPath();g.moveTo(...from);g.lineTo(...to);g.stroke();continue;
    }
    const height=site.key==='palisade'?8:12;
    g.lineCap='butt';
    for(const [offset,width,color] of [[2,13,'#43332370'],[-height*.4,9,preview?(valid?'#aaf4b4':'#f86a63'):wall],[-height,2,'#efe0b3']]){
      g.strokeStyle=color;g.lineWidth=Math.max(1,width*scale);
      g.beginPath();g.moveTo(from[0],from[1]+offset*scale);g.lineTo(to[0],to[1]+offset*scale);g.stroke();
    }
    if(!preview&&scale>.45)for(let t=a;t<b;t+=Math.max(.035,14*scale/length)){
      rect(g,ax+t*dx-2*scale,ay+t*dy-(height+3)*scale,5*scale,4*scale,'#ceaf76');
    }
  }
  if(site.key==='gate'&&site.hp!==0){
    for(const offset of [-20,20]){
      const x=ax+dx*.5+dx/length*offset*scale,y=ay+dy*.5+dy/length*offset*scale;
      rect(g,x-4*scale,y-13*scale,8*scale,16*scale,'#a48a65');
      rect(g,x-5*scale,y-16*scale,10*scale,4*scale,'#e1c99b');
    }
  }
  g.restore();
}
function roadBranch(g,x,y,ex,ey,scale,seed){
  const dx=ex-x,dy=ey-y,curve=(seed%9-4)*scale;
  const bend={x:x+dx*.52-dy*.001*curve,y:y+dy*.52+curve};
  for(const [size,color] of [[15,'#65574048'],[11,'#846c498f'],[7,'#c4a676'],[2,'#e4c79275']]){
    g.strokeStyle=color;g.lineWidth=Math.max(1,size*scale);g.lineCap='round';
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(bend.x,bend.y,ex,ey);g.stroke();
  }
  if(scale>.48)for(let i=1;i<=5;i++){
    const t=i/6,r=1-t,ox=r*r*x+2*r*t*bend.x+t*t*ex,oy=r*r*y+2*r*t*bend.y+t*t*ey;
    rect(g,ox+(i%3-1)*3*scale,oy+(i%2?3:-3)*scale,2*scale,scale,'#806d55');
  }
}
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x|0,y|0,w,h);}
function ellipse(g,x,y,w,h,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();}
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function conifer(g,x,y,h,variant){
  const rand=rng(variant+973), dark='#25493d',shadow='#365e46',mid='#52784d',light='#789254';
  rect(g,x-2,y-h*.42,4,Math.ceil(h*.42),'#624a35');
  rect(g,x-1,y-h*.35,1,Math.ceil(h*.35),'#a58554');
  for(let tier=0;tier<4;tier++){
    const a=y-h*(.55+tier*.15),b=y-h*(.12+tier*.18),r=h*(.275-tier*.051);
    for(let yy=Math.ceil(a);yy<b;yy+=2){
      const span=Math.max(1,Math.floor((yy-a)/(b-a)*r)+Math.floor(rand()*2));
      rect(g,x-span,yy,span*2+1,2,dark);
      rect(g,x-span+1,yy,Math.max(1,span*1.25|0),2,shadow);
      rect(g,x-span+1,yy,Math.max(1,span*.77|0),2,mid);
      if(rand()<.65)rect(g,x-span+2,yy,1+rand()*3|0,1,light);
    }
  }
}
function boulder(g,x,y,w,ore=false){
  polygon(g,[[x-w,y],[x-w+2,y-w*.52],[x-2,y-w],[x+w*.64,y-w*.83],[x+w,y-2],[x+w*.56,y+2]],'#58655c');
  polygon(g,[[x-w+2,y-w*.52],[x-2,y-w],[x+w*.64,y-w*.83],[x+w*.25,y-w*.45],[x-w*.5,y-w*.3]],'#b6b69a');
  polygon(g,[[x-w*.5,y-w*.3],[x+w*.25,y-w*.45],[x+w*.64,y-w*.83],[x+w*.76,y-4],[x,y-1]],'#8a9586');
  if(ore){rect(g,x-3,y-5,4,2,'#c59a6d');rect(g,x+2,y-8,2,2,'#e5c28a');}
}
function roof(g,x,y,w,h,slate){
  const e=w/2|0;
  polygon(g,[[x-e-2,y],[x-4,y-h],[x+w*.22,y-h-1],[x+e+3,y]],slate?'#3d5555':'#713f31');
  polygon(g,[[x-e,y-2],[x-4,y-h+1],[x+w*.22,y-h],[x+e,y-2]],slate?'#73867b':'#b36240');
  for(let row=3;row<h-1;row+=3){const span=e*(1-row/h)|0;rect(g,x-span,y-row,span*2,1,slate?'#566d68':'#985038');for(let i=-span+1;i<span-1;i+=5)rect(g,x+i+(row%2),y-row-1,2,1,slate?'#94a092':'#d38151');}
  rect(g,x-e-2,y,w+5,2,'#604b39');
}
function cottage(g,x,y,w,h,slate=false){
  rect(g,x-w/2,y-h,w,h,'#725e47');rect(g,x-w/2+2,y-h+1,w-4,h-3,'#d3be86');
  rect(g,x+w/2-5,y-h+1,4,h-2,'#a18e69');rect(g,x-3,y-9,6,9,'#574634');rect(g,x+1,y-5,1,1,'#edcb77');
  for(const a of [-w*.35,w*.27]){rect(g,x+a,y-h+3,4,5,'#4a5751');rect(g,x+a+1,y-h+4,2,2,'#e9c36e');}
  rect(g,x-w/2+1,y-h+1,1,h-1,'#886747');rect(g,x+w/2-7,y-h-8,4,9,'#888679');roof(g,x,y-h,w,w*.36,slate);
}
function plant(g,x,y,type,variant){
  const rand=rng(variant);if(type==='wood'){conifer(g,x,y,31+(variant%8),variant);return;}
  if(type==='stone'||type==='ore'){boulder(g,x,y,10,type==='ore');boulder(g,x-8,y+2,4);return;}
  for(let j=0;j<9;j++){const a=x+(rand()*14|0)-7,b=y-(rand()*7|0);rect(g,a,b,4,3,'#53784c');rect(g,a+1,b-1,2,2,j%3?'#8aa058':'#c38861');}
}
function masonry(g,x,y,w,h){
  rect(g,x,y,w,h,'#9b9883');rect(g,x+1,y+1,w-2,2,'#bdb79b');
  for(let row=4;row<h;row+=4){
    rect(g,x,y+row,w,1,'#76796e');
    for(let i=2+(row%3);i<w-2;i+=6)rect(g,x+i,y+row-3,1,3,'#7f8070');
  }
}
function crates(g,x,y){
  rect(g,x,y-6,9,7,'#69503a');
  rect(g,x+1,y-6,8,2,'#a88356');
  rect(g,x+1,y-4,6,4,'#a27548');
  rect(g,x+3,y-4,1,4,'#ca9d61');
  rect(g,x+6,y-4,1,4,'#70513b');
}
function crop(g,x,y,width,wheat){
  polygon(g,[[x-3,y],[x+width,y],[x+width+4,y-23],[x+2,y-23]],'#655843');
  for(let row=0;row<6;row++){
    const start=x+Math.floor(row*.75),yy=y-row*4;
    rect(g,start,yy,width,2,'#9d8053');
    for(let column=0;column<width-2;column+=4){
      const offset=(row+column)%3===0?1:0;
      rect(g,start+column,yy-3-offset,1,4,wheat?'#ceac63':'#859c55');
      rect(g,start+column-1,yy-3-offset,3,1,wheat?'#f0ca7a':'#b1b568');
      if(!wheat&&column%8===0)rect(g,start+column,yy-1,1,1,'#e2a56b');
    }
  }
}
function building(g,x,y,type,faction){
  if(paintIberianBuilding(g,type,faction))return;
  if(type==='mine'||type==='quarry'||type==='coalpit'){
    const tunnel=type!=='quarry', mineral=type==='mine';
    boulder(g,x,y,18,mineral);
    boulder(g,x+13,y+1,6,mineral);
    boulder(g,x-13,y+1,6);
    if(type==='coalpit'){
      rect(g,x+11,y-6,5,4,'#313b3d');
      rect(g,x-15,y-4,7,3,'#384345');
      rect(g,x+13,y-6,2,1,'#68706e');
    }
    if(tunnel){
      rect(g,x-6,y-10,12,11,'#30342c');
      rect(g,x-8,y-12,16,3,'#aa8c60');
      rect(g,x-7,y-9,2,10,'#8b7048');
      rect(g,x+5,y-9,2,10,'#745a40');
      rect(g,x-3,y-3,1,8,'#a09476');
      rect(g,x+3,y-3,1,8,'#a09476');
      crates(g,x+9,y+3);
    }
    return;
  }
  if(type==='farm'||type==='field'){
    const wheat=type==='field';
    crop(g,x-(wheat?17:23),y,wheat?33:25,wheat);
    if(!wheat)cottage(g,x+13,y-3,18,11);
    else{rect(g,x-17,y-25,1,12,'#745d42');rect(g,x-19,y-27,6,4,'#bea171');}
    return;
  }
  if(type==='well'){
    masonry(g,x-8,y-10,16,11);
    rect(g,x-8,y-11,16,4,'#cbc19d');rect(g,x-5,y-11,10,3,'#50858b');
    rect(g,x-7,y-25,2,18,'#8e6d4c');rect(g,x+5,y-25,2,18,'#694f3b');
    roof(g,x,y-24,20,7,false);
    rect(g,x,y-24,1,12,'#d7bd81');rect(g,x-1,y-14,4,4,'#795a46');
    return;
  }
  if(type==='mill'){
    masonry(g,x-9,y-27,18,27);
    roof(g,x,y-27,22,10,false);
    rect(g,x-2,y-10,6,10,'#60483c');
    rect(g,x-1,y-8,1,7,'#927556');
    g.save();g.translate(x+2,y-19);g.rotate(-.64);
    for(let side=0;side<4;side++){
      rect(g,-1,-19,2,20,'#745b42');rect(g,1,-17,5,12,'#e1ca9f');
      rect(g,4,-16,1,10,'#bba580');g.rotate(Math.PI/2);
    }
    rect(g,-3,-3,6,6,'#755b41');rect(g,-1,-2,3,2,'#ccb181');g.restore();
    return;
  }
  if(type==='castle'||type==='hall'){
    masonry(g,x-14,y-19,28,19);rect(g,x-5,y-10,9,10,'#504e44');
    for(let j=0;j<4;j++)rect(g,x-5+j*2,y-8,1,8,'#88765a');
    for(const dx of [-14,14]){
      masonry(g,x+dx-4,y-24,9,24);roof(g,x+dx,y-24,10,8,true);
      rect(g,x+dx-1,y-16,2,5,'#4e625e');
    }
    rect(g,x-1,y-41,1,23,'#665945');
    polygon(g,[[x,y-41],[x+12,y-39],[x,y-35]],'#a55343');
    rect(g,x+1,y-40,5,1,'#d79261');
    return;
  }
  const slate=industry.has(type)||type==='store'||type==='granary';
  const big=type==='store'||type==='granary';
  cottage(g,x,y,big?34:25,big?17:15,slate);
  if(big){
    rect(g,x-6,y-11,12,11,'#624d3b');
    for(let i=-5;i<6;i+=2)rect(g,x+i,y-10,1,9,'#a18158');
    if(type==='granary'){
      for(let i=0;i<3;i++){
        rect(g,x-18+i*5,y-3,5,4,'#a98c65');
        rect(g,x-17+i*5,y-4,3,2,'#d7ad71');
      }
    }else{
      crates(g,x-19,y+1);crates(g,x+12,y+2);
    }
  }
  if(industry.has(type)){
    masonry(g,x+6,y-29,6,17);rect(g,x+5,y-30,8,3,'#575d54');rect(g,x+9,y-6,5,4,'#e6a451');
    rect(g,x+10,y-6,3,1,'#f8cb78');
  }
  if(type==='smith'){
    rect(g,x-19,y-6,11,3,'#9ba9a4');rect(g,x-17,y-3,5,2,'#5e716f');rect(g,x-20,y-1,12,2,'#6c5340');
  }
  if(type==='forge'){
    masonry(g,x-20,y-12,11,13);rect(g,x-18,y-9,7,9,'#694137');
    rect(g,x-17,y-5,5,5,'#ce6944');rect(g,x-15,y-4,2,3,'#f3bd72');
  }
  if(type==='bakery'){
    crates(g,x-17,y+1);rect(g,x-16,y-7,3,2,'#e7b779');rect(g,x-13,y-7,2,2,'#c28560');
  }
  if(type==='kiln')for(let i=0;i<5;i++)rect(g,x-18+i*2,y-3-(i%2),3,3,'#3f4741');
  if(type==='saw'||type==='forest')for(let i=0;i<3;i++){rect(g,x-21,y-i*2,12,2,'#805b3b');rect(g,x-22,y-i*2,3,2,'#ceb075');}
  if(type==='saw'){
    rect(g,x-21,y-7,10,2,'#7b8c87');rect(g,x-18,y-8,5,1,'#b3c2b9');
    for(let j=0;j<3;j++)rect(g,x-16+j*2,y-6,1,1,'#aeafa0');
  }
  if(type==='fish'){
    for(let j=0;j<5;j++)rect(g,x+12+j*2,y-2,2,9,'#99774e');
    rect(g,x+11,y+4,12,1,'#c79c64');
    rect(g,x+8,y-10,1,14,'#916f4c');
    rect(g,x+8,y-10,5,1,'#d6bd8b');
  }
}
function sprite(key,variant=0,faction='cristiano'){
  const name=key+'-'+variant+'-'+faction;if(sprites.has(name))return sprites.get(name);
  const c=surface(72,66),g=c.getContext('2d');g.translate(36,55);
  ellipse(g,4,1,key==='wood'?10:12,3,'#32433439');
  if(['wood','stone','ore','food'].includes(key))plant(g,0,0,key,variant);
  else if(orchardTrees.has(key))paintOrchardTree(g,key,variant);
  else if(key==='vines'){
    for(let j=0;j<3;j++){
      rect(g,-9+j*6,-9,2,10,'#79644b');rect(g,-9+j*6,-10,5,2,'#b19867');
      rect(g,-10+j*6,-7,7,4,'#68794e');rect(g,-9+j*6,-6,4,2,'#94a16b');
      rect(g,-7+j*6,-4,2,2,'#8e666d');
    }
  } else if(key==='grain'){
    for(let j=0;j<7;j++){
      const x=-9+j*3,y=-6-(j*5+variant)%6;
      rect(g,x,y,1,4,'#ba9b57');rect(g,x-1,y-2,3,2,'#e0bf73');rect(g,x,y-3,1,1,'#e6ce81');
    }
  } else if(key==='oak'){
    rect(g,-2,-18,4,18,'#725740');rect(g,0,-13,1,13,'#ad8452');
    polygon(g,[[-14,-10],[-18,-20],[-11,-29],[-4,-31],[3,-36],[13,-31],[18,-22],[14,-12],[4,-9]],'#314d3d');
    polygon(g,[[-15,-19],[-10,-29],[-5,-28],[2,-34],[12,-29],[15,-21],[6,-17],[-2,-20]],'#759251');
    const rand=rng(variant+346);
    for(let i=0;i<33;i++){
      const x=-13+rand()*26|0,y=-30+rand()*17|0;
      if(Math.hypot(x*.65,(y+23))<10)rect(g,x,y,2+(rand()*3|0),2,i%3?'#577344':'#9ba765');
    }
  } else if(key==='flowers'){
    const rand=rng(variant+149);
    for(let i=0;i<8;i++){
      const x=-9+rand()*18|0,y=-5+rand()*8|0;
      rect(g,x,y,1,3,'#567849');
      rect(g,x-1,y-1,3,1,i%3?'#f0d48a':'#d39b8e');
      rect(g,x,y-2,1,2,'#efe5b5');
    }
  } else if(key==='crag'){
    polygon(g,[[-25,0],[-16,-10],[-10,-26],[-5,-30],[1,-41],[6,-34],[12,-22],[16,-20],[24,-2]],'#66766d');
    polygon(g,[[-25,0],[-10,-26],[-5,-30],[1,-41],[3,-31],[-1,-19],[-6,-15],[-10,-5]],'#a8ae95');
    polygon(g,[[-9,-26],[-5,-30],[1,-41],[6,-34],[9,-27],[3,-31],[0,-27],[-1,-30]],'#d8d8bd');
    for(let j=0;j<8;j++)rect(g,-10+j*3,-5-(j%3),3,1,'#899582');
  } else building(g,0,0,key,faction);
  sprites.set(name,c);return c;
}
// The catalogue and placement ghost use the same cached sprite as the world.
export function drawBuildingPreview(canvas,key,rotation=0,faction){
  const g=canvas.getContext('2d'),{width,height}=canvas;
  g.clearRect(0,0,width,height);
  if(!Object.hasOwn(buildings,key)||width<1||height<1)return false;
  const factor=Math.min(width/77,height/52);
  g.save();
  g.imageSmoothingEnabled=false;
  g.translate(Math.round(width/2),Math.round(height*.88));
  ellipse(g,0,2,26*factor,6*factor,'#0e1b1555');
  g.scale((rotation%180?-1:1)*factor,factor);
  g.drawImage(sprite(key,0,faction),-36,-55);
  g.restore();
  return true;
}
function ground(type,v,biome){
  const key=type+'-'+v+'-'+biome;if(terrains.has(key))return terrains.get(key);
  const c=surface(116,132),g=c.getContext('2d');
  g.translate(58,66);
  paintGround(g,type,v,corners.map(([x,y])=>[x/2,y/2]),biome);
  terrains.set(key,c);return c;
}
const cameras=new WeakMap(), peerSwings=new WeakMap();
const profiles={
  Primavera:['#ffe0a2','18','#102e3945'],
  Verano:['#ffce87','21','#173e3b4e'],
  Otoño:['#ffd09b','24','#3643375a'],
  Invierno:['#c9e6ef','28','#18394e58']
};
const lightCaches=new WeakMap(), journeys=new WeakMap();
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function visualTime(canvas,state,time){
  const {day}=state;
  let clock=journeys.get(canvas);
  if(!clock||clock.state!==state||time<clock.start){
    const phase=day===1?.3:.18;
    clock={state,day,start:time,from:phase,phase};
    journeys.set(canvas,clock);
  }else if(clock.day!==day){
    clock={state,day,start:time,from:clock.phase,phase:clock.phase};
    journeys.set(canvas,clock);
  }
  const elapsed=time-clock.start;
  const dawn=day===1?.3:.18;
  const reach=clamp(elapsed/1250,0,1);
  const gradual=reach*reach*(3-2*reach);
  const progression=state.war ? clamp(state.war.clock/state.war.duration,0,1) : clamp(dawn+elapsed/150000,dawn,.93);
  clock.phase=clock.from+(progression-clock.from)*gradual;
  return clock.phase;
}
export function dayPhase(canvas){
  const phase=journeys.get(canvas)?.phase??.3;
  if(phase<.27)return 'Amanecer';
  if(phase<.69)return 'Día';
  if(phase<.86)return 'Atardecer';
  return 'Noche';
}
function light(canvas,g,width,height,season,phase){
  const [glow,alpha,shade]=profiles[season];
  let cache=lightCaches.get(canvas);
  if(!cache||cache.width!==width||cache.height!==height||cache.season!==season){
    const gradient=g.createRadialGradient(width*.35,height*.24,0,width*.51,height*.4,Math.hypot(width,height)*.6);
    gradient.addColorStop(0,glow+alpha);gradient.addColorStop(.58,'#142d3100');gradient.addColorStop(1,shade);
    cache={width,height,season,gradient};lightCaches.set(canvas,cache);
  }
  g.fillStyle=cache.gradient;g.fillRect(0,0,width,height);
  const gold=Math.max(0,1-Math.abs(phase-.77)/.16)*.085 + Math.max(0,(.28-phase))*.48;
  const dusk=Math.max(0,(phase-.67))*.72;
  if(gold>.006){g.fillStyle='rgba(233,135,69,'+gold+')';g.fillRect(0,0,width,height);}
  if(dusk>.006){g.fillStyle='rgba(20,37,77,'+dusk+')';g.fillRect(0,0,width,height);}
}
function shownAction(action,time,state,hero){
  const type=action?.type, start=action?.startedAt;
  if(!['gather','build','strike'].includes(type)||!Number.isFinite(start))return null;
  const progress=(time-start)/(type==='build'?840:type==='strike'?440:620);
  if(progress<0||progress>=1)return null;
  const x=Number.isFinite(action.x)?action.x:hero.x,y=Number.isFinite(action.y)?action.y:hero.y;
  const terrain=state.cells[indexAt(x,y)]?.terrain;
  const source=action.source??(terrain==='sierra'?'stone':terrain==='bosque'?'wood':'food');
  return {type,x,y,progress,source};
}
function actionDust(g,x,y,scale,action){
  const burst=action.progress-.22;
  if(burst<0)return;
  const fall=burst*burst;
  const color=action.type==='strike'?'#ffdeae':action.type==='build'?'#d2ba92':action.source==='stone'||action.source==='ore'?'#c9ccc0':action.source==='food'?'#b8c781':'#e2af66';
  g.save();
  g.globalAlpha=clamp((1-action.progress)*1.25,0,.8);
  for(let i=0;i<8;i++){
    const angle=i*2.39,travel=(15+(i%3)*8)*burst;
    const px=x+Math.cos(angle)*travel*scale,py=y+(Math.sin(angle)*travel-16*burst+27*fall)*scale;
    const count=Math.max(1,Math.round((i%3+1)*scale));
    rect(g,px,py,count,count,color);
  }
  g.restore();
}
export function draw(canvas,s,selected,zoom=1,options={}){
  const g=canvas.getContext('2d'),width=Math.max(1,Math.round(canvas.clientWidth)),height=Math.max(1,Math.round(canvas.clientHeight));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  g.imageSmoothingEnabled=false;const time=options.time??performance.now();
  const faction=s.faction||s.war?.faction||'cristiano';
  const otherFaction=faction==='moro'?'cristiano':'moro';
  const home=s.war?.home;
  const hero=s.player||axialToWorld(s.pos%size,Math.floor(s.pos/size));
  const target=options.camera||hero, prev=cameras.get(canvas);
  const smooth=prev&&prev.state===s&&!options.camera&&!options.menu?1-Math.exp(-Math.max(1,time-prev.time)/75):1;
  const camera={x:prev?prev.x+(target.x-prev.x)*smooth:target.x,y:prev?prev.y+(target.y-prev.y)*smooth:target.y};
  cameras.set(canvas,{...camera,state:s,time});
  const scale=zoom*(options.strategic?.24:.85);
  const project=(x,y)=>[Math.round((x-camera.x)*scale+width/2),Math.round((y-camera.y)*scale+height/2)];
  const coords=(x,y)=>({x:(x-width/2)/scale+camera.x,y:(y-height/2)/scale+camera.y});
  g.fillStyle='#243b37';g.fillRect(0,0,width,height);
  const items=[], push=(x,y,fn)=>items.push({x,y,fn});
  const bounds=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>{const p=coords(x,y);return worldToAxial(p.x,p.y);});
  const qs=bounds.map(p=>p.q),rs=bounds.map(p=>p.r);
  for(let r=Math.max(0,Math.min(...rs)-2);r<=Math.min(size-1,Math.max(...rs)+2);r++)for(let q=Math.max(0,Math.min(...qs)-2);q<=Math.min(size-1,Math.max(...qs)+2);q++){
    const i=r*size+q,c=s.cells[i],p=axialToWorld(q,r),[x,y]=project(p.x,p.y),radius=R*scale;
    if(x+radius< -55||x-radius>width+55||y+radius< -55||y-radius>height+80)continue;
    const v=(i+(s.seed>>>0))%16,texture=ground(c.terrain,v,c.biome);
    const overdraw=options.strategic?0:1;
    g.drawImage(texture,x-58*2*scale-overdraw,y-66*2*scale-overdraw,116*2*scale+overdraw*2,132*2*scale+overdraw*2);
    const pts=corners.map(([dx,dy])=>[x+dx*scale,y+dy*scale]);
    if(!options.strategic)for(let side=0;side<6;side++){
      const [dq,dr]=neighbors[side],nq=q+dq,nr=r+dr;
      if(nq<0||nr<0||nq>=size||nr>=size)continue;
      paintTransition(g,pts[side],pts[(side+1)%6],x,y,c.terrain,s.cells[nr*size+nq].terrain,scale);
    }
    if(options.strategic&&(c.owned||c.boss||c.occupation)){
      polygon(g,pts,c.occupation?'#a651386b':c.boss?'#6a324c70':'#e2bf754b');
    }
    if(c.road){
      const sites=[];
      for(const [dq,dr] of neighbors){
        const nq=q+dq,nr=r+dr;
        if(nq<0||nq>=size||nr<0||nr>=size||!s.cells[nr*size+nq].road)continue;
        const np=axialToWorld(nq,nr);
        sites.push(project((np.x+p.x)/2,(np.y+p.y)/2));
      }
      for(const h of c.structures||[]){
        if(h.hp!==0&&(!h.segment||h.key==='gate'))sites.push(project(h.x,h.y+(h.segment?0:15)));
      }
      for(const [j,[ex,ey]] of sites.entries())roadBranch(g,x,y,ex,ey,scale,i*17+j);
      if(!sites.length)ellipse(g,x,y,11*scale,6*scale,'#b99b6d');
    }
    for(let side=0;side<6;side++){
      const [dq,dr]=neighbors[side],nq=q+dq,nr=r+dr,other=nq>=0&&nq<size&&nr>=0&&nr<size?s.cells[nr*size+nq]:null;
      const frontier=c.owned&&!other?.owned,shore=c.terrain==='agua'&&other?.terrain!=='agua';
      if(!options.strategic&&selected!==i&&!(options.preview&&frontier))continue;
      g.strokeStyle=selected===i?'#ffe49ae0':shore?'#c7dec3':frontier?'#e6bd77':'#364a3c65';
      g.lineWidth=selected===i?2:shore?2:frontier?2:1;
      g.beginPath();g.moveTo(...pts[side]);g.lineTo(...pts[(side+1)%6]);g.stroke();
    }
    const addSprite=(wx,wy,key,variant,factor=1,rotation=0,look=faction)=>{
      const im=sprite(key,variant,look);push(wx,wy,(xx,yy)=>{
        g.save();g.translate(xx,yy);g.scale((rotation%180?-1:1)*scale*factor,scale*factor);
        g.drawImage(im,-36,-55);g.restore();
      });
    };
    if(!options.strategic){
      const nodes=nodesFor(s,i);
      const pictogramFor=n=>n.resource==='wood'?(orchardBiomes[c.biome]||'olive'):n.resource;
      for(const n of nodes)if(n.remaining>0)addSprite(n.x,n.y,pictogramFor(n),(v+n.index)%12,1.25);
      for(const d of navigationDecor(s,i)){
        const tree=orchardBiomes[c.biome]||(d.j%4===0?'cypress':'olive');
        addSprite(d.x,d.y,d.terrain==='bosque'?tree:d.j%3===0?'crag':'stone',(v+d.j)%12,d.factor);
      }
      if(!['bosque','sierra'].includes(c.terrain)){
        const rand=rng(i*181+s.seed);
        for(let j=0;j<(c.terrain==='agua'?11:4);j++){
          const dx=(rand()-.5)*R*1.48,dy=(rand()-.5)*R*1.48;
          if(Math.abs(dx)+Math.abs(dy)>R*1.15)continue;
          if(c.terrain==='agua')rect(g,x+dx*scale+Math.sin(time/920+j)*5*scale,y+dy*scale,10*scale,1,'#cce8d58c');
          else if(j%2===0){
            const plant=orchardBiomes[c.biome]||(c.biome==='vinedo'?'vines':c.biome==='trigal'?'grain':'flowers');
            addSprite(p.x+dx,p.y+dy,plant,(v+j)%12,.8+rand()*.4);
          }
        }
      }
    }
    for(const h of c.structures||[]){
      const stonework=fortifications.has(h.key);
      const hFaction=h.faction||faction;
      if(h.segment)push(h.x,h.y,()=>paintWallPath(g,h,project,scale));
      else addSprite(h.x,h.y,h.key,0,stonework?1.08:1.55,h.rotation,hFaction);
      if(stonework&&!options.strategic){
        push(h.x,h.y+.2,(xx,yy)=>{
          g.save();g.translate(xx,yy);g.scale(scale,scale);
          if(h.key==='gate'&&h.open&&!h.segment)rect(g,-6,-11,12,10,'#786a51');
          paintBattleDamage(g,h,time);
          g.restore();
        });
      }
      if(!options.strategic&&scale>.55&&industry.has(h.key)){
        push(h.x,h.y+.1,(xx,yy)=>{
          for(let j=0;j<3;j++){
            const phase=(time/2400+i*.013+j/3)%1;
            const size=Math.round((2+phase*6)*scale);
            g.fillStyle='rgba(215,204,182,'+(.35*(1-phase))+')';
            g.fillRect(Math.round(xx+((h.rotation%180?-1:1)*12+phase*18)*scale),Math.round(yy-(53+phase*32)*scale),size,size);
          }
        });
      }
    }
    if(c.boss||c.occupation)addSprite(p.x,p.y,'castle',0,2.7,0,otherFaction);
    if(c.occupation){g.fillStyle='#923e2c';g.fillRect(x-3,y-40*scale,6,10);}
    if(c.build&&!c.structures?.length)addSprite(p.x,p.y,c.build,0,1.6);
    if(i===19*size+32)addSprite(p.x,p.y,'castle',0,2.5,0,otherFaction);
  }
  const strike=s.war?.strikeDelay;
  const action=!options.strategic&&strike>.16?{type:'strike',progress:1-strike/.65,x:hero.x+(hero.facing||1)*21,y:hero.y}
    :!options.strategic?shownAction(options.action,time,s,hero):null;
  if(!options.strategic&&!options.menu){
    for(const resident of populationAt(s,time)){
      const [x,y]=project(resident.x,resident.y);
      if(x< -30||x>width+30||y< -25||y>height+40)continue;
      push(resident.x,resident.y,(sx,sy)=>{
        g.save();g.translate(sx,sy);g.scale(resident.facing*scale*.9,scale*.9);
        paintPerson(g,{color:resident.color,time:resident.time,moving:resident.activity==='walk',role:resident.role,working:resident.activity==='work',variant:resident.id,faction});
        g.restore();
      });
    }
  }
  const caravan=caravanPosition(s);
  if(caravan)push(caravan.x,caravan.y,(xx,yy)=>{
    g.save();g.translate(xx,yy);g.scale(caravan.facing*scale,scale);
    ellipse(g,0,1,16,3,'#49352244');
    rect(g,-12,-12,21,10,'#614730');rect(g,-11,-13,19,7,'#ba9358');rect(g,-10,-15,17,5,'#e0c596');
    rect(g,-12,-4,5,6,'#3b3b32');rect(g,3,-4,5,6,'#3b3b32');
    rect(g,8,-11,11,7,'#815332');rect(g,15,-16,5,9,'#a07245');
    rect(g,13,-5,2,5,'#593823');rect(g,19,-5,2,5,'#593823');
    g.restore();
  });
  push(hero.x,hero.y,(x,y)=>{
    if(options.strategic){ellipse(g,x,y,4,4,'#201e23');ellipse(g,x,y,2.4,2.4,'#ffdea4');return;}
    const swing=options.moving?null:action;
    const facing=swing&&Math.abs(swing.x-hero.x)>2?Math.sign(swing.x-hero.x):hero.facing||1;
    g.save();g.translate(x,y);g.scale(facing*scale*1.12,scale*1.12);
    paintPerson(g,{color:factionPalette(faction).cloth,time,moving:options.moving,action:swing,source:swing?.source,faction});g.restore();
  });
  let animations=peerSwings.get(canvas);
  if(!animations){animations=new Map();peerSwings.set(canvas,animations);}
  for(const [id,attack] of animations)if(time-attack.start>1600)animations.delete(id);
  for(const peer of options.peers||[]){
    const p=Number.isFinite(peer.x)?peer:axialToWorld(peer.pos%size,Math.floor(peer.pos/size));
    push(p.x,p.y,(x,y)=>{
      if(options.strategic){ellipse(g,x,y,3,3,'#9ccde3');return;}
      g.save();g.translate(x,y);g.scale(scale,scale);
      let attack=animations.get(peer.id);
      if(peer.attack&&attack?.nonce!==peer.attack){
        attack={nonce:peer.attack,start:time};animations.set(peer.id,attack);
      }
      const elapsed=attack?time-attack.start:Infinity;
      const swing=elapsed<440?{type:'strike',progress:elapsed/440}:null;
      paintPerson(g,{color:'#537391',time,variant:1,action:swing});g.restore();
      g.font='12px system-ui';g.fillStyle='#fff5d7';g.textAlign='center';g.fillText(peer.name,x,y-37*scale);
    });
  }
  if(action)push(action.x,action.y+.5,(x,y)=>actionDust(g,x,y-6*scale,scale,action));
  for(const unit of s.war?.units||[]){
    if(unit.hp<=0)continue;
    const [x,y]=project(unit.x,unit.y);
    if(x<-45||x>width+45||y<-30||y>height+60)continue;
    push(unit.x,unit.y,(sx,sy)=>{
      if(options.strategic){ellipse(g,sx,sy,2.3,2.3,unit.side==='ally'?'#86c0b9':'#f18e69');return;}
      g.save();g.translate(sx,sy);g.scale(scale*.98,scale*.98);
      paintBattleUnit(g,unit,unit.side==='ally'?faction:otherFaction,time);
      g.restore();
    });
  }
  if(home&&!options.menu&&!options.strategic){
    push(home.x,home.y-20,(x,y)=>{g.save();g.translate(x,y);g.scale(scale,scale);paintBanner(g,faction);g.restore();});
  }
  if(options.preview?.key){
    const h=options.preview,im=sprite(h.key,0,faction);
    if(h.segment)push(h.x,h.y,()=>paintWallPath(g,{...h,faction},project,scale,{preview:true,valid:h.valid}));
    else push(h.x,h.y,(xx,yy)=>{
      g.save();g.translate(xx,yy);g.scale(scale,scale);
      ellipse(g,0,0,25,13,h.valid?'#6be49991':'#ed685abb');
      g.globalAlpha=.72;g.scale(h.rotation%180?-1:1,1);g.drawImage(im,-57.6,-88,115.2,105.6);g.restore();
    });
  }
  items.sort((a,b)=>a.y-b.y);for(const item of items)item.fn(...project(item.x,item.y));
  if(!options.strategic)for(const shot of s.war?.shots||[]){
    const [x,y]=project(shot.x,shot.y),[tx,ty]=project(shot.tx,shot.ty);
    if(!Number.isFinite(x+y+tx+ty))continue;
    const span=Math.hypot(tx-x,ty-y)||1,tail=Math.min(1,11/span);
    const t=clamp(1-shot.life/.45,0,1),from=Math.max(0,t-tail);
    g.strokeStyle='#e6ce94';g.lineWidth=Math.max(1,scale);
    g.beginPath();g.moveTo(x+(tx-x)*from,y+(ty-y)*from-9*scale);g.lineTo(x+(tx-x)*t,y+(ty-y)*t-9*scale);g.stroke();
    rect(g,x+(tx-x)*t-1,y+(ty-y)*t-9*scale,2,2,'#f3ead5');
  }
  const phase=visualTime(canvas,s,time);
  if(!options.strategic)light(canvas,g,width,height,seasonFor(s.day).name,phase);
  function worldPoint(e){const b=canvas.getBoundingClientRect();return coords((e.clientX-b.left)*width/b.width,(e.clientY-b.top)*height/b.height);}
  function pick(e){const p=worldPoint(e),{q,r}=worldToAxial(p.x,p.y);return q>=0&&q<size&&r>=0&&r<size?r*size+q:null;}
  pick.world=worldPoint;pick.scale=scale;
  pick.screen=point=>{const [x,y]=project(point.x,point.y);return {x,y};};
  return pick;
}
const miniCaches=new WeakMap();
export function drawMinimap(canvas,s,selected){
  const w=canvas.width,h=canvas.height,g=canvas.getContext('2d');
  const end=axialToWorld(size-1,size-1),sx=w/(end.x+2*R),sy=h/(end.y+2*R);
  const project=p=>[(p.x+R)*sx,(p.y+R)*sy];
  let cache=miniCaches.get(canvas);
  if(!cache||cache.seed!==s.seed||cache.w!==w||cache.h!==h){
    const c=surface(w,h),m=c.getContext('2d');m.fillStyle='#233c38';m.fillRect(0,0,w,h);
    s.cells.forEach((cell,i)=>{const p=axialToWorld(i%size,Math.floor(i/size));polygon(m,corners.map(([x,y])=>project({x:p.x+x,y:p.y+y})),colors[cell.terrain]||colors.pradera);});
    cache={c,seed:s.seed,w,h};miniCaches.set(canvas,cache);
  }
  g.drawImage(cache.c,0,0);const [x,y]=project(s.player||axialToWorld(s.pos%size,Math.floor(s.pos/size)));
  g.strokeStyle='#f2ddaa';g.strokeRect(x-7,y-5,14,10);rect(g,x-1,y-1,3,3,'#fff5ca');
  for(const unit of s.war?.units||[]){
    if(unit.hp<=0||unit.side!=='enemy')continue;
    const [ux,uy]=project(unit);
    rect(g,ux-1,uy-1,3,3,'#ef936c');
  }
}
