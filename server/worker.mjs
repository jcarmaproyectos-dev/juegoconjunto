import * as engine from '../docs/v2.2/world.js';

export {CrownWorld} from './crowns.mjs';

const ROOM = 'valle-de-bruma-v2';
const chunkSize = 64;
const capacity = 16;
const supported = new Set('gather build buy sell claim advance tax eat drink rest road pact levy demobilize siege dispatch'.split(' '));
const reply = (text, status) => new Response(text, {status,headers:{'Cache-Control':'no-store'}});
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (url.pathname.startsWith('/api/v3/')) {
      if (url.pathname==='/api/v3/health') return Response.json({world:'frontera',protocol:3});
      if(req.headers.get('Origin')!==url.origin) return reply('Origen no autorizado',403);
      return env.CROWNS.get(env.CROWNS.idFromName('frontera')).fetch(req);
    }
    if (url.pathname === '/api/health') return Response.json({world:ROOM,protocol:2});
    if (req.headers.get('Origin') !== url.origin) return reply('Origen no autorizado',403);
    if (!['/api/session','/api/world'].includes(url.pathname)) return reply('Ruta desconocida',404);
    return env.VALLEY.get(env.VALLEY.idFromName(ROOM)).fetch(req);
  }
};

export class Valley {
  constructor(ctx) {
    this.ctx=ctx;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS data (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS heroes (token TEXT PRIMARY KEY, id TEXT, name TEXT, body TEXT, seq INTEGER)');
    this.state=this.read('realm');
    if(!this.state){
      this.state=engine.create(4137);
      this.store('realm',this.realm());
      for(let i=0;i<this.state.cells.length;i+=chunkSize)this.store('chunk'+i,this.state.cells.slice(i,i+chunkSize));
    }else{
      this.state.cells=[];
      for(let i=0;i<engine.size**2;i+=chunkSize)this.state.cells.push(...this.read('chunk'+i));
    }
    this.spawn=engine.create(this.state.seed);
  }
  read(k){const row=this.sql.exec('SELECT value FROM data WHERE key=?',k).toArray()[0];return row&&JSON.parse(row.value);}
  store(k,v){this.sql.exec('INSERT OR REPLACE INTO data VALUES (?,?)',k,JSON.stringify(v));}
  realm(){const {cells,pos,player,...realm}=this.state;return realm;}
  body(){return {pos:this.state.pos,player:this.state.player};}
  peers(ws){
    return this.ctx.getWebSockets().filter(other=>other!==ws&&other.readyState===1).map(other=>{
      const {id,name,pos,x,y}=other.deserializeAttachment();return {id,name,pos,x,y};
    });
  }
  send(ws,data){if(ws.readyState===1)ws.send(JSON.stringify(data));}
  async fetch(req){
    const url=new URL(req.url);
    const token=/\bkoa_session=([a-f0-9-]{36})\b/.exec(req.headers.get('Cookie')||'')?.[1]||'';
    const hero=this.sql.exec('SELECT * FROM heroes WHERE token=?',token).toArray()[0];
    if(url.pathname==='/api/session'&&req.method==='POST'){
      if(hero)return reply('Sesión recuperada',200);
      if(this.ctx.getWebSockets().length>=capacity||this.sql.exec('SELECT COUNT(*) AS n FROM heroes').one().n>=500)return reply('Valle lleno',429);
      const name=(url.searchParams.get('name')||'Viajero').trim().slice(0,24);
      const secret=crypto.randomUUID();
      this.sql.exec('INSERT INTO heroes VALUES (?,?,?,?,0)',secret,crypto.randomUUID(),name,JSON.stringify({pos:this.spawn.pos,player:this.spawn.player}));
      return new Response(null,{status:201,headers:{'Set-Cookie':'koa_session='+secret+'; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=2592000'+(url.protocol==='https:'?'; Secure':''),'Cache-Control':'no-store'}});
    }
    if(!hero)return reply('Sesión requerida',401);
    if(req.headers.get('Upgrade')!=='websocket')return reply('WebSocket requerido',426);
    if(this.ctx.getWebSockets().length>=capacity)return reply('Valle lleno',429);
    for(const old of this.ctx.getWebSockets(hero.id))old.close(1000,'Nueva conexión');
    const [client,ws]=Object.values(new WebSocketPair());
    const body=JSON.parse(hero.body);
    this.ctx.acceptWebSocket(ws,[hero.id]);
    ws.serializeAttachment({id:hero.id,name:hero.name,pos:body.pos,x:body.player?.x,y:body.player?.y,seq:hero.seq,last:0});
    this.send(ws,{type:'welcome',seq:hero.seq,state:{...this.state,...body},peers:this.peers(ws)});
    this.presence();
    return new Response(null,{status:101,webSocket:client});
  }
  presence(){for(const ws of this.ctx.getWebSockets())this.send(ws,{type:'presence',peers:this.peers(ws)});}
  webSocketClose(ws,code){if(code!==1006)ws.close();this.presence();}
  webSocketMessage(ws,raw){
    if(typeof raw!=='string'||raw.length>1200){ws.close(1009,'Mensaje excesivo');return;}
    let m;try{m=JSON.parse(raw);}catch{return;}
    if(!m||typeof m!=='object')return;
    const a=ws.deserializeAttachment(),now=Date.now();
    if(!Number.isSafeInteger(m.seq)||m.seq<=a.seq||now-a.last<55)return;
    const row=this.sql.exec('SELECT body,seq FROM heroes WHERE id=?',a.id).toArray()[0];
    if(m.seq<=row.seq)return;
    if(m.type==='chat'){
      if(typeof m.text!=='string'||!m.text.trim()||now-(a.chatAt||0)<700)return;
      this.sql.exec('UPDATE heroes SET seq=? WHERE id=?',m.seq,a.id);
      a.chatAt=now;for(const dest of this.ctx.getWebSockets())this.send(dest,{type:'chat',name:a.name,text:m.text.trim().slice(0,180)});
    }else{
      Object.assign(this.state,JSON.parse(row.body));
      let message='',cells=[],realm=null;
      if(m.type==='move'){
        if(!Number.isFinite(m.dx)||!Number.isFinite(m.dy))return;
        engine.move(this.state,m.dx,m.dy,Math.min(.25,(now-(a.moveAt||now-125))/1000),m.sprint===true);a.moveAt=now;
      }else{
        if(m.type!=='action'||!supported.has(m.action)||!Number.isInteger(m.i)||!this.state.cells[m.i])return;
        if(m.key!==undefined&&!['string','number'].includes(typeof m.key))return;
        if(m.action==='gather'&&!m.point)return;
        if(['buy','sell','dispatch'].includes(m.action)&&!Object.hasOwn(engine.names,m.key))return;
        if(m.action==='build'&&!Object.hasOwn(engine.buildings,m.key))return;
        if(m.point&&(!Number.isFinite(m.point.x)||!Number.isFinite(m.point.y)||!Number.isFinite(m.point.rotation??0)))return;
        const before=this.state.cells.map(c=>JSON.stringify(c));
        if(m.action==='advance'){
          if(now-(this.read('advanced')||0)<1000)return;
          this.store('advanced',now);message=engine.advance(this.state);
        }else if(m.action==='tax'){
          const rate=Number(m.key);if(![0,1,2].includes(rate)||!this.state.cells.some(c=>c.build==='hall'))return;
          this.state.tax=rate;message='Tributo actualizado.';
        }else message=engine.act(this.state,m.i,m.action,m.key,m.point);
        const dirty=new Set();
        this.state.cells.forEach((c,i)=>{if(JSON.stringify(c)!==before[i]){cells.push([i,c]);dirty.add(i-i%chunkSize);}});
        for(const i of dirty)this.store('chunk'+i,this.state.cells.slice(i,i+chunkSize));
        realm=this.realm();this.store('realm',realm);
      }
      const body=this.body();
      Object.assign(a,{pos:body.pos,x:body.player?.x,y:body.player?.y});
      this.sql.exec('UPDATE heroes SET body=?,seq=? WHERE id=?',JSON.stringify(body),m.seq,a.id);
      ws.serializeAttachment(a);
      for(const dest of this.ctx.getWebSockets())this.send(dest,{type:'patch',realm,cells,body:dest===ws?body:null,message:dest===ws?message:'',peers:this.peers(dest)});
    }
    a.seq=m.seq;a.last=now;ws.serializeAttachment(a);
  }
}
