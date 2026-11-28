import {size,id} from './world.mjs';
const colors={pradera:'#98a963',bosque:'#748f51',sierra:'#949578',agua:'#4f9294',ribera:'#c3b783'};
const tile=28;
export function draw(canvas,s,selected,zoom){
  canvas.width=Math.round(canvas.clientWidth/zoom);canvas.height=Math.round(canvas.clientHeight/zoom);
  const g=canvas.getContext('2d'),px=s.pos%size,py=Math.floor(s.pos/size);
  const left=Math.round(canvas.width/2-(px+.5)*tile),top=Math.round(canvas.height/2-(py+.5)*tile);
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  const poly=(points,color)=>{g.fillStyle=color;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()};
  g.fillStyle='#34473c';g.fillRect(0,0,canvas.width,canvas.height);
  const trees=[];
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i],x=left+(i%size)*tile,y=top+Math.floor(i/size)*tile;
    if(x< -tile||x>canvas.width||y< -tile||y>canvas.height)continue;
    rect(x,y,tile,tile,colors[c.terrain]);
    for(let j=0;j<11;j++){const n=Math.imul(i+1+s.seed+j*31,2654435761)>>>0;rect(x+n%26,y+(n>>>8)%27,c.terrain==='agua'?5:2,1,j%3?'#ffffff24':'#243d3026');}
    if(c.owned){g.strokeStyle='#e8d49d65';g.strokeRect(x+.5,y+.5,27,27);}
    trees.push([i,c,x,y]);
  }
  for(const [i,c,x,y] of trees){
    if(c.build||i===id(32,19)){
      const color=i===id(32,19)?'#7f4863':c.build==='farm'?'#bd9b42':'#9c5440';
      rect(x+5,y+15,18,9,'#cfba86');poly([[x+2,y+16],[x+12,y+5],[x+24,y+15]],color);rect(x+13,y+18,4,6,'#4c4538');
    }else if(c.terrain==='bosque'&&c.reserve){for(let j=0;j<3;j++){
      const a=x+(j*9+i%4),b=y+8+(j*7+i%6)%13;rect(a+3,b+2,2,6,'#594d32');
      poly([[a-2,b+4],[a+4,b-8],[a+10,b+4]],'#355b40');poly([[a,b],[a+4,b-8],[a+7,b]],'#598052');
    }}else if(c.terrain==='sierra'){poly([[x,y+23],[x+13,y+3],[x+28,y+23]],'#646e60');poly([[x+13,y+3],[x+19,y+12],[x+14,y+10],[x+10,y+13]],'#d6d6bd');}
    if(i===s.pos){rect(x+11,y+8,6,6,'#e6c596');rect(x+10,y+6,8,3,'#46392c');rect(x+10,y+14,8,8,'#a54831');rect(x+10,y+22,3,3,'#3c3931');rect(x+16,y+22,3,3,'#3c3931');poly([[x+14,y],[x+17,y+3],[x+14,y+6],[x+11,y+3]],'#ffdc62');}
    if(i===selected){g.strokeStyle='#fff1a5';g.lineWidth=2;g.strokeRect(x+1,y+1,26,26);}
  }
  return (event)=>{const r=canvas.getBoundingClientRect(),x=Math.floor(((event.clientX-r.left)*canvas.width/r.width-left)/tile),y=Math.floor(((event.clientY-r.top)*canvas.height/r.height-top)/tile);return x>=0&&x<size&&y>=0&&y<size?id(x,y):null;};
}
