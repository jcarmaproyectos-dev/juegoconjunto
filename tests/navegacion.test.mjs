import test from 'node:test';
import assert from 'node:assert/strict';
import {act, center, create, indexAt, nodesFor, tick} from '../docs/v3.1/world.js';
import {militaryNavigation, warStep} from '../docs/v3.1/war.js';
import {getHexEdges} from '../docs/v3.1/hex.js';
import {collisionAt, invalidateNavigation} from '../docs/v3.1/navigation.js';

const radius = 5;
const options = {side:'ally', radius};
const seed = 71443;
function denseTown(count) {
  const state = create(seed,{duration:3600,tutorial:false});
  const home = center(state.capital);
  // A continuous strip of meadow, forest, mountains and pasture, with streets
  // narrower than a formation. No water separates the two ends of the route.
  for (let r=17;r<=21;r++) for (let q=16;q<=22;q++) {
    const cell=state.cells[r*40+q];
    Object.assign(cell,{owned:true,terrain:'pradera',structures:[]});
    if (r===19 && q===18) cell.terrain='bosque';
    if (r===19 && q===19) cell.terrain='sierra';
  }
  for(const dy of [-128,-73,73,128]) for(const dx of [-180,-120,-60,0,60,120,180]) {
    const x=home.x+dx,y=home.y+dy;
    const c=state.cells[indexAt(x,y)];
    c.structures.push({key:'house',x,y,rotation:0});
  }
  invalidateNavigation(state);
  state.pop=count+3;state.gold=count*3;state.stock.tools=count;state.stock.food=count*3;
  for(let i=0;i<count;i++) assert.match(act(state,state.pos,'recruit','militia'),/entrenamiento/);
  tick(state,5);tick(state,.2);
  assert.equal(state.war.units.length,count);
  let index=0;
  for(let row=0;index<count&&row<12;row++) for(let col=0;index<count&&col<12;col++) {
    const x=home.x-340-col*19,y=home.y-75+row*18;
    if(collisionAt(state,x,y,options))continue;
    Object.assign(state.war.units[index++],{x,y});
  }
  assert.equal(index,count,'Hay espacio libre para toda la columna al inicio');
  return {state,home};
}

for (const count of [5,20,50]) {
  test(count+' soldados atraviesan la ciudad sin atravesar edificios ni recursos',()=>{
    const {state,home}=denseTown(count);
    const units=state.war.units;
    const gateX=home.x+105;
    state.cells[state.capital].structures.push({key:'gate',x:gateX,y:home.y,hp:84,maxHp:84,
      segment:{a:{x:gateX,y:home.y-64},b:{x:gateX,y:home.y+64}}});
    invalidateNavigation(state);
    const destination={x:home.x+190,y:home.y};
    const ids=units.map(u=>u.id);
    assert.deepEqual(new Set(ids).size,count);
    assert.match(act(state,state.pos,'order','move',{...destination,ids}),/recibida/);
    const forest=nodesFor(state,state.capital-1).filter(n=>n.remaining>0);
    const rocks=nodesFor(state,state.capital).filter(n=>n.remaining>0);
    assert.ok(forest.length&&rocks.length);
    for(let i=0;i<230;i++){
      const before=units.map(u=>({x:u.x,y:u.y}));
      tick(state,.2);
      for(const [j,u] of units.entries()){
        assert.ok(Number.isFinite(u.x)&&Number.isFinite(u.y));
        assert.ok(Math.hypot(u.x-before[j].x,u.y-before[j].y)<18,'Desplazamiento continuo');
        assert.ok(!collisionAt(state,u.x,u.y,options),'Una unidad penetró en un obstáculo físico');
      }
    }
    const arrived=units.filter(u=>Math.hypot(u.x-destination.x,u.y-destination.y)<125);
    assert.equal(arrived.length,count,'Toda la columna debe alcanzar el entorno de la meta');
    state.war.phase='PREPARATION';state.war.preparation=0;
    warStep(state,0);
    const enemy=state.war.units.find(u=>u.side==='enemy');
    assert.ok(enemy);
    assert.match(act(state,state.pos,'order','attack',{x:enemy.x,y:enemy.y,targetId:enemy.id,ids}),/recibida/);
    for(let i=0;i<100&&!state.war.defeated;i++)tick(state,.2);
    assert.ok(state.war.defeated>0,'La formación interviene en el asedio tras cruzar la ciudad');

  });
}

