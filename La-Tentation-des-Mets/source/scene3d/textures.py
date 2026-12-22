"""Textures procédurales (numpy) : parquet, chêne, cuir, enduit, bitume, tableaux, menus."""
import numpy as np, os, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as ndi

from chemins import SITE, TEX as OUT, police


def save(a, name, q=92):
    a = np.clip(a, 0, 1)
    im = Image.fromarray((a * 255 + .5).astype(np.uint8))
    im.save(OUT + name + '.png')
    return im


def tile_noise(h, w, fy, fx, seed, octaves=1, gain=.5):
    """Bruit lissé, périodique (tuilable). fy, fx : cellules par axe."""
    out = np.zeros((h, w)); amp = 1; tot = 0
    rs = np.random.RandomState(seed)
    for o in range(octaves):
        gy, gx = max(1, int(fy * 2 ** o)), max(1, int(fx * 2 ** o))
        g = rs.rand(gy, gx)
        y = np.arange(h) * gy / h; x = np.arange(w) * gx / w
        y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int)
        ty = y - y0; tx = x - x0
        ty = ty * ty * ty * (ty * (ty * 6 - 15) + 10); tx = tx * tx * tx * (tx * (tx * 6 - 15) + 10)
        a = g[np.ix_(y0 % gy, x0 % gx)]; b = g[np.ix_(y0 % gy, (x0 + 1) % gx)]
        c = g[np.ix_((y0 + 1) % gy, x0 % gx)]; d = g[np.ix_((y0 + 1) % gy, (x0 + 1) % gx)]
        out += amp * ((a * (1 - tx) + b * tx) * (1 - ty)[:, None] + (c * (1 - tx) + d * tx) * ty[:, None])
        tot += amp; amp *= gain
    return out / tot


def srgb(hexv):
    h = hexv.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.


