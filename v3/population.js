import {findHexPath} from './hex.js';
import {axial, center, id, indexAt, size, workforce} from './world.js';
import {soldiers} from './strategy.js';

const capital = id(19, 19);
const maximumSprites = 48;
const caches = new WeakMap();
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const index = ({q, r}) => q >= 0 && q < size && r >= 0 && r < size ? id(q, r) : -1;
const colors = {
  farm: '#b18a46', field: '#a89553', forest: '#4b8270', saw: '#628575',
  mine: '#6f6695', quarry: '#879394', coalpit: '#535b65', forge: '#907aa7',
  smith: '#627581', kiln: '#ad7351', mill: '#809357', bakery: '#ad7951',
  fish: '#578998', guard: '#7185a6',
};
const civilianColors = ['#7d9370', '#9d7663', '#727fab', '#9b8a52'];

function settlementSites(state) {
  const houses = [];
  const land = [];
  state.cells.forEach((cell, cellIndex) => {
    if (!cell.owned || cell.terrain === 'agua') return;
    land.push(cellIndex);
    for (const site of cell.structures || []) {
      if (site.key === 'house') houses.push({cellIndex, x: site.x, y: site.y});
    }
  });
  const jobs = workforce(state).jobs.filter(job => job.assigned);
  return {houses, jobs, land};
}

function door(site, offset = 0) {
  const entrance = {x: site.x + offset, y: site.y + 17};
  return indexAt(entrance.x, entrance.y) === site.cellIndex
    ? entrance
    : {x: site.x, y: site.y};
}

function routeBetween(state, startCell, endCell) {
  const path = findHexPath(axial(startCell), axial(endCell), point => {
    const cell = state.cells[index(point)];
    return cell?.owned && cell.terrain !== 'agua';
  });
  return path.map(point => center(index(point)));
}

function makeSchedule(waypoints, speed, working) {
  let duration = 0;
  const legs = [];
  const append = (from, to, milliseconds, activity) => {
    if (milliseconds <= 0) return;
    legs.push({from, to, activity, ends: duration + milliseconds, duration: milliseconds});
    duration += milliseconds;
  };
  const walk = points => {
    for (let i = 1; i < points.length; i++) {
      append(points[i - 1], points[i], distance(points[i - 1], points[i]) / speed * 1000, 'walk');
    }
  };
  walk(waypoints);
  const target = waypoints.at(-1);
  append(target, target, 2350, working ? 'work' : 'idle');
  walk([...waypoints].reverse());
  append(waypoints[0], waypoints[0], 1350, 'idle');
  return {legs, duration};
}

function makePopulation(state, {houses, jobs}) {
  const count = Math.min(maximumSprites, Math.max(0, Math.floor(state.pop)));
  const totalMilitary = Math.max(0, soldiers(state));
  const military = state.pop <= maximumSprites
    ? totalMilitary
    : Math.min(count - 1, totalMilitary && Math.max(1, Math.round(count * totalMilitary / state.pop)));
  const home = state.capital ?? capital;
  const camp = center(home);
  return Array.from({length: count}, (_, i) => {
    const isGuard = i < military;
    const job = isGuard ? undefined : jobs[i - military];
    const house = houses[Math.floor(i / 2)];
    const angle = ((i * 137 + (state.seed >>> 0) % 360) % 360) * Math.PI / 180;
    const start = house ? door(house, i % 2 ? 9 : -9) : {
      x: camp.x + Math.cos(angle) * 29,
      y: camp.y + Math.sin(angle) * 24,
    };
    const nearby = {
      x: start.x + Math.cos(angle + .7) * (isGuard ? 66 : 31),
      y: start.y + Math.sin(angle + .7) * (isGuard ? 48 : 25),
    };
    const startCell = house?.cellIndex ?? home;
    const nearbyCell = state.cells[indexAt(nearby.x, nearby.y)];
    const stroll = indexAt(nearby.x, nearby.y) === startCell && nearbyCell.terrain !== 'agua'
      ? nearby : center(startCell);
    const path = job && startCell !== job.cellIndex ? routeBetween(state, startCell, job.cellIndex) : [];
    const waypoints = !job ? [start, stroll]
      : startCell === job.cellIndex || path.length ? [start, ...path, door(job)]
        : [center(job.cellIndex), door(job)];
    const role = isGuard ? 'guard' : job?.key ?? 'civilian';
    const color = colors[role] ?? civilianColors[i % civilianColors.length];
    const phase = i * 1397 + (state.seed >>> 0) % 2800;
    return {
      id: i, role, color, phase, jobCellIndex: job?.cellIndex, jobStructureIndex: job?.structureIndex,
      ...makeSchedule(waypoints, 42 + (i % 5) * 5, job?.active),
    };
  });
}

// Render-only schedules are rebuilt when population, mobilisation or construction change.
export function populationAt(state, time) {
  let cached = caches.get(state);
  if (!cached || cached.pop !== state.pop || cached.military !== soldiers(state) || time >= cached.checkAt) {
    const sites = settlementSites(state);
    const layout = JSON.stringify(sites);
    if (!cached || cached.layout !== layout || cached.pop !== state.pop || cached.military !== soldiers(state)) {
      cached = {pop: state.pop, military: soldiers(state), layout, plans: makePopulation(state, sites)};
      caches.set(state, cached);
    }
    cached.checkAt = time + 500;
  }
  return cached.plans.map(({id, role, color, phase, legs, duration, jobCellIndex, jobStructureIndex}) => {
    const elapsed = ((time + phase) % duration + duration) % duration;
    const leg = legs.find(segment => elapsed < segment.ends);
    const t = 1 - (leg.ends - elapsed) / leg.duration;
    return {
      id, role, color, jobCellIndex, jobStructureIndex,
      activity: leg.activity,
      time: time + phase,
      facing: leg.to.x < leg.from.x ? -1 : 1,
      x: leg.from.x + (leg.to.x - leg.from.x) * t,
      y: leg.from.y + (leg.to.y - leg.from.y) * t,
    };
  });
}
