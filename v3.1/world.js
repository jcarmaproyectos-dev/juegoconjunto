import {fortPlacement,siteDistance,conflictsWithSite} from './fortifications.js';
import {invalidateNavigation,doorGap} from './navigation.js';
import {transferItem} from './inventory.js';
import {HEX_SIZE,axialToWorld,worldToAxial,getHexDistance,getHexNeighbors} from './hex.js';
import {generateIberia, factionProfile} from './iberia.js';
import {forts, initWar, warAct, warStep, inBattle} from './war.js';
import {seasonFor} from './calendar.js';
import {strategyAct,strategyDay,marketPrice,soldiers,initStrategy} from './strategy.js';

export const names = {wood:'Madera', stone:'Piedra', food:'Víveres', ore:'Mineral', boards:'Tablones', coal:'Carbón', iron:'Hierro', tools:'Herramientas',grain:'Grano',flour:'Harina'};
export const prices = {wood:2, stone:3, food:2, ore:4, boards:5, coal:5, iron:12, tools:20,grain:2,flour:4};
export const buildings = {
  palisade:['Empalizada',{wood:3},'Frena el paso de tropas hasta que se abra una brecha.'],
  wall:['Muralla',{stone:4},'Muro de piedra que detiene el paso.'],
  gate:['Puerta',{wood:3,stone:2},'Abre o cierra un paso desde Parcela.'],
  tower:['Torre',{wood:3,stone:4},'Dispara contra atacantes cercanos.'],
  barracks:['Cuartel',{wood:5,stone:3},'Entrena arqueros y guardias.'],
  keep:['Fortaleza',{stone:9,boards:3},'Fortificación que resiste el ataque de tropas.'],
  hall:['Concejo', {boards:3, stone:4}, 'Recauda el tributo de las familias.'],
  house:['Cabaña',{wood:4,stone:2},'Añade dos plazas residenciales. La población crece si sobran víveres.'],
  farm:['Granja',{wood:4,stone:1},'Un trabajador cosecha entre 2 y 6 víveres por jornada según la estación.',{}, {food:4}],
  store:['Almacén',{wood:6,stone:3},'Amplía el almacén en 40 unidades.'],
  saw:['Aserradero',{wood:5,stone:2},'Convierte 2 maderas en 2 tablones.',{wood:2},{boards:2}],
  mine:['Mina',{wood:4,stone:3},'Extrae 2 minerales de una sierra.',{}, {ore:2},'sierra'],
  kiln:['Carbonera',{wood:4,stone:2},'Convierte 2 maderas en 1 carbón.',{wood:2},{coal:1}],
  forge:['Fundición',{stone:5,boards:2},'Funde 1 mineral y 1 carbón en hierro.',{ore:1,coal:1},{iron:1}],
  smith:['Herrería',{stone:4,boards:2},'Fabrica herramientas con hierro y madera.',{iron:1,wood:1},{tools:1}],
  forest:['Campamento forestal',{wood:3,stone:1},'Tala 2 maderas de un bosque.',{},{wood:2},'bosque'],
  quarry:['Cantera',{wood:4,stone:1},'Extrae 2 piedras de una sierra.',{},{stone:2},'sierra'],
  well:['Pozo',{wood:3,stone:4},'Permite beber agua en las parcelas contiguas.'],
  granary:['Granero',{boards:2,stone:2},'Amplía las reservas en 24 unidades.'],
  mill:['Molino',{wood:6,stone:3},'Muele 3 granos para obtener 2 harinas.',{grain:3},{flour:2}],
  bakery:['Panadería',{stone:4,boards:2},'Hornea 6 víveres con 2 harinas y 1 leña.',{flour:2,wood:1},{food:6}],
  field:['Trigal',{wood:2,stone:1},'Cosecha entre 1 y 5 unidades de grano según la estación.',{},{grain:3}],
  coalpit:['Mina de carbón',{wood:5,stone:2},'Extrae 2 carbones de una sierra.',{},{coal:2},'sierra'],
  fish:['Pesquería',{wood:4,stone:2},'Pesca 3 víveres en la ribera.',{},{food:3},'ribera']
};
export const size=40;
export const id=(x,y)=>y*size+x;
export const axial=i=>({q:i%size,r:Math.floor(i/size)});
export const center=i=>axialToWorld(i%size,Math.floor(i/size));
export const distance=(a,b)=>getHexDistance(axial(a),axial(b));
export function indexAt(x,y){
  const {q,r}=worldToAxial(x,y); return q>=0&&q<size&&r>=0&&r<size?id(q,r):-1;
}
const yields={pradera:'food',bosque:'wood',sierra:'stone',ribera:'food'};
export function create(seed,options={}){
  const mapType=options.mapType==='procedural'?'procedural':'peninsula';
  const cells=generateIberia(seed,mapType,size);
  const capital=Number.isInteger(options.capital)&&cells[options.capital]?.terrain!=='agua'&&cells[options.capital]
    ? options.capital : id(19,19);
  const profile=factionProfile(options.faction);
  const faction=options.faction==='moro'?'moro':'cristiano';
  const s={seed,mapType,capital,faction,cells,pos:capital,day:1,pop:6,gold:18,tax:1,wallet:16,npcGold:60,
    identity:{faction,color:profile.color},npc:Object.fromEntries(Object.keys(names).map(k=>[k,8])),
    stock:{wood:12,stone:10,food:18,ore:0,boards:2,coal:0,iron:0,tools:3,grain:0,flour:0,...Object.fromEntries(Object.entries(profile.bonus).map(([k,v])=>[k,(k==='stone'?10:18)+v]))}};
  initWar(s,{...options,faction,home:center(capital)});
  return upgrade(s);
}

