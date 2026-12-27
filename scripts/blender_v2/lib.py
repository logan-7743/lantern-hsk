# Shared Blender helpers for the anime render pipeline: paths, keyframe baking (Blender 5 layered actions),
# toon materials, simple mesh builders, text.
import math
import os
import bpy
from mathutils import Vector, Euler, Quaternion

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'public')
MODELS = os.path.join(PUB, 'theater3d', 'models')
OUT = os.environ.get('ANIME_OUT', '/private/tmp/claude-501/s/204119412458/scratchpad/blender_v2')
FPS = 24
FONT_CJK = '/Library/Fonts/Arial Unicode.ttf'
if not os.path.exists(FONT_CJK):
    FONT_CJK = '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'


def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def collection(name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in (parent or bpy.context.scene.collection).children:
        (parent or bpy.context.scene.collection).children.link(c)
    return c


# ---------------------------------------------------------------- keyframes
def channelbag(id_data):
    """Return (channelbag) for an ID, creating a layered action + slot if needed."""
    ad = id_data.animation_data or id_data.animation_data_create()
    if ad.action is None:
        act = bpy.data.actions.new(f'{id_data.name}_act')
        slot = act.slots.new(id_type=id_data.id_type if hasattr(id_data, 'id_type') else 'OBJECT', name=id_data.name)
        ad.action = act
        ad.action_slot = slot
        act.layers.new('L').strips.new(type='KEYFRAME')
    act = ad.action
    return act.layers[0].strips[0].channelbag(ad.action_slot, ensure=True)


def bake_curve(id_data, path, index, frames, values, interp='LINEAR'):
    cb = channelbag(id_data)
    fc = cb.fcurves.find(path, index=index) or cb.fcurves.new(path, index=index)
    n = len(frames)
    start = len(fc.keyframe_points)
    fc.keyframe_points.add(n)
    co = []
    for f, v in zip(frames, values):
        co += [float(f), float(v)]
    pts = fc.keyframe_points
    if start == 0:
        pts.foreach_set('co', co)
        pts.foreach_set('interpolation', [bpy.types.Keyframe.bl_rna.properties['interpolation'].enum_items[interp].value] * n)
    else:
        for i in range(n):
            k = pts[start + i]
            k.co = (co[2 * i], co[2 * i + 1])
            k.interpolation = interp
    fc.update()
    return fc


def key_steps(id_data, path, steps, index=-1):
    """Constant-interpolated steps: [(frame, value), ...] (value may be a tuple when index == -1)."""
    vals = [s[1] for s in steps]
    if isinstance(vals[0], (tuple, list, Vector, Euler)):
        for i in range(len(vals[0])):
            bake_curve(id_data, path, i, [s[0] for s in steps], [v[i] for v in vals], 'CONSTANT')
    else:
        bake_curve(id_data, path, max(index, 0), [s[0] for s in steps], [float(v) for v in vals], 'CONSTANT')


def visible_in(objs, ranges, total):
    """Key hide_render/hide_viewport so objects only show inside [(f0, f1), ...]."""
    steps = [(-100, 1)]
    for a, b in ranges:
        steps += [(a, 0), (b + 1, 1)]
    for o in objs:
        key_steps(o, 'hide_render', steps)
        key_steps(o, 'hide_viewport', steps)


# ---------------------------------------------------------------- materials
def _n(nt, kind, loc=(0, 0), **inputs):
    n = nt.nodes.new(kind)
    n.location = loc
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


def toon(name, color, shade=None, image=None, soft=0.08, step=0.42, rim=0.0, emit=None, emit_strength=1.0,
         uv_scale=None, spec=0.0, alpha=None):
    """Cel-ish material: light (Shader->RGB of a white diffuse) -> ramp -> mix(shade, lit) * albedo.
    Keeps coloured lighting, gives a clean terminator. `image` may be a bpy image used as albedo."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = _n(nt, 'ShaderNodeOutputMaterial', (900, 0))
    col = srgb(color) if isinstance(color, str) else color
    if image is not None:
        tex = _n(nt, 'ShaderNodeTexImage', (-600, 300))
        tex.image = image
        if uv_scale:
            tc = _n(nt, 'ShaderNodeTexCoord', (-1000, 300))
            mp = _n(nt, 'ShaderNodeMapping', (-800, 300))
            mp.inputs['Scale'].default_value = (uv_scale[0], uv_scale[1], 1)
            nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
            nt.links.new(mp.outputs['Vector'], tex.inputs['Vector'])
        alb = tex.outputs['Color']
        albedo_mul = _n(nt, 'ShaderNodeMix', (-300, 300))
        albedo_mul.data_type = 'RGBA'
        albedo_mul.blend_type = 'MULTIPLY'
        albedo_mul.inputs['Factor'].default_value = 1
        nt.links.new(alb, albedo_mul.inputs['A'])
        albedo_mul.inputs['B'].default_value = col
        albedo = albedo_mul.outputs['Result']
    else:
        rgb = _n(nt, 'ShaderNodeRGB', (-300, 300))
        rgb.outputs[0].default_value = col
        albedo = rgb.outputs[0]
    dif = _n(nt, 'ShaderNodeBsdfDiffuse', (-800, -100))
    dif.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = _n(nt, 'ShaderNodeShaderToRGB', (-600, -100))
    nt.links.new(dif.outputs[0], s2r.inputs[0])
    # luminance -> toon factor
    bw = _n(nt, 'ShaderNodeRGBToBW', (-400, -250))
    nt.links.new(s2r.outputs['Color'], bw.inputs[0])
    ramp = _n(nt, 'ShaderNodeValToRGB', (-200, -250))
    ramp.color_ramp.interpolation = 'EASE'
    e = ramp.color_ramp.elements
    e[0].position = max(0.0, step - soft)
    e[0].color = (0, 0, 0, 1)
    e[1].position = min(1.0, step + soft)
    e[1].color = (1, 1, 1, 1)
    # shade colour = albedo * shade tint ; lit colour = albedo * light rgb (soft-clamped)
    sh = srgb(shade) if isinstance(shade, str) else (shade or (0.55, 0.5, 0.68, 1))
    shade_mul = _n(nt, 'ShaderNodeMix', (100, 150))
    shade_mul.data_type = 'RGBA'; shade_mul.blend_type = 'MULTIPLY'; shade_mul.inputs['Factor'].default_value = 1
    nt.links.new(albedo, shade_mul.inputs['A'])
    shade_mul.inputs['B'].default_value = sh
    # light colour: shade tint floor + light (so dark areas keep ambient), normalized gently
    lit_mul = _n(nt, 'ShaderNodeMix', (100, -50))
    lit_mul.data_type = 'RGBA'; lit_mul.blend_type = 'MULTIPLY'; lit_mul.inputs['Factor'].default_value = 1
    nt.links.new(albedo, lit_mul.inputs['A'])
    nt.links.new(s2r.outputs['Color'], lit_mul.inputs['B'])
    mix = _n(nt, 'ShaderNodeMix', (350, 50))
    mix.data_type = 'RGBA'
    nt.links.new(ramp.outputs['Color'], mix.inputs['Factor'])
    nt.links.new(shade_mul.outputs['Result'], mix.inputs['A'])
    # lit = max(shade, albedo*light) so lit side never goes darker than shade
    mx = _n(nt, 'ShaderNodeMix', (250, -50))
    mx.data_type = 'RGBA'; mx.blend_type = 'LIGHTEN'; mx.inputs['Factor'].default_value = 1
    nt.links.new(lit_mul.outputs['Result'], mx.inputs['A'])
    nt.links.new(shade_mul.outputs['Result'], mx.inputs['B'])
    nt.links.new(mx.outputs['Result'], mix.inputs['B'])
    final = mix.outputs['Result']
    if emit is not None:
        add = _n(nt, 'ShaderNodeMix', (550, 50))
        add.data_type = 'RGBA'; add.blend_type = 'ADD'; add.inputs['Factor'].default_value = 1
        nt.links.new(final, add.inputs['A'])
        add.inputs['B'].default_value = tuple(c * emit_strength for c in (srgb(emit) if isinstance(emit, str) else emit)[:3]) + (1,)
        final = add.outputs['Result']
    em = _n(nt, 'ShaderNodeEmission', (700, 50))
    nt.links.new(final, em.inputs['Color'])
    em.inputs['Strength'].default_value = 1.0
    if alpha is not None:
        tr = _n(nt, 'ShaderNodeBsdfTransparent', (700, 200))
        mixs = _n(nt, 'ShaderNodeMixShader', (800, 100))
        if isinstance(alpha, float):
            mixs.inputs[0].default_value = alpha
        else:
            nt.links.new(alpha, mixs.inputs[0])
        nt.links.new(tr.outputs[0], mixs.inputs[1])
        nt.links.new(em.outputs[0], mixs.inputs[2])
        nt.links.new(mixs.outputs[0], out.inputs['Surface'])
        m.surface_render_method = 'BLENDED'
    else:
        nt.links.new(em.outputs[0], out.inputs['Surface'])
    m['toon_albedo'] = list(col)
    return m


def emissive(name, color, strength=1.0, image=None):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = _n(nt, 'ShaderNodeOutputMaterial', (400, 0))
    em = _n(nt, 'ShaderNodeEmission', (200, 0))
    em.inputs['Strength'].default_value = strength
    if image is not None:
        tex = _n(nt, 'ShaderNodeTexImage', (0, 0))
        tex.image = image
        nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    else:
        em.inputs['Color'].default_value = srgb(color) if isinstance(color, str) else color
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def outline_mat():
    m = bpy.data.materials.get('Outline')
    if m:
        return m
    m = bpy.data.materials.new('Outline')
    nt = m.node_tree
    nt.nodes.clear()
    out = _n(nt, 'ShaderNodeOutputMaterial', (300, 0))
    em = _n(nt, 'ShaderNodeEmission', (100, 0))
    em.inputs['Color'].default_value = (0.06, 0.04, 0.05, 1)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = True
    return m


def add_outline(obj, width=0.006):
    """Inverted-hull outline: solidify with flipped normals and the outline material offset."""
    om = outline_mat()
    if om.name not in [s.name for s in obj.data.materials if s]:
        obj.data.materials.append(om)
    idx = [i for i, s in enumerate(obj.data.materials) if s and s.name == om.name][0]
    mod = obj.modifiers.new('outline', 'SOLIDIFY')
    mod.thickness = -width
    mod.offset = 1
    mod.use_flip_normals = True
    mod.material_offset = idx
    mod.use_rim = False
    for s in obj.data.materials:
        if s and s.name != om.name:
            s.use_backface_culling = False
    return mod


# ---------------------------------------------------------------- meshes
def box(name, size, loc=(0, 0, 0), mat=None, coll=None, bevel=0.0, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    sx, sy, sz = (s / 2 for s in size)
    v = [(-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz), (-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me.from_pydata(v, [], f)
    me.update()
    _box_uv(me, size)
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]
    if mat:
        me.materials.append(mat)
    link(o, coll)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = 2
        b.limit_method = 'ANGLE'
    return o


def _box_uv(me, size):
    """World-scaled box-projected UVs (1 unit = 1 m)."""
    uv = me.uv_layers.new()
    for poly in me.polygons:
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if ax == 0:
                u, v = co.y, co.z
            elif ax == 1:
                u, v = co.x, co.z
            else:
                u, v = co.x, co.y
            uv.data[li].uv = (u, v)


def plane(name, w, h, loc=(0, 0, 0), rot=(90, 0, 0), mat=None, coll=None):
    """Upright plane facing -Y by default (rot x=90). UV 0..1."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new()
    for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[i].uv = c
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]
    if mat:
        me.materials.append(mat)
    link(o, coll)
    return o


