const outfitCache = new Map();
const workTools = {
  farm:'sickle', field:'sickle', forest:'axe', saw:'axe', mine:'pick', quarry:'pick',
  coalpit:'pick', forge:'hammer', smith:'hammer', fish:'rod',
};
const skins = [['#c88762','#eac18a'],['#9b634b','#d59c71'],['#a46d52','#dcad86']];

function pixel(g,x,y,w,h,color) {
  g.fillStyle=color;
  g.fillRect(x,y,w,h);
}

function cloth(color) {
  if (outfitCache.has(color)) return outfitCache.get(color);
  const number=Number.parseInt(color.slice(1),16);
  const channels=[number>>16&255,number>>8&255,number&255];
  const shade=(scale,offset)=>'rgb('+channels.map(n=>Math.min(255,Math.round(n*scale+offset))).join(',')+')';
  const swatch=[shade(.61,0),color,shade(.8,66)];
  outfitCache.set(color,swatch);
  return swatch;
}

function drawTool(g, kind, swing, arm) {
  if (!kind) return;
  g.save();
  g.translate(7,-13+arm);
  g.rotate(swing);
  pixel(g,0,-12,2,18,'#372e26');
  pixel(g,1,-11,1,16,'#a37750');
  if (kind==='sword') {
    pixel(g,-3,-9,8,2,'#bba46d');
    pixel(g,0,-23,3,14,'#738e94');
    pixel(g,1,-23,1,13,'#e1ece0');
    pixel(g,1,-24,1,1,'#e1ece0');
  } else if (kind==='axe') {
    pixel(g,1,-13,6,6,'#46585d');
    pixel(g,2,-13,5,2,'#adc7c2');
    pixel(g,5,-11,3,4,'#d7e0cc');
  } else if (kind==='pick') {
    pixel(g,-5,-13,11,2,'#879a9d');
    pixel(g,-6,-12,2,3,'#b3c1b6');
    pixel(g,4,-12,3,3,'#c7d7c7');
  } else if (kind==='hammer') {
    pixel(g,-3,-14,9,5,'#617378');
    pixel(g,-3,-14,9,2,'#b7c8c0');
  } else if (kind==='sickle') {
    pixel(g,0,-13,6,2,'#afc7c3');
    pixel(g,5,-12,2,4,'#cfdbc1');
    pixel(g,4,-9,2,2,'#afc7c3');
  } else if (kind==='bow') {
    for(let i=0;i<13;i++){
      const side=Math.round(Math.sin(i/12*Math.PI)*5);
      pixel(g,2+side,-14+i,2,1,'#c7a975');
    }
    pixel(g,1,-13,1,11,'#e0cba6');
  } else if (kind==='rod') {
    pixel(g,1,-17,1,10,'#c2a277');
    pixel(g,2,-17,3,1,'#c2a277');
    pixel(g,5,-16,1,13,'#cdd0b393');
  } else {
    pixel(g,0,-16,2,5,'#b6c8c3');
    pixel(g,1,-17,1,2,'#d9e3cb');
  }
  g.restore();
}

