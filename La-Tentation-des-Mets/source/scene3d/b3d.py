"""Petite bibliothèque de modélisation : surfaces planes « lightmappées » (LM) et objets éclairés aux sommets (VC)."""
import math
import numpy as np
import shapely
from math import pi, sin, cos, radians as rad
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box as sbox
from shapely.ops import unary_union
from scipy.ndimage import maximum_filter1d

MATS = {}


def material(name, color, tile=1.0):
    if isinstance(color, str):
        h = color.lstrip('#')
        c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.
        c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    else:
        c = np.array(color, float)
    MATS[name] = dict(color=c, tile=tile)


def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    return [p for p in g.geoms if isinstance(p, Polygon) and p.area > 1e-9]


def triangulate(poly):
    """(pts Nx2, tris Mx3) d'un polygone avec trous, orientation trigonométrique."""
    P, T, idx = [], [], {}
    for g in polys(poly):
        for t in shapely.constrained_delaunay_triangles(g).geoms:
            c = np.array(t.exterior.coords)[:3]
            if (c[1, 0] - c[0, 0]) * (c[2, 1] - c[0, 1]) - (c[1, 1] - c[0, 1]) * (c[2, 0] - c[0, 0]) < 0:
                c = c[::-1]
            tri = []
            for q in c:
                k = (round(q[0], 6), round(q[1], 6))
                if k not in idx: idx[k] = len(P); P.append(k)
                tri.append(idx[k])
            if len(set(tri)) == 3: T.append(tri)
    return np.array(P, float), T


def to3(plane, uv, d):
    """2D -> 3D. plan 'xz' (y=d), 'yz' (x=d), 'xy' (z=d)."""
    uv = np.asarray(uv, float); n = len(uv); d = np.broadcast_to(np.asarray(d, float), (n,))
    if plane == 'xz': return np.stack([uv[:, 0], d, uv[:, 1]], 1)
    if plane == 'yz': return np.stack([d, uv[:, 0], uv[:, 1]], 1)
    return np.stack([uv[:, 0], uv[:, 1], d], 1)


# normale obtenue pour une orientation trigonométrique dans chaque plan
PLN = {'xz': np.array([0, -1., 0]), 'yz': np.array([1., 0, 0]), 'xy': np.array([0, 0, 1.])}


def box_uv(P, n, tile):
    a = np.abs(n)
    if a[2] >= a[0] and a[2] >= a[1]: q = P[:, [0, 1]]
    elif a[1] >= a[0]: q = P[:, [0, 2]]
    else: q = P[:, [1, 2]]
    return q / tile


def arc(cx, cy, rx, ry, a0, a1, n):
    t = np.linspace(rad(a0), rad(a1), n)
    return [(cx + rx * cos(a), cy + ry * sin(a)) for a in t]


def arch_poly(x0, x1, z0, zs, n=14, ry=None):
    """Baie : côtés droits jusqu'à zs puis arc (plein cintre par défaut)."""
    r = (x1 - x0) / 2
    return Polygon([(x0, z0), (x1, z0)] + arc((x0 + x1) / 2, zs, r, ry or r, 0, 180, n))


