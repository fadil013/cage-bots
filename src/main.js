import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'; import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'; import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'; import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Arena, environment } from './arena.js'; import { BotView } from './bots.js'; import { FX } from './fx.js'; import { Sound } from './audio.js';
import { Fight, ROUNDS, BOTS, IDS, SPECIAL_AT, wrap } from './sim.js';
const $ = id => document.getElementById(id), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, V3 = THREE.Vector3;
/* ---------- save ---------- */
let S = { mute: false, pick: 'blaze', wins: 0, fights: 0, seen: false }; const disk = window.AndroidStore;
try { const d = JSON.parse((disk ? disk.load() : localStorage.getItem('cageBots')) || '{}'); for (const k in S) if (typeof d[k] === typeof S[k]) S[k] = d[k]; } catch (e) {} if (!BOTS[S.pick]) S.pick = 'blaze'; for (const k of ['wins', 'fights']) if (!Number.isFinite(S[k]) || S[k] < 0) S[k] = 0;
/* ---------- how every robot looks in the menus ---------- */
const INFO = {
  blaze: { col: '#ff3b36', dark: '#b30d16', chip: 0xa8141a, hot: 'SCORCHING!', say: 'Flamethrower. Burns from a distance.', st: [66, 82, 74] },
  frost: { col: '#4d86ff', dark: '#1138c8', chip: 0x1236a8, hot: 'ICE COLD!', say: 'Ice hammer. Slow, but hits hard and freezes.', st: [96, 62, 58] },
  volt: { col: '#ffc21a', dark: '#b97a00', chip: 0xe8a500, hot: 'ELECTRIC!', say: 'Lightning. Fastest robot, strikes from range.', st: [56, 96, 82] },
  ripper: { col: '#3fdd52', dark: '#12801f', chip: 0x1c9a2a, hot: 'SHREDDED!', say: 'Giant saw. Get close and cut deep.', st: [90, 86, 34] },
  titan: { col: '#a56bff', dark: '#5a22b8', chip: 0x4a1aa0, hot: 'DIRECT HIT!', say: 'Tank cannon. Slow, but shoots across the cage.', st: [80, 46, 98] }
};
const save = () => { try { const j = JSON.stringify(S); disk ? disk.save(j) : localStorage.setItem('cageBots', j); } catch (e) {} };
/* ---------- renderer: quality fits the phone ----------
   tier  : 0 best .. 3 lightest. Measured while loading and only changed between fights, because a change makes the phone build new programs.
   scale : picture resolution. May go down in a fight, that costs nothing.
   every : draw every n-th screen refresh, so slow phones run at an even 30 instead of jumping up and down. */
let tier = 0, scale = 1, half = false; const gl = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' }); gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.24; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.debug.checkShaderErrors = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 2, .15, 90), view = {}; let arena, fx, comp, bloom;
function glow() { if (comp) return; const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }); comp = new EffectComposer(gl, rt); bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .26, .5, 1.05); comp.addPass(new RenderPass(scene, cam)); comp.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 u;void main(){vec3 c=texture2D(tDiffuse,u).rgb;if(any(isnan(c))||any(isinf(c)))c=vec3(.02);gl_FragColor=vec4(clamp(c,0.,2.6),1.);}' })); // one broken pixel must never spread through the glow
  comp.addPass(bloom); comp.addPass(new OutputPass()); }
