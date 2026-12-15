// worldgen.js — builds the seeded pass: nine connected regions in a
// serpentine climb, one quest with a true clue, gear that gates hazards,
// foes with readable intent, and the changed pass for the way back.
import { makeRng, key } from './rng.js';

export const W = 54, H = 30;           // whole pass, in ASCII cells
export const SW = 18, SH = 10;         // one region: 3 x 3 of these

// Serpentine numbering: 1-2-3 along the valley, 4-5-6 back across the
// shoulder, 7-8-9 to the summit. Neighbouring numbers always touch.
const NUMBER = [[7, 8, 9], [6, 5, 4], [1, 2, 3]];
export const regionAt = (x, y) =>
  NUMBER[Math.min(2, Math.floor(y / SH))][Math.min(2, Math.floor(x / SW))];
export const regionBox = (n) => {
  for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++)
    if (NUMBER[sy][sx] === n) return { x0: sx * SW, y0: sy * SH, cx: sx * SW + 9, cy: sy * SH + 5 };
  return { x0: 0, y0: 0, cx: 9, cy: 5 };
};

const NAMES = {
  1: ['Trailhead Pines', 'Mulegate Meadow', 'First Cairn Flats'],
  2: ['Goatbell Hollow', 'Larchwater Ford', 'Shepherd Steps'],
  3: ['Windcomb Rise', 'Ravenroost Shelf', 'The Long Switchback'],
  4: ['Chasm of Bells', 'Widowmaker Traverse', 'Echo Gorge'],
  5: ['Glassice Shoulder', 'Whiteout Terrace', 'Sastrugi Fields'],
  6: ['Lanternless Deep', 'The Sunken Stair', 'Mothdark Galleries'],
  7: ['Avalanche Choir', 'Boulderfall Balcony', 'The Broken Cornice'],
  8: ['Wardstone Ring', 'Cursebound Col', 'The Howling Saddle'],
  9: ['Summit Shrine', 'The Ninth Cairn', 'Roof of the Pass'],
};

export const GEAR = [
  { id: 'rope', glyph: '+', name: 'climbing rope', region: 2, hazard: '=',
    fx: 'cross the = chasm in region 4 safely' },
  { id: 'crampons', glyph: '+', name: 'iron crampons', region: 3, hazard: '/',
    fx: 'walk the / ice slope in region 5 without sliding' },
  { id: 'lantern', glyph: '+', name: 'storm lantern', region: 5, hazard: 'D',
    fx: 'see through the D dark galleries of region 6; wolves fear its light' },
  { id: 'charm', glyph: '+', name: 'ward charm', region: 6, hazard: '&',
    fx: 'pass the & ward stones of region 8 un-cursed' },
];
export const HAZARD_NAME = { '=': 'chasm', '/': 'ice slope', 'D': 'pitch dark', '&': 'ward stones' };

const QUESTS = [
  { id: 'relic', verb: 'RECOVER THE RELIC',
    thing: ['the Sun Bell', 'the Pilgrim Crown', 'the Star Anvil shard'],
    goal: 'Take it from region 9 and carry it back down to the > trailhead in region 1.' },
  { id: 'curse', verb: 'BREAK THE CURSE',
    thing: ['the curse on the pass', 'the winter curse', 'the curse of the Ninth Cairn'],
    goal: 'Reach the shrine in region 9, break it with the ward charm, then return to the > trailhead.' },
  { id: 'beast', verb: 'DRIVE OUT THE BEAST',
    thing: ['the Pale Beast', 'Old Man Avalanche', 'the Summit Mauler'],
    goal: 'Face it in region 9 and drive it from the pass, then return to the > trailhead.' },
];

