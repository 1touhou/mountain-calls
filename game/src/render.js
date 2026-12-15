// render.js — draws the ASCII pass big and legible: coloured monospace
// glyphs on canvas, region names burned into the map, and DOM panels that
// name the seed, region, quest, true clue, gear and foe intent at a glance.
import { W, H, SW, SH, regionAt, regionBox, GEAR } from './worldgen.js';

const TILE_STYLE = {
  '^': ['#c9d6ff', '#1c2745'], 'T': ['#4ade80', '#0e2417'], '~': ['#38bdf8', '#0a2a44'],
  '*': ['#ffffff', '#27355c'], ':': ['#d8b98a', '#2a2118'], '.': ['#e8dfc8', '#16203a'],
  ',': ['#9be15d', '#14280f'], '=': ['#ff5c5c', '#3a0d0d'], '/': ['#a5f3fc', '#123a4d'],
  'D': ['#c084fc', '#240b3a'], '&': ['#f472b6', '#3a0b24'], 'O': ['#fbbf24', '#33240a'],
  ';': ['#ff8a5c', '#2a1408'], '>': ['#ffd75e', '#3a2c08'], '+': ['#ffd75e', '#3a2c08'],
  '%': ['#fda4af', '#33101c'], '!': ['#ffd75e', '#3a2c08'],
};

export function drawMap(ctx, state) {
  const { world, player } = state;
  const cw = ctx.canvas.width / W, ch = ctx.canvas.height / H;
  ctx.fillStyle = world.night ? '#070d1f' : '#0d1526';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.font = 'bold 16px "DejaVu Sans Mono", monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = world.tiles[y][x];
    const [fg, bg] = TILE_STYLE[t] || ['#e8dfc8', '#16203a'];
    ctx.fillStyle = bg;
    ctx.fillRect(x * cw, y * ch, cw, ch);
    ctx.fillStyle = fg;
    ctx.fillText(t, x * cw + cw / 2, y * ch + ch / 2 + 1);
  }
  // Region borders + names, so the nine regions read at a glance.
  ctx.font = 'bold 11.5px "DejaVu Sans Mono", monospace';
  ctx.textAlign = 'left';
  for (let n = 1; n <= 9; n++) {
    const b = regionBox(n);
    const here = regionAt(player.x, player.y) === n;
    ctx.strokeStyle = here ? '#ffd75e' : 'rgba(120,150,220,0.55)';
    ctx.lineWidth = here ? 2.5 : 1;
    ctx.strokeRect(b.x0 * cw + 1, b.y0 * ch + 1, SW * cw - 2, SH * ch - 2);
    const label = n + ' ' + world.names[n].toUpperCase();
    ctx.fillStyle = 'rgba(5,8,18,0.82)';
    ctx.fillRect(b.x0 * cw + 3, b.y0 * ch + 3, ctx.measureText(label).width + 8, 16);
    ctx.fillStyle = here ? '#ffd75e' : '#bcd2ff';
    ctx.fillText(label, b.x0 * cw + 7, b.y0 * ch + 11.5);
  }
  // Quest objective marker in region 9 until it is done.
  if (!world.quest.done) {
    const t = world.quest.target;
    ctx.font = 'bold 19px "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd75e';
    ctx.fillText(world.quest.id === 'beast' ? 'B' : '!', t.x * cw + cw / 2, t.y * ch + ch / 2);
  }
  // Foes, then the adventurer on top with a halo so @ never gets lost.
  ctx.font = 'bold 17px "DejaVu Sans Mono", monospace';
  ctx.textAlign = 'center';
  for (const foe of world.foes) {
    if (!foe.alive || foe.boss) continue;
    ctx.fillStyle = foe.alerted ? '#ff5c5c' : '#ffb08a';
    ctx.fillText(foe.glyph, foe.x * cw + cw / 2, foe.y * ch + ch / 2 + 1);
  }
  ctx.beginPath();
  ctx.arc(player.x * cw + cw / 2, player.y * ch + ch / 2, 11, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,215,94,0.30)'; ctx.fill();
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = 'bold 20px "DejaVu Sans Mono", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('@', player.x * cw + cw / 2, player.y * ch + ch / 2 + 1);
  if (world.night) {
    ctx.fillStyle = 'rgba(10,16,48,0.20)';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.font = 'bold 13px "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfe3ff';
    ctx.fillText('NIGHT — return leg', ctx.canvas.width - 8, 16);
  }
}

