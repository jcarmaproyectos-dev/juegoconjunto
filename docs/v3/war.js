import {center,indexAt,size,axial} from './world.js';
import {findHexPath} from './hex.js';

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
    const valid=ground(s,x,y)&&ground(s,x,y)!=='agua';
    addUnit(s,'enemy',kind,valid?x:w.home.x+30,valid?y:w.home.y);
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
  else target.hp=Math.max(0,target.hp-power);
}
function barrier(s,x,y){
  const i=indexAt(x,y);
  return s.cells[i]?.structures?.find(t=>t.hp!==0&&!(t.key==='gate'&&t.open)&&Math.abs(x-t.x)<18&&Math.abs(y-t.y)<15);
}
function navigate(s,u,target,dt){
  const speed=weapons[u.kind].speed*dt;
  let destination=target;
  const here=indexAt(u.x,u.y),there=indexAt(target.x,target.y);
  if(here!==there&&here>=0&&there>=0){
    if(!u.route||u.route[0]!==here||u.route.at(-1)!==there){
      u.route=findHexPath(axial(here),axial(there),h=>h.q>=0&&h.r>=0&&h.q<size&&h.r<size&&s.cells[h.r*size+h.q].terrain!=='agua').map(h=>h.r*size+h.q);
    }
    if(u.route.length<2)return;
    destination=center(u.route[1]);
  }
  const dx=destination.x-u.x,dy=destination.y-u.y,d=Math.hypot(dx,dy);if(!d)return;
  const step=Math.min(d,speed);
  for(const angle of [0,.48,-.48,1.05,-1.05]){
    const a=Math.atan2(dy,dx)+angle,x=u.x+Math.cos(a)*step,y=u.y+Math.sin(a)*step;
    const t=ground(s,x,y);if(!t||t==='agua')continue;
    const block=barrier(s,x,y);
    if(block){
      if(angle===0&&u.side==='enemy'&&forts[block.key]){
        block.maxHp??=forts[block.key];block.hp??=block.maxHp;attack(s,u,block,weapons[u.kind].power);return;
      }
      continue;
    }
    u.x=x;u.y=y;u.facing=dx<0?-1:1;break;
  }
}
function stepUnits(s,dt){
  const w=s.war;
  w.shots=w.shots.filter(p=>(p.life-=dt)>0);
  w.strikeDelay=Math.max(0,w.strikeDelay-dt);
  const hostile=w.units.filter(u=>u.side==='enemy'&&u.hp>0);
  for(const u of w.units){
    if(u.hp<=0)continue;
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
    if(canFight&&opponent&&separation(u,opponent)<=range)attack(s,u,opponent,stats.power*(u.side==='enemy'?.65:1));
    else if(u.side==='enemy'&&s.player.health>15&&separation(u,s.player)<=Math.min(range,45)){
      if(u.cooldown<=0){
        u.cooldown=1.1;
        s.player.health=Math.max(15,s.player.health-stats.power*.42);
      }
    }else if(u.side==='enemy'&&separation(u,w.home)<=range)attack(s,u,w.home,stats.power*(w.difficulty==='facil'?.42:.65));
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
  for(const recruit of w.queue.filter(v=>v.time<=0))addUnit(s,'ally',recruit.kind,w.home.x-24,w.home.y+w.units.filter(u=>u.side==='ally').length*8);
  w.queue=w.queue.filter(v=>v.time>0);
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
    if(kind!=='militia'&&!s.cells.some(c=>c.owned&&c.structures.some(t=>t.key==='barracks'&&t.hp!==0)))return 'Construye un cuartel para especialistas.';
    if(s.pop-s.strategy.soldiers<=1||s.stock.food<stats.food||s.gold<stats.gold||s.stock.tools<1)return 'Se necesita un colono disponible, herramienta, víveres y oro.';
    s.stock.tools--;s.stock.food-=stats.food;s.gold-=stats.gold;s.strategy.soldiers++;w.queue.push({kind,time:5});return 'Comienza el entrenamiento (5 s).';
  }
  if(action==='demobilize'){
    const i=w.units.findIndex(u=>u.side==='ally');if(i<0||inBattle(s))return 'No hay tropas disponibles para licenciar.';
    w.units.splice(i,1);s.strategy.soldiers=Math.max(0,s.strategy.soldiers-1);return 'El soldado vuelve a trabajar.';
  }
  if(action==='order'){
    if(!['move','defend','retreat','attack','follow'].includes(key)||!Number.isFinite(p?.x)||!Number.isFinite(p.y)||!Array.isArray(p.ids)||p.ids.length>128||!ground(s,p.x,p.y)||ground(s,p.x,p.y)==='agua')return 'Orden inválida.';
    let n=0;
    for(const u of w.units)if(u.side==='ally'&&p.ids.includes(u.id)){
      u.order=key;u.goal=key==='retreat'?{x:w.home.x-40,y:w.home.y}:{x:p.x,y:p.y};u.targetId=p.targetId??null;n++;
    }
    return n?'Orden recibida.':'Selecciona una unidad propia.';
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
    const sites=s.cells[i]?.owned?s.cells[i].structures:[];
    const point=p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?p:s.player;
    const site=sites.filter(t=>action==='gate'?t.key==='gate':Number.isFinite(t.hp)&&t.hp<t.maxHp).sort((a,b)=>separation(a,point)-separation(b,point))[0];
    if(!site||separation(site,s.player)>100)return 'Acércate a la estructura correspondiente.';
    if(action==='gate'){if(!site.hp)return 'Repara la puerta.';site.open=!site.open;return site.open?'Puerta abierta.':'Puerta cerrada.';}
    if(s.stock.wood<2||s.stock.stone<1||w.combatTime<(site.repairAt??0))return 'Reparación en espera. Coste: 2 maderas y 1 piedra.';
    s.stock.wood-=2;s.stock.stone--;site.hp=Math.min(site.maxHp,site.hp+30);site.repairAt=w.combatTime+(inBattle(s)?3:0);return 'Estructura reparada.';
  }
  return null;
}