const FOES = [
  { glyph: 'w', name: 'grey wolf', hp: 9, dmg: 3, regions: [2, 3, 4, 7],
    intent: 'lunges if you stand in the open; fears lantern light and fire',
    fear: 'lantern' },
  { glyph: 'd', name: 'scree hound', hp: 7, dmg: 2, regions: [3, 4, 5],
    intent: 'circles to your downhill side, then snaps at your heels',
    fear: 'stone' },
  { glyph: 'r', name: 'thieving raven', hp: 4, dmg: 1, regions: [2, 3, 6],
    intent: 'dives for your pack — it wants a ration, not your life',
    fear: 'stone' },
  { glyph: 'b', name: 'toll bandit', hp: 12, dmg: 3, regions: [4, 6, 8],
    intent: 'blocks the trail and demands a ration or a fight',
    fear: 'flare' },
  { glyph: 'W', name: 'ice wraith', hp: 11, dmg: 4, regions: [5, 7, 8],
    intent: 'drifts through snow; its touch drains stamina, then blood',
    fear: 'flare' },
  { glyph: 'm', name: 'bold marmot', hp: 5, dmg: 1, regions: [1, 2, 3],
    intent: 'guards its burrow and whistles warnings to everything nearby',
    fear: 'ration' },
];

export function buildWorld(seedText) {
  const rng = makeRng(seedText);
  const tiles = [];
  const names = {};
  for (let n = 1; n <= 9; n++) names[n] = rng.pick(NAMES[n]);

  // Base terrain by altitude: meadow -> scree -> snow, peaks and pines.
  for (let y = 0; y < H; y++) {
    tiles.push([]);
    for (let x = 0; x < W; x++) {
      const region = regionAt(x, y);
      const alt = region / 9;
      let t = region <= 3 ? ',' : region <= 6 ? ':' : '*';
      const r = rng.next();
      if (r < 0.05 + alt * 0.13) t = '^';                 // peak / cliff wall
      else if (r < 0.16 && region <= 4) t = 'T';          // pines = cover
      else if (r < 0.19 && region <= 3) t = '~';          // meltwater
      else if (r < 0.30) t = '.';                         // open ground
      tiles[y].push(t);
    }
  }

  // Carve the serpentine trail through every region centre, so all nine
  // regions are connected by a walkable line whatever the seed rolls.
  const centres = [];
  for (let n = 1; n <= 9; n++) centres.push(regionBox(n));
  const carve = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) tiles[y][x] = '.'; };
  let px = centres[0].cx - 6, py = centres[0].cy + 3;
  const start = { x: px, y: py };
  for (const c of centres) {
    while (px !== c.cx) { carve(px, py); px += Math.sign(c.cx - px); if (rng.chance(0.3)) py += rng.int(-1, 1); py = Math.max(1, Math.min(H - 2, py)); }
    while (py !== c.cy) { carve(px, py); py += Math.sign(c.cy - py); }
    carve(px, py);
  }
  tiles[start.y][start.x] = '>';
  const summit = { x: centres[8].cx + 3, y: centres[8].cy - 2 };
  carve(summit.x, summit.y);

  // Hazard bands across the trail in regions 4, 5, 6, 8. Each has a rough
  // detour (costly, not impossible) — the right gear makes it safe.
  const hazardAt = {};
  const band = (region, glyph, vertical) => {
    const b = regionBox(region);
    for (let i = 1; i < (vertical ? SH : SW) - 1; i++) {
      const x = vertical ? b.cx + 2 : b.x0 + i;
      const y = vertical ? b.y0 + i : b.cy - 1;
      if (rng.chance(0.82)) { tiles[y][x] = glyph; hazardAt[key(x, y)] = glyph; }
      else tiles[y][x] = ':'; // the rough way round
    }
  };
  band(4, '=', true); band(5, '/', false); band(6, 'D', true); band(8, '&', false);

  // Gear pickups, each one region or more before its hazard.
  const gearSpots = GEAR.map((g) => {
    const b = regionBox(g.region);
    const spot = { x: b.cx + rng.int(-3, 3), y: b.cy + rng.int(-2, 2), ...g, taken: false };
    tiles[spot.y][spot.x] = '+';
    return spot;
  });

  // Rations and flares scattered near the trail.
  const items = [];
  for (let i = 0; i < 7; i++) {
    const b = regionBox(rng.int(1, 8));
    const it = { x: b.cx + rng.int(-5, 5), y: b.cy + rng.int(-3, 3),
      kind: i < 5 ? 'ration' : 'flare', taken: false };
    if (tiles[it.y][it.x] === '.') { tiles[it.y][it.x] = it.kind === 'ration' ? '%' : '!'; items.push(it); }
  }

  // Exactly one quest per seed, and a clue that is always true: it names
  // the real objective region and the real last hazard before it.
  const q = QUESTS[rng.int(0, 2)];
  const thing = rng.pick(q.thing);
  const quest = { ...q, thing, target: summit, done: false,
    title: q.verb + ': ' + thing,
    clue: 'TRUE CLUE: ' + thing + ' waits in 9 ' + names[9] +
      ', past the & ward stones of 8 ' + names[8] + ' — carry the ward charm.' };

  // Foes: one or two per region from region 2 up, each with an intent.
  const foes = [];
  for (let region = 2; region <= 8; region++) {
    const kinds = FOES.filter((f) => f.regions.includes(region));
    const count = region >= 6 ? 2 : 1;
    for (let i = 0; i < count && kinds.length; i++) {
      const kind = rng.pick(kinds);
      const b = regionBox(region);
      foes.push({ ...kind, maxhp: kind.hp, x: b.cx + rng.int(-5, 5),
        y: b.cy + rng.int(-3, 3), alive: true, region, alerted: false });
    }
  }
  if (quest.id === 'beast') {
    foes.push({ glyph: 'B', name: thing, hp: 26, maxhp: 26, dmg: 5,
      x: summit.x, y: summit.y, alive: true, region: 9, alerted: true, boss: true,
      intent: 'guards the summit; at half strength it will flee the pass',
      fear: 'flare' });
  }

  return { seed: seedText, tiles, names, start, summit, quest, gearSpots,
    items, foes, hazardAt, night: false, changed: false, changes: [] };
}

