import test from 'node:test';
import assert from 'node:assert/strict';
import * as hex from '../docs/v2.2/hex.js';
import {act,advance,center,create,housing,id,indexAt,move,nodesFor,upgrade} from '../docs/v2.2/world.js';

test('axial, cúbica, selección y chunks, con coordenadas negativas',()=>{
  for(let q=-9;q<10;q++)for(let r=-9;r<10;r++){
    const p=hex.axialToWorld(q,r);
    assert.deepEqual(hex.worldToAxial(p.x+2,p.y-4),{q,r});
    const c=hex.axialToCube(q,r);
    assert.deepEqual(hex.cubeToAxial(c.x,c.y,c.z),{q,r});
    assert.deepEqual(hex.getHexAtCursor(13,24,()=>p),{q,r});
    const chunk=hex.getChunkForHex(q,r);
    assert.ok(q>=chunk.q*8&&q<chunk.q*8+8&&r>=chunk.r*8&&r<chunk.r*8+8);
  }
});
test('vecindad, anillos, frontera exterior y rutas transitables',()=>{
  const home={q:0,r:0},lands=hex.getHexRadius(0,0,2);
  assert.equal(lands.length,19);assert.equal(hex.getHexRing(0,0,2).length,12);
  assert.equal(hex.getTerritoryBoundary(lands).length,30);
  const allowed=h=>hex.getHexDistance(home,h)<=2&&!(h.q===1&&h.r===0);
  const path=hex.findHexPath(home,{q:2,r:0},allowed);
  assert.equal(path.length,4);assert.ok(path.every(allowed));
  assert.equal(hex.getConnectedTerritory(home,allowed).length,18);
});
test('desplazamiento continuo y movimiento bloqueado por agua',()=>{
  const s=create(44),start={...s.player},dest=id(20,19);
  for(let n=0;n<25;n++)move(s,1,0,.05);
  assert.equal(s.pos,dest);assert.ok(s.player.x>start.x&&s.player.x<center(dest).x);
  const blocked=create(44);blocked.cells[dest].terrain='agua';
  for(let n=0;n<15;n++)move(blocked,1,0,.25);
  assert.equal(blocked.pos,id(19,19));assert.equal(indexAt(-100,-100),-1);
});
test('edificios comparten hexágono, los solapamientos no gastan recursos',()=>{
  const s=create(7),p=center(s.pos),a={x:p.x-40,y:p.y},b={x:p.x+40,y:p.y};
  act(s,s.pos,'build','house',a);const before=s.stock.wood;
  act(s,s.pos,'build','house',a);assert.equal(s.stock.wood,before);
  act(s,s.pos,'build','house',b);assert.equal(housing(s),6);
  assert.equal(s.cells[s.pos].structures.length,2);
});
test('recursos físicos, hidratación, restauración tras desmayo',()=>{
  const s=create(7),target=nodesFor(s,s.pos)[1];
  Object.assign(s.player,{x:target.x,y:target.y});
  act(s,s.pos,'gather',null,target);assert.equal(nodesFor(s,s.pos)[1].remaining,target.remaining-3);
  s.player.hunger=0;s.player.health=5;advance(s);assert.equal(s.player.health,60);
  const old=create(5);delete old.player;delete old.cells[old.pos].structures;old.cells[old.pos].build='house';
  upgrade(old);assert.equal(old.cells[old.pos].structures[0].key,'house');assert.equal(old.player.x,center(old.pos).x);
});
