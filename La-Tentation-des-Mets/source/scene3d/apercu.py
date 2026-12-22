"""Rendus de contrôle dans Blender : python apercu.py ECHANTILLONS vue1,vue2"""
import sys
import build as B
B.build_all(); B.cycles(int(sys.argv[1]) if len(sys.argv) > 1 else 32)
SH = dict(
    hero=((-1.2, -7.6, 1.45), (6.4, 0, 2.6), 46, 1.2), corner=((15.4, -8.6, 1.5), (8.0, 0, 2.7), 46, 1.2),
    entree=((7.63, 1.0, 1.55), (7.75, 4, 1.62), 62, 0), arche=((9.0, 2.2, 1.6), (4.6, 3.2, 1.35), 56, 0), salle=((4.7, 1.3, 1.5), (2.3, 6.2, 1.3), 62, 0),
    table=((3.1, 1.55, 1.55), (3.45, 2.8, .72), 46, 0), galerie=((1.5, 9.3, 1.55), (4.9, 9.4, 1.5), 62, 0), fin=((2.02, -5.5, 1.5), (2.35, 3, 1.9), 44, .9), bar=((2.6, 3.3, 1.5), (9, 2.6, 1.4), 56, 0))
for n in (sys.argv[2].split(',') if len(sys.argv) > 2 else SH):
    p, t, f, e = SH[n]; B.shot(n, p, t, f, exposure=e, res=(720, 450))
