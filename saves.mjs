// World snapshots and their preceding revision are committed in one IndexedDB transaction.
import {upgrade, names, buildings, size} from './world.mjs';

let opened;
function database() {
  if (!opened) opened = new Promise((resolve, reject) => {
    const request = indexedDB.open('kingdoms-of-ash', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('slots', {keyPath:'id'});
      db.createObjectStore('worlds');
      db.createObjectStore('backups');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opened = null; reject(request.error); };
  });
  return opened;
}
function result(req) {
  return new Promise((resolve,reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function transaction(stores, mode, run) {
  const db = await database();
  const tx = db.transaction(stores,mode);
  const done = new Promise((resolve,reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error('Operación cancelada.'));
  });
  const [value] = await Promise.all([run(key => tx.objectStore(key)), done]);
  return value;
}
const title = name => String(name || 'Valle de Bruma').trim().slice(0,64) || 'Valle de Bruma';
const nonnegative = v => Number.isSafeInteger(v) && v >= 0;
function verify(s) {
  const valid = s && Number.isFinite(s.seed) && nonnegative(s.day) && nonnegative(s.pos)
    && s.pos < size*size && Array.isArray(s.cells) && s.cells.length === size*size
    && ['gold','tax','wallet','pop','npcGold'].every(k=>nonnegative(s[k]))
    && s.stock && s.npc && Object.keys(names).every(k=>[s.stock,s.npc].every(inv=>
      nonnegative(inv[k]) || (s.version!==2 && ['grain','flour'].includes(k) && inv[k]===undefined)))
    && s.cells.every(c=>c && typeof c.terrain==='string' && nonnegative(c.reserve)
      && (!c.build || Object.hasOwn(buildings,c.build))
      && (!c.structures || (Array.isArray(c.structures) && c.structures.every(b=>Object.hasOwn(buildings,b.key)&&Number.isFinite(b.x)&&Number.isFinite(b.y)))));
  if (!valid) throw Error('El archivo contiene una partida incompleta o incompatible.');
  upgrade(s);
  return s;
}
export function saveGame(id,name,state) {
  const snapshot = structuredClone(state);
  return transaction(['slots','worlds','backups'],'readwrite',async store=>{
    const old = await result(store('worlds').get(id));
    if (old) store('backups').put(old,id);
    store('worlds').put(snapshot,id);
    store('slots').put({id,name:title(name),updated:Date.now(),day:snapshot.day,version:2});
  });
}
let migration;
async function migrate() {
  let raw;
  try {raw=localStorage.getItem('kingdoms-of-ash-v1');} catch {return;}
  if (!raw || localStorage.getItem('ash-v1-migrated')) return;
  const already = await transaction(['slots'],'readonly',s=>result(s('slots').get('legacy')));
  if (!already) {
    let world;
    try {world=verify(JSON.parse(raw));} catch {return;}
    await saveGame('legacy','Valle de Bruma · V1',world);
  }
  localStorage.setItem('ash-v1-migrated','1');
}
export async function listSaves() {
  migration ??= migrate().catch(e=>{migration=null;throw e;});
  await migration;
  const slots=await transaction(['slots'],'readonly',s=>result(s('slots').getAll()));
  return slots.sort((a,b)=>b.updated-a.updated);
}
export async function loadSave(id) {
  const world=await transaction(['worlds'],'readonly',s=>result(s('worlds').get(id)));
  return world ? verify(world) : null;
}
export function deleteSave(id) {
  return transaction(['slots','worlds','backups'],'readwrite',s=>{
    for(const key of ['slots','worlds','backups']) s(key).delete(id);
  });
}
export function renameSave(id,name) {
  return transaction(['slots'],'readwrite',async s=>{
    const slot=await result(s('slots').get(id));
    if(!slot) throw Error('Partida desconocida.');
    slot.name=title(name);s('slots').put(slot);
  });
}
export async function restoreBackup(id) {
  return transaction(['slots','worlds','backups'],'readwrite',async s=>{
    const previous=await result(s('backups').get(id));
    if(!previous)throw Error('Aún no existe una copia anterior.');
    const slot=await result(s('slots').get(id));
    const current=await result(s('worlds').get(id));
    s('backups').put(current,id);s('worlds').put(previous,id);
    s('slots').put({...slot,day:previous.day,updated:Date.now()});
    return verify(previous);
  });
}
export async function exportSave(id) {
  const slot=(await listSaves()).find(s=>s.id===id);
  if(!slot)throw Error('Partida desconocida.');
  const state=await loadSave(id);
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'kingdoms-of-ash',version:2,name:slot.name,state})],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=title(slot.name)+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export async function importSave(file) {
  if(file.size>16*1024*1024)throw Error('El archivo supera los 16 MiB.');
  const data=JSON.parse(await file.text());
  if(data.format!=='kingdoms-of-ash'||data.version!==2)throw Error('Formato de partida incompatible.');
  const id=crypto.randomUUID();
  await saveGame(id,data.name,verify(data.state));return id;
}
