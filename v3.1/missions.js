import {axial,buildings,center,distance,id,names} from './world.js';
import {soldiers} from './strategy.js';

const seat = id(19,19);
const fortress = id(15,19);
const start = center(seat);
const integrated = world => world.cells[fortress].owned;
const occupied = world => world.cells[fortress].occupation > 0;
const frontier = world => integrated(world) || world.cells.some((cell,i) => cell.owned && distance(i,fortress)===1);
const dawn = (world,before) => before && world.day>before.day;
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
    hint:'Los habitantes producen y consumen víveres al amanecer. En Reino puedes acelerar el calendario.',
    check:(world,before) => dawn(world,before) && world.stock.food>0 && world.pop>=before.population && hasBuilding(world,'farm')},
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
    hint:'Abre Mercado, elige una mercancía y completa un intercambio. Los precios varían con las reservas de Albar.',
    check:(world,before) => (before?.action==='buy' || before?.action==='sell') &&
      world.gold!==before.gold && world.stock[before.key]!==before.stock},
  {id:'pact', title:'De aldeas a aliados',
    goal:'Firma un tratado con Albar.',
    hint:'Abre Reino y elige Firmar pacto con Albar. El tratado cuesta 8 oros y elimina el arancel de importación.',
    check:world => world.strategy?.relation==='aliado'},
  {id:'eat', title:'Un alto para comer',
    goal:'Come con tu personaje.',
    hint:'Abre Inventario (I) y pulsa Comer cuando tu indicador de comida esté por debajo de 100. Consume 1 víver.',
    check:(world,before) => before?.action==='eat' && world.player.hunger>before.hunger},
  {id:'drink', title:'Agua para el camino',
    goal:'Bebe para reponer tu reserva de agua.',
    hint:'Acércate a una ribera o construye un pozo. Abre Inventario y pulsa Beber.',
    check:(world,before) => before?.action==='drink' && world.player.thirst>before.thirst},
  {id:'rest', title:'Descanso merecido',
    goal:'Descansa para recuperar energía.',
    hint:'Pulsa X o Descansar en Inventario cuando te falte energía. Descansar respeta el reloj de la partida.',
    check:(world,before) => before?.action==='rest' && world.player.stamina>before.stamina},
  {id:'storage', title:'Reservas para el invierno',
    goal:'Construye un almacén o granero.',
    hint:'El almacén suma 40 unidades de capacidad. El granero suma 24. En invierno, las granjas producen menos.',
    check:world => hasBuilding(world,'store') || hasBuilding(world,'granary')},
  {id:'millwork', title:'Del bosque a los talleres',
    goal:'Produce tablones en un aserradero.',
    hint:'Construye un aserradero, guarda al menos 2 maderas y deja trabajadores civiles disponibles antes de avanzar la jornada.',
    check:(world,before) => dawn(world,before) && world.stock.boards>before.boards && hasBuilding(world,'saw')},
  {id:'taxes', title:'La hacienda del reino',
    goal:'Recauda un tributo.',
    hint:'Construye un concejo con 3 tablones y 4 piedras. En Reino, fija un tributo mayor que cero y avanza una jornada para recaudar del patrimonio familiar disponible.',
    check:(world,before) => dawn(world,before) && world.wallet<before.wallet},
  {id:'caravan', title:'La ruta de Albar',
    goal:'Envía una caravana con tres unidades de una mercancía.',
    hint:'En Mercado, elige una mercancía con al menos tres unidades disponibles. Pulsa Enviar caravana. Podrás ver su avance en el Mercado.',
    check:(world,before) => Boolean(world.strategy?.caravan) || (dawn(world,before) && before.caravan)},
  {id:'delivery', title:'Mercancía entregada',
    goal:'Completa la entrega de una caravana y recibe el pago.',
    hint:'Avanza jornadas hasta que la caravana llegue a Albar. Las calzadas aceleran su trayecto.',
    check:(world,before) => dawn(world,before) && before.caravan && !world.strategy?.caravan && world.gold>before.gold},
  {id:'militia', title:'La milicia de Bruma',
    goal:'Reúne al menos dos milicianos.',
    hint:'Necesitas al menos 3 habitantes. Construye una cabaña y ten víveres para crecer. En Reino, pulsa Movilizar dos veces. Cada leva cuesta 1 herramienta y 2 víveres. Compra herramientas en Mercado o fabrícalas en una herrería.',
    check:world => soldiers(world)>=2 || occupied(world) || integrated(world)},
  {id:'fortress-frontier', title:'A las puertas de la Corona Gris',
    goal:'Lleva tu frontera hasta un hexágono contiguo a la fortaleza.',
    hint:'La fortaleza está en el hexágono 15, 19, al oeste del campamento. Desde tu frontera, reclama un hexágono libre contiguo a la fortaleza. Puedes usar el Atlas (M) para localizarla.',
    check:frontier},
  {id:'siege', title:'El asedio de la Corona Gris',
    goal:'Consigue la rendición de la fortaleza.',
    hint:'Con 2 milicianos, 4 víveres y territorio propio contiguo, acércate a la fortaleza. Selecciona su parcela y pulsa Asediar fortaleza. El asedio cuesta un miliciano.',
    check:world => occupied(world) || integrated(world)},
  {id:'integration', title:'Una nueva provincia',
    goal:'Integra la fortaleza en el reino.',
    hint:'Tras la rendición, avanza dos jornadas para terminar la ocupación. Conserva víveres suficientes para sostener a tu población.',
    check:integrated}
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
  return {
    action, key, stock:world.stock[key], day:world.day, population:world.pop,
    gold:world.gold, wallet:world.wallet, boards:world.stock.boards,
    hunger:world.player.hunger, thirst:world.player.thirst, stamina:world.player.stamina, caravan:Boolean(world.strategy?.caravan)
  };
}
export function updateMissions(world, before) {
  const state=journal(world), status=missionStatus(world);
  const completed=new Set(status.rows.filter(row=>row.done).map(row=>row.id));

  for (const mission of missions) {
    if (!completed.has(mission.id) && mission.check?.(world,before)) completed.add(mission.id);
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

const chapters = [
  ['Primeros pasos', ['walk','wood','stone','house','farm','harvest']],
  ['Supervivencia', ['eat','drink','rest']],
  ['Economía y diplomacia', ['storage','millwork','trade','pact','taxes','caravan','delivery']],
  ['Expansión y conquista', ['road','claim','militia','fortress-frontier','siege','integration']]
];

const buildingGroups = [
  ['Fortificaciones', ['palisade','wall','gate','tower','barracks','keep']],
  ['Aldea y gobierno', ['house','well','store','granary','hall']],
  ['Comida y agricultura', ['farm','fish','field','mill','bakery']],
  ['Materiales y herramientas', ['forest','quarry','saw','mine','kiln','coalpit','forge','smith']]
];
const terrainNote = key => ({bosque:'en un bosque',sierra:'en una sierra',ribera:'en la ribera'})[key];
const materialList = resources => Object.entries(resources || {}).map(([key,value]) => value+' '+names[key]).join(' · ');
function add(container,tag,text,className){
  const element=document.createElement(tag);
  if(text)element.textContent=text;
  if(className)element.className=className;
  container.append(element);
  return element;
}
function disclosure(container,title){
  const details=add(container,'details',null,'mission-disclosure');
  add(details,'summary',title);
  return details;
}
function renderBuildingGuide(container) {
  const guide=disclosure(container,'Manual de construcción · '+Object.keys(buildings).length+' edificios');
  add(guide,'p','Pulsa B para elegir un plano. Colócalo cerca del personaje sobre suelo propio y deja espacio respecto a otros edificios. Las construcciones productivas requieren una persona civil libre y espacio para sus productos.');
  for(const [group,keys] of buildingGroups){
    const details=disclosure(guide,group);
    const list=add(details,'ul',null,'mission-list');
    for(const key of keys){
      const [name,cost,description,inputs, , terrain]=buildings[key];
      const card=add(list,'li');
      add(card,'strong',name);
      add(card,'p',description);
      add(card,'p','Coste · '+materialList(cost)+(terrain?' · Construye '+terrainNote(terrain):''));
      if(Object.keys(inputs || {}).length) add(card,'p','Insumos por jornada · '+materialList(inputs));
    }
  }
}

export function renderMissionJournal(container,world,onToggle){
  const guide=missionStatus(world);
  add(container,'p',guide.count+' de '+guide.rows.length+' objetivos completados. Puedes avanzar en cualquier orden.');
  if(guide.current){
    const toggle=add(container,'button',guide.hidden?'Reanudar guía':'Pausar guía');
    toggle.type='button';
    toggle.onclick=()=>onToggle(guide.hidden);
    const card=add(container,'section',null,'mission-current mission-featured');
    add(card,'small','Siguiente objetivo');
    add(card,'p',guide.current.title,'mission-title');
    add(card,'p',guide.current.goal);
    if(!guide.hidden)add(card,'p',guide.current.hint);
  }else add(container,'p','La crónica está completa. Sigue desarrollando tu reino a tu ritmo.');
  for(const [title,ids] of chapters){
    const rows=ids.map(id=>guide.rows.find(row=>row.id===id));
    const details=disclosure(container,title+' · '+rows.filter(row=>row.done).length+'/'+rows.length);
    const list=add(details,'ol',null,'mission-list');
    for(const mission of rows){
      const card=add(list,'li',null,mission.done?'mission-done':'');
      add(card,'small',mission.done?'Completada':'Pendiente');
      add(card,'strong',mission.title);
      add(card,'p',mission.goal);
      if(!mission.done&&!guide.hidden)add(card,'p',mission.hint);
    }
  }
  renderBuildingGuide(container);
}
