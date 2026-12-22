"""Débruite les lightmaps (OpenImageDenoise, par le compositeur de Blender) et les encode en WebP.

Encodage : e = (lumière / échelle)^(1/2.2), puis m + ECART * (e - m * teinte), où m est la luminance de e.
Les écarts de teinte sont donc amplifiés avant la compression, et ramenés à la normale par le shader (matieres.js) :
sans cela, les arrondis du WebP laissent des carrés roses et verts sur les murs clairs.
À lancer après export.py (geo.json reçoit les échelles et les teintes) et avant glb.mjs."""
import json, os
from chemins import CALCUL, GEO, SITE
import bpy, numpy as np
from PIL import Image
from scipy import ndimage as nd
import scene as S

ECART = 3
LUMA = np.array([.299, .587, .114], np.float32)
D = SITE + '3d/'


def oidn(a):
    n = a.shape[0]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    im = bpy.data.images.new('src', n, n, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a, np.ones((n, n, 1), np.float32)], 2).astype(np.float32).ravel()); im.update()
    src = CALCUL + '_src.exr'; im.filepath_raw = src; im.file_format = 'OPEN_EXR'; im.save(); im2 = bpy.data.images.load(src); im2.colorspace_settings.name = 'Non-Color'
    sc.use_nodes = True; nt = sc.node_tree; nt.nodes.clear(); i = nt.nodes.new('CompositorNodeImage'); i.image = im2; d = nt.nodes.new('CompositorNodeDenoise'); d.use_hdr = True
    for k, v in (('prefilter', 'NONE'), ('quality', 'HIGH')):
        try: setattr(d, k, v)
        except (AttributeError, TypeError): pass
    c = nt.nodes.new('CompositorNodeComposite'); nt.links.new(i.outputs[0], d.inputs[0]); nt.links.new(d.outputs[0], c.inputs[0])
    sc.render.resolution_x = sc.render.resolution_y = n; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.view_settings.view_transform = 'Raw'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.render.filepath = CALCUL + '_dn.exr'; bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(CALCUL + '_dn.exr'); r.colorspace_settings.name = 'Non-Color'
    q = np.empty(n * n * 4, np.float32); r.pixels.foreach_get(q); return q.reshape(n, n, 4)[..., :3]


def par_tuiles(a, t=768, m=48):
    """Débruitage par tuiles recouvrantes : la mémoire reste sous 1 Go."""
    n = a.shape[0]
    if n <= 1024: return oidn(a)
    out = np.empty_like(a); b = np.pad(a, ((m, m), (m, m), (0, 0)), mode='reflect'); c = t + 2 * m
    for y in range(0, n, t):
        for x in range(0, n, t):
            q = b[y:y + c, x:x + c]; h, w = q.shape[:2]; f = np.zeros((c, c, 3), np.float32); f[:h, :w] = q; f[h:, :w] = q[-1:]; f[:, w:] = f[:, w - 1:w]
            r = oidn(f)[m:m + t, m:m + t]; hh, ww = min(t, n - y), min(t, n - x); out[y:y + hh, x:x + ww] = r[:hh, :ww]
    return out


