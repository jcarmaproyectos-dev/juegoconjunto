import {drawNavigationDebug} from './navigation-debug.js';
import {fortPlacement,isFortPiece,siteDistance} from './fortifications.js';
import {resourceIcon} from './resource-icons.js';
import {warehouse,badge} from './warehouse-ui.js';
import {pickup,paintPickups,clearPickups} from './field-feedback.js';
import * as W from './world.js';
import {draw,drawMinimap,drawBuildingPreview,dayPhase} from './map.js';
import {listSaves,loadSave,saveGame,deleteSave,exportSave,importSave,renameSave,restoreBackup} from './saves.js';
import {connectOnline} from './net.js';
import {realmInfo,marketPrice} from './strategy.js';
import {captureMissionAction,missionStatus,setMissionHints,updateMissions,updateWalkingMission,renderMissionJournal} from './missions.js';
import {enableAudio,setVolume,playCue} from './audio.js';
import {initWar,warInfo} from './war.js';
import {FACTIONS,WORLD_TYPES,BIOMES} from './iberia.js';
import {seasonFor} from './calendar.js';

const $=id=>document.getElementById(id);
const canvas=$('map'),dialog=$('dialog'),keys=new Set();
const toolList=[['land','⌖','Parcela'],['bag','▤','Inventario'],['build','⚒','Construir'],['market','⚖','Mercado'],['realm','♜','Reino'],['atlas','◇','Atlas']];
let game,slot,worldName='',mode='',net,peers=[],selected=0,tab='',zoom=1,strategic=false,pick;
let blueprint='house',ware='wood',placing=false,point=null,rotation=0,dirty=false,lastSave=0,sessionVersion=0;
let chat=[],nextFrame=0,cam=null,lastFrame=0,saveError='';
let workAnimation,pendingWork,displayedDay,helpOpen=false;
let shownPhase='',armySnapshot='',wallStroke=null,lastRouteWarning=null,edgeError='',statsKey='',lastStock='';
let menuVersion=0,drag=null,clockSpeed=1,selectedUnits=new Set(),pendingOrder='',clockDirty=0;
let pref={};
try{pref=JSON.parse(localStorage.getItem('ash-prefs-v3')||'{}')||{};}catch{}
const seedNumber=()=>crypto.getRandomValues(new Uint32Array(1))[0];
function el(parent,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;}
function btn(parent,text,fn,cls){const n=el(parent,'button',text,cls);n.type='button';n.onclick=async()=>{try{await fn();}catch(e){feedback(e.message);}};return n;}
function field(parent,label,value,type='text'){const l=el(parent,'label',label);const input=el(l,'input');input.type=type;input.value=value;return input;}
function select(parent,rows,value,change,label){const s=el(parent,'select');s.setAttribute('aria-label',label);for(const [k,v] of rows)s.add(new Option(v,k));s.value=value;s.onchange=()=>change(s.value);return s;}
const modalHelp={
  'Partidas locales':'Crea una partida independiente o abre, importa y exporta tus archivos de guardado de este navegador.',
  'Editar partida':'Cambia el título de esta partida, restaura una copia anterior o elimina la ranura.',
  'Nueva partida':'La semilla determina el terreno. El nombre del reino y el escudo se muestran en tu partida.',
  'Multijugador':'Entra en un asentamiento independiente desde un sitio con el servidor de juego activo.',
  'Configuración':'Ajusta el zoom inicial, los consejos y la presentación a pantalla completa.',
  'Controles':'Consulta las teclas de exploración, construcción y supervivencia.',
  'Créditos':'Consulta la autoría del juego y sus recursos.',
  'Partida en pausa':'Guarda tu progreso, revisa los controles o vuelve al menú principal.',
  'Menú del mundo':'Consulta los controles o sal de la sesión cooperativa.'
};
const panelHelp={
  land:'Inspecciona terreno, reservas y dominio. Reclama hexágonos libres junto a tu frontera. Para conquistar la Corona Gris, amplía primero esa frontera hasta la fortaleza y prepara la milicia.',
  bag:'Consulta los bienes del almacén. C consume víveres, V bebe cerca de agua o de un pozo y X descansa. Puedes usar también los botones de este inventario.',
  build:'Elige un edificio para ver su aspecto, su función, materiales y terreno. Activa Colocar, gira con R y confirma sobre suelo propio.',
  market:'Intercambia bienes con Albar. Las existencias cambian los precios y un pacto elimina el arancel sobre las compras.',
  realm:'Avanza jornadas para resolver cosechas y consumo. Los puestos productivos usan habitantes disponibles de la aldea. La leva convierte trabajadores en milicianos.',
  atlas:'Consulta fronteras y provincias. Usa M para alternar entre el atlas y la vista del personaje.',
  missions:'Sigue objetivos opcionales para aprender a sobrevivir, gestionar la aldea y conquistar. El progreso se guarda con la partida.',
  chat:'Envía un mensaje a quienes comparten el mundo.'
};
function addHelp(parent,description,expanded=false,onToggle){
  const help=el(parent,'div',null,'book-help');
  const text=el(help,'p',description);
  text.id=parent.id+'-ayuda';
  text.hidden=!expanded;
  const toggle=btn(help,'Información',()=>{
    text.hidden=!text.hidden;
    toggle.setAttribute('aria-expanded',String(!text.hidden));
    onToggle?.(!text.hidden);
  });
  toggle.setAttribute('aria-expanded',String(expanded));
  toggle.setAttribute('aria-controls',text.id);
  toggle.setAttribute('aria-label','Información');
  help.prepend(toggle);
}
function turnPage(page,animation){
  page.classList.remove('book-open','book-turn');
  void page.offsetWidth;
  page.classList.add(animation);
}
function setupDialog(title,caption='Kingdoms of Ash'){
  const open=dialog.open;
  menuVersion++;keys.clear();drag=null;const body=$('dialogBody');body.replaceChildren();
  const seal=el(body,'img',null,'book-seal');seal.src=new URL('./assets/escudo.png',import.meta.url).href;seal.alt='';seal.width=40;seal.height=40;
  el(body,'small',caption);el(body,'h2',title);
  if(modalHelp[title])addHelp(body,modalHelp[title]);
  if(!open)dialog.showModal();
  body.scrollTop=0;turnPage(body,open?'book-turn':'book-open');
  return el(body,'div',null,'fields');
}
function back(parent,fn=()=>dialog.close()){btn(parent,'Volver',fn,'back');}
function feedback(text){if(dialog.open){let p=$('dialogError');if(!p){p=el($('dialogBody'),'p',null,'fail');p.id='dialogError';p.setAttribute('role','alert');}p.textContent=text;}else $('notice').textContent=text;}
function randomId(){return crypto.randomUUID?.()??String(Date.now())+'-'+seedNumber();}
async function persist(force=false){
  if(mode!=='local'||(!dirty&&!force))return;
  dirty=false;lastSave=performance.now();const current=slot;
  try{await saveGame(slot,worldName,game);saveError='';}
  catch(e){if(slot===current){dirty=true;saveError=e.message;feedback('No se pudo guardar: '+e.message);}throw e;}
}
async function openLocal(){
  const body=setupDialog('Partidas locales','Crónicas del reino'),version=menuVersion;
  btn(body,'Nueva partida',()=>newWorld(false),'gilt');const rows=await listSaves();if(version!==menuVersion)return;
  if(rows.length)btn(body,'Continuar última partida',()=>resume(rows[0].id));
  for(const row of rows){
    const card=el(body,'div',null,'savecard');el(card,'b',row.name);el(card,'small','Jornada '+row.day+' · '+new Date(row.updated).toLocaleDateString('es'));
    const group=el(card,'div',null,'row');
    btn(group,'Cargar',()=>resume(row.id));btn(group,'Exportar',()=>exportSave(row.id));
    btn(group,'Editar',()=>editSlot(row));
  }
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;body.append(input);
  input.onchange=async()=>{try{if(input.files[0])await resume(await importSave(input.files[0]));}catch(e){feedback(e.message);}};
  btn(body,'Importar partida',()=>input.click());back(body);
}
function editSlot(row){
  const box=setupDialog('Editar partida',row.name);const name=field(box,'Nombre',row.name);
  btn(box,'Renombrar',async()=>{if(!name.value.trim())return;await renameSave(row.id,name.value.trim());await openLocal();});
  btn(box,'Restaurar copia anterior',async()=>{if(confirm('¿Restaurar la copia anterior de esta partida?')){await restoreBackup(row.id);await openLocal();}});
  btn(box,'Eliminar partida',async()=>{if(confirm('¿Eliminar «'+row.name+'» y sus copias?')){await deleteSave(row.id);await openLocal();}});
  back(box,openLocal);
}
function factionChoice(parent,changed){
  const cards=el(parent,'div',null,'factions');
  let chosen='cristiano';
  for(const [key,icon] of [['cristiano','♜'],['moro','✥']]){
    const button=btn(cards,'',()=>{
      chosen=key;
      for(const child of cards.children)child.setAttribute('aria-pressed',String(child===button));
      changed?.(key);
    });
    button.id='faction-'+key;button.setAttribute('aria-pressed',String(chosen===key));
    el(button,'span',icon).setAttribute('aria-hidden','true');button.append(key==='cristiano'?'Reinos cristianos':'Reinos moros');
  }
  return ()=>chosen;
}
function labeledSelect(parent,label,options,initial){
  const l=el(parent,'label',label);
  return select(l,options,initial,()=>{},label);
}
function newWorld(tutorial=false){
  const box=setupDialog(tutorial?'Campaña de aprendizaje':'Nueva partida','Fundación del reino');
  let realm,capital,motto;
  const faction=factionChoice(box,key=>{
    realm.value=FACTIONS[key].realm;capital.value=FACTIONS[key].capital;
    motto.textContent=FACTIONS[key].description;
    tint.value=FACTIONS[key].color;
  });
  motto=el(box,'p',FACTIONS.cristiano.description);
  const fields=el(box,'div',null,'foundation-fields');
  const hero=field(fields,'Nombre del gobernante','Alda');
  realm=field(fields,'Nombre del reino',FACTIONS.cristiano.realm);
  capital=field(fields,'Capital',FACTIONS.cristiano.capital);
  const difficulty=labeledSelect(fields,'Dificultad',[['facil','Fácil'],['normal','Normal'],['dificil','Difícil']],'normal');
  const mapType=labeledSelect(fields,'Mapa',Object.entries(WORLD_TYPES),'peninsula');
  const seed=field(fields,'Semilla',seedNumber(),'number');seed.min=0;seed.max=4294967295;
  const tint=field(fields,'Color del estandarte',FACTIONS.cristiano.color,'color');
  const symbol=labeledSelect(fields,'Emblema',[['♜','Torre'],['✥','Flor'],['◆','Rombo'],['✦','Estrella']],'♜');
  const duration=labeledSelect(fields,'Duración de la jornada',[[720,'12 minutos'],[360,'6 minutos'],[120,'2 minutos']],720);
  const testing=labeledSelect(fields,'Avance manual de prueba',[[0,'Desactivado'],[1,'Activado']],0);
  btn(box,'Fundar reino',async()=>{
    if(!realm.value.trim()||!capital.value.trim()||!hero.value.trim()||!seed.value||!seed.checkValidity()||!Number.isInteger(+seed.value))return feedback('Completa los nombres e introduce una semilla entera válida.');
    const options={faction:faction(),difficulty:difficulty.value,mapType:mapType.value,duration:+duration.value,tutorial:!!tutorial};
    const s=W.create(+seed.value,options);initWar(s,options);
    s.identity={name:hero.value.trim().slice(0,40),realm:realm.value.trim().slice(0,48),capital:capital.value.trim().slice(0,48),faction:faction(),color:tint.value,emblem:symbol.value};
    s.testClock=testing.value==='1';start(s,'local',s.identity.realm,randomId());await persist(true);
  },'gilt');back(box);
}
async function resume(id){const data=await loadSave(id),rows=await listSaves();if(!data)throw Error('Guardado no disponible.');start(data,'local',rows.find(s=>s.id===id)?.name||'Bruma',id);}
function start(s,m,name,id){
  if(!s.war&&m==='local')initWar(s,{});
  clockSpeed=1;selectedUnits.clear();pendingOrder='';clockDirty=0;game=s;mode=m;worldName=name;slot=id;cam=null;strategic=false;selected=game.pos;point=null;placing=false;tab='';dirty=false;saveError='';peers=[];chat=[];keys.clear();
  clearPickups();wallStroke=null;edgeError='';statsKey='';lastStock='';lastRouteWarning=s.war?.log?.at(-1);
  workAnimation=undefined;pendingWork=undefined;displayedDay=s.day;helpOpen=false;
  shownPhase='';armySnapshot='';
  $('day-turn').textContent='';
  zoom=Number(pref.zoom)||1;document.body.className='playing '+m;$('hud').hidden=false;$('home').hidden=true;$('version').hidden=true;dialog.close();
  if(pref.volume){setVolume(pref.volume);void enableAudio();}
  const banner=document.querySelector('.banner');banner.style.color=s.identity?.color||'#e3bc76';banner.textContent=s.identity?.emblem||'♜';
  $('mode').textContent=m==='local'?'Partida local':'Mundo compartido';$('realm').textContent=s.identity?.realm||name;
  $('missionButton').hidden=m!=='local';
  if(m==='local'){
    updateMissions(game);
    dirty=true;
    const guide=missionStatus(game);
    $('notice').textContent=pref.hints===false||guide.hidden||!guide.current?'':guide.current.goal+' · Diario (J)';
  }else $('notice').textContent=pref.hints===false?'':'WASD para moverte · E para recolectar · B para construir';
  refresh();canvas.focus();
}
async function leave(){
  await persist();sessionVersion++;net?.close();net=null;mode='';game=null;keys.clear();dialog.close();
  document.body.className='title-screen';$('hud').hidden=true;$('home').hidden=false;$('version').hidden=false;
  await updateContinue();
}
async function updateContinue(){try{$('continue').disabled=!(await listSaves()).length;}catch{$('continue').disabled=true;}}
function multiplayer(){
  const box=setupDialog('Multijugador','Mundo I');el(box,'p','Conecta con el servidor del sitio para entrar en el mundo compartido.');
  const hero=field(box,'Nombre del personaje',localStorage.getItem('ash-online-name')||'');
  const faction=factionChoice(box);const kingdom=field(box,'Nombre del reino','Marca de la Frontera');
  const connect=btn(box,'Conectar al mundo',async()=>{
    if(!hero.value.trim())return feedback('Escribe el nombre de tu personaje.');
    const attempt=++sessionVersion;connect.disabled=true;let latest,others=[];
    try{
      const connection=await connectOnline({name:hero.value.trim(),realm:kingdom.value.trim(),faction:faction(),difficulty:'normal',color:FACTIONS[faction()].color,onState(s,p){latest=s;others=p||[];if(attempt!==sessionVersion)return;if(mode==='online'){game=s;peers=others;refresh();}},
        onChat(name,text){if(attempt!==sessionVersion)return;chat.push(name+': '+text);chat=chat.slice(-35);if(tab==='chat')panel();},
        onNotice(t){if(attempt===sessionVersion){confirmWork(pendingWork,t);pendingWork=undefined;feedback(t);}},onStatus(t){if(attempt===sessionVersion)feedback(t);}});
      if(attempt!==sessionVersion||!dialog.open){connection.close();return;}
      if(!latest){connection.close();throw Error('El servidor no ha enviado el mundo.');}
      net=connection;start(latest,'online','Mundo I');peers=others;localStorage.setItem('ash-online-name',hero.value.trim());
    }catch(e){if(attempt===sessionVersion)feedback('Servidor no disponible. '+e.message);}finally{connect.disabled=false;}
  },'gilt');back(box,()=>{sessionVersion++;dialog.close();});
}
function settings(){
  const box=setupDialog('Configuración');el(box,'p','Escala inicial de la cámara');select(box,[[.7,'Panorámica'],[1,'Normal'],[1.5,'Cercana']],pref.zoom||1,v=>{pref.zoom=+v;zoom=+v;storePrefs();},'Escala');
  el(box,'p','Mostrar consejos al comenzar');select(box,[[1,'Sí'],[0,'No']],pref.hints===false?0:1,v=>{pref.hints=!!+v;storePrefs();},'Consejos');
  el(box,'p','Efectos de sonido');
  select(box,[[0,'Silencio'],[.25,'Bajo'],[.5,'Medio'],[1,'Alto']],pref.volume||0,async v=>{pref.volume=+v;setVolume(+v);storePrefs();if(+v&&await enableAudio())playCue('confirm');},'Volumen');
  el(box,'p','Depuración de navegación (P)');
  select(box,[[0,'Oculta'],[1,'Visible']],pref.pathDebug?1:0,v=>{pref.pathDebug=+v===1;storePrefs();},'Depuración de navegación');
  btn(box,'Alternar pantalla completa',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen());
  back(box,()=>mode?pause():dialog.close());
}
function storePrefs(){localStorage.setItem('ash-prefs-v3',JSON.stringify(pref));}
function info(key){
  const box=setupDialog(key==='credits'?'Créditos':'Controles');
  if(key==='credits')el(box,'p','Kingdoms of Ash · Juego de estrategia y supervivencia de jcarmaproyectos-dev. Mundo, ilustraciones y sistemas creados para este proyecto.');
  else for(const [a,b] of [['WASD / flechas','Caminar · Mayús para correr'],['E / clic derecho','Recolectar en la parcela próxima'],['B · I · M','Construir · Inventario · Atlas'],['1–6','Accesos rápidos'],['J','Diario de misiones (modo local)'],['G · F','Consejo de guerra · atacar cerca'],['C · V · X','Comer · Beber · Descansar'],['P','Mostrar rutas y obstáculos'],['R','Girar el edificio antes de colocarlo'],['Rueda','Acercar o alejar la cámara'],['Esc','Cerrar panel o pausar'],['Pantalla táctil','Arrastra desde el personaje para caminar. Toca una parcela para inspeccionarla.']]){const line=el(box,'div');el(line,'b',a+'  ');el(line,'span',b);}
  back(box,()=>mode?pause():dialog.close());
}
function pause(){
  if(!game)return;const box=setupDialog(mode==='local'?'Partida en pausa':'Menú del mundo',worldName);
  if(mode==='online')el(box,'p','El mundo compartido sigue activo.');
  btn(box,'Volver al juego',()=>dialog.close(),'gilt');
  if(mode==='local')btn(box,'Guardar partida',async()=>{await persist(true);feedback('Partida guardada.');});
  btn(box,'Configuración',settings);btn(box,'Controles',()=>info('controls'));btn(box,'Volver al menú principal',leave);
}

