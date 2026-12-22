"""La Tentation des Mets : modélisation du restaurant (façade d'angle, bar, salle, seconde salle)."""
from b3d import *
from objets import *

for n, c, t in [
    ('navyExt', '#2b3a5a', 1.5), ('navyInt', '#23273f', 1.5), ('disque', '#363c5c', 1.5), ('white', '#ece7de', 1.5), ('ceiling', '#f0ede7', 1.5), ('pale', '#d9d0cb', 1.5),
    ('stone', '#b7b0a6', 1.5), ('slate', '#3a4252', 1.5), ('goldWood', '#ad8a53', .6), ('oakLight', '#cbab86', .8), ('oak', '#9a7049', .85),
    ('floor', '#80715f', 2.4), ('asphalt', '#2c2d31', 4.0), ('sidewalk', '#55545a', 3.0), ('paint', '#cfcfca', 1.0), ('black', '#141519', 1), ('grey', '#5d5e64', 1),
    ('leather', '#7b5034', .5), ('yellow', '#e2a32b', 1), ('potblue', '#2f55cf', 1), ('leaf', '#2d4b25', 1), ('petal', '#2f3fd6', 1), ('goldLeaf', '#c99a3e', 1),
    ('gold', '#d9bd8a', 1), ('steel', '#c9ccd1', 1), ('brass', '#c9a04c', 1), ('napkin', '#eeeae1', 1), ('letter', '#f4f1ec', 1), ('signGold', '#e0a04a', 1),
    ('lampWhite', '#f2f2ef', 1), ('red', '#7c1526', 1), ('bollard', '#22509a', 1), ('green1', '#16301b', 1), ('green2', '#2f4a1c', 1), ('amber', '#6a3c10', 1),
    ('blanc', '#c9b979', 1), ('label', '#ece6d6', 1), ('capRed', '#6d1420', 1), ('winDark', '#1a2130', 1), ('shutter', '#dcdcd8', 1), ('neighbour', '#cfd3c6', 1.5),
    ('neighbour2', '#b9aca3', 1.5), ('frameWhite', '#e7e6e2', 1), ('curtain', '#d8c6a6', 1), ('plate', '#1f3f8f', 1), ('tile', '#6a625b', 1), ('art', '#8c8468', 1), ('paper', '#f3efe4', 1)]:
    material(n, c, t)

I, E = LM('int'), LM('ext')
VI, VE = VC('int'), VC('ext')
GLASS_E, GLASS_I = [], []            # vitres (plans)
EMIT = {}                            # nom -> géométries lumineuses
PLANES = {}                          # tableaux texturés : nom -> (P, F, uv)
LIGHTS = []                          # ('spot'|'area'|'point', params)
GLASSES = []                         # (type, x, y, z, rot)
DOORS = {}
rs = np.random.RandomState(4)

W, HG = 12.0, 3.75                   # largeur de façade, hauteur du rez-de-chaussée marine
ZS, ZR = -.15, -.27                  # trottoir, chaussée
CE = 2.95                            # plafond intérieur
D1, D2 = 6.2, 12.4                   # fond salle 1 / salle 2
XA0, XA1 = 5.0, 5.3                  # mur de l'arche


def emit(name, g): EMIT.setdefault(name, []).append(g)


def plane(name, c, w, h, normal, up=(0, 0, 1), flip=False):
    c, n, up = map(lambda q: np.array(q, float), (c, normal, up)); r = np.cross(up, n); r /= np.linalg.norm(r)
    P = np.array([c - r * w / 2 - up * h / 2, c + r * w / 2 - up * h / 2, c + r * w / 2 + up * h / 2, c - r * w / 2 + up * h / 2])
    PLANES[name] = (P, [[0, 1, 2, 3]], np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float))


# =====================================================================================================
#  EXTÉRIEUR
# =====================================================================================================
WR = (1.0, 3.7, .95, 2.78)                                   # vitrine « Restaurant »
EN = (6.0, 9.2, .62, 2.88); DR = (7.2, 8.06)                 # ensemble d'entrée, porte
hole_r = sbox(WR[0], WR[2], WR[1], WR[3])
hole_e = unary_union([sbox(EN[0], EN[2], EN[1], EN[3]), sbox(DR[0], 0, DR[1], EN[3])])
fac = sbox(0, ZS, W, HG).difference(unary_union([hole_r, hole_e]))
E.face(fac, 'xz', 0, 'navyExt', 1, 1.25)
for h in (hole_r, hole_e):
    E.ring(np.array(h.exterior.coords)[::-1] if not h.exterior.is_ccw else h.exterior.coords, 'xz', 0, .14, 'navyExt')

# façade sur la rue latérale
sw = [(1.6, 2.75, .75, 2.65), (4.2, 5.35, .75, 2.65)]


def seg_arch(y0, y1, z0, zs, rise=.17, n=9):
    c = (y0 + y1) / 2; a = (y1 - y0) / 2; r = (a * a + rise * rise) / (2 * rise); th = math.degrees(math.asin(a / r))
    return Polygon([(y0, z0), (y1, z0)] + arc(c, zs + rise - r, r, r, 90 - th, 90 + th, n))


side_holes = [seg_arch(a, b, c, d) for a, b, c, d in sw]
door_side = seg_arch(7.6, 8.55, -.05, 2.35, .14)
E.face(sbox(0, ZS, 13, HG).difference(unary_union(side_holes + [door_side])), 'yz', W, 'navyExt', 1, .8)
for h in side_holes + [door_side]:
    c = np.array(h.exterior.coords); c = c if h.exterior.is_ccw else c[::-1]
    E.ring(c, 'yz', W, W - .16, 'navyExt', dens=.8)

# pilier d'angle à refends, soubassement, corniches
for i in range(9):
    z0 = ZS + .03 + i * .425
    E.box(11.1, W + .07, -.07, .92, z0, z0 + .40, 'navyExt', 'xXyYZz', .8)
for x0, x1 in ((0, .55),):
    for i in range(9):
        z0 = ZS + .03 + i * .425; E.box(x0, x1, -.05, 0, z0, z0 + .40, 'navyExt', 'Xyz', .7)
for x0, x1 in ((.55, DR[0] - .12), (DR[1] + .12, 11.1)): E.box(x0, x1, -.05, 0, ZS, .22, 'navyExt', 'xXyZ', .7)
E.box(W, W + .05, .92, 7.45, ZS, .22, 'navyExt', 'YXZ', .7)
E.box(-.02, W + .12, -.12, 0, HG - .06, HG + .10, 'navyExt', 'yzZx', .8); E.box(W, W + .12, -.12, 13, HG - .06, HG + .10, 'navyExt', 'XzyZ', .7)
E.box(-.02, W + .18, -.18, 0, HG + .10, HG + .25, 'stone', 'yzZx', .8); E.box(W, W + .18, -.18, 13, HG + .10, HG + .25, 'stone', 'XzyZ', .7)
# seuil et marche
E.box(DR[0] - .12, DR[1] + .12, -.30, .14, ZS, 0, 'stone', 'xXyZ', 1.2)


def frame_rect(vc, plane_, d0, d1, x0, x1, z0, z1, w, mat, div=.45):
    g = sbox(x0, z0, x1, z1).difference(sbox(x0 + w, z0 + w, x1 - w, z1 - w)); vc.add(g_extrude(g, plane_, d0, d1, div=div), mat)


# panneaux moulurés
for x0, x1, z0, z1 in ((1.05, 3.65, .32, .84), (6.03, 7.05, .30, .54), (8.2, 9.17, .30, .54), (9.62, 10.55, .32, .84)):
    frame_rect(VE, 'xz', -.022, 0, x0, x1, z0, z1, .035, 'navyExt')
for a, b in ((1.75, 2.6), (4.35, 5.2)): frame_rect(VE, 'yz', W, W + .022, a, b, .30, .62, .035, 'navyExt')
for (a, b, c, d), h in zip(sw, side_holes):      # chambranles moulurés
    VE.add(g_extrude(h.buffer(.13, join_style=2).difference(h).intersection(sbox(a - .2, c - .1, b + .2, d + .6)), 'yz', W, W + .045, div=.4), 'navyExt')
    VE.add(g_box(W, W + .09, a - .16, b + .16, c - .10, c - .02, .5), 'navyExt')