function structures(c){
  return c.structures?.length?c.structures:c.build?[{key:c.build}]:[];
}
const count=(s,b)=>s.cells.reduce((n,c)=>n+structures(c).filter(site=>site.key===b).length,0);
export const capacity=s=>50+40*count(s,'store')+24*count(s,'granary');
export const housing=s=>(s.campHousing??6)+2*count(s,'house');
const total=obj=>Object.values(obj).reduce((a,b)=>a+b,0);
const canPay=(obj,bill)=>Object.entries(bill).every(([k,v])=>obj[k]>=v);
function change(obj,bill,sign){for(const [k,v] of Object.entries(bill))obj[k]+=sign*v;}
export function act(s,i,action,key,point){
  const c=s.cells[i];
  if(!Number.isInteger(i)||!c)return 'Fuera del mapa.';
  if(action==='withdraw'||action==='deposit')return transferItem(s,action,key,capacity(s));
  if(action==='eat'||action==='drink'||action==='rest')return sustain(s,action);
  const military=warAct(s,i,action,key,point);
  if(military!==null)return military;
  const strategic=strategyAct(s,i,action,key);
  if(strategic!=null)return strategic;
  if(action==='trade'){
    const price=prices[key]; if(!price)return 'Mercancía desconocida.';
    return 'Selecciona comprar o vender.';
  }
  if(action==='buy'||action==='sell'){
    if(!Object.hasOwn(prices,key))return 'Mercancía desconocida.';
    const buy=action==='buy', price=marketPrice(s,key,buy);
    if(buy&&(s.gold<price||!s.npc[key]||total(s.stock)>=capacity(s)))return 'Compra imposible por saldo, existencias o espacio.';
    if(!buy&&(!s.stock[key]||s.npcGold<price))return 'Venta imposible por saldo o existencias.';
    const sign=buy?1:-1;
    s.gold-=sign*price;s.npcGold+=sign*price;s.stock[key]+=sign;s.npc[key]-=sign;
    return 'Intercambio completado.';
  }
  if(distance(s.pos,i)>1)return 'Acércate con las flechas o selecciona una parcela contigua.';
  if(c.terrain==='agua'||i===id(32,19))return 'Esta parcela es inaccesible.';
  if(action==='move'){s.pos=i;Object.assign(s.player,center(i));return 'Explorador en posición.';}
  if(action==='claim'){
    if(c.boss||c.occupation)return 'La fortaleza debe integrarse mediante ocupación.';
    if(c.owned||!s.cells.some((p,j)=>p.owned&&distance(i,j)===1))return 'Escoge tierra libre junto a tu frontera.';
    const cost=4+distance(i,s.capital);
    if(s.gold<cost)return 'Falta oro para ampliar el territorio.';
    s.gold-=cost;c.owned=true;return 'Parcela incorporada.';
  }
  if(action==='gather'){
    if(!c.reserve)return 'Yacimiento agotado.';
    if(point&&(!Number.isFinite(point.x)||!Number.isFinite(point.y)||indexAt(point.x,point.y)!==i))return 'Objetivo inválido.';
    const node=point&&nodesFor(s,i).filter(n=>n.remaining>0).sort((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)-Math.hypot(b.x-point.x,b.y-point.y))[0];
    if(point&&(!node||Math.hypot(node.x-s.player.x,node.y-s.player.y)>84||Math.hypot(node.x-point.x,node.y-point.y)>55))return 'Acércate al recurso.';
    if(s.player.stamina<3)return 'Descansa antes de recolectar.';
    const n=Math.min(3,node?node.remaining:c.reserve,capacity(s)-total(s.stock));
    if(n<=0)return 'Almacén lleno.';
    const resource=node?.resource??yields[c.terrain];s.stock[resource]+=n;c.reserve-=n;s.player.stamina-=3;
    if(node){
      c.harvest??=[0,0,0,0];c.harvest[node.index]+=n;
      if(node.remaining<=n)invalidateNavigation(s);
    }
    return '+'+n+' · '+names[resource];
  }
  const b=buildings[key];
  if(action!=='build'||!Object.hasOwn(buildings,key))return 'Acción desconocida.';
  point??=center(i);
  const error=placementError(s,i,key,point);
  if(error)return error;
  change(s.stock,b[1],-1);
  const site={key,x:point.x,y:point.y,faction:s.faction,rotation:Math.round(point.rotation||0)%360};
  const anchor=fortPlacement(i,key,point,size);
  if(anchor)Object.assign(site,anchor);
  if(Object.hasOwn(forts,key))Object.assign(site,{hp:forts[key],maxHp:forts[key]});
  const previous=key==='gate'&&anchor&&near(s,i).flatMap(cell=>(cell.structures||[])
    .filter(t=>t.edgeId===anchor.edgeId).map(t=>({cell,t})))[0];
  if(previous){
    previous.cell.structures[previous.cell.structures.indexOf(previous.t)]=site;
    previous.cell.build=previous.cell.structures[0].key;
  }else{
    (c.structures??=[]).push(site);
    c.build??=key;
  }
  invalidateNavigation(s);
  return b[0]+' en servicio.';
}
function planProduction(s){
  const military=Math.max(0,soldiers(s));
  const civilian=Math.max(0,s.pop-military);
  const season=seasonFor(s.day),limit=capacity(s);
  const stock={...s.stock},reserves=new Map(),jobs=[];
  let used=total(stock),working=0;
  s.cells.forEach((cell,cellIndex)=>{
    if(!cell.owned||cell.terrain==='agua')return;
    structures(cell).forEach((site,structureIndex)=>{
      const recipe=buildings[site.key];
      if(!recipe?.[4])return;
      const location=Number.isFinite(site.x)?site:center(cellIndex);
      const job={cellIndex,structureIndex,key:site.key,x:location.x,y:location.y,assigned:false,active:false};
      jobs.push(job);
      if(working>=civilian)return;
      const inputs=recipe[3];
      const output=site.key==='farm'?{food:season.farm}:site.key==='field'?{grain:season.field}:recipe[4];
      const yieldSize=total(output),nextUsed=used-total(inputs)+yieldSize;
      const reserve=reserves.get(cellIndex)??cell.reserve;
      if(!canPay(stock,inputs)||nextUsed>limit||(recipe[5]&&reserve<yieldSize))return;
      change(stock,inputs,-1);
      change(stock,output,1);
      used=nextUsed;
      if(recipe[5])reserves.set(cellIndex,reserve-yieldSize);
      job.assigned=true;
      job.active=true;
      working++;
    });
  });
  // A blocked workplace can retain a worker when all runnable workplaces are staffed.
  let occupied=working;
  for(const job of jobs){
    if(occupied>=civilian)break;
    if(!job.assigned){job.assigned=true;occupied++;}
  }
  return {summary:{civilian,military,available:civilian-occupied,occupied,vacant:jobs.length-occupied,jobs},stock,reserves,working};
}

