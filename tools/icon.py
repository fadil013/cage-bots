import sys, os, math
from PIL import Image, ImageDraw, ImageFilter
res = sys.argv[1]; S = 1024
def bg():
    a = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(a)
    for y in range(S): t = y / S; d.line([(0, y), (S, y)], fill=(int(200 - 90 * t), int(30 - 14 * t), int(24 - 8 * t), 255))
    b = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(b)
    for y in range(S): t = y / S; d.line([(0, y), (S, y)], fill=(int(40 - 30 * t), int(120 - 80 * t), int(255 - 100 * t), 255))
    m = Image.new('L', (S, S)); ImageDraw.Draw(m).polygon([(600, 0), (S, 0), (S, S), (424, S)], fill=255); a.paste(b, (0, 0), m)
    ImageDraw.Draw(a).line([(600, -10), (424, S + 10)], fill='white', width=16); return a
def flame(d, x, y, s, c):
    pts = []; P = [((0, -1.25), (.12, -.7), (.78, -.45), (.78, .28)), ((.78, .28), (.78, .85), (.35, 1.05), (0, 1.05)), ((0, 1.05), (-.4, 1.05), (-.78, .8), (-.78, .25)), ((-.78, .25), (-.78, -.1), (-.55, -.3), (-.45, -.62)), ((-.45, -.62), (-.25, -.5), (-.18, -.35), (-.15, -.2)), ((-.15, -.2), (.05, -.45), (.1, -.85), (0, -1.25))]
    for a, b, c1, e in P:
        for i in range(24): t = i / 24; pts.append(tuple(s * ((1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c1[k] + t ** 3 * e[k]) + (x, y)[k] for k in (0, 1)))
    d.polygon(pts, fill=c)
def fg():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); flame(d, 372, 520, 176, (90, 8, 0, 255)); flame(d, 372, 520, 162, (255, 128, 18, 255)); flame(d, 372, 570, 108, (255, 214, 64, 255)); flame(d, 372, 610, 58, (255, 250, 220, 255))
    h = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(h); d.rounded_rectangle([628, 400, 684, 760], 18, fill=(222, 232, 246, 255), outline=(8, 24, 80, 255), width=12)
    d.polygon([(520, 300), (560, 270), (752, 270), (792, 300), (792, 420), (752, 452), (560, 452), (520, 420)], fill=(150, 222, 255, 255), outline=(8, 24, 80, 255), width=12); d.polygon([(560, 290), (690, 290), (610, 432), (548, 412), (548, 308)], fill=(226, 247, 255, 255))
    for x in (550, 596, 716, 756): d.polygon([(x - 17, 450), (x + 17, 450), (x, 512)], fill=(150, 222, 255, 255), outline=(8, 24, 80, 255), width=7)
    im.alpha_composite(h.rotate(-14, center=(656, 520), resample=Image.BICUBIC)); sh = Image.new('RGBA', (S, S), (0, 0, 0, 0)); sh.paste((0, 0, 0, 130), (0, 14), im.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(14)); sh.alpha_composite(im); return sh
b, f = bg(), fg(); full = b.copy(); full.alpha_composite(f); crop = full.crop((150, 150, 874, 874))
for n, k in [('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)]:
    d = os.path.join(res, 'mipmap-' + n); a, l = int(108 * k), int(48 * k); b.resize((a, a), Image.LANCZOS).save(d + '/ic_launcher_background.png'); f.resize((a, a), Image.LANCZOS).save(d + '/ic_launcher_foreground.png')
    for fn, r in [('ic_launcher.png', 150), ('ic_launcher_round.png', 362)]: m = Image.new('L', crop.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, 723, 723], r, fill=255); o = Image.new('RGBA', crop.size); o.paste(crop, (0, 0), m); o.resize((l, l), Image.LANCZOS).save(d + '/' + fn)
crop.resize((512, 512), Image.LANCZOS).save(os.path.join(res, '../../../../icon-512.png'))
