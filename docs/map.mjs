// The painter works in integral sprite pixels. The world and picking share the
// axial transform with the simulation; only the canvas camera changes with zoom.
import {HEX_SIZE as R, axialToWorld, worldToAxial} from './hex.mjs';
import {size, nodesFor} from './world.mjs';

const sprites=new Map(), terrains=new Map();
const colors={pradera:'#a8af68',bosque:'#718d58',agua:'#57919b',sierra:'#969580',ribera:'#c6b77c'};
const corners=Array.from({length:6},(_,i)=>[(Math.cos((i*60-90)*Math.PI/180)*R),(Math.sin((i*60-90)*Math.PI/180)*R)]);
function rng(seed){let n=seed|0;return()=>{n=Math.imul(n,1664525)+1013904223|0;return(n>>>0)/4294967296;};}
function polygon(g,pts,color){g.fillStyle=color;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();}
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
function building(g,x,y,type){
  if(type==='mine'||type==='quarry'){boulder(g,x,y,18,true);boulder(g,x+13,y+1,6);if(type==='mine'){rect(g,x-6,y-10,12,11,'#393d32');rect(g,x-7,y-12,15,3,'#a18452');rect(g,x-7,y-9,2,10,'#8b7048');}return;}
  if(type==='farm'){for(let j=0;j<6;j++){rect(g,x-22,y-j*3,24,2,'#8a7647');for(let i=0;i<22;i+=4){rect(g,x-22+i,y-j*3-2,2,3,'#d3ab58');rect(g,x-22+i,y-j*3-3,2,1,'#eacb7c');}}cottage(g,x+11,y-3,18,11);return;}
  if(type==='castle'||type==='hall'){
    rect(g,x-14,y-18,28,18,'#a8a188');rect(g,x-5,y-10,9,10,'#504e44');
    for(const dx of [-14,14]){rect(g,x+dx-4,y-24,9,24,'#929788');rect(g,x+dx-3,y-22,2,21,'#c6bea0');roof(g,x+dx,y-24,10,8,true);}
    rect(g,x-1,y-41,1,23,'#665945');polygon(g,[[x,y-41],[x+12,y-39],[x,y-35]],'#a55343');return;
  }
  const slate=['forge','smith','kiln','store'].includes(type);
  cottage(g,x,y,type==='store'?34:25,15,slate);
  if(['forge','kiln','smith'].includes(type)){rect(g,x+6,y-28,6,17,'#797565');rect(g,x+5,y-30,8,3,'#575d54');rect(g,x+9,y-6,5,4,'#e6a451');}
  if(['saw','forest'].includes(type))for(let i=0;i<3;i++){rect(g,x-21,y-i*2,12,2,'#805b3b');rect(g,x-22,y-i*2,3,2,'#ceb075');}
  if(type==='fish')for(let j=0;j<5;j++)rect(g,x+12+j*2,y-2,2,9,'#99774e');
}
function sprite(key,variant=0){
  const name=key+variant;if(sprites.has(name))return sprites.get(name);
  const c=surface(72,66),g=c.getContext('2d');g.translate(36,55);
  ellipse(g,4,1,key==='wood'?10:12,3,'#32433439');
  if(['wood','stone','ore','food'].includes(key))plant(g,0,0,key,variant);
  else if(key==='crag'){
    polygon(g,[[-25,0],[-16,-10],[-10,-26],[-5,-30],[1,-41],[6,-34],[12,-22],[16,-20],[24,-2]],'#66766d');
    polygon(g,[[-25,0],[-10,-26],[-5,-30],[1,-41],[3,-31],[-1,-19],[-6,-15],[-10,-5]],'#a8ae95');
    polygon(g,[[-9,-26],[-5,-30],[1,-41],[6,-34],[9,-27],[3,-31],[0,-27],[-1,-30]],'#d8d8bd');
    for(let j=0;j<8;j++)rect(g,-10+j*3,-5-(j%3),3,1,'#899582');
  } else building(g,0,0,key);
  sprites.set(name,c);return c;
}
function ground(type,v){
  const key=type+v;if(terrains.has(key))return terrains.get(key);
  const c=surface(116,132),g=c.getContext('2d'),rand=rng(621+v*251);
  g.translate(58,66);const points=corners.map(([x,y])=>[x/2,y/2]);
  polygon(g,points,colors[type]||colors.pradera);g.clip();
  for(let i=0;i<420;i++){
    const x=rand()*116-58,y=rand()*132-66;
    if(i<38){ellipse(g,x,y,3+rand()*14,2+rand()*6,i%2?'#ead69413':'#4b664716');continue;}
    const water=type==='agua';
    rect(g,x,y,water?2+(rand()*9|0):1+(rand()*3|0),1,i%3?'#ede6aa45':'#49664c47');
    if(!water&&i%8===0){rect(g,x+1,y-2,1,2,'#718348');rect(g,x+3,y-1,1,1,'#879452');}
  }
  terrains.set(key,c);return c;
}
const neighbors=[[1,-1],[1,0],[0,1],[-1,1],[-1,0],[0,-1]];
function actor(g,x,y,color,time,moving){
  const step=moving?Math.sin(time/95):0;
  ellipse(g,x+1,y+1,9,3,'#34443657');
  rect(g,x-5,y-5+step*2,4,6,'#493f32');rect(g,x+2,y-5-step*2,4,6,'#493f32');
  polygon(g,[[x-5,y-18],[x+4,y-18],[x+8,y-5],[x-7,y-5]],color);
  rect(g,x-3,y-22,8,7,'#dab684');rect(g,x+3,y-21,2,2,'#3c4236');rect(g,x-5,y-24,11,3,'#604936');rect(g,x-3,y-27,6,4,'#7b6244');
  rect(g,x-4,y-16,3,10,'#b29562');rect(g,x+7,y-14,2,16,'#775a39');
}
const cameras=new WeakMap();
export function draw(canvas,s,selected,zoom=1,options={}){
  const g=canvas.getContext('2d'),width=Math.max(1,Math.round(canvas.clientWidth)),height=Math.max(1,Math.round(canvas.clientHeight));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  g.imageSmoothingEnabled=false;const time=options.time??performance.now();
  const hero=s.player||axialToWorld(s.pos%size,Math.floor(s.pos/size));
  const target=options.camera||hero, prev=cameras.get(canvas);
  const smooth=prev&&prev.state===s&&!options.camera&&!options.menu?1-Math.exp(-Math.max(1,time-prev.time)/75):1;
  const camera={x:prev?prev.x+(target.x-prev.x)*smooth:target.x,y:prev?prev.y+(target.y-prev.y)*smooth:target.y};
  cameras.set(canvas,{...camera,state:s,time});
  const scale=zoom*(options.strategic?.24:.85);
  const project=(x,y)=>[Math.round((x-camera.x)*scale+width/2),Math.round((y-camera.y)*scale+height/2)];
  const coords=(x,y)=>({x:(x-width/2)/scale+camera.x,y:(y-height/2)/scale+camera.y});
  g.fillStyle='#2e413d';g.fillRect(0,0,width,height);
  const items=[], push=(x,y,fn)=>items.push({x,y,fn});
  const bounds=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>{const p=coords(x,y);return worldToAxial(p.x,p.y);});
  const qs=bounds.map(p=>p.q),rs=bounds.map(p=>p.r);
  for(let r=Math.max(0,Math.min(...rs)-2);r<=Math.min(size-1,Math.max(...rs)+2);r++)for(let q=Math.max(0,Math.min(...qs)-2);q<=Math.min(size-1,Math.max(...qs)+2);q++){
    const i=r*size+q,c=s.cells[i],p=axialToWorld(q,r),[x,y]=project(p.x,p.y),radius=R*scale;
    if(x+radius< -55||x-radius>width+55||y+radius< -55||y-radius>height+80)continue;
    const v=(i+(s.seed>>>0))%16,texture=ground(c.terrain,v);
    g.drawImage(texture,x-58*2*scale,y-66*2*scale,116*2*scale,132*2*scale);
    if(options.strategic&&c.owned)polygon(g,corners.map(([a,b])=>[x+a*scale,y+b*scale]),'#dcb86748');
    if(c.road){
      g.lineCap='round';g.strokeStyle='#b29b70';g.lineWidth=Math.max(2,scale*9);
      for(const [dq,dr] of neighbors){
        const nq=q+dq,nr=r+dr;
        if(nq<0||nq>=size||nr<0||nr>=size||!s.cells[nr*size+nq].road)continue;
        const np=axialToWorld(nq,nr),[ex,ey]=project((np.x+p.x)/2,(np.y+p.y)/2);
        g.beginPath();g.moveTo(x,y);g.lineTo(ex,ey);g.stroke();
      }
      rect(g,x-4*scale,y-4*scale,8*scale,8*scale,'#b29b70');
    }
    const pts=corners.map(([a,b])=>[x+a*scale,y+b*scale]);
    for(let side=0;side<6;side++){
      const [dq,dr]=neighbors[side],nq=q+dq,nr=r+dr,other=nq>=0&&nq<size&&nr>=0&&nr<size?s.cells[nr*size+nq]:null;
      const frontier=c.owned&&!other?.owned,shore=c.terrain==='agua'&&other?.terrain!=='agua';
      if(!frontier&&!shore&&selected!==i&&!options.strategic)continue;
      g.strokeStyle=selected===i?'#ffe49a':shore?'#c7dec3':frontier?'#d8b46e':'#46584265';
      g.lineWidth=selected===i?2:shore?3:1.5;
      g.beginPath();g.moveTo(...pts[side]);g.lineTo(...pts[(side+1)%6]);g.stroke();
    }
    const addSprite=(wx,wy,key,variant,factor=1,rotation=0)=>{
      const im=sprite(key,variant);push(wx,wy,(xx,yy)=>{
        g.save();g.translate(xx,yy);g.scale((rotation%180?-1:1)*scale*factor,scale*factor);
        g.drawImage(im,-36,-55);g.restore();
      });
    };
    if(!options.strategic){
      const nodes=nodesFor(s,i);
      for(const n of nodes)if(n.remaining>0)addSprite(n.x,n.y,n.resource,(v+n.index)%12,1.25);
      const rand=rng(i*181+s.seed);
      for(let j=0;j<(c.terrain==='bosque'?16:c.terrain==='sierra'?8:4);j++){
        const dx=(rand()-.5)*R*1.48,dy=(rand()-.5)*R*1.48;
        if(Math.abs(dx)+Math.abs(dy)>R*1.15)continue;
        if(c.terrain==='bosque'&&c.reserve)addSprite(p.x+dx,p.y+dy,'wood',(v+j)%12,.97+rand()*.55);
        else if(c.terrain==='sierra')addSprite(p.x+dx,p.y+dy,j%3===0?'crag':'stone',j,.8+rand()*.8);
        else if(c.terrain==='agua'){const xx=x+dx*scale,yy=y+dy*scale;rect(g,xx+Math.sin(time/800+j)*3,yy,8*scale,1,'#cce8d58c');}
      }
    }
    for(const h of c.structures||[]){
      addSprite(h.x,h.y,h.key,0,1.6,h.rotation);
      if(!options.strategic&&['farm','forest','saw','mine','forge','fish'].includes(h.key)&&s.pop>0){
        const pace=Math.sin(time/1500+i);
        push(h.x+pace*10,h.y+13,(xx,yy)=>{g.save();g.translate(xx,yy);g.scale(scale*.74,scale*.74);actor(g,0,0,'#697747',time,true);g.restore();});
      }
    }
    if(c.boss||c.occupation)addSprite(p.x,p.y,'castle',0,2.7);
    if(c.occupation){g.fillStyle='#923e2c';g.fillRect(x-3,y-40*scale,6,10);}
    const caravan=s.strategy?.caravan;
    if(caravan&&caravan.route[caravan.step]===i)push(p.x+25,p.y+10,(xx,yy)=>{
      g.save();g.translate(xx,yy);g.scale(scale,scale);
      rect(g,-8,-8,16,7,'#8b623e');rect(g,-7,-12,14,6,'#d7c29a');rect(g,-6,-2,3,4,'#414338');rect(g,4,-2,3,4,'#414338');g.restore();
    });
    if(c.build&&!c.structures?.length)addSprite(p.x,p.y,c.build,0,1.6);
    if(i===19*size+32)addSprite(p.x,p.y,'castle',0,2.5);
  }
  push(hero.x,hero.y,(x,y)=>{g.save();g.translate(x,y);g.scale(scale,scale);actor(g,0,0,'#a04a34',time,options.moving??false);g.restore();});
  for(const peer of options.peers||[]){const p=Number.isFinite(peer.x)?peer:axialToWorld(peer.pos%size,Math.floor(peer.pos/size));
    push(p.x,p.y,(x,y)=>{g.save();g.translate(x,y);g.scale(scale,scale);actor(g,0,0,'#537391',time,false);g.restore();g.font='12px system-ui';g.fillStyle='#fff5d7';g.textAlign='center';g.fillText(peer.name,x,y-33*scale);});}
  if(options.preview?.key){
    const h=options.preview,im=sprite(h.key,0);
    push(h.x,h.y,(xx,yy)=>{
      g.save();g.translate(xx,yy);g.scale(scale,scale);
      ellipse(g,0,0,25,13,h.valid?'#6be49991':'#ed685abb');
      g.globalAlpha=.72;g.scale(h.rotation%180?-1:1,1);g.drawImage(im,-57.6,-88,115.2,105.6);g.restore();
    });
  }
  items.sort((a,b)=>a.y-b.y);for(const item of items)item.fn(...project(item.x,item.y));
  function worldPoint(e){const b=canvas.getBoundingClientRect();return coords((e.clientX-b.left)*width/b.width,(e.clientY-b.top)*height/b.height);}
  function pick(e){const p=worldPoint(e),{q,r}=worldToAxial(p.x,p.y);return q>=0&&q<size&&r>=0&&r<size?r*size+q:null;}
  pick.world=worldPoint;return pick;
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
}
