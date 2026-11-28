export const names = {wood:'Madera', stone:'Piedra', food:'Víveres', ore:'Mineral', boards:'Tablones', coal:'Carbón', iron:'Hierro', tools:'Herramientas'};
export const prices = {wood:2, stone:3, food:2, ore:4, boards:5, coal:5, iron:12, tools:20};
export const buildings = {
  hall:['Concejo', {boards:3, stone:4}, 'Recauda el tributo de las familias.'],
  house:['Cabaña',{wood:4,stone:2},'Aloja a dos nuevos trabajadores.'],
  farm:['Granja',{wood:4,stone:1},'Cosecha 4 víveres por jornada.',{}, {food:4}],
  store:['Almacén',{wood:6,stone:3},'Amplía el almacén en 40 unidades.'],
  saw:['Aserradero',{wood:5,stone:2},'Convierte 2 maderas en 2 tablones.',{wood:2},{boards:2}],
  mine:['Mina',{wood:4,stone:3},'Extrae 2 minerales de una sierra.',{}, {ore:2},'sierra'],
  kiln:['Carbonera',{wood:4,stone:2},'Convierte 2 maderas en 1 carbón.',{wood:2},{coal:1}],
  forge:['Fundición',{stone:5,boards:2},'Funde 1 mineral y 1 carbón en hierro.',{ore:1,coal:1},{iron:1}],
  smith:['Herrería',{stone:4,boards:2},'Fabrica herramientas con hierro y madera.',{iron:1,wood:1},{tools:1}],
  forest:['Campamento forestal',{wood:3,stone:1},'Tala 2 maderas de un bosque.',{},{wood:2},'bosque'],
  quarry:['Cantera',{wood:4,stone:1},'Extrae 2 piedras de una sierra.',{},{stone:2},'sierra'],
  fish:['Pesquería',{wood:4,stone:2},'Pesca 3 víveres en la ribera.',{},{food:3},'ribera']
};
export const size=40;
export const id=(x,y)=>y*size+x;
export const distance=(a,b)=>Math.abs(a%size-b%size)+Math.abs(Math.floor(a/size)-Math.floor(b/size));
const yields={pradera:'food',bosque:'wood',sierra:'stone',ribera:'food'};
export function create(seed) {
  const cells=Array.from({length:size*size},(_,i)=>{
    const x=i%size,y=Math.floor(i/size),river=27+3*Math.sin(y*.24+seed%4);
    const relief=Math.sin(x*.41+y*.2+seed%9)+Math.cos(y*.49-x*.19);
    const terrain=Math.abs(x-river)<1.4?'agua':Math.abs(x-river)<2.6?'ribera':relief>1.15?'sierra':relief<-.1?'bosque':'pradera';
    return {terrain,reserve:18+(i*7+seed)%30,owned:Math.abs(x-19)<=2&&Math.abs(y-19)<=2};
  });
  for (const [x,y,t] of [[19,19,'pradera'],[18,19,'bosque'],[20,19,'sierra']]) cells[id(x,y)].terrain=t;
  cells[id(32,19)].terrain='pradera';
  return {seed,cells,pos:id(19,19),day:1,pop:2,gold:18,tax:1,wallet:16,npcGold:60,npc:Object.fromEntries(Object.keys(names).map(k=>[k,8])),stock:{wood:10,stone:8,food:12,ore:0,boards:0,coal:0,iron:0,tools:0}};
}
const count=(s,b)=>s.cells.filter(c=>c.build===b).length;
export const capacity=s=>50+40*count(s,'store');
export const housing=s=>2+2*count(s,'house');
const total=obj=>Object.values(obj).reduce((a,b)=>a+b,0);
const canPay=(obj,bill)=>Object.entries(bill).every(([k,v])=>obj[k]>=v);
function change(obj,bill,sign){for(const [k,v] of Object.entries(bill))obj[k]+=sign*v;}
export function act(s,i,action,key){
  const c=s.cells[i];
  if(!c)return 'Fuera del mapa.';
  if(action==='trade'){
    const price=prices[key]; if(!price)return 'Mercancía desconocida.';
    return 'Selecciona comprar o vender.';
  }
  if(action==='buy'||action==='sell'){
    if(!Object.hasOwn(prices,key))return 'Mercancía desconocida.';
    const buy=action==='buy', price=buy?prices[key]+1:prices[key];
    if(buy&&(s.gold<price||!s.npc[key]||total(s.stock)>=capacity(s)))return 'Compra imposible por saldo, existencias o espacio.';
    if(!buy&&(!s.stock[key]||s.npcGold<price))return 'Venta imposible por saldo o existencias.';
    const sign=buy?1:-1;
    s.gold-=sign*price;s.npcGold+=sign*price;s.stock[key]+=sign;s.npc[key]-=sign;
    return 'Intercambio completado.';
  }
  if(distance(s.pos,i)>1)return 'Acércate con las flechas o selecciona una parcela contigua.';
  if(c.terrain==='agua'||i===id(32,19))return 'Esta parcela es inaccesible.';
  if(action==='move'){s.pos=i;return 'Explorador en posición.';}
  if(action==='claim'){
    if(c.owned||!s.cells.some((p,j)=>p.owned&&distance(i,j)===1))return 'Escoge tierra libre junto a tu frontera.';
    const cost=4+distance(i,id(19,19));
    if(s.gold<cost)return 'Falta oro para ampliar el territorio.';
    s.gold-=cost;c.owned=true;return 'Parcela incorporada.';
  }
  if(action==='gather'){
    if(c.build||!c.reserve)return 'Yacimiento agotado u ocupado.';
    const n=Math.min(3,c.reserve,capacity(s)-total(s.stock));
    if(n<=0)return 'Almacén lleno.';
    const resource=yields[c.terrain];s.stock[resource]+=n;c.reserve-=n;
    return '+'+n+' · '+names[resource];
  }
  const b=buildings[key];
  if(action!=='build'||!b)return 'Acción desconocida.';
  if(!c.owned||c.build||(b[5]&&b[5]!==c.terrain))return 'Se necesita una parcela propia libre y de terreno compatible.';
  if(!canPay(s.stock,b[1]))return 'Faltan materiales.';
  change(s.stock,b[1],-1);c.build=key;return b[0]+' en servicio.';
}
export function advance(s){
  let workers=s.pop,working=0;
  for(const c of s.cells){
    const b=buildings[c.build]; if(!workers||!b?.[4])continue;
    if(!canPay(s.stock,b[3])||total(s.stock)-total(b[3])+total(b[4])>capacity(s)||(b[5]&&c.reserve<total(b[4])))continue;
    change(s.stock,b[3],-1);change(s.stock,b[4],1);
    if(b[5])c.reserve-=total(b[4]);workers--;working++;
  }
  const hungry=s.stock.food<s.pop;s.stock.food=Math.max(0,s.stock.food-s.pop);
  if(hungry)s.pop=Math.max(1,s.pop-1);
  else if(s.stock.food>=4&&s.pop<housing(s))s.pop++;
  if(count(s,'hall')){const tax=Math.min(s.wallet,s.pop*s.tax);s.gold+=tax;s.wallet-=tax;}
  if(s.day%2===0&&s.npc.food<20)s.npc.food+=2;
  s.day++;
  return (hungry?'Escasez de víveres. ':'')+working+' trabajadores produjeron esta jornada.';
}
