# Makes every sound from maths (no recordings) and writes src/sounds.js
import numpy as np, base64, io, wave, os
SR = 22050; rng = np.random.default_rng(5)
def lp(x, f):  # simple FFT filters
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (fr / f) ** 4), len(x))
def bp(x, lo, hi):
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR) + 1e-3; return np.fft.irfft(X / np.sqrt(1 + (fr / hi) ** 6) / np.sqrt(1 + (lo / fr) ** 6), len(x))
def env(n, a, r): e = np.ones(n); A = int(a * SR); Rr = int(r * SR); e[:A] = np.linspace(0, 1, A) ** 1.5; e[-Rr:] *= np.linspace(1, 0, Rr) ** 1.6; return e
def claps(sec, count, loop, dens=None):
    n = int(sec * SR); out = np.zeros(n); m = int(.05 * SR)
    for _ in range(count): p = int(rng.uniform(0, sec) * SR) if dens is None else int(dens() * SR); s = bp(rng.standard_normal(m), 700, 3200) * np.exp(-np.arange(m) / SR * 95) * rng.uniform(.2, 1); idx = p + np.arange(m); np.add.at(out, idx % n if loop else np.clip(idx, 0, n - 1), s)
    return out
def hall(x, loop=False, wet=.45):  # echo of a big hall
    m = int(1.3 * SR); ir = lp(rng.standard_normal(m), 3400) * np.exp(-np.arange(m) / SR * 4.2); ir /= np.sqrt((ir ** 2).sum()); L = len(x); N = L if loop else L + m; w = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir[:N], N), N)[:L]; return x * (1 - wet) + w * wet
def ring(sec, parts, seedshift=1): t = np.arange(int(sec * SR)) / SR; return sum(a * np.sin(2 * np.pi * f * seedshift * t + rng.uniform(0, 6)) * np.exp(-t * d) for f, a, d in parts)
def noise(sec): return rng.standard_normal(int(sec * SR))
def dec(x, d): return x * np.exp(-np.arange(len(x)) / SR * d)
def loopify(x, f=.25): m = int(f * SR); k = np.linspace(0, 1, m); y = x[:-m].copy(); y[:m] = y[:m] * np.sqrt(k) + x[-m:] * np.sqrt(1 - k); return y
S = {}
nn = lambda x: x / np.abs(x).max()
# The crowd is a roar: thousands of people blur into shaped noise, so no single voice can be heard
def roar(sec, count, centre, length, start, glide=0.0, loop=False):
    n = int(sec * SR); out = np.zeros(n); src = rng.standard_normal(int(6 * SR))
    for _ in range(count):  # each grain is a breathy group of people with its own mouth shape
        m = int(rng.uniform(*length) * SR); c = centre * rng.uniform(.72, 1.35); q = rng.integers(0, len(src) - m); x = src[q:q + m]
        lo = bp(x, c * .6, c * 1.3) + .5 * bp(x, c * 1.7, c * 2.6) + .13 * bp(x, 2300, 4200)
        if glide: k = np.linspace(0, 1, m); c2 = c * (1 + glide); lo = lo * (1 - k) + k * (bp(x, c2 * .6, c2 * 1.3) + .5 * bp(x, c2 * 1.7, c2 * 2.6) + .13 * bp(x, 2300, 4200))
        lo = lo * np.sin(np.pi * np.linspace(0, 1, m) ** .7) ** 1.3 * rng.uniform(.4, 1); p = int(rng.uniform(*start) * SR); idx = p + np.arange(m)
        if loop: np.add.at(out, idx % n, lo)
        else: idx = idx[idx < n]; out[idx] += lo[:len(idx)]
    return out
