"""Mobilier et accessoires (géométries locales en mètres, posées sur z = 0)."""
from b3d import *
import tm

OAK_T = .036


def chair():
    """Fauteuil coque en cuir cognac, pieds fuselés noirs. L'assise regarde vers -Y (dossier côté +Y)."""
    nth = 25; ths = np.linspace(-112, 112, nth)
    prof = []                                   # (épaisseur 0 ext -> 1 int, hauteur 0..1)
    for h in (0, .3, .6, .86): prof.append((0., h))
    prof += [(.08, .955), (.32, 1.0), (.68, 1.0), (.92, .955)]
    for h in (.8, .52, .28): prof.append((1., h))
    P, F = [], []; k = len(prof)
    for i, th in enumerate(ths):
        t = rad(th); e = abs(th) / 112
        ztop = .815 - .135 * smoothstep(.28, 1.0, e)
        zbot = .345
        end = 1 - .72 * max(0, (e - .93) / .07) ** 2
        for w, h in prof:
            z = zbot + (ztop - zbot) * h
            r = .232 + .068 * h ** .8            # coque évasée
            r -= .052 * w * end + .052 * .5 * (1 - end)
            sx, sy = sin(t), cos(t)
            q = 2.5                              # plan en superellipse
            s_ = (abs(sx) ** q + abs(sy) ** q) ** (-1 / q)
            P.append((r * s_ * sx * 1.0, r * s_ * sy * .98 + .005, z))
    for i in range(nth - 1):
        for j in range(k - 1):
            a = i * k + j; F.append([a, a + 1, a + k + 1, a + k])
    F.append([j for j in range(k)][::-1]); F.append([(nth - 1) * k + j for j in range(k)])
    # fond extérieur
    P = np.array(P); shell = (P, F)
    # assise bombée
    n = 26; rows = [(.0, .362), (.86, .362), (.99, .40), (1.0, .435), (.955, .468), (.80, .484), (.45, .492), (.0, .495)]
    Q, G = [], []
    for i in range(n):
        a = 2 * pi * i / n; sx, sy = sin(a), cos(a); q = 3.0
        s_ = (abs(sx) ** q + abs(sy) ** q) ** (-1 / q)
        for r, z in rows:
            Q.append((r * s_ * sx * .228, r * s_ * sy * .236 - .026 * r, z))
    m = len(rows)
    for i in range(n):
        j = (i + 1) % n
        for r in range(m - 1):
            a, b, c, d = i * m + r, j * m + r, j * m + r + 1, i * m + r + 1
            if r == 0: G.append([a, c, d])
            elif r == m - 2: G.append([a, b, d])
            else: G.append([a, b, c, d])
    seat = (np.array(Q), [g[::-1] for g in G])
    legs = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            legs.append(g_tube([(sx * .165, sy * .165, .365), (sx * .215, sy * .225, 0)], [.017, .0105], 7))
    return [(shell, 'leather'), (seat, 'leather'), (g_merge(*legs), 'black')]


def stool():
    seat = g_lathe([(0, .735), (.165, .735), (.18, .75), (.176, .775), (.15, .785), (0, .787)], 18)
    parts = [seat]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(g_tube([(sx * .115, sy * .115, .74), (sx * .2, sy * .2, 0)], .012, 6))
    ring = [(.165 * cos(a) * 1.02, .165 * sin(a) * 1.02, .28) for a in np.linspace(0, 2 * pi, 20, endpoint=False)]
    parts.append(g_tube(ring, .007, 5, closed=True))
    return [(g_merge(*parts), 'black')]


def table_base(h=.70):
    """Piètement bistrot en fonte noire."""
    col = g_lathe([(.034, .10), (.040, .115), (.028, .135), (.022, .20), (.030, .235), (.030, .25), (.021, .275), (.019, .50), (.027, .535), (.019, .56), (.022, h - .03), (.05, h - .015), (.05, h)], 10)
    fs = [col]
    for a in (45, 135, 225, 315):
        c, s_ = cos(rad(a)), sin(rad(a))
        pr = [(.02, .165), (.07, .135), (.13, .075), (.19, .045), (.245, .034), (.285, .012)]
        fs.append(g_tube([(r * c, r * s_, z) for r, z in pr], [.019, .017, .0145, .013, .0125, .012], 6))
    fs.append(g_box(-.16, .16, -.022, .022, h - .006, h)); fs.append(g_box(-.022, .022, -.16, .16, h - .006, h))
    return [(g_merge(*fs), 'black')]


def napkin():
    """Serviette pliée en triangle."""
    t = Polygon([(-.125, -.105), (.125, -.105), (-.125, .125)]).buffer(-.004).buffer(.004, quad_segs=2)
    g = g_merge(g_extrude(t, 'xy', 0, .004), g_extrude(shapely.affinity.scale(t, .985, .985, origin=(-.12, -.1)), 'xy', .004, .007))
    return g


