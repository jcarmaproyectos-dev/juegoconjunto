import {HEX_SIZE,getConnectedTerritory} from './hex.js';
import {findRoute, navigationStamp, nearestWalkable} from './navigation.js';
import {axial, center, distance, id, indexAt, size} from './world.js';

const albar = () => id(32, 19);
const originCell = state => state.capital ?? id(19, 19);
const navigation = {side:'civilian', radius:5};
const dayBudget = 2 * Math.sqrt(3) * HEX_SIZE;
const ports = new WeakMap();
const routes = new WeakMap();

function landAt(state, q, r) {
  return q >= 0 && q < size && r >= 0 && r < size && state.cells[id(q,r)].terrain !== 'agua';
}

// Albar maintains an inland trading post if its castle is across open water.
export function caravanDestination(state) {
  if (Number.isInteger(state.strategy?.caravan?.destination)) return state.strategy.caravan.destination;
  const home = originCell(state);
  const recent = ports.get(state);
  if (recent?.home === home) return recent.port;
  const land = getConnectedTerritory(axial(home), ({q,r})=>landAt(state,q,r))
    .map(({q,r})=>id(q,r));
  let port = albar();
  if (!land.includes(albar()) || albar() === home) {
    const frontier = land.filter(cellIndex=>cellIndex !== home && !state.cells[cellIndex].owned);
    const candidates = frontier.length ? frontier : land.filter(cellIndex=>cellIndex !== home);
    candidates.sort((a,b)=>distance(a,albar())-distance(b,albar())||a-b);
    port = candidates[0] ?? null;
  }
  ports.set(state,{home,port});
  return port;
}

function positionOf(state, cargo) {
  if (Number.isFinite(cargo.position?.x) && Number.isFinite(cargo.position?.y)) return cargo.position;
  // Old saves may have stopped on a water tile. Resume at their last dry waypoint.
  if (Array.isArray(cargo.route) && Number.isSafeInteger(cargo.step)) {
    for(let i=Math.min(cargo.step,cargo.route.length-1);i>=0;i--){
      const cellIndex=cargo.route[i];
      if(state.cells[cellIndex] && state.cells[cellIndex].terrain!=='agua')return center(cellIndex);
    }
  }
  return center(originCell(state));
}

function clockFraction(state) {
  const {clock,duration}=state.war??{};
  return duration>0 ? Math.min(1,Math.max(0,clock/duration)) : 0;
}

function firstDayOffset(state, cargo) {
  return cargo.departedDay===state.day ? cargo.departedAt : 0;
}

// Measure travel by effort rather than coordinates. A calzada covers more
// ground in the same day. Sample the physical polyline to account for bends.
function measure(state, points) {
  const legs=[];
  let effort=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    const slices=Math.ceil(length/32);
    let from=a;
    for(let j=1;j<=slices;j++){
      const to={x:a.x+(b.x-a.x)*j/slices,y:a.y+(b.y-a.y)*j/slices};
      const cell=state.cells[indexAt((from.x+to.x)/2,(from.y+to.y)/2)];
      const cost=length/slices*(cell?.road ? 2/3 : cell?.terrain==='sierra' ? 1.5 : 1);
      effort+=cost;
      legs.push({from,to,cost,end:effort});
      from=to;
    }
  }
  return {legs,effort};
}

function sample(route, effort) {
  if (!route.legs.length) return {...route.start,facing:1,moving:false};
  const leg=route.legs.find(segment=>segment.end>=effort)??route.legs.at(-1);
  const fraction=Math.min(1,Math.max(0,1-(leg.end-effort)/leg.cost));
  return {
    x:leg.from.x+(leg.to.x-leg.from.x)*fraction,
    y:leg.from.y+(leg.to.y-leg.from.y)*fraction,
    facing:leg.to.x<leg.from.x?-1:1,
    moving:effort<route.effort,
  };
}

function resolveRoute(state,cargo) {
  const destination=cargo.destination??caravanDestination(state);
  const position=positionOf(state,cargo);
  let cached=routes.get(state);
  const anchorKey=cargo.key+':'+destination+':'+position.x+':'+position.y;
  const stamp=navigationStamp(state);
  if(cached?.anchorKey===anchorKey && stamp===cached.stamp){
    return cached.route;
  }
  const start=nearestWalkable(state,position,navigation);
  const goal=destination===null ? null : nearestWalkable(state,center(destination),navigation);
  const path=start && goal ? findRoute(state,start,goal,navigation) : null;
  const route=path?.reached ? {start,...measure(state,[start,...path.points])} : null;
  routes.set(state,{anchorKey,stamp,route});
  return route;
}

export function prepareCaravan(state,key,payment){
  const destination=caravanDestination(state);
  if(destination===null)return null;
  const cargo={key,payment,destination,position:center(originCell(state)),departedDay:state.day,departedAt:clockFraction(state)};
  const route=resolveRoute(state,cargo);
  return route?.effort>0 ? cargo : null;
}

export function caravanPosition(state) {
  const cargo=state.strategy?.caravan;
  if(!cargo)return null;
  const route=resolveRoute(state,cargo);
  if(!route){
    const p=nearestWalkable(state,positionOf(state,cargo),navigation);
    return p ? {...p,facing:1,moving:false} : null;
  }
  return sample(route,dayBudget*Math.max(0,clockFraction(state)-firstDayOffset(state,cargo)));
}

export function caravanStatus(state){
  const cargo=state.strategy?.caravan;
  if(!cargo)return '';
  const route=resolveRoute(state,cargo);
  if(!route)return 'Caravana detenida · abre un paso terrestre';
  const position=caravanPosition(state);
  const distanceLeft=Math.max(0,route.effort-dayBudget*Math.max(0,clockFraction(state)-firstDayOffset(state,cargo)));
  const destination=caravanDestination(state)===albar()?'Albar':'Puesto de Albar';
  if(!position?.moving)return 'Caravana en '+destination+' · aguarda el cierre de jornada';
  return 'Caravana a '+destination+' · '+Math.ceil(distanceLeft/dayBudget)+' jornadas';
}

export function travelCaravanDay(state,cargo) {
  if(!Number.isInteger(cargo.destination))cargo.destination=caravanDestination(state);
  const route=resolveRoute(state,cargo);
  if(!route)return false;
  const budget=dayBudget*(1-firstDayOffset(state,cargo));
  if(budget>=route.effort-1e-8)return true;
  const {x,y}=sample(route,budget);
  cargo.position={x,y};
  delete cargo.route;
  delete cargo.step;
  return false;
}
