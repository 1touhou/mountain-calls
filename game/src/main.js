// main.js — run state and keyboard turns: climb nine regions, do the
// seed's one quest, then come back down a pass that has changed.
// Death ends the run; so does reaching home. Both report an outcome.
import { makeRng, dist } from './rng.js';
import { buildWorld, changePass, regionAt, regionBox, GEAR, HAZARD_NAME, W, H } from './worldgen.js';
import { encounterOptions, resolveChoice } from './combat.js';
import { drawMap, renderPanels } from './render.js';
import { bindKeys } from './input.js';

const els = {};
for (const id of ['map', 'quest', 'clue', 'regionname', 'regions', 'hpnum', 'hpfill',
  'stnum', 'stfill', 'pack', 'turn', 'gear', 'foes', 'log', 'banner', 'encounter',
  'end', 'endcard', 'seedin', 'newseed']) els[id] = document.getElementById(id);
const ctx = els.map.getContext('2d');

let state = null;

function log(line) { state.log.push(line); }
function openSpot(x, y) {
  for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1 && '.T,:*'.includes(state.world.tiles[ny][nx]))
      return { x: nx, y: ny };
  }
  return { x, y };
}

function newRun(seed) {
  const world = buildWorld(seed);
  state = {
    world, player: { ...world.start }, hp: 22, maxhp: 22, stamina: 10,
    rations: 2, flares: 1, stones: 3, gear: new Set(), visited: new Set([1]),
    turn: 0, log: [], encounter: null, banner: null, over: false, endHtml: '',
    rng: makeRng(seed + ':play'), kills: 0,
  };
  log('Seed ' + seed + ': one quest — ' + world.quest.title + '.');
  log(world.quest.goal);
  log('Climb 1→9. Gear found in the pass gates the danger ahead; the way back will not be the way up.');
  draw();
}

function draw() { drawMap(ctx, state); renderPanels(els, state); }

function endRun(won, headline, story) {
  state.over = true;
  state.encounter = null;
  const regions = state.visited.size;
  state.endHtml = '<h2>' + headline + '</h2><p>' + story + '</p>' +
    '<div id="endstats">Seed ' + state.world.seed + ' · Quest: ' + state.world.quest.title +
    '<br>Outcome: ' + (won ? 'QUEST COMPLETE — returned alive' : 'DIED in region ' +
      regionAt(state.player.x, state.player.y) + ' (' + state.world.names[regionAt(state.player.x, state.player.y)] + ')') +
    '<br>Turns ' + state.turn + ' · Regions visited ' + regions + '/9 · Foes beaten ' + state.kills +
    '<br>Gear carried: ' + ([...state.gear].join(', ') || 'none') + ' · HP left ' + Math.max(0, state.hp) + '/' + state.maxhp +
    '<br>Death ends a run exactly like this — with its outcome reported.</div>' +
    '<p class="again">Press R or enter a new seed to climb a different mountain.</p>';
  draw();
}

function completeObjective() {
  const q = state.world.quest;
  q.done = true;
  const notes = changePass(state.world);
  state.banner = 'THE PASS HAS CHANGED — avalanche · flood · nightfall · tracks';
  log('Objective done: ' + q.title + '. Now get back down to the > trailhead in region 1.');
  for (const n of notes) log(n + '.');
}

function checkObjective() {
  const q = state.world.quest;
  if (q.done || dist(state.player, q.target) > 1) return;
  if (q.id === 'relic') { log('You lift ' + q.thing + ' from the shrine. It is heavier than it looks.'); completeObjective(); }
  else if (q.id === 'curse') {
    if (state.gear.has('charm')) { log('Ward charm against the shrine stone — the curse breaks like ice on a lake.'); completeObjective(); }
    else log('The curse pushes you back. You need the ward charm (region 6) to break it.');
  } else if (q.id === 'beast') {
    const beast = state.world.foes.find((f) => f.boss && f.alive);
    if (beast && !state.encounter) openEncounter(beast);
  }
}

function openEncounter(foe) {
  state.encounter = { foe, options: encounterOptions(state, foe) };
  log('Encounter: ' + foe.glyph + ' ' + foe.name + ' — ' + foe.intent + '. Choose 1-4.');
}

