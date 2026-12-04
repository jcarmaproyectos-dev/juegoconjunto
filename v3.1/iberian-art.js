import {paintPerson} from './actors.js';

const palettes = {
  cristiano: {
    rock:'#898b83', light:'#c5c6ad', shadow:'#505c57', mortar:'#6e7569',
    roof:'#943f30', tile:'#c8764c', flag:'#9b3836', gold:'#e2bc73', cloth:'#a05240'
  },
  moro: {
    rock:'#b99365', light:'#edcf96', shadow:'#795b48', mortar:'#a27b50',
    roof:'#2f6d63', tile:'#64a390', flag:'#267365', gold:'#c9ae71', cloth:'#3f8979'
  }
};
export const factionPalette = faction => palettes[faction] || palettes.cristiano;

function rect(g,x,y,w,h,color) {
  g.fillStyle=color;
  g.fillRect(Math.floor(x),Math.floor(y),w,h);
}
function poly(g,points,color) {
  g.fillStyle=color;g.beginPath();g.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
  g.closePath();g.fill();
}

function treeShadow(g,x,y,r) {
  rect(g,x-r,y-1,r*2,4,'#31443729');
  rect(g,x-r+3,y+3,r*2-6,2,'#3144371c');
}
function oliveCrown(g,x,y,r,variant) {
  const tones=[['#465644','#637657','#849271','#a4a983'],['#4b5e45','#6f8255','#8e9b64','#adad79']][variant%2];
  poly(g,[[x-r,y+2],[x-r+1,y-4],[x-r*.6,y-r*.64],[x+r*.15,y-r*.84],[x+r*.7,y-r*.49],[x+r,y-3],[x+r-2,y+2],[x+r*.38,y+5],[x-r*.34,y+5]],tones[0]);
  poly(g,[[x-r+2,y-2],[x-r*.6,y-r*.64],[x+r*.15,y-r*.84],[x+r*.7,y-r*.49],[x+r-1,y-2],[x+r*.2,y+2],[x-r*.42,y+2]],tones[1]);
  for(let i=0;i<8;i++){
    const px=x-r*.6+((i*11+variant*3)%17)*r*.07, py=y-r*.55+((i*7+variant)%13)*r*.048;
    rect(g,px,py,2+(i%3),2,tones[2+i%2]);
  }
}
export function paintOrchardTree(g,key,variant){
  const twist=variant%3-1;
  if(key==='palm'){
    treeShadow(g,3,0,13);
    poly(g,[[-3,0],[1,-28],[4,-34],[6,-34],[4,-19],[2,0]],'#725a43');
    for(let i=1;i<10;i++)rect(g,-2+i*.55,-i*3,3,1,i%2?'#a18152':'#6a5340');
    for(let j=0;j<7;j++){
      const left=j%2===0?-1:1, span=8+j%3*3, height=-35+j%4*3;
      poly(g,[[4,-34],[4+left*span*.65,height-3],[4+left*span,height],[4+left*(span+2),height+5],[4+left*span*.65,height+3],[4,-32]],j%3?'#718750':'#566d48');
      rect(g,4+left*span*.55,height-2,3,1,'#a4a46d');
    }
    rect(g,1,-31,5,3,'#9b7958');return;
  }
  if(key==='cypress'){
    treeShadow(g,0,0,8);rect(g,-1,-12,3,12,'#74583c');
    const height=36+variant%8;
    for(let y=-height;y<-4;y++){
      const t=(y+height)/(height-4),r=Math.max(1,Math.floor(Math.sin(t*Math.PI*.85)*6));
      rect(g,-r,y,r*2+1,1,'#355544');
      rect(g,-r+1,y,r,1,y%4?'#547153':'#72875c');
    }
    return;
  }
  treeShadow(g,1,0,17);
  poly(g,[[-5,0],[-1,-5],[-3,-11],[1,-16],[2+twist,-26],[5+twist,-24],[3,-13],[1,-9],[4,-3],[7,0]],'#635b47');
  poly(g,[[-2,-1],[0,-8],[-1,-11],[3+twist,-23],[5+twist,-22],[2,-10],[4,-2]],'#a19573');
  rect(g,-6,-19,8,2,'#6e6551');rect(g,3,-20,9,2,'#6e6551');
  oliveCrown(g,-8,-21,10,variant+3);
  oliveCrown(g,8,-20,10,variant+5);
  oliveCrown(g,1+twist,-27,13,variant);
  if(key==='almond')for(let i=0;i<7;i++){
    const x=(i*17+variant)%26-13,y=(i*9+variant)%12-31;
    rect(g,x,y,2,2,i%2?'#f2ded2':'#d6a394');
  }
}

