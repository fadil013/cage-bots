// The five robots. Local axes: +x forward, y up, wheels on the ground at y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { P, PARTS, botMaterial, artOf, iceMat } from './mats.js';
import { SWING } from './sim.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
// small parts stay simple: nobody sees a round edge of 2 mm, but every phone has to draw it
const box = (x, y, z, r = .05) => Math.min(x, y, z) < .16 ? new THREE.BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, 1, Math.min(r, x / 2.1, y / 2.1, z / 2.1));
const cyl = (r, l, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, l, Math.min(n, r > .3 ? 20 : r > .12 ? 12 : 7)), tor = (r, t, n = 18) => new THREE.TorusGeometry(r, t, 6, n), dome = r => new THREE.SphereGeometry(r, 16, 5, 0, PI * 2, 0, PI / 2).scale(1, .5, 1);
const tube = (pts, r, n = 28) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', .4), Math.ceil(n * .6), r, 6);
const slab = (pts, d) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: d - .06, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }).translate(0, 0, -d / 2 + .03);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
// joins shapes into one mesh; colour and shine are stored in the shape, so a whole group costs one draw call
const ICE = { ice: 1 };
class Kit {
  constructor(group) { this.g = group; this.list = []; this.ice = []; }
  put(mat, geo, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const g = geo.clone(), n = g.attributes.position.count; for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups();
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i)); g.applyMatrix4(m4.compose(V(...p), q.setFromEuler(e.set(...r)), V(s, s, s)));
    if (mat === ICE) { this.ice.push(g); return this; } const c = new Float32Array(n * 3), d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c.set(mat.c, i * 3); d[i * 4] = mat.r; d[i * 4 + 1] = mat.m; d[i * 4 + 2] = mat.e; d[i * 4 + 3] = mat.d; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('mr', new THREE.BufferAttribute(d, 4));
    if (mat.half) { const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setY(i, u.getY(i) * .5); } this.list.push(g); return this;
  }
  both(mat, geo, p, r = [0, 0, 0]) { return this.put(mat, geo, p, r).put(mat, geo, [p[0], p[1], -p[2]], [-r[0], -r[1], r[2]]); }
  geo() { return mergeGeometries(this.list); }
  done(M) { const add = (l, m, sh) => { if (!l.length) return; const me = new THREE.Mesh(mergeGeometries(l), m); me.castShadow = sh; me.receiveShadow = sh; this.g.add(me); }; add(this.list, M.mat, true); add(this.ice, M.iceM, false); return this.g; }
}
function wheel(M, r, w, rim, spokes) { // one shape, drawn for all wheels at once
  const k = new Kit(), X = [PI / 2, 0, 0], v2 = a => new THREE.Vector2(...a);
  k.put(M.rubber, new THREE.LatheGeometry([[r * .6, -w / 2], [r * .93, -w / 2], [r, -w * .3], [r, w * .3], [r * .93, w / 2], [r * .6, w / 2]].map(v2), 22), [0, 0, 0], X);
  for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; for (const s of [-1, 1]) k.put(M.rubber, new THREE.BoxGeometry(.1, .05, w * .44), [Math.cos(a + s * .08) * r, Math.sin(a + s * .08) * r, s * w * .25], [0, s * .35, a + PI / 2]); } // tread blocks
  for (const s of [-1, 1]) {
    k.put(rim, tor(r * .6, r * .055), [0, 0, s * w * .46]).put(M.black, cyl(r * .58, .03, 20), [0, 0, s * w * .24], X);
    for (let i = 0; i < spokes; i++) { const a = i / spokes * PI * 2; k.put(rim, new THREE.BoxGeometry(r * .42, r * .13, .08), [Math.cos(a) * r * .34, Math.sin(a) * r * .34, s * w * .33], [0, 0, a]); }
    k.put(rim, cyl(r * .2, .1, 12), [0, 0, s * w * .36], X).put(M.steel, cyl(r * .1, .13, 6), [0, 0, s * w * .38], X);
  }
  return k.geo();
}
// front plow made of three facets; u runs across, v from top to bottom
function plow(top, bot) { // each: [x, y, z] for z >= 0, inner then outer
  const P = [], U = [], maxZ = bot[1][2], quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); U.push(v[2] / (2 * maxZ) + .5, 1 - .5 * (top[0][1] - v[1]) / (top[0][1] - bot[0][1])); } }, mir = v => [v[0], v[1], -v[2]];
  quad(mir(top[0]), mir(bot[0]), bot[0], top[0]); quad(top[0], bot[0], bot[1], top[1]); quad(mir(top[1]), mir(bot[1]), mir(bot[0]), mir(top[0]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
function blaze(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(4.5, .5, 1.62, .1), [-.25, .82, 0]).put(M.black, box(3.6, .34, 1.35, .08), [-.35, 1.2, 0]).put(M.steel, box(4.3, .07, 1.72, .02), [-.3, .6, 0]);
  for (const x of [1.5, .02, -1.46]) { k.put(M.steel, cyl(.12, 3, 10), [x, .68, 0], [PI / 2, 0, 0]); for (const z of [1.32, -1.32]) wheels.push([x, .7, z, .7]); }
  // armour over the wheels
  for (const s of [1, -1]) { const g = new THREE.Group(), f = new Kit(g); for (const [x, y, r] of [[1.62, 1.44, -.26], [.05, 1.53, 0], [-1.52, 1.44, .26]]) f.put(M.black, box(1.52, .07, .66, .02), [x, y, s * 1.24], [0, 0, r]).put(M.red, box(1.5, .11, .07, .02), [x, y + .02, s * 1.56], [0, 0, r]); for (const x of [2.1, 1.2, .5, -.4, -1.1, -1.95]) f.put(M.steel, cyl(.045, .05, 6), [x, 1.56 - Math.max(0, Math.abs(x) - .8) * .17, s * 1.3]); f.done(M); body.add(g); breaks.push(g); }
  // fuel tanks
  for (const s of [1, -1]) { const g = new THREE.Group(), t = new Kit(g), y = 1.98, z = s * .62; t.put(M.tank, cyl(.42, 1.62, 32), [-.05, y, z], [0, s > 0 ? 0 : PI, PI / 2]); for (const d of [-1, 1]) t.put(M.red, dome(.42), [-.05 + d * .81, y, z], [0, 0, -d * PI / 2]).put(M.black, tor(.43, .035), [-.05 + d * .6, y, z], [0, PI / 2, 0]).put(M.steel, cyl(.09, .16, 10), [-.05 + d * 1.05, y, z], X); t.done(M); body.add(g); if (s < 0) breaks.push(g); }
  // motors and engine at the back
  for (const z of [.5, -.5]) { k.put(M.black, cyl(.36, 1.05, 24), [-1.62, 1.72, z], X); for (let i = 0; i < 7; i++) k.put(M.black, tor(.37, .025), [-2.02 + i * .13, 1.72, z], [0, PI / 2, 0]); k.put(M.steel, cyl(.28, .1, 20), [-2.18, 1.72, z], X).put(M.copper, cyl(.1, .1, 12), [-2.25, 1.72, z], X); }
  k.put(M.steel, box(.6, .5, .5, .06), [-1.15, 2.1, 0]).put(M.black, box(1.9, .5, .62, .08), [.05, 1.75, 0]);
  for (const z of [.2, -.2, .45, -.45]) k.put(Math.abs(z) < .3 ? M.hose : M.cable, tube([[-2.2, 1.5, z * 1.4], [-2.45, 2.0, z * 1.3], [-1.95, 2.52, z], [-1.2, 2.42, z * .8], [-.8, 2.2, z * .5]], .05));
  // roll cage
  for (const s of [1, -1]) k.put(M.black, tube([[-2.35, 1.3, s * 1.02], [-2.3, 2.1, s * 1.0], [-1.95, 2.55, s * .95], [-.6, 2.62, s * .92], [.75, 2.55, s * .9], [1.3, 1.95, s * .92], [1.5, 1.4, s * .95]], .055, 46)).put(M.red, tube([[-1.75, 2.57, s * .943], [-.6, 2.63, s * .92], [.45, 2.585, s * .905]], .064, 20)).put(M.steel, cyl(.075, .09, 12), [-1.75, 2.57, s * .943], [0, 0, PI / 2]).put(M.steel, cyl(.075, .09, 12), [.45, 2.585, s * .905], [0, 0, PI / 2]);
  for (const x of [-1.9, -.5, .8]) k.put(M.black, cyl(.045, 1.86, 10), [x, 2.58, 0], [PI / 2, 0, 0]);
  k.put(M.steel, box(.1, .12, 2.5, .03), [-2.62, 1.02, 0]).put(M.steel, box(.1, .12, 2.5, .03), [-2.62, .62, 0]); for (let i = -4; i <= 4; i++) k.put(M.steel, box(.07, .5, .06, .02), [-2.62, .82, i * .28]); k.both(M.ledR, box(.05, .1, .34, .02), [-2.69, 1.02, .8]);
  // twin flame guns
  const gun = new THREE.Group(), n = new Kit(gun); gun.position.set(1.0, 2.32, 0);
  n.put(M.black, box(1.1, .5, .8, .08), [-.05, 0, 0]).put(M.steel, box(.7, .08, .66, .02), [-.05, .28, 0]).put(M.red, box(.24, .54, .84, .04), [.38, 0, 0]); for (let i = 0; i < 5; i++) n.put(M.steel, box(.05, .53, .83, .01), [-.5 + i * .14, 0, 0]);
  for (const z of [.2, -.2]) n.put(M.black, cyl(.15, 1.1, 18), [1.0, .02, z], X).put(M.red, cyl(.165, .34, 18), [1.15, .02, z], X).put(M.steel, cyl(.13, .5, 18, .15), [1.65, .02, z], X).put(M.black, cyl(.1, .06, 14), [1.89, .02, z], X).put(M.copper, tor(.14, .025), [1.86, .02, z], [0, PI / 2, 0]).put(M.steel, tube([[.5, -.2, z], [1.0, -.3, z], [1.5, -.16, z]], .03, 12));
  k.put(M.black, cyl(.3, .4, 20), [.9, 2.0, 0]); n.done(M); body.add(gun);
  // sunburst plow
  const pg = new THREE.Group(), p = new Kit(pg); p.put(M.art, plow([[1.95, 1.36, .62], [1.72, 1.36, 1.14]], [[3.02, .1, .82], [2.42, .1, 1.62]])).put(M.steel, box(.12, .1, 1.7, .03), [3.0, .1, 0]).both(M.steel, box(1.0, .1, .1, .03), [2.72, .1, 1.22], [0, .93, 0]).put(M.black, box(.7, .16, .5, .04), [1.75, .7, 0]).both(M.black, box(.6, .14, .14, .04), [1.7, .7, .7]).both(M.steel, cyl(.05, .06, 6), [2.05, 1.26, .45], [0, 0, -.7]).both(M.steel, cyl(.05, .06, 6), [2.82, .36, .55], [0, 0, -.7]); p.done(M); body.add(pg);
  k.both(M.lamp, cyl(.09, .05, 14), [1.62, 1.72, .5], X).both(M.black, cyl(.13, .12, 14), [1.57, 1.72, .5], X);
  k.done(M); return { root, body, wheels, wheel: wheel(M, .7, .62, M.rimR, 8), weapon: gun, breaks, muzzle: V(2.95, 2.34, 0), core: V(-.9, 2.1, 0), top: 2.7 };
}
function frost(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(4.6, .46, 1.5, .1), [-.1, .86, 0]).put(M.black, box(2.9, .4, 1.3, .08), [-.35, 1.22, 0]).put(M.steel, box(4.4, .07, 1.6, .02), [-.1, .62, 0]);
  for (const x of [1.42, -1.5]) { k.put(M.steel, cyl(.13, 3, 10), [x, .78, 0], [PI / 2, 0, 0]); for (const z of [1.36, -1.36]) wheels.push([x, .8, z, .8]); }
  for (const s of [1, -1]) { // blue armour with a glowing strip
    const g = new THREE.Group(), f = new Kit(g); for (const [x, r] of [[1.4, -.12], [-1.5, .12]]) f.put(M.blue, box(1.5, .09, .72, .03), [x, 1.68, s * 1.2], [0, 0, r]).put(M.black, box(1.52, .16, .06, .02), [x, 1.66, s * 1.57], [0, 0, r]); f.put(M.blue, box(1.1, .5, .1, .03), [-.05, .95, s * 1.16]).put(M.led, box(.6, .05, .03, .01), [-.05, 1.08, s * 1.225]); f.done(M); body.add(g); breaks.push(g);
    const t = new THREE.Group(), n = new Kit(t), z = s * 1.02, y = 1.62; n.put(M.tank, cyl(.38, 1.5, 32), [-.1, y, z], [0, s > 0 ? 0 : PI, PI / 2]); for (const d of [-1, 1]) n.put(M.white, dome(.38), [-.1 + d * .75, y, z], [0, 0, -d * PI / 2]).put(M.steel, tor(.39, .03), [-.1 + d * .58, y, z], [0, PI / 2, 0]).put(M.steel, cyl(.08, .16, 10), [-.1 + d * .98, y, z], X); n.done(M); body.add(t); if (s < 0) breaks.push(t);
  }
  // power unit at the back
  k.put(M.black, box(1.1, .6, 1.2, .1), [-1.75, 1.7, 0]).put(M.steel, box(.8, .1, .9, .03), [-1.75, 2.03, 0]); for (let i = 0; i < 6; i++) k.put(M.black, box(.06, .16, .86, .02), [-2.05 + i * .13, 2.1, 0]); k.both(M.copper, cyl(.13, .9, 14), [-1.2, 1.95, .5], X);
  for (const z of [.3, -.3, .5]) k.put(M.cable, tube([[-1.6, 2.0, z], [-1.2, 2.5, z * 1.2], [-.6, 2.35, z * 1.1], [-.15, 1.75, z]], .045)); k.put(M.blue, tube([[-2.3, 1.2, .7], [-2.45, 1.9, .6], [-2.2, 2.2, 0], [-2.45, 1.9, -.6], [-2.3, 1.2, -.7]], .06));
  k.put(M.steel, box(.12, .5, 2.2, .04), [-2.5, .9, 0]).both(M.led, box(.04, .1, .4, .02), [-2.58, 1.02, .75]);
  // arm mount
  for (const z of [.52, -.52]) { const sh = new THREE.Shape([[-.85, 0], [.85, 0], [.28, 1.0], [-.28, 1.0]].map(a => new THREE.Vector2(...a))); k.put(M.steel, new THREE.ExtrudeGeometry(sh, { depth: .1, bevelSize: .025, bevelThickness: .025, bevelSegments: 1 }), [.25, 1.12, z - .05]).put(M.black, cyl(.34, .1, 26), [.25, 2.0, z + Math.sign(z) * .08], [PI / 2, 0, 0]).put(M.steel, cyl(.2, .16, 6), [.25, 2.0, z + Math.sign(z) * .1], [PI / 2, 0, 0]); }
  // hammer: arm points along local +x, the head strikes with its local -y side
  const arm = new THREE.Group(), a = new Kit(arm), L = 3.55; arm.position.set(.25, 2.0, 0);
  a.put(M.steel, cyl(.36, .84, 26), [0, 0, 0], [PI / 2, 0, 0]); for (const z of [.27, -.27]) { const sh = new THREE.Shape([[-.3, -.3], [.4, -.36], [L - .25, -.17], [L - .25, .17], [.4, .36], [-.3, .3]].map(p => new THREE.Vector2(...p))); a.put(M.black, new THREE.ExtrudeGeometry(sh, { depth: .07, bevelSize: .02, bevelThickness: .02, bevelSegments: 1 }), [0, 0, z - .035]); const s2 = new THREE.Shape([[.55, -.27], [L - .55, -.12], [L - .55, .12], [.55, .27]].map(p => new THREE.Vector2(...p))); a.put(M.blue, new THREE.ExtrudeGeometry(s2, { depth: .05, bevelSize: .015, bevelThickness: .015, bevelSegments: 1 }), [0, 0, z + Math.sign(z) * .06 - .025]); a.put(M.steel, box(L - .9, .045, .09, .01), [L / 2, .27, z], [0, 0, -.056]).put(M.copper, box(L - .9, .045, .09, .01), [L / 2, -.27, z], [0, 0, .056]); a.put(M.black, box(1.9, .1, .03, .01), [1.75, 0, z + Math.sign(z) * .1]).put(M.led, box(1.3, .035, .02, .01), [1.75, 0, z + Math.sign(z) * .12]); }
  a.put(M.steel, box(L - .5, .16, .4, .03), [L / 2, 0, 0]).put(M.black, cyl(.13, 1.5, 16), [1.0, .42, 0], [0, 0, PI / 2 - .06]).put(M.steel, cyl(.07, 1.5, 14), [2.2, .34, 0], [0, 0, PI / 2 - .06]).put(M.copper, tube([[.2, .35, .16], [1.3, .55, .2], [2.6, .3, .16]], .035)).put(M.cable, tube([[.1, .3, -.16], [1.2, .62, -.2], [2.7, .3, -.16]], .035)); for (const x of [.9, 1.7, 2.5]) a.put(M.steel, cyl(.06, .72, 6), [x, .1, 0], [PI / 2, 0, 0]);
  const half = d => { const g = new THREE.CylinderGeometry(.62, .72, .82, 4, 1).rotateY(PI / 4); g.scale(1, 1, .88); return d < 0 ? g : g.rotateZ(PI); };
  a.put(M.black, box(.98, .62, .98, .07), [L, 0, 0]); for (const d of [-1, 1]) a.put(M.hammer, new RoundedBoxGeometry(1.06, .74, 1.02, 2, .13), [L, d * .62, 0]).put(M.hammer, box(.9, .16, .86, .05), [L, d * 1.02, 0]); a.put(M.steel, cyl(.12, 1.1, 6), [L, 0, 0], [PI / 2, 0, 0]);
  // ice grown over the hammer: crystals on both faces, icicles and frost
  let sd = 3; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, cry = (h, r) => new THREE.CylinderGeometry(0, r, h, 5, 1).translate(0, h / 2, 0);
  for (const d of [-1, 1]) { a.put(ICE, new THREE.DodecahedronGeometry(.62, 0).scale(1.02, .42, .98), [L, d * 1.02, 0]); for (let i = 0; i < 15; i++) { const an = i * 2.4, q = Math.sqrt(i / 15) * .5, x = Math.cos(an) * q, z = Math.sin(an) * q; a.put(ICE, cry(.22 + rn() * .34 * (1.2 - q), .08 + rn() * .08), [L + x, d * 1.02, z], [z * 1.5, 0, (d > 0 ? 0 : PI) - x * 1.5 * d]); }
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; a.put(ICE, cry(.16 + rn() * .26, .05 + rn() * .06), [L - .45 + rn() * .9, d * (.45 + rn() * .5), s * .5], [s * PI / 2, 0, (rn() - .5) * .8]); } }
  for (let i = 0; i < 9; i++) a.put(ICE, cry(.14 + rn() * .3, .04 + rn() * .04), [L + .5, -.8 + rn() * 1.6, -.4 + rn() * .8], [0, 0, -PI / 2 + (rn() - .5) * .7]);
  for (let i = 0; i < 10; i++) a.put(ICE, cry(.12 + rn() * .22, .035 + rn() * .03), [1.2 + rn() * 1.9, -.2, (rn() - .5) * .6], [0, 0, PI + (rn() - .5) * .5]);
  a.done(M); body.add(arm);
  // plow with light bars
  const pg = new THREE.Group(), p = new Kit(pg); p.put(M.art, plow([[1.85, 1.42, .66], [1.66, 1.42, 1.1]], [[3.05, .1, .86], [2.5, .1, 1.66]])).put(M.steel, box(.12, .1, 1.76, .03), [3.03, .1, 0]).both(M.steel, box(.98, .1, .1, .03), [2.78, .1, 1.26], [0, .97, 0]).put(M.black, box(.7, .16, .5, .04), [1.75, .7, 0]).both(M.black, box(.6, .14, .14, .04), [1.7, .7, .7]);
  const mix = (a, b, t) => V(...a).lerp(V(...b), t), T0 = [1.85, 1.42, .66], T1 = [1.66, 1.42, 1.1], B0 = [3.05, .1, .86], B1 = [2.5, .1, 1.66];
  for (const s of [1, -1]) for (const t of [.2, .34, .62, .78]) { // light bars lying flat on the side facets
    const i = mix(T0, B0, t), o = mix(T1, B1, t), dir = o.clone().sub(i), down = V(...B0).sub(V(...T0)), n = down.clone().cross(dir).normalize(); if (n.x < 0) n.negate(); const c = i.clone().lerp(o, .5).addScaledVector(n, .02), d = dir.clone().normalize(); d.z *= s; n.z *= s; c.z *= s; const up = d.clone().cross(n), rot = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, n, up)); p.put(M.led, box(dir.length() * .6, .03, .05, .01), [c.x, c.y, c.z], [rot.x, rot.y, rot.z]); }
  p.done(M); body.add(pg);
  k.done(M); return { root, body, wheels, wheel: wheel(M, .8, .72, M.rimB, 6), weapon: arm, breaks, muzzle: V(3.8, .6, 0), core: V(-1.2, 2.0, 0), top: 6.3 };
}
// VOLT: a low yellow wedge with two lightning towers
function volt(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(4.5, .4, 1.5, .08), [-.05, .66, 0]).put(M.yel, slab([[1.9, .9], [.7, 1.42], [-.5, 1.72], [-2.1, 1.78], [-2.55, 1.35], [-2.5, .8]], 1.42)).put(M.black, slab([[1.35, 1.2], [.62, 1.52], [-.42, 1.8], [-.42, 1.5]], .9)).put(M.led, box(.7, .04, .7), [.55, 1.56, 0], [0, 0, -.33]);
  for (const x of [1.4, -1.55]) { k.put(M.steel, cyl(.12, 2.9, 10), [x, .74, 0], [PI / 2, 0, 0]); for (const z of [1.38, -1.38]) wheels.push([x, .74, z, .74]); }
  for (const s of [1, -1]) {
    const g = new THREE.Group(), f = new Kit(g); f.put(M.yel, slab([[2.25, 1.35], [1.5, 1.68], [.55, 1.42], [.5, 1.3], [1.5, 1.52], [2.2, 1.24]], .72), [0, 0, s * 1.28]).put(M.yel, slab([[-.7, 1.4], [-1.5, 1.7], [-2.75, 2.15], [-2.6, 1.6], [-2.3, 1.45], [-1.5, 1.54], [-.75, 1.28]], .72), [0, 0, s * 1.28]).put(M.black, box(1.2, .42, .3, .05), [-.05, .92, s * 1.0]).put(M.led, box(.9, .07, .04), [-.05, .98, s * 1.17]); f.done(M); body.add(g); breaks.push(g);
    k.put(M.yel, slab([[-1.4, 1.75], [-2.5, 2.75], [-2.95, 2.75], [-2.5, 1.6]], .1), [0, 0, s * .98], [s * .22, 0, 0]).put(M.black, slab([[-1.75, 1.9], [-2.5, 2.58], [-2.72, 2.58], [-2.4, 1.85]], .13), [0, 0, s * .98], [s * .22, 0, 0]);
    // lightning tower
    const x = -.95, z = s * .46; k.put(M.black, cyl(.34, .24, 16), [x, 1.86, z]).put(M.black, cyl(.17, 1.2, 12), [x, 2.4, z]); for (let i = 0; i < 7; i++) k.put(i % 2 ? M.copper : M.led, tor(.25 - i * .008, .055, 16), [x, 2.02 + i * .13, z], [PI / 2, 0, 0]);
    k.put(M.cable, tube([[x, 2.0, z], [x - .5, 2.4, z * 1.5], [x - 1.0, 1.7, z * 1.6]], .05, 16)).put(M.steel, cyl(.05, 1.0, 8), [1.9, 1.02, s * .3], [0, 0, PI / 2 + .3]).put(M.led, cyl(.08, .16, 8), [2.36, .9, s * .3], [0, 0, PI / 2 + .3]);
  }
  k.put(M.black, box(.5, .4, 1.3, .06), [-2.4, 1.0, 0]).both(M.ledR, box(.05, .1, .4), [-2.67, 1.05, .4]); for (let i = 0; i < 4; i++) k.put(M.steel, box(.05, .1, .8), [-1.55 - i * .16, 1.83, 0]);
  const w = new THREE.Group(), n = new Kit(w); w.position.set(-.95, 3.12, 0); for (const z of [.46, -.46]) n.put(M.chrome, tor(.3, .1, 18), [0, 0, z], [PI / 2, 0, 0]).put(M.led, new THREE.SphereGeometry(.23, 12, 8), [0, .1, z]); n.done(M); body.add(w); breaks.push((() => { const g = new THREE.Group(); new Kit(g).put(M.black, slab([[.3, 1.72], [-.3, 1.95], [-.5, 1.95], [-.45, 1.7]], 1.3)).put(M.yel, box(.3, .06, 1.1), [-.25, 1.97, 0]).done(M); body.add(g); return g; })());
  k.put(M.art, plow([[2.0, 1.02, .7], [1.75, 1.02, 1.05]], [[3.1, .1, .95], [2.45, .1, 1.7]])).put(M.steel, box(.12, .09, 1.9), [3.08, .1, 0]).both(M.steel, box(1.0, .09, .1), [2.79, .1, 1.33], [0, .87, 0]).put(M.black, box(.7, .16, .8, .04), [1.9, .62, 0]);
  k.done(M); return { root, body, wheels, wheel: wheel(M, .74, .5, M.yel, 5), weapon: w, breaks, muzzle: V(-.95, 3.2, 0), core: V(-1.7, 1.9, 0), top: 3.5 };
}
// RIPPER: huge back wheels, a spiked spine and one giant saw blade
function ripper(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(3.5, .5, 1.05, .08), [-.6, .95, 0]).put(M.grn, slab([[1.0, 1.15], [.3, 1.75], [-1.2, 1.95], [-2.4, 1.6], [-2.5, 1.1]], .8)).put(M.steel, box(3.3, .07, 1.15), [-.6, .68, 0]);
  for (const [x, r] of [[-1.45, .98], [1.0, .6]]) { k.put(M.steel, cyl(.13, 2.8, 10), [x, r, 0], [PI / 2, 0, 0]); for (const z of [1.3, -1.3]) wheels.push([x, r, z, r]); }
  for (let i = 0; i < 7; i++) k.put(i % 2 ? M.steel : M.grn, new THREE.ConeGeometry(.13, .62 - Math.abs(i - 3) * .06, 6), [.45 - i * .42, 2.0 - Math.abs(i - 3) * .045, 0], [0, 0, .42]); // spikes
  for (const s of [1, -1]) {
    const g = new THREE.Group(), f = new Kit(g); f.put(M.grn, slab([[-.25, 1.35], [-.7, 2.05], [-2.0, 2.2], [-2.75, 1.7], [-2.6, 1.6], [-1.95, 2.06], [-.78, 1.92], [-.4, 1.3]], .74), [0, 0, s * 1.28]); for (const x of [-1.0, -1.7]) f.put(M.steel, new THREE.ConeGeometry(.1, .4, 6), [x, 2.28, s * 1.28]); f.done(M); body.add(g); breaks.push(g);
    k.put(M.tank, box(1.5, .52, .1), [-.2, 1.2, s * .6]).put(M.steel, slab([[.2, 1.0], [.5, 1.55], [2.75, 1.45], [2.85, 1.05], [1.0, .75]], .14), [0, 0, s * .36]).put(M.grn, slab([[.8, 1.05], [.9, 1.4], [2.4, 1.36], [2.4, 1.14]], .1), [0, 0, s * .46]).put(M.black, cyl(.2, .16, 12), [2.6, 1.25, s * .47], [PI / 2, 0, 0]).put(M.steel, cyl(.1, .22, 6), [2.6, 1.25, s * .5], [PI / 2, 0, 0]);
    k.put(M.chrome, tube([[-.9, 1.5, s * .45], [-1.4, 1.9, s * .66], [-2.2, 2.0, s * .62], [-2.75, 2.45, s * .6]], .1, 18)).put(M.black, cyl(.115, .1, 10), [-2.78, 2.48, s * .6], [0, 0, .85]).put(M.art, new THREE.BoxGeometry(1.1, .06, .62), [1.95, .45, s * 1.02], [0, 0, -.5]).put(M.steel, box(.12, .1, .7), [2.42, .16, s * 1.02]).put(M.black, box(1.2, .14, .16), [1.4, .72, s * .8]);
  }
  k.put(M.black, cyl(.42, .9, 18), [.35, 1.95, 0], [PI / 2, 0, 0]).both(M.steel, cyl(.3, .08, 12), [.35, 1.95, .48], [PI / 2, 0, 0]).put(M.black, box(2.3, .06, .1), [1.5, 1.9, .56], [0, 0, -.3]).put(M.black, box(2.3, .06, .1), [1.45, 1.35, .56], [0, 0, -.28]).both(M.ledG, box(.05, .12, .3), [-2.55, 1.35, .24]).both(M.ledG, box(.22, .1, .05), [.55, 1.62, .42]);
  const eg = new THREE.Group(); new Kit(eg).put(M.steel, box(.8, .4, .7, .05), [-1.5, 2.05, 0]).put(M.copper, cyl(.14, .8, 12), [-1.5, 2.28, 0], [PI / 2, 0, 0]).put(M.ledG, box(.5, .05, .4), [-1.5, 2.27, 0]).done(M); body.add(eg); breaks.push(eg);
  const w = new THREE.Group(), n = new Kit(w), R = 1.16, pts = []; w.position.set(2.6, 1.25, 0); for (let i = 0; i < 14; i++) { const a = -i / 14 * PI * 2; pts.push([Math.cos(a) * R * .8, Math.sin(a) * R * .8], [Math.cos(a - .1) * R, Math.sin(a - .1) * R], [Math.cos(a - .24) * R * .94, Math.sin(a - .24) * R * .94]); }
  n.put(M.chrome, slab(pts, .15)); for (const z of [.1, -.1]) { n.put(M.grn, tor(.62, .05, 24), [0, 0, z]).put(M.black, cyl(.34, .06, 18), [0, 0, z], [PI / 2, 0, 0]); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; n.put(M.black, cyl(.11, .05, 10), [Math.cos(a) * .48, Math.sin(a) * .48, z * .85], [PI / 2, 0, 0]); } } n.done(M); body.add(w);
  k.done(M); return { root, body, wheels, wheel: wheel(M, 1, .74, M.grn, 6), weapon: w, breaks, muzzle: V(3.6, 1.0, 0), core: V(-1.3, 2.1, 0), top: 2.8 };
}
// TITAN: a purple tank on tracks with a big gun and rocket boxes
const TR = .6, TL = 1.75, LOOP = 4 * TL + 2 * PI * TR;
const onTrack = d => { d = ((d % LOOP) + LOOP) % LOOP; if (d < 2 * TL) return [TL - d, 2 * TR, 0]; d -= 2 * TL; if (d < PI * TR) { const a = PI / 2 + d / TR; return [-TL + Math.cos(a) * TR, TR + Math.sin(a) * TR, a - PI / 2]; } d -= PI * TR; if (d < 2 * TL) return [-TL + d, 0, 0]; const a = -PI / 2 + (d - 2 * TL) / TR; return [TL + Math.cos(a) * TR, TR + Math.sin(a) * TR, a - PI / 2]; };
function titan(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], Z = [PI / 2, 0, 0], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(4.3, .7, 1.7, .08), [-.1, .85, 0]).put(M.pur, slab([[2.1, 1.05], [1.5, 1.55], [-2.2, 1.62], [-2.5, 1.25], [-2.45, .95]], 1.75));
  const stad = []; for (let i = 0; i <= 8; i++) { const a = -PI / 2 + i / 8 * PI; stad.push([TL + Math.cos(a) * (TR - .06), TR + Math.sin(a) * (TR - .06)]); } for (let i = 0; i <= 8; i++) { const a = PI / 2 + i / 8 * PI; stad.push([-TL + Math.cos(a) * (TR - .06), TR + Math.sin(a) * (TR - .06)]); }
  for (const s of [1, -1]) {
    k.put(M.rubber, slab(stad, .5), [0, 0, s * 1.32]); for (const x of [-1.75, -.87, 0, .87, 1.75]) wheels.push([x, TR, s * 1.34, .44]);
    const g = new THREE.Group(), f = new Kit(g); f.put(M.pur, box(4.0, .1, .82), [-.05, 1.36, s * 1.32]).put(M.white, box(3.9, .34, .09), [-.05, 1.16, s * 1.72]); for (const x of [-1.5, -.5, .5, 1.5]) f.put(M.pur, box(.12, .36, .12), [x, 1.16, s * 1.73]); f.done(M); body.add(g); breaks.push(g);
    const pod = s < 0 ? new THREE.Group() : null, h = pod ? new Kit(pod) : k; h.put(M.pur, box(1.3, .62, .56, .05), [-.5, 2.42, s * 1.12], [0, 0, .12]).put(M.white, box(.1, .66, .6), [.05, 2.49, s * 1.12], [0, 0, .12]); for (const y of [-.15, .15]) for (const z of [-.14, .14]) h.put(M.black, cyl(.115, .08, 10), [.13, 2.5 + y, s * 1.12 + z], [0, 0, PI / 2 + .12]).put(M.ledR, new THREE.ConeGeometry(.07, .16, 8), [.18, 2.5 + y, s * 1.12 + z], [0, 0, -PI / 2 + .12]); if (pod) { h.done(M); body.add(pod); breaks.push(pod); }
  }
  k.put(M.black, cyl(.98, .16, 20), [-.35, 1.7, 0]).put(M.pur, slab([[.95, 1.8], [.75, 2.3], [.2, 2.6], [-1.3, 2.6], [-1.7, 2.2], [-1.6, 1.78]], 1.5)).put(M.white, box(1.1, .06, .34), [-.55, 2.63, 0]).put(M.black, cyl(.3, .12, 14), [-1.0, 2.68, -.38]).put(M.steel, cyl(.03, 1.1, 6), [-1.4, 3.1, .5]).put(M.ledR, cyl(.05, .08, 6), [-1.4, 3.66, .5]).both(M.lamp, box(.05, .13, .2), [.86, 2.16, .55]);
  for (let i = 0; i < 5; i++) k.put(M.black, box(.08, .08, 1.3), [-1.35 - i * .2, 1.68, 0]); k.both(M.steel, cyl(.14, .7, 10), [-2.45, 1.45, .55], [0, 0, PI / 2 - .3]).both(M.ledR, box(.05, .12, .3), [-2.58, 1.05, .6]);
  const w = new THREE.Group(), n = new Kit(w); w.position.set(.7, 2.18, 0); n.put(M.black, box(.6, .52, .72, .06), [.1, 0, 0]).put(M.pur, cyl(.28, .9, 16), [.75, 0, 0], X).put(M.steel, cyl(.2, 1.3, 16), [1.5, 0, 0], X).put(M.white, cyl(.225, .16, 16), [1.4, 0, 0], X).put(M.black, cyl(.29, .5, 16), [2.25, 0, 0], X).put(M.steel, tor(.25, .05), [2.5, 0, 0], [0, PI / 2, 0]).put(M.gold, cyl(.15, .04, 12), [2.5, 0, 0], X); for (const z of [.29, -.29]) n.put(M.steel, box(.12, .22, .05), [2.25, 0, z]); n.done(M); body.add(w);
  k.put(M.art, plow([[2.0, 1.4, .72], [1.95, 1.4, 1.3]], [[2.95, .12, .9], [2.6, .12, 1.72]])).put(M.steel, box(.14, .12, 1.8), [2.93, .13, 0]).both(M.steel, box(.9, .12, .12), [2.76, .13, 1.3], [0, 1.17, 0]).put(M.black, box(.6, .3, .9, .05), [2.0, .75, 0]);
  const link = new Kit().put(M.steel, new THREE.BoxGeometry(.2, .09, .62)).geo();
  k.done(M); return { root, body, wheels, wheel: wheel(M, 1, 1.3, M.white, 5), links: link, weapon: w, breaks, muzzle: V(3.25, 2.18, 0), core: V(-1.6, 1.9, 0), top: 3.2 };
}
const LED = P([.12, .55, 2.6], 1, 0, 1), LOOKS = {
  blaze: [blaze, { red: P(0xa80d14, .72, .45), rimR: P(0xb4b6ba, .38, .95), hose: P(0xc3141c, .3, .1) }],
  frost: [frost, { blue: P(0x0d2f9e, .72, .5), rimB: P(0x1238b4, .36, .7), led: LED }],
  volt: [volt, { yel: P(0xe8a500, .5, .35), led: P([.08, .9, 2.4], 1, 0, 1) }],
  ripper: [ripper, { grn: P(0x1c9a2a, .5, .4), ledG: P([.3, 3, .5], 1, 0, 1) }],
  titan: [titan, { pur: P(0x4a1aa0, .5, .45), gold: P([3.4, 1.5, .3], 1, 0, 1) }]
};
const REST = 1.44, BACK = 2.05, DOWN = -.24, ease = t => t * t * (3 - 2 * t), O = new THREE.Object3D();
export class BotView {
  constructor(type) {
    const [make, own] = LOOKS[type], mat = botMaterial(artOf(type)), a = this.a = make({ ...PARTS, ...own, mat, iceM: type === 'frost' ? iceMat() : null }); this.type = type; this.mat = mat; this.u = mat.u; this.tris = 0;
    this.wheels = this.many(a.wheel, a.wheels.length); if (a.links) this.links = this.many(a.links, 44);
    this.scaled = type === 'ripper' || type === 'titan'; a.weapon.name = 'weapon'; a.body.name = 'body'; a.breaks.forEach((b, i) => { b.name = 'break' + i; });
    // the reflection in the wet floor uses the very same shapes, upside down
    const root = a.root.clone(true), get = n => root.getObjectByName(n); this.b = { root, body: get('body'), weapon: get('weapon'), breaks: a.breaks.map((_, i) => get('break' + i)) };
    root.traverse(o => { o.castShadow = o.receiveShadow = false; if (o.isInstancedMesh) o.instanceMatrix = o.name === 'links' ? this.links.instanceMatrix : this.wheels.instanceMatrix; });
    this.group = new THREE.Group(); this.mirror = new THREE.Group(); this.mirror.scale.y = -1; this.group.add(a.root); this.mirror.add(root); this.group.visible = this.mirror.visible = false;
    this.top = a.top; this.frost = this.soot = 0; this.armA = REST; this.lost = 0; this.tilt = 0; this.recoil = 0; this.dead = 0; this.rate = 0; this.turn();
  }
  many(geo, n) { const m = new THREE.InstancedMesh(geo, this.mat, n); m.name = geo === this.a.links ? 'links' : 'wheels'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.a.body.add(m); return m; }
  turn(spin = 0) { this.a.wheels.forEach(([x, y, z, r], i) => { O.position.set(x, y, z); O.rotation.set(0, 0, -spin / r - (i % 2) * .3); O.scale.setScalar(1); if (this.scaled) O.scale.set(r, r, this.links ? .44 : r < .8 ? .8 : 1); O.updateMatrix(); this.wheels.setMatrixAt(i, O.matrix); }); this.wheels.instanceMatrix.needsUpdate = true; O.scale.setScalar(1);
    if (this.links) { for (let i = 0; i < 44; i++) { const [x, y, a] = onTrack(i % 22 / 22 * LOOP - spin); O.position.set(x, y, i < 22 ? 1.32 : -1.32); O.rotation.set(0, 0, a); O.updateMatrix(); this.links.setMatrixAt(i, O.matrix); } this.links.instanceMatrix.needsUpdate = true; } }
  show(on, mirror = true) { this.group.visible = on; this.mirror.visible = on && mirror; }
  reset() { this.frost = 0; this.lost = 0; this.dead = 0; this.tilt = this.recoil = this.rate = 0; this.armA = REST; this.pv = 0; for (const v of [this.a, this.b]) for (const p of v.breaks) p.visible = true; this.u.frost.value = 0; this.u.glow.value = 1; this.burnt(0); }
  burnt(k) { this.soot = this.u.soot.value = k; }
  local(x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.a.body.matrixWorld); }
  muzzle(out) { return out.copy(this.a.muzzle).applyMatrix4(this.a.body.matrixWorld); }
  sync(s, dt, t) { // s: robot state from the fight
    const acc = (s.v - (this.pv || 0)) / Math.max(dt, .001); this.pv = s.v; this.tilt += (THREE.MathUtils.clamp(acc * .0035, -.09, .09) - this.tilt) * Math.min(1, dt * 9);
    const w = this.type, kick = w === 'titan' ? s.cd > .55 || s.spec > 0 && s.beat < .06 : s.flame; this.recoil += ((kick ? 1 : 0) - this.recoil) * Math.min(1, dt * (w === 'titan' ? (kick ? 30 : 5) : 14));
    this.frost += ((s.ice > 0 ? 1 : s.icy ? Math.min(.5, s.chill * .4) : 0) - this.frost) * Math.min(1, dt * 8); this.u.frost.value = this.frost; if (w === 'volt') this.u.glow.value = this.dead ? .1 : .75 + Math.sin(t * 9) * .15 + this.recoil * 1.6 + (s.spec > 0 ? 1.4 : 0);
    let g = 0; if (w === 'frost') { g = REST; if (s.spec > 0) { const k = 1 - s.spec / 1.15; g = k < .55 ? REST + (BACK + .35 - REST) * ease(k / .55) : k < .67 ? BACK + .35 + (DOWN - BACK - .35) * ((k - .55) / .12) : DOWN; } else if (s.swing >= 0) { const w = s.swing; g = w < SWING.up ? REST + (BACK - REST) * ease(w / SWING.up) : w < SWING.hit ? BACK + (DOWN - BACK) * Math.pow((w - SWING.up) / (SWING.hit - SWING.up), 1.6) : w < SWING.hold ? DOWN + Math.sin((w - SWING.hit) * 34) * .09 * (1 - (w - SWING.hit) / (SWING.hold - SWING.hit)) : DOWN + (REST - DOWN) * ease((w - SWING.hold) / (SWING.end - SWING.hold)); } if (this.dead) g = Math.max(DOWN, this.armA - dt * 1.6); this.armA = g; }
    if (w === 'ripper') { this.rate += ((this.dead || s.stun > 0 ? 0 : s.flame ? 34 : 9) - this.rate) * Math.min(1, dt * 5); this.armA = g = (this.armA - this.rate * dt) % (PI * 2); }
    if (this.spun !== s.spin) this.turn(this.spun = s.spin);
    for (const v of [this.a, this.b]) {
      v.root.position.set(s.x, s.y, s.z); v.root.rotation.y = s.h; const j = Math.abs(s.v) > .5 ? Math.sin(t * 47) * .008 : 0, p = v.weapon;
      v.body.position.y = j + (s.air ? 1.1 * Math.abs(Math.sin(Math.min(PI, s.roll))) : 0) - this.dead * .16; v.body.rotation.set(s.air ? s.roll : this.dead * .1, 0, this.tilt + this.dead * .05);
      if (w === 'frost' || w === 'ripper') p.rotation.z = g; else if (w === 'blaze') { p.position.x = 1 - this.recoil * (.1 + Math.sin(t * 90) * .015); p.rotation.z = this.dead * -.25; } else if (w === 'titan') { p.position.x = .7 - this.recoil * .42; p.rotation.z = this.dead * -.2; } else p.scale.setScalar(1 + this.recoil * .18);
    }
  }
  drop() { const p = this.a.breaks[this.lost]; if (!p) return null; this.b.breaks[this.lost].visible = false; this.lost++; const c = p.clone(true); p.visible = false; p.parent.updateWorldMatrix(true, false); c.applyMatrix4(p.parent.matrixWorld); c.visible = true; return c; }
}
