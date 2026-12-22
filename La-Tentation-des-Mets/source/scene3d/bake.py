"""Calcul de l'éclairage : lightmaps (murs, sols, plateaux) et couleurs de sommets (mobilier, moulures)."""
import sys, time
from chemins import CALCUL as OUT
import bpy, numpy as np, build as B
SIZE = int(sys.argv[1]); SPP = int(sys.argv[2]); VSPP = int(sys.argv[3]); WHAT = sys.argv[4].split(',')
imgs = {}
B.reset()
for k in ('int', 'ext'):
    im = bpy.data.images.new('BK_' + k, SIZE, SIZE, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; imgs[k] = im
_r = B.reset; B.reset = lambda: None
a = B.build_all(imgs['int'], imgs['ext'], glassware=False); B.cycles(SPP); sc = bpy.context.scene; sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False
for o in sc.objects:
    if o.get('bake_hide'): o.hide_render = True
bk = sc.render.bake; bk.use_pass_direct = True; bk.use_pass_indirect = True; bk.use_pass_color = False; bk.margin = 8; bk.margin_type = 'EXTEND'; bk.use_clear = True

def sel(o):
    for q in sc.objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

if 'vc' in WHAT:
    sc.cycles.samples = VSPP; bk.target = 'VERTEX_COLORS'
    for k, o in (('VI', a['VI']), ('VE', a['VE']), ('porte', a['doors']['porte']), ('sas', a['doors']['sas'])):
        t = time.time(); at = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = at; sel(o)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); c = np.empty(len(at.data) * 4, np.float32); at.data.foreach_get('color', c)
        np.save(OUT + f'vc_{k}.npy', c.reshape(-1, 4)[:, :3]); print('VC', k, len(at.data), c.mean(), round(time.time() - t, 1), 's', flush=True)
for k, o in (('int', a['LI']), ('ext', a['LE'])):
    if k not in WHAT: continue
    sc.cycles.samples = SPP; bk.target = 'IMAGE_TEXTURES'; t = time.time(); sel(o); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, uv_layer='UV1')
    p = np.empty(SIZE * SIZE * 4, np.float32); imgs[k].pixels.foreach_get(p); np.save(OUT + f'lm_{k}.npy', p.reshape(SIZE, SIZE, 4)[..., :3]); print('LM', k, p.mean(), round(time.time() - t, 1), 's', flush=True)
print('BAKE_OK', flush=True)