function stone(g,x,y,w,h,p){
  rect(g,x,y,w,h,p.rock);
  rect(g,x+1,y+1,w-2,2,p.light);
  rect(g,x+w-2,y+2,2,h-2,p.shadow);
  for(let row=4;row<h;row+=4){
    rect(g,x,y+row,w-2,1,p.mortar);
    for(let offset=2+row%5;offset<w-2;offset+=6)rect(g,x+offset,y+row-3,1,3,p.mortar);
  }
}
function terrace(g,x,y,w,p){
  rect(g,x-1,y,w+2,3,p.shadow);
  rect(g,x,y-2,w,3,p.light);
  rect(g,x+1,y-3,w-2,1,p.gold);
}
function teeth(g,x,y,w,p,faction){
  for(let col=0;col<w-2;col+=5){
    rect(g,x+col,y-4,3,4,p.rock);
    rect(g,x+col,y-5,3,1,p.light);
    if(faction==='moro')rect(g,x+col+1,y-6,1,1,p.light);
  }
}
function door(g,x,y,w,h,p,faction){
  const half=Math.floor(w/2);
  if(faction==='moro'){
    poly(g,[[x-half,y],[x-half,y-h+5],[x-half-1,y-h+3],[x-3,y-h],[x+2,y-h],[x+half+1,y-h+3],[x+half,y-h+5],[x+half,y]],p.light);
    poly(g,[[x-half+1,y],[x-half+1,y-h+6],[x-half,y-h+4],[x-2,y-h+2],[x+2,y-h+2],[x+half,y-h+4],[x+half-1,y-h+6],[x+half-1,y]],'#343b35');
    for(let step=-half;step<=half;step+=2)rect(g,x+step,y-h+1+(step%3===0?1:0),1,2,p.roof);
  }else{
    poly(g,[[x-half,y],[x-half,y-h+4],[x-3,y-h],[x+2,y-h],[x+half,y-h+4],[x+half,y]],'#333932');
    for(let i=-half+1;i<half;i+=2)rect(g,x+i,y-h+4,1,h-4,'#6e5442');
  }
}
function standard(g,x,y,p,faction){
  rect(g,x-1,y-3,1,20,'#534f36');
  rect(g,x-1,y-5,2,2,p.gold);
  poly(g,[[x,y],[x+12,y],[x+11,y+8],[x+6,y+7],[x,y+9]],p.flag);
  if(faction==='moro'){
    poly(g,[[x+2,y+4],[x+6,y+1],[x+9,y+4],[x+6,y+7]],p.gold);
    rect(g,x+5,y+3,2,2,p.flag);
  }else{
    rect(g,x+4,y+1,2,6,p.gold);
    rect(g,x+2,y+3,6,2,p.gold);
  }
}
function tower(g,x,y,w,h,p,faction){
  const left=x-Math.floor(w/2);
  stone(g,left,y-h,w,h,p);
  terrace(g,left,y-h,w,p);
  teeth(g,left,y-h,w,p,faction);
  rect(g,x-1,y-h+6,2,5,'#4e4e41');
  rect(g,x,y-h+7,1,3,p.gold);
  if(faction==='moro'){
    rect(g,left+1,y-h+14,w-3,2,p.roof);
    rect(g,left+1,y-h+14,w-3,1,p.tile);
  }
}

function fortress(g,key,p,faction){
  if(key==='wall'||key==='palisade'){
    if(key==='palisade'){
      for(let x=-28;x<28;x+=4){
        rect(g,x,-14,4,14,'#745743');
        rect(g,x+1,-16-(x%3),2,15,'#af8253');
        rect(g,x+1,-17-(x%3),2,2,'#be9c69');
      }
      rect(g,-29,-6,57,3,'#604835');
    }else{
      stone(g,-29,-16,58,16,p);
      terrace(g,-29,-16,58,p);
      teeth(g,-29,-16,58,p,faction);
      if(faction==='moro')rect(g,-28,-10,54,1,p.roof);
    }
    return;
  }
  if(key==='tower'){
    tower(g,0,0,19,32,p,faction);
    standard(g,-2,-42,p,faction);return;
  }
  if(key==='gate'){
    stone(g,-17,-22,35,22,p);
    terrace(g,-17,-22,35,p);
    teeth(g,-17,-22,35,p,faction);
    tower(g,-18,0,11,26,p,faction);
    tower(g,18,0,11,26,p,faction);
    door(g,0,0,16,17,p,faction);
    return;
  }
  stone(g,-18,-29,36,23,p);
  terrace(g,-18,-29,36,p);
  teeth(g,-18,-29,36,p,faction);
  tower(g,-17,-1,12,34,p,faction);
  tower(g,18,-2,13,35,p,faction);
  stone(g,-14,-20,28,20,p);
  terrace(g,-14,-20,28,p);
  door(g,0,0,14,16,p,faction);
  standard(g,3,-44,p,faction);
}

