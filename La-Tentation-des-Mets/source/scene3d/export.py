"""Exporte géométrie + éclairage calculé vers un paquet binaire, puis (voir glb.mjs) vers un GLB compressé."""
import json
from chemins import CALCUL as BK, GEO as OUT
import bpy, numpy as np, build as B, scene as S
from b3d import MATS, polys, triangulate, to3, PLN
SCALE_VC = 5.0
a = B.build_all(glassware=False)
ROUGH = dict(navyExt=.42, navyInt=.7, disque=.5, white=.85, ceiling=.95, pale=.9, stone=.85, slate=.6, black=.38, grey=.4, yellow=.35, potblue=.22, leaf=.45, petal=.6, letter=.45, signGold=.35, lampWhite=.4,
             red=.35, bollard=.4, green1=.12, green2=.12, amber=.12, blanc=.12, label=.8, napkin=.9, paper=.9, winDark=.12, plate=.25, goldLeaf=.35, gold=.32, steel=.24, brass=.2, frameWhite=.5, shutter=.6)
METAL = dict(gold=.55, steel=1, brass=1, goldLeaf=.75)
manifest, blob = dict(meshes=[], scaleVC=SCALE_VC), []


def add(name, kind, P, N, uv0=None, uv1=None, col=None):
    """Sommets par coin de triangle -> dédoublonnage -> tampon."""
    n = len(P); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    cols = [np.round(P * 20000), np.round(N * 127)]
    if uv0 is not None: cols.append(np.round(uv0 * 8192))
    if uv1 is not None: cols.append(np.round(uv1 * 65535))
    if col is not None: cols.append(np.round(col * 255))
    K = np.concatenate(cols, 1).astype(np.int64); _, first, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    e = dict(name=name, kind=kind, attrs={})

    def put(k, arr, w): e['attrs'][k] = dict(off=sum(len(b) for b in blob), count=len(arr), size=w); blob.append(arr.astype('<f4').tobytes())
    put('POSITION', P[first], 3); put('NORMAL', N[first], 3)
    if uv0 is not None: put('TEXCOORD_0', uv0[first], 2)
    if uv1 is not None: put('TEXCOORD_1', uv1[first], 2)
    if col is not None: put('COLOR_0', col[first], 4)
    e['index'] = dict(off=sum(len(b) for b in blob), count=len(inv)); blob.append(inv.astype('<u4').tobytes()); manifest['meshes'].append(e)
    print(f'{name:28s} {len(first):7d} sommets {n // 3:7d} triangles')


def arrays(o):
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); L = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', L); M = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', M)
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
    nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    uv = {}
    for u in me.uv_layers: q = np.empty(len(me.loops) * 2, np.float32); u.data.foreach_get('uv', q); uv[u.name] = q.reshape(-1, 2)
    names = [m.name.split('_')[-1] for m in me.materials]; return v[li], nr, uv, L.reshape(-1, 3), M, names


enc = lambda c, s: np.clip(c / s, 0, 1) ** (1 / 2.2)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
lum = lambda c: c @ np.array([.2126, .7152, .0722])
UVK = 64.
for key, o, tex in (('int', a['LI'], ('floor', 'oak', 'oakLight')), ('ext', a['LE'], ('asphalt', 'sidewalk'))):
    P, N, uv, L, M, names = arrays(o)
    for kind in tex + ('plain',):
        ids = [i for i, n in enumerate(names) if (n == kind if kind != 'plain' else n not in tex)]; t = L[np.isin(M, ids)]; m = M[np.isin(M, ids)]
        if not len(t): continue
        l = t.ravel(); col = None
        if kind == 'plain':
            C = np.array([np.append(srgb(MATS[n]['color']), ROUGH.get(n, .7)) for n in names]); col = np.repeat(C[m], 3, 0)
        add(f'lm_{key}_{kind}', 'lm', P[l], N[l], (uv['UV0'][l] + 32) / UVK, uv['UV1'][l], col)
def lisser(P, N, L, irr, tours=3):
    """Atténue le bruit du calcul : moyenne avec les voisins de même orientation."""
    from scipy.sparse import coo_matrix, diags
    _, inv = np.unique(np.concatenate([np.round(P * 5000), np.round(N * 12)], 1).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); k = inv.max() + 1
    cnt = np.bincount(inv, minlength=k); c = np.stack([np.bincount(inv, irr[:, i], k) for i in range(3)], 1) / cnt[:, None]; p = np.stack([np.bincount(inv, P[:, i], k) for i in range(3)], 1) / cnt[:, None]; n = np.stack([np.bincount(inv, N[:, i], k) for i in range(3)], 1) / cnt[:, None]
    e = inv[np.concatenate([L[:, [0, 1]], L[:, [1, 2]], L[:, [2, 0]]])]; e = np.concatenate([e, e[:, ::-1]]); d = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1); w = np.clip((n[e[:, 0]] * n[e[:, 1]]).sum(1), 0, 1) ** 6 * np.exp(-(d / .05) ** 2) * .5 + 1e-9
    M = coo_matrix((w, (e[:, 0], e[:, 1])), (k, k)).tocsr() + diags(np.ones(k)); M = diags(1 / np.asarray(M.sum(1)).ravel()) @ M
    for _ in range(tours): c = M @ c
    return c[inv]


