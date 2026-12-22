"""Assemble la scène dans Blender (objets, matériaux, lumières)."""
import bpy, math
import numpy as np
from chemins import TEX, VUES, image, photo
import scene as S
from b3d import MATS, polys, triangulate, to3
from mathutils import Vector

WARM, STREET, COOL = (1.0, .85, .68), (1.0, .66, .36), (.95, .97, 1.0)
TEXMAP = {'floor': 'floor.png', 'oak': 'oak.png', 'oakLight': 'oak_light.png', 'goldWood': 'gold_wood.png', 'leather': 'leather.png', 'asphalt': 'asphalt.png'}
PLTEX = {'floral': image('3d/tableau-fleurs.webp'), 'abstract': TEX + 'abstract.png', 'menuBoard': TEX + 'menu_board.png', 'menuCard': TEX + 'menu_soir.png'}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mk_mat(name, color, tex=None, rough=.6, metal=0, emit=0, bake_img=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Specular IOR Level'].default_value = .35
    if emit:
        b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = emit
    if tex:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(tex, check_existing=True); n.name = 'ALB'
        u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UV0'; nt.links.new(u.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], b.inputs['Base Color'])
        if emit: nt.links.new(n.outputs[0], b.inputs['Emission Color'])
    if bake_img:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bake_img; n.name = 'BAKE'
        u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UV1'; nt.links.new(u.outputs[0], n.inputs[0]); nt.nodes.active = n
    return m


def obj(name, P, F, uv0=None, uv1=None, mats=None, midx=None, normals=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in P], [], [tuple(f) for f in F])
    if uv0 is not None: me.uv_layers.new(name='UV0').data.foreach_set('uv', np.asarray(uv0, np.float32).ravel())
    if uv1 is not None: me.uv_layers.new(name='UV1').data.foreach_set('uv', np.asarray(uv1, np.float32).ravel())
    for m in mats or []: me.materials.append(m)
    if midx is not None: me.polygons.foreach_set('material_index', np.asarray(midx, np.int32))
    if normals is not None:
        me.shade_smooth(); me.normals_split_custom_set([tuple(n) for n in normals])
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def build_lm(lm, img=None):
    P, F, u0, u1, N, mi, names, o = [], [], [], [], [], [], [], 0
    for c in lm.ch:
        if c['mat'] not in names: names.append(c['mat'])
        for f in c['F']:
            F.append([i + o for i in f]); mi.append(names.index(c['mat']))
            for i in f: u0.append(c['uv0'][i]); u1.append(c['uv1'][i]); N.append(c['N'][i])
        P.append(c['P']); o += len(c['P'])
    mats = [mk_mat(f'LM_{lm.name}_{n}', MATS[n]['color'], TEX + TEXMAP[n] if n in TEXMAP else None, bake_img=img) for n in names]
    return obj('LM_' + lm.name, np.concatenate(P), F, u0, u1, mats, mi, N)


def build_vc(vc):
    P, F, u0, mi, names, o = [], [], [], [], [], 0
    for q, f, m, L in vc.parts:
        if m not in names: names.append(m)
        P.append(q); F += [[i + o for i in g] for g in f]; mi += [names.index(m)] * len(f); u0 += [l for l in L]; o += len(q)
    mats = [mk_mat('VC_' + n, MATS[n]['color'], TEX + TEXMAP[n] if n in TEXMAP else None) for n in names]
    ob = obj('VC_' + vc.name, np.concatenate(P), F, np.concatenate(u0), None, mats, mi)
    ob.data.shade_smooth(); ob.data.set_sharp_from_angle(angle=math.radians(38))
    if 'gold' in names:      # cadre sculpté du miroir : relief arrondi, sans facettes
        import bmesh
        g = names.index('gold'); bm = bmesh.new(); bm.from_mesh(ob.data)
        for e in bm.edges:
            if not e.smooth and len(e.link_faces) == 2 and all(f.material_index == g for f in e.link_faces) and e.calc_face_angle(9) < 1.35: e.smooth = True
        bm.to_mesh(ob.data); bm.free()
    return ob


def build_doors():
    out = {}
    for k, d in S.DOORS.items():
        from b3d import VC
        v = VC('door_' + k)
        for g, m in d['parts']: v.add(g, m)
        o = build_vc(v); o.location = d['origin']; out[k] = o
    return out


