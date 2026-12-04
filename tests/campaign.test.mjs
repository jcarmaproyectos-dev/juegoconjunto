import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../docs/v3.1/world.js';
import {inBattle} from '../docs/v3.1/war.js';

const create = (faction='cristiano', difficulty='facil') =>
  W.create(71443,{faction,difficulty,duration:120,tutorial:true});
function until(s,predicate,action=()=>{},limit=1800){
  for(let i=0;i<limit&&!predicate();i++){
    action();
    W.tick(s,.2);
  }
  assert.ok(predicate(),'La simulación no alcanzó el estado esperado');
}

for(const faction of ['cristiano','moro']){
  test('campaña completa con '+faction,()=>{
    const s=create(faction);
    const home=W.center(s.pos);
    assert.equal(s.war.phase,'NOT_STARTED');
    for(let i=0;i<3;i++)assert.match(W.act(s,s.pos,'recruit','militia'),/entrenamiento/);
    assert.equal(s.stock.tools,0);
    for(const dy of [-50,50])assert.match(W.act(s,s.pos,'build','tower',{x:home.x+75,y:home.y+dy}),/en servicio/);
    until(s,()=>s.war.phase==='WARNING');
    assert.equal(s.day,1);
    assert.equal(s.war.units.filter(u=>u.side==='ally').length,3);
    until(s,()=>inBattle(s));
    assert.equal(s.day,2);
    const first=s.war.units.find(u=>u.side==='enemy');
    assert.ok(first);
    const startX=first.x,startY=first.y;
    W.tick(s,.8);
    assert.notDeepEqual([first.x,first.y],[startX,startY]);
    const save=structuredClone(s);
    W.upgrade(save);
    assert.deepEqual(save.war.units,s.war.units);
    const treasury=save.gold;
    until(save,()=>Boolean(save.war.result),()=>W.act(save,save.pos,'strike'));
    assert.equal(save.war.result.outcome,'victory');
    assert.equal(save.war.result.day,2);
    assert.equal(save.gold,treasury+save.war.result.gold);
    until(save,()=>save.war.phase==='RECOVERY');
    assert.equal(save.day,3);
    assert.match(W.act(save,save.pos,'recover'),/reconstrucción completado/);
    assert.equal(save.war.phase,'COMPLETED');
    assert.equal(save.gold,treasury+save.war.result.gold);
  });
}

test('la derrota permite reconstruir y una partida anterior continúa sin asedio nuevo',()=>{
  const s=create('cristiano','dificil');
  until(s,()=>Boolean(s.war.result));
  assert.equal(s.war.result.outcome,'defeat');
  assert.ok(s.pop>=1);
  until(s,()=>s.war.phase==='RECOVERY');
  assert.match(W.act(s,s.pos,'recover'),/reconstrucción completado/);
  assert.equal(s.war.baseHp,120);
  const old=structuredClone(s);
  old.version=2;delete old.war;old.day=5;
  W.upgrade(old);
  assert.equal(old.war.phase,'COMPLETED');
  assert.deepEqual(old.stock,s.stock);
  assert.equal(old.day,5);
});

test('la puerta cerrada bloquea, la puerta abierta da paso y reparar consume materiales',()=>{
  const s=create();
  const home=W.center(s.pos);
  assert.match(W.act(s,s.pos,'build','gate',{...home,x:home.x+32}),/en servicio/);
  const gateCell=s.pos;
  const gate=s.cells[s.pos].structures[0];
  for(let i=0;i<8;i++)W.move(s,1,0,.1);
  assert.ok(s.player.x<gate.x);
  assert.equal(W.act(s,s.pos,'gate',null,gate),'Puerta abierta.');
  for(let i=0;i<8;i++)W.move(s,1,0,.1);
  assert.ok(s.player.x>gate.x);
  gate.hp=30;
  const wood=s.stock.wood,stone=s.stock.stone;
  assert.equal(W.act(s,gateCell,'repair',null,gate),'Estructura reparada.');
  assert.equal(gate.hp,60);
  assert.equal(s.stock.wood,wood-2);
  assert.equal(s.stock.stone,stone-1);
});
