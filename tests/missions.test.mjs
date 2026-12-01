import test from 'node:test';
import assert from 'node:assert/strict';
import {act,advance,center,create,id,move} from '../docs/v2.2/world.js';
import {captureMissionAction,missionStatus,setMissionHints,updateMissions,updateWalkingMission} from '../docs/v2.2/missions.js';

function observe(world, action, key, target=world.pos) {
  const before=captureMissionAction(world,action,key);
  if (action==='advance') advance(world);
  else act(world,target,action,key);
  return updateMissions(world,before).map(mission=>mission.id);
}

test('Walking and gathering milestones follow real actions',()=>{
  const world=create(12);
  assert.deepEqual(updateMissions(world),[]);
  assert.equal(missionStatus(world).current.id,'walk');
  move(world,-1,0,.25);
  assert.equal(updateWalkingMission(world),false);
  move(world,-1,0,.25);
  assert.equal(updateWalkingMission(world),true);
  assert.equal(updateWalkingMission(world),false);
  assert.equal(missionStatus(world).current.id,'wood');
  assert.deepEqual(observe(world,'gather',null,id(5,5)),[]);
  assert.deepEqual(observe(world,'gather',null,id(18,19)),['wood']);
  assert.deepEqual(observe(world,'gather',null,id(20,19)),['stone']);
  assert.equal(missionStatus(world).current.id,'house');
});

test('Optional missions recognize actions taken out of order and persist when paused',()=>{
  const world=create(24);
  assert.deepEqual(observe(world,'build','farm'),['farm']);
  assert.deepEqual(observe(world,'advance'),['harvest']);
  assert.deepEqual(observe(world,'build','house',id(20,19)),['house']);
  assert.deepEqual(observe(world,'road'),['road']);
  world.gold=0;
  assert.deepEqual(observe(world,'buy','food'),[]);
  assert.deepEqual(observe(world,'sell','iron'),[]);
  setMissionHints(world,false);
  assert.deepEqual(observe(world,'sell','food'),['trade']);
  const reloaded=JSON.parse(JSON.stringify(world));
  assert.equal(missionStatus(reloaded).current.id,'walk');
  assert.equal(missionStatus(reloaded).hidden,true);
  assert.equal(missionStatus(reloaded).count,5);
  setMissionHints(reloaded,true);
  assert.equal(missionStatus(reloaded).hidden,false);
});

test('Saves without a journal are credited for verifiable earlier work',()=>{
  const world=create(32);
  act(world,world.pos,'build','house');
  act(world,world.pos,'pact');
  world.pos=id(17,19);
  Object.assign(world.player,center(world.pos));
  act(world,id(16,19),'claim');
  assert.deepEqual(updateMissions(world).map(mission=>mission.id),['walk','house','claim','pact','fortress-frontier']);
  assert.deepEqual(updateMissions(world),[]);
});

test('La conquista distingue frontera, leva, rendición y dos jornadas de ocupación',()=>{
  const world=create(12);
  const fortress=id(15,19);
  world.pos=id(17,19);
  Object.assign(world.player,center(world.pos));
  assert.deepEqual(observe(world,'siege',undefined,fortress),['walk']);
  assert.deepEqual(observe(world,'claim',undefined,id(16,19)),['claim','fortress-frontier']);
  world.pos=id(16,19);
  Object.assign(world.player,center(world.pos));
  assert.deepEqual(observe(world,'siege',undefined,fortress),[]);
  world.stock.tools=2;
  world.stock.food=20;
  world.pop=3;
  assert.deepEqual(observe(world,'levy'),[]);
  assert.deepEqual(observe(world,'levy'),['militia']);
  assert.deepEqual(observe(world,'siege',undefined,fortress),['siege']);
  assert.equal(world.cells[fortress].owned,false);
  assert.deepEqual(observe(world,'advance'),[]);
  assert.equal(world.cells[fortress].owned,false);
  assert.deepEqual(observe(world,'advance'),['integration']);
  assert.equal(world.cells[fortress].owned,true);
});

test('Supervivencia y logística requieren efectos reales de cada acción',()=>{
  const world=create(12);
  assert.deepEqual(observe(world,'eat'),['eat']);
  assert.deepEqual(observe(world,'drink'),[]);
  assert.deepEqual(observe(world,'build','well'),[]);
  assert.deepEqual(observe(world,'drink'),['drink']);
  assert.deepEqual(observe(world,'rest'),['rest']);
  assert.deepEqual(observe(world,'dispatch','ore'),[]);
  assert.deepEqual(observe(world,'dispatch','wood'),['caravan']);
  const delivered=[];
  for(let day=0;day<25 && world.strategy.caravan;day++) delivered.push(...observe(world,'advance'));
  assert.deepEqual(delivered,['delivery']);
  assert.equal(world.strategy.caravan,undefined);
});