def fork():
    L = .19
    body = [(-.0035, 0), (.0035, 0), (.0042, .03), (.0028, .10), (.0045, .125), (.011, .137), (.0115, .19), (.0085, .19), (.0080, .150), (.0058, .150),
            (.0053, .19), (.0023, .19), (.0018, .150), (-.0018, .150), (-.0023, .19), (-.0053, .19), (-.0058, .150), (-.0080, .150), (-.0085, .19), (-.0115, .19), (-.011, .137), (-.0045, .125), (-.0028, .10), (-.0042, .03)]
    P, F = g_extrude(Polygon(body), 'xy', 0, .002)
    P[:, 2] += .010 * np.sin(np.clip((P[:, 1] - .08) / .11, 0, 1) * pi) * .55
    return P, F


def knife():
    body = Polygon([(-.0045, 0), (.0045, 0), (.0052, .02), (.004, .085), (.0085, .098), (.0098, .15), (.007, .195), (-.001, .208), (-.004, .205), (-.0042, .1)])
    return g_extrude(body, 'xy', 0, .0025)


def wine_glass():
    """Verre à pied (paroi simple, ombrage dédié côté navigateur)."""
    return g_lathe([(0, .0005), (.036, .001), (.0365, .003), (.020, .0055), (.0065, .012), (.0042, .03), (.0038, .075), (.0046, .092), (.012, .100), (.027, .113),
                    (.0385, .132), (.0435, .155), (.0425, .178), (.0375, .200), (.0325, .218)], 28)


def tumbler():
    return g_lathe([(0, .004), (.024, .003), (.031, .010), (.0385, .028), (.0405, .046), (.0385, .066), (.034, .086)], 24)


def bottle(h=.30, r=.037):
    s_ = h / .30
    return g_lathe([(0, .002), (r * .9, .002), (r, .008), (r, .19 * s_), (r * .82, .213 * s_), (.0155, .236 * s_), (.0140, .285 * s_), (.0165, .287 * s_), (.0165, .298 * s_), (0, .30 * s_)], 14)


def bottle_label(h=.30, r=.037):
    s_ = h / .30; n = 10; P, F = [], []
    for i in range(n + 1):
        a = rad(-150 + 120 * i / n)
        for z in (.055 * s_, .135 * s_): P.append(((r + .0008) * cos(a), (r + .0008) * sin(a), z))
    for i in range(n): a = 2 * i; F.append([a, a + 2, a + 3, a + 1])
    return np.array(P), F


def leaf(L=.2, w=.05, bend=.35, n=6):
    P, F = [], []
    for i in range(n + 1):
        t = i / n; ww = w * sin(pi * min(1, t * .92 + .08)) ** .8 * (1 if t < 1 else 0)
        y = L * t; z = L * bend * sin(t * pi * .62) * 1.0
        P += [(-ww / 2, y, z + ww * .12), (0, y, z), (ww / 2, y, z + ww * .12)]
    for i in range(n):
        for j in (0, 1):
            a = i * 3 + j; F.append([a, a + 1, a + 4, a + 3])
    return np.array(P), F


def orchid(rs):
    out = [(g_lathe([(0, 0), (.045, 0), (.052, .01), (.068, .10), (.072, .13), (.066, .132), (.06, .10), (0, .098)], 18), 'potblue')]
    lv = []
    for i, a in enumerate((10, 95, 190, 280, 330)):
        lv.append(g_tr(leaf(.24 + .03 * (i % 2), .065, .42), T(0, 0, .10) @ R('z', a) @ R('x', 12 + 8 * (i % 3))))
    out.append((g_merge(*lv), 'leaf'))
    stem = [(0, 0, .1), (.012, 0, .25), (.02, .01, .40), (.0, .02, .53), (-.05, .02, .60), (-.11, .015, .615)]
    out.append((g_tube(stem, .0035, 5), 'leaf'))
    fl = []
    for (x, y, z) in [(.012, .005, .47), (-.005, .02, .55), (-.05, .02, .59), (-.105, .015, .60), (.0, -.015, .51), (-.075, .0, .565)]:
        d = rs.uniform(0, 360)
        for i in range(5):
            pt = g_tr(leaf(.036, .032, .25, 3), T(x, y, z) @ R('z', -90 + rs.uniform(-25, 25)) @ R('x', 78) @ R('y', i * 72 + d))
            fl.append(pt)
    out.append((g_merge(*fl), 'petal'))
    return out