VE.add(g_box(WR[0] - .06, WR[1] + .06, -.07, .05, WR[2] - .07, WR[2], .5), 'goldWood')

# menuiseries bois doré à arches
def arcade(vc, x0, x1, z0, z1, n, y0, y1, gap=.07, edge=.075, glass=None):
    w = (x1 - x0 - 2 * edge - (n - 1) * gap) / n; holes = []
    for i in range(n):
        a = x0 + edge + i * (w + gap); holes.append(arch_poly(a, a + w, z0 + edge, z1 - edge - w / 2, 13))
    vc.add(g_extrude(sbox(x0, z0, x1, z1).difference(unary_union(holes)), 'xz', y0, y1, div=.4), 'goldWood')
    for h in holes:                                   # filet mouluré autour des vitres
        vc.add(g_extrude(h.difference(h.buffer(-.018)), 'xz', y0 + .02, y1 + .012, back=False, div=.5), 'goldWood')
        if glass is not None: glass.append(('xz', h, (y0 + y1) / 2 + .02))
    vc.add(g_extrude(sbox(x0, z0, x1, z1).difference(sbox(x0 + .04, z0 + .04, x1 - .04, z1 - .04)), 'xz', y0 - .035, y0, div=.45), 'goldWood')
    return holes


arcade(VE, *WR, 4, .10, .17, glass=GLASS_E)
arcade(VE, EN[0], DR[0], EN[2], EN[3], 2, .10, .17, glass=GLASS_E)
arcade(VE, DR[1], EN[1], EN[2], EN[3], 2, .10, .17, glass=GLASS_E)
# bâti de porte et imposte
door_frame = sbox(DR[0], 0, DR[1], EN[3]).difference(unary_union([sbox(DR[0] + .05, 0, DR[1] - .05, 2.16), sbox(DR[0] + .06, 2.27, DR[1] - .06, EN[3] - .08)]))
VE.add(g_extrude(door_frame, 'xz', .07, .19, div=.4), 'goldWood')
GLASS_E.append(('xz', sbox(DR[0] + .06, 2.27, DR[1] - .06, EN[3] - .08), .13))
# vantail (animé dans le navigateur) : charnière à gauche
leaf_w = DR[1] - DR[0] - .10
leaf_poly = sbox(0, .012, leaf_w, 2.15).difference(sbox(.095, .30, leaf_w - .095, 2.05))
dg = g_extrude(leaf_poly, 'xz', 0, .045, div=.35)
handle = g_merge(g_tube([(leaf_w - .045, -.045, .95), (leaf_w - .045, -.045, 1.35)], .011, 8), g_tube([(leaf_w - .045, -.045, .98), (leaf_w - .045, .0, .98)], .008, 6), g_tube([(leaf_w - .045, -.045, 1.32), (leaf_w - .045, .0, 1.32)], .008, 6))
DOORS['porte'] = dict(origin=(DR[0] + .05, .105, 0), parts=[(dg, 'goldWood'), (handle, 'brass')], glass=sbox(.095, .30, leaf_w - .095, 2.05), gy=.022)

# menuiseries latérales
for (a, b, c, d), h in zip(sw, side_holes):
    fr = h.difference(h.buffer(-.07)).union(h.intersection(sbox(a, 2.16, b, 2.22)))
    fr = fr.union(h.intersection(sbox((a + b) / 2 - .025, 2.2, (a + b) / 2 + .025, 3)))
    VE.add(g_extrude(fr, 'yz', W - .16, W - .10, div=.4), 'goldWood'); GLASS_E.append(('yz', h.buffer(-.07), W - .13))
# porte rouge de l'immeuble
VE.add(g_extrude(door_side, 'yz', W - .16, W - .11, div=.4), 'red')
for z0, z1 in ((.15, .85), (1.0, 2.15)): frame_rect(VE, 'yz', W - .11, W - .09, 7.72, 8.43, z0, z1, .035, 'red')

# ------------------------------------------------------------------ enseignes
def banner(vc, plane_, a0, a1, z0, z1, d, items):
    """Panneau d'enseigne + lettres en relief. plan xz -> saillie vers -Y, yz -> vers +X."""
    s = -1 if plane_ == 'xz' else 1
    if plane_ == 'xz': E.box(a0, a1, d - .05, d, z0, z1, 'navyExt', 'xXyzZ', 1.1)
    else: E.box(d, d + .05, a0, a1, z0, z1, 'navyExt', 'yYXzZ', 1.0)
    frame_rect(vc, plane_, d + s * .05, d + s * .064, a0, a1, z0, z1, .028, 'navyExt')
    for poly, mat, thick in items:
        vc.add(g_extrude(shapely.segmentize(poly, .35), plane_, d + s * .05, d + s * (.05 + thick), back=False), mat)


def lockup(cx, zmid, cap, name='LA TENTATION DES METS', sp=.012):
    t, w = text_poly(name, 'Urbanist-600.ttf', cap, sp)
    sig = signature_poly(cap * 2.0); sw_ = sig.bounds[2]
    tot = sw_ + cap * .55 + .02 + cap * .55 + w; x = cx - tot / 2
    out = [(shapely.affinity.translate(sig, x, zmid - cap * 1.05), 'signGold', .014)]
    x += sw_ + cap * .5
    out.append((sbox(x, zmid - cap * .85, x + .012, zmid + cap * .85), 'letter', .010)); x += .012 + cap * .5
    out.append((shapely.affinity.translate(t, x, zmid - cap / 2), 'letter', .014))
    return out


tr, wr = text_poly('RESTAURANT', 'Urbanist-600.ttf', .20, .012)
banner(VE, 'xz', .88, 3.82, 2.92, 3.34, 0, [(shapely.affinity.translate(tr, 2.35 - wr / 2, 3.03), 'letter', .014)])
banner(VE, 'xz', 5.62, 9.62, 2.97, 3.45, 0, lockup(7.64, 3.21, .16))
banner(VE, 'yz', 1.0, 5.15, 3.05, 3.53, W, lockup(3.095, 3.29, .165))


def strip_lamp(plane_, a0, a1, z, d):
    s = -1 if plane_ == 'xz' else 1; r = .035
    pts = lambda a, q, h: (a, d + s * q, h) if plane_ == 'xz' else (d + s * q, a, h)
    VE.add(g_tube([pts(a, .27, z) for a in np.linspace(a0, a1, 6)], r, 8), 'lampWhite')
    for a in (a0 + .18, a1 - .18): VE.add(g_tube([pts(a, .27, z), pts(a, .10, z + .05), pts(a, 0, z + .03)], .011, 6), 'lampWhite')
    w = .022
    q = [pts(a0 + .04, .27 - w, z - r * .93), pts(a1 - .04, .27 - w, z - r * .93), pts(a1 - .04, .27 + w, z - r * .93), pts(a0 + .04, .27 + w, z - r * .93)]
    P = np.array(q); n = np.cross(P[1] - P[0], P[2] - P[0]); emit('cool', (P, [[0, 1, 2, 3]] if n[2] < 0 else [[3, 2, 1, 0]]))
    LIGHTS.append(('strip', pts((a0 + a1) / 2, .25, z - .05), a1 - a0, plane_, s))


strip_lamp('xz', 1.45, 3.25, 3.60, 0); strip_lamp('xz', 6.5, 8.75, 3.66, 0); strip_lamp('yz', 1.9, 4.3, 3.68, W + .02)

