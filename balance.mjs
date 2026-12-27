// bots play many fights: checks win rates per round, lengths, and that nothing breaks
import { Fight, ROUNDS } from './src/sim.js';
const N = +process.argv[2] || 300;
for (const type of ['red', 'blue']) { const out = [];
  for (let r = 0; r < 5; r++) { let w = 0, len = 0, ko = 0, bad = 0, src = {};
    for (let n = 0; n < N; n++) { const f = new Fight(type, r), br = { t: 0, mode: 'go', side: 1, wait: 0 }; f.brain.t = 0;
      while (!f.over) { f.step(1 / 60, f.think(f.me, f.foe, 1 / 60, br, .5)); for (const e of f.events) if (e.k === 'hit') src[(e.to === f.me ? 'foe ' : 'me ') + e.kind] = (src[(e.to === f.me ? 'foe ' : 'me ') + e.kind] || 0) + e.n; f.events.length = 0; for (const b of [f.me, f.foe]) if (![b.x, b.z, b.hp, b.h].every(Number.isFinite) || Math.hypot(b.x, b.z) > 13.5) bad++; }
      w += f.over.win; ko += f.over.ko; len += f.t; }
    out.push(`${ROUNDS[r].name}: win ${Math.round(w / N * 100)}% ${(len / N).toFixed(0)}s ko ${Math.round(ko / N * 100)}%${bad ? ' BAD ' + bad : ''}`); if (r === 2) console.log(type, 'damage per fight', Object.entries(src).map(([k, v]) => k + ' ' + (v / N).toFixed(0)).join(', ')); }
  console.log(type, out.join(' | ')); }
