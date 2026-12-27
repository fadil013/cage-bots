// fairness: both robots with the same skill and the same rules. node even.mjs N [red damage] ; shows how often red wins
import { Fight, ROUNDS, BOTS } from './src/sim.js';
const N = +process.argv[2] || 200, M = process.argv[3] ? process.argv.slice(3).map(Number) : [1];
for (const m of M) { const out = []; let W = 0, C = 0;
  for (const sk of [.3, .5, .7]) { const row = [];
    for (let r = 0; r < 5; r++) { let w = 0; for (let n = 0; n < N; n++) { const type = n % 2 ? 'red' : 'blue', f = new Fight(type, r), br = { t: 0, mode: 'go', side: 1, wait: 0 }, th = f.think.bind(f), se = f.seek.bind(f); f.me.mult = f.foe.mult = 1; if (m !== 1) (type === 'red' ? f.me : f.foe).mult = m; f.think = (b, foe, dt, brain) => th(b, foe, dt, brain, sk); f.seek = (b, foe, o) => se(b, foe, o, sk);
        while (!f.over) { f.step(1 / 60, f.seek(f.me, f.foe, f.think(f.me, f.foe, 1 / 60, br))); f.events.length = 0; } w += f.over.winner.type === 'red'; } W += w; C += N; row.push(Math.round(w / N * 100)); } out.push('skill ' + sk + ': ' + row.join('/')); }
  console.log('red damage x' + m, 'red wins', (W / C * 100).toFixed(1) + '%', '|', out.join(' | ')); }
