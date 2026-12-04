import test from 'node:test';
import assert from 'node:assert/strict';
import {getHexEdges,HEX_SIZE} from '../docs/v3.1/hex.js';
import {fortPlacement,siteDistance} from '../docs/v3.1/fortifications.js';
import {create,center,act,move,id,upgrade} from '../docs/v3.1/world.js';

const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const inCell=(p,home)=>({x:p.x+.01*(home.x-p.x),y:p.y+.01*(home.y-p.y)});
const world=()=>{
  const s=create(71);s.stock.stone=60;s.stock.wood=50;return s;
};
test('seis tramos forman un recinto, sin huecos en vértices ni duplicados al otro lado',()=>{
  const s=world(),h=s.pos,q=h%40,r=Math.floor(h/40),edges=getHexEdges(q,r);
  const adjacent=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  for(const [k,[a,b]] of edges.entries()){
    const p=midpoint(a,b);
    assert.match(act(s,h,'build','wall',inCell(p,center(h))),/en servicio/);
    const [dq,dr]=adjacent[k],j=id(q+dq,r+dr);
    assert.equal(fortPlacement(j,'wall',p).edgeId,fortPlacement(h,'wall',p).edgeId);
    const stone=s.stock.stone;
    assert.equal(act(s,j,'build','palisade',inCell(p,center(j))),'El espacio está ocupado.');
    assert.equal(s.stock.stone,stone);
  }
  const sites=s.cells[h].structures;
  assert.equal(sites.length,6);
  for(const [i,t] of sites.entries()){
    assert.ok(Math.abs(Math.hypot(t.segment.a.x-t.segment.b.x,t.segment.a.y-t.segment.b.y)-HEX_SIZE)<1e-8);
    assert.ok(siteDistance(sites[(i+1)%6],t.segment.b.x,t.segment.b.y)<1e-8);
  }
  assert.match(act(s,h,'build','tower',inCell(edges[0][0],center(h))),/en servicio/);
  const j=id(q+1,r);
  assert.equal(act(s,j,'build','tower',inCell(edges[0][0],center(j))),'El espacio está ocupado.');
});
test('una puerta sustituye solo su tramo y el muro colisiona lejos de su punto medio',()=>{
  const s=world(),h=s.pos,here=center(h),e=getHexEdges(h%40,Math.floor(h/40))[0],p=midpoint(...e);
  assert.match(act(s,h,'build','wall',inCell(p,here)),/en servicio/);
  Object.assign(s.player,{x:p.x-16,y:p.y+45});
  assert.equal(move(s,1,0,.25),'Paso bloqueado.');
  const neighbor=h+1;
  assert.match(act(s,neighbor,'build','gate',inCell(p,center(neighbor))),/en servicio/);
  assert.equal(s.cells[h].structures.length,1);
  assert.equal(s.cells[h].structures[0].key,'gate');
  assert.equal(s.cells[neighbor].structures.length,0);
  assert.equal(act(s,neighbor,'build','gate',inCell(p,center(neighbor))),'El espacio está ocupado.');
});
test('el guardado anterior conserva el emplazamiento y la huella puntual',()=>{
  const s=world(),h=s.pos,home=center(h),site={key:'wall',x:home.x+30,y:home.y,hp:70,rotation:45};
  s.cells[h].structures.push(site);
  upgrade(s);
  assert.deepEqual(s.cells[h].structures[0],site);
  assert.equal(site.segment,undefined);
  assert.equal(move(s,1,0,.25),'Paso bloqueado.');
});
