// The two robots. Local axes: +x forward, y up, wheels on the ground at y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeMats } from './mats.js';
import { SWING } from './sim.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const box = (x, y, z, r = .05) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1)), cyl = (r, l, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, l, n), tube = (pts, r, n = 28) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', .4), n, r, 9);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
// collects shapes and joins the ones with the same material: many details, few draw calls
class Kit {
  constructor(group) { this.g = group; this.by = new Map(); }
  put(mat, geo, p = [0, 0, 0], r = [0, 0, 0], s = 1) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(m4.compose(V(...p), q.setFromEuler(e.set(...r)), V(s, s, s))); if (!this.by.has(mat)) this.by.set(mat, []); this.by.get(mat).push(g); return this; }
  both(mat, geo, p, r = [0, 0, 0]) { return this.put(mat, geo, p, r).put(mat, geo, [p[0], p[1], -p[2]], [-r[0], -r[1], r[2]]); }
  done() { for (const [mat, list] of this.by) { const me = new THREE.Mesh(mergeGeometries(list), mat); me.castShadow = !mat.isMeshBasicMaterial; me.receiveShadow = true; this.g.add(me); } return this.g; }
}
const wheelGeo = new Map();
function wheel(M, r, w, rim, spokes) {
  const g = new THREE.Group(), k = new Kit(g), X = [PI / 2, 0, 0];
  const prof = [[r * .6, -w / 2], [r * .9, -w / 2], [r * .985, -w * .36], [r, -w * .2], [r, w * .2], [r * .985, w * .36], [r * .9, w / 2], [r * .6, w / 2]].map(a => new THREE.Vector2(...a));
  k.put(M.rubber, new THREE.LatheGeometry(prof, 34), [0, 0, 0], X);
  for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; for (const s of [-1, 1]) k.put(M.rubber, new THREE.BoxGeometry(.075, .045, w * .44), [Math.cos(a + s * .06) * r, Math.sin(a + s * .06) * r, s * w * .25], [0, s * .35, a + PI / 2]); } // tread blocks
  for (const s of [-1, 1]) {
    k.put(rim, new THREE.TorusGeometry(r * .6, r * .055, 8, 34), [0, 0, s * w * .46]); k.put(M.black, cyl(r * .58, .03, 30), [0, 0, s * w * .24], X); k.put(rim, new THREE.LatheGeometry([[r * .4, -.02], [r * .57, .1]].map(a => new THREE.Vector2(...a)), 30), [0, 0, s * w * .27], [s * PI / 2, 0, 0]);
    for (let i = 0; i < spokes; i++) { const a = i / spokes * PI * 2; k.put(rim, box(r * .42, r * .13, .06, .02), [Math.cos(a) * r * .34, Math.sin(a) * r * .34, s * w * .33], [0, 0, a]); k.put(M.steel, cyl(r * .035, .06, 6), [Math.cos(a + .3) * r * .47, Math.sin(a + .3) * r * .47, s * w * .36], X); }
    k.put(rim, cyl(r * .2, .1, 18), [0, 0, s * w * .36], X); k.put(M.steel, cyl(r * .1, .13, 6), [0, 0, s * w * .38], X);
  }
  return k.done();
}
// front plow made of three facets; u runs across, v from top to bottom
function plow(top, bot) { // each: [x, y, z] for z >= 0, inner then outer
  const P = [], U = [], maxZ = bot[1][2], quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); U.push(v[2] / (2 * maxZ) + .5, 1 - (top[0][1] - v[1]) / (top[0][1] - bot[0][1])); } }, mir = v => [v[0], v[1], -v[2]];
  quad(mir(top[0]), mir(bot[0]), bot[0], top[0]); quad(top[0], bot[0], bot[1], top[1]); quad(mir(top[1]), mir(bot[1]), mir(bot[0]), mir(top[0]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
function red(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(4.5, .5, 1.62, .1), [-.25, .82, 0]).put(M.black, box(3.6, .34, 1.35, .08), [-.35, 1.2, 0]).put(M.steel, box(4.3, .07, 1.72, .02), [-.3, .6, 0]);
  for (const x of [1.5, .02, -1.46]) { k.put(M.steel, cyl(.12, 3, 10), [x, .68, 0], [PI / 2, 0, 0]); for (const z of [1.32, -1.32]) { const w = wheel(M, .7, .62, M.rimR, 8); w.position.set(x, .7, z); body.add(w); wheels.push(w); } }
  // armour over the wheels
  for (const s of [1, -1]) { const g = new THREE.Group(), f = new Kit(g); for (const [x, y, r] of [[1.62, 1.44, -.26], [.05, 1.53, 0], [-1.52, 1.44, .26]]) f.put(M.black, box(1.52, .07, .66, .02), [x, y, s * 1.24], [0, 0, r]).put(M.red, box(1.5, .11, .07, .02), [x, y + .02, s * 1.56], [0, 0, r]); for (const x of [2.1, 1.2, .5, -.4, -1.1, -1.95]) f.put(M.steel, cyl(.045, .05, 6), [x, 1.56 - Math.max(0, Math.abs(x) - .8) * .17, s * 1.3]); f.done(); body.add(g); breaks.push(g); }
  // fuel tanks
  for (const s of [1, -1]) { const g = new THREE.Group(), t = new Kit(g), y = 1.98, z = s * .62; t.put(M.tankR, cyl(.42, 1.62, 32), [-.05, y, z], [0, s > 0 ? 0 : PI, PI / 2]); for (const d of [-1, 1]) t.put(M.red, new THREE.SphereGeometry(.42, 24, 10, 0, PI * 2, 0, PI / 2).scale(1, .5, 1), [-.05 + d * .81, y, z], [0, 0, -d * PI / 2]).put(M.black, new THREE.TorusGeometry(.43, .035, 8, 30), [-.05 + d * .6, y, z], [0, PI / 2, 0]).put(M.steel, cyl(.09, .16, 10), [-.05 + d * 1.05, y, z], X); t.done(); body.add(g); if (s < 0) breaks.push(g); }
  // motors and engine at the back
  for (const z of [.5, -.5]) { k.put(M.black, cyl(.36, 1.05, 24), [-1.62, 1.72, z], X); for (let i = 0; i < 7; i++) k.put(M.black, new THREE.TorusGeometry(.37, .025, 6, 26), [-2.02 + i * .13, 1.72, z], [0, PI / 2, 0]); k.put(M.steel, cyl(.28, .1, 20), [-2.18, 1.72, z], X).put(M.copper, cyl(.1, .1, 12), [-2.25, 1.72, z], X); }
  k.put(M.steel, box(.6, .5, .5, .06), [-1.15, 2.1, 0]).put(M.black, box(1.9, .5, .62, .08), [.05, 1.75, 0]);
  for (const z of [.2, -.2, .45, -.45]) k.put(Math.abs(z) < .3 ? M.hose : M.cable, tube([[-2.2, 1.5, z * 1.4], [-2.45, 2.0, z * 1.3], [-1.95, 2.52, z], [-1.2, 2.42, z * .8], [-.8, 2.2, z * .5]], .05));
  // roll cage
  for (const s of [1, -1]) k.put(M.black, tube([[-2.35, 1.3, s * 1.02], [-2.3, 2.1, s * 1.0], [-1.95, 2.55, s * .95], [-.6, 2.62, s * .92], [.75, 2.55, s * .9], [1.3, 1.95, s * .92], [1.5, 1.4, s * .95]], .055, 46)).put(M.red, tube([[-1.75, 2.57, s * .943], [-.6, 2.63, s * .92], [.45, 2.585, s * .905]], .064, 20)).put(M.steel, cyl(.075, .09, 12), [-1.75, 2.57, s * .943], [0, 0, PI / 2]).put(M.steel, cyl(.075, .09, 12), [.45, 2.585, s * .905], [0, 0, PI / 2]);
  for (const x of [-1.9, -.5, .8]) k.put(M.black, cyl(.045, 1.86, 10), [x, 2.58, 0], [PI / 2, 0, 0]);
  k.put(M.steel, box(.1, .12, 2.5, .03), [-2.62, 1.02, 0]).put(M.steel, box(.1, .12, 2.5, .03), [-2.62, .62, 0]); for (let i = -4; i <= 4; i++) k.put(M.steel, box(.07, .5, .06, .02), [-2.62, .82, i * .28]); k.both(M.ledR, box(.05, .1, .34, .02), [-2.69, 1.02, .8]);
  // twin flame guns
  const gun = new THREE.Group(), n = new Kit(gun); gun.position.set(1.0, 2.32, 0);
  n.put(M.black, box(1.1, .5, .8, .08), [-.05, 0, 0]).put(M.steel, box(.7, .08, .66, .02), [-.05, .28, 0]).put(M.red, box(.24, .54, .84, .04), [.38, 0, 0]); for (let i = 0; i < 5; i++) n.put(M.steel, box(.05, .53, .83, .01), [-.5 + i * .14, 0, 0]);
  for (const z of [.2, -.2]) n.put(M.black, cyl(.15, 1.1, 18), [1.0, .02, z], X).put(M.red, cyl(.165, .34, 18), [1.15, .02, z], X).put(M.steel, cyl(.13, .5, 18, .15), [1.65, .02, z], X).put(M.black, cyl(.1, .06, 14), [1.89, .02, z], X).put(M.copper, new THREE.TorusGeometry(.14, .025, 8, 20), [1.86, .02, z], [0, PI / 2, 0]).put(M.steel, tube([[.5, -.2, z], [1.0, -.3, z], [1.5, -.16, z]], .03, 12));
  k.put(M.black, cyl(.3, .4, 20), [.9, 2.0, 0]); n.done(); body.add(gun);
  // sunburst plow
  const pg = new THREE.Group(), p = new Kit(pg); p.put(M.burst, plow([[1.95, 1.36, .62], [1.72, 1.36, 1.14]], [[3.02, .1, .82], [2.42, .1, 1.62]])).put(M.steel, box(.12, .1, 1.7, .03), [3.0, .1, 0]).both(M.steel, box(1.0, .1, .1, .03), [2.72, .1, 1.22], [0, .93, 0]).put(M.black, box(.7, .16, .5, .04), [1.75, .7, 0]).both(M.black, box(.6, .14, .14, .04), [1.7, .7, .7]).both(M.steel, cyl(.05, .06, 6), [2.05, 1.26, .45], [0, 0, -.7]).both(M.steel, cyl(.05, .06, 6), [2.82, .36, .55], [0, 0, -.7]); p.done(); body.add(pg);
  k.both(M.lamp, cyl(.09, .05, 14), [1.62, 1.72, .5], X).both(M.black, cyl(.13, .12, 14), [1.57, 1.72, .5], X);
  k.done(); return { root, body, wheels, gun, breaks, wr: .7, muzzle: V(2.95, 2.34, 0), core: V(-.9, 2.1, 0) };
}
function blue(M) {
  const root = new THREE.Group(), body = new THREE.Group(), k = new Kit(body), X = [0, 0, PI / 2], breaks = [], wheels = []; root.add(body);
  k.put(M.black, box(4.6, .46, 1.5, .1), [-.1, .86, 0]).put(M.black, box(2.9, .4, 1.3, .08), [-.35, 1.22, 0]).put(M.steel, box(4.4, .07, 1.6, .02), [-.1, .62, 0]);
  for (const x of [1.42, -1.5]) { k.put(M.steel, cyl(.13, 3, 10), [x, .78, 0], [PI / 2, 0, 0]); for (const z of [1.36, -1.36]) { const w = wheel(M, .8, .72, M.rimB, 6); w.position.set(x, .8, z); body.add(w); wheels.push(w); } }
  for (const s of [1, -1]) { // blue armour with a glowing strip
    const g = new THREE.Group(), f = new Kit(g); for (const [x, r] of [[1.4, -.12], [-1.5, .12]]) f.put(M.blue, box(1.5, .09, .72, .03), [x, 1.68, s * 1.2], [0, 0, r]).put(M.black, box(1.52, .16, .06, .02), [x, 1.66, s * 1.57], [0, 0, r]); f.put(M.blue, box(1.1, .5, .1, .03), [-.05, .95, s * 1.16]).put(M.led, box(.6, .05, .03, .01), [-.05, 1.08, s * 1.225]); f.done(); body.add(g); breaks.push(g);
    const t = new THREE.Group(), n = new Kit(t), z = s * 1.02, y = 1.62; n.put(M.tankB, cyl(.38, 1.5, 32), [-.1, y, z], [0, s > 0 ? 0 : PI, PI / 2]); for (const d of [-1, 1]) n.put(M.white, new THREE.SphereGeometry(.38, 24, 10, 0, PI * 2, 0, PI / 2).scale(1, .5, 1), [-.1 + d * .75, y, z], [0, 0, -d * PI / 2]).put(M.steel, new THREE.TorusGeometry(.39, .03, 8, 30), [-.1 + d * .58, y, z], [0, PI / 2, 0]).put(M.steel, cyl(.08, .16, 10), [-.1 + d * .98, y, z], X); n.done(); body.add(t); if (s < 0) breaks.push(t);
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
  a.put(M.black, box(.98, .62, .98, .07), [L, 0, 0]); for (const d of [-1, 1]) a.put(M.hammer, new RoundedBoxGeometry(1.06, .74, 1.02, 3, .13), [L, d * .62, 0]).put(M.hammer, box(.9, .16, .86, .05), [L, d * 1.02, 0]); a.put(M.steel, cyl(.12, 1.1, 6), [L, 0, 0], [PI / 2, 0, 0]);
  // ice grown over the hammer: crystals on both faces, icicles and frost
  let sd = 3; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, cry = (h, r) => new THREE.CylinderGeometry(0, r, h, 5, 1).translate(0, h / 2, 0);
  for (const d of [-1, 1]) { a.put(M.ice, new THREE.DodecahedronGeometry(.62, 0).scale(1.02, .42, .98), [L, d * 1.02, 0]); for (let i = 0; i < 15; i++) { const an = i * 2.4, q = Math.sqrt(i / 15) * .5, x = Math.cos(an) * q, z = Math.sin(an) * q; a.put(M.ice, cry(.22 + rn() * .34 * (1.2 - q), .08 + rn() * .08), [L + x, d * 1.02, z], [z * 1.5, 0, (d > 0 ? 0 : PI) - x * 1.5 * d]); }
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; a.put(M.ice, cry(.16 + rn() * .26, .05 + rn() * .06), [L - .45 + rn() * .9, d * (.45 + rn() * .5), s * .5], [s * PI / 2, 0, (rn() - .5) * .8]); } }
  for (let i = 0; i < 9; i++) a.put(M.ice, cry(.14 + rn() * .3, .04 + rn() * .04), [L + .5, -.8 + rn() * 1.6, -.4 + rn() * .8], [0, 0, -PI / 2 + (rn() - .5) * .7]);
  for (let i = 0; i < 10; i++) a.put(M.ice, cry(.12 + rn() * .22, .035 + rn() * .03), [1.2 + rn() * 1.9, -.2, (rn() - .5) * .6], [0, 0, PI + (rn() - .5) * .5]);
  a.done(); body.add(arm);
  // plow with light bars
  const pg = new THREE.Group(), p = new Kit(pg); p.put(M.plowB, plow([[1.85, 1.42, .66], [1.66, 1.42, 1.1]], [[3.05, .1, .86], [2.5, .1, 1.66]])).put(M.steel, box(.12, .1, 1.76, .03), [3.03, .1, 0]).both(M.steel, box(.98, .1, .1, .03), [2.78, .1, 1.26], [0, .97, 0]).put(M.black, box(.7, .16, .5, .04), [1.75, .7, 0]).both(M.black, box(.6, .14, .14, .04), [1.7, .7, .7]);
  const mix = (a, b, t) => V(...a).lerp(V(...b), t), T0 = [1.85, 1.42, .66], T1 = [1.66, 1.42, 1.1], B0 = [3.05, .1, .86], B1 = [2.5, .1, 1.66];
  for (const s of [1, -1]) for (const t of [.2, .34, .62, .78]) { // light bars lying flat on the side facets
    const i = mix(T0, B0, t), o = mix(T1, B1, t), dir = o.clone().sub(i), down = V(...B0).sub(V(...T0)), n = down.clone().cross(dir).normalize(); if (n.x < 0) n.negate(); const c = i.clone().lerp(o, .5).addScaledVector(n, .02), d = dir.clone().normalize(); d.z *= s; n.z *= s; c.z *= s; const up = d.clone().cross(n), rot = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, n, up)); p.put(M.led, box(dir.length() * .6, .03, .05, .01), [c.x, c.y, c.z], [rot.x, rot.y, rot.z]); }
  for (const s of []) for (const [t, w] of []) { const n = V(.83, .62, s * .42).normalize(), o = V(1.8 + t * .98, 1.42 - t * 1.32, s * (.89 + t * .36)); const g = box(.03, .055, w, .012), l = new THREE.Object3D(); l.lookAt(n.z * -1, n.y, n.x); p.put(M.led, g, [o.x + n.x * .035, o.y + n.y * .035, o.z + n.z * .035], [0, -s * .47 * 1.05, -.72 + .0]); }
  p.done(); body.add(pg);
  k.done(); return { root, body, wheels, arm, breaks, wr: .8, core: V(-1.2, 2.0, 0) };
}
const ICE = new THREE.Color(.62, .86, 1);
const REST = 1.44, BACK = 2.05, DOWN = -.24, ease = t => t * t * (3 - 2 * t);
export class BotView {
  constructor(type) {
    this.type = type; this.M = makeMats(); this.a = this.build(); this.b = this.build(); // b is the upside-down copy seen in the wet floor
    this.group = new THREE.Group(); this.mirror = new THREE.Group(); this.mirror.scale.y = -1; this.group.add(this.a.root); this.mirror.add(this.b.root); this.b.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    this.base = new Map(); for (const k in this.M) this.base.set(k, this.M[k].color.clone()); this.frost = 0; this.soot = 0; this.armA = REST; this.lost = 0; this.tilt = 0; this.lean = 0; this.recoil = 0; this.dead = 0;
  }
  build() { return this.type === 'red' ? red(this.M) : blue(this.M); }
  reset() { this.frost = 0; this.lost = 0; this.dead = 0; this.tilt = this.lean = 0; this.armA = REST; for (const v of [this.a, this.b]) for (const p of v.breaks) p.visible = true; this.burnt(0); }
  burnt(k) { this.soot = k; this.paint(); }
  paint() { const f = this.frost; for (const n in this.M) { const m = this.M[n]; if (m.isMeshBasicMaterial || n === 'ice') continue; m.color.copy(this.base.get(n)).multiplyScalar(1 - this.soot * .62).lerp(ICE, f * .72); m.emissive.setRGB(.05 * f, .2 * f, .34 * f); } } // soot and frost
  local(x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.a.body.matrixWorld); }
  sync(s, dt, t) { // s: robot state from the fight
    const acc = (s.v - (this.pv || 0)) / Math.max(dt, .001); this.pv = s.v; this.tilt += (THREE.MathUtils.clamp(acc * .0035, -.09, .09) - this.tilt) * Math.min(1, dt * 9); this.recoil += ((s.flame ? 1 : 0) - this.recoil) * Math.min(1, dt * 14);
    const fr = s.ice > 0 ? 1 : Math.min(.5, (s.chill || 0) * .4); if (Math.abs(fr - this.frost) > .01) { this.frost += (fr - this.frost) * Math.min(1, dt * 8); this.paint(); }
    let g = REST; if (s.type === 'blue') { if (s.spec > 0) { const k = 1 - s.spec / 1.15; g = k < .55 ? REST + (BACK + .35 - REST) * ease(k / .55) : k < .67 ? BACK + .35 + (DOWN - BACK - .35) * ((k - .55) / .12) : DOWN; } else if (s.swing >= 0) { const w = s.swing; g = w < SWING.up ? REST + (BACK - REST) * ease(w / SWING.up) : w < SWING.hit ? BACK + (DOWN - BACK) * Math.pow((w - SWING.up) / (SWING.hit - SWING.up), 1.6) : w < SWING.hold ? DOWN + Math.sin((w - SWING.hit) * 34) * .09 * (1 - (w - SWING.hit) / (SWING.hold - SWING.hit)) : DOWN + (REST - DOWN) * ease((w - SWING.hold) / (SWING.end - SWING.hold)); } if (this.dead) g = Math.max(DOWN, this.armA - dt * 1.6); }
    this.armA = g;
    for (const v of [this.a, this.b]) {
      v.root.position.set(s.x, s.y, s.z); v.root.rotation.y = s.h; const j = Math.abs(s.v) > .5 ? Math.sin(t * 47) * .008 : 0;
      v.body.position.y = j + (s.air ? 1.1 * Math.abs(Math.sin(Math.min(PI, s.roll) / 1)) : 0) - this.dead * .16; v.body.rotation.set(s.air ? s.roll : this.dead * .1, 0, this.tilt + this.dead * .05);
      v.wheels.forEach((w, i) => { w.rotation.z = -s.spin / v.wr - (i % 2) * .3; }); if (v.arm) v.arm.rotation.z = g; if (v.gun) { v.gun.position.x = 1 - this.recoil * (.1 + Math.sin(t * 90) * .015); v.gun.rotation.z = this.dead * -.25; }
    }
  }
  drop() { const v = this.a, p = v.breaks[this.lost]; if (!p) return null; this.b.breaks[this.lost].visible = false; this.lost++; const c = p.clone(true); p.visible = false; p.parent.updateWorldMatrix(true, false); c.applyMatrix4(p.parent.matrixWorld); c.visible = true; return c; }
}