# logo rond sur le mur
cx, cz, r0 = 4.85, 2.02, .56
rings = [(0, 0)] + [(r_ * r0, 0) for r_ in (.3, .55, .78, .93, 1.0)]
disc, df = g_lathe([(r_, 0) for r_, _ in rings], 40)
VE.add((np.stack([cx + disc[:, 0], np.full(len(disc), -.012), cz + disc[:, 1]], 1), df), 'disque')
ringp = Point(cx, cz).buffer(r0 + .006, quad_segs=16).difference(Point(cx, cz).buffer(r0 - .004, quad_segs=16))
VE.add(g_extrude(ringp, 'xz', 0, -.016, back=False), 'letter')
s_ = signature_poly(.40); VE.add(g_extrude(shapely.affinity.translate(s_, cx - s_.bounds[2] / 2 + .02, cz + .0), 'xz', -.012, -.024, back=False), 'signGold')
for txt, cap, z in (('LA TENTATION', .092, -.165), ('DES METS', .075, -.30)):
    t, w = text_poly(txt, 'Urbanist-600.ttf', cap, .004); VE.add(g_extrude(shapely.affinity.translate(t, cx - w / 2, cz + z), 'xz', -.012, -.022, back=False), 'letter')
VE.add(g_box(4.6, 5.1, -.09, 0, ZS, 1.0, .3), 'navyExt'); frame_rect(VE, 'xz', -.10, -.09, 4.62, 5.08, ZS + .1, .97, .02, 'navyExt')

# enseigne drapeau ronde
yy = 6.55
VE.add(g_tube([(W, yy, 3.62), (W + .72, yy, 3.62)], .014, 6), 'black'); VE.add(g_tube([(W, yy, 3.35), (W + .25, yy, 3.62)], .009, 6), 'black')
for x in (W + .16, W + .64): VE.add(g_tube([(x, yy, 3.62), (x, yy, 3.42)], .005, 5), 'black')
d2, df2 = g_lathe([(r_, 0) for r_ in (0, .15, .27, .345)], 32)
for sgn in (-1, 1):
    y_ = yy + sgn * .02; P = np.stack([W + .40 + d2[:, 0], np.full(len(d2), y_), 3.13 + d2[:, 1]], 1)
    VE.add((P, df2 if sgn < 0 else [f[::-1] for f in df2]), 'disque')
VE.add(g_tube([(W + .40 + .345 * cos(a), yy, 3.13 + .345 * sin(a)) for a in np.linspace(0, 2 * pi, 32, endpoint=False)], .022, 6, closed=True), 'disque')
s2 = signature_poly(.27); VE.add(g_extrude(shapely.affinity.translate(s2, W + .40 - s2.bounds[2] / 2, 3.03), 'xz', yy - .02, yy - .032, back=False), 'signGold')
VE.add(g_box(W + .10, W + .70, yy - .012, yy + .012, 2.62, 2.76, .3), 'disque')
t, w = text_poly('LA TENTATION DES METS', 'Urbanist-600.ttf', .028, .002); VE.add(g_extrude(shapely.affinity.translate(t, W + .40 - w / 2, 2.676), 'xz', yy - .012, yy - .018, back=False), 'letter')

# porte-menu extérieur
MB = (9.60, 10.42, 1.12, 1.72)
frame_rect(VE, 'xz', -.07, 0, *MB[:2], *MB[2:], .05, 'oakLight', .3); plane('menuBoard', ((MB[0] + MB[1]) / 2, -.03, (MB[2] + MB[3]) / 2), MB[1] - MB[0] - .1, MB[3] - MB[2] - .1, (0, -1, 0))
VE.add(g_box(MB[0] + .02, MB[1] - .02, -.028, 0, MB[2] + .02, MB[3] - .02), 'black')
LIGHTS.append(('spot', ((MB[0] + MB[1]) / 2, -.42, 2.2), ((MB[0] + MB[1]) / 2, -.03, 1.4), 7, 62, 'warm'))
VE.add(g_box(MB[0] + .12, MB[1] - .12, -.11, 0, 1.77, 1.80, .3), 'black'); emit('warm', (np.array([[MB[0] + .16, -.10, 1.769], [MB[0] + .16, -.03, 1.769], [MB[1] - .16, -.03, 1.769], [MB[1] - .16, -.10, 1.769]]), [[0, 1, 2, 3]]))

# plaque de rue
VE.add(g_box(10.62, 11.02, -.02, 0, 3.02, 3.24), 'plate'); frame_rect(VE, 'xz', -.024, -.02, 10.62, 11.02, 3.02, 3.24, .012, 'letter')
for txt, cap, z in (('RUE DE', .038, 3.155), ('L’OBSERVATOIRE', .036, 3.075)):
    t, w = text_poly(txt, 'Urbanist-600.ttf', cap, .001); VE.add(g_extrude(shapely.affinity.translate(t, 10.82 - w / 2, z), 'xz', -.02, -.025, back=False), 'letter')
t, w = text_poly('2', 'Urbanist-600.ttf', .10); VE.add(g_box(9.86, 10.06, -.02, 0, 2.52, 2.72), 'plate'); VE.add(g_extrude(shapely.affinity.translate(t, 9.96 - w / 2, 2.57), 'xz', -.02, -.026, back=False), 'letter')

# ------------------------------------------------------------------ étages
F1, F2, TOP = HG + .25, 7.35, 10.35


def upper_window(plane_, c, z0, w=1.02, h=2.0, d=0., s=-1, blind=.35, lit=False):
    """Fenêtre cintrée : renvoie la baie (plan local), ajoute cadre, volet roulant, garde-corps."""
    zs = z0 + h - .16; hole = seg_arch(c - w / 2, c + w / 2, z0, zs, .16)
    q = lambda e: d + s * e
    sur = hole.buffer(.17, join_style=2).difference(hole).difference(sbox(c - 2, z0 - 1, c + 2, z0))
    VE.add(g_extrude(sur, plane_, q(0), q(.05), back=False, div=.7), 'stone')
    key = Polygon([(c - .09, zs + .10), (c + .09, zs + .10), (c + .13, zs + .42), (c - .13, zs + .42)]); VE.add(g_extrude(key, plane_, q(0), q(.085), back=False), 'stone')
    VE.add(g_extrude(sbox(c - w / 2 - .2, z0 - .11, c + w / 2 + .2, z0), plane_, q(0), q(.09), div=.7), 'stone')
    fr = hole.difference(hole.buffer(-.055)).union(sbox(c - .035, z0, c + .035, zs + .1)).union(sbox(c - w / 2, z0 + h * .72, c + w / 2, z0 + h * .72 + .045)).intersection(hole)
    VE.add(g_extrude(fr, plane_, q(-.20), q(-.15), back=False), 'frameWhite')
    g = hole.buffer(-.05)
    (emit('fenetre', g_extrude(g, plane_, q(-.23), q(-.205), back=False)) if lit else VE.add(g_extrude(g, plane_, q(-.23), q(-.205), back=False), 'winDark'))
    if lit:
        for a, b in ((c - w / 2 + .05, c - w / 2 + .27), (c + w / 2 - .27, c + w / 2 - .05)): VE.add(g_extrude(sbox(a, z0, b, zs + .02), plane_, q(-.205), q(-.198), back=False), 'curtain')
    if blind > 0:
        zb = z0 + h * (1 - blind); n = int((zs + .16 - zb) / .10)
        for i in range(n):
            a = zb + i * .10; VE.add(g_extrude(sbox(c - w / 2 + .02, a, c + w / 2 - .02, a + .092).intersection(hole), plane_, q(-.14), q(-.115), back=False), 'shutter')
    pt = lambda a, z: (a, q(.02), z) if plane_ == 'xz' else (q(.02), a, z)
    for z in (z0 + .12, z0 + .50): VE.add(g_tube([pt(c - w / 2, z), pt(c + w / 2, z)], .011, 5), 'black')
    for i in range(9):
        a = c - w / 2 + .06 + i * (w - .12) / 8; VE.add(g_tube([pt(a, z0 + .12), pt(a, z0 + .50)], .006, 4), 'black')
    return hole


