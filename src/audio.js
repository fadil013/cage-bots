import data from './sounds.js';
let ac = null, master, buf = {}, loops = {}, ready = false, muted = false;
const last = {};
export const Sound = {
  start() { // safe to call again and again
    try {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 5; this.out = ac.createGain(); this.out.gain.value = muted ? 0 : 1; master.connect(this.out); this.out.connect(ac.destination);
        Promise.all(Object.keys(data).map(k => { const s = atob(data[k]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return ac.decodeAudioData(a.buffer).then(b => { buf[k] = b; }); })).then(() => { ready = true; for (const k of ['crowd', 'flame', 'motor', 'saw', 'motor2']) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k === 'motor2' ? 'motor' : k]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(master); s.start(); loops[k] = { s, g }; } }); }
      if (ac.state === 'suspended' && !document.hidden) ac.resume();
    } catch (e) {}
  },
  play(k, v = 1, rate = 1, gap = .05) { if (!ready || ac.state !== 'running' || muted) return; const n = ac.currentTime; if (n - (last[k] || -9) < gap) return; last[k] = n; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.playbackRate.value = rate * (.96 + Math.random() * .08); g.gain.value = v; s.connect(g); g.connect(master); s.start(); },
  loop(k, v, rate) { const l = loops[k]; if (!l) return; l.g.gain.setTargetAtTime(v, ac.currentTime, .08); if (rate) l.s.playbackRate.setTargetAtTime(rate, ac.currentTime, .08); },
  mute(m) { muted = m; if (this.out) this.out.gain.value = m ? 0 : 1; }, sleep(z) { if (ac) z ? ac.suspend() : ac.resume(); }, get ready() { return ready; }, get state() { return ac ? ac.state : 'none'; }
};