# ================================================================= LM
class LM:
    def __init__(s, name): s.name = name; s.ch = []

    def chart(s, P, N, F, uvm, mat, dens=1., uv0=None):
        P = np.asarray(P, float); N = np.asarray(N, float)
        if N.ndim == 1: N = np.tile(N, (len(P), 1))
        if uv0 is None: uv0 = box_uv(P, N.mean(0), MATS[mat]['tile'])
        s.ch.append(dict(P=P, N=N, F=F, uvm=np.asarray(uvm, float), mat=mat, dens=dens, uv0=np.asarray(uv0, float)))

    def face(s, poly, plane, d, mat, sign=1, dens=1., uv0=None):
        """Face plane ; sign=+1 : normale PLN[plane], -1 : opposée."""
        for g in polys(poly):
            uv, T = triangulate(g)
            if not T: continue
            if sign < 0: T = [t[::-1] for t in T]
            P = to3(plane, uv, d)
            u0 = None if uv0 is None else uv0(P)
            s.chart(P, PLN[plane] * sign, T, uv, mat, dens, u0)

    def ring(s, pts, plane, d0, d1, mat, inward=True, dens=1., brk=38, closed=True, uv0=None):
        """Parois d'un contour (tableaux de baies, intrados d'arche) entre d0 et d1. pts en sens trigonométrique."""
        pts = np.asarray(pts, float)
        if closed and np.allclose(pts[0], pts[-1]): pts = pts[:-1]
        n = len(pts); m = n if closed else n - 1
        seg = [(i, (i + 1) % n) for i in range(m)]
        dv = np.array([pts[b] - pts[a] for a, b in seg]); L = np.linalg.norm(dv, axis=1)
        flat = np.array([plane != 'xy' and abs(pts[a][1]) < 1e-6 and abs(pts[b][1]) < 1e-6 for a, b in seg])
        keep = (L > 1e-6) & ~flat; seg = [q for q, k in zip(seg, keep) if k]; dv = dv[keep]; L = L[keep]; dv /= L[:, None]
        # normale 2D vers l'intérieur du contour trigonométrique = gauche
        nm = np.stack([-dv[:, 1], dv[:, 0]], 1) * (1 if inward else -1)
        runs, cur = [], [0]
        for i in range(1, len(seg)):
            ang = math.degrees(math.acos(np.clip(dv[i] @ dv[i - 1], -1, 1)))
            if ang > brk or seg[i][0] != seg[i - 1][1]: runs.append(cur); cur = []
            cur.append(i)
        runs.append(cur)
        for r in runs:
            A = [pts[seg[r[0]][0]]] + [pts[seg[i][1]] for i in r]
            nn = [nm[r[0]]] + [(nm[r[k]] + nm[r[k + 1]]) for k in range(len(r) - 1)] + [nm[r[-1]]]
            nn = np.array([q / np.linalg.norm(q) for q in nn])
            A = np.array(A); k = len(A)
            c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))])
            P = np.concatenate([to3(plane, A, d0), to3(plane, A, d1)])
            z = np.zeros(k)
            if plane == 'xz': N3 = np.stack([nn[:, 0], z, nn[:, 1]], 1)
            elif plane == 'yz': N3 = np.stack([z, nn[:, 0], nn[:, 1]], 1)
            else: N3 = np.stack([nn[:, 0], nn[:, 1], z], 1)
            N3 = np.concatenate([N3, N3])
            F = []
            for i in range(k - 1):
                q = [i, i + 1, k + i + 1, k + i]
                fn = np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]])
                if fn @ (N3[i] + N3[i + 1]) < 0: q = q[::-1]
                F.append(q)
            uvm = np.concatenate([np.stack([c, np.zeros(k)], 1), np.stack([c, np.full(k, abs(d1 - d0))], 1)])
            u0 = None if uv0 is None else uv0(P, uvm)
            s.chart(P, N3, F, uvm, mat, dens, u0)

    def box(s, x0, x1, y0, y1, z0, z1, mat, faces='xXyYzZ', dens=1.):
        for f in faces:
            if f == 'x': s.face(sbox(y0, z0, y1, z1), 'yz', x0, mat, -1, dens)
            if f == 'X': s.face(sbox(y0, z0, y1, z1), 'yz', x1, mat, 1, dens)
            if f == 'y': s.face(sbox(x0, z0, x1, z1), 'xz', y0, mat, 1, dens)
            if f == 'Y': s.face(sbox(x0, z0, x1, z1), 'xz', y1, mat, -1, dens)
            if f == 'z': s.face(sbox(x0, y0, x1, y1), 'xy', z0, mat, -1, dens)
            if f == 'Z': s.face(sbox(x0, y0, x1, y1), 'xy', z1, mat, 1, dens)

    def slab(s, cx, cy, w, d, z0, z1, mat, r=.03, b=.006, dens=1., rot=0, uvoff=(0, 0)):
        """Plateau aux angles arrondis, arêtes adoucies, dessous compris."""
        base = sbox(-w / 2 + r, -d / 2 + r, w / 2 - r, d / 2 - r).buffer(r, quad_segs=4)
        inner = base.buffer(-b, quad_segs=4)
        tile = MATS[mat]['tile']; c, si = cos(rad(rot)), sin(rad(rot))

        def tr(P, vec=False):
            Q = P.copy(); Q[:, 0] = P[:, 0] * c - P[:, 1] * si; Q[:, 1] = P[:, 0] * si + P[:, 1] * c
            if not vec: Q[:, 0] += cx; Q[:, 1] += cy
            return Q
        for z, sg, pl in ((z1, 1, inner), (z0, -1, base)):
            uv, T = triangulate(pl)
            if sg < 0: T = [t[::-1] for t in T]
            P = to3('xy', uv, z)
            s.chart(tr(P), np.array([0, 0, 1. * sg]), T, uv, mat, dens if sg > 0 else dens * .35, uv / tile + np.array(uvoff))
        A = np.array(base.exterior.coords)[::-1]; A = A if Polygon(A).exterior.is_ccw else A[::-1]
        k = len(A); dv = np.roll(A[:-1], -1, 0) - A[:-1]; nn = np.stack([dv[:, 1], -dv[:, 0]], 1); nn /= np.linalg.norm(nn, axis=1)[:, None]
        nv = nn + np.roll(nn, 1, 0); nv /= np.linalg.norm(nv, axis=1)[:, None]; nv = np.concatenate([nv, nv[:1]])
        c0 = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))])
        rows = [(0, z0, 0), (0, z1 - b, 0), (-b * .3, z1 - b * .3, .7), (-b, z1, 1)]
        P, N, U = [], [], []
        for off, z, up in rows:
            q = A + nv * off
            P.append(to3('xy', q, z)); N.append(np.concatenate([nv * math.sqrt(1 - up * up), np.full((k, 1), up)], 1))
            U.append(np.stack([c0, np.full(k, (z - z0) + (-off))], 1))
        P, N, U = map(np.concatenate, (P, N, U)); F = []
        for r_ in range(3):
            for i in range(k - 1):
                a = r_ * k + i; F.append([a, a + 1, a + k + 1, a + k])
        s.chart(tr(P), tr(N, True), F, U, mat, dens, U / tile + np.array([.13, .4]))

    def pack(s, size=2048, pad=5):
        def attempt(ppm):
            rects = []
            for i, c in enumerate(s.ch):
                e = np.ptp(c['uvm'], axis=0) * c['dens'] * ppm
                w, h = max(3, math.ceil(e[0]) + 1) + 2 * pad, max(3, math.ceil(e[1]) + 1) + 2 * pad
                rot = h > w
                rects.append((min(w, h), max(w, h), i, rot))
            rects.sort(key=lambda r: (-r[0], -r[1]))
            sky = np.zeros(size, int); out = {}
            for h, w, i, rot in rects:
                if w > size or h > size: return None
                m = maximum_filter1d(sky, w, origin=-(w // 2))[:size - w + 1] if w > 1 else sky
                x = int(np.argmin(m)); y = int(sky[x:x + w].max())
                if y + h > size: return None
                sky[x:x + w] = y + h; out[i] = (x, y, rot)
            return out
        lo, hi = 5., 600.
        best = None
        for _ in range(18):
            mid = (lo + hi) / 2; r = attempt(mid)
            if r: best, lo = (mid, r), mid
            else: hi = mid
        ppm, r = best
        for i, c in enumerate(s.ch):
            x, y, rot = r[i]
            q = (c['uvm'] - c['uvm'].min(0)) * c['dens'] * ppm
            if rot: q = q[:, ::-1]
            c['uv1'] = (q + np.array([x + pad + .5, y + pad + .5])) / size
        print(f'[{s.name}] {len(s.ch)} surfaces, {ppm:.0f} px/m', flush=True)
        return ppm


# ================================================================= VC
def xf(M, P): return P @ np.array(M)[:3, :3].T + np.array(M)[:3, 3]


def T(x=0, y=0, z=0): m = np.eye(4); m[:3, 3] = (x, y, z); return m


def R(ax, deg):
    a = rad(deg); c, s_ = cos(a), sin(a); m = np.eye(4)
    if ax == 'z': m[:2, :2] = [[c, -s_], [s_, c]]
    if ax == 'x': m[1:3, 1:3] = [[c, -s_], [s_, c]]
    if ax == 'y': m[0, 0], m[0, 2], m[2, 0], m[2, 2] = c, s_, -s_, c
    return m


def S(x, y=None, z=None):
    y = x if y is None else y; z = x if z is None else z
    return np.diag([x, y, z, 1.])


class VC:
    def __init__(s, name): s.name = name; s.parts = []

    def add(s, geo, mat, M=None, uv='box', uvrot=False):
        P, F = geo; P = np.asarray(P, float)
        if not len(F): return
        L = []
        if uv == 'box' and mat in MATS:
            t = MATS[mat]['tile']
            for f in F:
                q = P[f]; n = np.cross(q[1] - q[0], q[2] - q[0]) if len(f) == 3 else np.cross(q[2] - q[0], q[3 % len(f)] - q[1])
                u = box_uv(q, n, t); L.append(u[:, ::-1] if uvrot else u)
        elif callable(uv):
            for f in F: L.append(uv(P[f]))
        else:
            for f in F: L.append(np.zeros((len(f), 2)))
        if M is not None:
            Q = xf(M, P)
            if np.linalg.det(np.array(M)[:3, :3]) < 0: F = [f[::-1] for f in F]; L = [l[::-1] for l in L]
        else: Q = P
        s.parts.append((Q, F, mat, L))


def g_merge(*gs):
    P, F, o = [], [], 0
    for p, f in gs:
        P.append(np.asarray(p, float)); F += [[i + o for i in q] for q in f]; o += len(p)
    return np.concatenate(P), F


def g_tr(g, M):
    P, F = g; Q = xf(M, np.asarray(P, float))
    if np.linalg.det(np.array(M)[:3, :3]) < 0: F = [f[::-1] for f in F]
    return Q, F


def g_box(x0, x1, y0, y1, z0, z1, div=None, b=0):
    """Pavé ; div : longueur max d'arête (pour l'éclairage aux sommets) ; b : chanfrein."""
    if b:
        X = [x0, x0 + b, x1 - b, x1]; Y = [y0, y0 + b, y1 - b, y1]; Z = [z0, z0 + b, z1 - b, z1]
        P, F, idx = [], [], {}

        def v(i, j, k):
            # sommet ramené sur le chanfrein
            e = [i in (0, 3), j in (0, 3), k in (0, 3)]
            if (i, j, k) not in idx: idx[(i, j, k)] = len(P); P.append((X[i], Y[j], Z[k]))
            return idx[(i, j, k)]
        F += [[v(1, 1, 3), v(2, 1, 3), v(2, 2, 3), v(1, 2, 3)], [v(1, 2, 0), v(2, 2, 0), v(2, 1, 0), v(1, 1, 0)],
              [v(1, 0, 1), v(2, 0, 1), v(2, 0, 2), v(1, 0, 2)], [v(2, 3, 1), v(1, 3, 1), v(1, 3, 2), v(2, 3, 2)],
              [v(3, 1, 1), v(3, 2, 1), v(3, 2, 2), v(3, 1, 2)], [v(0, 2, 1), v(0, 1, 1), v(0, 1, 2), v(0, 2, 2)]]
        for (j, jo) in ((1, 0), (2, 3)):
            for (k, ko) in ((1, 0), (2, 3)):
                q = [v(1, jo, k), v(2, jo, k), v(2, j, ko), v(1, j, ko)]; F.append(q)
        for (i, io) in ((1, 0), (2, 3)):
            for (k, ko) in ((1, 0), (2, 3)):
                q = [v(io, 1, k), v(io, 2, k), v(i, 2, ko), v(i, 1, ko)]; F.append(q)
        for (i, io) in ((1, 0), (2, 3)):
            for (j, jo) in ((1, 0), (2, 3)):
                q = [v(io, j, 1), v(i, jo, 1), v(i, jo, 2), v(io, j, 2)]; F.append(q)
                for (k, ko) in ((1, 0), (2, 3)):
                    F.append([v(io, j, k), v(i, jo, k), v(i, j, ko)])
        return orient(np.array(P, float), F)
    def cuts(a, b_):
        n = max(1, math.ceil((b_ - a) / div)) if div else 1
        return np.linspace(a, b_, n + 1)
    X, Y, Z = cuts(x0, x1), cuts(y0, y1), cuts(z0, z1)
    P, F = [], []

    def grid(A, B, fn, flip):
        o = len(P)
        for a in A:
            for b_ in B: P.append(fn(a, b_))
        nb = len(B)
        for i in range(len(A) - 1):
            for j in range(nb - 1):
                q = [o + i * nb + j, o + (i + 1) * nb + j, o + (i + 1) * nb + j + 1, o + i * nb + j + 1]
                F.append(q[::-1] if flip else q)
    grid(X, Y, lambda a, b_: (a, b_, z1), 0); grid(X, Y, lambda a, b_: (a, b_, z0), 1)
    grid(X, Z, lambda a, b_: (a, y0, b_), 0); grid(X, Z, lambda a, b_: (a, y1, b_), 1)
    grid(Y, Z, lambda a, b_: (x1, a, b_), 0); grid(Y, Z, lambda a, b_: (x0, a, b_), 1)
    return np.array(P, float), F


def orient(P, F):
    """Oriente les faces d'un solide convexe/étoilé vers l'extérieur."""
    c = P.mean(0); out = []
    for f in F:
        q = P[f]; n = np.cross(q[1] - q[0], q[2] - q[0])
        out.append(f if n @ (q.mean(0) - c) > 0 else f[::-1])
    return P, out


def g_lathe(prof, n=16, close=False):
    """Révolution autour de Z d'un profil [(r, z)...] parcouru de bas en haut côté extérieur."""
    P, F = [], []
    k = len(prof)
    for i in range(n):
        a = 2 * pi * i / n
        for r, z in prof: P.append((r * cos(a), r * sin(a), z))
    for i in range(n):
        j = (i + 1) % n
        for q in range(k - 1):
            a, b, c, d = i * k + q, j * k + q, j * k + q + 1, i * k + q + 1
            if prof[q][0] < 1e-6: F.append([a, c, d])
            elif prof[q + 1][0] < 1e-6: F.append([a, b, d])
            else: F.append([a, b, c, d])
    return np.array(P, float), F


def g_tube(path, r, n=8, caps=True, closed=False, twist=None):
    """Tube le long d'une polyligne ; r scalaire ou liste."""
    path = np.asarray(path, float); m = len(path)
    rr = np.broadcast_to(np.asarray(r, float), (m,)) if np.ndim(r) <= 1 else r
    if closed: t = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    else: t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12
    up = np.array([0, 0, 1.]) if abs(t[0][2]) < .9 else np.array([1., 0, 0])
    u = np.cross(up, t[0]); u /= np.linalg.norm(u); P, F = [], []
    for i in range(m):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); v = np.cross(t[i], u)
        for j in range(n):
            a = 2 * pi * j / n + pi / n; P.append(path[i] + rr[i] * (cos(a) * u + sin(a) * v))
    for i in range(m if closed else m - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n; i2 = (i + 1) % m
            F.append([a, b, i2 * n + (j + 1) % n, i2 * n + j])
    if caps and not closed:
        F.append(list(range(n))[::-1]); F.append([(m - 1) * n + j for j in range(n)])
    return np.array(P), F


def g_extrude(poly, plane, d0, d1, front=True, back=True, div=None):
    """Polygone (avec trous) extrudé, orienté vers l'extérieur."""
    gs = []
    for g in polys(poly):
        if div: g = shapely.segmentize(g, div)
        uv, Tt = triangulate(g)
        lo, hi = min(d0, d1), max(d0, d1)
        sgn = PLN[plane] @ (np.array([1, 1, 1]))      # normale + ou - selon le plan
        top, bot = (hi, lo) if sgn > 0 else (lo, hi)
        if front: gs.append((to3(plane, uv, top), [list(t) for t in Tt]))
        if back: gs.append((to3(plane, uv, bot), [list(t)[::-1] for t in Tt]))
        for ring, inn in [(g.exterior, False)] + [(q, True) for q in g.interiors]:
            c = np.array(ring.coords)[:-1]
            if not ring.is_ccw: c = c[::-1]
            k = len(c); P = np.concatenate([to3(plane, c, bot), to3(plane, c, top)]); F = []
            for i in range(k):
                j = (i + 1) % k; q = [i, j, k + j, k + i]
                F.append(q[::-1] if inn else q)
            gs.append((P, F))
    return g_merge(*gs)


def ellipsoid(rx, ry, rz, n=10, m=6):
    prof = [(sin(pi * i / m), -cos(pi * i / m)) for i in range(m + 1)]
    prof[0] = (0, -1); prof[-1] = (0, 1)
    P, F = g_lathe(prof, n); return P * np.array([rx, ry, rz]), F


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
