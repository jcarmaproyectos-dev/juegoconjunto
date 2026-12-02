// Strategic rules are shared by the local simulation and the authoritative world.
import {size,id,distance,prices} from './world.js';

const provinces=['Páramos','Marcas','Valles','Puertos','Altos'];
const districts=['de Ceniza','de Cal','de Bruma','del Fresno','de Sal'];
const capital=s=>s.capital??id(19,19);
export function initStrategy(s){
  if(s.strategy)return s.strategy;
  s.strategy={soldiers:0,relation:'neutral'};
  const fort=s.cells[id(15,19)];
  if(!fort.owned&&!fort.build){
    fort.boss=true;
    fort.terrain='pradera';
  }
  return s.strategy;
}
export function soldiers(s){return Math.min(s.pop-1,s.strategy?.soldiers||0);}
export function realmInfo(s,i){
  const c=s.cells[i],q=i%size,r=Math.floor(i/size);
  const control=c.owned?Math.max(5,100-distance(capital(s),i)*5+(c.road?15:0)):0;
  return {province:provinces[Math.floor(q/8)%5]+' '+districts[Math.floor(r/8)%5],control:Math.min(100,control),relation:s.strategy?.relation||'neutral',soldiers:soldiers(s),occupation:c.occupation||0,cargo:s.strategy?.caravan ? 'Caravana a Albar · '+s.strategy.caravan.step+'/'+(s.strategy.caravan.route.length-1)+' hexágonos' : ''};
}
// Scarcity increases the bid and ask together. Albar charges neutral partners a customs duty.
export function marketPrice(s,key,buy){
  const value=prices[key];
  const supply=s.npc[key]+(buy?0:1);
  const scarcity=Math.max(-0.5,Math.min(1,(8-supply)/12));
  const bid=Math.max(1,Math.round(value*(1+scarcity)));
  return bid+(buy&&s.strategy?.relation!=='aliado'?1:0);
}
// Dijkstra across the six axial neighbors. Rivers are crossed by ferry.
function caravanRoute(s,start,goal){
  const frontier=[[0,start]],previous=new Map(),best=new Map([[start,0]]);
  while(frontier.length){
    frontier.sort((a,b)=>b[0]-a[0]);
    const [cost,i]=frontier.pop();
    if(i===goal){
      const route=[goal];
      while(route[0]!==start)route.unshift(previous.get(route[0]));
      return route;
    }
    if(cost>best.get(i))continue;
    for(const [dq,dr] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]){
      const q=i%size+dq,r=Math.floor(i/size)+dr;
      if(q<0||q>=size||r<0||r>=size)continue;
      const j=id(q,r),c=s.cells[j],next=cost+(c.road?1:c.terrain==='agua'?6:c.terrain==='sierra'?4:2);
      if(next>=(best.get(j)??Infinity))continue;
      best.set(j,next);previous.set(j,i);frontier.push([next,j]);
    }
  }
  return [];
}
export function strategyAct(s,i,action,key){
  if(!['road','pact','levy','demobilize','siege','dispatch'].includes(action))return null;
  const c=s.cells[i],government=initStrategy(s);
  if(action==='dispatch'){
    if(!Object.hasOwn(prices,key))return 'Mercancía desconocida.';
    if(government.caravan)return 'La carreta ya está en ruta.';
    const payment=3*marketPrice(s,key,false);
    if(s.stock[key]<3||s.npcGold<payment)return 'Se necesitan 3 unidades disponibles y fondos en Albar.';
    const route=caravanRoute(s,capital(s),id(32,19));
    if(route.length<2)return 'No hay conexión con Albar.';
    s.stock[key]-=3;s.npcGold-=payment;
    government.caravan={key,payment,route,step:0};
    return 'Caravana en marcha. Cobrarás contra entrega.';
  }
  if(action==='pact'){
    if(government.relation==='aliado')return 'Ya hay un tratado con Albar.';
    if(s.gold<8)return 'La embajada necesita 8 oros.';
    s.gold-=8;s.npcGold+=8;government.relation='aliado';
    return 'Tratado firmado. Albar elimina el arancel de importación.';
  }
  if(action==='levy'){
    if(soldiers(s)>=s.pop-1)return 'Debe quedar al menos un trabajador civil.';
    if(s.stock.tools<1||s.stock.food<2)return 'La leva necesita 1 herramienta y 2 víveres.';
    s.stock.tools--;s.stock.food-=2;government.soldiers=soldiers(s)+1;
    return 'Un trabajador se incorpora a la milicia.';
  }
  if(action==='demobilize'){
    if(!soldiers(s))return 'La milicia está vacía.';
    government.soldiers=soldiers(s)-1;return 'Un miliciano vuelve al trabajo civil.';
  }
  if(!c||distance(s.pos,i)>1)return 'Acércate al hexágono seleccionado.';
  if(action==='road'){
    if(!c.owned||c.road)return 'El camino requiere territorio propio sin carretera.';
    if(s.stock.stone<2)return 'La calzada cuesta 2 piedras.';
    s.stock.stone-=2;c.road=true;return 'Calzada terminada. Aumenta la proximidad administrativa.';
  }
  if(!c.boss||c.occupation)return 'Selecciona la fortaleza libre de la Corona Gris.';
  if(soldiers(s)<2||s.stock.food<4)return 'El asedio requiere 2 milicianos y 4 víveres.';
  if(!s.cells.some((p,j)=>p.owned&&distance(i,j)===1))return 'Expande tu frontera hasta la fortaleza.';
  s.stock.food-=4;s.pop--;government.soldiers=Math.max(0,government.soldiers-1);
  c.occupation=2;
  return 'La Corona Gris capitula. Un miliciano ha caído; la integración requiere dos jornadas.';
}
export function strategyDay(s){
  const government=initStrategy(s);
  government.soldiers=soldiers(s);
  const cargo=government.caravan;
  if(cargo){
    const cell=s.cells[cargo.route[cargo.step]];
    cargo.step=Math.min(cargo.route.length-1,cargo.step+(cell.road?3:cell.terrain==='agua'?1:2));
    if(cargo.step===cargo.route.length-1){
      s.npc[cargo.key]+=3;s.gold+=cargo.payment;delete government.caravan;
    }
  }
  for(const c of s.cells){
    if(!c.occupation)continue;
    if(!--c.occupation){c.boss=false;c.owned=true;}
  }
}
