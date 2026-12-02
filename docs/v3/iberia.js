// Fixed campaign landmarks use the same normalized map as the seeded sandbox.
// The available profession and construction catalog is shared by both cultures.
export const FACTIONS = {
  cristiano: {
    id:'cristiano', name:'Reinos cristianos', color:'#a64946', realm:'Marca de las Encinas',
    capital:'Peña del Vado', titles:['Señor','Conde','Marqués','Duque','Capitán','Rey'],
    description:'Señoríos de frontera con tradición de cantería, ganadería y defensa de los pasos.',
    architecture:'Sillería, tejados de teja y torres almenadas', bonus:{stone:2},
    company:'Compañía del Vado', symbol:'torre', rival:'Mesnada del Aljibe'
  },
  moro: {
    id:'moro', name:'Reinos andalusíes', color:'#317d78', realm:'Taifa del Azahar',
    capital:'Medina del Agua', titles:['Alcaide','Capitán','Valí','Emir','Sultán'],
    description:'Taifas de regadío con tradición de huerta, artesanía y comercio mediterráneo.',
    architecture:'Patios, arcos de herradura y alcazabas de tapial', bonus:{food:2},
    company:'Compañía del Azahar', symbol:'estrella', rival:'Mesnada del Torreón'
  }
};
export const factionProfile = key => Object.hasOwn(FACTIONS,key) ? FACTIONS[key] : FACTIONS.cristiano;
export const WORLD_TYPES = {peninsula:'Península ibérica alternativa',procedural:'Archipiélago mediterráneo'};
export const BIOMES = {
  olivar:'Olivar',almendral:'Almendral',vinedo:'Viñedo',palmeral:'Palmeral',naranjal:'Naranjal',
  trigal:'Trigal',huerta:'Huerta de ribera',encinar:'Encinar',monte:'Sierra mediterránea',
  quebrada:'Barranco calizo',arena:'Esparto y dunas',mar:'Mar abierto',rio:'Cauce fluvial',costa:'Costa baja'
};