function foeTurns() {
  for (const foe of state.world.foes) {
    if (!foe.alive || state.over) continue;
    if (foe.distracted > 0) { foe.distracted--; continue; }
    const d = dist(foe, state.player);
    if (d <= 6) foe.alerted = true;
    if (!foe.alerted || foe.boss) continue;
    if (d === 1) {
      if ((foe.cd || 0) <= 0 && !state.encounter) { openEncounter(foe); return; }
      foe.cd = Math.max(0, (foe.cd || 0) - 1);
      state.hp -= foe.dmg;
      log('The ' + foe.name + ' hits you for ' + foe.dmg + ' HP.');
    } else if (d <= 6) {
      const nx = foe.x + Math.sign(state.player.x - foe.x);
      const ny = foe.y + Math.sign(state.player.y - foe.y);
      if (!'^O#'.includes(state.world.tiles[foe.y][nx])) foe.x = nx;
      else if (!'^O#'.includes(state.world.tiles[ny][foe.x])) foe.y = ny;
      if (dist(foe, state.player) === 1 && (foe.cd || 0) <= 0 && !state.encounter) { openEncounter(foe); return; }
    }
  }
}

function afterTurn() {
  state.turn++;
  state.visited.add(regionAt(state.player.x, state.player.y));
  if (state.hp <= 0) {
    endRun(false, '✝ THE MOUNTAIN KEEPS YOU',
      'Your lantern gutters out on the ' + state.world.names[regionAt(state.player.x, state.player.y)] +
      '. The pass closes over another @. The quest — ' + state.world.quest.title + ' — goes unanswered.');
    return;
  }
  checkObjective();
  if (state.world.quest.done && state.player.x === state.world.start.x && state.player.y === state.world.start.y) {
    endRun(true, '★ RUN COMPLETE — YOU LIVED',
      'Down through avalanche rubble, floodwater and dark, you reach the trailhead with the quest done: ' +
      state.world.quest.title + '. The mountain lets you go — this time.');
    return;
  }
  if (!state.encounter) foeTurns();
  if (state.hp <= 0 && !state.over) afterTurnDeath();
  draw();
}
function afterTurnDeath() {
  endRun(false, '✝ THE MOUNTAIN KEEPS YOU',
    'Felled on the way ' + (state.world.quest.done ? 'back down' : 'up') + ', in ' +
    state.world.names[regionAt(state.player.x, state.player.y)] + '. Death ends the run.');
}

function tryMove(dx, dy) {
  if (state.over || state.encounter) return;
  const nx = state.player.x + dx, ny = state.player.y + dy;
  if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
  const foe = state.world.foes.find((f) => f.alive && f.x === nx && f.y === ny);
  if (foe) { openEncounter(foe); draw(); return; }
  const t = state.world.tiles[ny][nx];
  if (t === '^' || t === 'O' || t === '#') { log(t === 'O' ? 'Avalanche boulders block the way — go around.' : 'Sheer rock. No handholds here.'); draw(); return; }
  const gearFor = GEAR.find((g) => g.hazard === t);
  if (gearFor) {
    if (state.gear.has(gearFor.id)) log('Your ' + gearFor.name + ' makes the ' + HAZARD_NAME[t] + ' (' + t + ') safe to cross.');
    else {
      state.hp -= 2;
      log('The ' + HAZARD_NAME[t] + ' (' + t + ') stops you cold (-2 HP). Find the ' +
        gearFor.name + ' in region ' + gearFor.region + ', or take the rough way round.');
      afterTurn(); return;
    }
  }
  state.player.x = nx; state.player.y = ny;
  if (t === '~') { state.stamina = Math.max(0, state.stamina - 1); log('Icy meltwater to your knees (-1 stamina).'); }
  if (t === '*' || t === ':') state.stamina = Math.max(0, state.stamina - (state.turn % 3 === 0 ? 1 : 0));
  if (state.stamina === 0) { state.hp -= 1; log('Exhausted — every step costs blood now (-1 HP). Rest with . or eat with f.'); }
  const spot = state.world.gearSpots.find((g) => !g.taken && g.x === nx && g.y === ny);
  if (spot) {
    spot.taken = true; state.gear.add(spot.id); state.world.tiles[ny][nx] = '.';
    log('GEAR FOUND: ' + spot.name + ' — ' + spot.fx + '.');
  }
  const item = state.world.items.find((i) => !i.taken && i.x === nx && i.y === ny);
  if (item) {
    item.taken = true; state.world.tiles[ny][nx] = '.';
    if (item.kind === 'ration') { state.rations++; log('Picked up a % ration.'); }
    else { state.flares++; log('Picked up a ! flare.'); }
  }
  const region = regionAt(nx, ny);
  if (!state.visited.has(region)) log('Region ' + region + ' of 9 — ' + state.world.names[region] + '.');
  afterTurn();
}

function choose(index) {
  if (!state.encounter || state.over) return;
  const { foe, options } = state.encounter;
  const wasAlive = foe.alive;
  for (const line of resolveChoice(state, foe, options[index], state.rng)) log(line);
  if (wasAlive && !foe.alive) state.kills++;
  if (foe.boss && foe.alive && foe.hp <= foe.maxhp / 2) {
    foe.alive = false; state.kills++;
    log(foe.name + ' breaks and flees over the far ridge — driven out of the pass!');
    state.encounter = null;
    completeObjective();
    afterTurn(); return;
  }
  foe.cd = 3;
  state.encounter = null;
  afterTurn();
}

