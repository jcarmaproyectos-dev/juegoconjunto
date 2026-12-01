import test from 'node:test';
import assert from 'node:assert/strict';
import {act, advance, center, create} from '../docs/v2.2/world.js';
import {seasonFor} from '../docs/v2.2/calendar.js';

test('el calendario avanza por jornadas y vuelve a primavera', () => {
  assert.equal(seasonFor(8).name, 'Primavera');
  assert.equal(seasonFor(9).name, 'Verano');
  assert.equal(seasonFor(17).name, 'Otoño');
  assert.equal(seasonFor(25).name, 'Invierno');
  assert.deepEqual(seasonFor(33), seasonFor(1));
});

test('la granja y el trigal cosechan según la estación activa', () => {
  const spring = create(40);
  const position = center(spring.pos);
  assert.match(act(spring,spring.pos,'build','farm',position), /en servicio/);
  assert.match(act(spring,spring.pos,'build','field',{...position,x:position.x+45}), /en servicio/);
  const winter = structuredClone(spring);
  winter.day = 25;
  advance(spring);
  advance(winter);
  assert.equal(spring.stock.food - winter.stock.food, 2);
  assert.equal(spring.stock.grain - winter.stock.grain, 2);
});
