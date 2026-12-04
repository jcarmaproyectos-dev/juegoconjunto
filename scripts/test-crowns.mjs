import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import WebSocket from 'ws';

const origin=process.env.TEST_ORIGIN||'http://localhost:8787';
const active=[];
async function session(faction){
  const res=await fetch(origin+'/api/v3/session?name=Reino-'+faction+'&realm=Corona-'+faction+'&faction='+faction,
    {method:'POST',headers:{Origin:origin}});
  assert.equal(res.status,201,await res.text());
  return res.headers.get('set-cookie').split(';')[0];
}
async function join(cookie){
  const ws=new WebSocket(origin.replace(/^http/,'ws')+'/api/v3/world',{headers:{Origin:origin,Cookie:cookie}});
  const messages=[];
  active.push(ws);
  ws.on('message',x=>messages.push(JSON.parse(String(x))));
  async function next(predicate){
    for(let i=0;i<200;i++){
      const index=messages.findIndex(predicate);
      if(index!==-1)return messages.splice(index,1)[0];
      await wait(20);
    }
    throw Error('Se agotó el tiempo de espera del mensaje');
  }
  await once(ws,'open');
  const welcome=await next(m=>m.type==='welcome');
  let seq=welcome.seq;
  return {ws,welcome,next,send(payload){ws.send(JSON.stringify({...payload,seq:++seq}));}};
}
try{
  const cookie=await session('cristiano');
  const a=await join(cookie),b=await join(await session('moro'));
  const sa=a.welcome.state,sb=b.welcome.state;
  assert.notEqual(sa.kingdomId,sb.kingdomId);
  assert.notEqual(sa.capital,sb.capital);
  assert.equal(sa.faction,'cristiano');
  assert.equal(sb.faction,'moro');
  assert.equal(sb.globalCalendar.day,sa.globalCalendar.day);
  assert.equal(sb.cells[sa.capital].owner,sa.kingdomId);
  assert.equal(sb.cells[sa.capital].owned,false);
  assert.equal(sb.cells[sb.capital].owned,true);

  a.send({type:'action',action:'buy',i:sa.pos,key:'wood'});
  const bought=await a.next(m=>m.message==='Intercambio completado.');
  assert.equal(bought.realm.stock.wood,sa.stock.wood+1);
  b.send({type:'sync'});
  await wait(800);
  b.send({type:'sync'});
  const unaffected=await b.next(m=>m.realm?.stock);
  assert.equal(unaffected.realm.gold,sb.gold);
  assert.equal(unaffected.realm.stock.wood,sb.stock.wood);
  assert.equal(unaffected.realm.war.phase,'NOT_STARTED');

  a.send({type:'action',action:'diplomacy',key:'trade',i:sa.pos,point:{target:sb.kingdomId}});
  await b.next(m=>m.realm?.kingdoms?.some(r=>r.id===sa.kingdomId&&r.relation==='tradeOffer'));
  b.send({type:'action',action:'diplomacy',key:'acceptTrade',i:sb.pos,point:{target:sa.kingdomId}});
  await a.next(m=>m.realm?.kingdoms?.some(r=>r.id===sb.kingdomId&&r.relation==='trade'));

  await wait(140);
  a.send({type:'action',action:'withdraw',i:sa.pos,key:'wood'});
  const pack=await a.next(m=>m.message==='Una unidad en la mochila.');
  assert.equal(pack.realm.player.pack.wood,1);
  assert.equal(pack.realm.stock.wood,bought.realm.stock.wood-1);
  await wait(140);
  a.send({type:'action',action:'deposit',i:sa.pos,key:'wood'});
  const stock=await a.next(m=>m.message==='Una unidad depositada.');
  assert.equal(stock.realm.stock.wood,bought.realm.stock.wood);

  a.ws.close();
  await once(a.ws,'close');
  const reconnect=await join(cookie);
  assert.equal(reconnect.welcome.state.kingdomId,sa.kingdomId);
  assert.deepEqual(reconnect.welcome.state.stock,bought.realm.stock);
  assert.equal(reconnect.welcome.state.capital,sa.capital);
  reconnect.send({type:'action',action:'recruit',i:sa.pos,key:'militia'});
  await reconnect.next(m=>m.message?.includes('entrenamiento'));
  let unit;
  for(let i=0;i<9&&!unit;i++){
    await wait(800);
    reconnect.send({type:'sync'});
    const frame=await reconnect.next(m=>m.realm?.war);
    unit=frame.realm.war.units.find(u=>u.side==='ally');
  }
  assert.ok(unit);
  reconnect.send({type:'action',action:'order',i:sa.pos,key:'move',
    point:{x:unit.x+65,y:unit.y,ids:[unit.id]}});
  await reconnect.next(m=>m.message?.includes('Orden recibida'));
  let next;
  for(let i=0;i<6&&(!next||next.x-unit.x<30);i++){
    await wait(800);
    reconnect.send({type:'sync'});
    next=(await reconnect.next(m=>m.realm?.war)).realm.war.units.find(u=>u.id===unit.id);
  }
  assert.ok(next.x-unit.x>=30,'Desplazamiento autorizado en el servidor');
  console.log('V3: reinos independientes, calendario, tratado, mochila, reconexión y movimiento de tropas verificados.');
}finally{
  for(const socket of active)socket.terminate();
}