def dans(tri, X, Y):
    """Points (X, Y) situés dans l'un des triangles."""
    r = np.zeros(X.shape, bool)
    for a, b, c in tri:
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
        r |= (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return r


def masques(lm, n):
    """Pour chaque surface : sa boîte et ses points de calcul, sans ceux posés pile sur le bord (à demi cachés par la surface voisine)."""
    out = []
    for c in lm.ch:
        u = c['uv1'] * n; x0, y0 = np.maximum(np.floor(u.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(u.max(0)).astype(int) + 1, n)
        tri = [(u[f[0]], u[f[i]], u[f[i + 1]]) for f in c['F'] for i in range(1, len(f) - 1)]; X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        k = np.ones(X.shape, bool)
        for dx, dy in ((-.3, -.3), (.3, -.3), (-.3, .3), (.3, .3)): k &= dans(tri, X + dx, Y + dy)
        if not k.any(): k = dans(tri, X, Y)
        out.append((x0, x1, y0, y1, k, float(np.ptp(u, axis=0).min())))
    return out


def miroir(a, ok, rng):
    """Hors des surfaces, on recopie l'intérieur en miroir : le bruit y garde la même nature, le débruiteur ne voit pas de bord."""
    n = a.shape[0]; d, (iy, ix) = nd.distance_transform_edt(~ok, return_indices=True); Y, X = np.mgrid[:n, :n]; o = a.copy(); reste = ~ok
    for essai in range(6):
        if essai == 0: y, x = 2 * iy - Y, 2 * ix - X
        else: r = 2 + essai * 2; y, x = iy + rng.integers(-r, r + 1, iy.shape), ix + rng.integers(-r, r + 1, ix.shape)
        y, x = y.clip(0, n - 1), x.clip(0, n - 1); q = reste & ok[y, x] & (np.hypot(y - iy, x - ix) < d + 14); o[q] = a[y[q], x[q]]; reste &= ~q
    o[reste] = a[iy[reste], ix[reste]]; return o


def prolonger(a, ok):
    """Après débruitage : bords prolongés à l'identique sur trois points, puis fondus."""
    d, (iy, ix) = nd.distance_transform_edt(~ok, return_indices=True); o = a[iy, ix]; f = o
    for sg, d0 in ((1.5, 3), (4, 7), (10, 16), (24, 40)):
        g = np.stack([nd.gaussian_filter(f[..., k], sg) for k in range(3)], 2); w = np.clip((d - d0) / d0, 0, 1)[..., None]; f = f * (1 - w) + g * w
    return f


def petits(dn, mq, ok):
    """Lissage à l'intérieur de chaque petite surface (épaisseur d'arche, tableaux de baies), où il reste du grain."""
    c = 0
    for x0, x1, y0, y1, k, e in mq:
        m = (k & ok[y0:y1, x0:x1]).astype(np.float32)
        if e > 110 or m.sum() < 4: continue
        z = dn[y0:y1, x0:x1]; sg = float(np.clip(e / 6, 1.2, 5.5)); w = nd.gaussian_filter(m, sg, mode='constant'); v = np.stack([nd.gaussian_filter(z[..., i] * m, sg, mode='constant') for i in range(3)], 2)
        q = m > 0; z[q] = v[q] / w[q][:, None]; c += 1
    print('  petites surfaces lissées :', c, 'sur', len(mq))


if __name__ == '__main__':
    man = json.load(open(GEO + 'geo.json')); man['ecartTeinte'] = ECART
    for k, nom, cle in (('int', 'dedans', 'Dedans'), ('ext', 'dehors', 'Dehors')):
        a = np.minimum(np.nan_to_num(np.load(f'{CALCUL}lm_{k}.npy')).astype(np.float32), 40); n = a.shape[0]; lm = S.I if k == 'int' else S.E; lm.pack(n)
        mq = masques(lm, n); ok = np.zeros((n, n), bool)
        for x0, x1, y0, y1, m, _ in mq: ok[y0:y1, x0:x1] |= m
        ok &= nd.uniform_filter((a.sum(2) > 0).astype(np.float32), 5) > .55    # parties cachées (derrière plinthes et tableaux) : sans lumière, à combler
        print(nom, a.shape, 'surface utile %.1f %%' % (ok.mean() * 100))
        dn = np.maximum(par_tuiles(miroir(a, ok, np.random.default_rng(1))), 0); petits(dn, mq, ok); dn = prolonger(dn, ok)
        s = float(np.clip(np.percentile(dn[ok].max(1), 99.95), 1, 12)); e = np.clip(dn / s, 0, 1) ** (1 / 2.2); m = e @ LUMA; z = ok & (m > .12)
        t = e[z].sum(0) / m[z].sum(); man['echelle' + cle] = round(s, 4); man['teinte' + cle] = [round(float(v), 4) for v in t]
        c = m[..., None] + ECART * (e - m[..., None] * t); print('  échelle', round(s, 3), 'teinte', t.round(3), 'écrêté %.2f %%' % (((c < 0) | (c > 1)).any(2)[z].mean() * 100))
        im = Image.fromarray((np.clip(c, 0, 1) * 255).round().astype(np.uint8)[::-1])
        for suf, m, q in (('', n, 92), ('-m', min(1024, n), 90)):
            (im if m == n else im.resize((m, m), Image.LANCZOS)).save(f'{D}lumiere-{nom}{suf}.webp', 'WEBP', quality=q, method=6)
            print('  ', nom + suf, m, os.path.getsize(f'{D}lumiere-{nom}{suf}.webp') // 1024, 'Ko')
        np.save(f'{CALCUL}dn_{k}.npy', dn.astype(np.float16))
    json.dump(man, open(GEO + 'geo.json', 'w'))