def shape(sec, up, hold): k = np.arange(int(sec * SR)) / SR; return np.minimum(1, k / up) ** 1.4 * np.where(k < hold, 1, np.clip(1 - (k - hold) / (sec - hold), 0, 1) ** 2)
S['crowd'] = (hall(nn(roar(8, 150, 520, (1.2, 3.2), (0, 8), 0, True)) + .16 * nn(claps(8, 420, True)), True, .5), .75)
S['cheer'] = (hall((nn(roar(3.8, 120, 780, (1.2, 2.6), (0, 1.6), .15)) + .32 * nn(claps(3.8, 900, False, lambda: .2 + rng.uniform(0, 1) * 3.3))) * shape(3.8, .22, 1.7), False, .5) * shape(3.8, .02, 2.6), .95)
S['ooh'] = (hall(nn(roar(2.4, 80, 470, (1.0, 1.7), (0, .25), -.25)) * shape(2.4, .12, .8), False, .5) * shape(2.4, .02, 1.5), .9)
S['aww'] = (hall(nn(roar(2.7, 80, 560, (1.3, 2.0), (0, .3), -.4)) * shape(2.7, .2, .9), False, .5) * shape(2.7, .02, 1.7), .8)
S['clap'] = (hall(nn(claps(.5, 150, False, lambda: abs(rng.normal(.03, .02)))) , False, .4), .8)
S['clang'] = (nn(ring(1.1, [(212, 1, 7), (347, .9, 6), (563, .8, 7), (911, .7, 8), (1433, .55, 10), (2210, .4, 13), (3170, .3, 17)]) + 1.6 * dec(noise(1.1), 55) + 1.1 * ring(1.1, [(62, 1.4, 11)])), .95)
S['slam'] = (nn(ring(1.2, [(48, 2.2, 6), (71, 1.2, 8), (155, .7, 10), (420, .35, 13), (830, .25, 17)]) + 1.3 * lp(dec(noise(1.2), 14), 900)), .95)
S['crash'] = (nn(ring(1.0, [(133, 1, 9), (287, .8, 9), (701, .6, 11), (1190, .5, 13), (1877, .4, 15)]) + 1.5 * bp(dec(noise(1.0), 16), 200, 4200) + ring(1.0, [(55, 1.3, 9)])), .9)
b = noise(2.6); S['boom'] = (nn(np.tanh(3 * (nn(lp(dec(b, 2.6), 420)) + .8 * nn(ring(2.6, [(38, 1, 3), (52, .8, 4)])) + .35 * nn(bp(dec(noise(2.6), 7), 500, 4500))))), .98)
fl = noise(2.2); f = nn(bp(fl, 70, 900)) * (1 + .35 * nn(lp(noise(2.2), 14))) + .22 * nn(bp(noise(2.2), 1500, 5200)); S['flame'] = (nn(loopify(f)), .8)
t = np.arange(int(1.25 * SR)) / SR; S['motor'] = (nn(loopify(sum(np.sin(2 * np.pi * 64 * h * t + np.sin(2 * np.pi * 8 * t) * .3) / h ** .8 for h in range(1, 14)) + .5 * bp(noise(1.25), 500, 2600))), .7)
S['saw'] = (nn(loopify(sum(np.sin(2 * np.pi * (430 * h) * t) / h for h in range(1, 8)) * (1 + .4 * np.sin(2 * np.pi * 40 * t)) + .8 * bp(noise(1.25), 2200, 7000))), .6)
S['bell'] = (nn(ring(1.9, [(740, 1, 2.6), (1484, .7, 3.4), (2230, .5, 4.5), (3110, .35, 6), (4005, .2, 8)]) + .5 * dec(noise(1.9), 120)), .8)
h = np.arange(int(1.5 * SR)) / SR; S['horn'] = (nn(np.tanh(2.2 * sum(np.sin(2 * np.pi * f0 * k * h) / k for f0 in (233, 294, 349) for k in range(1, 7))) * env(len(h), .02, .35)), .6)
S['servo'] = (nn(np.sin(2 * np.pi * np.cumsum(np.linspace(240, 720, int(.26 * SR))) / SR) * .6 + .4 * bp(noise(.26)[:int(.26 * SR)], 900, 3000)) * env(int(.26 * SR), .02, .08), .5)
S['dash'] = (nn(bp(noise(.6), 150, 1800) * env(int(.6 * SR), .05, .5) + .6 * np.sin(2 * np.pi * np.cumsum(np.linspace(70, 210, int(.6 * SR))) / SR) * env(int(.6 * SR), .05, .3)), .8)
S['click'] = (nn(ring(.09, [(900, 1, 50), (1700, .5, 70)])), .5)
zt = np.arange(int(.34 * SR)) / SR; S['zap'] = (nn(np.tanh(3 * np.sin(2 * np.pi * np.cumsum(1900 * np.exp(-zt * 9) + 180) / SR)) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 63 * zt + 9 * zt * noise(.34)[:len(zt)] * .05))) * np.exp(-zt * 9) + .7 * bp(noise(.34)[:len(zt)], 2500, 8000) * np.exp(-zt * 13)), .7)
S['shot'] = (nn(ring(.7, [(62, 2.2, 9), (118, 1.1, 12), (240, .5, 18)]) + 1.8 * lp(dec(noise(.7), 20), 1500) + .5 * dec(noise(.7), 80)), .9)
out = {}
for k, (x, g) in S.items():
    b = io.BytesIO(); w = wave.open(b, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((nn(x) * g * 32000).astype('<i2').tobytes()); w.close(); out[k] = base64.b64encode(b.getvalue()).decode()
    print(k, round(len(x) / SR, 2), 'rms', round(float(np.sqrt((nn(x) ** 2).mean())), 3))
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'sounds.js'); open(p, 'w', newline='\n').write('// made by tools/sounds.py\nexport default ' + __import__('json').dumps(out) + ';\n'); print(os.path.getsize(p) // 1024, 'KB')
