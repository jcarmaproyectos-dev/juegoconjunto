import {invalidateNavigation} from '../docs/v3.1/navigation.js';
import * as W from '../docs/v3.1/world.js';

const seed=4137, duration=720, limit=16, checkpointInterval=10000;
const supported=new Set('gather build buy sell withdraw deposit claim tax eat drink rest road pact levy demobilize siege dispatch recruit order strike repair gate relief recover'.split(' '));
const deny=(message,status)=>new Response(message,{status,headers:{'Cache-Control':'no-store'}});
const stringify=JSON.stringify;
const clipped=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
const core=s=>{const {cells,kingdoms,globalCalendar,...saved}=s;return saved;};
const land=(c,owner)=>({...c,owned:Boolean(owner&&c.owner===owner)});
const send=(ws,m)=>{if(ws.readyState===1)ws.send(stringify(m));};
function tileGeometry(cell){
  return stringify([cell.owner,cell.terrain,cell.reserve,cell.harvest,
    cell.structures?.map(site=>[site.key,site.x,site.y,site.segment,site.hp===0,!!site.open])]);
}
function splitStates(sql){return sql.exec('SELECT id,name,faction,capital FROM realms ORDER BY rowid').toArray();}

export class CrownWorld {
  constructor(ctx){
    this.ctx=ctx;this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS tiles (i INTEGER PRIMARY KEY,data TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS realms (id TEXT PRIMARY KEY, token TEXT UNIQUE, name TEXT, faction TEXT, capital INTEGER UNIQUE, data TEXT, seq INTEGER, founded INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS treaties (a TEXT,b TEXT,kind TEXT,sender TEXT,since INTEGER, objective INTEGER,PRIMARY KEY(a,b))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS config (epoch INTEGER)');
    this.sql.exec('INSERT INTO config SELECT ? WHERE NOT EXISTS (SELECT 1 FROM config)',Date.now());
    this.epoch=this.sql.exec('SELECT epoch FROM config').one().epoch;
    this.cells=W.create(seed,{mapType:'peninsula',tutorial:false}).cells.map(c=>({...c,owned:false,owner:null,build:undefined,structures:[]}));
    for(const {i,data} of this.sql.exec('SELECT * FROM tiles'))this.cells[i]=JSON.parse(data);
    this.navigationKeys=this.cells.map(tileGeometry);
    this.active=new Map();
  }
  load(id){
    if(this.active.has(id))return this.active.get(id);
    const r=this.sql.exec('SELECT data,seq FROM realms WHERE id=?',id).one();
    const st=JSON.parse(r.data);const record={state:{...st,cells:this.cells.map(c=>land(c,id))},seq:r.seq};
    this.active.set(id,record);return record;
  }
  save(s,seq){this.sql.exec('UPDATE realms SET data=?,seq=? WHERE id=?',stringify(core(s)),seq,s.kingdomId);}
  setTile(i,c){
    const geometry=tileGeometry(c),changed=this.navigationKeys[i]!==geometry;
    this.navigationKeys[i]=geometry;
    this.cells[i]=c;this.sql.exec('INSERT OR REPLACE INTO tiles VALUES (?,?)',i,stringify(c));
    for(const [id,r] of this.active){r.state.cells[i]=land(c,id);if(changed)invalidateNavigation(r.state);}
  }
  assignCapital(){
    const available=i=>!this.cells[i].owner&&this.cells[i].terrain!=='agua'&&!this.cells[i].boss&&this.cells.every((c,j)=>!c.owner||W.distance(i,j)>4);
    for(const i of [W.id(19,19),W.id(11,19),W.id(19,11),W.id(11,11)])if(available(i))return i;
    for(let r=3;r<W.size-3;r+=5)for(let q=3;q<W.size-3;q+=5){const i=W.id(q,r);if(available(i))return i;}
    return -1;
  }
  create(url){
    if(this.sql.exec('SELECT COUNT(*) AS n FROM realms').one().n>=64)return deny('Mundo lleno',429);
    const capital=this.assignCapital();
    if(capital<0)return deny('La frontera está poblada',429);
    const id=crypto.randomUUID(),token=crypto.randomUUID(),now=Date.now();
    const name=clipped(url.searchParams.get('name'),24)||'Viajero', realm=clipped(url.searchParams.get('realm'),30)||('Corona de '+name);
    const faction=url.searchParams.get('faction')==='moro'?'moro':'cristiano';
    const difficulty=['facil','normal','dificil'].includes(url.searchParams.get('difficulty'))?url.searchParams.get('difficulty'):'normal';
    const color=/^#[0-9a-f]{6}$/i.test(url.searchParams.get('color'))?url.searchParams.get('color'):'#c7a355';
    const s=W.create(seed,{capital,home:W.center(capital),tutorial:true,faction,difficulty,duration,mapType:'peninsula'});
    Object.assign(s,{kingdomId:id,capital,pos:capital,identity:{...s.identity,name,realm,faction,color},foundedAt:now});
    Object.assign(s.player,W.center(capital));
    this.sql.exec('INSERT INTO realms VALUES (?,?,?,?,?,?,?,?)',id,token,realm,faction,capital,stringify(core(s)),0,now);
    const changed=[];
    this.cells.forEach((c,i)=>{
      if(W.distance(capital,i)>2||c.owner||c.terrain==='agua'||c.boss)return;
      const tile={...c,owner:id,owned:false};
      this.setTile(i,tile);changed.push(i);
    });
    this.broadcastLand(changed);this.refreshOthers();
    return new Response(null,{status:201,headers:{'Cache-Control':'no-store','Set-Cookie':'koa_crown='+token+'; Path=/api/v3/; HttpOnly; SameSite=Strict; Max-Age=2592000'+(url.protocol==='https:'?'; Secure':'')}});
  }
  directory(me){
    return splitStates(this.sql).filter(r=>r.id!==me).map(r=>{
      const t=this.relation(me,r.id);
      let relation=t?.kind||'neutral';
      if(relation==='truce'&&Date.now()-t.since>=120000)relation='neutral';
      if(relation==='offer'||relation==='tradeOffer')relation=t.sender===me?(relation==='offer'?'offered':'tradeOffered'):relation;
      return {...r,relation};
    });
  }
  relation(a,b){const pair=[a,b].sort();return this.sql.exec('SELECT * FROM treaties WHERE a=? AND b=?',...pair).toArray()[0];}
  diplomacy(s,m){
    const target=m.point?.target,id=s.kingdomId;
    if(typeof target!=='string'||target===id||!this.sql.exec('SELECT id FROM realms WHERE id=?',target).toArray().length)return 'Reino desconocido.';
    const other=this.load(target),dst=other.state,t=this.relation(id,target),now=Date.now(),key=m.key;
    const set=(kind,objective=null)=>this.sql.exec('INSERT OR REPLACE INTO treaties VALUES (?,?,?,?,?,?)',...[id,target].sort(),kind,id,now,objective);
    if(key==='offer'||key==='trade'){if(t&&!['truce','neutral','trade','ally'].includes(t.kind))return 'Ya existe un acuerdo pendiente.';set(key==='offer'?'offer':'tradeOffer');}
    else if(key==='accept'||key==='acceptTrade'){if(t?.kind!==(key==='accept'?'offer':'tradeOffer')||t.sender===id)return 'Falta una oferta del otro reino.';set(key==='accept'?'ally':'trade');}
    else if(key==='war'){
      if(now-s.foundedAt<duration*2000||now-dst.foundedAt<duration*2000||['ally','war'].includes(t?.kind)||(t?.kind==='truce'&&now-t.since<120000)||!this.ctx.getWebSockets(target).some(ws=>ws.readyState===1))return 'Protección de principiantes, tregua, alianza o reino ausente.';
      if(!['RESOLVED','RECOVERY','COMPLETED'].includes(s.war?.phase)||!['RESOLVED','RECOVERY','COMPLETED'].includes(dst.war?.phase))return 'El primer asedio protege a ambos reinos.';
      set('war');
    }else if(key==='occupy'){
      const cell=this.cells[m.i];
      if(t?.kind!=='war'||now-t.since<30000||!this.ctx.getWebSockets(target).some(ws=>ws.readyState===1)||W.distance(s.pos,m.i)>1||cell.owner!==target||m.i===dst.capital||!s.war?.units?.some(u=>u.side==='ally'&&u.hp>0)||s.stock.food<2)return 'No se cumplen las condiciones de ocupación.';
      if(cell.besieger&&cell.besieger!==id)return 'Parcela disputada.';
      if(cell.besieger&&now-cell.since<60000)return 'Ocupación en curso.';
      s.stock.food-=2;
      if(cell.besieger){this.setTile(m.i,{...cell,owner:id,besieger:null,since:null});}
      else this.setTile(m.i,{...cell,besieger:id,since:now});
      this.broadcastLand([m.i]);
    }else if(key==='peace'){if(t?.kind!=='war')return 'No hay guerra.';set('truce');const cleared=[];this.cells.forEach((c,i)=>{if((c.owner===target&&c.besieger===id)||(c.owner===id&&c.besieger===target)){this.setTile(i,{...c,besieger:null,since:null});cleared.push(i);}});this.broadcastLand(cleared);}
    else if(key==='purchase'||key==='gift'){
      if(!['ally','trade'].includes(t?.kind))return 'Hace falta un acuerdo aceptado.';
      if(key==='purchase'){
        if(s.gold<2||dst.stock.wood<1||Object.values(s.stock).reduce((a,b)=>a+b,0)>=W.capacity(s))return 'La compra exige madera, dos oros y espacio.';
        s.gold-=2;dst.gold+=2;dst.stock.wood--;s.stock.wood++;
      }else{
        if(!s.stock.food||Object.values(dst.stock).reduce((a,b)=>a+b,0)>=W.capacity(dst))return 'Faltan víveres o espacio.';
        s.stock.food--;dst.stock.food++;
      }
      this.save(dst,other.seq);this.notifyRealm(target);
    }else return 'Orden diplomática desconocida.';
    this.refreshOthers();return 'Orden diplomática registrada.';
  }
  clock(now){const elapsed=(now-this.epoch)/1000;return {day:Math.floor(elapsed/duration)+1,elapsed:elapsed%duration,duration};}
  peers(ws){
    const a=ws.deserializeAttachment();
    return this.ctx.getWebSockets().filter(c=>c!==ws&&c.readyState===1).map(c=>c.deserializeAttachment()).filter(b=>W.distance(a.pos,b.pos)<=10)
      .map(({id,name,x,y,pos,attack})=>({id,kingdomId:id,name,x,y,pos,attack:attack&&Date.now()-attack<500?attack:undefined}));
  }
  notifyRealm(id){
    const r=this.load(id);
    for(const ws of this.ctx.getWebSockets(id))send(ws,{type:'patch',realm:{...core(r.state),kingdoms:this.directory(id),globalCalendar:this.clock(Date.now())},cells:[],peers:this.peers(ws)});
  }
  refreshOthers(){for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();send(ws,{type:'patch',realm:{kingdoms:this.directory(a.id)},cells:[],peers:this.peers(ws)});}}
  broadcastLand(indices){
    if(!indices.length)return;
    for(const ws of this.ctx.getWebSockets()){const {id}=ws.deserializeAttachment();send(ws,{type:'patch',cells:indices.map(i=>[i,land(this.cells[i],id)]),peers:this.peers(ws)});}
  }
  fetch(req){
    const url=new URL(req.url),token=/\bkoa_crown=([a-f0-9-]{36})\b/.exec(req.headers.get('Cookie')||'')?.[1]||'';
    const row=this.sql.exec('SELECT id FROM realms WHERE token=?',token).toArray()[0];
    if(url.pathname==='/api/v3/session'&&req.method==='POST')return row?deny('Sesión recuperada',200):this.create(url);
    if(url.pathname!=='/api/v3/world')return deny('Ruta desconocida',404);
    if(!row)return deny('Sesión requerida',401);
    if(req.headers.get('Upgrade')!=='websocket')return deny('WebSocket requerido',426);
    if(this.ctx.getWebSockets().filter(w=>w.readyState===1).length>=limit)return deny('Mundo lleno',429);
    const id=row.id,r=this.load(id),s=r.state;
    for(const old of this.ctx.getWebSockets(id)){this.checkpoint(old);old.close(1000,'Nueva conexión');}
    const [client,ws]=Object.values(new WebSocketPair()),now=Date.now();
    this.ctx.acceptWebSocket(ws,[id]);const attachment={id,name:s.identity.name,seq:r.seq,last:now-125,sim:now,moved:0,stamp:now,pos:s.pos,x:s.player.x,y:s.player.y};ws.serializeAttachment(attachment);
    send(ws,{type:'welcome',seq:r.seq,state:{...s,kingdoms:this.directory(id),globalCalendar:this.clock(now)},peers:this.peers(ws)});
    this.refreshOthers();return new Response(null,{status:101,webSocket:client});
  }
  checkpoint(ws){
    const a=ws.deserializeAttachment(),r=this.active.get(a.id);
    if(r&&a.seq===r.seq)this.save(r.state,r.seq);
  }
  webSocketClose(ws,code){this.checkpoint(ws);if(code!==1006)ws.close();this.refreshOthers();}
  webSocketMessage(ws,raw){
    if(typeof raw!=='string'||raw.length>1500){ws.close(1009,'Mensaje excesivo');return;}
    let m;try{m=JSON.parse(raw);}catch{return;}
    const a=ws.deserializeAttachment(),now=Date.now(),r=this.load(a.id),s=r.state;
    if(!m||!Number.isSafeInteger(m.seq)||m.seq<=Math.max(r.seq,a.seq)||ws.readyState!==1)return;
    if(m.type==='move'&&now-a.moved<110)return;
    if(m.type==='sync'&&now-a.sim<650)return;
    if(m.type==='chat'){
      if(typeof m.text!=='string'||!m.text.trim()||now-(a.chat||0)<700)return;
      a.chat=now;r.seq=a.seq=m.seq;ws.serializeAttachment(a);
      for(const to of this.ctx.getWebSockets())send(to,{type:'chat',name:a.name,text:m.text.trim().slice(0,180)});return;
    }
    if(m.type==='move'){
      if(!Number.isFinite(m.dx)||!Number.isFinite(m.dy))return;
    }else if(m.type==='action'){
      if(now-(a.action||0)<120||!Number.isInteger(m.i)||!this.cells[m.i])return;
      if(m.action!=='diplomacy'&&!supported.has(m.action))return;
      if(m.key!=null&&!['string','number'].includes(typeof m.key))return;
      if(m.point&&m.action!=='diplomacy'&&(!Number.isFinite(m.point.x)||!Number.isFinite(m.point.y)||!Number.isFinite(m.point.rotation??0)))return;
      if(m.action==='gather'&&!m.point)return;
      a.action=now;
    }else if(m.type!=='sync')return;
    const dt=Math.max(0,Math.min(3,(now-a.sim)/1000)),sim=dt>=.65;
    const compare=sim||m.type==='action',before=compare?s.cells.map(stringifyCell):null;
    let message='';
    if(sim){W.tick(s,dt);a.sim=now;}
    if(m.type==='move'){W.move(s,m.dx,m.dy,Math.min(.25,(now-(a.moved||now-125))/1000),m.sprint===true);a.moved=now;}
    if(m.type==='action'){
      if(m.action==='diplomacy')message=this.diplomacy(s,m);
      else if(this.cells[m.i].owner&&this.cells[m.i].owner!==a.id&&!['buy','sell','eat','drink','order','recruit'].includes(m.action))message='Este terreno pertenece a otro reino.';
      else if(m.action==='tax'){
        if([0,1,2].includes(m.key)&&s.cells.some(c=>c.owned&&c.structures.some(site=>site.key==='hall'))){s.tax=m.key;message='Tributo actualizado.';}
      }else message=W.act(s,m.i,m.action,m.key,m.point);
    }
    const changed=[];
    if(before)for(const [i,c] of s.cells.entries()){
      if(before[i]===stringifyCell(c))continue;
      const old=this.cells[i];if(old.owner&&old.owner!==a.id)continue;
      this.setTile(i,{...c,owner:c.owned?a.id:null,owned:false});changed.push(i);
    }
    const swing=m.type==='action'&&m.action==='strike'&&['Golpe certero.','No hay enemigos al alcance.'].includes(message);
    if(swing)a.attack=now;
    r.seq=a.seq=m.seq;
    if(m.type==='action'||changed.length||now-a.stamp>=checkpointInterval||s.war?.phase!==a.phase){this.save(s,r.seq);a.stamp=now;}
    a.phase=s.war?.phase;Object.assign(a,{x:s.player.x,y:s.player.y,pos:s.pos});ws.serializeAttachment(a);
    this.broadcastLand(changed);
    const realm=(sim||m.type==='action')?{...core(s),globalCalendar:this.clock(now)}:{pos:s.pos,player:s.player};
    send(ws,{type:'patch',realm,cells:[],peers:this.peers(ws),message});
    if(m.type==='move'||swing)for(const other of this.ctx.getWebSockets())if(other!==ws&&W.distance(other.deserializeAttachment().pos,s.pos)<=11)send(other,{type:'presence',peers:this.peers(other)});
  }
}
function stringifyCell(c){return JSON.stringify(c);}
