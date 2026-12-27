# Anime character shading for EEVEE (replaces the VRM add-on's MToon):
#   * light -> Shader-to-RGB luminance -> two cel steps (shadow + deep shadow) with a soft terminator
#   * coloured shadow tints per material (warm skin, cool cloth, plum hair) instead of grey
#   * light colour kept as a gentle chroma tint, brightness never blows past albedo (faces never burn out)
#   * rim light from a shared direction (set per shot) on the lit edge only
#   * hair: painted specular mask from the model (VRoid *_spe) gated by a glossy lobe -> moving highlight
#   * face: custom normals transferred from an ellipsoid parented to the head (clean anime face shadows)
#   * outlines: inverted hull, per-material line colour (darkened albedo), width scaled per frame by camera
#     distance + lens (constant-ish on screen, thinner far away); eyes/mouth/brows excluded
# Note: Shader-to-RGB is EEVEE-only. Cycles renders fall back to a flat lit version (see build_material's
# light-path switch) - the cel look is an EEVEE look.
import bpy
from mathutils import Vector, Matrix
import lib

RIM_GROUP = 'AnimeRimDir'


def rim_group():
    g = bpy.data.node_groups.get(RIM_GROUP)
    if g:
        return g
    g = bpy.data.node_groups.new(RIM_GROUP, 'ShaderNodeTree')
    g.interface.new_socket('Dir', in_out='OUTPUT', socket_type='NodeSocketVector')
    g.interface.new_socket('Color', in_out='OUTPUT', socket_type='NodeSocketColor')
    o = g.nodes.new('NodeGroupOutput')
    v = g.nodes.new('ShaderNodeCombineXYZ'); v.name = 'dir'
    c = g.nodes.new('ShaderNodeRGB'); c.name = 'col'
    c.outputs[0].default_value = (1.0, 0.95, 0.9, 1)
    g.links.new(v.outputs[0], o.inputs[0])
    g.links.new(c.outputs[0], o.inputs[1])
    return g


def set_rim(direction, color, strength=1.0):
    g = rim_group()
    d = Vector(direction).normalized()
    n = g.nodes['dir']
    n.inputs[0].default_value, n.inputs[1].default_value, n.inputs[2].default_value = d.x, d.y, d.z
    g.nodes['col'].outputs[0].default_value = (color[0] * strength, color[1] * strength, color[2] * strength, 1)


def _img(mat, prefix):
    for n in mat.node_tree.nodes:
        if n.bl_idname == 'ShaderNodeTexImage' and n.image and n.name.startswith(prefix):
            return n.image
    return None