// Feet anchor at the origin so actors share depth ordering with buildings.
export function paintPerson(g,{color,time,moving=false,role='traveler',working=false,variant=0,action,source,faction}) {
  const adventurer=role==='traveler';
  const farmer=role==='farm'||role==='field';
  const guard=role==='guard';
  const archer=role==='archer';
  const scout=role==='scout';
  const wrapped=faction==='moro'&&(guard||archer||scout||adventurer);
  const walking=moving&&!action;
  const stride=walking?[-2,0,2,0][Math.floor(time/90)%4]:0;
  const step=Math.abs(stride)>1?-1:0;
  const strike=action?.type==='strike';
  const workSwing=action?Math.sin(action.progress*Math.PI*2):working?Math.sin(time/140):0;
  const swingAngle=strike?-1.35+Math.sin(Math.PI*action.progress)*2.5:-.43+workSwing*.8;
  const [shadow,mid,highlight]=cloth(color);
  const [skinShade,skin]=skins[variant%skins.length];
  const arm=Math.round(workSwing*3);
  const cap=guard?'#607880':farmer?'#b68b4c':adventurer?'#765039':'#61564a';
  const capLight=guard?'#a1aeb2':farmer?'#e7c882':adventurer?'#bb8258':'#977c59';
  const boot='#3e342b';

  pixel(g,-8,0,16,2,'#24373150');
  pixel(g,-6,2,12,1,'#24373130');
  pixel(g,-5,-7+stride,5,7-stride,'#615043');
  pixel(g,1,-7-stride,5,7+stride,'#4e493e');
  pixel(g,-5,-3+stride,5,3,boot);
  pixel(g,1,-3-stride,5,3,boot);
  pixel(g,-5,-2+stride,2,1,'#9b7960');
  pixel(g,4,-2-stride,3,1,'#8e7357');

  g.save();
  g.translate(strike?Math.round(Math.sin(Math.PI*action.progress)*3):0,step);
  // Coat and folds retain a silhouette while walking or working.
  pixel(g,-5,-20,11,3,shadow);
  pixel(g,-7,-17,14,9,shadow);
  pixel(g,-8,-8,16,3,shadow);
  pixel(g,-5,-18,11,12,mid);
  pixel(g,-5,-17,3,9,highlight);
  pixel(g,4,-15,2,8,shadow);
  pixel(g,-6,-9,13,2,'#473a30');
  pixel(g,1,-9,3,2,'#d1a96a');
  pixel(g,2,-9,1,1,'#765139');

  if(adventurer) {
    pixel(g,-9,-18,5,10,'#734832');
    pixel(g,-10,-16,3,7,'#ad7748');
    pixel(g,-8,-17,2,9,'#c28f5b');
    pixel(g,-2,-19,7,3,'#d9b479');
    pixel(g,-1,-17,2,4,'#a98153');
  }

  pixel(g,-4,-27,8,8,skinShade);
  pixel(g,-2,-26,7,6,skin);
  pixel(g,-4,-25,2,6,'#695249');
  pixel(g,2,-24,2,1,'#37362e');
  pixel(g,4,-23,2,2,skin);
  pixel(g,1,-20,4,1,'#955f48');
  pixel(g,-5,-29,10,3,cap);
  pixel(g,-3,-31,6,2,capLight);
  pixel(g,farmer?-8:-5,-27,farmer?16:12,2,cap);
  pixel(g,-3,-29,7,1,capLight);
  if(guard&&!wrapped)pixel(g,-1,-29,2,7,capLight);
  if(wrapped){
    pixel(g,-6,-30,12,4,'#c3ab80');
    pixel(g,-4,-32,7,2,'#e0c9a0');
    pixel(g,-6,-27,11,2,'#e3cf9e');
    pixel(g,-5,-26,2,9,'#b4996a');
    pixel(g,1,-29,4,1,'#e8d6ac');
  }

  pixel(g,-7,-16,3,6,highlight);
  pixel(g,-8,-10+stride,3,3,skinShade);
  pixel(g,5,-17+arm,3,6,mid);
  pixel(g,6,-13+arm,3,3,skin);

  if(guard) {
    pixel(g,-12,-15,7,8,'#3f433d');
    pixel(g,-11,-15,5,6,'#8b674b');
    if(wrapped){
      pixel(g,-9,-14,1,1,'#dfc384');pixel(g,-10,-13,3,1,'#dfc384');pixel(g,-9,-12,1,1,'#dfc384');
    }else{
      pixel(g,-10,-14,1,5,'#c6ad75');pixel(g,-11,-10,5,1,'#c6ad75');
    }
    pixel(g,-10,-7,4,2,'#706044');
    drawTool(g,'spear',strike?swingAngle:.08,arm);
  } else {
    const tool=strike?(archer?'bow':'sword'):action?.type==='build'?'hammer':action?.type==='gather'
      ? source==='stone'||source==='ore'?'pick':source==='food'?'sickle':'axe'
      : archer?'bow':working?workTools[role]:undefined;
    drawTool(g,tool,tool?swingAngle:0,arm);
  }
  g.restore();
}