def build_misc(photos=True):
    res = []
    for k, gs in S.EMIT.items():
        P, F, o = [], [], 0
        for p, f in gs: P.append(np.asarray(p, float)); F += [[i + o for i in q] for q in f]; o += len(p)
        col, st = {'warm': (WARM, 12), 'cool': (COOL, 9), 'fenetre': ((1.0, .62, .32), 1.1)}[k]
        ob = obj('EMIT_' + k, np.concatenate(P), F, mats=[mk_mat('EMIT_' + k, col, emit=st)]); ob['bake_hide'] = 1; res.append(ob)
    for k, (P, F, uv) in S.PLANES.items():
        if k == 'mirror': m = mk_mat('PL_mirror', (.9, .9, .9), rough=.02, metal=1)
        else:
            t = PLTEX.get(k) or photo(k.split('_')[1]); m = mk_mat('PL_' + k, (.5, .5, .5), t)
        res.append(obj('PL_' + k, P, F, uv, None, [m]))
    return res


def build_lights():
    sc = bpy.context.scene

    def add(kind, name, pos, energy, col):
        d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = col; o = bpy.data.objects.new(name, d); o.location = pos; sc.collection.objects.link(o); return d, o
    cmap = dict(warm=WARM, street=STREET, cool=COOL)
    for i, l in enumerate(S.LIGHTS):
        if l[0] == 'spot':
            _, p, t, w, a, c = l; d, o = add('SPOT', f'spot{i}', p, w * (3.7 if c == 'warm' else 1.5), cmap[c]); d.spot_size = math.radians(a); d.spot_blend = .75; d.shadow_soft_size = .045
            v = Vector(t) - Vector(p); o.rotation_euler = v.to_track_quat('-Z', 'Y').to_euler()
        elif l[0] == 'point':
            _, p, w, c = l; d, o = add('POINT', f'pt{i}', p, w * 1.7, cmap[c]); d.shadow_soft_size = .05
        elif l[0] == 'strip':
            _, p, L, pl, s = l; d, o = add('AREA', f'strip{i}', p, 17 * L, COOL); d.shape = 'RECTANGLE'; d.size = L; d.size_y = .05
            v = Vector((0, 1, -1.5)) if pl == 'xz' else Vector((-1, 0, -1.5)); q = v.to_track_quat('-Z', 'Y'); o.rotation_euler = q.to_euler()
            if pl == 'yz':
                import mathutils
                z = -v.normalized(); x = Vector((0, 1, 0)); y = z.cross(x); o.matrix_world = mathutils.Matrix.Translation(p) @ mathutils.Matrix((x, y, z)).transposed().to_4x4()
        elif l[0] == 'led':
            _, p, L = l; d, o = add('AREA', f'led{i}', p, 34, WARM); d.shape = 'RECTANGLE'; d.size = L; d.size_y = .03


def world(strength=.55):
    w = bpy.data.worlds.new('W'); bpy.context.scene.world = w; w.use_nodes = True; nt = w.node_tree
    n = nt.nodes.new('ShaderNodeTexEnvironment'); n.image = bpy.data.images.load(TEX + 'sky.png'); bg = nt.nodes['Background']
    nt.links.new(n.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength


def glasses_objs():
    """Verres (rendus de contrôle uniquement)."""
    from objets import wine_glass, tumbler; from b3d import g_tr, g_merge, T, R
    G = dict(w=wine_glass(), t=tumbler()); P, F = g_merge(*[g_tr(G[k], T(x, y, z)) for k, x, y, z, r in S.GLASSES])
    m = mk_mat('GLASSWARE', (1, 1, 1)); nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = 0; b.inputs['IOR'].default_value = 1.08
    o = obj('GLASSWARE', P, F, mats=[m]); o.data.shade_smooth(); o['bake_hide'] = 1; return o


def cycles(samples=48, threads=2):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 7; sc.cycles.diffuse_bounces = 5
    sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False; sc.cycles.sample_clamp_indirect = 6
    sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'


def shot(name, pos, tgt, fov, res=(960, 600), exposure=0, shift=(0, 0)):
    sc = bpy.context.scene; cd = bpy.data.cameras.new(name); co = bpy.data.objects.new(name, cd); sc.collection.objects.link(co)
    co.location = pos; co.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); cd.sensor_fit = 'VERTICAL'; cd.angle = math.radians(fov); cd.clip_start = .03; cd.shift_x, cd.shift_y = shift
    sc.camera = co; sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.exposure = exposure; sc.render.filepath = f'{VUES}{name}.png'
    import time; t = time.time(); bpy.ops.render.render(write_still=True); print('RENDU', name, round(time.time() - t, 1), 's', flush=True)


def build_all(img_i=None, img_e=None, glassware=True):
    reset(); S.I.pack(2048); S.E.pack(2048)
    a = dict(LI=build_lm(S.I, img_i), LE=build_lm(S.E, img_e), VI=build_vc(S.VI), VE=build_vc(S.VE)); a['doors'] = build_doors(); a['misc'] = build_misc()
    build_lights(); world(); a['doors']['porte'].rotation_euler = (0, 0, math.radians(86)); a['doors']['sas'].rotation_euler = (0, 0, math.radians(-88) * -1)
    if glassware: a['glass'] = glasses_objs()
    return a
