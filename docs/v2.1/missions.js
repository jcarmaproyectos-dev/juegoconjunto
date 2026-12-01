import {axial,center,id} from './world.js';

const start = center(id(19,19));
const hasBuilding = (world,key) => world.cells.some(cell => cell.structures?.some(site => site.key===key) || cell.build===key);
const gathered = (world,terrain) => world.cells.some(cell =>
  cell.terrain===terrain && cell.reserve < cell.initialReserve);

export const missions = [
  {id:'walk', title:'El primer paso',
    goal:'Explora los alrededores del campamento.',
    hint:'Camina con WASD o las flechas. En una pantalla táctil, arrastra desde el mapa.',
    check:world => Math.hypot(world.player.x-start.x,world.player.y-start.y)>=56},
  {id:'wood', title:'Leña de Bruma',
    goal:'Recoge madera en un bosque.',
    hint:'Hay un bosque al oeste del campamento. Acércate a un árbol y pulsa E, o haz clic derecho sobre él.',
    check:world => gathered(world,'bosque')},
  {id:'stone', title:'Cimientos',
    goal:'Recoge piedra en una sierra.',
    hint:'La sierra queda al este del campamento. Acércate a una roca y pulsa E o haz clic derecho.',
    check:world => gathered(world,'sierra')},
  {id:'house', title:'Un techo para la aldea',
    goal:'Construye una cabaña en tu territorio.',
    hint:'Pulsa B, elige Cabaña y selecciona Colocar. Haz clic en suelo libre dentro de tus tierras.',
    check:world => hasBuilding(world,'house')},
  {id:'farm', title:'La primera siembra',
    goal:'Construye una granja.',
    hint:'Selecciona Granja en Construir. Reserva víveres en el Inventario para alimentar a la aldea.',
    check:world => hasBuilding(world,'farm')},
  {id:'harvest', title:'Una aldea a salvo',
    goal:'Completa una jornada con una granja, víveres y sin perder habitantes.',
    hint:'Abre Reino y elige Avanzar jornada. Los habitantes producen y consumen víveres al cambiar de día.'},
  {id:'road', title:'Caminos de piedra',
    goal:'Construye una calzada en suelo propio.',
    hint:'Selecciona una parcela cercana de tu dominio y elige Construir calzada. Cuesta 2 piedras.',
    check:world => world.cells.some(cell => cell.owned && cell.road)},
  {id:'claim', title:'Más allá de la frontera',
    goal:'Incorpora un hexágono nuevo.',
    hint:'Abre el Atlas con M para reconocer tu frontera. Acércate a un terreno libre contiguo a tus tierras y elige Reclamar hexágono.',
    check:world => world.cells.some((cell,i) => {
      if (!cell.owned) return false;
      const {q,r}=axial(i);
      return Math.abs(q-19)>2 || Math.abs(r-19)>2;
    })},
  {id:'trade', title:'Mercaderes de Albar',
    goal:'Realiza una compra o una venta.',
    hint:'Abre Mercado, elige una mercancía y completa un intercambio. Los precios varían con las reservas de Albar.'},
  {id:'pact', title:'De aldeas a aliados',
    goal:'Firma un tratado con Albar.',
    hint:'Abre Reino y elige Firmar pacto con Albar. El tratado cuesta 8 oros y elimina el arancel de importación.',
    check:world => world.strategy?.relation==='aliado'}
];

function journal(world) {
  if (!world.tutorial || !Array.isArray(world.tutorial.completed)) {
    world.tutorial={completed:[], hidden:false};
  }
  return world.tutorial;
}
export function missionStatus(world) {
  const values=world.tutorial;
  const completed=new Set(Array.isArray(values?.completed) ? values.completed : []);
  const rows=missions.map(mission => ({...mission, done:completed.has(mission.id)}));
  return {rows, current:rows.find(row=>!row.done), count:rows.filter(row=>row.done).length, hidden:values?.hidden===true};
}
export function setMissionHints(world, enabled) {
  journal(world).hidden=!enabled;
}
export function captureMissionAction(world, action, key) {
  return {action, day:world.day, population:world.pop, gold:world.gold, stock:world.stock[key], key};
}
export function updateMissions(world, before) {
  const state=journal(world), status=missionStatus(world);
  const completed=new Set(status.rows.filter(row=>row.done).map(row=>row.id));

  if ((before?.action==='buy' || before?.action==='sell') &&
      world.gold!==before.gold && world.stock[before.key]!==before.stock) completed.add('trade');
  if (before && world.day>before.day && world.stock.food>0 && world.pop>=before.population &&
      hasBuilding(world,'farm')) completed.add('harvest');

  for (const mission of missions) {
    if (!completed.has(mission.id) && mission.check?.(world)) completed.add(mission.id);
  }
  const added=status.rows.filter(mission=>completed.has(mission.id) && !mission.done);
  state.completed=[...completed];
  return added;
}

// Movement updates run every frame; only evaluate the walking milestone there.
export function updateWalkingMission(world) {
  const state=journal(world);
  if (!missions[0].check(world) || state.completed.includes('walk')) return false;
  state.completed.push('walk');
  return true;
}
