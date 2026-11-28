// Requires npm run dev:server. Exercises two distinct cookie sessions and a reconnect.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import WebSocket from 'ws';
const origin=process.env.TEST_ORIGIN||'http://localhost:8787';
async function session(name){
 const res=await fetch(origin+'/api/session?name='+name,{method:'POST',headers:{Origin:origin}});
 assert.equal(res.status,201);return res.headers.get('set-cookie').split(';')[0];
}
async function join(cookie){
 const ws=new WebSocket(origin.replace('http','ws')+'/api/world',{headers:{Origin:origin,Cookie:cookie}});
 const inbox=[];ws.on('message',b=>inbox.push(JSON.parse(String(b))));
 async function next(type){
   for(let i=0;i<150;i++){const idx=inbox.findIndex(m=>m.type===type);if(idx>=0)return inbox.splice(idx,1)[0];await wait(20);}
   throw Error('Falta mensaje '+type);
 }
 await once(ws,'open');return {ws,next,welcome:await next('welcome'),send:m=>ws.send(JSON.stringify(m))};
}
const auth=await session('A'),a=await join(auth),b=await join(await session('B'));
assert.equal(b.welcome.peers.length>=1,true);
const s=a.welcome.state, i=s.pos, initial=s.gold;
let seq=a.welcome.seq;
a.send({type:'action',action:'sell',i,key:'wood',seq:++seq});
const patch=await a.next('patch');assert(patch.realm.gold>initial);
assert.equal((await b.next('patch')).realm.gold,patch.realm.gold);
await wait(80);a.send({type:'action',action:'sell',i,key:'wood',seq}); // duplicate
await wait(80);a.send({type:'move',dx:1,dy:0,seq:++seq});
const moved=await a.next('patch');assert(moved.body.player.x>s.player.x);
await wait(80);a.send({type:'chat',text:'Saludos',seq:++seq});
assert.equal((await b.next('chat')).text,'Saludos');
a.ws.close();await once(a.ws,'close');
const c=await join(auth);
assert.equal(c.welcome.state.gold,patch.realm.gold);
assert.equal(c.welcome.state.player.x,moved.body.player.x);
assert.equal(c.welcome.seq,seq);
a.ws.terminate();b.ws.close();c.ws.close();
console.log('WebSockets: dos sesiones, comercio compartido, repetición rechazada, movimiento, chat y reconexión verificados.');
