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
const flat = (col, n) => tex(canvas(512, 512, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); wear(g, w, h, n); }), true, 1);
const rough = (base, n) => tex(canvas(256, 256, (g, w, h) => { g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const v = base + R(-60, 70) | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; const s = R(4, 50); g.beginPath(); g.ellipse(R(0, w), R(0, h), s, s * R(.2, 1), R(0, 3), 0, 7); g.fill(); } }), false, 1);
export const flame = (g, x, y, s, col, inner) => { // our own flame mark
  g.fillStyle = col; g.beginPath(); g.moveTo(x + s * .05, y - s); g.bezierCurveTo(x + s * .15, y - s * .45, x + s * .75, y - s * .2, x + s * .6, y + s * .4); g.bezierCurveTo(x + s * .5, y + s * .95, x - s * .5, y + s * .95, x - s * .6, y + s * .4); g.bezierCurveTo(x - s * .68, y, x - s * .35, y - s * .1, x - s * .3, y - s * .42); g.bezierCurveTo(x - s * .1, y - s * .3, x, y - s * .6, x + s * .05, y - s); g.fill();
  g.fillStyle = inner; g.beginPath(); g.moveTo(x + s * .05, y - s * .12); g.bezierCurveTo(x + s * .4, y + s * .25, x + s * .28, y + s * .68, x, y + s * .7); g.bezierCurveTo(x - s * .3, y + s * .66, x - s * .28, y + s * .28, x + s * .05, y - s * .12); g.fill();
};
export function makeMats() {
  const S = (o) => new THREE.MeshStandardMaterial(o), rm = rough(120, 90), rm2 = rough(170, 90);
  const m = {
    red: S({ map: flat('#a80d14', 240), roughnessMap: rm, roughness: .72, metalness: .45, envMapIntensity: 1.3 }),
    blue: S({ map: flat('#0d2f9e', 280), roughnessMap: rm, roughness: .72, metalness: .5, envMapIntensity: 1.3 }),
    black: S({ map: flat('#24262a', 150), roughnessMap: rm2, roughness: .8, metalness: .6, envMapIntensity: 1.1 }),
    steel: S({ map: flat('#a9adb3', 160), roughnessMap: rm, roughness: .62, metalness: .92, envMapIntensity: 1.35 }),
    hammer: S({ map: flat('#c9c9c6', 260), roughnessMap: rm, roughness: .58, metalness: .9, envMapIntensity: 1.5 }),
    copper: S({ map: flat('#a5714b', 90), roughness: .4, metalness: .9 }),
    white: S({ map: flat('#e6e6e2', 90), roughness: .42, metalness: .15 }),
    rubber: S({ color: 0x17181a, roughness: .93, metalness: 0 }),
    rimR: S({ map: flat('#b4b6ba', 80), roughness: .38, metalness: .95, envMapIntensity: 1.4 }), rimB: S({ map: flat('#1238b4', 110), roughness: .36, metalness: .7, envMapIntensity: 1.4 }),
    hose: S({ color: 0xc3141c, roughness: .3, metalness: .1 }), cable: S({ color: 0x0c0d0f, roughness: .55, metalness: .1 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(.12, .55, 2.6) }), ledR: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, .12, .06) }), lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) })
  };
  m.ice = S({ color: 0xbfeaff, emissive: 0x1b6fb0, emissiveIntensity: .55, roughness: .12, metalness: .08, envMapIntensity: 1.7, flatShading: true, transparent: true, opacity: .9 });
  const burst = canvas(1024, 512, (g, w, h) => { g.fillStyle = '#ddd8cf'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h * 1.3; g.fillStyle = '#c3141b'; for (let i = 0; i < 6; i++) { const a = Math.PI + (i + .22) * Math.PI / 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 1300, cy + Math.sin(a) * 1300); g.lineTo(cx + Math.cos(a + .28) * 1300, cy + Math.sin(a + .28) * 1300); g.fill(); } wear(g, w, h, 420, 'rgba(120,120,122,'); const f = g.createLinearGradient(0, h * .72, 0, h); f.addColorStop(0, 'rgba(60,58,56,0)'); f.addColorStop(1, 'rgba(60,58,56,.75)'); g.fillStyle = f; g.fillRect(0, 0, w, h); });
  const plowB = canvas(1024, 512, (g, w, h) => { g.fillStyle = '#0d2f9e'; g.fillRect(0, 0, w, h); g.fillStyle = '#26282d'; g.beginPath(); g.moveTo(w * .36, 0); g.lineTo(w * .64, 0); g.lineTo(w * .68, h); g.lineTo(w * .32, h); g.fill(); g.strokeStyle = '#8b9097'; g.lineWidth = 7; for (const x of [.34, .66]) { g.beginPath(); g.moveTo(w * (.5 + (x - .5) * .88), 0); g.lineTo(w * (.5 + (x - .5) * 1.13), h); g.stroke(); } wear(g, w, h, 520); const f = g.createLinearGradient(0, h * .6, 0, h); f.addColorStop(0, 'rgba(170,172,178,0)'); f.addColorStop(1, 'rgba(170,172,178,.7)'); g.fillStyle = f; g.fillRect(0, 0, w, h); });
  m.burst = S({ map: tex(burst), roughness: .5, metalness: .45, side: THREE.DoubleSide, envMapIntensity: 1.2 }); m.plowB = S({ map: tex(plowB), roughness: .42, metalness: .6, side: THREE.DoubleSide, envMapIntensity: 1.3 });
  const flake = (g, x, y, s, col) => { g.strokeStyle = col; g.lineWidth = s * .17; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.translate(x, y); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s); g.moveTo(-s * .3, -s * .86); g.lineTo(0, -s * .56); g.lineTo(s * .3, -s * .86); g.stroke(); g.restore(); } };
  const label = (bg, a, b, stripe, ice) => S({ map: tex(canvas(1024, 512, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = stripe; g.fillRect(0, h * .13, w, 22); g.fillRect(0, h * .83, w, 22); for (const x of [0, .25, .5, .75, 1]) { g.save(); g.translate(w * x, h / 2); g.rotate(Math.PI / 2); g.scale(.86, 1); ice ? flake(g, 0, 0, 86, a) : flame(g, 0, 0, 92, a, b); g.restore(); } wear(g, w, h, 130); })), roughness: .34, metalness: .35, envMapIntensity: 1.3 });
  m.tankR = label('#b80f16', '#f3efe8', '#b80f16', '#1b1c1f'); m.tankB = label('#e9e9e5', '#1646d8', '#7db4ff', '#1646d8', true);
  return m;
}
