import {resourceIcon,resourceDetails} from './resource-icons.js';
import {capacity,workforce,names,buildings} from './world.js';
import {seasonFor} from './calendar.js';
import {itemCount,PACK_LIMIT} from './inventory.js';

const view={filter:'Todos',sort:'name',item:'wood'};
const title=key=>resourceDetails[key]?.name||names[key]||key;
const categoryLabels={material:'Materiales',food:'Alimentos',equipment:'Equipo',currency:'Monedas'};
const group=key=>categoryLabels[resourceDetails[key]?.category]||'Otros';

function element(parent,tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);return node;
}
export function badge(parent,key,value,description){
  const node=element(parent,'span',null,'item-badge');
  node.append(resourceIcon(key));element(node,'span',value);
  node.title=description||title(key);
  return node;
}
function planned(s){
  const incoming={},outgoing={},season=seasonFor(s.day);
  for(const job of workforce(s).jobs){
    if(!job.active)continue;
    const def=buildings[job.key];
    for(const [k,n] of Object.entries(def[3]||{}))outgoing[k]=(outgoing[k]||0)+n;
    const output=job.key==='farm'?{food:season.farm}:job.key==='field'?{grain:season.field}:def[4];
    for(const [k,n] of Object.entries(output||{}))incoming[k]=(incoming[k]||0)+n;
  }
  outgoing.food=(outgoing.food||0)+s.pop;
  return {incoming,outgoing};
}
function options(parent,label,entries,current,callback){
  const field=element(parent,'label',label),select=element(field,'select');
  for(const [k,v] of entries)select.add(new Option(v,k));
  select.value=current;select.onchange=()=>callback(select.value);return select;
}
export function warehouse(parent,s,action){
  const box=element(parent,'section',null,'warehouse');
  const used=itemCount(s.stock),limit=capacity(s),pack=s.player.pack||{},cargo=s.strategy?.caravan;
  const {incoming,outgoing}=planned(s);
  element(box,'h3','Almacén del reino');
  element(box,'div',used+' / '+limit+' unidades · '+Math.max(0,limit-used)+' libres','warehouse-meter');
  const capacityBar=element(box,'progress');capacityBar.max=limit;capacityBar.value=used;capacityBar.setAttribute('aria-label','Capacidad utilizada');
  const controls=element(box,'div',null,'stock-options');
  const categories=[...new Set(Object.keys(names).map(group))];
  options(controls,'Categoría',['Todos',...categories].map(v=>[v,v]),view.filter,v=>{view.filter=v;render();});
  options(controls,'Orden',[['name','Nombre'],['count','Cantidad']],view.sort,v=>{view.sort=v;render();});
  const grid=element(box,'div',null,'stock-slots');
  const detail=element(box,'div',null,'stock-detail');
  function render(){
    grid.replaceChildren();
    const keys=Object.keys(names).filter(k=>view.filter==='Todos'||group(k)===view.filter);
    keys.sort((a,b)=>(view.sort==='count'?s.stock[b]-s.stock[a]:0)||title(a).localeCompare(title(b),'es'));
    if(!keys.includes(view.item))view.item=keys[0];
    for(const k of keys){
      const inTransit=cargo?.key===k?3:0;
      const slot=element(grid,'button',null,'stock-slot');
      slot.type='button';slot.setAttribute('aria-pressed',String(k===view.item));
      slot.title=title(k)+' · '+resourceDetails[k].description+'\nProducción prevista: '+(incoming[k]||0)+' · Consumo previsto: '+(outgoing[k]||0)+' por jornada';
      slot.append(resourceIcon(k));element(slot,'b',String(s.stock[k]));element(slot,'span',title(k));
      if(inTransit)element(slot,'small','En ruta: '+inTransit);
      slot.onclick=()=>{view.item=k;render();grid.querySelector('[aria-pressed=true]')?.focus();};
    }
    const k=view.item;
    detail.replaceChildren();
    if(!k)return;
    badge(detail,k,title(k));element(detail,'p',resourceDetails[k].description);
    element(detail,'p','Disponible '+s.stock[k]+' · En tránsito '+(cargo?.key===k?3:0));
    element(detail,'p','Próxima jornada · Producción '+(incoming[k]||0)+' · Consumo previsto '+(outgoing[k]||0));
    element(detail,'h3','Mochila · '+itemCount(pack)+' / '+PACK_LIMIT);
    element(detail,'p','Transportas '+(pack[k]||0)+' de '+title(k).toLowerCase()+'.');
    const buttons=element(detail,'div',null,'row');
    for(const [label,verb] of [['Retirar 1','withdraw'],['Depositar 1','deposit']]){
      const button=element(buttons,'button',label);
      button.disabled=verb==='withdraw'?(s.stock[k]<1||itemCount(pack)>=PACK_LIMIT):(!(pack[k]>0)||used>=limit);
      button.onclick=()=>action(verb,k,s.pos);
    }
  }
  render();
}