for key, o in (('VI', a['VI']), ('VE', a['VE']), ('porte', a['doors']['porte']), ('sas', a['doors']['sas'])):
    P, N, uv, L, M, names = arrays(o); irr = np.nan_to_num(np.load(f'{BK}vc_{key}.npy')); assert len(irr) == len(P), (key, len(irr), len(P))
    irr = lisser(P, N, L, np.clip(irr, 0, SCALE_VC)); tex = ('leather', 'goldWood', 'oakLight')
    if 'disque' in names:    # enseigne ronde : ses sommets sont sous le jonc, donc à l'ombre ; on reprend la lumière des lettres posées dessus
        from scipy.spatial import cKDTree
        d = L[M == names.index('disque')].ravel(); t = L[M == names.index('letter')].ravel(); q = cKDTree(np.concatenate([P[t], N[t] * 3], 1)); av = irr[d].mean(); _, ix = q.query(np.concatenate([P[d], N[d] * 3], 1), k=200); irr[d] = irr[t][ix].mean(1); print('enseigne ronde', av, '->', irr[d].mean())
    for kind in tex + ('plain',):
        sel = np.isin(M, [i for i, n in enumerate(names) if (n == kind if kind != 'plain' else n not in tex)]); t = L[sel]; m = M[sel]
        if not len(t): continue
        l = t.ravel(); c = irr[l]; al = enc(lum(c), SCALE_VC)
        if kind == 'plain':
            A = np.array([MATS[n]['color'] for n in names]); RM = np.array([(ROUGH.get(n, .7), METAL.get(n, 0)) for n in names]); mm = np.repeat(m, 3); c = c * A[mm]; u0 = RM[mm]
        else: u0 = (uv['UV0'][l] + 32) / UVK
        add(f'vc_{key}_{kind}', 'vc', P[l], N[l], u0, None, np.concatenate([enc(c, SCALE_VC), al[:, None]], 1))


def soup(P, F, uv=None):
    q, u = [], []
    for f in F:
        for i in range(1, len(f) - 1): q += [P[f[0]], P[f[i]], P[f[i + 1]]]; u += ([uv[f[0]], uv[f[i]], uv[f[i + 1]]] if uv is not None else [])
    q = np.array(q, float); n = np.cross(q[1::3] - q[0::3], q[2::3] - q[0::3]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12; return q, np.repeat(n, 3, 0), np.array(u) if uv is not None else None


for k, gs in S.EMIT.items():
    Q = [soup(np.asarray(p, float), f) for p, f in gs]; add('emit_' + k, 'emit', np.concatenate([q[0] for q in Q]), np.concatenate([q[1] for q in Q]))
for k, (P, F, uv) in S.PLANES.items():
    q, n, u = soup(P, F, uv); u = np.stack([u[:, 0], 1 - u[:, 1]], 1); add('pl_' + k, 'pl', q, n, u)
for k, gl in (('ext', S.GLASS_E), ('int', S.GLASS_I)):
    Q, N = [], []
    for pl, poly, d in gl:
        uv, T = triangulate(poly); q = to3(pl, uv, d)[np.array(T).ravel()]; Q.append(q); N.append(np.tile(PLN[pl], (len(q), 1)))
    add('glass_' + k, 'glass', np.concatenate(Q), np.concatenate(N))
for k, d in S.DOORS.items():
    uv, T = triangulate(d['glass']); q = to3('xz', uv, d['gy'])[np.array(T).ravel()]; add('glass_' + k, 'glass', q, np.tile(PLN['xz'], (len(q), 1)))
from objets import wine_glass, tumbler
for k, g in (('w', wine_glass()), ('t', tumbler())):
    me = bpy.data.meshes.new('g' + k); me.from_pydata([tuple(p) for p in g[0]], [], g[1]); me.shade_smooth(); me.update(); o = bpy.data.objects.new('g' + k, me); P, N, uv, L, M, names = arrays(o); l = L.ravel(); add('verre_' + k, 'verre', P[l], N[l])
manifest['uvK'] = UVK; manifest['verres'] = [[k, *[round(float(v), 4) for v in (x, z, -y, r)]] for k, x, y, z, r in S.GLASSES]
manifest['portes'] = {k: [d['origin'][0], d['origin'][2], -d['origin'][1]] for k, d in S.DOORS.items()}
manifest['galerie'] = [[n, round(float(y), 4), round(float(z), 4), round(float(w), 4), h] for n, y, z, w, h in S.GAL]
manifest['lampes'] = [dict(t=l[0], p=[round(float(l[1][0]), 3), round(float(l[1][2]), 3), round(-float(l[1][1]), 3)], L=(round(float(l[2]), 3) if l[0] == 'strip' else 0), axe=(l[3] if l[0] == 'strip' else ''), c=(l[5] if l[0] == 'spot' else (l[3] if l[0] == 'point' else 'warm'))) for l in S.LIGHTS]
open(OUT + 'geo.bin', 'wb').write(b''.join(blob)); json.dump(manifest, open(OUT + 'geo.json', 'w')); print('total', sum(m['attrs']['POSITION']['count'] for m in manifest['meshes']), 'sommets', len(manifest['lampes']), 'lampes')