export function workforce(s){return planProduction(s).summary;}

function finishDay(s){
  const {stock,reserves,working}=planProduction(s);
  Object.assign(s.stock,stock);
  for(const [cellIndex,reserve] of reserves)s.cells[cellIndex].reserve=reserve;
  if(reserves.size)invalidateNavigation(s);
  const hungry=s.stock.food<s.pop;s.stock.food=Math.max(0,s.stock.food-s.pop);
  if(hungry)s.pop=Math.max(1,s.pop-1);
  else if(s.stock.food>=4&&s.pop<housing(s))s.pop++;
  if(count(s,'hall')){const tax=Math.min(s.wallet,s.pop*s.tax);s.gold+=tax;s.wallet-=tax;}
  if(s.day%2===0&&s.npc.food<20)s.npc.food+=2;
  strategyDay(s);
  s.player.hunger=Math.max(0,s.player.hunger-7);
  s.player.thirst=Math.max(0,s.player.thirst-9);
  s.player.stamina=Math.min(100,s.player.stamina+18);
  if(!s.player.hunger||!s.player.thirst)s.player.health=Math.max(0,s.player.health-10);
  if(!s.player.health){
    s.pos=s.capital;Object.assign(s.player,center(s.pos),{health:60,hunger:45,thirst:45});
    s.stock.food=Math.floor(s.stock.food*.8);
  }
  s.day++;
  const next = seasonFor(s.day);
  const transition = next.day===1 ? ' Comienza '+next.name.toLowerCase()+'. Granja: '+next.farm+' víveres por jornada.' : '';
  return (hungry?'Escasez de víveres. ':'')+working+' trabajadores produjeron esta jornada.'+transition;
}