const peninsula = [
  [.08,.17],[.13,.09],[.20,.12],[.25,.18],[.46,.17],[.58,.22],[.74,.22],[.84,.30],
  [.87,.35],[.80,.42],[.78,.53],[.71,.66],[.74,.72],[.64,.78],[.60,.84],[.46,.85],
  [.36,.92],[.29,.87],[.20,.83],[.13,.85],[.10,.79],[.13,.68],[.09,.61],[.12,.43],
  [.11,.33],[.07,.26]
];
function insidePolygon(x,y,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
function hash(x,y,seed){
  let n=Math.imul(x,0x45d9f3b)^Math.imul(y,0x27d4eb2d)^seed;
  n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);
  return ((n^(n>>>15))>>>0)/4294967296;
}
function noise(x,y,seed){
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
  const t=a*a*(3-2*a),s=b*b*(3-2*b);
  return (1-t)*(1-s)*hash(u,v,seed)+t*(1-s)*hash(u+1,v,seed)
    +(1-t)*s*hash(u,v+1,seed)+t*s*hash(u+1,v+1,seed);
}
const ellipse=(x,y,cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2;
function islands(seed){
  const result=[[.49,.5,.25,.23]];
  for(let i=0;i<8;i++){
    const angle=(i+hash(i,1,seed)*.7)*Math.PI/4;
    result.push([.5+Math.cos(angle)*(.19+.15*hash(i,5,seed)),.5+Math.sin(angle)*(.2+.14*hash(i,7,seed)),
      .08+hash(i,9,seed)*.14,.06+hash(i,11,seed)*.13]);
  }
  return result;
}
function adaptStartingParcel(c,terrain,biome){
  c.terrain=terrain;c.biome=biome;c.reserve=Math.max(24,c.reserve);
}
export function generateIberia(seed,mode='peninsula',size=40){
  const custom=mode==='procedural',isles=custom?islands(seed):[];
  const cells=[];
  for(let r=0;r<size;r++)for(let q=0;q<size;q++){
    // Shear back from axial indices so the peninsula reads west-to-east in the atlas.
    const y=(r+.5)/size,x=(q+.5)/size+.40*(y-.5);
    const climate=noise(x*6,y*6,seed),jitter=custom?.14:.035;
    const u=x+(noise(x*9,y*9,seed+7)-.5)*jitter;
    const v=y+(noise(x*8,y*8,seed+13)-.5)*jitter;
    const land=custom?isles.some(([cx,cy,rx,ry])=>ellipse(u,v,cx,cy,rx,ry)<1)
      :insidePolygon(u,v,peninsula)||ellipse(u,v,.89,.53,.04,.027)<1
        ||ellipse(u,v,.82,.60,.024,.021)<1||ellipse(u,v,.38,1.08,.22,.115)<1;
    const river=Math.min(
      Math.abs(v-(.48+.07*Math.sin(7*u)) )+(u>.61?.3:0),
      Math.abs(v-(.69+.065*Math.sin(8*u)))+(u>.57?.3:0),
      Math.abs(v-(.30+.24*u+.026*Math.sin(14*u)))+(u<.52?.3:0));
    const ridge=Math.min(Math.abs(v-(.23+.065*u)),Math.abs(v-(.64-.32*u)),Math.abs(v-(.86-.12*u)));
    let terrain,biome,region;
    if(!land){terrain='agua';biome='mar';region=y>.91&&x>.27&&x<.58?'Estrecho de las Dos Orillas':x<.36?'Océano occidental':'Mar de Levante';}
    else if(river<.011){terrain='agua';biome='rio';region='Valles fluviales';}
    else if(river<.041){terrain='ribera';biome=y>.62?'naranjal':'huerta';region='Vegas de las Acequias';}
    else if(ridge<.020+climate*.02){terrain='sierra';biome=climate>.47?'monte':'quebrada';region=y<.38?'Cordillera del Norte':y>.68?'Sierras Béticas':'Espinazo de la Meseta';}
    else if(x>.56&&y>.63){terrain=climate>.62?'bosque':'pradera';biome=terrain==='bosque'?'palmeral':'arena';region='Secanos del Sureste';}
    else if(climate>.48){terrain='bosque';biome=y<.40?'encinar':climate>.68?'almendral':'olivar';region=y<.40?'Bosques del Norte':'Lomas del Aceite';}
    else{terrain='pradera';biome=climate>.31?'vinedo':'trigal';region='Meseta central';}
    cells.push({terrain,biome,region,reserve:terrain==='agua'?0:18+Math.floor(hash(q,r,seed+57)*30),owned:false});
  }
  // Promote the first dry ring bordering salt water to a habitable coastal strip.
  for(let r=1;r<size-1;r++)for(let q=1;q<size-1;q++){
    const i=r*size+q,c=cells[i];
    if(c.terrain==='agua'||c.terrain==='sierra')continue;
    if([1,1-size,-size,-1,size-1,size].some(dir=>cells[i+dir].biome==='mar')){
      c.terrain='ribera';c.biome='costa';c.region=q/size<.36?'Costa Atlántica':'Costa de Levante';
    }
  }
  const h=Math.floor((size-1)/2);
  for(let dr=-2;dr<=2;dr++)for(let dq=-2;dq<=2;dq++){
    const c=cells[(h+dr)*size+h+dq];
    if(c.terrain==='agua')adaptStartingParcel(c,'ribera','huerta');
    c.owned=true;
  }
  for(const [dq,dr,terrain,biome] of [[0,0,'pradera','trigal'],[-1,0,'bosque','olivar'],[1,0,'sierra','monte'],[0,1,'ribera','huerta'],[0,-1,'pradera','vinedo']]){
    adaptStartingParcel(cells[(h+dr)*size+h+dq],terrain,biome);
  }
  for(const q of [h-4,h+13]){
    if(q>=0&&q<size)adaptStartingParcel(cells[h*size+q],'pradera','trigal');
  }
  return cells;
}
