"""Signature « Tm » du restaurant, vectorisée à la main par superposition sur l'enseigne réelle.
Repère : 1 unité = 1 px de l'agrandissement 1200 x 1200 de l'enseigne ronde ; épaisseur du trait : 29."""

BAR = [(838, 269), [(772, 244), (664, 241), (566, 254)], [(478, 266), (386, 304), (338, 342)],
       [(308, 366), (312, 394), (334, 411)], [(350, 424), (364, 431), (376, 440)]]
STEM = [(426, 328), [(408, 384), (392, 420), (374, 474)], [(354, 532), (336, 578), (318, 624)]]
EM = [(505, 381), [(499, 401), (490, 420), (482, 436)], [(508, 416), (536, 392), (564, 381)],
      [(583, 374), (588, 387), (580, 404)], [(575, 416), (571, 427), (571, 438)],
      [(606, 418), (640, 389), (677, 374)], [(703, 365), (712, 380), (708, 406)],
      [(700, 447), (709, 483), (747, 486)], [(817, 488), (886, 434), (952, 388)]]
WIDTH = 29


def _bez(p0, p1, p2, p3, n):
    out = []
    for i in range(1, n + 1):
        t = i / n; u = 1 - t
        out.append((u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0],
                    u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]))
    return out


def poly(path, n=10):
    pts = [path[0]]; cur = path[0]
    for seg in path[1:]:
        pts += _bez(cur, *seg, n); cur = seg[2]
    return pts


def strokes(n=10):
    return [poly(BAR, n), poly(STEM, n), poly(EM, n)]


def svg_path(path):
    d = 'M%g %g' % path[0]
    for a, b, c in path[1:]:
        d += 'C%g %g %g %g %g %g' % (*a, *b, *c)
    return d


if __name__ == '__main__':
    for p in (BAR, STEM, EM):
        print(svg_path(p))