def ramp(t, stops):
    t = np.clip(t, 0, 1)
    xs = [s[0] for s in stops]
    cs = np.array([srgb(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1)


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def wood_grain(h, w, seed, length_axis=1, rings=7, warp=.35):
    """Fil du bois le long de l'axe horizontal ; renvoie 0..1 (foncé -> clair)."""
    n1 = tile_noise(h, w, 3, 1, seed, 3)
    n2 = tile_noise(h, w, 10, 2, seed + 1, 3)
    y = np.linspace(0, 1, h, endpoint=False)[:, None]
    phase = (y * rings + (n1 - .5) * rings * warp * 2.2 + (n2 - .5) * .5)
    ring = .5 + .5 * np.sin(phase * 2 * np.pi)
    ring = ring ** 1.5
    fine = tile_noise(h, w, h // 3, 5, seed + 2, 2)
    mid = tile_noise(h, w, h // 12, 4, seed + 3, 2)
    pores = tile_noise(h, w, h // 2, 24, seed + 4, 1)
    pores = np.clip((pores - .74) * 5, 0, 1)
    v = .42 * ring + .28 * fine + .30 * mid
    return v, pores


# ------------------------------------------------------------------ parquet (carrelage imitation bois)
def floor():
    N = 2048
    planks_y = 12              # 12 lames de 20 cm => tuile 2,4 m
    L = 2                      # 2 lames de 1,2 m
    ph = N // planks_y
    rs = np.random.RandomState(5)
    img = np.zeros((N, N, 3)); H = np.zeros((N, N)); R = np.zeros((N, N))
    pal = [('#5d5046', '#9c8c7b'), ('#4f443c', '#8a7a69'), ('#6b5c4e', '#ab9a86'), ('#594b40', '#94806b'),
           ('#64574c', '#a39485'), ('#4a4039', '#7f7163'), ('#705f4f', '#b09c84')]
    y0s = np.linspace(0, N, planks_y + 1).astype(int)
    for r in range(planks_y):
        y0, y1 = y0s[r], y0s[r + 1]
        off = int(((r * .37) % 1) * N / L)
        for c in range(L):
            pw = N // L
            v, pores = wood_grain(y1 - y0, pw, 100 + r * 17 + c * 31, rings=2.2 + rs.rand() * 2.4, warp=.5)
            lo, hi = pal[rs.randint(len(pal))]
            tone = rs.uniform(-.05, .05)
            blot = tile_noise(y1 - y0, pw, 2, 5, 900 + r * 5 + c, 3)
            t = np.clip(v * .8 + (blot - .5) * .75 + .12, 0, 1)
            col = ramp(t, [(0, lo), (1, hi)]) + tone
            col = col * (1 - pores[..., None] * .32)
            # noeuds
            for _ in range(rs.randint(0, 3)):
                cy, cx = rs.uniform(.25, .75) * (y1 - y0), rs.uniform(.1, .9) * pw
                yy, xx = np.mgrid[0:y1 - y0, 0:pw]
                d = np.sqrt(((yy - cy) / 9) ** 2 + ((xx - cx) / 20) ** 2)
                k = np.exp(-d ** 2)
                col = col * (1 - .55 * k[..., None])
            xs = (np.arange(pw) + off + c * pw) % N
            hgt = .75 + .18 * v - .25 * pores
            e = 4
            edge = np.ones((y1 - y0, pw))
            yy = np.minimum(np.arange(y1 - y0), np.arange(y1 - y0)[::-1])
            xx = np.minimum(np.arange(pw), np.arange(pw)[::-1])
            edge = np.clip(np.minimum(yy[:, None], xx[None, :]) / e, 0, 1)
            col = col * (.34 + .66 * edge[..., None] ** .7)
            img[y0:y1][:, xs] = col
            H[y0:y1][:, xs] = hgt * (.35 + .65 * edge)
            R[y0:y1][:, xs] = .42 + .22 * (1 - v) + .25 * (1 - edge) + (blot - .5) * .2
    save(img, 'floor'); save(normal_from_height(ndi.gaussian_filter(H, .8, mode='wrap'), 3.0), 'floor_n')
    save(np.clip(R, 0, 1), 'floor_r')


# ------------------------------------------------------------------ chêne des tables
def oak():
    N = 1024
    v, pores = wood_grain(N, N, 42, rings=9, warp=.62)
    blot = tile_noise(N, N, 3, 2, 77, 4)
    t = np.clip(v * .85 + (blot - .5) * .6 + .06, 0, 1)
    col = ramp(t, [(0, '#75502f'), (.35, '#8d6540'), (.7, '#a57a51'), (1, '#b98f66')])
    col *= (1 - pores[..., None] * .28)
    rs = np.random.RandomState(3)
    yy, xx = np.mgrid[0:N, 0:N]
    for _ in range(7):
        cy, cx, s = rs.uniform(0, N), rs.uniform(0, N), rs.uniform(7, 15)
        for oy in (-N, 0, N):
            for ox in (-N, 0, N):
                d = np.sqrt(((yy - cy - oy) / s) ** 2 + ((xx - cx - ox) / (s * 2.1)) ** 2)
                if d.min() > 4: continue
                col *= (1 - .62 * np.exp(-d ** 2)[..., None])
                col *= (1 - .10 * (np.sin(d * 5) * .5 + .5)[..., None] * np.exp(-(d / 2.6) ** 2)[..., None])
    save(col, 'oak')
    H = v * .6 - pores * .5
    save(normal_from_height(ndi.gaussian_filter(H, .7, mode='wrap'), 1.6), 'oak_n')
    # chêne clair / doré des menuiseries
    v2, p2 = wood_grain(512, 512, 142, rings=6, warp=.35)
    b2 = tile_noise(512, 512, 2, 2, 9, 3)
    c2 = ramp(np.clip(v2 * .7 + (b2 - .5) * .4 + .15, 0, 1), [(0, '#a8763a'), (.5, '#c59450'), (1, '#dbb173')])
    c2 = ramp(np.clip(v2 * .7 + (b2 - .5) * .4 + .15, 0, 1), [(0, '#8d6c3d'), (.5, '#ad8a53'), (1, '#c9a86f')])
    c2 *= (1 - p2[..., None] * .2); save(c2, 'gold_wood')
    v3, p3 = wood_grain(512, 512, 242, rings=5, warp=.3)
    c3 = ramp(np.clip(v3 * .6 + (b2 - .5) * .3 + .2, 0, 1), [(0, '#b3916d'), (.5, '#cbab86'), (1, '#dcc09d')])
    c3 *= (1 - p3[..., None] * .16); save(c3, 'oak_light')


# ------------------------------------------------------------------ cuir cognac
def leather():
    """Cuir lisse : grain très fin, légères variations de patine."""
    N = 512; rs = np.random.RandomState(8)
    f = rs.rand(N, N); g = ndi.gaussian_filter(f, 1.0, mode='wrap') - ndi.gaussian_filter(f, 2.6, mode='wrap'); g /= g.std()
    big = tile_noise(N, N, 3, 3, 11, 4)
    save(normal_from_height(np.clip(.5 + g * .16, 0, 1) + big * .3, 1.2), 'leather_n')
    t2 = np.clip(.5 + (big - big.mean()) * .42 + g * .030, 0, 1)
    col = ramp(t2, [(0, '#5a3822'), (.5, '#7f5437'), (1, '#9b6a48')])
    save(col, 'leather')


# ------------------------------------------------------------------ enduit peint (façade / murs)
def plaster():
    N = 512
    h = .6 * tile_noise(N, N, 40, 40, 21, 3) + .4 * tile_noise(N, N, 6, 6, 22, 3)
    save(normal_from_height(ndi.gaussian_filter(h, 1.0, mode='wrap'), 5), 'plaster_n')
    big = tile_noise(N, N, 3, 3, 23, 5)
    fine = tile_noise(N, N, 90, 90, 24, 2)
    g = .90 + (big - .5) * .16 + (fine - .5) * .06
    save(np.repeat(g[..., None], 3, 2), 'paint')


# ------------------------------------------------------------------ bitume et trottoir mouillés
def asphalt():
    N = 1024
    rs = np.random.RandomState(31)
    speck = ndi.gaussian_filter(rs.rand(N, N), .9, mode='wrap'); speck = (speck - speck.min()) / np.ptp(speck)
    big = tile_noise(N, N, 4, 4, 32, 5)
    g = .16 + speck * .16 + (big - .5) * .10
    col = np.stack([g * .98, g * 1.0, g * 1.05], -1)
    save(col, 'asphalt')
    save(normal_from_height(ndi.gaussian_filter(speck, .8, mode='wrap'), 3.5), 'asphalt_n')
    pud = tile_noise(N, N, 5, 5, 34, 5, .55)
    m = np.clip((pud - .47) * 7, 0, 1)          # 1 = flaque
    r = .78 - .70 * m + (speck - .5) * .12 * (1 - m)
    save(np.clip(r, .04, 1), 'asphalt_r')


# ------------------------------------------------------------------ tableau géométrique bleu/or/blanc
def abstract():
    S = 1024
    im = Image.new('RGB', (S, S), '#e9e4da'); d = ImageDraw.Draw(im)
    navy, gold, ochre, grey, white = '#1c2140', '#c6992f', '#a97a1f', '#8b93ab', '#efeae0'
    d.rectangle([0, 0, S, S], fill=white)
    d.pieslice([-460, -420, 520, 560], 0, 90, fill=gold)
    d.rectangle([500, 0, S, 520], fill=navy)
    d.pieslice([330, -180, 860, 350], 0, 180, fill=white)
    d.pieslice([-300, 330, 520, 1150], 270, 360, fill=navy)
    d.pieslice([-180, 450, 400, 1030], 270, 360, fill=grey)
    d.pieslice([560, 420, 1420, 1280], 180, 270, fill=ochre)
    d.pieslice([700, 560, 1300, 1160], 180, 270, fill=white)
    d.pieslice([200, 760, 760, 1320], 180, 360, fill=gold)
    d.pieslice([330, 890, 630, 1190], 180, 360, fill=navy)
    a = np.asarray(im).astype(float) / 255
    n = tile_noise(S, S, 5, 5, 51, 5); f = tile_noise(S, S, 200, 200, 52, 2)
    a = a * (.86 + n[..., None] * .2 + (f[..., None] - .5) * .08)
    save(a, 'abstract')


# ------------------------------------------------------------------ panneau « menu » affiché dehors + menu posé sur table
def fnt(f, s): return ImageFont.truetype(police(f), s)


def center(d, y, txt, font, fill, W, spacing=0):
    if spacing:
        w = sum(d.textlength(c, font=font) + spacing for c in txt) - spacing
        x = (W - w) / 2
        for c in txt:
            d.text((x, y), c, font=font, fill=fill); x += d.textlength(c, font=font) + spacing
    else:
        w = d.textlength(txt, font=font); d.text(((W - w) / 2, y), txt, font=font, fill=fill)


def tm_mark(d, x, y, s, fill, width=None):
    """Signature « Tm » (tracé vectorisé du logo) dessinée en polyligne."""
    from tm import strokes
    for st in strokes():
        pts = [(x + (px - 300) * s, y + (py - 230) * s) for px, py in st]
        w = max(1, int(round((width or 29) * s)))
        d.line(pts, fill=fill, width=w, joint='curve')
        for p in (pts[0], pts[-1]):
            r = w / 2; d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=fill)


def menu_page(name, title, price, blocks, W=768, H=1080):
    im = Image.new('RGB', (W, H), '#fbf9f3'); d = ImageDraw.Draw(im)
    navy, ink, gold = '#1a2766', '#23263a', '#c8923f'
    y = 74
    center(d, y, title, fnt('Arapey.ttf', 70), navy, W, 3); y += 104
    for p in price:
        center(d, y, p, fnt('Lora-Italic.ttf', 24), ink, W); y += 38
    y += 18
    for b in blocks:
        kind, txt = b
        if kind == 'h':
            y += 10; center(d, y, txt, fnt('Arapey-Italic.ttf', 38), navy, W, 2); y += 56
        elif kind == 't':
            center(d, y, txt, fnt('Lora-600.ttf', 20), ink, W, 3); y += 32
        elif kind == 'p':
            center(d, y, txt, fnt('Lora-Italic.ttf', 18), '#4a4e63', W); y += 40
        elif kind == '-':
            d.line([W / 2 - 100, y + 4, W / 2 + 100, y + 4], fill=gold, width=2); y += 20
    tm_mark(d, W - 150, H - 100, .13, gold, 34)
    im.save(OUT + name + '.png')


def menus():
    menu_page('menu_soir', 'MENU DU SOIR', ['Entrée + Plat ou Plat + Dessert // 32€', 'Entrée + Plat + Dessert // 40€'], [
        ('h', 'ENTRÉES'), ('t', 'CARPACCIO DE SAINT-JACQUES'), ('p', 'Céleri rave confit, pesto de roquette, vinaigrette à l’orange'),
        ('t', 'ŒUF PARFAIT'), ('p', 'Mousseline de potimarron, émulsion chèvre et miel'),
        ('t', 'TARAMA AU BLÉ NOIR'), ('p', 'Pommes, citron confit et lait ribot'), ('-', ''),
        ('h', 'PLATS'), ('t', 'COTRIADE'), ('p', 'Bouillon de légumes et miso, citron confit, dulse'),
        ('t', 'RAVIOLE DE BŒUF'), ('p', 'Sauce au vin rouge, poire conférence, émulsion comté'),
        ('t', 'GNOCCHIS MAISON'), ('p', 'Crémeux d’oignons, parmesan, roquette, noix'), ('-', ''),
        ('h', 'DESSERTS'), ('t', 'MILLE-FEUILLES'), ('p', 'Mille-feuilles vanille-pécan')])
    menu_page('menu_midi', 'MENU DU MIDI', ['Plat unique // 20€', 'Entrée + Plat ou Plat + Dessert // 24€', 'Entrée + Plat + Dessert // 28€'], [
        ('h', 'ENTRÉES'), ('t', 'CÉLERI RAVE'), ('p', 'Vinaigrette à l’orange, roquette et croûtons'),
        ('t', 'VELOUTÉ DE BARBES'), ('p', 'Saint-Jacques, far noir et andouille de Guémené'), ('-', ''),
        ('h', 'PLATS'), ('t', 'FILET DE LIEU JAUNE'), ('p', 'Beurre blanc safrané et légumes de la Ferme du Gouzoug'),
        ('t', 'SUPRÊME DE PINTADE'), ('p', 'Crème d’oignons roses de Roscoff'),
        ('t', 'RAVIOLE DE LÉGUMES'), ('p', 'Émulsion chèvre-miel et cacahuètes torréfiées'), ('-', ''),
        ('h', 'DESSERTS'), ('t', 'TARTELETTE AU CITRON'), ('p', 'Tartelette au citron meringuée')])
    a = Image.open(OUT + 'menu_midi.png'); b = Image.open(OUT + 'menu_soir.png')
    W, H = a.size
    board = Image.new('RGB', (W * 2 + 60, H + 40), '#e9e2d2')
    board.paste(a, (20, 20)); board.paste(b, (W + 40, 20)); board = board.resize((1024, int(1024 * board.size[1] / board.size[0])), Image.LANCZOS)
    board.save(OUT + 'menu_board.png'); print('board', board.size)


# ------------------------------------------------------------------ ciel d'heure bleue (équirectangulaire) + silhouettes de Brest
def sky():
    W, H = 2048, 1024
    v = np.linspace(1, -1, H)[:, None] * np.ones((1, W))      # 1 zénith, -1 nadir
    el = v * 90
    stops = [(-90, '#0a1122'), (-2, '#5b6480'), (0, '#c9a283'), (4, '#a9929a'), (10, '#6d7fa8'), (22, '#3d5a92'), (45, '#22396d'), (90, '#142449')]
    xs = [s[0] for s in stops]; cs = np.array([srgb(s[1]) for s in stops])
    img = np.stack([np.interp(el, xs, cs[:, i]) for i in range(3)], -1)
    # lueur du couchant d'un côté
    az = np.linspace(-180, 180, W)[None, :]
    glow = np.exp(-((az - 60) / 55) ** 2) * np.exp(-np.clip(el, 0, None) / 9)
    img += glow[..., None] * np.array([.34, .17, .05])
    # nuages étirés
    n = tile_noise(H, W, 26, 8, 61, 5); n2 = tile_noise(H, W, 9, 4, 62, 4)
    c = np.clip((n * .65 + n2 * .45 - .56) * 4.2, 0, 1) * np.clip((el - 1.5) / 10, 0, 1) * np.clip(1 - el / 80, 0, 1)
    cc = np.array([.44, .46, .60]) * (1 - glow[..., None]) + np.array([.95, .62, .46]) * glow[..., None]
    img = img * (1 - c[..., None] * .5) + cc * c[..., None] * .5
    save(img, 'sky')


def site():
    """Versions WebP chargées par la page."""
    for src, dst, taille, q, gris in (('floor', 'sol', 2048, 76, 0), ('floor', 'sol-m', 1024, 80, 0), ('oak', 'chene', 1024, 80, 0), ('oak_light', 'chene-clair', 512, 80, 0), ('gold_wood', 'bois-dore', 512, 80, 0), ('leather', 'cuir', 512, 84, 0),
                                      ('asphalt', 'bitume', 512, 82, 0), ('asphalt_r', 'flaques', 512, 82, 1), ('paint', 'peinture', 512, 85, 1), ('abstract', 'tableau-geometrique', 512, 82, 0), ('menu_board', 'porte-menu', None, 84, 0), ('menu_soir', 'carte-table', (768, 1080), 84, 0), ('sky', 'ciel', (2048, 1024), 88, 0)):
        if not os.path.exists(f'{OUT}{src}.png'): continue
        im = Image.open(f'{OUT}{src}.png').convert('L' if gris else 'RGB')
        if taille: im = im.resize(taille if isinstance(taille, tuple) else (taille, taille), Image.LANCZOS)
        im.save(f'{SITE}3d/{dst}.webp', 'WEBP', quality=q, method=6); print(dst, im.size, os.path.getsize(f'{SITE}3d/{dst}.webp') // 1024, 'Ko')


if __name__ == '__main__':
    import sys, time   # « python textures.py menus » : seulement les menus de la 3D
    for f in (floor, oak, leather, plaster, asphalt, abstract, menus, sky):
        if sys.argv[1:] and f.__name__ not in sys.argv[1:]: continue
        t = time.time(); f(); print(f.__name__, round(time.time() - t, 1), 's', flush=True)
    site()