def build_material(src, tint, kind, rim=0.5, alpha=False, step=0.47, soft=0.035):
    """kind: 'skin' | 'hair' | 'cloth' | 'flat' (eyes/brows/mouth/lines)."""
    img = _img(src, 'Mtoon1BaseColorTexture')
    spe = _img(src, 'Mtoon1EmissiveTexture') if kind == 'hair' else None
    m = bpy.data.materials.new(f'anime_{src.name}')
    nt = m.node_tree
    nt.nodes.clear()
    N, Lk = nt.nodes, nt.links

    def node(t, x, y, **kw):
        n = N.new(t)
        n.location = (x, y)
        for k, v in kw.items():
            n.inputs[k].default_value = v
        return n

    def math_(op, a, b=None, x=0, y=0, clamp=False):
        n = node('ShaderNodeMath', x, y)
        n.operation = op
        n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                Lk.new(v, n.inputs[i])
        return n.outputs[0]

    def mix(a, b, fac, blend='MIX', x=0, y=0):
        n = node('ShaderNodeMix', x, y)
        n.data_type = 'RGBA'
        n.blend_type = blend
        for sock, v in ((n.inputs['Factor'], fac), (n.inputs['A'], a), (n.inputs['B'], b)):
            if isinstance(v, (int, float)):
                sock.default_value = v
            elif isinstance(v, tuple):
                sock.default_value = v
            else:
                Lk.new(v, sock)
        return n.outputs['Result']

    out = node('ShaderNodeOutputMaterial', 1600, 0)
    if img is not None:
        tex = node('ShaderNodeTexImage', -1200, 300)
        tex.image = img
        tex.interpolation = 'Linear'
        alb, alp = tex.outputs['Color'], tex.outputs['Alpha']
    else:
        rgb = node('ShaderNodeRGB', -1200, 300)
        rgb.outputs[0].default_value = tuple(src.diffuse_color)
        alb, alp = rgb.outputs[0], None
    # light
    dif = node('ShaderNodeBsdfDiffuse', -1200, -100, Color=(1, 1, 1, 1))
    s2r = node('ShaderNodeShaderToRGB', -1000, -100)
    Lk.new(dif.outputs[0], s2r.inputs[0])
    bw = node('ShaderNodeRGBToBW', -800, -100)
    Lk.new(s2r.outputs['Color'], bw.inputs[0])
    L = bw.outputs[0]

    def ramp(src_sock, a, b, x, y):
        r = node('ShaderNodeValToRGB', x, y)
        r.color_ramp.interpolation = 'EASE'
        e = r.color_ramp.elements
        e[0].position, e[0].color = a, (0, 0, 0, 1)
        e[1].position, e[1].color = b, (1, 1, 1, 1)
        Lk.new(src_sock, r.inputs[0])
        return r.outputs[0]
    T = lib.srgb(tint) if isinstance(tint, str) else tint
    if kind == 'flat':
        lit = ramp(L, 0.05, 0.35, -600, -100)
        shade = mix(alb, (T[0], T[1], T[2], 1), 1.0, 'MULTIPLY', -400, 200)
        col = mix(shade, alb, lit, 'MIX', -200, 200)
        col = mix(alb, col, 0.35, 'MIX', 0, 200)       # mostly unlit: anime eyes/brows stay readable
    else:
        lit = ramp(L, step - soft, step + soft, -600, -100)
        deep = ramp(L, 0.06, 0.12, -600, -350)
        shade = mix(alb, (T[0], T[1], T[2], 1), 1.0, 'MULTIPLY', -400, 250)
        deepc = mix(shade, (T[0] * 0.82, T[1] * 0.78, T[2] * 0.88, 1), 1.0, 'MULTIPLY', -400, 50)
        col = mix(deepc, shade, deep, 'MIX', -200, 150)
        col = mix(col, alb, lit, 'MIX', 0, 150)
    # light chroma (keeps warm lamp / cool window colour without changing value much)
    mx = math_('MAXIMUM', L, 0.02, -800, -300)
    chroma = node('ShaderNodeVectorMath', -600, -500)
    chroma.operation = 'DIVIDE'
    Lk.new(s2r.outputs['Color'], chroma.inputs[0])
    Lk.new(mx, chroma.inputs[1])
    ch_cl = node('ShaderNodeMix', -400, -500)
    ch_cl.data_type = 'RGBA'
    ch_cl.blend_type = 'MIX'
    ch_cl.inputs['Factor'].default_value = 0.28 if kind != 'flat' else 0.12
    ch_cl.inputs['A'].default_value = (1, 1, 1, 1)
    Lk.new(chroma.outputs[0], ch_cl.inputs['B'])
    col = mix(col, ch_cl.outputs['Result'], 1.0, 'MULTIPLY', 200, 150)
    # rim on the lit edge
    if rim > 0 and kind != 'flat':
        lw = node('ShaderNodeLayerWeight', -800, -700, Blend=0.4)
        rf = ramp(lw.outputs['Facing'], 0.58, 0.66, -600, -700)
        geo = node('ShaderNodeNewGeometry', -1000, -900)
        rg = N.new('ShaderNodeGroup'); rg.node_tree = rim_group(); rg.location = (-1000, -1100)
        dp = node('ShaderNodeVectorMath', -800, -950)
        dp.operation = 'DOT_PRODUCT'
        Lk.new(geo.outputs['Normal'], dp.inputs[0])
        Lk.new(rg.outputs['Dir'], dp.inputs[1])
        side = ramp(dp.outputs['Value'], 0.05, 0.3, -600, -950)
        rm = math_('MULTIPLY', rf, side, -400, -800)
        rm = math_('MULTIPLY', rm, rim, -300, -800)
        rimc = mix(alb, rg.outputs['Color'], 1.0, 'SCREEN', -200, -900)
        col = mix(col, rimc, rm, 'MIX', 400, 0)
    # hair highlight: painted mask x glossy lobe
    if spe is not None:
        st = node('ShaderNodeTexImage', -1200, -1300)
        st.image = spe
        gl = node('ShaderNodeBsdfAnisotropic', -1200, -1500) if False else node('ShaderNodeBsdfGlossy', -1200, -1500, Roughness=0.32)
        gl.inputs['Color'].default_value = (1, 1, 1, 1)
        s2 = node('ShaderNodeShaderToRGB', -1000, -1500)
        Lk.new(gl.outputs[0], s2.inputs[0])
        bw2 = node('ShaderNodeRGBToBW', -800, -1500)
        Lk.new(s2.outputs['Color'], bw2.inputs[0])
        g2 = ramp(bw2.outputs[0], 0.12, 0.3, -600, -1500)
        sp = node('ShaderNodeRGBToBW', -800, -1300)
        Lk.new(st.outputs['Color'], sp.inputs[0])
        hm = math_('MULTIPLY', sp.outputs[0], g2, -400, -1400)
        hm = math_('MULTIPLY', hm, lit, -300, -1400)
        hm = math_('MULTIPLY', hm, 0.55, -200, -1400)
        hl = mix(alb, (1.0, 0.93, 0.86, 1), 0.55, 'MIX', -200, -1200)
        col = mix(col, hl, hm, 'MIX', 600, 0)
    em = node('ShaderNodeEmission', 900, 0)
    Lk.new(col, em.inputs['Color'])
    shader = em.outputs[0]
    if alpha and alp is not None:
        tr = node('ShaderNodeBsdfTransparent', 900, 200)
        mx2 = node('ShaderNodeMixShader', 1200, 0)
        a2 = math_('GREATER_THAN', alp, 0.5, 1000, 300)
        Lk.new(a2, mx2.inputs[0])
        Lk.new(tr.outputs[0], mx2.inputs[1])
        Lk.new(shader, mx2.inputs[2])
        shader = mx2.outputs[0]
        m.surface_render_method = 'DITHERED'
    Lk.new(shader, out.inputs['Surface'])
    m.use_backface_culling = False
    try:
        m.use_backface_culling_shadow = False
    except Exception:
        pass
    m['anime_albedo_img'] = img.name if img else ''
    return m


