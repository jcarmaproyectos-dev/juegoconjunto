const definitions = {
  wood:['Madera','Troncos para construir, fabricar y alimentar hornos.','material'],
  stone:['Piedra','Roca de cantera para construir edificios, murallas y caminos.','material'],
  food:['Víveres','Alimentos que el personaje y la población consumen.','food'],
  ore:['Mineral','Roca con metal que se transforma en hierro en la fundición.','material'],
  boards:['Tablones','Madera serrada para construcciones especializadas.','material'],
  coal:['Carbón','Combustible para la fundición.','material'],
  iron:['Hierro','Metal refinado empleado en herramientas y equipamiento.','material'],
  tools:['Herramientas','Útiles de trabajo fabricados en la herrería.','equipment'],
  grain:['Grano','Cereal de los trigales que se procesa en el molino.','food'],
  flour:['Harina','Cereal molido para la panadería.','food'],
  gold:['Oro','Moneda utilizada en transacciones e impuestos.','currency'],
  water:['Agua','Agua para beber de un pozo o de la ribera.','food'],
  sword:['Espada','Arma de combate a corta distancia.','equipment'],
  bow:['Arco','Arma de proyectiles a distancia.','equipment'],
  spear:['Lanza','Arma de asta para unidades de infantería.','equipment'],
};
export const resourceDetails = Object.freeze(Object.fromEntries(
  Object.entries(definitions).map(([key,[name,description,category]])=>[key,{name,description,category}]),
));

export function resourceIconUrl(key) {
  const name=Object.hasOwn(resourceDetails,key)?key:'unknown';
  return new URL('./assets/items/'+name+'.png',import.meta.url).href;
}

export function resourceIcon(key,{className='resource-icon',labelled=false}={}) {
  const detail=Object.hasOwn(resourceDetails,key)?resourceDetails[key]:null;
  const image=document.createElement('img');
  image.src=resourceIconUrl(key);
  image.className=className;
  image.width=24;
  image.height=24;
  image.alt=labelled?(detail?.name||'Recurso'):'';
  image.title=detail?detail.name+' · '+detail.description:'Recurso';
  image.draggable=false;
  image.style.imageRendering='pixelated';
  return image;
}
