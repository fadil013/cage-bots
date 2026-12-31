// does skill matter? win % per round against random rivals. node skill.mjs N [robot]
import { Fight, IDS } from './src/sim.js';
const N = +process.argv[2] || 60;
// masher: holds everything and drives straight at the enemy
const mash = f => { const a = f.me, b = f.foe, d = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { mx: (b.x - a.x) / d, mz: (b.z - a.z) / d, fire: true, ram: true, special: true }; };
for (const type of process.argv[3] ? [process.argv[3]] : IDS) for (const [name, sk] of [['masher', -1], ['weak', .1], ['average', .5], ['strong', .95]]) { const row = []; const foes = IDS.filter(x => x !== type);
  for (let r = 0; r < 5; r++) { let w = 0; for (let n = 0; n < N; n++) { const f = new Fight(type, foes[n % 4], r), br = { t: 0, mode: 'go', side: 1, wait: 0 }; while (!f.over) { f.step(1 / 60, sk < 0 ? mash(f) : f.seek(f.me, f.foe, f.think(f.me, f.foe, 1 / 60, br, sk), sk)); f.events.length = 0; } w += f.over.win; } row.push(Math.round(w / N * 100)); }
  console.log(type.padEnd(7), name.padEnd(8), row.join(' / ')); }
