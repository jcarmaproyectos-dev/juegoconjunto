import {names,prices,buildings,create,act,advance,capacity,housing,distance,id,size} from './world.mjs';
import {draw} from './map.mjs';
const $=id=>document.getElementById(id),storage='kingdoms-of-ash-v1';
let state;
try { const data=JSON.parse(localStorage.getItem(storage)); if(data?.cells?.length===size*size&&data.stock&&data.npc)state=data; } catch {}
state??=create(crypto.getRandomValues(new Uint32Array(1))[0]);
let selected=state.pos,tab='land',blueprint='house',ware='wood',zoom=1.4,pick;
const canvas=$('map'), cost=b=>Object.entries(b).map(([k,v])=>v+' '+names[k]).join(' · ');
function save(){
  try{localStorage.setItem(storage,JSON.stringify(state));$('save').textContent='Partida guardada en este navegador';}
  catch{$('save').textContent='Almacenamiento local indisponible';}
}
function map(){pick=draw(canvas,state,selected,zoom);}
function finish(msg){$('notice').textContent=msg;save();render();}
function render(){
  const c=state.cells[selected],used=Object.values(state.stock).reduce((a,b)=>a+b,0);
  $('stats').innerHTML=[[state.day,'Jornada'],[state.pop+' / '+housing(state),'Habitantes'],[state.gold,'Oro'],[used+' / '+capacity(state),'Almacén']].map(([v,k])=>'<div><strong>'+v+'</strong><span>'+k+'</span></div>').join('');
  $('stock').innerHTML=Object.keys(names).map(k=>'<span>'+names[k]+'<b>'+state.stock[k]+'</b></span>').join('');
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  const panel=$('panel');panel.replaceChildren();
  function add(tag,text){const el=document.createElement(tag);el.textContent=text;panel.append(el);return el;}
  function button(text,fn){add('button',text).onclick=fn;}
  function select(options,value,onChange,label){const el=add('select','');el.setAttribute('aria-label',label);for(const [k,v] of options)el.add(new Option(v,k));el.value=value;el.onchange=()=>onChange(el.value);}
  if(tab==='land'){
    add('small','PARCELA '+(selected%size+1)+' / '+(Math.floor(selected/size)+1));add('h3',c.terrain[0].toUpperCase()+c.terrain.slice(1));
    add('p',(c.owned?'Territorio propio':selected===id(32,19)?'Reino de Albar':'Tierras libres')+(c.build?' · '+buildings[c.build][0]:'')+(c.terrain==='agua'?'':' · Reserva '+c.reserve));
    button('Caminar aquí',()=>finish(act(state,selected,'move')));
    button('Recolectar',()=>finish(act(state,selected,'gather')));
    if(!c.owned)button('Anexionar · '+(4+distance(selected,id(19,19)))+' oro',()=>finish(act(state,selected,'claim')));
    if(c.build==='hall'){add('p','Tributo por habitante y jornada');select([[0,'Exento'],[1,'1 oro'],[2,'2 oros']],state.tax,v=>{state.tax=Number(v);finish('Tributo actualizado.');},'Impuesto');}
  }else if(tab==='build'){
    select(Object.entries(buildings).map(([k,b])=>[k,b[0]]),blueprint,v=>{blueprint=v;render();},'Edificio');
    const b=buildings[blueprint];add('p',b[2]);add('p',cost(b[1]));add('p','Parcela seleccionada · '+c.terrain);
    button('Construir '+b[0].toLowerCase(),()=>finish(act(state,selected,'build',blueprint)));
  }else{
    add('h3','Reino de Albar');add('p','Mercado del reino vecino · '+state.npcGold+' de oro');
    select(Object.entries(names),ware,v=>{ware=v;render();},'Mercancía');
    add('p','Existencias de Albar · '+state.npc[ware]);
    button('Comprar 1 · '+(prices[ware]+1)+' oro',()=>finish(act(state,selected,'buy',ware)));
    button('Vender 1 · '+prices[ware]+' oro',()=>finish(act(state,selected,'sell',ware)));
  }
  map();
}
canvas.onclick=e=>{const i=pick(e);if(i!==null){selected=i;render();canvas.focus();}};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();});
$('next').onclick=()=>finish(advance(state));
$('plus').onclick=()=>{zoom=Math.min(2.6,zoom+.3);map();};
$('minus').onclick=()=>{zoom=Math.max(.65,zoom-.3);map();};
window.addEventListener('keydown',e=>{
  if(e.target.tagName==='SELECT'||e.ctrlKey||e.altKey||e.metaKey)return;
  const d={ArrowUp:-size,w:-size,ArrowDown:size,s:size,ArrowLeft:-1,a:-1,ArrowRight:1,d:1}[e.key];
  if(d){e.preventDefault();const msg=act(state,state.pos+d,'move');selected=state.pos;finish(msg);}
});
new ResizeObserver(map).observe(canvas);save();render();