long_x, side_y = [1.35, 3.75, 6.1, 8.35, 10.35], [2.1, 4.8, 7.6, 10.4]
for lvl, z0 in enumerate((F1 + .55, F2 + .35)):
    top = F2 if lvl == 0 else TOP
    hs = [upper_window('xz', c, z0, h=2.0 if lvl == 0 else 1.8, blind=[.25, 1.0, .45, 0, .3][(i + lvl * 2) % 5], lit=(i, lvl) in ((3, 0), (0, 1), (2, 1))) for i, c in enumerate(long_x)]
    z_lo = F1 if lvl == 0 else F2
    E.face(sbox(0, z_lo, W, top).difference(unary_union(hs)), 'xz', 0, 'pale', 1, .8)
    for h in hs: E.ring(h.exterior.coords if h.exterior.is_ccw else list(h.exterior.coords)[::-1], 'xz', 0, .20, 'pale', dens=.6)
    hs = [upper_window('yz', c, z0, d=W, s=1, h=2.0 if lvl == 0 else 1.8, blind=[.3, .0, 1.0, .4][(i + lvl) % 4], lit=(i, lvl) in ((1, 0), (0, 1))) for i, c in enumerate(side_y)]
    E.face(sbox(0, z_lo, 13, top).difference(unary_union(hs)), 'yz', W, 'pale', 1, .55)
    for h in hs: E.ring(h.exterior.coords if h.exterior.is_ccw else list(h.exterior.coords)[::-1], 'yz', W, W - .20, 'pale', dens=.5)
E.box(-.02, W + .10, -.10, 0, F2 - .1, F2 + .08, 'stone', 'yzZ', .5); E.box(W, W + .10, -.1, 13, F2 - .1, F2 + .08, 'stone', 'XzyZ', .5)
E.box(-.05, W + .32, -.32, 0, TOP, TOP + .28, 'stone', 'yzZ', .5); E.box(W, W + .32, -.32, 13, TOP, TOP + .28, 'stone', 'XzyZ', .5)
for i in range(14):                                                    # chaîne d'angle
    z0 = F1 + i * .46; q = .62 if i % 2 else .44
    if z0 + .44 < TOP: E.box(W - q, W + .05, -.05, q, z0 + .01, z0 + .44, 'stone', 'xXyY', .45)
# toiture d'ardoise
zt = TOP + .28
roof = [((-.05, -.3, zt), (W + .3, -.3, zt), (W - 1.3, 1.6, zt + 1.9), (-.05, 1.6, zt + 1.9)), ((W + .3, -.3, zt), (W + .3, 13, zt), (W - 1.3, 13, zt + 1.9), (W - 1.3, 1.6, zt + 1.9))]
for q in roof:
    P = np.array(q); n = np.cross(P[1] - P[0], P[2] - P[0]); n /= np.linalg.norm(n); u = (P[1] - P[0]) / np.linalg.norm(P[1] - P[0]); v = np.cross(n, u)
    E.chart(P, n, [[0, 1, 2, 3]], np.stack([(P - P[0]) @ u, (P - P[0]) @ v], 1), 'slate', .3)
VE.add(g_box(3.2, 4.3, 1.2, 1.9, zt, zt + 2.9, 1.2), 'neighbour2'); VE.add(g_box(8.2, 9.4, 1.4, 2.1, zt, zt + 3.0, 1.2), 'neighbour2')
for x in (3.4, 3.75, 4.1, 8.5, 8.8, 9.1): VE.add(g_tr(g_lathe([(.10, 0), (.12, .4), (.10, .42)], 10), T(x, 1.55 if x < 5 else 1.75, zt + 2.9)), 'amber')

# ------------------------------------------------------------------ voisinage
def simple_building(x0, x1, y0, y1, h, mat, faces, wins, dens=.35):
    E.box(x0, x1, y0, y1, ZR, h, mat, faces, dens)
    for pl, c, z0, w, hh, lit in wins:
        s = -1 if pl in ('xz',) else (1 if pl == 'yzR' else -1); d = y0 if pl == 'xz' else (x1 if pl == 'yzR' else x0); p = 'xz' if pl == 'xz' else 'yz'
        r = sbox(c - w / 2, z0, c + w / 2, z0 + hh)
        VE.add(g_extrude(r.buffer(.13, join_style=2).difference(r), p, d, d + s * .04, back=False), 'stone')
        g = g_extrude(r, p, d, d + s * .012, back=False)
        emit('fenetre', g) if lit else VE.add(g, 'winDark')
        VE.add(g_extrude(sbox(c - .03, z0, c + .03, z0 + hh).union(sbox(c - w / 2, z0 + hh * .7, c + w / 2, z0 + hh * .7 + .05)), p, d + s * .012, d + s * .03, back=False), 'frameWhite')


wl = [('xz', x, z, .95, 1.75, (i * 7 + j * 3) % 5 == 0) for j, z in enumerate((.9, 4.1, 7.0)) for i, x in enumerate((-1.4, -3.7, -6.0, -8.2))]
simple_building(-9.4, -.02, .12, 9, 9.6, 'neighbour', 'yXZ', wl); E.box(-9.4, 0, -.1, .12, 9.6, 9.85, 'stone', 'yzXZ', .3)
wl = [('xz', x, z, 1.0, 1.7, (i * 5 + j * 4) % 6 == 0) for j, z in enumerate((.9, 4.3, 7.4, 10.2)) for i, x in enumerate(np.arange(-11, -30, -2.6))]
simple_building(-31, -9.45, .5, 9, 12.4, 'neighbour2', 'yXZ', wl, .2)
# immeuble de l'autre côté de la rue latérale
wl = [('yz', y, z, 1.0, 1.75, (i * 3 + j * 5) % 4 == 0) for j, z in enumerate((.9, 4.2, 7.2)) for i, y in enumerate(np.arange(1.8, 20, 2.5))] + [('xz', x, z, 1.0, 1.75, (i + j) % 3 == 0) for j, z in enumerate((.9, 4.2, 7.2)) for i, x in enumerate((22.3, 25, 27.8, 30.6, 33.4))]
simple_building(20.6, 36, .4, 24, 10.6, 'neighbour2', 'yxZ', wl, .22); E.box(20.4, 36, .2, 24, 10.6, 10.9, 'stone', 'yxZ', .15)
simple_building(6, 40, 27, 34, 11.5, 'neighbour', 'y', [('xz', x, z, 1.0, 1.7, (i * 3 + j) % 4 == 0) for j, z in enumerate((1.0, 4.4, 7.6)) for i, x in enumerate(np.arange(12.5, 24, 2.4))], .15)

# ------------------------------------------------------------------ rue
walk = sbox(-31, -2.3, 13.9, 0).union(sbox(W, -2.3, 13.9, 26)).buffer(0)
corner = sbox(12.4, -2.3, 13.9, -.8).difference(Point(12.4, -.8).buffer(1.5, quad_segs=10)); walk = walk.difference(corner)
walk_near = walk.intersection(sbox(-5, -3, 14, 8)); walk_far = walk.difference(sbox(-5, -3, 14, 8))
E.face(walk_near, 'xy', ZS, 'sidewalk', 1, .85); E.face(walk_far, 'xy', ZS, 'sidewalk', 1, .2)
edge = [(-5, -2.3), (12.4, -2.3)] + arc(12.4, -.8, 1.5, 1.5, -90, 0, 9)[1:] + [(13.9, 8)]
E.ring(np.array(edge), 'xy', ZR, ZS, 'stone', inward=False, closed=False, dens=.5, brk=60)
road = sbox(-31, -16, 45, -2.3).union(sbox(13.9, -2.3, 19.2, 27)).union(corner); near = sbox(-4.5, -9.5, 17, 4)
E.face(road.intersection(near), 'xy', ZR, 'asphalt', 1, .62); E.face(road.difference(near), 'xy', ZR, 'asphalt', 1, .12)
E.box(19.2, 20.6, -2.3, 24, ZR, ZS, 'sidewalk', 'xyZ', .2)
for i in range(5):                                                     # passage piéton
    E.face(sbox(-3.6 + i * .98, -9.2, -3.6 + i * .98 + .5, -2.75), 'xy', ZR + .004, 'paint', 1, .3)