function courtyard(g,key,p){
  const wide=key==='hall'||key==='store'||key==='barracks'||key==='granary';
  const w=wide?36:29, x=-w/2;
  for(let slice=0;slice<2;slice++){
    const offset=slice*8;
    stone(g,x+offset,-26+offset,w-offset,16,p);
    terrace(g,x+offset,-26+offset,w-offset,p);
  }
  stone(g,x,-16,w,16,p);
  terrace(g,x,-16,w,p);
  rect(g,x+1,-11,w-3,2,p.roof);
  for(let i=0;i<w-3;i+=4)rect(g,x+1+i,-11,2,1,p.tile);
  door(g,1,0,9,12,p,'moro');
  rect(g,-10,-8,3,5,'#3f5149');rect(g,9,-8,3,5,'#3f5149');
  rect(g,-9,-7,1,2,'#d7ad64');rect(g,10,-7,1,2,'#d7ad64');
  if(key==='hall'||key==='barracks')standard(g,4,-35,p,'moro');
  if(key==='store'||key==='granary'){
    for(let i=0;i<3;i++){rect(g,-19+i*4,-4,4,5,'#8e653e');rect(g,-19+i*4,-5,4,2,p.gold);}
  }
}

const fortifications=new Set(['wall','gate','tower','palisade','keep','castle']);
const courtyardTypes=new Set(['house','hall','store','granary','barracks','smith','forge','bakery','kiln','saw','forest','fish','market','zoco']);
export function paintIberianBuilding(g,key,faction){
  const p=factionPalette(faction);
  if(fortifications.has(key)){fortress(g,key,p,faction);return true;}
  if(faction==='moro'&&courtyardTypes.has(key)){courtyard(g,key,p);return true;}
  if(key==='barracks'){
    stone(g,-19,-19,38,19,p);
    poly(g,[[-21,-19],[-6,-32],[9,-31],[21,-19]],p.roof);
    rect(g,-18,-22,36,2,p.tile);rect(g,-11,-27,24,1,p.tile);
    door(g,1,0,11,13,p,faction);
    standard(g,-11,-28,p,faction);return true;
  }
  return false;
}

export function paintBanner(g,faction){
  const p=factionPalette(faction);
  standard(g,0,-12,p,faction);
}

export function paintBattleUnit(g,unit,faction,time){
  const hostile=unit.side==='enemy', p=factionPalette(faction);
  const captain=unit.kind==='captain';
  const interval=unit.kind==='archer'?1.5:1.05;
  const elapsed=interval-unit.cooldown;
  const action=unit.cooldown>0&&elapsed>=-.08&&elapsed<.5?{type:'strike',progress:Math.max(0,elapsed*2)}:null;
  const role=unit.kind==='archer'?'archer':unit.kind==='scout'?'scout':'guard';
  const facing=unit.facing===-1?-1:1;
  g.save();
  const mark=hostile?'#a65040':'#42847f';
  rect(g,-8,1,16,2,mark);
  rect(g,-5,3,10,1,mark);
  g.scale(facing,1);
  paintPerson(g,{color:p.cloth,time,moving:unit.moving===true&&!action,role,action,variant:captain?1:0,faction});
  if(captain)standard(g,-12,-30,p,faction);
  g.restore();

  const health=Math.max(0,Math.min(1,unit.hp/unit.maxHp));
  if(health<1||captain){
    rect(g,-10,-38,20,3,'#172523');
    rect(g,-9,-37,Math.ceil(18*health),1,hostile?'#ec9a73':'#a9d8a6');
  }
}

export function paintBattleDamage(g,section,time){
  if(!section.maxHp||!Number.isFinite(section.hp)||section.hp>=section.maxHp)return;
  const ratio=Math.max(0,section.hp/section.maxHp);
  rect(g,-13,-45,26,4,'#26312c');
  rect(g,-12,-44,Math.ceil(24*ratio),2,ratio<.35?'#e7a073':'#d6bf7d');
  if(ratio<.65){
    rect(g,3,-14,2,4,'#494744');
    rect(g,1,-11,2,4,'#494744');
    rect(g,0,-8,2,3,'#494744');
    const smoke=(time/1400)%1;
    g.save();g.globalAlpha=.3*(1-smoke);
    rect(g,6+smoke*9,-26-smoke*16,3+smoke*5,3+smoke*4,'#c7b9a1');
    g.restore();
  }
}
