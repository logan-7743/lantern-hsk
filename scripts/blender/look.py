# Render settings + the anime "look": EEVEE, colour management, soft bloom + vignette + gentle grade in the compositor.
import bpy
import lib


def setup(scene, res=(1920, 1080), samples=24, fast=False):
    r = scene.render
    r.engine = 'BLENDER_EEVEE'
    r.resolution_x, r.resolution_y = res
    r.resolution_percentage = 100
    r.fps = lib.FPS
    r.image_settings.file_format = 'JPEG'
    r.image_settings.quality = 92
    r.use_motion_blur = False
    r.film_transparent = False
    e = scene.eevee
    e.taa_render_samples = samples
    e.use_shadows = True
    e.shadow_ray_count = 1
    e.shadow_step_count = 4 if not fast else 2
    e.shadow_resolution_scale = 1.0 if not fast else 0.5
    e.use_raytracing = False
    e.use_fast_gi = False
    e.bokeh_max_size = 60
    vs = scene.view_settings
    vs.view_transform = 'AgX'
    try:
        vs.look = 'AgX - Medium High Contrast'
    except TypeError:
        try:
            vs.look = 'AgX - Punchy'
        except TypeError:
            pass
    vs.exposure = 0.0
    vs.gamma = 1.0
    scene.display_settings.display_device = 'sRGB'
    compositor(scene)


def compositor(scene):
    ng = bpy.data.node_groups.get('AnimeComp') or bpy.data.node_groups.new('AnimeComp', 'CompositorNodeTree')
    ng.nodes.clear()
    ng.animation_data_clear()
    for it in list(ng.interface.items_tree):
        ng.interface.remove(it)
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    N = ng.nodes
    rl = N.new('CompositorNodeRLayers')
    rl.location = (-600, 0)
    out = N.new('NodeGroupOutput')
    out.location = (800, 0)
    # bloom
    gl = N.new('CompositorNodeGlare')
    gl.location = (-350, 0)
    _set(gl, 'glare_type', 'BLOOM', socket='Type')
    _set(gl, 'quality', 'HIGH', socket='Quality')
    _setin(gl, 'Threshold', 0.85)
    _setin(gl, 'Strength', 0.35)
    _setin(gl, 'Size', 0.6)
    _setin(gl, 'Smoothness', 0.4)
    ng.links.new(rl.outputs['Image'], gl.inputs['Image'])
    cur = gl.outputs['Image']
    # vignette: ellipse mask blurred, multiplied
    em = N.new('CompositorNodeEllipseMask')
    em.location = (-350, -300)
    _setin(em, 'Size', (0.92, 0.88))
    bl = N.new('CompositorNodeBlur')
    bl.location = (-150, -300)
    _setin(bl, 'Size', (300, 300))
    try:
        ng.links.new(em.outputs['Mask'], bl.inputs['Image'])
    except Exception:
        ng.links.new(em.outputs[0], bl.inputs[0])
    mr = _new(N, 'CompositorNodeMapRange', 'ShaderNodeMapRange')
    mr.location = (50, -300)
    _setin(mr, 'To Min', 0.78)
    _setin(mr, 'To Max', 1.0)
    ng.links.new(bl.outputs[0], mr.inputs['Value'])
    mul = None
    try:
        mul = N.new('CompositorNodeMixRGB')
    except RuntimeError:
        mul = N.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        ng.links.new(cur, mul.inputs['A'])
        ng.links.new(mr.outputs[0], mul.inputs['B'])
        cur = mul.outputs['Result']
    if mul.bl_idname == 'CompositorNodeMixRGB':
        mul.blend_type = 'MULTIPLY'
        ng.links.new(cur, mul.inputs[1])
        ng.links.new(mr.outputs[0], mul.inputs[2])
        cur = mul.outputs[0]
    mul.location = (250, 0)
    ng.links.new(cur, out.inputs[0])
    scene.compositing_node_group = ng
    scene.render.use_compositing = True
    return ng


def _new(N, *types):
    for t in types:
        try:
            return N.new(t)
        except RuntimeError:
            pass
    raise RuntimeError(f'none of {types}')


def _set(node, attr, val, socket=None):
    if hasattr(node, attr):
        try:
            setattr(node, attr, val)
            return
        except Exception:
            pass
    if socket and socket in node.inputs:
        try:
            node.inputs[socket].default_value = val
        except Exception:
            # menu sockets take enum names in title case
            node.inputs[socket].default_value = val.title()


def _setin(node, name, val):
    if name in node.inputs:
        try:
            node.inputs[name].default_value = val
        except Exception as ex:
            print('[look] could not set', node.name, name, ex)
    elif hasattr(node, name.lower()):
        setattr(node, name.lower(), val)
    else:
        print('[look] no input', node.bl_idname, name, [i.name for i in node.inputs])


def world(scene, color=(0.03, 0.035, 0.06), strength=1.0):
    w = scene.world or bpy.data.worlds.new('World')
    scene.world = w
    bg = w.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength
    return w