E.face(Polygon([(14.2, -2.0), (19.0, -2.0), (19.0, -1.65), (14.2, -1.65)]), 'xy', ZR + .004, 'paint', 1, .3)
for i in range(4): E.face(sbox(15.0 + i * 1.02, -.9, 15.5 + i * 1.02, 1.6), 'xy', ZR + .004, 'paint', 1, .25)
E.face(sbox(6.6, -2.12, 8.7, -1.7), 'xy', ZS + .003, 'paint', 1, .5)    # bande podotactile
man = g_lathe([(0, .004), (.30, .004), (.33, .0)], 24)
for x, y in ((8.6, -5.6), (15.9, -4.4)): VE.add(g_tr((man[0], [f[::-1] for f in man[1]]), T(x, y, ZR)), 'grey')

for x, y in ((9.35, -2.05), (11.2, -2.05), (12.98, -1.78), (13.62, -.55), (13.68, 1.6), (13.68, 3.7)):
    VE.add(g_tr(g_lathe([(.045, 0), (.045, .72), (.045, .74), (.045, .86), (.045, .88), (.045, .98), (.03, 1.02), (0, 1.03)], 12), T(x, y, ZS)), 'bollard')
    VE.add(g_tr(g_lathe([(.0465, .74), (.0465, .86)], 12), T(x, y, ZS)), 'letter')
for x0 in (-1.7,):                                                    # barrière bleue
    a, b = x0, x0 + 1.25; y = -2.05
    VE.add(g_tube([(a, y, ZS), (a, y, .72), (b, y, .72), (b, y, ZS)], .026, 8), 'bollard'); VE.add(g_tube([(a, y, .0), (b, y, .70)], .015, 6), 'bollard'); VE.add(g_tube([(a, y, .70), (b, y, .0)], .015, 6), 'bollard')
# réverbère
lx, ly = -2.6, -1.9
VE.add(g_tr(g_lathe([(.10, 0), (.10, .5), (.055, .6), (.045, 3.0), (.035, 4.9)], 12), T(lx, ly, ZS)), 'black')
VE.add(g_tube([(lx, ly, 4.72), (lx + .25, ly - .05, 5.05), (lx + .75, ly - .12, 5.12)], .026, 8), 'black')
VE.add(g_tr(g_lathe([(.0, .12), (.10, .10), (.19, .02), (.20, 0)][::-1], 16), T(lx + .85, ly - .13, 5.03)), 'black')
emit('warm', g_tr(g_lathe([(0, -.05), (.10, -.035), (.155, 0)], 16), T(lx + .85, ly - .13, 5.03)))
LIGHTS.append(('spot', (lx + .85, ly - .13, 4.95), (lx + 1.0, ly + .2, 0), 420, 150, 'street'))
LIGHTS.append(('spot', (22.5, -3.4, 5.4), (20.5, -1.0, 0), 420, 150, 'street')); emit('warm', g_tr(ellipsoid(.17, .17, .08), T(22.5, -3.4, 5.4)))
VE.add(g_tube([(22.5, -3.4, ZR), (22.5, -3.4, 5.4)], .05, 8), 'black')

# terrasse : guéridon jaune et deux chaises
for g, m in bistro_table(): VE.add(g, m, T(4.85, -.95, ZS))
for g, m in bistro_chair(): VE.add(g, m, T(4.12, -.92, ZS) @ R('z', 72) @ T(0, 0, 0)); VE.add(g, m, T(5.62, -.88, ZS) @ R('z', -78))

# =====================================================================================================
#  INTÉRIEUR
# =====================================================================================================
X0, X1, Y0 = .35, 11.6, .40
# sols et plafonds
I.face(sbox(X0, Y0, X1, D1), 'xy', 0, 'floor', 1, 1.0); I.face(sbox(X0, D1, 4.9, D2), 'xy', 0, 'floor', 1, 1.0)
I.face(sbox(X0, Y0, X1, D1), 'xy', CE, 'ceiling', -1, .6); I.face(sbox(X0, D1 + .3, 4.9, D2), 'xy', CE, 'ceiling', -1, .6)
# mur de façade, côté intérieur
fi = sbox(X0, 0, X1, CE).difference(unary_union([hole_r, hole_e]))
I.face(fi.intersection(sbox(X0, 0, XA0, CE)), 'xz', Y0, 'white', -1, .9); I.face(fi.intersection(sbox(XA1, 0, X1, CE)), 'xz', Y0, 'white', -1, .9)
for h in (hole_r, hole_e): I.ring(h.exterior.coords if h.exterior.is_ccw else list(h.exterior.coords)[::-1], 'xz', .17, Y0, 'white', dens=.9)
# mur gauche
I.face(sbox(Y0, 0, D1, CE), 'yz', X0, 'white', 1, 1.0); I.face(sbox(D1 + .3, 0, D2, CE), 'yz', X0, 'white', 1, .9)
# mur rue latérale
I.face(sbox(Y0, 0, D1, CE).difference(unary_union(side_holes)), 'yz', X1, 'white', -1, .9)
for h in side_holes: I.ring(h.exterior.coords if h.exterior.is_ccw else list(h.exterior.coords)[::-1], 'yz', X1, W - .16, 'white', dens=.8)
# mur de l'arche : passage bas [1.62, 3.72], muret au-delà, grand arc
AY0, AY1, ASP = 1.55, 4.75, 1.22
MUR = 3.70                                                              # début du muret
apts = [(AY0, 0), (MUR, 0), (MUR, 1.12), (AY1, 1.12), (AY1, ASP)] + arc((AY0 + AY1) / 2, ASP, (AY1 - AY0) / 2, 1.50, 0, 180, 30)[1:]
arche = Polygon(apts).buffer(0)
aw = sbox(Y0, 0, D1, CE).difference(arche)
I.face(aw, 'yz', XA0, 'white', -1, 1.0); I.face(aw, 'yz', XA1, 'white', 1, 1.0)
c = np.array(arche.exterior.coords); c = c if arche.exterior.is_ccw else c[::-1]
I.ring(c, 'yz', XA0, XA1, 'white', dens=1.0)
# muret : joue épaisse, tablette marine, orchidée
I.box(XA1, 5.78, MUR, 4.75, 0, 1.12, 'white', 'yXY', 1.0); I.box(4.93, 5.84, MUR - .06, 4.80, 1.12, 1.165, 'navyInt', 'xXyYZz', 1.0)


def trim(vc, pts, w=.032, mat='goldWood'):
    """Baguette de bois suivant une polyligne plane (angles assemblés d'onglet)."""
    pts = np.asarray(pts, float); ax = int(np.argmin(np.ptp(pts, axis=0))); pl = ('yz', 'xz', 'xy')[ax]; q = np.delete(pts, ax, 1); d = pts[0, ax]
    vc.add(g_extrude(LineString(q).buffer(w / 2, cap_style=2, join_style=2), pl, d - w / 2, d + w / 2, div=.3), mat)


trim(VI, np.array([[XA1 + .004, Y0, 1.235], [XA1 + .004, AY0, 1.235], [XA1 + .004, AY0, 0]])); trim(VI, np.array([[XA0 - .004, Y0, 1.235], [XA0 - .004, AY0, 1.235], [XA0 - .004, AY0, 0]]))
trim(VI, np.array([[5.42, MUR - .004, 0.02], [5.42, MUR - .004, 1.0], [5.74, MUR - .004, 1.0]])); trim(VI, np.array([[XA0 - .004, MUR + .02, 0], [XA0 - .004, MUR + .02, 1.05], [XA0 - .004, D1 - .02, 1.05]]))

# fond de la salle : mur marine, ouverture vers la seconde salle
OP = (.80, 2.30, 2.52)
opening = sbox(OP[0], 0, OP[1], OP[2])
fw = sbox(X0, 0, XA0, CE).difference(opening)
I.face(fw, 'xz', D1, 'navyInt', 1, 1.05); I.face(sbox(X0, 0, 4.9, CE).difference(opening), 'xz', D1 + .3, 'white', -1, .9)
I.ring(np.array([(OP[1], 0), (OP[1], OP[2]), (OP[0], OP[2]), (OP[0], 0)]), 'xz', D1, D1 + .3, 'white', closed=False, dens=.9)
for x in (OP[0], OP[1]): VI.add(g_box(x - .016, x + .016, D1 - .02, D1 + .02, 0, OP[2] - .016, .35), 'goldWood')
VI.add(g_box(OP[0], OP[1], D1 - .02, D1 + .02, OP[2] - .016, OP[2] + .016, .35), 'goldWood')
# seconde salle : mur galerie (droite) et mur du fond marine
I.face(sbox(D1 + .3, 0, D2, CE), 'yz', 4.9, 'navyInt', -1, 1.25); I.face(sbox(X0, 0, 4.9, CE), 'xz', D2, 'navyInt', 1, .9)
# mur derrière le bar + retour vers la cuisine
I.face(sbox(XA1, 0, X1, CE), 'xz', D1, 'navyInt', 1, .9)

