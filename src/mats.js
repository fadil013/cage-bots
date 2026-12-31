// Painted textures: everything is drawn in code, no image files.
import * as THREE from 'three';
export const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
export const tex = (c, srgb = true, rep) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t; };
let seed = 11; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + (b - a) * rnd();

export function wear(g, w, h, n, light = 'rgba(225,225,230,', dark = 'rgba(0,0,0,') { // scratches, chips and dirt
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = R(0, w), y = R(0, h), a = R(-.5, .5) + (rnd() < .2 ? 1.5 : 0), l = R(6, w * .16); g.strokeStyle = (rnd() < .55 ? light : dark) + R(.08, .5) + ')'; g.lineWidth = R(.4, 1.8); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + R(-4, 4), y + Math.sin(a) * l * .5 + R(-4, 4), x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < n * .5; i++) { g.fillStyle = (rnd() < .5 ? 'rgba(150,150,155,' : dark) + R(.15, .6) + ')'; g.beginPath(); const x = R(0, w), y = R(0, h), s = R(1, Math.min(6, w * .012)); g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x + R(-s, s) * 1.6, y + R(-s, s)); g.fill(); }
  for (let i = 0; i < 14; i++) { const x = R(0, w), y = R(0, h), s = R(w * .05, w * .25), f = g.createRadialGradient(x, y, 0, x, y, s); f.addColorStop(0, 'rgba(10,8,6,' + R(.08, .3) + ')'); f.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2); }
}
export const flame = (g, x, y, s, col, inner) => { // our own flame mark
  g.fillStyle = col; g.beginPath(); g.moveTo(x + s * .05, y - s); g.bezierCurveTo(x + s * .15, y - s * .45, x + s * .75, y - s * .2, x + s * .6, y + s * .4); g.bezierCurveTo(x + s * .5, y + s * .95, x - s * .5, y + s * .95, x - s * .6, y + s * .4); g.bezierCurveTo(x - s * .68, y, x - s * .35, y - s * .1, x - s * .3, y - s * .42); g.bezierCurveTo(x - s * .1, y - s * .3, x, y - s * .6, x + s * .05, y - s); g.fill();
  g.fillStyle = inner; g.beginPath(); g.moveTo(x + s * .05, y - s * .12); g.bezierCurveTo(x + s * .4, y + s * .25, x + s * .28, y + s * .68, x, y + s * .7); g.bezierCurveTo(x - s * .3, y + s * .66, x - s * .28, y + s * .28, x + s * .05, y - s * .12); g.fill();
};
/* ---------- one material for a whole robot ----------
   Colour, roughness, metal and glow sit on the shape itself, so a robot needs a handful of draw calls instead of about sixty. */