function resize() { const w = innerWidth, h = innerHeight, p = Math.max(.55, Math.min(devicePixelRatio || 1, [1.5, 1.4, 1.15, .95][tier] * Math.min(1.35, Math.max(1, 412 / h)) * scale)); gl.setPixelRatio(p); gl.setSize(w, h, false); if (tier === 0) { glow(); comp.setPixelRatio(p); comp.setSize(w, h); bloom.setSize(w * p * .4, h * p * .4); } if (Math.abs(cam.aspect - w / h) > .02) C.snap = true; cam.aspect = w / h; cam.updateProjectionMatrix(); }
function setTier(n) { tier = clamp(n, 0, 3); arena.tier(tier); fx.mirror = tier < 2; document.body.classList.toggle('lite', tier > 1); for (const b of blobs) b.visible = false; showBots(); resize(); }
const pxScale = () => { const k = gl.domElement.height / (2 * Math.tan(cam.fov / 2 * Math.PI / 180)); fx.fire.mat.uniforms.k.value = fx.smoke.mat.uniforms.k.value = arena.px.value = k; };
let shown = []; function showBots(...ids) { if (ids.length) shown = ids; for (const k in view) view[k].show(shown.includes(k), tier < 2); }
const blobs = []; // soft shadows for the lightest quality
function blob(i, b) { const m = blobs[i]; m.visible = tier > 2 && !!b; if (m.visible) { m.position.set(b.x, .02, b.z); m.rotation.y = b.h; } }
/* ---------- state ---------- */
let mode = 'load', F = null, t = 0, round = 0, score = [], phase = '', ph = 0, slow = 1, stopT = 0, shake = 0, acc = 0, pick = S.pick, rival = 'frost', paused = false, orbit = 0, lines = null, timeKO = 0, usedRam = false, usedFire = false, auto = null, cheerT = 0, stats = { me: 0, foe: 0 };
const input = { mx: 0, mz: 0, fire: false, ram: false, special: false }, stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, keys = {};
const C = { p: new V3(0, 3, 14), l: new V3(0, 1.6, 0), az: 0, fov: 40, tp: new V3(), tl: new V3(), tf: 40 };
const still = (type, x, z, h) => ({ type, x, y: 0, z, h, v: 0, spin: 0, roll: 0, swing: -1, spec: 0, cd: 0, stun: 0, beat: 1, air: false, flame: false });
let cast = []; // the robots standing in a menu
const other = k => { const l = IDS.filter(x => x !== k); return l[Math.random() * l.length | 0]; };
const tint = () => { const st = document.body.style, a = INFO[pick], b = INFO[rival]; st.setProperty('--me', a.col); st.setProperty('--me2', a.dark); st.setProperty('--foe', b.col); st.setProperty('--foe2', b.dark); };
const buzz = n => { try { if (!S.mute && navigator.vibrate) navigator.vibrate(n); } catch (e) {} };
const show = n => { document.body.dataset.s = n; };
/* ---------- crowd ---------- */
function roar(h, snd = 'cheer', v = .7, gap = 1.1) { arena.hype = Math.max(arena.hype, h); Sound.play(snd, v, 1, gap); }
/* ---------- flow ---------- */
function calm() { F = null; paused = false; slow = 1; end = null; arena.darkTo = 0; fx.clear(); for (const k in view) view[k].reset(); blob(0); blob(1); msg(''); document.body.classList.remove('paused', 'ko'); $('pause').className = ''; put('low', 'c', ''); }
function menu() { calm(); mode = 'menu'; pick = S.pick; rival = other(pick); cast = [still(pick, -3.3, .1, -.5), still(rival, 3.3, .1, Math.PI + .5)]; showBots(pick, rival); arena.screen('CAGE BOTS', 'STEEL CAGE FIGHT NIGHT'); show('menu'); $('wins').textContent = S.wins ? 'WINS ' + S.wins : ''; C.snap = true; }
function select() { calm(); mode = 'pick'; arena.screen('FIGHT NIGHT', 'CHOOSE YOUR ROBOT'); show('pick'); pick = null; choose(S.pick, true); C.snap = true; }
function choose(k, quiet) { if (mode !== 'pick' || pick === k) return; if (!quiet) { Sound.start(); Sound.play('servo', .6); Sound.play('slam', .45, 1.2); roar(.5, 'cheer', .4, 1.2); } pick = k; S.pick = k; const n = INFO[k]; view[k].reset(); cast = [still(k, 0, 0, -.55)]; cast[0].y = quiet ? 0 : 2.4; cast[0].born = t; showBots(k); $('bn').textContent = BOTS[k].name; $('bs').textContent = n.say; n.st.forEach((v, i) => { $('st' + i).style.transform = 'scaleX(' + v / 100 + ')'; }); document.body.style.setProperty('--me', n.col); document.body.style.setProperty('--me2', n.dark); for (const b of $('tiles').children) b.classList.toggle('on', b.dataset.k === k); }
// who fights whom: shown while the crowd warms up
function versus(foe) { if (!pick) return; Sound.start(); save(); calm(); rival = foe && foe !== pick ? foe : other(pick); mode = 'vs'; ph = 0; tint(); cast = [still(pick, -3.5, 0, -.42), still(rival, 3.5, 0, Math.PI + .42)]; showBots(pick, rival); $('vA').textContent = BOTS[pick].name; $('vB').textContent = BOTS[rival].name; arena.screen(BOTS[pick].name + ' VS ' + BOTS[rival].name, 'FIVE ROUNDS'); show('vs'); C.snap = true; Sound.play('horn', .55); roar(1.2, 'cheer', .8, .2); if (wantTier !== tier) setTier(wantTier); }
function startMatch() { Sound.start(); score = []; round = 0; stats = { me: 0, foe: 0 }; S.fights++; save(); mode = 'fight'; tint(); showBots(pick, rival); $('meN').textContent = BOTS[pick].name; $('foeN').textContent = BOTS[rival].name; $('hud').className = 'scr' + (S.seen ? '' : ' new'); $('fire').dataset.w = BOTS[pick].w; show('fight'); startRound(); }
function startRound() {
  F = new Fight(pick, rival, round); fx.clear(); for (const v of Object.values(view)) v.reset(); stick.id = null; Object.assign(input, { mx: 0, mz: 0, fire: false, ram: false, special: false }); phase = 'intro'; ph = 0; slow = 1; document.body.classList.remove('ko'); combo = 0; comboT = callT = slowT = 0; $('combo').className = $('call').className = ''; stopT = 0; acc = 0; arena.darkTo = 0; C.az = 0; lag.me = lag.foe = 1;
  arena.screen('', ''); msg('ROUND ' + (round + 1), F.rule.name, F.rule.info); Sound.play('horn', .55); roar(.8, 'cheer', .6, .2); pips(); hud(1);
}
function endRound(o) {
  phase = 'over'; ph = 0; document.body.classList.add('ko'); combo = 0; comboT = callT = slowT = 0; $('combo').className = $('call').className = ''; timeKO = o.ko ? 1 : 0; score.push(o.win); stats.me += F.me.dealt; stats.foe += F.foe.dealt; const L = o.loser, v = view[L.type];
  if (o.ko) { slow = .22; v.dead = 1; v.burnt(1); fx.boom(L.x, 1.4, L.z, 1.4); shake = 1.5; Sound.play('boom', 1); fx.ring(L.x, L.z, 9); let c; while ((c = v.drop())) fx.throwPart(c, new V3(Math.random() - .5, 0, Math.random() - .5)); fx.chips(L.x, 1.4, L.z, 34, INFO[L.type].chip, 11); buzz(120); } Sound.play('bell', .8);
  msg(o.ko ? 'K.O.!' : 'TIME!', '', ''); arena.hype = 1.4; setTimeout(() => Sound.play(o.win ? 'cheer' : 'ooh', 1, 1, 0), 180); if (!o.win) setTimeout(() => Sound.play('aww', .6), 1500); pips();
}
function next() { if (round < 4) { round++; if (wantTier !== tier) setTier(wantTier); startRound(); } else finish(); }
function finish() {
  const w = score.filter(Boolean).length, win = w >= 3; mode = 'end'; if (win) S.wins++; save(); $('endT').textContent = win ? 'CHAMPION!' : 'DEFEATED'; $('end').className = 'scr ' + (win ? 'win' : 'lose'); $('endS').textContent = w + ' – ' + (5 - w); $('endR').innerHTML = score.map((s, i) => `<i class="${s ? 'a' : 'z'}">${i + 1}</i>`).join(''); $('endD').textContent = 'Damage ' + Math.round(stats.me) + '   Taken ' + Math.round(stats.foe); show('end'); msg('');
  const W = win ? pick : rival, D = win ? rival : pick; for (const k in view) view[k].reset(); fx.clear(); F = null; blob(0); blob(1); arena.darkTo = 0; end = { w: W, a: still(W, 0, 0, .5), b: still(D, -7, -5.5, .9) }; cast = [end.a, end.b]; showBots(W, D); view[D].dead = 1; view[D].burnt(1); arena.screen(BOTS[W].name, 'CHAMPION OF THE CAGE', '#ffd24a'); Sound.play(win ? 'cheer' : 'aww', 1, 1, 0); arena.hype = 1.4; Sound.play('horn', .5); put('low', 'c', '');
}
let end = null;
/* ---------- messages and bars ---------- */
function msg(a, b = '', c = '') { const m = $('msg'); m.className = ''; if (!a) { m.innerHTML = ''; return; } m.innerHTML = `<b>${a}</b>` + (b ? `<span>${b}</span>` : '') + (c ? `<small>${c}</small>` : ''); void m.offsetWidth; m.className = 'on'; }
function pips() { $('pips').innerHTML = [0, 1, 2, 3, 4].map(i => `<i class="${i < score.length ? (score[i] ? 'a' : 'z') : i === round ? 'now' : ''}"></i>`).join(''); }
const lag = { me: 1, foe: 1 }, seen = {}, put = (id, k, v) => { if (seen[id + k] !== v) { seen[id + k] = v; k === 't' ? ($(id).textContent = v) : k === 'c' ? ($(id).className = v) : k === 's' ? ($(id).style.transform = 'scaleX(' + v + ')') : $(id).style.setProperty(k, v); } };
const ring = v => (Math.round(clamp(v, 0, 1) * 20) / 20).toFixed(2);
function hud(now) { if (!F) return; for (const [n, b] of [['me', F.me], ['foe', F.foe]]) { const k = b.hp / b.max; lag[n] = now ? k : Math.max(k, lag[n] - .012); put(n + 'H', 's', k.toFixed(2)); put(n + 'L', 's', lag[n].toFixed(2)); put(n + 'P', 's', (b.power / SPECIAL_AT).toFixed(2)); }
  put('time', 't', String(Math.ceil(F.left))); put('time', 'c', F.left < 10 && !F.over ? 'low' : ''); const m = F.me; put('fire', '--k', ring(m.fuel)); put('fire', 'c', 'b' + (m.choke ? ' off' : '') + (!usedFire && !S.seen ? ' hint' : '')); put('ram', '--k', ring(1 - m.ramCd / 2.6)); put('ram', 'c', 'b' + (m.ramCd > 0 ? ' off' : '')); put('spec', '--k', ring(m.power / SPECIAL_AT)); put('spec', 'c', 'b' + (m.power >= SPECIAL_AT ? ' ready' : ' off')); }