export function renderPanels(els, state) {
  const { world, player } = state;
  const region = regionAt(player.x, player.y);
  els.quest.innerHTML = '<b>QUEST (seed ' + world.seed + '):</b> ' + world.quest.title +
    (world.quest.done ? ' — DONE, get back down!' : '');
  els.clue.textContent = world.quest.clue;
  els.regionname.textContent = 'Region ' + region + ' of 9 — ' + world.names[region] +
    (world.night ? '  ·  NIGHT, way back' : '');
  els.regions.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
    const cls = n === region ? 'here' : (state.visited.has(n) ? 'done' : '');
    const mark = n === region ? ' @' : (state.visited.has(n) ? ' ✓' : '');
    return '<span class="' + cls + '">' + n + ' ' + world.names[n] + mark + '</span>';
  }).join(' · ');
  els.hpnum.textContent = Math.max(0, state.hp) + ' / ' + state.maxhp;
  els.hpfill.style.width = Math.max(0, state.hp / state.maxhp * 100) + '%';
  els.stnum.textContent = state.stamina + ' / 10';
  els.stfill.style.width = state.stamina * 10 + '%';
  els.pack.textContent = '% ration x' + state.rations + ' · flare x' + state.flares + ' · stone x' + state.stones;
  els.turn.textContent = 'Turn ' + state.turn;
  els.gear.innerHTML = GEAR.map((g) => state.gear.has(g.id)
    ? '<div class="have">✓ ' + g.name + ' <span class="fx">— ' + g.fx + '</span></div>'
    : '<div class="lack">✗ ' + g.name + ' (region ' + g.region + ') <span class="fx">— needed: ' + g.fx + '</span></div>'
  ).join('');
  const near = world.foes.filter((f) => f.alive &&
    Math.abs(f.x - player.x) + Math.abs(f.y - player.y) <= 7);
  els.foes.innerHTML = near.length
    ? near.slice(0, 2).map((f) => '<div><b>' + f.glyph + ' ' + f.name + '</b> ' + Math.max(0, f.hp) + '/' + f.maxhp +
        ' HP — intent: ' + f.intent + (f.distracted ? ' (distracted ' + f.distracted + ')' : '') + '</div>').join('') +
      (near.length > 2 ? '<div>…and ' + (near.length - 2) + ' more within sight</div>' : '')
    : '<div style="color:#93a5c9">No foe within sight. The mountain is quiet — for now.</div>';
  els.log.innerHTML = state.log.slice(-3).map((line, i, a) =>
    '<div class="' + (i === a.length - 1 ? 'new' : 'old') + '">' + line + '</div>').join('');
  if (state.banner) { els.banner.textContent = state.banner; els.banner.style.display = 'block'; }
  else els.banner.style.display = 'none';
  if (state.encounter) {
    const { foe, options } = state.encounter;
    els.encounter.style.display = 'block';
    els.encounter.innerHTML = '<h2>ENCOUNTER: ' + foe.glyph + ' ' + foe.name +
      ' (' + Math.max(0, foe.hp) + '/' + foe.maxhp + ' HP) — choose, adventurer</h2>' +
      '<div class="intent">Its intent: ' + foe.intent + '. Your HP ' + state.hp +
      ', stamina ' + state.stamina + ', rations ' + state.rations + ', flares ' + state.flares + '.</div>' +
      '<ol>' + options.map((o, i) => '<li><b>[' + (i + 1) + '] ' + o.label + '</b> — ' +
        '<span class="odds">' + o.odds + '</span>; <span class="risk">' + o.risk + '</span></li>').join('') + '</ol>';
  } else els.encounter.style.display = 'none';
  if (state.over) {
    els.end.style.display = 'flex';
    els.endcard.innerHTML = state.endHtml;
  } else els.end.style.display = 'none';
}
