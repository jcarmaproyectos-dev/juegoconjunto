import test from 'node:test';
import assert from 'node:assert/strict';
import {generateIberia,FACTIONS,factionProfile} from '../docs/v3.1/iberia.js';

test('la península conserva mares, cordilleras, vegas, meseta y secanos',()=>{
  const map=generateIberia(71);
  for(const region of ['Costa Atlántica','Costa de Levante','Meseta central','Cordillera del Norte','Secanos del Sureste','Estrecho de las Dos Orillas']){
    assert.ok(map.some(c=>c.region===region),region);
  }
  assert.equal(map.length,1600);
  assert.deepEqual(map,generateIberia(71));
});
test('el mapa mediterráneo cambia sus costas según la semilla y ofrece un inicio viable',()=>{
  const coasts=seed=>generateIberia(seed,'procedural').map(c=>c.biome==='mar');
  assert.deepEqual(coasts(75),coasts(75));
  assert.ok(coasts(75).filter((sea,i)=>sea!==coasts76[i]).length>100);
  for(const mode of ['procedural','peninsula'])for(const seed of [0,1,302,0xffffffff]){
    const map=generateIberia(seed,mode),lands=map.filter(c=>c.owned);
    assert.deepEqual(new Set(lands.map(c=>c.terrain)),new Set(['pradera','sierra','bosque','ribera']));
    assert.ok(lands.every(c=>c.reserve>0));
  }
});
const coasts76=generateIberia(76,'procedural').map(c=>c.biome==='mar');
test('ambos bandos reciben una especialización de igual cantidad inicial',()=>{
  assert.equal(factionProfile('moro'),FACTIONS.moro);
  assert.equal(factionProfile('sin bando'),FACTIONS.cristiano);
  assert.equal(FACTIONS.moro.bonus.food,FACTIONS.cristiano.bonus.stone);
});