// The way back is not the way up: once the objective is done, the pass
// itself turns — avalanche, flood, nightfall and fresh beast tracks.
export function changePass(world) {
  if (world.changed) return [];
  world.changed = true;
  world.night = true;
  const rng = makeRng(world.seed + ':return');
  const notes = [];
  // Avalanche: boulders bury the old trail across regions 6-7.
  for (let i = 0; i < 26; i++) {
    const b = regionBox(i < 13 ? 6 : 7);
    const x = b.x0 + rng.int(1, SW - 2), y = b.y0 + rng.int(1, SH - 2);
    if (world.tiles[y][x] === '.' || world.tiles[y][x] === ':') world.tiles[y][x] = 'O';
  }
  notes.push('AVALANCHE: boulders (O) bury the old trail in regions 6-7');
  // Flood: meltwater drowns the low fords in regions 2-3.
  for (let i = 0; i < 30; i++) {
    const b = regionBox(i < 15 ? 2 : 3);
    const x = b.x0 + rng.int(1, SW - 2), y = b.y0 + rng.int(1, SH - 2);
    if (world.tiles[y][x] === ',' || world.tiles[y][x] === '.') world.tiles[y][x] = '~';
  }
  notes.push('FLOOD: meltwater (~) drowns the fords of regions 2-3');
  // Beast tracks cross the saddle; something is following you down.
  const b8 = regionBox(8);
  for (let i = 0; i < 12; i++) {
    const x = b8.x0 + 2 + i, y = b8.cy + (i % 2 ? 1 : -1);
    if (world.tiles[y][x] === '.' || world.tiles[y][x] === '*') world.tiles[y][x] = ';';
  }
  notes.push('TRACKS: fresh beast prints (;) cross region 8 — it follows you');
  notes.push('NIGHTFALL: dark now; the storm lantern matters twice over');
  world.changes = notes;
  return notes;
}