// Bound work per tick and advance through the economy and siege in chronological order.
export function tick(s,seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return;
  let left=Math.min(5,seconds);
  const w=s.war;
  while(left>1e-8){
    const step=Math.min(left,.2,w.duration-w.clock);
    if(step>0){w.clock+=step;left-=step;warStep(s,step);}
    if(w.clock>=w.duration-1e-8){w.clock=0;finishDay(s);warStep(s,0);}
  }
}
export function advance(s){
  if(inBattle(s))return 'Resuelve el asedio antes de avanzar manualmente.';
  if(s.war.phase==='PREPARATION')return 'La compañía rival está en camino.';
  if(s.war.phase==='NOT_STARTED'){
    s.war.clock=s.war.duration*2/3;
    warStep(s,0);
  }
  s.war.clock=0;
  const text=finishDay(s);
  warStep(s,0);
  return text;
}

export function upgrade(s){
  for(const k of Object.keys(names)){s.stock[k]??=0;s.npc[k]??=0;}
  if(!s.player)s.player={...center(s.pos),health:100,hunger:90,thirst:85,stamina:100,facing:1};
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i];
    if(!c.structures)c.structures=c.build?[{key:c.build,...center(i),rotation:0}]:[];
    c.initialReserve??=c.reserve;
  }
  initStrategy(s);
  s.capital??=id(19,19);
  s.campHousing??=s.version===2?2:6;
  s.identity??={};
  s.identity.faction??=s.faction==='moro'?'moro':'cristiano';
  initWar(s,{faction:s.identity.faction,tutorial:false,home:center(s.capital)});
  s.version=3;return s;
}
export function nodesFor(s,i){
  const c=s.cells[i],resource=yields[c?.terrain];
  if(!resource)return [];
  const p=center(i),angle=((s.seed%331+i*17)%360)*Math.PI/180;
  const count=4,unit=Math.ceil(c.initialReserve/count);
  let available=c.reserve;
  return Array.from({length:count},(_,index)=>{
    const a=angle+index*Math.PI/2, radius=40+((s.seed+i+index*7)%34);
    const initial=Math.max(0,Math.min(unit,c.initialReserve-index*unit));
    const remaining=Math.max(0,Math.min(available,initial-(c.harvest?.[index]||0)));
    available-=remaining;
    return {x:p.x+Math.cos(a)*radius,y:p.y+Math.sin(a)*radius,index,resource,remaining};
  });
}
export function placementError(s,i,key,point){
  const c=s.cells[i];
  if(!Object.hasOwn(buildings,key)||!c||!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return 'Emplazamiento inválido.';
  const anchor=fortPlacement(i,key,point,size);
  if(indexAt(point.x,point.y)!==i&&(!anchor||siteDistance(anchor,point.x,point.y)>.001))return 'Emplazamiento inválido.';
  if(distance(s.pos,i)>1)return 'Acércate a la parcela.';
  const recipe=buildings[key];
  if(!c.owned||(recipe[5]&&c.terrain!==recipe[5])||c.terrain==='agua')return 'Elige una parcela propia con terreno compatible.';
  if(!canPay(s.stock,recipe[1]))return 'Faltan materiales.';
  if(!anchor)for(const dx of [-16,16])for(const dy of [-12,12]){
    const neighbour=s.cells[indexAt(point.x+dx,point.y+dy)];
    if(!neighbour?.owned||neighbour.terrain==='agua')return 'La huella sale de tus tierras.';
  }
  const footprint=anchor||point;
  if(s.war.units.some(unit=>unit.hp>0&&(anchor?.segment
    ? siteDistance(anchor,unit.x,unit.y)<11
    : Math.abs(unit.x-footprint.x)<22&&Math.abs(unit.y-footprint.y)<17)))return 'Hay una unidad en la zona de obra.';
  for(const cell of near(s,i)){
    if(key==='gate'&&anchor&&!cell.owned&&structures(cell).some(t=>t.edgeId===anchor.edgeId))return 'Este tramo pertenece a otro reino.';
    if(structures(cell).some(t=>conflictsWithSite(t,anchor||point,key)))return 'El espacio está ocupado.';
  }
  return null;
}
function near(s,i){
  const p=axial(i);
  return [p,...getHexNeighbors(p.q,p.r)].filter(h=>h.q>=0&&h.r>=0&&h.q<size&&h.r<size).map(h=>s.cells[id(h.q,h.r)]);
}
export function move(s,dx,dy,seconds,sprint=false){
  if(![dx,dy,seconds].every(Number.isFinite)||seconds<=0)return 'Movimiento inválido.';
  const p=s.player,mag=Math.hypot(dx,dy);if(!mag)return '';
  const fast=sprint&&p.stamina>=1&&p.thirst>0;
  const dt=Math.min(seconds,.25), speed=fast?208:120;
  const length=speed*dt,steps=Math.ceil(length/6);
  for(let step=0;step<steps;step++){
    const x=p.x+dx/mag*length/steps,y=p.y+dy/mag*length/steps,i=indexAt(x,y);
    if(i<0||s.cells[i].terrain==='agua')return 'Paso bloqueado.';
    for(const c of near(s,i)){
      if(structures(c).some(site=>{
        if(site.hp===0||(site.key==='gate'&&site.open&&doorGap(site,x,y,4)))return false;
        const hits=site.segment?siteDistance(site,x,y)<10:Math.abs(site.x-x)<14&&Math.abs(site.y-y)<10;
        return hits&&siteDistance(site,x,y)<=siteDistance(site,p.x,p.y);
      }))return 'Paso bloqueado.';
    }
    Object.assign(p,{x,y,facing:dx?Math.sign(dx):p.facing});s.pos=i;
    p.stamina=Math.max(0,Math.min(100,p.stamina+(fast?-5:1)*dt/steps));
    p.thirst=Math.max(0,p.thirst-.06*dt/steps);
  }
  return '';
}
function sustain(s,kind){
  const p=s.player;
  if(kind==='eat'){
    if(!s.stock.food||p.hunger>=100)return 'Sin hambre o sin víveres.';
    s.stock.food--;p.hunger=Math.min(100,p.hunger+22);return 'Has comido.';
  }
  if(kind==='drink'){
    if(!near(s,s.pos).some(c=>c.terrain==='ribera'||c.terrain==='agua'||structures(c).some(site=>site.key==='well')))return 'Busca una ribera o un pozo.';
    p.thirst=100;return 'Has bebido agua.';
  }
  if(inBattle(s))return 'Busca refugio cuando termine el asedio.';
  const now=s.day*s.war.duration+s.war.clock;
  if((p.restAt??0)>now||p.stamina>=100)return 'Todavía no necesitas descansar.';
  p.restAt=now+20;p.stamina=Math.min(100,p.stamina+36);return 'Has descansado.';
}