function confirmWork(work,message){
  const match=/^\+(\d+) · (.+)$/.exec(message);
  if(match){
    const key=Object.keys(W.names).find(k=>W.names[k]===match[2]);
    if(key){
      const location=Number.isFinite(work?.x)?work:game.player;
      pickup(key,Number(match[1]),game.stock[key],{x:location.x,y:location.y});
      workAnimation={type:'gather',source:key,x:location.x,y:location.y,startedAt:performance.now()};
      playCue('gather');
    }
  }else if(work?.type==='strike'&&['Golpe certero.','No hay enemigos al alcance.'].includes(message)){
    workAnimation={type:'strike',source:'sword',x:game.player.x+(game.player.facing||1)*20,y:game.player.y,startedAt:performance.now()};
    playCue('strike');
  }else if(work?.type==='build'&&message.endsWith(' en servicio.')){
    workAnimation={...work,startedAt:performance.now()};playCue('build');
  }
}
function action(kind,key,target=selected,at){
  if(!game||dialog.open)return;
  const work=['gather','build','strike'].includes(kind)?{type:kind,x:at?.x,y:at?.y}:undefined;
  if(mode==='online'){pendingWork=work;net?.action(target,kind,key??undefined,at);return;}
  const before=captureMissionAction(game,kind,key);
  let text;
  if(kind==='advance')text=W.advance(game);
  else if(kind==='tax'){game.tax=Number(key);text='Tributo actualizado.';}
  else text=W.act(game,target,kind,key,at);
  confirmWork(work,text);
  const completed=updateMissions(game,before);
  const guide=missionStatus(game);
  if(completed.length&&!guide.hidden)text+=' · Misión completada: '+completed.at(-1).title;
  dirty=true;feedback(text);refresh();
}
function inspect(value){
  if(value==='missions'&&mode!=='local')return;
  const previous=tab;
  tab=value;
  if(previous!==value)helpOpen=false;
  wallStroke=null;edgeError='';$('placementHint').hidden=true;
  if(value!=='army')pendingOrder='';
  if(value!=='build'){placing=false;point=null;}
  panel();
  if(value&&previous!==value){$('drawer').scrollTop=0;turnPage($('drawer'),previous?'book-turn':'book-open');}
}
function sendOrder(order,location){
  const ids=[...selectedUnits];
  if(!ids.length)return feedback('Selecciona al menos una unidad propia.');
  const target=game.war.units.find(u=>u.side==='enemy'&&Math.hypot(u.x-location.x,u.y-location.y)<35);
  action('order',order,game.pos,{x:location.x,y:location.y,ids,targetId:target?.id});
}
function armyPanel(body){
  const w=game.war;
  el(body,'p','Campamento '+Math.ceil(w.baseHp)+' / 120 · '+warInfo(game).attacker+' · '+warInfo(game).objective);
  for(const [key,label,cost] of [['militia','Miliciano','2 víveres, 2 oro'],['archer','Arquero','3 víveres, 3 oro'],['guard','Guardia','4 víveres, 4 oro']]){
    btn(body,'Reclutar '+label.toLowerCase()+' · '+cost+' y 1 herramienta',()=>action('recruit',key,game.pos));
  }
  if(w.queue.length)el(body,'p',w.queue.length+' en entrenamiento');
  const troops=w.units.filter(u=>u.side==='ally');
  if(troops.length){
    const labels={militia:'Miliciano',archer:'Arquero',guard:'Guardia'};
    for(const unit of troops){
      const label=el(body,'label',labels[unit.kind]+' · '+Math.ceil(unit.hp)+' salud');
      const check=el(label,'input');check.type='checkbox';check.checked=selectedUnits.has(unit.id);
      check.onchange=()=>check.checked?selectedUnits.add(unit.id):selectedUnits.delete(unit.id);
      label.prepend(check);
    }
    btn(body,'Seleccionar todas',()=>{troops.forEach(u=>selectedUnits.add(u.id));panel();});
    for(const [key,label] of [['move','Marchar'],['defend','Defender'],['attack','Atacar']])btn(body,label+' en el mapa',()=>{
      if(!selectedUnits.size)return feedback('Selecciona al menos una unidad propia.');
      pendingOrder=key;feedback('Marca el objetivo con un clic o toque en el mapa.');
    });
    btn(body,'Seguir al personaje',()=>sendOrder('follow',game.player));
    btn(body,'Retirarse al campamento',()=>sendOrder('retreat',game.player));
  }
  btn(body,'Golpear de cerca (F)',()=>action('strike',undefined,game.pos));
  if(!w.relief&&['WARNING','PREPARATION','SCOUTING','WAVE_ONE','WAVE_TWO','ENEMY_CAPTAIN'].includes(w.phase))
    btn(body,'Pedir suministros de emergencia',()=>action('relief',undefined,game.pos));
  if(w.result){
    const r=w.result;
    el(body,'h3',r.outcome==='victory'?'El reino ha resistido':'El campamento fue saqueado');
    el(body,'p',r.defeated+' enemigos derrotados · '+r.fallen+' bajas · '+r.loot+' víveres perdidos · '+r.gold+' oro recuperado');
  }
  if(w.phase==='RECOVERY')btn(body,'Reunir al consejo de reconstrucción',()=>action('recover',undefined,game.pos));
}
function diplomacyPanel(body){
  if(mode!=='online')return;
  for(const realm of game.kingdoms||[]){
    el(body,'h3',realm.name);
    el(body,'p',FACTIONS[realm.faction]?.name+' · '+realm.relation);
    const orders={neutral:[['offer','Proponer alianza'],['trade','Proponer comercio'],['war','Declarar guerra']],
      offer:[['accept','Aceptar alianza']],tradeOffer:[['acceptTrade','Aceptar comercio']],
      trade:[['purchase','Comprar madera'],['gift','Enviar víveres'],['offer','Proponer alianza']],
      ally:[['purchase','Comprar madera'],['gift','Enviar víveres']],
      war:[['occupy','Ocupar parcela seleccionada'],['peace','Firmar tregua']]};
    for(const [key,label] of orders[realm.relation]||[])btn(body,label,()=>action('diplomacy',key,selected,{target:realm.id}));
  }
}
function panel(){
  const body=$('panel'), drawer=$('drawer');
  drawer.hidden=!tab;body.replaceChildren();
  if(!tab||!game)return;
  $('section').textContent=tab==='missions'?'Guía opcional':'Consejo del reino';
  $('drawerTitle').textContent=tab==='missions'?'Diario de misiones':toolList.find(([k])=>k===tab)?.[2]||'Chat';
  if(panelHelp[tab])addHelp(body,panelHelp[tab],helpOpen,expanded=>{helpOpen=expanded;});
  if(tab==='army'){$('drawerTitle').textContent='Consejo de guerra';armyPanel(body);return;}
  const c=game.cells[selected], info=realmInfo(game,selected);
  const doAction=(label,kind,key,i,at)=>btn(body,label,()=>action(kind,key,i,at));
  if(tab==='land'){
    el(body,'p',(BIOMES[c.biome]||c.terrain)+' · '+(c.region||info.province));
    el(body,'p','Control '+info.control+' % · Reserva '+c.reserve);
    if(c.structures.length){
      const jobs=W.workforce(game).jobs.filter(job=>job.cellIndex===selected);
      c.structures.forEach((site,index)=>{
        const job=jobs.find(j=>j.structureIndex===index);
        const detail=job?(job.active?' · Trabajador asignado':job.assigned?' · Producción detenida':' · Puesto vacante'):'';
        el(body,'p',W.buildings[site.key][0]+detail);
      });
    }
    doAction('Recolectar cerca','gather',null,selected,point||game.player);
    if(!c.owned)doAction('Reclamar hexágono','claim');
    if(c.owned)doAction('Construir calzada','road');
    if(c.owned&&c.structures.some(t=>t.key==='gate'))doAction('Abrir o cerrar puerta','gate',undefined,selected,point);
    if(c.owned&&c.structures.some(t=>t.hp<t.maxHp))doAction('Reparar · 2 maderas y 1 piedra','repair',undefined,selected,point);
    if(c.boss)doAction('Asediar fortaleza','siege');
  }else if(tab==='bag'){
    warehouse(body,game,action);
    for(const [label,key] of [['Comer (C)','eat'],['Beber (V)','drink'],['Descansar (X)','rest']])doAction(label,key,undefined,game.pos);
  }else if(tab==='build'){
    select(body,Object.entries(W.buildings).map(([k,v])=>[k,v[0]]),blueprint,v=>{blueprint=v;panel();$('panel').querySelector('select').focus();turnPage(body,'book-turn');},'Edificio');
    const b=W.buildings[blueprint];
    const picture=el(body,'canvas',null,'blueprint-preview');
    picture.width=260;picture.height=132;
    picture.setAttribute('role','img');
    picture.setAttribute('aria-label','Vista previa de '+b[0]);
    drawBuildingPreview(picture,blueprint,rotation,game.war?.faction);
    el(body,'p',b[2]);
    if(b[5])el(body,'p','Terreno: '+b[5]);
    el(body,'h3','Materiales de construcción');
    el(body,'p','Disponible / necesario');
    const costs=el(body,'ul',null,'build-costs');
    for(const [resource,required] of Object.entries(b[1])){
      const available=game.stock[resource];
      const row=el(costs,'li',null,available<required?'missing':'');
      badge(row,resource,W.names[resource]+' '+available+' / '+required);
      if(available<required)el(row,'small','Faltan '+(required-available));
    }
    if(b[4]){
      el(body,'p','Requiere un trabajador. Los puestos se cubren con habitantes de la aldea.');
      const recipe=el(body,'div',null,'recipe');
      for(const [k,v] of Object.entries(b[3]))badge(recipe,k,'−'+v+' '+W.names[k]);
      const season=seasonFor(game.day);
      const output=blueprint==='farm'?{food:season.farm}:blueprint==='field'?{grain:season.field}:b[4];
      for(const [k,v] of Object.entries(output))badge(recipe,k,'+'+v+' '+W.names[k]);
    }
    btn(body,placing?'Cancelar emplazamiento':'Colocar '+b[0],()=>{placing=!placing;point=null;panel();});
    if(placing&&isFortPiece(blueprint)){
      el(body,'p',blueprint==='tower'?'Se ajusta al vértice más cercano.':blueprint==='gate'?'Elige el borde del paso que quieres abrir.':'Elige un borde o arrastra para construir tramos seguidos.');
    }else if(placing)el(body,'p','Mueve el cursor para elegir el emplazamiento. Clic para construir · R para girar.');
  }else if(tab==='market'){
    select(body,Object.entries(W.names),ware,v=>{ware=v;panel();},'Mercancía');
    const quote=el(body,'div',null,'recipe');
    badge(quote,ware,W.names[ware]+' · '+game.npc[ware]+' en Albar');badge(quote,'gold',game.gold+' en tesorería');
    doAction('Comprar · '+marketPrice(game,ware,true)+' oro','buy',ware);
    doAction('Vender · '+marketPrice(game,ware,false)+' oro','sell',ware);
    doAction('Enviar caravana · 3 unidades','dispatch',ware);
    if(info.cargo)badge(body,game.strategy.caravan.key,info.cargo);
  }else if(tab==='realm'){
    const season=seasonFor(game.day);
    el(body,'p',season.name+' · Día '+season.day+'/'+season.length);
    el(body,'p',season.farm+' víveres por granja · '+season.field+' grano por trigal en cada jornada.');
    el(body,'p',game.pop+' habitantes · '+info.soldiers+' soldados · Albar: '+info.relation);
    const work=W.workforce(game);
    el(body,'p',work.occupied+' puestos cubiertos · '+work.vacant+' vacantes · '+work.available+' civiles sin puesto');
    if(mode==='local'){
      el(body,'p','Velocidad de la jornada');
      select(body,[[1,'×1'],[2,'×2'],[4,'×4']],clockSpeed,v=>clockSpeed=Number(v),'Velocidad');
      if(game.testClock)doAction('Avanzar jornada','advance');
    }
    doAction('Firmar pacto con Albar','pact');
    doAction('Movilizar','levy');doAction('Desmovilizar','demobilize');
    diplomacyPanel(body);
    if(game.cells.some(h=>h.structures.some(b=>b.key==='hall')))select(body,[[0,'Exento'],[1,'1 oro'],[2,'2 oros']],game.tax,v=>action('tax',v),'Tributo');
  }else if(tab==='atlas'){
    el(body,'p',info.province+' · Control '+info.control+' %');
    btn(body,strategic?'Volver al personaje':'Vista estratégica',()=>{strategic=!strategic;cam=null;panel();});
  }else if(tab==='missions'){
    for(const entry of (game.war?.log||[]).slice(-5).reverse())el(body,'p','Día '+entry.day+' · '+entry.text);
    renderMissionJournal(body,game,enabled=>{
      setMissionHints(game,enabled);
      dirty=true;
      if(!enabled&&$('notice').textContent.includes('Diario (J)'))$('notice').textContent='';
      panel();
    });
  }else if(tab==='chat'){
    for(const line of chat)el(body,'p',line);
    const input=field(body,'Mensaje','');input.maxLength=180;
    btn(body,'Enviar',()=>{if(input.value.trim())net?.chat(input.value);input.value='';});
  }
}
function status(){
  const p=game.player,h=W.axial(game.pos);
  const war=warInfo(game);
  const remain=Math.max(0,Math.ceil(war.remaining)||0);
  $('phase').textContent=war.period+' · '+Math.floor(remain/60)+':'+String(remain%60).padStart(2,'0');
  $('phase').title=game.globalCalendar?'Jornada '+game.globalCalendar.day+' del calendario común':'Calendario de tu partida';
  const report=game.war.result;
  if(shownPhase!==war.phase){
    shownPhase=war.phase;
    if(war.phase==='WARNING'||war.phase==='PREPARATION')playCue('warning');
    if(war.phase==='RESOLVED'&&report)playCue(report.outcome);
  }
  const roster=game.war.queue.length+'|'+game.war.units.filter(unit=>unit.side==='ally').map(unit=>unit.id).join(',')+'|'+war.phase;
  if(tab==='army'&&armySnapshot!==roster&&!document.activeElement?.matches('#panel input')){
    armySnapshot=roster;panel();
  }
  const resultLabel=report?.outcome==='victory'?'El reino ha resistido':'El campamento fue saqueado';
  const brief=[report?resultLabel:null,war.objective].filter(Boolean).join(' · ');
  if($('campaignStatus').textContent!==brief)$('campaignStatus').textContent=brief;
  if(displayedDay!==game.day){
    displayedDay=game.day;
    const turn=$('day-turn');
    turn.textContent='Jornada '+game.day+' · '+seasonFor(game.day).name;
    turn.classList.remove('day-reveal');
    void turn.offsetWidth;
    turn.classList.add('day-reveal');
  }
  const event=game.war.log.at(-1);
  if(event&&event.text!==lastRouteWarning&&event.text.includes('Destino inaccesible'))feedback(event.text);
  lastRouteWarning=event?.text;
  const summary=[game.day,game.gold,game.pop,game.stock.wood,game.stock.stone,game.stock.food].join('|');
  if(summary!==statsKey){
    statsKey=summary;const box=$('stats');box.replaceChildren();el(box,'span','Jornada '+game.day+' · '+game.pop+' habitantes');
    const strip=el(box,'div',null,'resource-strip');
    for(const k of ['gold','wood','stone','food'])badge(strip,k,k==='gold'?game.gold:game.stock[k]);
  }
  if(tab==='bag'){
    const stockKey=JSON.stringify([game.day,game.stock,game.player.pack,game.strategy.caravan,game.pop]);
    if(stockKey!==lastStock&&!document.activeElement?.matches('#panel select')){lastStock=stockKey;panel();}
  }
  $('coords').textContent=h.q+' / '+h.r;
  for(const [key,bar] of survivalBars)bar.value=p[key];
}
function refresh(){status();if(!['INPUT','SELECT'].includes(document.activeElement?.tagName))panel();drawMinimap($('mini'),game,selected);}
function gather(){
  const p=game.player;
  const nodes=W.nodesFor(game,game.pos).filter(n=>n.remaining>0);
  nodes.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
  if(nodes.length)action('gather',null,game.pos,nodes[0]);else feedback('Aquí no hay recursos disponibles.');
}
function scale(delta){zoom=Math.min(2.2,Math.max(.48,zoom+delta));}