# plinthes
for a, b, y, s in ((XA1, 6.9, Y0, 1), (8.4, X1, Y0, 1), (X0, XA0, Y0, 1)): VI.add(g_box(a, b, y, y + .014, 0, .09, .5), 'white')
for a, b in ((OP[1] + .02, XA0),): VI.add(g_box(a, b, D1 - .014, D1, 0, .09, .5), 'white')
for a, b, x, s in ((Y0, D1, X0, 1), (D1 + .3, D2, X0, 1), (Y0, D1, X1, -1), (Y0, AY0, XA0, -1), (Y0, AY0, XA1, 1), (D1 + .3, D2, 4.9, -1)):
    VI.add(g_box(min(x, x + s * .014), max(x, x + s * .014), a, b, 0, .09, .5), 'white')
VI.add(g_box(X0, 4.9, D2 - .014, D2, 0, .09, .5), 'white')

# ------------------------------------------------------------------ bar
BX0, BX1, BY0, BY1, BH = 5.84, 10.3, 3.62, 4.27, 1.10
I.box(BX0, BX1, BY0, BY1, 0, BH, 'oakLight', 'y', 1.2); I.box(BX0, BX1, BY0, BY1, 0, BH, 'navyInt', 'xXY', .8)
for x in np.arange(BX0 + .02, BX1, .148): VI.add(g_box(x, x + .006, BY0 - .0015, BY0 + .002, .09, BH - .03, .3), 'black')
VI.add(g_box(BX0, BX1, BY0 + .03, BY0 + .05, 0, .09, .5), 'black')
I.slab((BX0 + BX1) / 2 + .01, (BY0 + BY1) / 2, BX1 - BX0 + .10, BY1 - BY0 + .10, BH, BH + .045, 'navyInt', r=.02, b=.006)
# hotte marine au-dessus du comptoir, avec enseigne et spots
hood = Polygon([(5.62, 6.2), (5.62, 4.35), (6.35, 3.42), (10.45, 3.42), (10.45, 6.2)])
HZ = 2.12
I.face(hood, 'xy', HZ, 'navyInt', -1, .7)
hp = [(5.62, 6.2), (5.62, 4.35), (6.35, 3.42), (10.45, 3.42), (10.45, 6.2)]
I.ring(np.array(hp), 'xy', HZ, CE, 'navyInt', inward=False, closed=False, dens=1.0, brk=20)
trim(VI, np.array([[5.62, 6.18, HZ + .008], [5.62, 4.35, HZ + .008], [6.35, 3.42, HZ + .008], [10.45, 3.42, HZ + .008], [10.45, 6.18, HZ + .008]]), .022)
for poly, mat, th in lockup(8.42, 2.56, .168): VI.add(g_extrude(shapely.segmentize(poly, .35), 'xz', 3.42, 3.42 - th, back=False), mat)
for x in (6.75, 7.65, 8.55, 9.45, 10.05): LIGHTS.append(('spot', (x, 3.78, HZ - .03), (x, 3.9, 0), 13, 95, 'warm')); emit('warm', g_tr(spot_disc(), T(x, 3.78, HZ))); VI.add(g_tr(spot_ring(), T(x, 3.78, HZ)), 'steel')
for x in (7.2, 8.4, 9.6): LIGHTS.append(('spot', (x, 2.75, CE - .02), (x, 3.42, 2.5), 11, 80, 'warm')); emit('warm', g_tr(spot_disc(), T(x, 2.75, CE))); VI.add(g_tr(spot_ring(), T(x, 2.75, CE)), 'letter')
# étagères du fond, bouteilles, verrerie
SX0, SX1, SY = 6.1, 10.3, 5.78
for x in np.linspace(SX0, SX1, 6): VI.add(g_box(x - .015, x + .015, SY, D1, .9, HZ, .35), 'black')
for z in (.92, 1.24, 1.55, 1.86): VI.add(g_box(SX0, SX1, SY, D1, z - .012, z + .012, .4), 'black')
VI.add(g_box(SX0, SX1, 5.55, D1, 0, .90, .5), 'navyInt'); VI.add(g_box(SX0 - .02, SX1 + .02, 5.52, D1, .90, .93, .5), 'navyInt')
for z in (1.24, 1.55, 1.86): LIGHTS.append(('led', ((SX0 + SX1) / 2, SY + .06, z - .02), SX1 - SX0))
btypes = [('green1', 'label'), ('green2', 'label'), ('amber', 'label'), ('blanc', 'paper'), ('green1', 'paper'), ('amber', 'paper')]
for z in (.935, 1.255, 1.565):
    for k in range(5):
        a = SX0 + k * (SX1 - SX0) / 5 + .08; kind = (k * 2 + int(z * 10)) % 5
        if kind in (0, 1, 3):
            for j in range(6):
                if rs.rand() < .12: continue
                b, l = btypes[rs.randint(6)]; hh = rs.uniform(.24, .285); M = T(a + j * .125, SY + .16 + rs.uniform(-.02, .03), z) @ R('z', rs.uniform(-25, 25))
                VI.add(bottle(hh, .034), b, M); VI.add(bottle_label(hh, .034), l, M)
                if j % 2 and rs.rand() < .7:
                    b, l = btypes[rs.randint(6)]; VI.add(bottle(hh, .034), b, T(a + j * .125 + .06, SY + .30, z))
        else:
            for j in range(6):
                for q in range(2): GLASSES.append(('t' if kind == 2 else 'w', a + j * .115, SY + .14 + q * .13, z, 0))
# machine à café, tireuse, verres sur le comptoir
cxm = 6.72; VI.add(g_box(cxm - .36, cxm + .36, 5.56, 6.0, .94, .99, b=.01), 'black'); VI.add(g_box(cxm - .35, cxm + .35, 5.62, 6.02, 1.10, 1.36, b=.025), 'steel'); VI.add(g_box(cxm - .33, cxm + .33, 5.80, 6.02, .99, 1.12), 'black')
VI.add(g_box(cxm - .36, cxm + .36, 5.60, 6.02, 1.36, 1.39, b=.008), 'black')
for x in (cxm - .17, cxm + .17): VI.add(g_tr(g_lathe([(.034, 0), (.036, .05), (.03, .06)], 12), T(x, 5.70, 1.045)), 'steel'); VI.add(g_tube([(x, 5.70, 1.06), (x, 5.52, 1.045)], .012, 7), 'black')
for i in range(5): VI.add(g_tr(g_lathe([(0, 0), (.026, 0), (.038, .05), (.036, .052), (0, .01)], 12), T(cxm - .24 + i * .12, 5.8, 1.39)), 'letter')
tx = 8.05; VI.add(g_tr(g_lathe([(.055, 0), (.055, .015), (.028, .03), (.026, .30), (.036, .32), (.036, .37), (.02, .39), (0, .395)], 16), T(tx, 3.98, BH + .045)), 'brass')
VI.add(g_tube([(tx, 3.98, BH + .375), (tx, 3.90, BH + .385), (tx, 3.86, BH + .33)], .011, 7), 'brass'); VI.add(g_tube([(tx, 3.96, BH + .43), (tx, 3.955, BH + .56)], .011, 7), 'black')
for i in range(6):
    for q in range(2): GLASSES.append(('t', 9.1 + i * .098, 3.98 + q * .10, BH + .045, 0))
