// Original pixel textures. Terrain shading and texture placement are seeded.
export const terrainColors = {
  pradera: '#8f9f60', bosque: '#627d55', agua: '#4b8691',
  sierra: '#8b8b76', ribera: '#b5aa75'
};

export const edgeNeighbors = [[1,-1],[1,0],[0,1],[-1,1],[-1,0],[0,-1]];

const pigment = {
  pradera: ['#c5bf795b','#6d87556b','#5474475c'],
  bosque: ['#a5a96154','#49644889','#3a54456a'],
  agua: ['#9ec3ba64','#39778085','#34667170'],
  sierra: ['#c9bba37d','#666a5e72','#545e526b'],
  ribera: ['#ded09276','#9b935975','#7e875a67']
};

export function randomFrom(seed) {
  let n = seed | 0;
  return () => {
    n = Math.imul(n, 1664525) + 1013904223 | 0;
    return (n >>> 0) / 4294967296;
  };
}

function fillPolygon(g, points, color) {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath();
  g.fill();
}

export function paintGround(g, type, variant, corners) {
  const rand = randomFrom(621 + variant * 251);
  const palette = pigment[type] || pigment.pradera;
  const water = type === 'agua';
  fillPolygon(g, corners, terrainColors[type] || terrainColors.pradera);
  g.clip();
  // Broad, softly dithered ground patches make the fine marks feel clustered.
  for (let i = 0; i < 32; i++) {
    const x = rand()*116-58, y = rand()*132-66;
    const rx = 4+rand()*19, ry = 2+rand()*9;
    g.fillStyle = i % 2 ? '#f4c98520' : '#173e2a21';
    for (let row = -Math.floor(ry); row <= ry; row++) {
      const span = Math.floor(rx*Math.sqrt(Math.max(0, 1-(row/ry)**2)));
      if (span > 0) g.fillRect(x-span | 0, y+row | 0, span*2, 1);
    }
  }
  for (let i = 0; i < 400; i++) {
    const x = rand()*116-58 | 0, y = rand()*132-66 | 0;
    g.fillStyle = palette[i % 3];
    g.fillRect(x, y, water ? 2+(rand()*9 | 0) : 1+(rand()*2 | 0), 1);
    if (!water && i % 13 === 0) {
      g.fillStyle = palette[2];
      g.fillRect(x, y-2, 1, 2);
      g.fillRect(x+2, y-1, 1, 2);
      g.fillStyle = palette[0];
      g.fillRect(x-1, y+1, 3, 1);
    }
  }
}

export function paintTransition(g, a, b, x, y, kind, neighbor, scale) {
  if (kind === neighbor) return;
  const wet = kind === 'agua' || neighbor === 'agua';
  const base = wet ? kind === 'agua' ? '#3d777d' : '#cbb383' : terrainColors[neighbor];
  if (!base) return;
  // Irregular edges narrow into the tile. The same geometry works at every zoom.
  const inside = (a, b, t, depth) => {
    const ex = a[0] + (b[0]-a[0])*t, ey = a[1] + (b[1]-a[1])*t;
    return [ex+(x-ex)*depth, ey+(y-ey)*depth];
  };
  const lip = [[0,.01],[.13,.13],[.28,.071],[.42,.16],[.58,.11],[.71,.145],[.86,.078],[1,.02]];
  fillPolygon(g, [a, b, ...lip.reverse().map(([t,d])=>inside(a,b,t,d))], base + (wet ? '9c' : '5c'));
  if (!wet || kind !== 'agua' || scale < .42) return;
  g.lineWidth = Math.max(1, scale*1.35);
  g.strokeStyle = '#c9e6d6a5';
  g.beginPath();
  for (const [t1,t2,depth] of [[.13,.24,.055],[.36,.51,.07],[.68,.78,.062]]) {
    g.moveTo(...inside(a,b,t1,depth));
    g.lineTo(...inside(a,b,t2,depth));
  }
  g.stroke();
}
