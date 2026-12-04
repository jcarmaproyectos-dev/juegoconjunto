import {center,indexAt} from './world.js';
import {siteDistance} from './fortifications.js';
import {findRoute,collisionAt,clearSegment,nearestWalkable,navigationStamp,invalidateNavigation,authorizedGateAt} from './navigation.js';

const weapons={
  militia:{hp:42,power:8,range:25,speed:30,food:2,gold:2},
  archer:{hp:32,power:6,range:115,speed:28,food:3,gold:3},
  guard:{hp:65,power:12,range:33,speed:24,food:4,gold:4},
  scout:{hp:19,power:3,range:22,speed:34},captain:{hp:88,power:9,range:30,speed:22}
};
export const forts={wall:100,palisade:58,gate:84,tower:110,barracks:120,keep:200};
const militaryPhases=['SCOUTING','WAVE_ONE','WAVE_TWO','ENEMY_CAPTAIN'];
export const inBattle=s=>militaryPhases.includes(s.war?.phase);
const objectives={
  NOT_STARTED:'Funda una aldea. Reúne madera, piedra y víveres; levanta una granja y viviendas.',
  WARNING:'Prepara la defensa del reino. Levanta una empalizada y recluta una milicia.',
  PREPARATION:'Los vigías esperan un ataque desde el este. Sitúa a tus tropas cerca del campamento.',
  SCOUTING:'Intercepta a los exploradores antes de que alcancen el campamento.',
  WAVE_ONE:'Defiende el campamento de la primera compañía de infantería.',
  WAVE_TWO:'Los arqueros alcanzan la retaguardia. Dirige tus defensores contra ellos.',
  ENEMY_CAPTAIN:'Derrota al capitán y a su escolta para levantar el asedio.',
  RESOLVED:'Atiende a los supervivientes. Mañana llegará una embajada.',
  RECOVERY:'Organiza la reconstrucción y decide el futuro diplomático de tu reino.',
  COMPLETED:'Gobierna tus tierras, comercia y establece pactos con otros reinos.'
};
const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ground=(s,x,y)=>s.cells[indexAt(x,y)]?.terrain;
function record(s,text){
  s.war.log.push({day:s.day,text});
  if(s.war.log.length>48)s.war.log.shift();
}
export function initWar(s,options={}){
  if(s.war){
    if(options.home&&s.war.phase==='NOT_STARTED'&&!s.war.units.length)s.war.home={...options.home};
    return s.war;
  }
  const faction=['moro','andalusi'].includes(options.faction||s.faction)?'moro':'cristiano';
  const skip=options.tutorial===false||s.day>1;
  s.war={clock:0,duration:Math.min(3600,Math.max(120,Number(options.duration)||720)),phase:skip?'COMPLETED':'NOT_STARTED',
    startedDay:s.day,faction,difficulty:['facil','normal','dificil'].includes(options.difficulty)?options.difficulty:'normal',
    home:options.home||center(s.capital??s.pos),baseHp:120,units:[],shots:[],queue:[],log:[],serial:0,
    fallen:0,defeated:0,phaseAge:0,relief:false,result:null,strikeDelay:0,combatTime:0};
  record(s,'Estas tierras serán el comienzo de nuestro reino. Levantemos un asentamiento.');
  return s.war;
}
export function warInfo(s){
  const w=s.war;
  const period=['Amanecer','Mañana','Mediodía','Tarde','Atardecer','Noche'][Math.min(5,Math.floor(w.clock/w.duration*6))];
  return {day:s.day,period,phase:w.phase,remaining:Math.max(0,Math.ceil(w.phase==='PREPARATION'?w.preparation-w.phaseAge:w.duration-w.clock)),objective:objectives[w.phase],attacker:w.faction==='moro'?'Mesnada de Valdehierro':'Compañía de la Alcazaba'};
}
function addUnit(s,side,kind,x,y){
  const w=s.war,stats=weapons[kind];
  const hp=side==='enemy'?Math.round(stats.hp*(w.scale||1)*.8):stats.hp;
  const u={id:++w.serial,kind,side,x,y,hp,maxHp:hp,morale:100,facing:side==='ally'?1:-1,order:'defend',goal:{x,y},cooldown:0};
  if(kind==='captain')u.name=w.faction==='moro'?'Lope de Valdehierro':'Nadir de la Alcazaba';
  w.units.push(u);return u;
}
function spawn(s,phase){
  const w=s.war;w.phase=phase;w.phaseAge=0;
  if(phase==='SCOUTING')w.battleStart=w.combatTime;
  let party=phase==='SCOUTING'?['scout','scout']:phase==='WAVE_ONE'?['militia','militia','militia']:phase==='WAVE_TWO'?['militia','archer','militia']:['captain','guard'];
  if(w.scale>1.12&&phase!=='SCOUTING')party=[...party,'militia'];
  const candidates=[0,Math.PI/4,-Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2];
  const angle=candidates.find(a=>{for(let r=40;r<=190;r+=20){const t=ground(s,w.home.x+r*Math.cos(a),w.home.y+r*Math.sin(a));if(!t||t==='agua')return false;}return true;})??0;
  party.forEach((kind,i)=>{
    const x=w.home.x+Math.cos(angle)*175-Math.sin(angle)*12*i,y=w.home.y+Math.sin(angle)*175+Math.cos(angle)*12*i;
    const away=(px,py)=>indexAt(px,py)!==indexAt(w.home.x,w.home.y);
    const spawnPoint=freeSpawn(s,{x,y},'enemy',i,away)
      ||freeSpawn(s,{x:w.home.x+Math.cos(angle)*245,y:w.home.y+Math.sin(angle)*245},'enemy',i,away);
    if(spawnPoint)addUnit(s,'enemy',kind,spawnPoint.x,spawnPoint.y);
  });
  record(s,objectives[phase]);
}
function finish(s,win){
  const w=s.war;if(w.result)return;
  const lost=win?0:Math.min(6,Math.floor(s.stock.food/3)),reward=win?6:0;
  s.stock.food-=lost;s.gold+=reward;
  if(!win){
    const c=s.cells[indexAt(w.home.x,w.home.y)];
    const site=c?.structures?.[0];if(site){site.maxHp??=60;site.hp=Math.max(1,(site.hp??site.maxHp)-18);}
  }
  w.result={seconds:Math.round(w.combatTime-(w.battleStart??0)),outcome:win?'victory':'defeat',day:s.day,fallen:w.fallen,defeated:w.defeated,loot:lost,gold:reward};
  w.units=w.units.filter(u=>u.side==='ally'&&u.hp>0);
  w.phase=s.day-w.startedDay>=2?'RECOVERY':'RESOLVED';w.phaseAge=0;
  record(s,win?'Victoria. La compañía se retira y entrega seis oros.':'El campamento ha sido saqueado. Los supervivientes preparan la reconstrucción.');
}
function attack(s,u,target,power){
  if(u.cooldown>0)return;
  u.cooldown=u.kind==='archer'?1.5:1.05;
  if(u.kind==='archer')s.war.shots.push({x:u.x,y:u.y,tx:target.x,ty:target.y,life:.45});
  if(target===s.war.home)s.war.baseHp=Math.max(0,s.war.baseHp-power);
  else {
    target.hp=Math.max(0,target.hp-power);
    if(target.hp===0&&forts[target.key])invalidateNavigation(s);
  }
}
// A unit's orders survive a save; paths depend on the current obstacles and are rebuilt.
const routes=new WeakMap();
const warLastNotice=s=>s.war.log.at(-1)?.text;
export function militaryNavigation(unit){
  const n=routes.get(unit);
  return n?{points:n.points.slice(n.cursor),goal:n.goal,status:n.status,stuck:n.stuck,replans:n.replans}:null;
}
const navOpts=side=>({side,radius:5});
function freeSpawn(s,origin,side,offset=0,allows=()=>true){
  const options=navOpts(side==='ally'?'civilian':side);
  for(let ring=0;ring<7;ring++){
    const r=ring*12;
    for(let i=0;i<(ring?12:1);i++){
      const a=i*Math.PI/6+offset*.9, x=origin.x+r*Math.cos(a),y=origin.y+r*Math.sin(a);
      if(allows(x,y)&&!collisionAt(s,x,y,options)&&s.war.units.every(u=>!u.hp||Math.hypot(u.x-x,u.y-y)>=12))return {x,y};
    }
  }
  return null;
}
function canStep(s,u,destination,options){
  if(!clearSegment(s,u,destination,options))return false;
  const dx=destination.x-u.x,dy=destination.y-u.y,d2=dx*dx+dy*dy;
  // Sweep against nearby troops as well as solid terrain; overlapping legacy troops may separate.
  return s.war.units.every(v=>{
    if(v===u||v.hp<=0)return true;
    const ax=v.x-u.x,ay=v.y-u.y,along=Math.max(0,Math.min(1,(ax*dx+ay*dy)/(d2||1)));
    if(ax*ax+ay*ay<100)return separation(destination,v)>separation(u,v);
    return (ax-along*dx)**2+(ay-along*dy)**2>=100;
  });
}
function navigate(s,u,target,dt){
  if(!dt)return;
  const options=navOpts(u.side),revision=navigationStamp(s);
  let n=routes.get(u);
  if(!n){n={replans:0,stuck:0,retry:0,warned:false,stamp:null};routes.set(u,n);}
  n.retry=Math.max(0,n.retry-dt);
  if(!n.goal||separation(n.goal,target)>14||n.stamp!==revision||((n.stuck>=1.2||n.status==='blocked')&&!n.retry)){
    const plan=findRoute(s,u,target,options);
    n.goal={x:target.x,y:target.y};n.stamp=revision;n.points=plan.points;n.cursor=0;
    n.blocker=plan.blocker?.site??plan.blocker;n.reached=plan.reached;n.replans++;n.stuck=0;
    n.retry=2+(u.id%5)*.2;n.status='following';
  }
  while(n.cursor<n.points.length&&separation(n.points[n.cursor],u)<2)n.cursor++;
  const waypoint=n.points[n.cursor];
  if(!waypoint){
    const block=n.blocker;
    if(u.side==='enemy'&&block&&forts[block.key]&&block.hp!==0&&siteDistance(block,u.x,u.y)<=Math.max(weapons[u.kind].range,30)){
      block.maxHp??=forts[block.key];block.hp??=block.maxHp;
      attack(s,u,block,weapons[u.kind].power);
      n.status='breaching';if(!block.hp)n.stamp=null;
    }else{
      n.status=n.reached?'arrived':'blocked';
      if(!n.reached&&!n.warned&&u.side==='ally'){
        n.warned=true;
        const notice='Destino inaccesible. La unidad espera en el último paso transitable.';
        if(warLastNotice(s)!==notice)record(s,notice);
      }
    }
    return;
  }
  const angle=Math.atan2(waypoint.y-u.y,waypoint.x-u.x);
  const step=Math.min(separation(u,waypoint),weapons[u.kind].speed*dt);
  // A consistent passing side avoids two approaching troops mirroring one another indefinitely.
  const turns=n.stuck>.55?[0,.45,-.45,.95,-.95,1.48,-1.48,2.05,-2.05,2.6,-2.6]:[0,.45,-.45,.95,-.95,1.48,-1.48];
  for(const stride of [step,step*.45])for(const turn of turns){
    const next={x:u.x+stride*Math.cos(angle+turn),y:u.y+stride*Math.sin(angle+turn)};
    if(!canStep(s,u,next,options))continue;
    if(u.side==='ally'){
      const gate=authorizedGateAt(s,next.x,next.y,{radius:5});
      if(gate&&!gate.open){gate.open=true;invalidateNavigation(s);}
    }
    u.facing=next.x<u.x?-1:1;
    const progress=separation(u,waypoint)-separation(next,waypoint);
    u.x=next.x;u.y=next.y;u.moving=true;
    n.stuck=progress>.12*stride?0:n.stuck+dt;return;
  }
  n.stuck+=dt;n.status='waiting';
}
function formationGoals(s,units,anchor){
  const options=navOpts('ally'),cols=Math.ceil(Math.sqrt(units.length)),rows=Math.ceil(units.length/cols);
  const occupied=[];
  return units.map((u,i)=>{
    const desired={x:anchor.x+(i%cols-(cols-1)/2)*22,y:anchor.y+(Math.floor(i/cols)-(rows-1)/2)*22};
    for(let ring=0;ring<5;ring++)for(let j=0;j<(ring?8:1);j++){
      const a=j*Math.PI/4,p={x:desired.x+Math.cos(a)*ring*14,y:desired.y+Math.sin(a)*ring*14};
      if(!collisionAt(s,p.x,p.y,options)&&occupied.every(v=>separation(v,p)>=13)){occupied.push(p);return p;}
    }
    const p=nearestWalkable(s,desired,options);
    if(p&&occupied.every(v=>separation(v,p)>=13)){occupied.push(p);return p;}
    return desired;
  });
}
function stepUnits(s,dt){
  const w=s.war;
  w.shots=w.shots.filter(p=>(p.life-=dt)>0);
  w.strikeDelay=Math.max(0,w.strikeDelay-dt);
  const hostile=w.units.filter(u=>u.side==='enemy'&&u.hp>0);
  for(const u of w.units){
    if(u.hp<=0)continue;
    u.moving=false;
    u.cooldown=Math.max(0,u.cooldown-dt);const stats=weapons[u.kind];
    const opponents=w.units.filter(v=>v.side!==u.side&&v.hp>0);
    const ordered=opponents.find(v=>v.id===u.targetId);
    const nearest=opponents.sort((a,b)=>separation(a,u)-separation(b,u))[0];
    const opponent=ordered||nearest,range=stats.range;
    let goal=u.order==='follow'?s.player:u.goal;
    if(u.side==='enemy')goal=w.home;
    const pursue=opponent&&(u.side==='enemy'||u.order==='attack'||(u.order==='defend'&&separation(opponent,u.goal)<135)||u.order==='follow');
    if(pursue&&separation(u,opponent)<165)goal=opponent;
    const canFight=u.order!=='retreat'&&u.order!=='move';
    if(canFight&&opponent&&separation(u,opponent)<=range&&clearSegment(s,u,opponent,{side:'enemy',radius:1}))attack(s,u,opponent,stats.power*(u.side==='enemy'?.65:1));
    else if(u.side==='enemy'&&s.player.health>15&&separation(u,s.player)<=Math.min(range,45)&&clearSegment(s,u,s.player,{side:'enemy',radius:1})){
      if(u.cooldown<=0){
        u.cooldown=1.1;
        s.player.health=Math.max(15,s.player.health-stats.power*.42);
      }
    }else if(u.side==='enemy'&&separation(u,w.home)<=range&&clearSegment(s,u,w.home,{side:'enemy',radius:1}))attack(s,u,w.home,stats.power*(w.difficulty==='facil'?.42:.65));
    else if(goal&&separation(u,goal)>5)navigate(s,u,goal,dt);
    else if(u.side==='ally'&&u.order==='move')u.order='defend';
    u.morale=Math.round(100*u.hp/u.maxHp);
  }
  if(hostile.length&&Math.floor(w.combatTime/1.5)!==Math.floor((w.combatTime+dt)/1.5)){
    for(const cell of s.cells){
      if(!cell.owned)continue;
      for(const tower of cell.structures){
        if(tower.key!=='tower'||tower.hp===0)continue;
        const enemy=hostile.find(u=>u.hp>0&&separation(tower,u)<145);
        if(!enemy)continue;
        enemy.hp=Math.max(0,enemy.hp-7);
        w.shots.push({x:tower.x,y:tower.y,tx:enemy.x,ty:enemy.y,life:.45});
      }
    }
  }
  w.combatTime+=dt;
  for(const u of w.units.filter(u=>u.hp<=0)){
    if(u.side==='ally'){w.fallen++;s.pop=Math.max(1,s.pop-1);s.strategy.soldiers=Math.max(0,s.strategy.soldiers-1);}
    else w.defeated++;
  }
  w.units=w.units.filter(u=>u.hp>0);
}
export function warStep(s,dt){
  const w=s.war;
  w.phaseAge+=dt;
  for(const recruit of w.queue)recruit.time-=dt;
  w.queue=w.queue.filter(recruit=>{
    if(recruit.time>0)return true;
    const barracks=recruit.origin||w.home;
    const spot=freeSpawn(s,{x:barracks.x-24,y:barracks.y},'ally',w.serial);
    if(!spot){recruit.time=2;return true;}
    addUnit(s,'ally',recruit.kind,spot.x,spot.y);return false;
  });
  if(w.units.length||w.shots.length||w.strikeDelay)stepUnits(s,dt);
  if(w.phase==='NOT_STARTED'&&w.clock>=w.duration*2/3){w.phase='WARNING';record(s,'¡Mi señor! Una compañía rival llegará mañana. Prepara la defensa del reino.');}
  if((w.phase==='NOT_STARTED'||w.phase==='WARNING')&&s.day>w.startedDay){
    w.phase='PREPARATION';w.phaseAge=0;
    w.preparation=Math.min(w.duration*.2,w.difficulty==='facil'?120:90);
    w.scale=(w.difficulty==='facil'?.7:w.difficulty==='dificil'?1.1:.9)+Math.min(.2,Math.max(0,s.strategy.soldiers-2)*.04);
    record(s,'¡A las armas! Se aproxima la compañía rival.');
  }
  if(w.phase==='PREPARATION'&&w.phaseAge>=w.preparation)spawn(s,'SCOUTING');
  else if(inBattle(s)){
    if(w.baseHp<=0)finish(s,false);
    else if(!w.units.some(u=>u.side==='enemy')){
      const next=militaryPhases[militaryPhases.indexOf(w.phase)+1];
      if(next)spawn(s,next);else finish(s,true);
    }
  }else if(w.phase==='RESOLVED'&&s.day>=w.startedDay+2){w.phase='RECOVERY';record(s,'La embajada ha llegado. Repara los daños y recibe a sus enviados.');}
}
export function warAct(s,i,action,key,p){
  const w=s.war;
  if(action==='strike'){
    const enemy=w.units.filter(v=>v.side==='enemy'&&separation(s.player,v)<52&&v.hp>0).sort((a,b)=>separation(s.player,a)-separation(s.player,b))[0];
    if(!enemy)return 'No hay enemigos al alcance.';
    if(s.player.health<=15)return 'Estás herido. Deja que tus tropas cubran la retirada.';
    if(w.strikeDelay>0||s.player.stamina<2)return 'Recobra el aliento.';
    enemy.hp=Math.max(0,enemy.hp-(w.difficulty==='facil'?18:13));w.strikeDelay=.65;s.player.stamina-=2;return 'Golpe certero.';
  }
  if(action==='recruit'||action==='levy'){
    const kind=action==='levy'?'militia':key,stats=weapons[kind];if(!['militia','archer','guard'].includes(kind))return 'Unidad desconocida.';
    const barracks=s.cells.filter(c=>c.owned).flatMap(c=>c.structures)
      .filter(site=>site.key==='barracks'&&site.hp!==0)
      .sort((a,b)=>separation(a,s.player)-separation(b,s.player))[0];
    if(kind!=='militia'&&!barracks)return 'Construye un cuartel para especialistas.';
    if(s.pop-s.strategy.soldiers<=1||s.stock.food<stats.food||s.gold<stats.gold||s.stock.tools<1)return 'Se necesita un colono disponible, herramienta, víveres y oro.';
    s.stock.tools--;s.stock.food-=stats.food;s.gold-=stats.gold;s.strategy.soldiers++;const origin=barracks||w.home;
    w.queue.push({kind,time:5,origin:{x:origin.x,y:origin.y}});
    return 'Comienza el entrenamiento (5 s).';
  }
  if(action==='demobilize'){
    const i=w.units.findIndex(u=>u.side==='ally');if(i<0||inBattle(s))return 'No hay tropas disponibles para licenciar.';
    w.units.splice(i,1);s.strategy.soldiers=Math.max(0,s.strategy.soldiers-1);return 'El soldado vuelve a trabajar.';
  }
  if(action==='order'){
    if(!['move','defend','retreat','attack','follow'].includes(key)||!Number.isFinite(p?.x)||!Number.isFinite(p.y)||!Array.isArray(p.ids)||p.ids.length>128||!ground(s,p.x,p.y))return 'Orden inválida.';
    const troops=w.units.filter(u=>u.side==='ally'&&p.ids.includes(u.id));
    if(!troops.length)return 'Selecciona una unidad propia.';
    const anchor=key==='retreat'?{x:w.home.x-40,y:w.home.y}:p;
    // Match formation slots to the incoming column's ordering to avoid crossed paths.
    troops.sort((a,b)=>a.y-b.y||a.x-b.x);
    const goals=formationGoals(s,troops,anchor);
    for(let i=0;i<troops.length;i++){
      const u=troops[i],goal=goals[i];
      if(!goal)continue;
      routes.delete(u);u.order=key;u.goal=goal;u.targetId=p.targetId??null;
    }
    if(collisionAt(s,anchor.x,anchor.y,navOpts('ally')))return 'Orden recibida. La formación buscará el punto transitable más cercano.';
    return 'Orden recibida.';
  }
  if(action==='relief'){
    if(w.relief||w.phase==='COMPLETED')return 'El contrato de suministros ya no está disponible.';
    s.stock.tools+=2;s.stock.food+=4;w.relief=true;record(s,'Un convoy entrega dos herramientas y cuatro víveres.');return 'Contrato de emergencia recibido.';
  }
  if(action==='recover'){
    if(w.phase!=='RECOVERY')return 'La reconstrucción se convoca en la tercera jornada después del asedio.';
    w.baseHp=120;s.player.health=Math.max(s.player.health,60);w.phase='COMPLETED';for(const u of w.units)u.hp=u.maxHp;
    record(s,'El consejo reconstruye el campamento; la embajada abre las negociaciones.');return 'Consejo de reconstrucción completado.';
  }
  if(action==='repair'||action==='gate'){
    const point=p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?p:s.player;
    const reachable=[];
    for(const c of s.cells){
      if(!c.owned)continue;
      for(const site of c.structures){
        if((action==='gate'?site.key==='gate':Number.isFinite(site.hp)&&site.hp<site.maxHp)&&siteDistance(site,s.player.x,s.player.y)<=100)reachable.push(site);
      }
    }
    const site=reachable.sort((a,b)=>siteDistance(a,point.x,point.y)-siteDistance(b,point.x,point.y))[0];
    if(!site||siteDistance(site,point.x,point.y)>100)return 'Acércate a la estructura correspondiente.';
    if(action==='gate'){if(!site.hp)return 'Repara la puerta.';site.open=!site.open;invalidateNavigation(s);return site.open?'Puerta abierta.':'Puerta cerrada.';}
    if(s.stock.wood<2||s.stock.stone<1||w.combatTime<(site.repairAt??0))return 'Reparación en espera. Coste: 2 maderas y 1 piedra.';
    s.stock.wood-=2;s.stock.stone--;site.hp=Math.min(site.maxHp,site.hp+30);invalidateNavigation(s);site.repairAt=w.combatTime+(inBattle(s)?3:0);return 'Estructura reparada.';
  }
  return null;
}
