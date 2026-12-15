// input.js — keyboard turns. Arrows, WASD and vi-keys all move the @;
// 1-4 answer an encounter; . waits; f eats; R starts a fresh run.
const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

export function bindKeys(handler) {
  window.addEventListener('keydown', (ev) => {
    if (ev.target && ev.target.tagName === 'INPUT') {
      if (ev.key === 'Enter') handler({ type: 'seed' });
      return;
    }
    if (MOVES[ev.key]) { ev.preventDefault(); handler({ type: 'move', dx: MOVES[ev.key][0], dy: MOVES[ev.key][1] }); }
    else if (['1', '2', '3', '4'].includes(ev.key)) handler({ type: 'choice', index: Number(ev.key) - 1 });
    else if (ev.key === '.' || ev.key === ' ') { ev.preventDefault(); handler({ type: 'wait' }); }
    else if (ev.key === 'f') handler({ type: 'eat' });
    else if (ev.key === 'R') handler({ type: 'restart' });
  });
}