function frame(time){
  const seconds=Math.min(.05,Math.max(0,(time-lastFrame)/1000));lastFrame=time;
  if(game){
    let moving=false;
    if(!dialog.open&&!document.hidden){
      if(mode==='local'){
        const before=captureMissionAction(game,'advance');
        W.tick(game,seconds*clockSpeed);
        if(game.day!==before.day)updateMissions(game,before);
        clockDirty+=seconds;
        if(clockDirty>1){dirty=true;clockDirty=0;}
      }
      const dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
      const dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
      moving=Boolean(dx||dy);
      if(moving){
        if(mode==='local'){const x=game.player.x,y=game.player.y;W.move(game,dx,dy,seconds,keys.has('shift'));
          if(game.player.x!==x||game.player.y!==y){
            dirty=true;
            if(updateWalkingMission(game)){
              const guide=missionStatus(game);
              if(!guide.hidden&&guide.current)feedback(guide.current.goal+' · Diario (J)');
              if(tab==='missions')panel();
            }
          }
        }
        else net?.move(dx,dy,keys.has('shift'));
      }
      if(mode==='local'&&dirty&&time-lastSave>2500)persist().catch(()=>{});
    }
    let preview=null;
    if(placing&&point){
      const i=W.indexAt(point.x,point.y);
      const error=W.placementError(game,i,blueprint,point);
      preview={...point,key:blueprint,rotation,...fortPlacement(i,blueprint,point),valid:!error};
      if(error!==edgeError){edgeError=error;$('placementHint').textContent=error||'';}
      $('placementHint').hidden=!error;
    }else $('placementHint').hidden=true;
    pick=draw(canvas,game,selected,zoom,{time,strategic,peers,moving,preview,action:workAnimation,selectedUnits});
    paintPickups(time,pick);if(pref.pathDebug)drawNavigationDebug(canvas,game,pick);
    if(time>nextFrame){status();drawMinimap($('mini'),game,selected);nextFrame=time+180;}
  }
  requestAnimationFrame(frame);
}
$('local').onclick=()=>newWorld(false);
$('campaign').onclick=()=>newWorld(true);
$('saves').onclick=()=>openLocal().catch(e=>feedback(e.message));
$('online').onclick=multiplayer;
$('continue').onclick=async()=>{try{const row=(await listSaves())[0];if(row)await resume(row.id);}catch(e){await openLocal();feedback(e.message);}};
for(const b of document.querySelectorAll('[data-menu]'))b.onclick=()=>b.dataset.menu==='settings'?settings():info(b.dataset.menu);
for(const [key,icon,label] of toolList){
  const tool=btn($('tools'),label,()=>inspect(key));
  const sprite={bag:'food',build:'tools',market:'gold'}[key];
  if(sprite)tool.prepend(resourceIcon(sprite));else tool.prepend(icon+' ');
}
btn($('tools'),'⚔ Ejército',()=>inspect('army')).id='army';
const missionButton=btn($('tools'),'✦ Diario',()=>inspect('missions'));
missionButton.id='missionButton';
missionButton.title='Diario de misiones (J)';
missionButton.hidden=true;
btn($('tools'),'Chat',()=>{if(mode==='online')inspect('chat');},'chat-button');
$('pause').onclick=pause;$('closeDrawer').onclick=()=>inspect('');
$('miniButton').onclick=()=>{strategic=!strategic;inspect('atlas');};
$('plus').onclick=()=>scale(.15);$('minus').onclick=()=>scale(-.15);
canvas.onwheel=e=>{if(game){e.preventDefault();scale(e.deltaY<0?.15:-.15);}};
canvas.onpointermove=e=>{
  if(!game||!pick)return;
  if(placing)point=pick.world(e);
  if(wallStroke&&wallStroke.pointer===e.pointerId)applyStroke(e);
  if(drag&&e.pointerType==='touch'){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    for(const key of ['a','d','w','s'])keys.delete(key);
    if(Math.abs(dx)>12)keys.add(dx>0?'d':'a');
    if(Math.abs(dy)>12)keys.add(dy>0?'s':'w');
    drag.moved ||= Math.abs(dx)>12||Math.abs(dy)>12;
  }
};
function applyStroke(e){
  const i=pick(e);if(i==null)return;
  point=pick.world(e);const snap=fortPlacement(i,blueprint,point);
  if(!snap?.edgeId||wallStroke.edges.has(snap.edgeId)||wallStroke.edges.size>=12)return;
  wallStroke.edges.add(snap.edgeId);
  selected=i;
  if(mode==='online')wallStroke.placements.push({index:i,point:{...point}});
  else action('build',blueprint,i,point);
}
canvas.onpointerdown=e=>{
  if(!game||!pick||e.button!==0)return;
  if(placing&&['wall','palisade'].includes(blueprint)){
    wallStroke={pointer:e.pointerId,edges:new Set(),placements:[],key:blueprint};canvas.setPointerCapture(e.pointerId);applyStroke(e);
  }else if(e.pointerType==='touch'){drag={x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);}
};
canvas.onpointercancel=()=>{wallStroke=null;drag=null;keys.clear();};
canvas.onpointerup=e=>{
  if(!game||!pick||e.button!==0)return;
  if(wallStroke){
    const stroke=wallStroke, current=net;
    wallStroke=null;
    for(const [offset,site] of stroke.placements.entries()){
      setTimeout(()=>{if(net===current&&mode==='online')action('build',stroke.key,site.index,site.point);},offset*150);
    }
    return;
  }
  if(drag){const moved=drag.moved;drag=null;keys.clear();if(moved)return;}
  const i=pick(e);if(i==null)return;
  selected=i;point=pick.world(e);
  if(pendingOrder){sendOrder(pendingOrder,point);pendingOrder='';return;}
  if(placing){action('build',blueprint,i,{...point,rotation});return;}
  const ally=game.war.units.find(u=>u.side==='ally'&&Math.hypot(u.x-point.x,u.y-point.y)<18);
  if(ally){if(!e.shiftKey)selectedUnits.clear();selectedUnits.add(ally.id);inspect('army');return;}
  inspect('land');canvas.focus();
};
canvas.oncontextmenu=e=>{if(!game||!pick)return;e.preventDefault();const i=pick(e);if(i!=null)action('gather',null,i,pick.world(e));};
window.addEventListener('keydown',e=>{
  if(!game||dialog.open)return;
  const key=e.key.toLowerCase();
  if(key==='escape'){if(tab)inspect('');else pause();return;}
  if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(key)){e.preventDefault();keys.add(key);return;}
  if(e.repeat)return;
  if(key==='f'){e.preventDefault();action('strike',undefined,game.pos);}
  if(key==='p'){pref.pathDebug=!pref.pathDebug;storePrefs();feedback(pref.pathDebug?'Rutas y obstáculos visibles.':'Depuración oculta.');}
  if(key==='g')inspect('army');
  if(key==='e')gather();
  if(key==='b')inspect('build');
  if(key==='i')inspect('bag');
  if(key==='j')inspect(tab==='missions'?'':'missions');
  if(key==='m'){strategic=!strategic;inspect('atlas');}
  if(key==='r'&&placing){rotation=(rotation+60)%360;const picture=$('panel').querySelector('.blueprint-preview');if(picture)drawBuildingPreview(picture,blueprint,rotation,game.war?.faction);}
  const survivalAction={c:'eat',v:'drink',x:'rest'}[key];
  if(survivalAction){e.preventDefault();action(survivalAction,undefined,game.pos);}
  if(/^[1-6]$/.test(key))inspect(toolList[Number(key)-1][0]);
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>keys.clear());
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();persist().catch(()=>{});}});
const survivalBars=[
  ['health','Salud','♥'], ['hunger','Comida','◆'], ['thirst','Agua','◈'], ['stamina','Energía','ϟ']
].map(([key,label,icon])=>{
  const row=el($('survival'),'div',null,'vital '+key);
  const marker=el(row,'span',icon);
  marker.setAttribute('aria-hidden','true');
  row.title=label;
  const bar=el(row,'progress');
  bar.max=100;
  bar.setAttribute('aria-label',label);
  return [key,bar];
});
updateContinue();requestAnimationFrame(frame);