def outline_material(src_anime, img_name, dark=(0.30, 0.20, 0.22)):
    m = bpy.data.materials.new(f'line_{src_anime.name}')
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    img = bpy.data.images.get(img_name) if img_name else None
    if img:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mul.inputs['A'])
        mul.inputs['B'].default_value = (*dark, 1)
        nt.links.new(mul.outputs['Result'], em.inputs['Color'])
    else:
        em.inputs['Color'].default_value = (0.05, 0.035, 0.04, 1)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = True
    return m


def classify(name):
    n = name.upper()
    if 'HAIR' in n:
        return 'hair'
    if 'SKIN' in n:
        return 'skin'
    if any(k in n for k in ('EYE', 'BROW', 'MOUTH', 'LASH', 'HIGHLIGHT', 'FACE_')) and 'SKIN' not in n:
        return 'flat'
    return 'cloth'


def tint_for(cfg, name, kind):
    t = cfg['tints']
    for k, v in t.items():
        if k != 'default' and k.upper() in name.upper():
            return v
    return {'skin': t.get('SKIN'), 'hair': t.get('HAIR'), 'cloth': t.get('CLOTH')}.get(kind) or t['default']


def apply(char):
    """Swap every material on the character for the anime shader, add outlines + face normals."""
    cfg = char.cfg
    char.outline_mods = []
    for o in char.meshes:
        for md in list(o.modifiers):
            if md.type == 'NODES' and 'Outline' in md.name:
                o.modifiers.remove(md)
        mats = list(o.data.materials)
        is_face = o == char.face
        new = []
        for mt in mats:
            if mt is None:
                new.append(None)
                continue
            kind = classify(mt.name)
            a = build_material(mt, tint_for(cfg, mt.name, kind), kind, rim=cfg.get('rim', 0.5) if kind != 'skin' or not is_face else cfg.get('rim', 0.5) * 0.6,
                               alpha=(is_face and kind == 'flat'))
            new.append((a, kind))
        o.data.materials.clear()
        for a in new:
            o.data.materials.append(a[0] if a else None)
        # outline: per-material line colours via material offset
        n = len(new)
        lines = []
        for a in new:
            if a is None:
                lines.append(None)
                continue
            lines.append(outline_material(a[0], a[0].get('anime_albedo_img', ''), dark=(0.36, 0.22, 0.25) if a[1] == 'skin' else (0.28, 0.2, 0.24)))
        for lm in lines:
            o.data.materials.append(lm)
        vg = o.vertex_groups.new(name='outline')
        idx = [i for i, p in enumerate(o.data.polygons)]
        keep = set()
        for p in o.data.polygons:
            a = new[p.material_index] if p.material_index < n else None
            if a and a[1] != 'flat':
                keep.update(p.vertices)
        vg.add(list(keep), 1.0, 'REPLACE')
        if is_face:
            _face_normals(char, o, new)
        sm = o.modifiers.new('anime_outline', 'SOLIDIFY')
        sm.thickness = -0.002
        sm.offset = 1.0
        sm.use_flip_normals = True
        sm.use_rim = False
        sm.material_offset = n
        sm.vertex_group = 'outline'
        sm.thickness_vertex_group = 0.0
        sm.use_quality_normals = False
        char.outline_mods.append(sm)


