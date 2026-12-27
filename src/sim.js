// Fight rules only: no drawing, no sound. x = right, z = towards the camera, heading h: forward = (cos h, -sin h).
export const WALL = 12.4, ROUND_TIME = 60, SPECIAL_AT = 100;
export const ROUNDS = [
  { name: 'WARM UP', info: 'Hit the sides and back. The front is armoured.' },
  { name: 'FIRE JETS', info: 'Stay off the glowing vents!', jets: true },
  { name: 'SAW BLADES', info: 'Blades rise from the floor!', saws: true },
  { name: 'POWER RUSH', info: 'Crates rain down. Grab them first!', rush: true },
  { name: 'FINAL RAGE', info: 'More damage. Everything is on!', jets: true, saws: true, rage: true }
];
export const BOTS = {
  red: { name: 'BLAZE', hp: 220, dmg: .97, speed: 8.2, accel: 5.5, turn: 3.7 },
  blue: { name: 'FROST', hp: 220, dmg: .85, speed: 7.3, accel: 5, turn: 3.4 }
};
export const JETS = [[-5.2, -4], [5.2, -4], [-5.2, 4], [5.2, 4]], SAWS = [[0, -5.4], [0, 5.4], [-8.4, 0], [8.4, 0]];
const MEGA = 27, STORM = 36; // damage of the two specials
const SKILL = [.12, .32, .52, .74, .95]; // how clever the opponent is each round
export const SWING = { up: .24, hit: .35, hold: .52, end: .95 };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const toward = (a, b, m) => a + clamp(wrap(b - a), -m, m);
export const angleTo = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x);
const HALF = 1.45, RAD = 1.4;