const wearMap = () => tex(canvas(512, 512, (g, w, h) => { // red: dirt, green: bare metal scratches, blue: roughness
  const px = (f) => { const c = canvas(w, h, f); return c.getContext('2d').getImageData(0, 0, w, h).data; };
  const dirt = px(c => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const x = R(0, w), y = R(0, h), s = R(20, 130), f = c.createRadialGradient(x, y, 0, x, y, s); f.addColorStop(0, `rgba(0,0,0,${R(.08, .3)})`); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(x - s, y - s, s * 2, s * 2); } wear(c, w, h, 60, 'rgba(0,0,0,', 'rgba(0,0,0,'); });
  const metal = px(c => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); wear(c, w, h, 200, 'rgba(255,255,255,', 'rgba(255,255,255,'); });
  const rough = px(c => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const v = 136 + R(-70, 80) | 0, s = R(8, 70); c.fillStyle = `rgba(${v},${v},${v},.35)`; c.beginPath(); c.ellipse(R(0, w), R(0, h), s, s * R(.2, 1), R(0, 3), 0, 7); c.fill(); } });
  const o = g.createImageData(w, h); for (let i = 0; i < o.data.length; i += 4) { o.data[i] = dirt[i]; o.data[i + 1] = metal[i]; o.data[i + 2] = rough[i]; o.data[i + 3] = 255; } g.putImageData(o, 0, 0);
}), false, 1);
let WEAR = null;
// p: colour, roughness, metalness, glow ; d: 1 = take the colour from the robot's own painting (plow and tanks)
export const P = (c, r, m, e = 0, d = 0) => ({ c: Array.isArray(c) ? c : new THREE.Color(c).toArray(), r, m, e, d });
export const PARTS = {
  black: P(0x24262a, .8, .6), steel: P(0xa9adb3, .55, .92), hammer: P(0xc9c9c6, .5, .9), copper: P(0xa5714b, .4, .9), white: P(0xe6e6e2, .42, .15), rubber: P(0x17181a, .93, 0), chrome: P(0xd8dce2, .18, 1),
  cable: P(0x0c0d0f, .55, .1), lamp: P([5, 4.6, 3.8], 1, 0, 1), ledR: P([4, .12, .06], 1, 0, 1), art: P(0xffffff, .45, .45, 0, 1), tank: { ...P(0xffffff, .34, .35, 0, 1), half: 1 }
};
export function botMaterial(art) { // art: canvas, top half = plow, bottom half = tank label
  WEAR = WEAR || wearMap(); const u = { frost: { value: 0 }, glow: { value: 1 }, soot: { value: 0 }, art: { value: tex(art) } };
  const m = new THREE.MeshStandardMaterial({ map: WEAR, vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.3, side: THREE.DoubleSide }); m.shadowSide = THREE.FrontSide; m.u = u;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec4 mr;varying vec4 vMR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR=mr;');
    s.fragmentShader = 'varying vec4 vMR;uniform float frost,soot,glow;uniform sampler2D art;\n' + s.fragmentShader
      .replace('#include <map_fragment>', 'vec4 wt=texture2D(map,vMapUv);').replace('#include <color_fragment>', 'vec3 base=vMR.w>.5?texture2D(art,vMapUv).rgb:vColor;float sc=wt.g*(1.-step(.5,vMR.z))*step(vMR.x,.9)*(1.-vMR.w*.6);base=mix(base*mix(1.,wt.r,.9),vec3(.42,.43,.45),sc*.75);base*=1.-soot*.62;base=mix(base,vec3(.62,.86,1.),frost*.72);diffuseColor.rgb=base*(1.-step(.5,vMR.z));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMR.x*(.72+.55*wt.b)-sc*.15,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=max(vMR.y,sc*.8);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor*vMR.z*glow*(1.-soot*.8)+vec3(.05,.2,.34)*frost;'); };
  m.customProgramCacheKey = () => 'bot'; return m;
}
export const iceMat = () => new THREE.MeshStandardMaterial({ color: 0xbfeaff, emissive: 0x1b6fb0, emissiveIntensity: .55, roughness: .12, metalness: .08, envMapIntensity: 1.7, flatShading: true, transparent: true, opacity: .9 });
const flake = (g, x, y, s, col) => { g.strokeStyle = col; g.lineWidth = s * .17; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.translate(x, y); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s); g.moveTo(-s * .3, -s * .86); g.lineTo(0, -s * .56); g.lineTo(s * .3, -s * .86); g.stroke(); g.restore(); } };
const bolt = (g, x, y, s, col) => { g.fillStyle = col; g.beginPath(); for (const [a, b] of [[.2, -1], [-.55, .12], [-.05, .12], [-.2, 1], [.55, -.2], [.05, -.2]]) g.lineTo(x + a * s, y + b * s); g.closePath(); g.fill(); };
const blade = (g, x, y, s, col, hole) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineTo(x + Math.cos(a) * s * .72, y + Math.sin(a) * s * .72); g.lineTo(x + Math.cos(a + .42) * s, y + Math.sin(a + .42) * s); } g.closePath(); g.fill(); g.fillStyle = hole; g.beginPath(); g.arc(x, y, s * .26, 0, 7); g.fill(); };
const star = (g, x, y, s, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, q = i % 2 ? s * .42 : s; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
// the painting of every robot: top half is the plow, bottom half the tank or side label
const ART = {
  blaze: [(g, w, h) => { g.fillStyle = '#ddd8cf'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h * 1.3; g.fillStyle = '#c3141b'; for (let i = 0; i < 6; i++) { const a = Math.PI + (i + .22) * Math.PI / 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 1300, cy + Math.sin(a) * 1300); g.lineTo(cx + Math.cos(a + .28) * 1300, cy + Math.sin(a + .28) * 1300); g.fill(); } }, '#b80f16', '#b80f16', '#1b1c1f', (g, x, y) => flame(g, x, y, 92, '#f3efe8', '#b80f16')],
  frost: [(g, w, h) => { g.fillStyle = '#0d2f9e'; g.fillRect(0, 0, w, h); g.fillStyle = '#26282d'; g.beginPath(); g.moveTo(w * .36, 0); g.lineTo(w * .64, 0); g.lineTo(w * .68, h); g.lineTo(w * .32, h); g.fill(); }, '#e9e9e5', '#e9e9e5', '#1646d8', (g, x, y) => flake(g, x, y, 86, '#1646d8')],
  volt: [(g, w, h) => { g.fillStyle = '#f0b400'; g.fillRect(0, 0, w, h); g.fillStyle = '#17181b'; for (let i = -6; i < 16; i++) { g.beginPath(); g.moveTo(i * 120, h); g.lineTo(i * 120 + 60, h); g.lineTo(i * 120 + 60 + h * .5, h * .55); g.lineTo(i * 120 + h * .5, h * .55); g.fill(); } bolt(g, w / 2, h * .28, 120, '#17181b'); }, '#17181b', '#17181b', '#f0b400', (g, x, y) => bolt(g, x, y, 100, '#ffd21f')],
  ripper: [(g, w, h) => { g.fillStyle = '#1b1d20'; g.fillRect(0, 0, w, h); g.fillStyle = '#2fd63c'; for (let i = 0; i < 9; i++) { const x = (i + .5) * w / 9; g.beginPath(); g.moveTo(x - 60, 0); g.lineTo(x + 60, 0); g.lineTo(x, h * .62); g.fill(); } }, '#1fa82c', '#1fa82c', '#141518', (g, x, y) => blade(g, x, y, 100, '#101113', '#2fd63c')],
  titan: [(g, w, h) => { g.fillStyle = '#5a22b8'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8e4f2'; g.fillRect(0, h * .3, w, 34); g.fillRect(0, h * .62, w, 34); star(g, w / 2, h * .48, 190, '#e8e4f2'); star(g, w / 2, h * .48, 130, '#5a22b8'); }, '#e8e4f2', '#e8e4f2', '#5a22b8', (g, x, y) => star(g, x, y, 100, '#5a22b8')]
};
export const artOf = id => canvas(1024, 1024, (g, W) => { const [plow, bg, , stripe, mark] = ART[id], w = W, h = W / 2; g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); plow(g, w, h); wear(g, w, h, 300, 'rgba(140,142,148,'); const f = g.createLinearGradient(0, h * .66, 0, h); f.addColorStop(0, 'rgba(120,122,128,0)'); f.addColorStop(1, 'rgba(120,122,128,.7)'); g.fillStyle = f; g.fillRect(0, 0, w, h); g.restore();
  g.save(); g.translate(0, h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = stripe; g.fillRect(0, h * .13, w, 22); g.fillRect(0, h * .83, w, 22); for (const x of [0, .25, .5, .75, 1]) { g.save(); g.translate(w * x, h / 2); g.rotate(Math.PI / 2); g.scale(.86, 1); mark(g, 0, 0); g.restore(); } wear(g, w, h, 90); g.restore(); });
