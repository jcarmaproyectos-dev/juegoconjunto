import test from 'node:test';
import assert from 'node:assert/strict';
import {act,advance,create,id,capacity,housing} from '../docs/v2.2/world.js';
test('recolección, construcción, vivienda y alimentación',()=>{
  const s=create(12), wood=id(18,19);
  act(s,wood,'gather');assert.equal(s.stock.wood,13);
  act(s,s.pos,'build','house');assert.equal(housing(s),4);assert.equal(s.stock.wood,9);
  act(s,id(19,18),'build','farm');advance(s);assert.equal(s.stock.food,14);assert.equal(s.pop,3);
});
test('transformación y límites de producción',()=>{
  const s=create(9);s.cells[s.pos].build='saw';advance(s);assert.equal(s.stock.boards,2);
  s.stock.wood=0;advance(s);assert.equal(s.stock.boards,2);
  s.stock.food=capacity(s)-2;s.cells[s.pos].build='farm';advance(s);assert.equal(s.stock.food,46);
});
test('reservas minerales, fundición e impuestos',()=>{
  const s=create(0);const c=s.cells[id(20,19)];c.build='mine';c.reserve=2;
  advance(s);advance(s);assert.equal(s.stock.ore,2);assert.equal(c.reserve,0);
  c.build='forge';s.stock.coal=1;advance(s);assert.equal(s.stock.iron,1);assert.equal(s.stock.ore,1);
  c.build='hall';advance(s);assert.equal(s.gold,20);assert.equal(s.wallet,14);
});
test('comercio conserva dinero y existencias, dominio y persistencia',()=>{
  const s=create(202);act(s,s.pos,'buy','ore');assert.equal(s.gold,13);assert.equal(s.npc.ore,7);
  act(s,s.pos,'sell','ore');act(s,s.pos,'sell','ore');assert.equal(s.gold,17);assert.equal(s.npcGold,61);assert.equal(s.npc.ore,8);
  s.pos=id(17,19);act(s,id(16,19),'claim');assert.equal(s.cells[id(16,19)].owned,true);
  assert.deepEqual(JSON.parse(JSON.stringify(s)),s);
});