function makeBot(type, side) {
  const d = BOTS[type];
  return { type, d, side, x: side * -6.5, z: 0, h: side > 0 ? 0 : Math.PI, v: 0, kx: 0, kz: 0, y: 0, vy: 0, roll: 0, rollDir: 1, air: false, hp: d.hp, max: d.hp, fuel: 1, flame: false, choke: false,
    swing: -1, landed: false, cd: 0, ram: 0, ramCd: 0, ramHit: false, power: 0, spec: 0, specHit: false, stun: 0, burn: 0, chill: 0, ice: 0, guard: 0, spin: 0, dealt: 0, wallCd: 0, hazCd: 0, mult: 1 };
}
export class Fight {
  // playerType: 'red' | 'blue'; the player starts on the left
  constructor(playerType, round, rnd = Math.random) {
    this.r = round; this.rule = ROUNDS[round]; this.rnd = rnd; this.t = 0; this.left = ROUND_TIME; this.drop = null; this.dropT = this.rule.rush ? 1.5 : 6; this.dropN = 0; this.over = null; this.events = [];
    this.me = makeBot(playerType, 1); this.foe = makeBot(playerType === 'red' ? 'blue' : 'red', -1);
    this.foe.mult = [.5, .62, .74, .79, .86][round]; // the opponent hits harder every round
    this.jets = JETS.map(([x, z], i) => ({ x, z, t: -3 - i * 1.6, on: 0, warn: 0 })); this.saws = SAWS.map(([x, z], i) => ({ x, z, t: -2.5 - i * 1.4, up: 0 }));
    this.brain = { t: 0, mode: 'go', side: 1, act: 0, wait: 0 };
  }
  ev(k, o) { this.events.push(Object.assign({ k }, o)); }
  hurt(b, n, kind, x, z, by) {
    if (b.hp <= 0 || this.over) return;
    n *= (by ? by.mult * BOTS[by.type].dmg : this.rule.rage ? .8 : 1) * (this.rule.rage ? 1.3 : 1); b.hp = Math.max(0, b.hp - n);
    b.power = Math.min(SPECIAL_AT, b.power + n * .7); if (by) { by.dealt += n; by.power = Math.min(SPECIAL_AT, by.power + n * 1.05); }
    this.ev('hit', { to: b, by, n, kind, x, z });
  }
  shove(b, dx, dz, f) { const l = Math.hypot(dx, dz) || 1; b.kx += dx / l * f; b.kz += dz / l * f; }
  launch(b, vy, dir) { if (b.air) return; b.air = true; b.vy = vy; b.roll = 0; b.rollDir = dir || 1; b.stun = Math.max(b.stun, .9); b.flame = false; b.swing = -1; this.ev('launch', { b }); }
  // nearest point of the body to a spot, and how far it is from the hull
  near(b, x, z) { const c = Math.cos(b.h), s = -Math.sin(b.h), k = clamp((x - b.x) * c + (z - b.z) * s, -HALF, HALF), px = b.x + c * k, pz = b.z + s * k; return { x: px, z: pz, d: Math.hypot(x - px, z - pz) - RAD }; }
  drive(b, foe, i, dt) {
    const d = b.d; b.cd = Math.max(0, b.cd - dt); b.ramCd = Math.max(0, b.ramCd - dt); b.guard = Math.max(0, b.guard - dt); if (b.stun > 0) { b.stun -= dt; if (b.stun <= 0) { b.stun = 0; b.guard = b.cold ? 5 : 1.3; b.cold = false; } } // nobody can be held in a stun for ever
    b.wallCd = Math.max(0, b.wallCd - dt); b.hazCd = Math.max(0, b.hazCd - dt);
    b.chill = Math.max(0, b.chill - dt); if (b.ice > 0) { b.cold = true; b.ice -= dt; b.stun = Math.max(b.stun, .05); b.flame = false; b.swing = -1; if (b.ice <= 0) this.ev('thaw', { b }); }
    if (b.burn > 0) { b.burn -= dt; b.hp > 1 && (b.hp = Math.max(1, b.hp - 2.2 * dt)); }
    const can = b.stun <= 0 && !b.air && b.hp > 0 && !this.over, face = angleTo(b, foe), dist = Math.hypot(foe.x - b.x, foe.z - b.z);
    const m = Math.min(1, Math.hypot(i.mx, i.mz)); let want = 0;
    if (can && b.spec <= 0) {
      if (b.ram > 0) { want = d.speed * 2.5; b.h = toward(b.h, face, 1.1 * dt); }
      else if (m > .12) {
        const a = Math.atan2(-i.mz, i.mx), off = wrap(a - b.h), back = Math.abs(off) > 2 && Math.abs(wrap(face - b.h)) < 1.1; // pull away without turning your back
        if (back) { b.h = toward(b.h, i.fire ? face : wrap(a + Math.PI), d.turn * .7 * dt); want = -d.speed * .72 * m; }
        else { b.h = toward(b.h, i.fire && dist < 10 && Math.abs(wrap(face - a)) < 1.3 ? face : a, d.turn * (i.fire ? .9 : 1) * dt); want = d.speed * m * Math.max(.12, Math.cos(wrap(a - b.h))); }
        if (b.flame || b.swing >= 0) want *= .62;
      } else b.h = toward(b.h, face, d.turn * (i.fire ? .75 : .4) * dt);
    }
    if (b.chill > 0) want *= .6; // frozen wheels are slow
    b.v += (want - b.v) * Math.min(1, dt * (b.ram > 0 ? 14 : d.accel));
    if (can && i.ram && !b.choke && b.ramCd <= 0 && b.spec <= 0 && b.swing < 0) { b.fuel -= .3; if (b.fuel <= 0) { b.fuel = 0; b.choke = true; this.ev('choke', { b }); } b.ram = .5; b.ramCd = 2.6; b.ramHit = false; b.flame = false; this.ev('dash', { b }); }
    if (b.ram > 0) { b.ram -= dt; if (!can) b.ram = 0; }
    if (can && i.special && b.power >= SPECIAL_AT && b.spec <= 0) { b.power = 0; b.spec = b.type === 'red' ? 2.1 : 1.15; b.specHit = false; b.swing = -1; b.ram = 0; b.sx = b.x; b.sz = b.z; const reach = Math.min(8, Math.max(0, dist - 4.6)); b.tx = b.x + Math.cos(face) * reach; b.tz = b.z - Math.sin(face) * reach; b.h = b.type === 'blue' ? face : b.h; this.ev('special', { b }); }
    // red: flamethrower
    if (b.type === 'red') {
      const storm = b.spec > 0;
      if (storm) { b.spec -= dt; b.h = wrap(b.h + dt * 7.5); if (!can) b.spec = 0; }
      const fire = can && b.ram <= 0 && (storm || (i.fire && !b.choke));
      if (fire && !b.flame) this.ev('flame', { b }); b.flame = fire;
      if (fire && !storm) { b.fuel -= dt / 2.7; if (b.fuel <= 0) { b.fuel = 0; b.choke = true; this.ev('choke', { b }); } } else { b.fuel = Math.min(1, b.fuel + dt / 2.5); if (b.fuel > .75) b.choke = false; }
      if (fire && !foe.air) {
        const c = Math.cos(b.h), s = -Math.sin(b.h), tx = b.x + c * 2.7, tz = b.z + s * 2.7, p = this.near(foe, tx + c * 2, tz + s * 2), dx = p.x - tx, dz = p.z - tz, f = dx * c + dz * s, side = Math.abs(dx * s - dz * c);
        if (f > -1.6 && f < (storm ? 7.4 : 6.2) && side < 1.5 + Math.max(0, f) * .3) { foe.burn = 1.6; foe.chill = 0; b.tick = (b.tick || 0) + dt; if (b.tick > .12) { this.hurt(foe, (storm ? STORM : (24 - Math.max(0, f)) * (.45 + .55 * b.fuel)) * b.tick * (storm ? 1 : this.aim(foe, b)), 'fire', p.x - c * .9, p.z - s * .9, b); this.shove(foe, c, s, storm ? .9 : .35); b.tick = 0; } }
      }
    } else { // blue: hammer
      if (b.spec > 0) {
        b.spec -= dt; const k = clamp(1 - b.spec / 1.15, 0, 1), j = clamp((k - .12) / .55, 0, 1); b.x = b.sx + (b.tx - b.sx) * j; b.z = b.sz + (b.tz - b.sz) * j; b.y = Math.sin(j * Math.PI) * 3.4;
        if (j >= 1 && !b.specHit) { b.specHit = true; b.y = 0; const x = b.x + Math.cos(b.h) * 3.8, z = b.z - Math.sin(b.h) * 3.8; this.ev('mega', { b, x, z }); const p = this.near(foe, x, z); if (p.d < 4.2) { this.hurt(foe, p.d < 1 ? MEGA : MEGA * .65, 'mega', p.x, p.z, b); this.shove(foe, foe.x - b.x, foe.z - b.z, 13); foe.chill = 2; foe.burn = 0; if (foe.guard <= 0) { foe.ice = 1.2; this.ev('freeze', { b: foe }); } } }
        if (b.spec <= 0) b.y = 0;
      } else {
        b.fuel = Math.min(1, b.fuel + dt * (b.choke ? .36 : b.swing < 0 ? .3 : .05)); if (b.fuel > .75) b.choke = false; // the hammer motor gets hot too
        if (can && i.fire && b.swing < 0 && b.cd <= 0 && b.ram <= 0 && !b.choke) { b.hot = .35 + .65 * b.fuel; b.fuel -= .36; if (b.fuel <= 0) { b.fuel = 0; b.choke = true; this.ev('choke', { b }); } b.swing = 0; b.landed = false; this.ev('swing', { b }); }
        if (b.swing >= 0) {
          if (b.stun > 0 && !b.landed) { b.swing = -1; b.cd = .4; }
          else {
            b.swing += dt;
            if (!b.landed && b.swing >= SWING.hit) {
              b.landed = true; b.hitIt = false; const x = b.x + Math.cos(b.h) * 3.8, z = b.z - Math.sin(b.h) * 3.8, p = this.near(foe, x, z), hit = p.d < .85 && !foe.air; this.ev('slam', { b, x, z, hit });
              b.hitIt = hit; if (hit) { if (this.open(foe)) this.ev('counter', { b }); else if (this.behind(foe, b) > 1) this.ev('weak', { b }); this.hurt(foe, 17 * b.hot * this.aim(foe, b), 'hammer', p.x, p.z, b); this.shove(foe, foe.x - b.x, foe.z - b.z, 7.5); if (foe.guard <= 0) foe.stun = Math.max(foe.stun, .32); foe.chill = 1.2; foe.burn = 0; }
            }
            if (b.swing >= SWING.end) { b.swing = -1; b.cd = b.hitIt ? .2 : .7; }
          }
        }
      }
    }
    // move
    const jump = b.type === 'blue' && b.spec > 0;
    if (!jump) { b.x += (Math.cos(b.h) * b.v + b.kx) * dt; b.z += (-Math.sin(b.h) * b.v + b.kz) * dt; }
    const fr = Math.exp(-dt * (b.air ? 1.2 : 4.6)); b.kx *= fr; b.kz *= fr; b.spin += b.v * dt;
    if (b.air) { b.vy -= 22 * dt; b.y += b.vy * dt; b.roll += b.rollDir * dt * 7.6; if (b.y <= 0 && b.vy < 0) { b.y = 0; b.air = false; b.roll = 0; b.stun = Math.max(b.stun, .35); this.ev('land', { b }); } }
    // steel cage: eight walls
    for (let w = 0; w < 8; w++) { const a = w * Math.PI / 4, nx = Math.cos(a), nz = Math.sin(a); for (const e of [HALF, -HALF]) { const px = b.x + Math.cos(b.h) * e, pz = b.z - Math.sin(b.h) * e, over = px * nx + pz * nz + RAD - WALL; if (over > 0) { b.x -= nx * over; b.z -= nz * over; const k = b.kx * nx + b.kz * nz; if (k > 3.5 && b.wallCd <= 0) { b.wallCd = .6; this.ev('wall', { b, x: px + nx * RAD, z: pz + nz * RAD, f: k }); this.hurt(b, Math.min(7, k * .7), 'wall', px + nx, pz + nz, b === this.me ? this.foe : this.me); } if (k > 0) { b.kx -= nx * k * 1.4; b.kz -= nz * k * 1.4; } if (b.ram > 0) b.ram = 0; } } }
  }
  behind(foe, b) { const a = Math.abs(wrap(angleTo(foe, b) - foe.h)); return a > 2.2 ? 1.9 : a > 1.2 ? 1.45 : .6; } // thick front, weak sides, very weak back
  open(b) { return b.stun > .3 || b.ice > 0 || b.choke || b.cd > .35 || (b.swing >= 0 && b.swing < SWING.hit); } // caught in a mistake
  aim(foe, b) { const k = this.behind(foe, b) * (this.open(foe) ? 1.55 : 1); return k; }
  touch() {
    const a = this.me, b = this.foe; if (a.air || b.air || a.y > .5 || b.y > .5) return;
    for (const p of [HALF, -HALF]) for (const q of [HALF, -HALF]) {
      const ax = a.x + Math.cos(a.h) * p, az = a.z - Math.sin(a.h) * p, bx = b.x + Math.cos(b.h) * q, bz = b.z - Math.sin(b.h) * q; let dx = bx - ax, dz = bz - az; const d = Math.hypot(dx, dz) || .01, o = RAD * 2 - d; if (o <= 0) continue; dx /= d; dz /= d;
      a.x -= dx * o / 2; a.z -= dz * o / 2; b.x += dx * o / 2; b.z += dz * o / 2;
      for (const [r, s, sx, sz, e] of [[a, b, dx, dz, p], [b, a, -dx, -dz, q]]) if (r.ram > 0 && !r.ramHit && e > 0) {
        r.ramHit = true; r.ram = 0; const k = this.behind(s, r), clash = s.ram > 0; if (k < 1 && !clash && !(s.stun > .3) && !(s.ice > 0)) { this.ev('block', { b: r, to: s, x: (ax + bx) / 2, z: (az + bz) / 2 }); this.hurt(r, 5, 'ram', ax, az, s); this.shove(r, -sx, -sz, 9); this.shove(s, sx, sz, 3); r.v = 0; r.stun = Math.max(r.stun, 1); r.flame = false; r.swing = -1; continue; } this.ev('ram', { b: r, to: s, x: (ax + bx) / 2, z: (az + bz) / 2 }); this.hurt(s, 9 * k, 'ram', (ax + bx) / 2, (az + bz) / 2, r); this.shove(s, sx, sz, 11); r.v *= .1; if (k > 1.1 && !clash && s.guard <= 0) this.launch(s, 6.8, wrap(angleTo(r, s) - s.h) > 0 ? 1 : -1); else if (s.guard <= 0) s.stun = Math.max(s.stun, .28);
      }
    }
  }
  hazards(dt) {
    if (this.rule.jets) for (const j of this.jets) { j.t += dt; if (j.t > 5.4) j.t = -this.rnd() * 2.5; j.warn = j.t > 0 && j.t < 1.1 ? j.t / 1.1 : 0; const on = j.t >= 1.1 && j.t < 2.5; if (on && !j.on) this.ev('jet', { x: j.x, z: j.z }); j.on = on ? 1 : 0; if (on) for (const b of [this.me, this.foe]) { const p = this.near(b, j.x, j.z); if (p.d < .5 && b.y < 1.5) { b.burn = 1; if (b.hazCd <= 0) { b.hazCd = .25; this.hurt(b, 3.2, 'jet', j.x, j.z); } } } }
    if (this.rule.saws) for (const s of this.saws) { s.t += dt; if (s.t > 6) s.t = -this.rnd() * 2.5; const u = s.t < 0 ? 0 : s.t < .9 ? .16 : s.t < 3.4 ? 1 : 0; if (u === 1 && s.up <= .17) this.ev('saw', { x: s.x, z: s.z }); s.up += (u - s.up) * Math.min(1, dt * 12); if (s.up > .6) for (const b of [this.me, this.foe]) { const p = this.near(b, s.x, s.z); if (p.d < .35 && b.y < 1 && b.hazCd <= 0) { b.hazCd = .55; this.hurt(b, 6, 'saw', s.x, s.z); this.shove(b, b.x - s.x, b.z - s.z, 9); } } }
  }
  // a power-up falls into the cage every few seconds; first robot there takes it
  drops(dt) {
    const d = this.drop; if (!d) { if ((this.dropT -= dt) < 0) { const A = this.me, B = this.foe, dx = B.x - A.x, dz = B.z - A.z, m = Math.hypot(dx, dz) || 1, s = (this.rnd() < .5 ? -1 : 1) * (3.6 + this.rnd() * 1.6); let x = (A.x + B.x) / 2 - dz / m * s, z = (A.z + B.z) / 2 + dx / m * s; const r = Math.hypot(x, z); if (r > 8) { x *= 8 / r; z *= 8 / r; } this.drop = { x, z, k: this.dropN++ % 2 ? 'fix' : 'power', t: 0 }; this.ev('drop', { x: this.drop.x, z: this.drop.z }); } return; }
    d.t += dt; if (d.t > 10) { this.drop = null; this.dropT = 4; return; } if (d.t < .55) return;
    for (const b of [this.me, this.foe]) if (b.hp > 0 && !b.air && Math.hypot(b.x - d.x, b.z - d.z) < 2.2) { if (d.k === 'fix') b.hp = Math.min(b.max, b.hp + b.max * .16); else b.power = Math.min(SPECIAL_AT, b.power + (this.rule.rush ? 25 : 45)); this.ev('take', { b, kind: d.k, x: d.x, z: d.z }); this.drop = null; this.dropT = this.rule.rush ? 1.5 : 6; return; }
  }
  seek(b, foe, o, skill) { const d = this.drop; if (d && d.t > .9 / (skill + .3) && b.swing < 0 && !(b.spec > 0)) { const m = Math.hypot(d.x - b.x, d.z - b.z), f = Math.hypot(d.x - foe.x, d.z - foe.z); if (m < f + skill * 3 && m > .1 && (m < 3 || this.open(foe) || Math.hypot(foe.x - b.x, foe.z - b.z) > 7.5 + skill * 1.5)) { o = { ...o, mx: (d.x - b.x) / m, mz: (d.z - b.z) / m, ram: false }; } } return o; }
  think(b, foe, dt, br, skill) { // skill 0..1
    const o = { mx: 0, mz: 0, fire: false, ram: false, special: false }, dist = Math.hypot(foe.x - b.x, foe.z - b.z), face = angleTo(b, foe), off = Math.abs(wrap(face - b.h)), R = this.rnd;
    br.t -= dt; br.wait -= dt;
    if (br.t <= 0) { br.t = .28 + (1 - skill) * .75 * R() + R() * .3; br.side = R() < .5 ? -1 : 1; br.idle = R() < .34 * (1 - skill); const r = R(); br.mode = r < (this.behind(foe, b) < 1 && !this.open(foe) ? (b.type === 'red' ? .08 : .18 + skill * .3) : .06) ? 'circle' : b.type === 'red' && b.fuel < .3 ? (r < .6 ? 'away' : 'circle') : b.type === 'blue' && b.cd > 0 && r < .35 ? 'away' : 'go'; }
    let a = face, m = 1; const best = b.type === 'red' ? 6.1 : 5.9;
    if (br.mode === 'circle') a = face + br.side * 1.35; else if (br.mode === 'away') a = face + Math.PI; else if (dist < best) m = 0;
    if (foe.type === 'blue' && foe.swing >= 0 && foe.swing < .3 && dist < 7.6 && R() < skill * .22) { br.mode = 'away'; br.t = .35; a = face + Math.PI; }
    if (dist < 8 && !this.open(foe) && Math.abs(wrap(face - b.h)) > .7 && R() < skill) { a = face; m = .25; } // turn the armour to the enemy first
    if (foe.flame && dist < 9 && b.type === 'blue' && br.mode !== 'go' && skill > .4) a = face + br.side * 1.5;
    if (skill > .4 && this.open(foe) && dist > best * .8 && R() < skill) { a = face; m = 1; } if (foe.ram > 0 && R() < skill) { a = face; m = .3; }
    let mx = Math.cos(a) * m, mz = -Math.sin(a) * m;
    for (const h of [...(this.rule.jets ? this.jets.filter(j => j.warn > 0 || j.on) : []), ...(this.rule.saws ? this.saws.filter(s => s.up > .1) : [])]) { const dx = b.x - h.x, dz = b.z - h.z, d = Math.hypot(dx, dz) || 1; if (d < 4 && R() < .4 + skill * .6) { mx += dx / d * 1.6; mz += dz / d * 1.6; } }
    o.mx = mx; o.mz = mz; if (br.idle) { o.mx *= .25; o.mz *= .25; }
    if (br.wait <= 0 && !br.idle) {
      if (b.type === 'red') o.fire = off < .45 && dist < (br.on ? 9.6 : 8.8) && !foe.air && (br.on ? b.fuel > .4 * skill : b.fuel > .4 + .4 * skill); else o.fire = off < .3 && dist < 7.4 - skill * .6 && !foe.air && (b.fuel > .36 + skill * .4 || R() < (1 - skill) * .1 || this.open(foe) && b.fuel > .2);
      br.on = o.fire;
      if (b.ramCd <= 0 && off < .25 && dist > 5.2 && dist < 11 && !foe.air && R() < dt * (this.behind(foe, b) > 1 || foe.stun > .4 ? 1 + skill * 5 : .5 * (1 - skill))) o.ram = true;
      if (b.power >= SPECIAL_AT && dist < (b.type === 'red' ? 7.6 : 10) && !foe.air && R() < dt * (.8 + skill * 2)) o.special = true;
      if (b.type === 'blue' && b.landed && b.swing > .6 && R() < (1 - skill) * .06) br.wait = .3 + (1 - skill) * .8;
    }
    return o;
  }
  step(dt, input) {
    this.t += dt; const a = this.me, b = this.foe;
    this.drive(a, b, input, dt); this.drive(b, a, this.over ? { mx: 0, mz: 0 } : this.seek(b, a, this.think(b, a, dt, this.brain, SKILL[this.r]), SKILL[this.r]), dt); this.touch();
    if (this.over) return; this.hazards(dt); this.drops(dt); this.left = Math.max(0, this.left - dt);
    if (a.hp <= 0 || b.hp <= 0 || this.left <= 0) {
      const pa = a.hp / a.max, pb = b.hp / b.max, win = pa === pb ? a.dealt >= b.dealt : pa > pb; a.flame = b.flame = false;
      this.over = { win, ko: a.hp <= 0 || b.hp <= 0, loser: win ? b : a, winner: win ? a : b }; this.ev('over', this.over);
    }
  }
}
