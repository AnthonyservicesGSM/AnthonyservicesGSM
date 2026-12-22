"""Dossiers et fichiers partagés par les scripts de la scène 3D."""
import os, re, sys, tempfile
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
SITE = os.path.abspath(os.path.join(ICI, '..', '..')) + os.sep
TRAVAIL = os.path.join(os.environ.get('TENTATION_TRAVAIL') or os.path.join(tempfile.gettempdir(), 'tentation-3d'), '')
TEX, GEO, CALCUL, VUES = (os.path.join(TRAVAIL, d, '') for d in ('textures', 'geometrie', 'calcul', 'vues'))
for d in (TEX, GEO, CALCUL, VUES): os.makedirs(d, exist_ok=True)
POLICES = {'Urbanist-600.ttf': 'urbanist-600', 'Arapey.ttf': 'arapey-400', 'Arapey-Italic.ttf': 'arapey-400-italic', 'Lora-Italic.ttf': 'lora-400-italic', 'Lora-600.ttf': 'lora-600'}


def police(nom):
    """Police du site (WOFF2) convertie en TTF pour les outils de dessin."""
    f = TEX + nom
    if not os.path.exists(f):
        from fontTools.ttLib import TTFont
        t = TTFont(f'{SITE}polices/{POLICES[nom]}.woff2'); t.flavor = None; t.save(f)
    return f


def image(webp):
    """Image du site convertie en PNG pour Blender."""
    f = TEX + os.path.basename(webp)[:-5] + '.png'
    if not os.path.exists(f):
        from PIL import Image
        Image.open(SITE + webp).convert('RGB').save(f)
    return f


def photo(cle):
    """Photo encadrée au mur, retrouvée par son identifiant (data-id) dans index.html."""
    return image(re.search(rf'data-id="{cle}"><a href="(photos/[^"]+)\.webp"', open(SITE + 'index.html', encoding='utf-8').read())[1] + '-cadre.webp')