// --- Deterministic demo scenes for screenshots (?scene=cover|encounter|
// return|end). Same code, same world — just a staged moment of a real run.
function stage(scene) {
  const give = (ids) => ids.forEach((id) => {
    state.gear.add(id);
    const spot = state.world.gearSpots.find((g) => g.id === id);
    if (spot) { spot.taken = true; state.world.tiles[spot.y][spot.x] = '.'; }
  });
  if (scene === 'cover') {
    const b = regionBox(4);
    state.player = openSpot(b.cx - 3, b.cy);
    give(['rope', 'crampons']);
    state.visited = new Set([1, 2, 3, 4]); state.turn = 41; state.hp = 19;
    log('Region 4 of 9 — ' + state.world.names[4] + '. The = chasm ahead needs the rope you carry.');
    log('GEAR FOUND earlier: climbing rope (region 2), iron crampons (region 3).');
  } else if (scene === 'encounter') {
    const b = regionBox(3);
    state.player = openSpot(b.cx, b.cy);
    give(['rope']);
    state.visited = new Set([1, 2, 3]); state.turn = 27; state.hp = 16; state.stamina = 7;
    // Pines beside the player make the sneak option a real, readable choice.
    state.world.tiles[state.player.y][state.player.x - 1] = 'T';
    state.world.tiles[state.player.y - 1][state.player.x] = 'T';
    let wolf = state.world.foes.find((f) => f.glyph === 'w');
    if (!wolf) { wolf = state.world.foes[0]; wolf.glyph = 'w'; wolf.name = 'grey wolf'; }
    wolf.x = state.player.x + 1; wolf.y = state.player.y; wolf.alive = true; wolf.alerted = true;
    wolf.hp = wolf.maxhp = 9; wolf.dmg = 3; wolf.fear = 'lantern';
    wolf.intent = 'lunges if you stand in the open; fears lantern light and fire';
    log('A grey wolf cuts you off on the trail — an ordinary encounter, four real ways out.');
    openEncounter(wolf);
  } else if (scene === 'return') {
    give(['rope', 'crampons', 'lantern', 'charm']);
    state.world.quest.done = true;
    const notes = changePass(state.world);
    const b = regionBox(7);
    state.player = openSpot(b.cx, b.cy);
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    state.turn = 118; state.hp = 13; state.stamina = 5; state.rations = 1;
    state.banner = 'THE PASS HAS CHANGED — avalanche · flood · nightfall · tracks';
    log('Quest done in region 9. Now the hard part: back down a pass that has changed.');
    for (const n of notes) log(n + '.');
  } else if (scene === 'end') {
    give(['rope', 'crampons', 'lantern', 'charm']);
    state.world.quest.done = true;
    changePass(state.world);
    state.player = { ...state.world.start };
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    state.turn = 164; state.hp = 9; state.kills = 4;
    endRun(true, '★ RUN COMPLETE — YOU LIVED',
      'Down through avalanche rubble, floodwater and dark, you reach the > trailhead with the quest done: ' +
      state.world.quest.title + '. The mountain lets you go — this time.');
    return;
  }
  draw();
}

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'FALCON-97';
els.seedin.value = seed;
newRun(seed);
if (params.get('scene')) stage(params.get('scene'));

bindKeys((ev) => {
  if (ev.type === 'move') tryMove(ev.dx, ev.dy);
  else if (ev.type === 'choice') choose(ev.index);
  else if (ev.type === 'wait' && !state.over && !state.encounter) {
    state.stamina = Math.min(10, state.stamina + 3);
    if (state.stamina >= 10) state.hp = Math.min(state.maxhp, state.hp + 1);
    log('You rest against a cairn, breathing thin air (+stamina).');
    afterTurn();
  } else if (ev.type === 'eat' && !state.over) {
    if (state.rations > 0) { state.rations--; state.hp = Math.min(state.maxhp, state.hp + 6); log('You eat a ration (+6 HP).'); }
    else log('No rations left.');
    draw();
  } else if (ev.type === 'restart') newRun(els.seedin.value || seed);
  else if (ev.type === 'seed') newRun(els.seedin.value || seed);
});
els.newseed.addEventListener('click', () => {
  const words = ['FALCON', 'SUMMIT', 'CAIRN', 'WOLFPASS', 'GLACIER', 'LANTERN'];
  const s = words[Math.floor(Math.random() * words.length)] + '-' + Math.floor(10 + Math.random() * 89);
  els.seedin.value = s;
  newRun(s);
});
