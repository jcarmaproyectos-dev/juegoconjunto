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

  a.ws.close();
  await once(a.ws,'close');
  const reconnect=await join(cookie);
  assert.equal(reconnect.welcome.state.kingdomId,sa.kingdomId);
  assert.deepEqual(reconnect.welcome.state.stock,bought.realm.stock);
  assert.equal(reconnect.welcome.state.capital,sa.capital);
  console.log('V3: reinos independientes, calendario común, comercio, tratado y reconexión verificados.');
}finally{
  for(const socket of active)socket.terminate();
}
