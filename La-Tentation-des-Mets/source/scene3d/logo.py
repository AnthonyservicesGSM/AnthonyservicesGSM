"""logo.svg, icone.svg et sapin.svg (branche du menu du 31 décembre). Dossier d'écriture en argument, sinon celui du site."""
import math, os, random, sys
from chemins import SITE, police
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
import tm
SORTIE = os.path.join(sys.argv[1], '') if len(sys.argv) > 1 else SITE
SIGNATURE = ' '.join(tm.svg_path(p) for p in (tm.BAR, tm.STEM, tm.EM))   # « Tm » relevé sur l'enseigne
FONTE = TTFont(police('Urbanist-600.ttf')); GLYPHES = FONTE.getGlyphSet(); CODES = FONTE.getBestCmap(); LARGEURS = FONTE['hmtx']; CAPITALE = FONTE['OS/2'].sCapHeight or 700


def ecrire(nom, svg):
    with open(SORTIE + nom, 'w', encoding='utf-8') as f: f.write(svg)


def texte(t, hauteur, cx, base, espace=0.):
    """Tracé des lettres, centré sur cx : le logo ne dépend d'aucune police."""
    k = hauteur / CAPITALE; largeur = sum(LARGEURS[CODES.get(ord(c), 'space')][0] * k + espace for c in t) - espace; x = cx - largeur / 2; out = []
    for c in t:
        g = CODES.get(ord(c), 'space'); pen = SVGPathPen(GLYPHES, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
        GLYPHES[g].draw(TransformPen(pen, (k, 0, 0, -k, x, base))); out.append(pen.getCommands()); x += LARGEURS[g][0] * k + espace
    return ''.join(out)


def signature(place, trait):
    return f'<g transform="{place} translate(-634 -432)" fill="none" stroke="#e7a652" stroke-width="{trait}" stroke-linecap="round" stroke-linejoin="round"><path d="{SIGNATURE}"/></g>'


nom = texte('LA TENTATION', 36, 256, 350, 1.6) + texte('DES METS', 30, 256, 400, 1.4)
ecrire('logo.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="La Tentation des Mets"><circle cx="256" cy="256" r="252" fill="#1b2650"/><circle cx="256" cy="256" r="243" fill="none" stroke="#dfd9ea" stroke-opacity=".55" stroke-width="2"/>{signature("translate(256 178) scale(.43)", 30)}<path fill="#f6f1f4" d="{nom}"/></svg>')
ecrire('icone.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#1b2650"/>{signature("translate(256 262) scale(.6)", 38)}</svg>')

# Branche de sapin à la plume et baies dorées
random.seed(12); traits, baies = [], []


def branche(x, y, angle, longueur, k=1.0, courbe=.012):
    n = int(longueur / 4.2); a = angle; pts = [(x, y)]
    for i in range(n):
        t = i / n; a += courbe + random.uniform(-.012, .012); x += math.cos(a) * 4.2; y += math.sin(a) * 4.2; pts.append((x, y))
        if i < 2: continue
        l = (25 - 13 * t) * k * random.uniform(.8, 1.1)
        for s in (-1, 1):
            q = a + s * (.62 + random.uniform(-.09, .09))
            traits.append('M%.1f %.1fq%.1f %.1f %.1f %.1f' % (x, y, math.cos(q) * l * .55 + math.cos(a), math.sin(q) * l * .55 + math.sin(a), math.cos(q - s * .22) * l, math.sin(q - s * .22) * l))
    traits.append('M' + 'L'.join('%.1f %.1f' % p for p in pts)); return pts


tige = branche(8, 6, .60, 250, 1.0, .004)
for i, s, longueur in ((10, 1, 120), (18, -1, 105), (28, 1, 92), (38, -1, 74)):
    if i < len(tige): branche(*tige[i], .60 + s * .62, longueur, .82, -s * .006)
for i, s in ((14, 1), (24, -1), (34, 1), (46, -1)):
    if i >= len(tige): continue
    x, y = tige[i]; a = .6 + s; x2, y2 = x + math.cos(a) * 34, y + math.sin(a) * 34; traits.append('M%.1f %.1fL%.1f %.1f' % (x, y, x2, y2))
    for _ in range(3): baies.append('<circle cx="%.1f" cy="%.1f" r="%.1f"/>' % (x2 + random.uniform(-10, 10), y2 + random.uniform(-10, 10), random.uniform(2.1, 3.1)))
ecrire('sapin.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 230"><path d="{"".join(traits)}" fill="none" stroke="#3b3f4d" stroke-width=".7" stroke-linecap="round"/><g fill="#c8923f">{"".join(baies)}</g></svg>')