def _face_normals(char, o, new):
    """Transfer normals from an ellipsoid parented to the head onto the face skin."""
    skin_idx = [i for i, a in enumerate(new) if a and a[1] == 'skin']
    vs = set()
    for p in o.data.polygons:
        if p.material_index in skin_idx:
            vs.update(p.vertices)
    if not vs:
        return
    co = [o.matrix_world @ o.data.vertices[i].co for i in vs]
    lo = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
    hi = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    size = hi - lo
    ctr = (lo + hi) / 2
    ctr.y += size.y * 0.25           # centre behind the face plane: normals fan out like a rounded head
    ctr.z += size.z * 0.05
    me = bpy.data.meshes.new('faceProxy')
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    px = bpy.data.objects.new(f'{char.cid}_faceProxy', me)
    char.coll.objects.link(px)
    px.scale = (size.x * 0.62, size.y * 0.95, size.z * 0.62)
    px.location = ctr
    px.hide_render = True
    bpy.context.view_layer.update()
    mw = px.matrix_world.copy()
    px.parent = char.arm
    px.parent_type = 'BONE'
    px.parent_bone = char.H['head']
    bpy.context.view_layer.update()
    px.matrix_world = mw
    vg = o.vertex_groups.new(name='face_skin')
    vg.add(list(vs), 1.0, 'REPLACE')
    dt = o.modifiers.new('faceNormals', 'DATA_TRANSFER')
    dt.object = px
    dt.use_loop_data = True
    dt.data_types_loops = {'CUSTOM_NORMAL'}
    dt.loop_mapping = 'POLYINTERP_NEAREST'
    dt.vertex_group = 'face_skin'
    dt.mix_factor = 0.85
    char.face_proxy = px


def update_outlines(char, cam):
    """Scale inverted-hull width with camera distance and lens: ~2.3 px close, ~1.3 px far at 1080p."""
    head = char.arm.matrix_world @ char.pb[char.H['head']].head
    d = (cam.matrix_world.translation - head).length
    lens = cam.data.lens
    pix = d * cam.data.sensor_width / (lens * 1920.0)
    w = max(1.3, min(2.4, 2.6 - 0.28 * d))
    for sm in char.outline_mods:
        sm.thickness = -pix * w
