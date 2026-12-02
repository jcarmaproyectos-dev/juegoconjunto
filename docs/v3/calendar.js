const length = 8;
const seasons = [
  {name:'Primavera', farm:4, field:3},
  {name:'Verano', farm:5, field:4},
  {name:'Otoño', farm:6, field:5},
  {name:'Invierno', farm:2, field:1}
];

export function seasonFor(journey) {
  const offset = (Math.max(1, journey) - 1) % (length * seasons.length);
  return {...seasons[Math.floor(offset / length)], day:offset % length + 1, length};
}