const pop = Array.from({ length: 10 }, () => { const e = document.createElement('div'); e.className = 'pop'; $('pops').append(e); return { e, l: 0, p: new V3() }; }); let popI = 0; const dmg = { me: 0, foe: 0 };
function number(b, n, big) { const p = pop[popI = (popI + 1) % 10]; p.l = 1; p.p.set(b.x + (Math.random() - .5) * 1.4, 3.6 + (b.type === 'frost' ? 1 : 0), b.z); p.e.textContent = Math.round(n); p.e.style.fontSize = (big ? 32 : 20) + 'px'; p.e.style.color = b === F.me ? '#ff6a55' : big ? '#ffd84a' : '#fff'; }
/* ---------- power-ups, combos and call-outs ---------- */
const drop = { g: new THREE.Group(), box: {} };
for (const [k, col, draw] of [['fix', '#2be06a', g => { g.fillRect(50, 24, 28, 80); g.fillRect(24, 50, 80, 28); }], ['power', '#ffc020', g => { g.beginPath(); for (const [x, y] of [[74, 14], [30, 72], [58, 72], [50, 114], [98, 52], [68, 52]]) g.lineTo(x, y); g.fill(); }]]) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#10141c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = col; g.lineWidth = 12; g.strokeRect(6, 6, 116, 116); g.fillStyle = col; draw(g); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const G = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .9, roughness: .4, metalness: .3 })); const m = o => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 4.6, 24, 1, true).translate(0, 2.3, 0), m(.06)), ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.4, 40).rotateX(-Math.PI / 2).translate(0, .04, 0), m(.9)); beam.renderOrder = ring.renderOrder = 3; G.add(b, beam, ring); G.visible = false; G.box = b; G.ring = ring; drop.box[k] = G; drop.g.add(G); }
scene.add(drop.g);
function showDrop() { const d = F && F.drop; for (const k in drop.box) { const G = drop.box[k], on = G.visible = !!d && d.k === k && !(d.t > 8 && Math.sin(t * 22) > .2); if (on) { G.position.set(d.x, 0, d.z); const f = Math.min(1, d.t / .5); G.box.position.y = 1.25 + (1 - f * f) * 11 + Math.sin(t * 3) * .14; G.box.rotation.set(.25, t * 1.8, .1); G.ring.scale.setScalar(1 + Math.sin(t * 6) * .08); } } }
let combo = 0, comboT = 0, callT = 0, slowT = 0;
function call(txt, col = '#fff') { const c = $('call'); c.textContent = txt; c.style.color = col; c.className = ''; void c.offsetWidth; c.className = 'on'; callT = 1; }
function score1(n) { combo++; comboT = 2.4; if (combo >= 2) { const c = $('combo'); c.innerHTML = '<b>x' + combo + '</b> COMBO'; c.className = ''; void c.offsetWidth; c.className = 'on'; F.me.power = Math.min(SPECIAL_AT, F.me.power + Math.min(8, combo * 1.5)); if (combo % 5 === 0) { roar(1.2, 'cheer', .9, .5); call(combo >= 15 ? 'UNSTOPPABLE!' : combo >= 10 ? 'BRUTAL!' : INFO[pick].hot, '#ffd84a'); } } }
function timers(raw) { if (comboT > 0 && (comboT -= raw) <= 0) { combo = 0; $('combo').className = ''; } if (callT > 0 && (callT -= raw) <= 0) $('call').className = ''; if (slowT > 0 && phase === 'fight') { slowT -= raw; slow = slowT > 0 ? .3 : 1; } const low = F && !F.over && F.me.hp / F.me.max < .28; put('low', 'c', low ? 'on' : ''); }
/* ---------- what the fight tells us ---------- */
const P = new V3(), Q = new V3();
function events() {
  for (const e of F.events) { const v = e.b && view[e.b.type], y = 1.2;
    if (e.k === 'hit') { const me = e.to === F.me, w = view[e.to.type], big = e.n > 9, col = INFO[e.to.type].chip;
      if (e.kind === 'fire' || e.kind === 'jet' || e.kind === 'blade') { const key = me ? 'me' : 'foe'; dmg[key] += e.n; if (dmg[key] > 6) { number(e.to, dmg[key], false); dmg[key] = 0; if (!me && e.kind !== 'jet') score1(); if (e.kind === 'blade') { fx.chips(e.x, y, e.z, 2, col); buzz(me ? 30 : 12); } } if (e.kind === 'blade') { fx.sparks(e.x, 1.2, e.z, 12, 12, [1, .8, .4]); fx.pop(e.x, 1.6, e.z, 26); shake = Math.max(shake, .16); if (Math.random() < .3) Sound.play('crash', .35, 1.7, .22); } else if (Math.random() < .5) fx.sparks(e.x, 1.3, e.z, 3, 6); if (Math.random() < .06) roar(.6, 'cheer', .45, 3); }
      else { number(e.to, e.n, big); if (!me) score1(); fx.sparks(e.x, y, e.z, e.kind === 'saw' ? 46 : e.kind === 'zap' ? 20 : 34, 11, e.kind === 'saw' ? [1, .85, .5] : e.kind === 'zap' ? [.4, .9, 1.4] : [1, .62, .2]); fx.chips(e.x, y, e.z, big ? 9 : 4, col); fx.pop(e.x, 2, e.z, big ? 70 : 34); buzz(me ? 45 : 18); }
      const k = 1 - e.to.hp / e.to.max; w.burnt(k * .75); while (w.lost < Math.floor(k * 4.2) && w.lost < 3) { const c = w.drop(); if (!c) break; fx.throwPart(c, new V3(e.to.x - (e.x || 0), 0, e.to.z - (e.z || 0)).normalize()); fx.boom(e.to.x, 1.8, e.to.z, .3); Sound.play('crash', .9); roar(1, 'cheer', .8, 1); } }
    else if (e.k === 'slam') { fx.ring(e.x, e.z, e.hit ? 4.6 : 3, 0x7fd0ff); fx.shatter(e.x, .4, e.z, e.hit ? 1 : .5); fx.sparks(e.x, .3, e.z, 16, 10); fx.stamp(fx.burn, e.x, e.z, Math.random() * 6, 1.8, 1.8); shake = Math.max(shake, e.hit ? .75 : .3); Sound.play(e.hit ? 'clang' : 'slam', 1); if (e.hit) { stopT = .07; roar(.85, Math.random() < .5 ? 'ooh' : 'cheer', .65, 1.6); } }
    else if (e.k === 'mega') { fx.ring(e.x, e.z, 9, 0x9fe0ff); fx.ring(e.x, e.z, 5.5, 0x4f98ff); fx.shatter(e.x, .5, e.z, 2.6); fx.sparks(e.x, .4, e.z, 80, 17, [.4, .85, 1.3]); fx.stamp(fx.burn, e.x, e.z, 1, 4.6, 4.6); shake = 1.5; stopT = .1; Sound.play('boom', .9); Sound.play('clang', 1); roar(1.4, 'cheer', 1, .5); buzz(90); }
    else if (e.k === 'ram') { shake = Math.max(shake, .6); stopT = .05; Sound.play('crash', 1); fx.sparks(e.x, .8, e.z, 50, 12); roar(.7, 'ooh', .55, 1.8); }
    else if (e.k === 'block') { shake = Math.max(shake, .5); Sound.play('clang', .8, .8); fx.sparks(e.x, 1, e.z, 40, 11); call(e.b === F.me ? 'BLOCKED!' : 'YOU BLOCKED IT!', e.b === F.me ? '#ff7a66' : '#4dff8c'); }
    else if (e.k === 'choke') { if (e.b === F.me) call('OVERHEATED!', '#ff7a66'); if (e.b.type === 'frost') view.frost.local(-.6, 2.6, 0, P); else view[e.b.type].muzzle(P); for (let i = 0; i < 8; i++) fx.steam(P.x, P.y, P.z, .5, .4, .7); Sound.play('dash', .5, 1.6); }
    else if (e.k === 'counter') { if (e.b === F.me) { call('COUNTER!', '#ffd84a'); score1(); } } else if (e.k === 'weak') { if (e.b === F.me) call('WEAK SPOT!', '#ffb050'); }
    else if (e.k === 'wall') { shake = Math.max(shake, .5); Sound.play('crash', .8, .8); fx.sparks(e.x, 1.2, e.z, 60, 10, [.6, .8, 1]); fx.pop(e.x, 2.5, e.z, 60); if (e.b === F.foe) call('WALL SLAM!', '#ffb050'); }
    else if (e.k === 'drop') { Sound.play('servo', .7, .6); } else if (e.k === 'take') { const me = e.b === F.me, fix = e.kind === 'fix'; Sound.play('bell', me ? .7 : .35, 1.5); fx.ring(e.x, e.z, 4, fix ? 0x2be06a : 0xffc020); fx.sparks(e.x, 1.4, e.z, 50, 8, fix ? [.2, 1, .45] : [1, .75, .15]); call(me ? (fix ? 'REPAIRED!' : 'POWER UP!') : 'ENEMY GOT IT!', me ? (fix ? '#4dff8c' : '#ffd84a') : '#ff7a66'); } else if (e.k === 'freeze') { slowT = .5; call(e.b === F.me ? 'YOU ARE FROZEN!' : 'FROZEN!', '#a8e6ff'); Sound.play('clang', .8, 1.7, 0); roar(1.3, 'ooh', 1, .3); } else if (e.k === 'thaw') { fx.shatter(e.b.x, 1.4, e.b.z, 1.8); Sound.play('crash', .8, 1.6); shake = Math.max(shake, .4); } else if (e.k === 'launch') { slowT = .45; if (e.b === F.foe) call('BIG HIT!', '#ffd84a'); } if (e.k === 'launch') roar(1.2, 'ooh', .9, .8); else if (e.k === 'land') { shake = Math.max(shake, .6); Sound.play('slam', .9); fx.ring(e.b.x, e.b.z, 4, 0xbbbbbb); for (let i = 0; i < 8; i++) fx.steam(e.b.x + (Math.random() - .5) * 3, .3, e.b.z + (Math.random() - .5) * 3, .3, .2, .8); }
    else if (e.k === 'zap') { v.local(-.95, 3.2, Math.random() < .5 ? .46 : -.46, P); Q.set(e.x, e.hit ? 1.3 : .2, e.z); fx.zap(P, Q, 1.2); if (e.hit) fx.zap(P, Q, .7); fx.flash.color.set(0x6fc4ff); fx.flash.intensity = Math.max(fx.flash.intensity, 60); fx.flash.position.copy(Q); Sound.play('zap', e.hit ? .8 : .5); if (e.hit) { shake = Math.max(shake, .2); roar(.6, 'ooh', .4, 2.4); } }
    else if (e.k === 'field') { for (let i = 0; i < 4; i++) { const a = Math.random() * 6.3, l = 3 + Math.random() * 3.5; v.local(-.95, 3.3, i % 2 ? .46 : -.46, P); Q.set(e.b.x + Math.cos(a) * l, .1, e.b.z + Math.sin(a) * l); fx.zap(P, Q, 1); } if (e.hit) { Q.set(e.x, 1.4, e.z); fx.zap(P, Q, 1.9); } fx.flash.color.set(0x6fc4ff); fx.flash.intensity = 95; fx.flash.position.set(e.b.x, 3, e.b.z); fx.ring(e.b.x, e.b.z, 6.4, 0x4fb4ff); shake = Math.max(shake, .35); Sound.play('zap', .9, .8, .05); }
    else if (e.k === 'spin') Sound.play('dash', .45, 1.5, .3);
    else if (e.k === 'shot') { fx.sparks(e.x, 2.1, e.z, 14, 8); fx.pop(e.x, 2.1, e.z, 75); for (let i = 0; i < 8; i++) fx.blaze(e.x, 1.9, e.z, 1.5, .25); fx.steam(e.x, 2.2, e.z, .3, .3, .8); shake = Math.max(shake, .28); Sound.play('shot', .85); }
    else if (e.k === 'rocket') { v.local(-.5, 2.8, F.t % .4 < .2 ? 1.1 : -1.1, P); for (let i = 0; i < 6; i++) fx.blaze(P.x, P.y, P.z, 1.2, .2); Sound.play('dash', .6, 1.3, .05); }
    else if (e.k === 'blast') { fx.boom(e.x, e.big ? .6 : 1.4, e.z, e.big ? .5 : .28); if (e.big) { fx.ring(e.x, e.z, 3.4); fx.stamp(fx.burn, e.x, e.z, Math.random() * 6, 2, 2); } shake = Math.max(shake, e.big ? .55 : .3); Sound.play('shot', e.big ? .8 : .45, e.big ? .7 : 1.4, .06); }
    else if (e.k === 'swing') Sound.play('servo', .5); else if (e.k === 'dash') { Sound.play('dash', .8); v.local(-2.4, .9, 0, P); for (let i = 0; i < 10; i++) fx.blaze(P.x, .9, P.z, .9, .4); }
    else if (e.k === 'special') { roar(1.2, 'cheer', .9, .5); Sound.play('horn', .4); C.punch = 1; } else if (e.k === 'jet') { Sound.play('dash', .7, .7); } else if (e.k === 'over') endRound(e); }
  F.events.length = 0;
}
function effects(dt) { // things that keep happening every frame
  let flames = 0, blades = 0; for (const b of [F.me, F.foe]) { const v = view[b.type], k = b.hp / b.max;
    if (b.flame && b.type === 'blaze') { flames = 1; const c = Math.cos(b.h), s = -Math.sin(b.h); { v.muzzle(P); fx.flame(P, c, s, dt, b.spec > 0, c * b.v * .6 + b.kx, s * b.v * .6 + b.kz); } if (Math.random() < dt * 5) fx.stamp(fx.burn, P.x + c * 4.5, P.z + s * 4.5, Math.random() * 6, 1.7, 1.7); }
    if (b.burn > 0) { const n = dt * 26; for (let i = Math.random() < n % 1 ? -1 : 0; i < Math.floor(n); i++) { v.local((Math.random() - .5) * 3, 1.7, (Math.random() - .5) * 1.4, P); fx.blaze(P.x, P.y, P.z, 1, .25); } }
    if (b.type === 'frost' && Math.random() < dt * 14) frost(v); if (b.type === 'ripper' && b.flame) { blades = 1; if (b.spec > 0 && Math.random() < dt * 30) { v.muzzle(P); fx.sparks(P.x, .3, P.z, 4, 8); } } const c = v.a.core; if (k < .62 && Math.random() < dt * (k < .32 ? 6 : 4)) { v.local(c.x, c.y, c.z, P); fx.steam(P.x, P.y, P.z, k < .32 ? .05 : .22, .42, 1); } if (k < .32 && Math.random() < dt * 16) { v.local(c.x + (Math.random() - .5), c.y - .1, c.z, P); fx.blaze(P.x, P.y, P.z, 1.15, .3); } if (k < .5 && Math.random() < dt * 2.4) { v.local(c.x, c.y, c.z, P); fx.sparks(P.x, P.y, P.z, 9, 5, [.6, .8, 1]); }
    const m = Math.abs(b.v) + Math.hypot(b.kx, b.kz); v.trk = (v.trk || 0) + m * dt; if (v.trk > .5 && b.y < .1) { v.trk = 0; if (Math.hypot(b.kx, b.kz) > 1.2 || b.ram > 0 || Math.abs(wrap(b.h - (v.ph || b.h))) > .05) for (const z of [1.33, -1.33]) { v.local(-1.45, 0, z, P); fx.stamp(fx.tyre, P.x, P.z, b.h + Math.PI / 2, .55, .66); } v.ph = b.h; } }
  const fz = F.me.ice > 0 ? F.me : F.foe.ice > 0 ? F.foe : null; fx.block.visible = !!fz; if (fz) { fx.block.position.set(fz.x, 1.35, fz.z); fx.block.rotation.y = fz.h; if (Math.random() < dt * 20) fx.mist(fz.x + (Math.random() - .5) * 4, 1.5, fz.z + (Math.random() - .5) * 3, 1.3); }
  if (F.rule.jets) F.jets.forEach(j => { if (j.on) { flames = 1; for (let i = 0; i < 3; i++) fx.fire.add({ x: j.x + (Math.random() - .5) * .4, y: .2, z: j.z + (Math.random() - .5) * .4, vx: (Math.random() - .5) * 1.4, vy: 9 + Math.random() * 6, vz: (Math.random() - .5) * 1.4, l: .55, s0: .7, s1: 2.6, a: .7, heat: 1, drag: 1.4 }); if (!fx.want) { fx.glow.position.set(j.x, 1.6, j.z); fx.want = 170; } } else if (j.warn && Math.random() < dt * 20) fx.steam(j.x, .2, j.z, .4, .25, .5); });
  let saw = 0; if (F.rule.saws) F.saws.forEach(s => { if (s.up > .5) { saw = 1; if (Math.random() < dt * 16) fx.sparks(s.x, .15, s.z, 3, 7); } });
  const act = phase === 'fight' ? 1 : .3; Sound.loop('flame', flames ? .75 : 0, F.me.spec > 0 || F.foe.spec > 0 ? 1.2 : 1); Sound.loop('saw', Math.max(saw * .16, blades * .3) * act); fx.shells(F.shells, dt); Sound.loop('motor', (.05 + Math.abs(F.me.v) * .018) * act, .7 + Math.abs(F.me.v) * .075); Sound.loop('motor2', (.04 + Math.abs(F.foe.v) * .012) * act, .6 + Math.abs(F.foe.v) * .07);
}
const frost = v => { P.set(3.55, (Math.random() - .5) * 1.8, (Math.random() - .5) * .8).applyMatrix4(v.a.weapon.matrixWorld); fx.mist(P.x, P.y, P.z, .8, .26); };
/* ---------- camera ---------- */
const PT = Array.from({ length: 20 }, () => new V3()); let pn = 0;
function pts(...bots) { pn = 0; for (const b of bots) { const c = Math.cos(b.h), s = -Math.sin(b.h), y = b.y || 0; for (const x of [3.1, -2.7]) for (const z of [1.7, -1.7]) for (const h of [0, 2.7]) PT[pn++].set(b.x + c * x - s * z, h + y, b.z + s * x + c * z); const top = view[b.type].top; if (top > 2.7) PT[pn++].set(b.x + c * (b.type === 'frost' ? .4 : -1), top + y, b.z + s * (b.type === 'frost' ? .4 : -1)); } return pn; }
const cr = new V3(), cu = new V3(), cf = new V3();
// the closest camera that keeps every robot inside the free part of the screen (between bars, stick and buttons)
function fit(n, az, up, [x0, x1, y0, y1], near) {
  cf.set(-Math.sin(az) * Math.cos(up), -Math.sin(up), -Math.cos(az) * Math.cos(up)); cr.set(Math.cos(az), 0, -Math.sin(az)); cu.crossVectors(cr, cf); const Y = Math.tan(C.tf * Math.PI / 360), X = Y * innerWidth / innerHeight; let R = -1e9, L = 1e9, T = -1e9, B = 1e9, m = 0;
  for (let i = 0; i < n; i++) { const p = PT[i], a = p.dot(cr), b = p.dot(cu), c = p.dot(cf); m += c / n; R = Math.max(R, a - x1 * X * c); L = Math.min(L, a - x0 * X * c); T = Math.max(T, b - y1 * Y * c); B = Math.min(B, b - y0 * Y * c); }
  const ez = Math.min((L - R) / ((x1 - x0) * X), (B - T) / ((y1 - y0) * Y), m - near); const ex = (R + L + (x0 + x1) * X * ez) / 2, ey = (T + B + (y0 + y1) * Y * ez) / 2; C.tp.set(0, 0, 0).addScaledVector(cr, ex).addScaledVector(cu, ey).addScaledVector(cf, ez); C.tp.y = Math.max(.9, C.tp.y); C.tl.copy(C.tp).addScaledVector(cf, m - ez); let q = 1e9; for (let i = 0; i < n; i++) q = Math.min(q, PT[i].dot(cf)); C.cut = q - ez - 1.2;
}
function director(dt) {
  let sp = 4.5;
  C.tf = 38;
  if (mode === 'menu') { orbit += dt; sp = 3; fit(pts(...cast), Math.sin(orbit * .25) * .22, .1, [-.42, .95, -.62, .78], 8); }
  else if (mode === 'pick') { orbit += dt; sp = 4; pts(still(pick, 0, 0, 0)); PT[pn++].set(0, 0, 2.6); PT[pn++].set(0, 0, -2.6); fit(pn, 0, .16, [-.26, .96, -.34, .74], 6); }
  else if (mode === 'vs') { sp = 3.2; fit(pts(...cast), -.5 + Math.min(1, ph / 2.6) * .55, .1, [-.88, .88, -.42, .82], 7); }
  else if (mode === 'end') { orbit += dt; fit(pts(end.a), .5 + Math.sin(orbit * .28) * .5, .12, [-.02, .94, -.8, .86], 6); sp = 2.5; }
  else { sp = 6; const a = F.me, b = F.foe, dx = b.x - a.x, dz = b.z - a.z, sep = Math.hypot(dx, dz); let side = Math.atan2(-dz, dx); if (side > Math.PI / 2) side -= Math.PI; if (side < -Math.PI / 2) side += Math.PI; const want = clamp(side, -.6, .6) * smooth(sep, 2, 7); C.az += (want - C.az) * Math.min(1, dt * 1.3);
    if (phase === 'intro' && ph < 1.5 && round === 0) C.az = -.9 * (1 - ph / 1.5);
    if (phase === 'over') { C.az += dt * .3 / Math.max(.3, slow); fit(pts(F.over.ko ? F.over.loser : F.over.winner), C.az, .16, [-.62, .62, -.8, .66], 11); sp = 3; } else { let n = pts(a, b); if (F.drop) { PT[n++].set(F.drop.x, 0, F.drop.z); PT[n++].set(F.drop.x, 2.2, F.drop.z); } fit(n, C.az, .17, [-.61, .6, -.58, .66], 14); } }
  if (C.snap) { C.snap = false; C.p.copy(C.tp); C.l.copy(C.tl); C.fov = C.tf; arena.cu.cut.value = C.cut; }
  const k = 1 - Math.exp(-dt * sp); arena.cu.cut.value += (C.cut - arena.cu.cut.value) * k; C.p.lerp(C.tp, k); C.l.lerp(C.tl, k); C.fov = lerp(C.fov, C.tf, k); shake *= Math.exp(-dt * 7); const q = shake * .2; cam.position.set(C.p.x + (Math.random() - .5) * q, C.p.y + (Math.random() - .5) * q, C.p.z + (Math.random() - .5) * q); cam.lookAt(C.l); cam.rotation.z += (Math.random() - .5) * q * .05; if (Math.abs(cam.fov - C.fov) > .01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
}
const smooth = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/* ---------- input: thumb stick anywhere on the left, buttons on the right ---------- */
const sb = $('stick'), kn = $('knob'); const R0 = 40;
function stickMove(x, y) { let dx = x - stick.ox, dy = y - stick.oy; const d = Math.hypot(dx, dy); if (d > R0 * 1.5) { stick.ox += dx * (1 - R0 * 1.5 / d); stick.oy += dy * (1 - R0 * 1.5 / d); dx = x - stick.ox; dy = y - stick.oy; stick.ox = Math.max(52, stick.ox); stick.oy = Math.min(innerHeight - 52, stick.oy); sb.style.left = stick.ox + 'px'; sb.style.top = stick.oy + 'px'; } const m = Math.min(1, Math.hypot(dx, dy) / R0), a = Math.atan2(dy, dx); stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m; kn.style.transform = `translate(${stick.x * R0 * .8}px,${stick.y * R0 * .8}px)`; }
$('pad').addEventListener('pointerdown', e => { if (stick.id !== null || mode !== 'fight') return; e.preventDefault(); Sound.start(); stick.id = e.pointerId; $('tip').style.display = 'none'; try { $('pad').setPointerCapture(e.pointerId); } catch (x) {} stick.ox = Math.max(52, e.clientX); stick.oy = Math.min(innerHeight - 52, e.clientY); sb.style.left = stick.ox + 'px'; sb.style.top = stick.oy + 'px'; sb.className = 'on'; stickMove(e.clientX, e.clientY); });
$('pad').addEventListener('pointermove', e => { if (e.pointerId === stick.id) stickMove(e.clientX, e.clientY); });
const stickOff = e => { if (e && e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; kn.style.transform = ''; sb.className = ''; sb.style.left = sb.style.top = ''; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('pad').addEventListener(n, stickOff);
let fireId = null; $('fire').addEventListener('pointerdown', e => { e.preventDefault(); Sound.start(); fireId = e.pointerId; input.fire = true; usedFire = true; try { $('fire').setPointerCapture(e.pointerId); } catch (x) {} }); const fireOff = e => { if (e.pointerId === fireId) { fireId = null; input.fire = false; } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('fire').addEventListener(n, fireOff);
$('ram').addEventListener('pointerdown', e => { e.preventDefault(); input.ram = true; }); $('spec').addEventListener('pointerdown', e => { e.preventDefault(); input.special = true; });
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = 1; if (e.key === 'k') input.ram = true; if (e.key === 'l') input.special = true; if (e.key === 'j') input.fire = true; if (e.key === 'Escape') setPause(!paused); }); addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; if (e.key === 'j') input.fire = false; });
function readInput() { let x = stick.x + (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), y = stick.y + (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0); const c = Math.cos(C.az), s = Math.sin(C.az); input.mx = x * c + y * s; input.mz = -x * s + y * c; }
/* ---------- buttons ---------- */
const press = (id, f) => { $(id).onclick = () => { Sound.start(); Sound.play('click'); f(); }; };
press('play', select); press('back', menu); press('go', () => versus()); press('again', () => versus(rival)); press('change', select); press('home', menu); press('quit', menu); $('vs').onclick = () => { if (mode === 'vs' && ph > .6) startMatch(); };
function setPause(p) { if (mode !== 'fight' || phase === 'over' && p) return; paused = p; $('pause').className = p ? 'on' : ''; document.body.classList.toggle('paused', p); if (p) { stickOff(); input.fire = false; for (const k of ['flame', 'motor', 'motor2', 'saw']) Sound.loop(k, 0); } }
$('pz').onclick = () => setPause(true); $('resume').onclick = () => { Sound.play('click'); setPause(false); };
const snd = () => { for (const b of document.querySelectorAll('.snd')) b.classList.toggle('off', S.mute); Sound.mute(S.mute); }; for (const b of document.querySelectorAll('.snd')) b.onclick = () => { S.mute = !S.mute; Sound.start(); snd(); save(); };
window.onBack = () => { if (mode === 'fight') { if (paused) setPause(false); else if (phase !== 'over') setPause(true); return true; } if (mode === 'load') return true; if (mode !== 'menu') { menu(); return true; } save(); return false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) { setPause(true); Sound.sleep(true); save(); } else Sound.sleep(false); });
window.applyInsets = () => { const a = window.AndroidInsets, st = document.documentElement.style; for (const k of ['top', 'bottom', 'left', 'right']) st.setProperty('--' + k[0], (a && a[k] ? a[k]() : 0) + 'px'); if (arena) resize(); }; addEventListener('resize', () => { if (arena) resize(); });
$('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); save(); setTimeout(() => location.reload(), 400); });
/* ---------- loop ---------- */
let prev = 0, slowN = 0, avg = 16, beat = 16.67;
function tick(raw) {
  t += raw; arena.dark += ((arena.darkTo || 0) - arena.dark) * Math.min(1, raw * 2.5); cheerT -= raw; if (cheerT < 0) { cheerT = 5 + Math.random() * 7; if (mode === 'fight' && phase === 'fight') roar(.45, Math.random() < .7 ? 'cheer' : 'ooh', .35, 2); }
  if (mode === 'fight' && phase === 'fight') { const b = (t * 1.9) % 4; chant = Math.floor(b * 2); if (chant !== chantP && [0, 2, 4, 5, 6].includes(chant) && (Math.floor(t * 1.9 / 4) % 5) > 2) Sound.play('clap', .35, 1, .1); chantP = chant; }
  Sound.loop('crowd', mode !== 'fight' ? .3 : .42 + arena.cu.hype.value * .3);
  if (mode === 'fight') {
    ph += raw; if (phase === 'intro' && ph > 2.1) { phase = 'fight'; ph = 0; msg('FIGHT!'); Sound.play('bell', .9); roar(.9, 'cheer', .7, .3); } if (phase === 'fight' && ph > .9 && ph - raw <= .9) msg('');
    if (phase === 'over') { slow = ph < 1.3 ? .22 + (ph / 1.3) * .15 : lerp(slow, 1, raw * 3); if (ph > 1.7 && ph - raw <= 1.7) msg(F.over.win ? 'YOU WIN' : 'YOU LOSE', 'ROUND ' + (round + 1)); if (ph > 4.4) { next(); return; } }
    stopT -= raw; const dt = stopT > 0 ? 0 : raw * slow; readInput(); const N = phase === 'intro' || dt <= 0 ? 0 : Math.max(1, Math.ceil(dt * 60 - .1)), H = dt / N; // the fight moves exactly as far as the screen does
    for (let q = 0; q < N && F; q++) { const i = auto ? auto(F) : input; F.step(H, i); if (input.ram || input.special) { usedRam = true; input.ram = input.special = false; } events(); }
    if (F && phase === 'fight' && F.t > 6 && usedFire && !S.seen) { S.seen = true; save(); }
    view[F.me.type].sync(F.me, Math.max(dt, .0001), t); view[F.foe.type].sync(F.foe, Math.max(dt, .0001), t); blob(0, F.me); blob(1, F.foe); scene.updateMatrixWorld(); effects(dt); fx.step(dt, t); hud();
  } else { ph += raw; if (mode === 'vs' && ph > 2.9) { startMatch(); return; } cast.forEach((b, i) => { idle(b, raw, i); view[b.type].sync(b, raw, t); blob(i, b); }); scene.updateMatrixWorld(); let fl = 0; for (const b of cast) { if (b.type === 'frost' && Math.random() < raw * 14) frost(view.frost); if (b.type === 'blaze' && b.flame) { fl = 1; view.blaze.muzzle(P); fx.flame(P, Math.cos(b.h), -Math.sin(b.h), raw, false); } }
    if (mode === 'end') { const b = end.b; if (Math.random() < raw * 18) fx.blaze(b.x, 1.6, b.z, 1.2, .8); if (Math.random() < raw * 5) fx.steam(b.x, 2, b.z, .06, .4, 1.2); } Sound.loop('flame', fl * .5); for (const k of ['motor', 'motor2', 'saw']) Sound.loop(k, 0); fx.step(raw, t); }
  timers(raw); showDrop();
  director(raw); arena.step(raw, t, F); for (const p of pop) if (p.l > 0) { p.l -= raw * 1.25; p.p.y += raw * 1.6; Q.copy(p.p).project(cam); p.e.style.transform = `translate(-50%,-50%) translate(${(Q.x * .5 + .5) * innerWidth}px,${(-Q.y * .5 + .5) * innerHeight}px) scale(${1 + Math.max(0, p.l - .8) * 2.4})`; p.e.style.opacity = Math.max(0, Math.min(1, p.l * 2)); }
}
// robots show off their weapon in the menus
function idle(b, raw, i) {
  if (b.y > 0) { b.vy = (b.vy || 0) - 26 * raw; b.y += b.vy * raw; if (b.y <= 0) { b.y = 0; shake = .5; fx.ring(b.x, b.z, 4, 0xbbbbbb); fx.sparks(b.x, .2, b.z, 24, 8); } return; }
  if (mode === 'pick' || end && b === end.a) b.h += raw * .45; if (end && b === end.b) return; if (mode === 'vs' && ph < .7 + i * .8) return;
  const c = (t - (b.born || 0) + i * 1.6) % 3.4, on = c < .95 && t - (b.born || 0) > .7, first = on && !b.on; b.on = on; b.cd = Math.max(0, b.cd - raw); b.flame = false;
  if (b.type === 'blaze' || b.type === 'ripper') b.flame = on; else if (b.type === 'frost') { b.swing = on ? c : -1; if (on && c > .35 && !b.hit) { b.hit = 1; const x = b.x + Math.cos(b.h) * 3.8, z = b.z - Math.sin(b.h) * 3.8; fx.shatter(x, .4, z, .7); fx.ring(x, z, 3, 0x7fd0ff); Sound.play('slam', .5); shake = .25; } if (!on) b.hit = 0; }
  else if (b.type === 'volt') { b.flame = on; if (on && Math.random() < raw * 16) { const a = Math.random() * 6.3; view.volt.local(-.95, 3.3, Math.random() < .5 ? .46 : -.46, P); Q.set(b.x + Math.cos(a) * 3, .1, b.z + Math.sin(a) * 3); fx.zap(P, Q, .9); fx.flash.color.set(0x6fc4ff); fx.flash.intensity = 45; fx.flash.position.copy(P); Sound.play('zap', .3, 1.2, .18); } }
  else if (first) { b.cd = .72; view.titan.muzzle(P); for (let n = 0; n < 9; n++) fx.blaze(P.x, P.y - .2, P.z, 1.6, .3); fx.sparks(P.x, P.y, P.z, 16, 9); fx.pop(P.x, P.y, P.z, 75); fx.steam(P.x, P.y, P.z, .3, .3, .9); shake = .3; Sound.play('shot', .5); }
}
let chant = 0, chantP = 0, hold = false;
function draw() { pxScale(); fx.eye.copy(cam.position); if (tier === 0) comp.render(); else gl.render(scene, cam); }
let last = 0, count = 0, wantTier = 0, steps = 0, stats2 = { long: 0, n: 0 };
function frame(now) {
  requestAnimationFrame(frame); const d = now - last; last = now; if (d > 5 && d < beat * 1.4) beat += (d - beat) * .05; const every = Math.max(1, Math.round(16.67 / beat)) * (half ? 2 : 1); if (++count < every) return; count = 0; // screens faster than 60 only make a phone hot
  // time moves by whole screen refreshes, so motion stays even
  const ms = now - prev, one = Math.max(1, Math.round(ms / beat)), raw = Math.min(.05, ms < 200 && Math.abs(ms - one * beat) < 4 ? one * beat / 1000 : ms / 1000 || .016); prev = now; stats2.n++; if (ms > beat * every * 1.6) stats2.long++;
  if (paused || hold) { if (paused && count === 0 && (stats2.n & 7)) return; draw(); return; } tick(raw); draw();
  if (ms < 200) avg += (ms - avg) * .04; if (window.QUALITY === undefined && !document.hidden) guard(ms);
}
// still too slow in a real fight: first fewer pixels, then a lighter tier for the next round, at last an even 30
function guard(ms) {
  slowN = avg > (half ? 38 : 19.5) ? slowN + ms : Math.max(0, slowN - ms * .5); if (slowN < 1300) return; slowN = 0; avg = half ? 33 : 17; steps++;
  if (scale > .72) { scale *= .85; resize(); } else if (wantTier < 3) { wantTier++; if (mode !== 'fight') setTier(wantTier); } else half = true;
}
/* ---------- loading: build everything, then measure this phone ---------- */
const rest = () => new Promise(r => { let done = 0; const f = () => done++ || r(); requestAnimationFrame(() => setTimeout(f)); setTimeout(f, 120); }), bar = (k, txt) => { $('bar').style.transform = 'scaleX(' + k + ')'; if (txt) $('ltx').textContent = txt; };
// draws every robot and effect once, so nothing has to be prepared in the middle of a fight
function warm() {
  fx.stamp(fx.tyre, 0, 0, 0, 1, 1); fx.stamp(fx.burn, 0, 0, 0, 1, 1); fx.chips(0, 1, 0, 2, 0xffffff); fx.ring(0, 0, 2); fx.zap(P.set(0, 1, 0), Q.set(2, 1, 0)); fx.sparks(0, 1, 0, 4); fx.steam(0, 1, 0); fx.blaze(0, 1, 0, 1); const cull = []; scene.traverse(o => { if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
  for (const k in view) { view[k].show(true, tier < 2); view[k].sync(still(k, 0, 0, 0), .016, 0); } fx.step(.001, 0); fx.shells([{ x: 0, z: 0, t: .1, drop: true }], 0); fx.block.visible = true; for (const k in drop.box) drop.box[k].visible = true; for (const v of arena.saws) v.sp.visible = true; cam.position.set(0, 4, 15); cam.lookAt(0, 1, 0); draw(); for (const o of cull) o.frustumCulled = true; fx.clear(); for (const k in drop.box) drop.box[k].visible = false; showBots();
}
const dot = new Uint8Array(4), wait1 = () => { const g = gl.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, dot); };
function speed() { // milliseconds for one heavy frame: two robots, fire, smoke, close camera
  showBots('blaze', 'titan'); view.blaze.sync(still('blaze', -2.5, 0, 0), .016, 0); view.titan.sync(still('titan', 3, 0, 3), .016, 0); cam.position.set(0, 3.4, 13); cam.lookAt(0, 1.4, 0); for (let i = 0; i < 16; i++) { fx.flame(P.set(0, 2, 0), 1, 0, .016, true); fx.steam(1, 2, 0); fx.step(.016, i); } const l = []; for (let i = 0; i < 7; i++) { const a = performance.now(); fx.step(.004, i); draw(); wait1(); if (i > 1) l.push(performance.now() - a); } fx.clear(); return l.sort((a, b) => a - b)[2];
}
function photos() { // the pictures on the selection screen
  const s2 = new THREE.Scene(), c2 = new THREE.PerspectiveCamera(27, 1.5, .1, 60), k = new THREE.DirectionalLight(0xffffff, 3.4), f2 = new THREE.DirectionalLight(0x9db8ff, 1.6); s2.environment = scene.environment; k.position.set(5, 9, 7); f2.position.set(-6, 3, 4); s2.add(k, f2, new THREE.HemisphereLight(0xffffff, 0x445066, 1.3)); gl.setPixelRatio(1); gl.setSize(288, 192, false);
  for (const id of IDS) { const v = view[id]; v.show(true); s2.background = new THREE.Color(INFO[id].dark).multiplyScalar(.28); v.sync(still(id, 0, 0, -.62), .016, 0); s2.add(v.group); const y = id === 'frost' ? 2.6 : 1.45; c2.position.set(0, y + 1.6, id === 'frost' ? 17 : 13); c2.lookAt(.25, y, 0); gl.render(s2, c2); const c = document.createElement('canvas'); c.width = 288; c.height = 192; c.getContext('2d').drawImage(gl.domElement, 0, 0); const b = document.createElement('button'); b.dataset.k = id; b.style.setProperty('--c', INFO[id].col); b.append(c, Object.assign(document.createElement('span'), { textContent: BOTS[id].name })); b.onclick = () => choose(id); $('tiles').append(b); scene.add(v.group); v.show(false); }
}
async function load() {
  bar(.05); await rest(); scene.environment = environment(gl); bar(.15, 'BUILDING THE CAGE'); await rest(); arena = new Arena(scene); bar(.38); await rest(); fx = new FX(scene);
  const bt = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 64, height: 64 })), g = bt.image.getContext('2d'), f = g.createRadialGradient(32, 32, 6, 32, 32, 32); f.addColorStop(0, 'rgba(0,0,0,.75)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false })); m.renderOrder = 2; m.visible = false; blobs.push(m); scene.add(m); }
  for (let i = 0; i < IDS.length; i++) { bar(.42 + i * .07, 'BUILDING ' + BOTS[IDS[i]].name); await rest(); const v = view[IDS[i]] = new BotView(IDS[i]); scene.add(v.group, v.mirror); }
  bar(.78, 'TURNING ON THE LIGHTS'); await rest(); photos(); Sound.start();
  let n = 0; for (; n < 4; n++) { setTier(n); bar(.84 + n * .04); await rest(); warm(); await rest(); const ms = speed(); T.speed.push(Math.round(ms * 10) / 10); if (ms < [10.5, 11, 12][n]) break; } wantTier = tier; if (n > 3) scale = .85;
  bar(1); await rest(); snd(); applyInsets(); menu(); last = prev = performance.now(); requestAnimationFrame(frame);
}
window.T = { speed: [], cover: () => { if (!F) return null; const n = pts(F.me, F.foe); let o = [9, -9, 9, -9]; for (let i = 0; i < n; i++) { Q.copy(PT[i]).project(cam); o = [Math.min(o[0], Q.x), Math.max(o[1], Q.x), Math.min(o[2], Q.y), Math.max(o[3], Q.y)]; } return o; }, get F() { return F; }, get s() { return { mode, phase, round, score: score.slice(), pick, rival, paused, tier, wantTier, scale, half, steps, avg: Math.round(avg * 10) / 10, seen: S.seen, wins: S.wins, mute: S.mute, sound: Sound.ready + '/' + Sound.state }; }, choose, select, menu, versus, go: (a, b) => { mode = 'pick'; pick = null; choose(a, true); versus(b); startMatch(); }, startMatch, hold: h => { hold = h; }, setTier: n => { window.QUALITY = 1; scale = 1; half = false; wantTier = n; setTier(n); }, setLevel: (n, px) => { window.QUALITY = 1; if (px) { scale = px; resize(); } else T.setTier(n); }, auto: f => { auto = f; }, view, fx, get arena() { return arena; }, cam: C, info: () => ({ ...gl.info.render, ...gl.info.memory }), setRound: n => { round = n; score = score.slice(0, n); while (score.length < n) score.push(true); startRound(); }, skip: () => { ph = 9; }, hurt: (w, n) => F.hurt(F[w], n, 'hammer', F[w].x, F[w].z, w === 'me' ? F.foe : F.me) };
load();
