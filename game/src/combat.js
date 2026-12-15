// combat.js — ordinary encounters are decisions, not dice rolls you watch.
// Every foe that closes in offers four real options whose odds and risks
// come from the terrain under your feet, the gear on your back and what
// is left in your pack. Each choice changes how the encounter ends.

const COVER = new Set(['T', '^', 'O', '#']);

export function coverNear(state) {
  const { x, y } = state.player;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const t = state.world.tiles[y + dy]?.[x + dx];
    if (COVER.has(t)) return t;
  }
  return null;
}

export function encounterOptions(state, foe) {
  const cover = coverNear(state);
  const sneakOdds = cover ? 85 : 45;
  const lantern = state.gear.has('lantern');
  const feared = (foe.fear === 'lantern' && lantern) ||
    (foe.fear === 'flare' && state.flares > 0) ||
    (foe.fear === 'ration' && state.rations > 0) ||
    (foe.fear === 'stone' && state.stones > 0);
  return [
    { id: 'fight', label: 'Fight head-on with your ice axe',
      odds: 'you deal 4-7, it deals ' + foe.dmg + ' back if it stands',
      risk: 'costs 2 stamina; a fair trade only at full HP' },
    { id: 'sneak',
      label: cover
        ? 'Sneak past using the ' + (cover === 'T' ? 'pines (T)' : 'rocks (' + cover + ')') + ' as cover'
        : 'Sneak past across open ground — no cover here',
      odds: sneakOdds + '% to slip by untouched',
      risk: 'failure means a free hit for ' + foe.dmg + ' HP' },
    { id: 'spend',
      label: state.flares > 0
        ? 'Spend a flare — burst of fire and light'
        : 'Spend a ration — throw food and run the other way',
      odds: feared ? 'it fears exactly this: it will break off' : 'likely to break off, not certain',
      risk: 'consumes ' + (state.flares > 0 ? '1 flare' : '1 ration') + ' you may need higher up' },
    { id: 'lure', label: 'Throw a stone downhill — lure it off the trail',
      odds: state.stones > 0 ? 'it chases the clatter for 3 turns' : 'no stones left in your pouch',
      risk: 'uses 1 stone; it returns hungrier if you linger' },
  ];
}

// Resolves one chosen option. Mutates state, returns log lines.
export function resolveChoice(state, foe, option, rng) {
  const lines = [];
  const hurt = (n, why) => { state.hp -= n; lines.push(why + ' (-' + n + ' HP)'); };
  if (option.id === 'fight') {
    const dmg = rng.int(4, 7) + (state.stamina >= 6 ? 1 : 0);
    state.stamina = Math.max(0, state.stamina - 2);
    foe.hp -= dmg;
    lines.push('Your axe bites: ' + foe.name + ' takes ' + dmg + ' (' + Math.max(0, foe.hp) + '/' + foe.maxhp + ' HP).');
    if (foe.hp <= 0) { foe.alive = false; lines.push('The ' + foe.name + ' is down. The trail is yours.'); }
    else hurt(foe.dmg, 'It strikes back before you can reset your footing');
  } else if (option.id === 'sneak') {
    const odds = coverNear(state) ? 0.85 : 0.45;
    if (rng.chance(odds)) {
      foe.alerted = false; foe.distracted = 4;
      lines.push('You slide past in its blind side. It never knew. No HP, no items spent.');
    } else {
      hurt(foe.dmg, 'A boot crunches scree — it wheels and hits you');
      foe.alerted = true;
    }
  } else if (option.id === 'spend') {
    if (state.flares > 0) {
      state.flares--;
      foe.alerted = false; foe.distracted = 6;
      lines.push('The flare blooms white-red. The ' + foe.name + ' flees the light downhill.');
    } else if (state.rations > 0) {
      state.rations--;
      foe.alerted = false; foe.distracted = 5;
      lines.push('You toss a ration wide. The ' + foe.name + ' chooses lunch over you.');
    } else {
      lines.push('Your pack is empty — nothing to spend. It keeps coming.');
      hurt(foe.dmg, 'It punishes the hesitation');
    }
  } else if (option.id === 'lure') {
    if (state.stones > 0) {
      state.stones--;
      foe.alerted = false; foe.distracted = 3;
      lines.push('Stone clatters downhill. The ' + foe.name + ' bounds after the sound — go, now.');
    } else {
      lines.push('No stones left. The trick fails before it starts.');
      hurt(foe.dmg, 'It hits you while you pat empty pockets');
    }
  }
  return lines;
}
