import test from 'node:test';
import assert from 'node:assert/strict';
import {create,id} from '../docs/v2.2/world.js';
import {initStrategy,strategyAct,strategyDay,realmInfo,marketPrice} from '../docs/v2.2/strategy.js';

test('un pacto transfiere oro una sola vez y elimina el arancel',()=>{
  const s=create(4), before=s.gold+s.npcGold;
  const ask=marketPrice(s,'wood',true);
  strategyAct(s,s.pos,'pact');strategyAct(s,s.pos,'pact');
  assert.equal(s.gold,10);assert.equal(s.gold+s.npcGold,before);
  assert.equal(marketPrice(s,'wood',true),ask-1);
  s.npc.wood=0;assert.ok(marketPrice(s,'wood',true)>ask-1);
});
test('calzada incrementa control y consume piedra una sola vez',()=>{
  const s=create(4),i=id(18,19),before=realmInfo(s,i).control;
  strategyAct(s,i,'road');strategyAct(s,i,'road');
  assert.ok(realmInfo(s,i).control>before);assert.equal(s.stock.stone,6);
});
test('la conquista exige frontera, movilización, bajas y ocupación',()=>{
  const s=create(4);initStrategy(s);
  const fort=id(15,19);s.pos=id(16,19);s.stock.tools=3;s.pop=4;
  strategyAct(s,s.pos,'levy');strategyAct(s,s.pos,'levy');
  strategyAct(s,fort,'siege');assert.equal(Boolean(s.cells[fort].occupation),false);
  s.cells[s.pos].owned=true;strategyAct(s,fort,'siege');
  assert.equal(s.pop,3);assert.equal(s.strategy.soldiers,1);
  strategyDay(s);assert.equal(s.cells[fort].owned,false);
  strategyDay(s);assert.equal(s.cells[fort].owned,true);
});
test('caravana reserva carga y fondos, entrega una vez y sobrevive al guardado',()=>{
  const s=create(41),before=s.stock.wood+s.npc.wood,money=s.gold+s.npcGold;
  strategyAct(s,s.pos,'dispatch','wood');strategyAct(s,s.pos,'dispatch','wood');
  assert.equal(s.stock.wood+s.npc.wood,before-3);
  assert.equal(s.gold+s.npcGold+s.strategy.caravan.payment,money);
  const resumed=JSON.parse(JSON.stringify(s));for(let day=0;day<100;day++)strategyDay(resumed);
  assert.equal(resumed.stock.wood+resumed.npc.wood,before);assert.equal(resumed.gold+resumed.npcGold,money);
  assert.equal(resumed.strategy.caravan,undefined);
});
