import test from 'node:test';
import assert from 'node:assert/strict';
import {act, advance, center, create, id, indexAt, workforce} from '../docs/v2.2/world.js';
import {populationAt} from '../docs/v2.2/population.js';

test('initial residents are visible, move deterministically and leave the save unchanged',()=>{
  const world = create(4137);
  const original = structuredClone(world);
  const people = populationAt(world, 0);
  assert.equal(people.length, 2);
  assert.ok(Array.from({length: 12}, (_, t) => populationAt(world, t * 400))
    .some(sample => sample.some(({x,y}, i) => x !== people[i].x || y !== people[i].y)));
  assert.deepEqual(populationAt(world, 0), populationAt(create(4137), 0));
  assert.deepEqual(world, original);
});

test('farms attract available workers and new households increase visible population',()=>{
  const world = create(4137);
  const start = center(world.pos);
  assert.equal(act(world, world.pos, 'build', 'house', {...start, x:start.x - 42}), 'Cabaña en servicio.');
  assert.equal(act(world, world.pos, 'build', 'farm', {...start, x:start.x + 42}), 'Granja en servicio.');
  advance(world);
  assert.equal(populationAt(world, 0).length, world.pop);
  const farmer = populationAt(world, 0).find(person => person.role === 'farm');
  assert.ok(farmer);
  const observed = Array.from({length: 50}, (_, t) => populationAt(world, t * 190)[farmer.id]);
  assert.ok(observed.some(person => person.activity === 'work'));
  assert.ok(observed.every(({x,y})=>world.cells[indexAt(x,y)].terrain !== 'agua'));
});

test('construction refreshes resident routes and mobilisation changes civilian assignments',()=>{
  const world = create(4137);
  assert.ok(populationAt(world, 0).every(person => person.role === 'civilian'));
  const farm = id(20, 19);
  assert.equal(act(world, farm, 'build', 'farm'), 'Granja en servicio.');
  world.stock.tools = 1;
  act(world, world.pos, 'levy');
  const residents = populationAt(world, 600);
  assert.deepEqual(residents.map(person=>person.role), ['guard','farm']);
  const worker = residents.find(person=>person.role==='farm');
  const walk = Array.from({length: 42}, (_, t)=> populationAt(world, 600 + t * 330)[worker.id]);
  assert.ok(walk.some(person=>indexAt(person.x,person.y)===farm));
  assert.ok(walk.every(({x,y})=>world.cells[indexAt(x,y)].terrain !== 'agua'));
});

test('una granja aporta un puesto, un trabajador ocupa como máximo un puesto y los excedentes quedan vacantes',()=>{
  const world = create(4137);
  const position = center(world.pos);
  world.stock.wood = 20;
  for (const offset of [-42, 0, 42]) {
    assert.equal(act(world, world.pos, 'build', 'farm', {...position, x:position.x + offset}), 'Granja en servicio.');
  }
  assert.equal(world.pop, 2);
  const plan = workforce(world);
  assert.deepEqual({civilian:plan.civilian, available:plan.available, occupied:plan.occupied, vacant:plan.vacant}, {
    civilian:2, available:0, occupied:2, vacant:1,
  });
  assert.deepEqual(plan.jobs.map(job=>job.assigned), [true,true,false]);
  assert.deepEqual(populationAt(world, 0).map(person=>person.jobStructureIndex), [0,1]);
  const foodBefore = world.stock.food;
  advance(world);
  assert.equal(world.stock.food, foodBefore + 8 - world.pop);
});

test('la milicia y la falta de insumos se reflejan en puestos y producción',()=>{
  const world = create(4137);
  const position = center(world.pos);
  assert.equal(act(world, world.pos, 'build', 'mill', {...position,x:position.x-42}), 'Molino en servicio.');
  assert.equal(act(world, world.pos, 'build', 'farm', position), 'Granja en servicio.');
  const before = structuredClone(world);
  const blocked = workforce(world);
  assert.deepEqual(world, before);
  assert.deepEqual(blocked.jobs.map(({assigned,active})=>[assigned,active]), [[true,false],[true,true]]);
  assert.ok(Array.from({length: 20},(_,i)=>populationAt(world,i*350).find(person=>person.role==='mill'))
    .every(person=>person && person.activity!=='work'));
  world.stock.tools = 1;
  act(world, world.pos, 'levy');
  const plan = workforce(world);
  assert.equal(plan.civilian, 1);
  assert.deepEqual(plan.jobs.map(({assigned,active})=>[assigned,active]), [[false,false],[true,true]]);
  assert.deepEqual(populationAt(world, 700).map(person=>person.role), ['guard','farm']);
  advance(world);
  assert.equal(world.stock.flour, 0);
});