for i in range(4): GLASSES.append(('w', 8.45 + i * .11, 4.02, BH + .045, 0))
VI.add(g_box(7.0, 7.30, 3.74, 3.95, BH + .045, BH + .075), 'paper'); VI.add(g_box(7.02, 7.31, 3.75, 3.96, BH + .075, BH + .10), 'napkin')
for g, m in orchid(np.random.RandomState(2)): VI.add(g, m, T(5.42, 4.22, 1.165) @ R('z', 200) @ S(1.12))
for g, m in orchid(np.random.RandomState(6)): VI.add(g, m if m != 'potblue' else 'letter', T(10.0, 4.0, BH + .045) @ R('z', 40) @ S(.72))

# tableau géométrique et fenêtres latérales
def framed(vc, name, c, w, h, normal, depth=.035, fw=.022, mat='black'):
    n = np.array(normal, float); c = np.array(c, float); r = np.cross((0, 0, 1), n)
    plane(name, c + n * (depth - .008), w, h, normal)
    a = abs(n); pl = 'xz' if a[1] > .5 else 'yz'; u = c[0] if pl == 'xz' else c[1]; d = c[1] if pl == 'xz' else c[0]; s = n[1] if pl == 'xz' else n[0]
    o = sbox(u - w / 2 - fw, c[2] - h / 2 - fw, u + w / 2 + fw, c[2] + h / 2 + fw)
    vc.add(g_extrude(o.difference(sbox(u - w / 2, c[2] - h / 2, u + w / 2, c[2] + h / 2)), pl, d, d + s * depth, div=.3), mat)
    vc.add(g_extrude(sbox(u - w / 2, c[2] - h / 2, u + w / 2, c[2] + h / 2), pl, d + s * .002, d + s * (depth - .010), back=False), 'black')


framed(VI, 'abstract', (X1, 3.48, 1.62), .96, .96, (-1, 0, 0))
framed(VI, 'floral', (X0, 4.35, 1.82), 1.68, 1.05, (1, 0, 0))

# ------------------------------------------------------------------ sas vitré
VX0, VX1, VY1, VZ = 6.96, 8.36, 1.72, 2.22
def posts(pl, d0, d1, a0, a1, z0, z1, w=.045, mids=()):
    g = sbox(a0, z0, a1, z1).difference(sbox(a0 + w, z0 + w, a1 - w, z1 - w))
    for m in mids: g = g.union(sbox(m - w / 2, z0, m + w / 2, z1))
    return g_extrude(g, pl, d0, d1, div=.4)
for x in (VX0, VX1): VI.add(posts('yz', x - .025, x + .025, Y0, VY1, 0, VZ), 'grey'); GLASS_I.append(('yz', sbox(Y0 + .055, .055, VY1 - .055, VZ - .055), x))
SD = (7.20, 8.14)
VI.add(posts('xz', VY1 - .025, VY1 + .025, VX0, SD[0], 0, VZ), 'grey'); VI.add(posts('xz', VY1 - .025, VY1 + .025, SD[1], VX1, 0, VZ), 'grey')
VI.add(g_box(VX0, VX1, VY1 - .03, VY1 + .03, 2.12, VZ, .35), 'grey')
for a, b in ((VX0, SD[0]), (SD[1], VX1)): GLASS_I.append(('xz', sbox(a + .05, .055, b - .05, VZ - .1), VY1))
VI.add(g_box(VX0 - .04, VX1 + .04, Y0, VY1 + .04, VZ, VZ + .10, .35), 'white')
iw = SD[1] - SD[0] - .02; il = sbox(0, .01, iw, 2.11).difference(sbox(.075, .14, iw - .075, 2.03))
DOORS['sas'] = dict(origin=(SD[1] - .01, VY1, 0), parts=[(g_tr(g_extrude(il, 'xz', -.02, .02, div=.35), S(-1, 1, 1)), 'grey'), (g_tube([(-iw + .04, -.05, .95), (-iw + .04, -.05, 1.25)], .010, 7), 'steel')], glass=shapely.affinity.scale(sbox(.075, .14, iw - .075, 2.03), -1, 1, origin=(0, 0)), gy=0)
VI.add(g_box(7.15, 8.17, .5, 1.6, .001, .012), 'black')                 # paillasson

# ------------------------------------------------------------------ miroir doré
mx, mz, mw, mh, fw_ = 3.68, 1.80, 1.86, .92, .125
def ornate(L, H, w):
    """Cadre sculpté : profil bombé + rinceaux en relief."""
    gs = []; prof_n = 9
    for (ln, M) in ((L, T(0, 0, H / 2)), (L, R('y', 180) @ T(0, 0, H / 2)), (H, R('y', 90) @ T(0, 0, L / 2)), (H, R('y', -90) @ T(0, 0, L / 2))):
        n = int(ln / .0125); P, F = [], []
        for i in range(n + 1):
            u = i / n
            for j in range(prof_n):
                v = j / (prof_n - 1); xe = ln / 2 + w * v; x = -xe + 2 * xe * u
                base = .018 + .030 * sin(pi * min(1, v * 1.05)) ** .8 + .012 * (v > .88)
                ph = x * 2 * pi / .118
                orn = .016 * sin(pi * v) * (.5 + .5 * sin(ph + 3.2 * sin(pi * v) * cos(ph * .5))) + .007 * sin(pi * v) * abs(sin(ph * 2.0 + v * 7))
                P.append((x, -(base + orn), w * v))
            
        for i in range(n):
            for j in range(prof_n - 1): a = i * prof_n + j; F.append([a, a + prof_n, a + prof_n + 1, a + 1])
        gs.append(g_tr((np.array(P), F), M))
    return g_merge(*gs)
VI.add(g_tr(ornate(mw, mh, fw_), T(mx, D1 - .002, mz)), 'gold'); PLANES['mirror'] = (np.array([[mx - mw / 2, D1 - .016, mz - mh / 2], [mx + mw / 2, D1 - .016, mz - mh / 2], [mx + mw / 2, D1 - .016, mz + mh / 2], [mx - mw / 2, D1 - .016, mz + mh / 2]]), [[0, 1, 2, 3]], np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float))
VI.add(g_extrude(sbox(mx - mw / 2 - .1, mz - mh / 2 - .1, mx + mw / 2 + .1, mz + mh / 2 + .1), 'xz', D1 - .012, D1, back=False), 'black')

# étagères à vin
for z, xs in ((1.62, (.72, .98, 1.24)), (2.05, (.84, 1.14))):
    VI.add(g_box(XA0 - .17, XA0, .56, 1.42, z - .012, z + .012, .3), 'letter')
    for i, y in enumerate(xs): b = ['green1', 'blanc', 'amber', 'green1', 'green2'][i + (3 if z > 2 else 0)]; M = T(XA0 - .085, y, z + .012) @ R('z', -90); VI.add(bottle(.30, .038), b, M); VI.add(bottle_label(.30, .038), 'label', M)
# convecteurs
for x0, x1, y in ((3.75, 4.75, Y0),): VI.add(g_box(x0, x1, y, y + .09, .18, .68, b=.012), 'letter')
VI.add(g_box(X1 - .09, X1, 3.05, 3.95, .18, .66, b=.012), 'letter')