def bistro_table():
    top = g_lathe([(0, .698), (.293, .698), (.30, .703), (.30, .712), (.294, .716), (0, .716)], 32)
    f = []
    for sy in (-.13, .13):
        f.append(g_tube([(-.24, sy, .69), (.255, sy, .0)], .0085, 6)); f.append(g_tube([(.24, sy * .8, .69), (-.255, sy * .8, .0)], .0085, 6))
    for x, z in ((.24, .02), (-.24, .02), (.22, .66), (-.22, .66)): f.append(g_tube([(x, -.13, z), (x, .13, z)], .006, 5))
    return [(top, 'yellow'), (g_merge(*f), 'yellow')]


def bistro_chair():
    """Chaise pliante ; assise vers -Y."""
    f = []
    for sx in (-.19, .19):
        f.append(g_tube([(sx, .21, .86), (sx, .175, .47), (sx, -.19, .0)], .0085, 6))
        f.append(g_tube([(sx * .9, -.17, .445), (sx * .9, .22, .0)], .0085, 6))
    f.append(g_tube([(-.19, -.13, .075), (.19, -.13, .075)], .006, 5)); f.append(g_tube([(-.17, .165, .065), (.17, .165, .065)], .006, 5))
    for z in (.835, .735): f.append(g_box(-.2, .2, .195 if z > .8 else .185, .209 if z > .8 else .199, z - .025, z + .025))
    for i in range(6): f.append(g_box(-.195, .195, -.185 + i * .062, -.185 + i * .062 + .046, .448, .46))
    return [(g_merge(*f), 'yellow')]


def spot_ring(): return g_lathe([(.036, -.004), (.047, -.005), (.05, -.001), (.05, .0)], 18)
def spot_disc(): return np.array([(0.036 * cos(a), .036 * sin(a), -.0035) for a in np.linspace(0, 2 * pi, 18, endpoint=False)]), [list(range(18))[::-1]]


def signature(h, depth, plane='xz', d0=0.0):
    """Signature « Tm » en relief : hauteur h, coin bas gauche à l'origine (plan XZ, lue depuis -Y)."""
    lines = [LineString(st) for st in tm.strokes(8)]
    g = unary_union([l.buffer(tm.WIDTH / 2, quad_segs=4) for l in lines]).simplify(.6)
    minx, miny, maxx, maxy = g.bounds; k = h / (maxy - miny)
    g = shapely.affinity.affine_transform(g, [k, 0, 0, -k, -minx * k, maxy * k])
    return g_extrude(g, plane, d0 - depth, d0, back=False), (maxx - minx) * k


def signature_poly(h):
    lines = [LineString(st) for st in tm.strokes(8)]
    g = unary_union([l.buffer(tm.WIDTH / 2, quad_segs=4) for l in lines]).simplify(.6)
    minx, miny, maxx, maxy = g.bounds; k = h / (maxy - miny)
    return shapely.affinity.affine_transform(g, [k, 0, 0, -k, -minx * k, maxy * k])


_F = {}


def text_poly(txt, font, cap, spacing=0.0):
    """Texte -> polygone shapely ; cap : hauteur des capitales en mètres."""
    from fontTools.ttLib import TTFont
    from chemins import police
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    if font not in _F: _F[font] = TTFont(police(font))
    f = _F[font]; gs = f.getGlyphSet(); cm = f.getBestCmap(); hm = f['hmtx']
    capu = getattr(f['OS/2'], 'sCapHeight', 0) or 700
    k = cap / capu; x = 0; out = []
    for ch in txt:
        gn = cm.get(ord(ch), 'space'); pen = DecomposingRecordingPen(gs); gs[gn].draw(pen)
        rings, cur, p0 = [], [], None
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'curveTo':
                p = cur[-1]
                for i in range(1, 7):
                    t = i / 6; u = 1 - t
                    cur.append(tuple(u**3*p[j] + 3*u*u*t*a[0][j] + 3*u*t*t*a[1][j] + t**3*a[2][j] for j in (0, 1)))
            elif op == 'qCurveTo':
                pts = list(a); p = cur[-1]
                for i in range(len(pts) - 1):
                    c = pts[i]; e = pts[i + 1] if i == len(pts) - 2 else tuple((c[j] + pts[i + 1][j]) / 2 for j in (0, 1))
                    for q in range(1, 5):
                        t = q / 4; u = 1 - t; cur.append(tuple(u*u*p[j] + 2*u*t*c[j] + t*t*e[j] for j in (0, 1)))
                    p = e
            elif op in ('closePath', 'endPath'):
                if len(cur) > 2: rings.append(cur)
                cur = []
        g = None
        for r in rings:
            pl = Polygon([((q[0] + x) * k, q[1] * k) for q in r]).buffer(0)
            g = pl if g is None else g.symmetric_difference(pl)
        if g is not None: out.append(g)
        x += hm[gn][0] + spacing / k
    u = unary_union(out); w = (x - spacing / k) * k
    return u, w