def cylinder(name, r, h, loc=(0, 0, 0), mat=None, coll=None, verts=32, r2=None, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    r2 = r if r2 is None else r2
    v, f = [], []
    for i in range(verts):
        a = 2 * math.pi * i / verts
        v.append((r * math.cos(a), r * math.sin(a), 0))
    for i in range(verts):
        a = 2 * math.pi * i / verts
        v.append((r2 * math.cos(a), r2 * math.sin(a), h))
    for i in range(verts):
        j = (i + 1) % verts
        f.append((i, j, verts + j, verts + i))
    f.append(tuple(range(verts - 1, -1, -1)))
    f.append(tuple(range(verts, 2 * verts)))
    me.from_pydata(v, [], f)
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    me.update()
    _box_uv(me, (r, r, h))
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]
    if mat:
        me.materials.append(mat)
    link(o, coll)
    return o


def text(name, body, size=0.1, loc=(0, 0, 0), rot=(90, 0, 0), mat=None, coll=None, align='CENTER', font=None, extrude=0.0):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.extrude = extrude
    f = font or FONT_CJK
    fnt = bpy.data.fonts.load(f, check_existing=True)
    cu.font = fnt
    o = bpy.data.objects.new(name, cu)
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]
    if mat:
        cu.materials.append(mat)
    link(o, coll)
    return o


def image_from_array(name, arr):
    """arr: numpy float32 HxWx4, linear values (row 0 = top). Stored as a float image (scene-linear)."""
    import numpy as np
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    img.colorspace_settings.name = 'Linear Rec.709'
    img.pixels.foreach_set(np.ascontiguousarray(arr[::-1], dtype=np.float32).ravel())
    img.pack()
    return img


def look_at_rot(src, dst, roll=0.0):
    d = Vector(dst) - Vector(src)
    q = d.to_track_quat('-Z', 'Y')
    return q.to_euler()


def ease_in_out(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def smoother(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (x * 6 - 15) + 10)