test('la leva sale del cuartel y una columna abre una puerta propia sin atravesar sus laterales',()=>{
  const {state,home}=denseTown(5);
  const c=state.cells[state.capital], x=home.x+105;
  const gate={key:'gate',x,y:home.y,hp:84,maxHp:84,
    segment:{a:{x,y:home.y-64},b:{x,y:home.y+64}}};
  c.terrain='pradera';c.structures=[gate];
  invalidateNavigation(state);
  assert.equal(collisionAt(state,x,home.y,{side:'enemy',radius:5})?.kind,'gate');
  assert.equal(collisionAt(state,x,home.y+39,{side:'ally',radius:5})?.kind,'gate');
  assert.equal(collisionAt(state,x,home.y,{side:'ally',radius:5}),null);
  for(const [j,u] of state.war.units.entries()){
    Object.assign(u,{x:x-42-j*13,y:home.y});
    assert.ok(!collisionAt(state,u.x,u.y,options));
  }
  const ids=state.war.units.map(u=>u.id);
  assert.match(act(state,state.pos,'order','move',{x:x+68,y:home.y,ids}),/recibida/);
  for(let i=0;i<130;i++)tick(state,.2);
  assert.ok(gate.open,'La columna abre la puerta al aproximarse');
  assert.ok(state.war.units.every(u=>u.x>x),'La columna continúa al otro lado');
});

test('la ruta se recalcula al levantar una barrera y termina en tierra ante un objetivo acuático',()=>{
  const {state,home}=denseTown(5);
  const ids=state.war.units.map(u=>u.id);
  const lake=indexAt(home.x+450,home.y);
  state.cells[lake].terrain='agua';
  invalidateNavigation(state);
  assert.match(act(state,state.pos,'order','move',{x:home.x+450,y:home.y,ids}),/transitable/);
  tick(state,2);
  const previous=militaryNavigation(state.war.units[0]).replans;
  const x=home.x-130,cell=state.cells[indexAt(x,home.y)];
  cell.structures.push({key:'wall',x,y:home.y,hp:100,segment:{a:{x,y:home.y-45},b:{x,y:home.y+45}}});
  invalidateNavigation(state);
  for(let i=0;i<175;i++)tick(state,.2);
  assert.ok(state.war.units.every(u=>!collisionAt(state,u.x,u.y,options)));
  assert.ok(state.war.units.every(u=>u.x>home.x+150));
  assert.ok(militaryNavigation(state.war.units[0]).replans>previous);
});

test('un asedio golpea una muralla cerrada en vez de cruzarla',()=>{
  const state=create(seed,{duration:120,tutorial:true});
  state.cells[state.capital].terrain='pradera';
  const walls=getHexEdges(19,19).map(([a,b])=>({key:'wall',x:(a.x+b.x)/2,y:(a.y+b.y)/2,
    hp:100,maxHp:100,segment:{a,b}}));
  state.cells[state.capital].structures=walls;
  invalidateNavigation(state);
  state.war.phase='PREPARATION';state.war.preparation=0;
  warStep(state,0);
  assert.ok(state.war.units.length);
  for(let i=0;i<140&&walls.every(wall=>wall.hp===100);i++){
    tick(state,.2);
    assert.ok(state.war.units.every(unit=>indexAt(unit.x,unit.y)!==state.capital));
  }
  assert.ok(walls.some(wall=>wall.hp<100));
});

test('el recluta aparece fuera del cuartel y en un punto transitable',()=>{
  const state=create(seed,{tutorial:false});
  const spot=center(state.pos);
  assert.match(act(state,state.pos,'build','barracks',spot),/en servicio/);
  assert.match(act(state,state.pos,'recruit','archer'),/entrenamiento/);
  tick(state,5);tick(state,.2);
  const [archer]=state.war.units;
  assert.ok(archer);
  assert.equal(archer.kind,'archer');
  assert.equal(collisionAt(state,archer.x,archer.y,options),null);
  assert.ok(Math.hypot(archer.x-spot.x,archer.y-spot.y)<90);
});
