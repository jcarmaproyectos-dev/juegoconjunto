import * as W from './world.js';
import {draw,drawMinimap,drawBuildingPreview,dayPhase} from './map.js';
import {listSaves,loadSave,saveGame,deleteSave,exportSave,importSave,renameSave,restoreBackup} from './saves.js';
import {connectOnline} from './net.js';
import {realmInfo,marketPrice} from './strategy.js';
import {captureMissionAction,missionStatus,setMissionHints,updateMissions,updateWalkingMission,renderMissionJournal} from './missions.js';
import {seasonFor} from './calendar.js';

const $=id=>document.getElementById(id);
const canvas=$('map'),dialog=$('dialog'),keys=new Set();
const toolList=[['land','⌖','Parcela'],['bag','▤','Inventario'],['build','⚒','Construir'],['market','⚖','Mercado'],['realm','♜','Reino'],['atlas','◇','Atlas']];
let game,slot,worldName='',mode='',net,peers=[],selected=0,tab='',zoom=1,strategic=false,pick;
let blueprint='house',ware='wood',placing=false,point=null,rotation=0,dirty=false,lastSave=0,sessionVersion=0;
let chat=[],nextFrame=0,cam=null,lastFrame=0,saveError='';
let workAnimation,pendingWork,displayedDay,helpOpen=false;
let menuVersion=0,drag=null;
let pref={};
try{pref=JSON.parse(localStorage.getItem('ash-prefs-v2')||'{}')||{};}catch{}
const seedNumber=()=>crypto.getRandomValues(new Uint32Array(1))[0];
function el(parent,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;}
function btn(parent,text,fn,cls){const n=el(parent,'button',text,cls);n.type='button';n.onclick=async()=>{try{await fn();}catch(e){feedback(e.message);}};return n;}
function field(parent,label,value,type='text'){const l=el(parent,'label',label);const input=el(l,'input');input.type=type;input.value=value;return input;}
function select(parent,rows,value,change,label){const s=el(parent,'select');s.setAttribute('aria-label',label);for(const [k,v] of rows)s.add(new Option(v,k));s.value=value;s.onchange=()=>change(s.value);return s;}
const modalHelp={
  'Partidas locales':'Crea una partida independiente o abre, importa y exporta tus archivos de guardado de este navegador.',
  'Editar partida':'Cambia el título de esta partida, restaura una copia anterior o elimina la ranura.',
  'Nueva partida':'La semilla determina el terreno. El nombre del reino y el escudo se muestran en tu partida.',
  'Multijugador':'Entra en un asentamiento cooperativo desde un sitio con el servidor de juego activo.',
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
  menuVersion++;keys.clear();drag=null;const body=$('dialogBody');body.replaceChildren();el(body,'small',caption);el(body,'h2',title);
  addHelp(body,modalHelp[title]);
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
  btn(body,'Nueva partida',newWorld,'gilt');const rows=await listSaves();if(version!==menuVersion)return;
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
function newWorld(){
  const box=setupDialog('Nueva partida','Fundación');
  const name=field(box,'Nombre del mundo','Valle de Bruma'),hero=field(box,'Nombre del personaje','Alda'),realm=field(box,'Nombre del reino','Marca de Bruma');
  const seed=field(box,'Semilla',seedNumber(),'number');seed.min=0;seed.max=4294967295;
  const tint=field(box,'Color del reino','#dbaa65','color');
  btn(box,'Fundar reino',async()=>{
    if(!name.value.trim()||!hero.value.trim()||!realm.value.trim()||!seed.value||!seed.checkValidity()||!Number.isInteger(+seed.value))return feedback('Completa los nombres e introduce una semilla entera válida.');
    const s=W.create(+seed.value);s.identity={name:hero.value.trim().slice(0,40),realm:realm.value.trim().slice(0,48),color:tint.value};
    start(s,'local',name.value.trim().slice(0,64),randomId());await persist(true);
  },'gilt');back(box,openLocal);
}
async function resume(id){const data=await loadSave(id),rows=await listSaves();if(!data)throw Error('Guardado no disponible.');start(data,'local',rows.find(s=>s.id===id)?.name||'Bruma',id);}
function start(s,m,name,id){
  game=s;mode=m;worldName=name;slot=id;cam=null;strategic=false;selected=game.pos;point=null;placing=false;tab='';dirty=false;saveError='';peers=[];chat=[];keys.clear();
  workAnimation=undefined;pendingWork=undefined;displayedDay=s.day;helpOpen=false;
  $('day-turn').textContent='';
  zoom=Number(pref.zoom)||1;document.body.className='playing '+m;$('hud').hidden=false;$('home').hidden=true;$('version').hidden=true;dialog.close();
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
  const connect=btn(box,'Conectar al mundo',async()=>{
    if(!hero.value.trim())return feedback('Escribe el nombre de tu personaje.');
    const attempt=++sessionVersion;connect.disabled=true;let latest,others=[];
    try{
      const connection=await connectOnline({name:hero.value.trim(),onState(s,p){latest=s;others=p||[];if(attempt!==sessionVersion)return;if(mode==='online'){game=s;peers=others;refresh();}},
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
  btn(box,'Alternar pantalla completa',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen());
  back(box,()=>mode?pause():dialog.close());
}
function storePrefs(){localStorage.setItem('ash-prefs-v2',JSON.stringify(pref));}
function info(key){
  const box=setupDialog(key==='credits'?'Créditos':'Controles');
  if(key==='credits')el(box,'p','Kingdoms of Ash · Juego de estrategia y supervivencia de jcarmaproyectos-dev. Mundo, ilustraciones y sistemas creados para este proyecto.');
  else for(const [a,b] of [['WASD / flechas','Caminar · Mayús para correr'],['E / clic derecho','Recolectar en la parcela próxima'],['B · I · M','Construir · Inventario · Atlas'],['1–6','Accesos rápidos'],['J','Diario de misiones (modo local)'],['C · V · X','Comer · Beber · Descansar'],['R','Girar el edificio antes de colocarlo'],['Rueda','Acercar o alejar la cámara'],['Esc','Cerrar panel o pausar'],['Pantalla táctil','Arrastra desde el personaje para caminar. Toca una parcela para inspeccionarla.']]){const line=el(box,'div');el(line,'b',a+'  ');el(line,'span',b);}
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
  if(!work)return;
  const done=work.type==='gather'?/^\+\d+ · /.test(message):message.endsWith(' en servicio.');
  if(done)workAnimation={...work,startedAt:performance.now()};
}
function action(kind,key,target=selected,at){
  if(!game||dialog.open)return;
  const work=['gather','build'].includes(kind)?{type:kind,x:at?.x,y:at?.y,source:kind==='gather'?W.nodesFor(game,target)[0]?.resource:undefined}:undefined;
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
  if(value!=='build'){placing=false;point=null;}
  panel();
  if(value&&previous!==value){$('drawer').scrollTop=0;turnPage($('drawer'),previous?'book-turn':'book-open');}
}
function panel(){
  const body=$('panel'), drawer=$('drawer');
  drawer.hidden=!tab;body.replaceChildren();
  if(!tab||!game)return;
  $('section').textContent=tab==='missions'?'Guía opcional':'Consejo del reino';
  $('drawerTitle').textContent=tab==='missions'?'Diario de misiones':toolList.find(([k])=>k===tab)?.[2]||'Chat';
  addHelp(body,panelHelp[tab],helpOpen,expanded=>{helpOpen=expanded;});
  const c=game.cells[selected], info=realmInfo(game,selected);
  const doAction=(label,kind,key,i,at)=>btn(body,label,()=>action(kind,key,i,at));
  if(tab==='land'){
    el(body,'p',c.terrain+' · '+info.province);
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
    if(c.boss)doAction('Asediar fortaleza','siege');
  }else if(tab==='bag'){
    const grid=el(body,'div',null,'stock');
    for(const [k,v] of Object.entries(W.names))el(grid,'p',v+' · '+game.stock[k]);
    for(const [label,key] of [['Comer (C)','eat'],['Beber (V)','drink'],['Descansar (X)','rest']])doAction(label,key,undefined,game.pos);
  }else if(tab==='build'){
    select(body,Object.entries(W.buildings).map(([k,v])=>[k,v[0]]),blueprint,v=>{blueprint=v;panel();$('panel').querySelector('select').focus();turnPage(body,'book-turn');},'Edificio');
    const b=W.buildings[blueprint];
    const picture=el(body,'canvas',null,'blueprint-preview');
    picture.width=260;picture.height=132;
    picture.setAttribute('role','img');
    picture.setAttribute('aria-label','Vista previa de '+b[0]);
    drawBuildingPreview(picture,blueprint,rotation);
    el(body,'p',b[2]);
    if(b[5])el(body,'p','Terreno: '+b[5]);
    el(body,'h3','Materiales de construcción');
    el(body,'p','Disponible / necesario');
    const costs=el(body,'ul',null,'build-costs');
    for(const [resource,required] of Object.entries(b[1])){
      const available=game.stock[resource];
      el(costs,'li',W.names[resource]+' '+available+' / '+required,available<required?'missing':'');
    }
    if(b[4]){
      el(body,'p','Requiere un trabajador. Los puestos se cubren con habitantes de la aldea.');
      if(Object.keys(b[3]).length)el(body,'p','Consume por jornada: '+Object.entries(b[3]).map(([k,v])=>v+' '+W.names[k]).join(', ')+'.');
    }
    btn(body,placing?'Cancelar emplazamiento':'Colocar '+b[0],()=>{placing=!placing;point=null;panel();});
    if(placing)el(body,'p','Mueve el cursor para elegir el emplazamiento. Clic para construir · R para girar.');
  }else if(tab==='market'){
    select(body,Object.entries(W.names),ware,v=>{ware=v;panel();},'Mercancía');
    el(body,'p','Albar · '+game.npc[ware]+' unidades');
    doAction('Comprar · '+marketPrice(game,ware,true)+' oro','buy',ware);
    doAction('Vender · '+marketPrice(game,ware,false)+' oro','sell',ware);
    doAction('Enviar caravana · 3 unidades','dispatch',ware);
    if(info.cargo)el(body,'p',info.cargo);
  }else if(tab==='realm'){
    const season=seasonFor(game.day);
    el(body,'p',season.name+' · Día '+season.day+'/'+season.length);
    el(body,'p',season.farm+' víveres por granja · '+season.field+' grano por trigal en cada jornada.');
    el(body,'p',game.pop+' habitantes · '+info.soldiers+' soldados · Albar: '+info.relation);
    const work=W.workforce(game);
    el(body,'p',work.occupied+' puestos cubiertos · '+work.vacant+' vacantes · '+work.available+' civiles sin puesto');
    doAction('Avanzar jornada','advance');doAction('Firmar pacto con Albar','pact');
    doAction('Movilizar','levy');doAction('Desmovilizar','demobilize');
    if(game.cells.some(h=>h.structures.some(b=>b.key==='hall')))select(body,[[0,'Exento'],[1,'1 oro'],[2,'2 oros']],game.tax,v=>action('tax',v),'Tributo');
  }else if(tab==='atlas'){
    el(body,'p',info.province+' · Control '+info.control+' %');
    btn(body,strategic?'Volver al personaje':'Vista estratégica',()=>{strategic=!strategic;cam=null;panel();});
  }else if(tab==='missions'){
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
  $('phase').textContent=dayPhase(canvas)||'Amanecer';
  if(displayedDay!==game.day){
    displayedDay=game.day;
    const turn=$('day-turn');
    turn.textContent='Jornada '+game.day+' · '+seasonFor(game.day).name;
    turn.classList.remove('day-reveal');
    void turn.offsetWidth;
    turn.classList.add('day-reveal');
  }
  $('stats').textContent='Jornada '+game.day+' · '+seasonFor(game.day).name+' · '+game.gold+' oro · '+game.pop+' habitantes';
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
const demo=W.create(4137);
function frame(time){
  const seconds=Math.min(.05,Math.max(0,(time-lastFrame)/1000));lastFrame=time;
  if(game){
    let moving=false;
    if(!dialog.open){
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
    const preview=placing&&point?{...point,key:blueprint,rotation,valid:!W.placementError(game,W.indexAt(point.x,point.y),blueprint,point)}:null;
    pick=draw(canvas,game,selected,zoom,{time,strategic,peers,moving,preview,action:workAnimation});
    if(time>nextFrame){status();drawMinimap($('mini'),game,selected);nextFrame=time+180;}
  }else pick=draw(canvas,demo,null,.55,{time,menu:true});
  requestAnimationFrame(frame);
}
$('local').onclick=()=>openLocal().catch(e=>feedback(e.message));
$('online').onclick=multiplayer;
$('continue').onclick=async()=>{try{const row=(await listSaves())[0];if(row)await resume(row.id);}catch(e){await openLocal();feedback(e.message);}};
for(const b of document.querySelectorAll('[data-menu]'))b.onclick=()=>b.dataset.menu==='settings'?settings():info(b.dataset.menu);
for(const [key,icon,label] of toolList)btn($('tools'),icon+' '+label,()=>inspect(key));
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
  if(drag&&e.pointerType==='touch'){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    for(const key of ['a','d','w','s'])keys.delete(key);
    if(Math.abs(dx)>12)keys.add(dx>0?'d':'a');
    if(Math.abs(dy)>12)keys.add(dy>0?'s':'w');
    drag.moved ||= Math.abs(dx)>12||Math.abs(dy)>12;
  }
};
canvas.onpointerdown=e=>{if(game&&e.pointerType==='touch'){drag={x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);}};
canvas.onpointercancel=()=>{drag=null;keys.clear();};
canvas.onpointerup=e=>{
  if(!game||!pick||e.button!==0)return;
  if(drag){const moved=drag.moved;drag=null;keys.clear();if(moved)return;}
  const i=pick(e);if(i==null)return;
  selected=i;point=pick.world(e);
  if(placing){action('build',blueprint,i,{...point,rotation});return;}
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
  if(key==='e')gather();
  if(key==='b')inspect('build');
  if(key==='i')inspect('bag');
  if(key==='j')inspect(tab==='missions'?'':'missions');
  if(key==='m'){strategic=!strategic;inspect('atlas');}
  if(key==='r'&&placing){rotation=(rotation+60)%360;const picture=$('panel').querySelector('.blueprint-preview');if(picture)drawBuildingPreview(picture,blueprint,rotation);}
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
