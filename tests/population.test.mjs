import test from 'node:test';
import assert from 'node:assert/strict';
import {act, advance, center, create, id, indexAt} from '../docs/v2.1/world.js';
import {populationAt} from '../docs/v2.1/population.js';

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