# seconde salle : applique, éventail, suspension à feuilles
VI.add(g_tr(g_lathe([(0, 0), (.02, .0), (.075, .13), (.072, .131), (.0, .03)], 16), T(X0 + .075, 9.0, 1.72)), 'goldLeaf'); emit('warm', g_tr(g_lathe([(.0, .118), (.068, .121)], 16), T(X0 + .075, 9.0, 1.72)))
LIGHTS.append(('spot', (X0 + .10, 9.0, 1.85), (X0 + .06, 9.0, 3.0), 16, 120, 'warm'))
fan = []
for i in range(11): fan.append(g_tr(leaf(.62, .115, .05, 5), T(X0 + .03, 7.75, 1.38) @ R('x', 0) @ np.array([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1.]]) @ R('z', -62 + i * 12.4)))
VI.add(g_merge(*fan), 'goldLeaf')
def leaf_lamp(c, n=20, r=.42):
    lv = []
    rr = np.random.RandomState(9)
    for i in range(n):
        a = 360 * i / n + rr.uniform(-7, 7); q = r * (.62 + .38 * ((i * 7) % 5) / 4)
        lv.append(g_tr(leaf(q, .085, .16, 5), T(*c) @ R('z', a) @ T(0, .06, 0) @ R('x', -8 + rr.uniform(-10, 14)) @ R('y', rr.uniform(-22, 22))))
    VI.add(g_merge(*lv), 'goldLeaf'); VI.add(g_tr(g_lathe([(0, 0), (.07, .0), (.075, .07), (.05, .1), (0, .1)], 16), T(c[0], c[1], CE - .1)), 'goldLeaf')
    emit('warm', g_tr(ellipsoid(.045, .045, .03, 12, 6), T(c[0], c[1], c[2] + .035)))
    LIGHTS.append(('point', (c[0], c[1], c[2] - .03), 26, 'warm'))
leaf_lamp((2.75, 9.55, CE - .20)); leaf_lamp((1.55, 2.0, CE - .20), 18, .38)

# ------------------------------------------------------------------ spots encastrés
def ceiling_spot(x, y, w=34, ang=112, tgt=None):
    LIGHTS.append(('spot', (x, y, CE - .02), tgt or (x, y, 0), w, ang, 'warm')); emit('warm', g_tr(spot_disc(), T(x, y, CE))); VI.add(g_tr(spot_ring(), T(x, y, CE)), 'letter')
for x in (3.05, 4.35): 
    for y in (1.35, 3.1, 4.95): ceiling_spot(x, y)
ceiling_spot(1.4, 4.95); ceiling_spot(1.2, 3.45, 24)
for x in (6.15, 7.66, 9.2, 10.8): ceiling_spot(x, 2.45)
for x in (6.15, 9.4, 10.9): ceiling_spot(x, 1.15, 26)
for y in (7.2, 11.6): ceiling_spot(1.5, y, 24)
for y in np.linspace(7.05, 11.85, 6): ceiling_spot(3.72, y, 46, 74, (4.9, y, 1.15))     # mise en lumière de la galerie

# ------------------------------------------------------------------ tables dressées
CHAIR, BASE, NAP, FORK, KNIFE = chair(), table_base(.735 - OAK_T), napkin(), fork(), knife()
TABLES = []


def table(x, y, chairs, w=.70, d=.70, hero=False, setup=True):
    """chairs : côtés occupés parmi N(+Y) S(-Y) E(+X) O(-X)."""
    TABLES.append((x, y, w, d)); H = .735
    I.slab(x, y, w, d, H - OAK_T, H, 'oak', r=.022, b=.005, dens=2.6 if hero else 1.25, uvoff=rs.rand(2))
    for g, m in BASE: VI.add(g, m, T(x, y, 0))
    for s in chairs:
        a, dx, dy = dict(S=(180, 0, -1), N=(0, 0, 1), E=(-90, 1, 0), O=(90, -1, 0))[s]
        e = (d if s in 'NS' else w) / 2 + .20 + rs.uniform(-.015, .03); M = T(x + dx * e, y + dy * e, 0) @ R('z', a + rs.uniform(-6, 6))
        for g, m in CHAIR: VI.add(g, m, M)
        if setup:
            B = T(x + dx * ((w if s in 'EO' else d) / 2), y + dy * ((d if s in 'NS' else w) / 2), H) @ R('z', a)
            nx = -.02
            VI.add(NAP, 'napkin', B @ T(nx, -.155, .0008) @ R('z', 4)); VI.add(FORK, 'steel', B @ T(nx - .045, -.245, .009) @ R('z', -3)); VI.add(KNIFE, 'steel', B @ T(nx + .0, -.25, .0085) @ R('z', -8))
            for k, ox, oy in (('w', -.215, -.285), ('t', -.255, -.185)):
                q = xf(B, np.array([[ox, oy, 0]]))[0]; GLASSES.append((k, q[0], q[1], q[2] + .0005, rs.uniform(0, 360)))


# trois tables le long du mur au miroir
for x in (2.97, 3.68, 4.39): table(x, 5.12, 'NS')
# deux tables centrales (table d'honneur : carte et mise en place)
table(3.32, 2.72, 'NS', hero=True); table(4.03, 2.72, 'NS')
table(1.05, 4.35, 'NS'); table(1.02, 1.55, 'E'); table(4.52, 1.02, 'O', w=.66)
# côté bar
table(6.05, 1.02, 'O'); table(9.45, 1.05, 'EO'); table(10.95, 1.75, 'NS'); table(10.98, 4.55, 'S')
# seconde salle, le long du mur
table(.98, 10.2, 'NS'); table(.98, 11.62, 'S')
# table haute et tabourets
VI.add(g_box(.62, 1.12, 7.0, 8.3, 1.03, 1.07, .3), 'black')
for x in (.65, 1.09):
    for y in (7.03, 8.27): VI.add(g_box(x - .02, x + .02, y - .02, y + .02, 0, 1.03, .35), 'black')
for y in (7.3, 7.98):
    for g, m in stool(): VI.add(g, m, T(1.38, y, 0))
for y in (7.2, 7.65, 8.05): GLASSES.append(('w', .88, y, 1.07, 0))
# banquette de plantes : succulente sur la tablette
VI.add(g_tr(g_lathe([(0, 0), (.04, 0), (.055, .075), (.05, .076), (0, .06)], 14), T(5.05, 4.55, 1.165)), 'letter')
VI.add(g_merge(*[g_tr(leaf(.10 + .02 * (i % 3), .028, .5, 3), T(5.05, 4.55, 1.225) @ R('z', i * 31) @ R('x', 25 + (i % 4) * 13)) for i in range(16)]), 'leaf')

# carte posée sur la table d'honneur
MCX, MCY = 3.115, 2.555
mc = T(MCX, MCY, .7358) @ R('z', 5)
Pm = xf(mc, np.array([[-.098, -.138, .0022], [.098, -.138, .0022], [.098, .138, .0022], [-.098, .138, .0022]])); PLANES['menuCard'] = (Pm, [[0, 1, 2, 3]], np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float))
VI.add(g_box(-.0985, .0985, -.1385, .1385, 0, .002), 'paper', mc)

# ------------------------------------------------------------------ galerie de photos (mur de droite, seconde salle)
PH = [('p18', 1560, 1112), ('p21', 812, 1076), ('p13', 812, 608), ('p10', 896, 1192), ('p14', 808, 608), ('p22', 808, 1440),
      ('p9', 896, 1192), ('p15', 812, 812), ('p23', 808, 1080), ('p19', 812, 896), ('p20', 1560, 1952), ('p16', 808, 608)]
rows = [PH[:6], PH[6:]]
GAL = []
for r_, (row, zc) in enumerate(zip(rows, (1.98, 1.06))):
    hh = .76; ws = [hh * a / b for _, a, b in row]; tot = sum(ws); gap = (5.30 - tot) / (len(row) - 1); gap = min(gap, .24)
    y = 9.45 + (tot + gap * (len(row) - 1)) / 2                        # vu depuis -X : +Y est à gauche
    for (n, a, b), w in zip(row, ws):
        framed(VI, 'photo_' + n, (4.9, y - w / 2, zc), w, hh, (-1, 0, 0), .030, .020, 'gold'); GAL.append((n, y - w / 2, zc, w, hh)); y -= w + gap
# vos deux photos de la salle, au fond
framed(VI, 'photo_p12', (1.72, D2, 1.62), 1.36, 1.36 * 1304 / 1560, (0, -1, 0), .034, .026, 'gold'); framed(VI, 'photo_p8', (3.38, D2, 1.62), .84, .84 * 1192 / 896, (0, -1, 0), .034, .026, 'gold')
ceiling_spot(1.72, 11.2, 44, 78, (1.72, D2, 1.35)); ceiling_spot(3.38, 11.2, 36, 70, (3.38, D2, 1.35))
print('galerie', [(g[0], round(g[1], 2), round(g[3], 2)) for g in GAL])
