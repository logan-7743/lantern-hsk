# Characters: import the VRMs, restyle Uncle Zhou (grey swept-back hair, glasses, moustache, older eyes, heavier
# build, tan jacket), and expose a pose API in a consistent "armature frame" so poses mean the same on both rigs.
#
# Pose convention (both models are in T-pose at rest, facing -Y; character's left = +X):
#   a pose is {humanBone: (x, y, z) degrees}: an XYZ rotation about ARMATURE axes, applied in the bone's parent
#   frame as it was at rest. Left-side values are given; right side is mirrored automatically with m().
#   spine/neck/head: +x bends forward, +z turns to the character's left, +y tilts toward character's right
#   left upper arm : +y lowers the arm, -z swings it forward ;  left lower arm: -z bends elbow forward
#   legs           : -x raises thigh forward ; lower leg +x bends knee
import math
import os
import bpy
import numpy as np
from mathutils import Vector, Quaternion, Euler, Matrix
import lib

HUMAN = {
    'hips': 'J_Bip_C_Hips', 'spine': 'J_Bip_C_Spine', 'chest': 'J_Bip_C_Chest', 'upperChest': 'J_Bip_C_UpperChest',
    'neck': 'J_Bip_C_Neck', 'head': 'J_Bip_C_Head', 'leftEye': 'J_Adj_L_FaceEye', 'rightEye': 'J_Adj_R_FaceEye',
}
for side, S in (('left', 'L'), ('right', 'R')):
    HUMAN.update({
        f'{side}Shoulder': f'J_Bip_{S}_Shoulder', f'{side}UpperArm': f'J_Bip_{S}_UpperArm', f'{side}LowerArm': f'J_Bip_{S}_LowerArm',
        f'{side}Hand': f'J_Bip_{S}_Hand', f'{side}UpperLeg': f'J_Bip_{S}_UpperLeg', f'{side}LowerLeg': f'J_Bip_{S}_LowerLeg',
        f'{side}Foot': f'J_Bip_{S}_Foot', f'{side}Toes': f'J_Bip_{S}_ToeBase',
    })
    for fi, F in (('Thumb', 'Thumb'), ('Index', 'Index'), ('Middle', 'Middle'), ('Ring', 'Ring'), ('Little', 'Little')):
        for k in (1, 2, 3):
            HUMAN[f'{side}{fi}{k}'] = f'J_Bip_{S}_{F}{k}'

EXPR_KEYS = {
    # recipe of VRoid shape keys per expression (tuned so happy keeps the eyes open-ish, etc.)
    'happy': {'Fcl_BRW_Joy': 0.6, 'Fcl_EYE_Joy': 0.35, 'Fcl_MTH_Joy': 0.55},
    'laugh': {'Fcl_BRW_Joy': 0.8, 'Fcl_EYE_Joy': 1.0, 'Fcl_MTH_Joy': 0.9},
    'sad': {'Fcl_BRW_Sorrow': 0.9, 'Fcl_EYE_Sorrow': 0.5, 'Fcl_MTH_Sorrow': 0.4},
    'surprised': {'Fcl_BRW_Surprised': 1.0, 'Fcl_EYE_Surprised': 0.8, 'Fcl_MTH_Surprised': 0.35},
    'relaxed': {'Fcl_BRW_Fun': 0.5, 'Fcl_EYE_Fun': 0.25, 'Fcl_MTH_Fun': 0.45},
    'angry': {'Fcl_BRW_Angry': 0.8, 'Fcl_EYE_Angry': 0.4, 'Fcl_MTH_Angry': 0.4},
    'embarrassed': {'Fcl_BRW_Sorrow': 0.6, 'Fcl_EYE_Joy': 0.45, 'Fcl_MTH_Fun': 0.4},
    'think': {'Fcl_BRW_Angry': 0.3, 'Fcl_BRW_Sorrow': 0.3, 'Fcl_MTH_Close': 0.0},
}
MOUTH_KEYS = {'aa': 'Fcl_MTH_A', 'ih': 'Fcl_MTH_I', 'ou': 'Fcl_MTH_U', 'ee': 'Fcl_MTH_E', 'oh': 'Fcl_MTH_O'}
BLINK_KEY = 'Fcl_EYE_Close'


def m(x, y, z):
    """Mirror a left-side rotation for the right side."""
    return (x, -y, -z)


class Rig:
    def __init__(self, name, path, height=None):
        import addon_utils
        addon_utils.enable('bl_ext.user_default.vrm', default_set=True)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.vrm(filepath=path)
        new = [o for o in bpy.data.objects if o not in before]
        self.name = name
        self.arm = [o for o in new if o.type == 'ARMATURE'][0]
        self.arm.name = name
        self.arm.rotation_mode = 'XYZ'  # the add-on imports in quaternion mode; we drive yaw via euler
        self.coll = bpy.data.collections.new(f'char_{name}')
        bpy.context.scene.collection.children.link(self.coll)
        for o in new:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            self.coll.objects.link(o)
            if o.type == 'EMPTY':
                o.hide_render = True
                o.hide_viewport = True
        self.meshes = [o for o in new if o.type == 'MESH']
        for o in self.meshes:
            o.name = f'{name}_{o.name.split(".")[0]}'
        self.face = [o for o in self.meshes if o.data.shape_keys and any('Fcl_MTH_A' in k.name for k in o.data.shape_keys.key_blocks)][0]
        self.keys = {}
        for kb in self.face.data.shape_keys.key_blocks:
            short = kb.name.split('Fcl_')[-1]
            self.keys['Fcl_' + short.replace('Iris_Hide', 'IrisHide').replace('Highlight_Hide', 'HighlightHide')] = kb.name
        self.pb = self.arm.pose.bones
        self.rest = {}
        for h, b in HUMAN.items():
            if b in self.pb:
                self.pb[b].rotation_mode = 'QUATERNION'
                self.rest[h] = self.arm.data.bones[b].matrix_local.to_quaternion()
        bones = self.arm.data.bones
        self.hip_height = bones[HUMAN['hips']].head_local.z
        self.head_height = bones[HUMAN['head']].head_local.z
        self.leg = (
            (bones[HUMAN['leftLowerLeg']].head_local - bones[HUMAN['leftUpperLeg']].head_local).length,
            (bones[HUMAN['leftFoot']].head_local - bones[HUMAN['leftLowerLeg']].head_local).length,
        )
        self.ankle_h = bones[HUMAN['leftFoot']].head_local.z
        self.hip_w = abs(bones[HUMAN['leftUpperLeg']].head_local.x)
        ul, ll, ft = (bones[HUMAN[k]].head_local for k in ('leftUpperLeg', 'leftLowerLeg', 'leftFoot'))
        self.leg_top = ul.z
        self.ankle_fwd = -(ft.y - ul.y)
        # rest angles (deg, forward from straight down) of thigh and shin in the sagittal plane
        self.thigh0 = math.degrees(math.atan2(-(ll.y - ul.y), ul.z - ll.z))
        self.shin0 = math.degrees(math.atan2(-(ft.y - ll.y), ll.z - ft.z))
        # disable the add-on's spring-bone / look-at runtime so baked animation is authoritative
        for mod in self.arm.modifiers:
            pass

    # ---- pose math
    def local_quat(self, human, euler_deg, order='XYZ'):
        e = Euler([math.radians(a) for a in euler_deg], order)
        q = e.to_quaternion()
        r = self.rest[human]
        return r.inverted() @ q @ r

    def head_world(self):
        return self.arm.matrix_world @ self.pb[HUMAN['head']].head

    def key_name(self, short):
        return self.keys.get(short)

    def mats(self, pattern):
        out = []
        for o in self.meshes:
            for mt in o.data.materials:
                if mt and pattern.lower() in mt.name.lower():
                    out.append(mt)
        return out

    def material_images(self, mat):
        return {n.image.name: n.image for n in mat.node_tree.nodes if n.bl_idname == 'ShaderNodeTexImage' and n.image
                and n.name.startswith(('Mtoon1BaseColorTexture', 'Mtoon1ShadeMultiplyTexture'))}

    def verts_of_material(self, obj, pattern):
        mi = [i for i, s in enumerate(obj.data.materials) if s and pattern.lower() in s.name.lower()]
        vs = set()
        for p in obj.data.polygons:
            if p.material_index in mi:
                vs.update(p.vertices)
        return [obj.matrix_world @ obj.data.vertices[i].co for i in vs]


# ---------------------------------------------------------------- image recolouring
def _pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def _store(img, a):
    img.pixels.foreach_set(a.ravel())
    img.update()
    img.pack()


def recolor(img, lo, hi, gamma=1.0, keep=0.0, streaks=0.0, lum_lo=None, lum_hi=None):
    """Map luminance to a lo->hi gradient (sRGB-space values 0..1). keep blends some original colour back."""
    a = _pixels(img)
    rgb = a[..., :3]
    lum = rgb @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    if lum_lo is not None:
        lum = np.clip((lum - lum_lo) / max(1e-3, (lum_hi - lum_lo)), 0, 1)
    t = np.clip(lum, 0, 1) ** gamma
    if streaks:
        h, w = t.shape
        rng = np.random.default_rng(7)
        col = rng.random(w).astype(np.float32)
        col = np.convolve(col, np.ones(3) / 3, mode='same')
        t = np.clip(t + (col[None, :] - 0.5) * streaks, 0, 1)
    lo = np.array(lo, dtype=np.float32)
    hi = np.array(hi, dtype=np.float32)
    new = lo + (hi - lo) * t[..., None]
    a[..., :3] = new * (1 - keep) + rgb * keep
    _store(img, a)


def restyle_zhou(rig):
    """Make the young VRoid sample read as a man in his fifties."""
    done = set()

    def each(pattern, fn):
        for mt in rig.mats(pattern):
            for img in rig.material_images(mt).values():
                if img.name not in done:
                    done.add(img.name)
                    fn(img)
    # salt-and-pepper grey hair
    each('Hair', lambda im: recolor(im, (0.16, 0.16, 0.17), (0.80, 0.79, 0.78), gamma=0.9, streaks=0.55, lum_lo=0.02, lum_hi=0.5))
    # brows: grey-brown, a touch heavier
    each('FaceBrow', lambda im: recolor_alpha_keep(im, (0.22, 0.2, 0.19), (0.45, 0.43, 0.41)))
    # warm dark-brown eyes instead of red
    each('EyeIris', lambda im: recolor(im, (0.07, 0.045, 0.03), (0.52, 0.38, 0.26), gamma=1.1))
    # tan windbreaker / cardigan; charcoal slacks
    each('Tops', lambda im: recolor(im, (0.20, 0.15, 0.11), (0.80, 0.68, 0.50), gamma=0.9, lum_lo=0.03, lum_hi=0.75))
    each('Bottoms', lambda im: recolor(im, (0.13, 0.13, 0.15), (0.40, 0.40, 0.43), lum_lo=0.0, lum_hi=0.6))
    each('Shoes', lambda im: recolor(im, (0.12, 0.08, 0.06), (0.45, 0.32, 0.22)))
    # skin: slightly warmer / less pink
    for mt in rig.mats('SKIN'):
        f = mt.vrm_addon_extension.mtoon1.pbr_metallic_roughness
        f.base_color_factor = (0.97, 0.9, 0.84, 1.0)
    # eyeline colour factor (VRoid sample has a red tint)
    for mt in rig.mats('Eyeline'):
        mt.vrm_addon_extension.mtoon1.pbr_metallic_roughness.base_color_factor = (0.35, 0.25, 0.22, 1.0)


# permanent face offsets that age him: heavier lids, lower brows (added on top of animated expressions)
ZHOU_FACE_BASE = {'Fcl_EYE_Close': 0.16, 'Fcl_BRW_Angry': 0.18}


def zhou_hair_and_eyes(rig):
    """Shorter, lifted fringe (forehead shows) and smaller irises."""
    pb = rig.arm.pose.bones
    for b in rig.arm.data.bones:
        if b.name.startswith('HairJoint') and b.parent and b.parent.name == HUMAN['head'] and b.head_local.y < -0.05:
            p = pb[b.name]
            p.rotation_mode = 'XYZ'
            p.scale = (1, 0.5, 1)
            p.rotation_euler = (math.radians(16), 0, 0)


def recolor_alpha_keep(img, lo, hi):
    a = _pixels(img)
    lum = a[..., :3] @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    t = np.clip(lum * 2.0, 0, 1)[..., None]
    a[..., :3] = np.array(lo) + (np.array(hi) - np.array(lo)) * t
    _store(img, a)


def zhou_props(rig, mat_frame, mat_tache, mat_line):
    """Glasses and moustache, parented to the head bone (positions measured from the face mesh)."""
    arm = rig.arm
    bpy.context.view_layer.update()
    iris = rig.verts_of_material(rig.face, 'EyeIris')
    left = [v for v in iris if v.x > 0]
    right = [v for v in iris if v.x < 0]
    cl = sum(left, Vector()) / len(left)
    cr = sum(right, Vector()) / len(right)
    front_y = min(v.y for v in iris)
    face = rig.verts_of_material(rig.face, 'Face_00_SKIN')
    mouth = rig.verts_of_material(rig.face, 'FaceMouth')
    mc = sum(mouth, Vector()) / len(mouth)
    objs = []
    # --- glasses: two rounded-rect rims + bridge + temples, built as a curve with bevel
    cu = bpy.data.curves.new('zhou_glasses', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 0.0022
    cu.bevel_resolution = 2
    y = front_y - 0.022
    rw, rh = 0.026, 0.017
    for c in (cl, cr):
        sp = cu.splines.new('POLY')
        pts = []
        for i in range(28):
            a = 2 * math.pi * i / 28
            # superellipse for a soft rectangular frame
            cx, cz = math.cos(a), math.sin(a)
            px = math.copysign(abs(cx) ** 0.6, cx) * rw
            pz = math.copysign(abs(cz) ** 0.7, cz) * rh
            pts.append((c.x + px, y + 0.004 * (abs(px) / rw) ** 2, c.z - 0.002 + pz))
        sp.points.add(len(pts) - 1)
        for p, co in zip(sp.points, pts):
            p.co = (*co, 1)
        sp.use_cyclic_u = True
    br = cu.splines.new('POLY')
    br.points.add(2)
    for p, co in zip(br.points, [(cr.x + rw * 0.95, y, cr.z + 0.004), (0, y - 0.003, cr.z + 0.007), (cl.x - rw * 0.95, y, cl.z + 0.004)]):
        p.co = (*co, 1)
    for c, s in ((cl, 1), (cr, -1)):
        tp = cu.splines.new('POLY')
        tp.points.add(1)
        x0 = c.x + s * rw * 1.02
        for p, co in zip(tp.points, [(x0, y + 0.004, c.z + 0.004), (x0 + s * 0.012, y + 0.085, c.z + 0.008)]):
            p.co = (*co, 1)
    g = bpy.data.objects.new('zhou_glasses', cu)
    cu.materials.append(mat_frame)
    lib.link(g, rig.coll)
    objs.append(g)
    # --- moustache: thin, neat, slightly drooping; sits between the nose and the upper lip
    skin_front = [v for v in face if abs(v.x) < 0.006]
    def surf_y(z):
        near = sorted(skin_front, key=lambda v: abs(v.z - z))[:6]
        return min(v.y for v in near)
    mtop = max(v.z for v in mouth)
    me = bpy.data.meshes.new('zhou_moustache')
    vs, fs = [], []
    n = 14
    top_z = mtop - 0.0005
    for i in range(n + 1):
        u = i / n * 2 - 1  # -1..1 across
        x = u * 0.025
        sag = (u * u) * 0.009
        thick = 0.005 * (1 - 0.7 * u * u) + 0.0014
        fy = surf_y(top_z - sag) - 0.0022 + (u * u) * 0.012
        vs += [(x, fy, top_z - sag), (x, fy + 0.0008, top_z - sag - thick), (x, fy + 0.006, top_z - sag - thick * 0.5)]
    for i in range(n):
        a, b = i * 3, (i + 1) * 3
        fs += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b, a)]
    me.from_pydata(vs, [], fs)
    for p in me.polygons:
        p.use_smooth = True
    mo = bpy.data.objects.new('zhou_moustache', me)
    me.materials.append(mat_tache)
    lib.link(mo, rig.coll)
    objs.append(mo)
    # --- smile lines + under-eye creases (thin dark strokes slightly in front of the skin)
    def surf(x, z):
        near = sorted(face, key=lambda v: (v.x - x) ** 2 + (v.z - z) ** 2)[:4]
        return Vector((x, min(v.y for v in near) - 0.0012, z))
    lines = bpy.data.curves.new('zhou_lines', 'CURVE')
    lines.dimensions = '3D'
    lines.bevel_depth = 0.00035
    for s in (1, -1):
        pts = [surf(s * (0.02 + 0.007 * t), mtop + 0.004 - 0.022 * t) for t in (0, 0.33, 0.66, 1.0)]
        sp = lines.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for p, co in zip(sp.points, pts):
            p.co = (*co, 1)
        c = cl if s > 0 else cr
        pts = [surf(c.x - s * 0.012 + s * 0.022 * t, c.z - 0.017 - 0.003 * math.sin(math.pi * t)) for t in (0.15, 0.4, 0.65, 0.9)]
        sp = lines.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for p, co in zip(sp.points, pts):
            p.co = (*co, 1)
    lo = bpy.data.objects.new('zhou_lines', lines)
    lines.materials.append(mat_line)
    lib.link(lo, rig.coll)
    objs.append(lo)
    # parent to head bone keeping world transform
    head = lib_bone_name(rig, 'head')
    for o in objs:
        mw = o.matrix_world.copy()
        o.parent = arm
        o.parent_type = 'BONE'
        o.parent_bone = head
        bpy.context.view_layer.update()
        o.matrix_world = mw
    return objs


def lib_bone_name(rig, human):
    return HUMAN[human]


def soften_xiaoyu(rig):
    """Keep her white shirt and skin from clipping: slightly lower albedo, cooler/darker shade colour, crisper
    terminator so cel bands read."""
    for mt in rig.mats('Tops'):
        m = mt.vrm_addon_extension.mtoon1
        m.pbr_metallic_roughness.base_color_factor = (0.84, 0.84, 0.87, 1.0)
        mm = m.extensions.vrmc_materials_mtoon
        mm.shade_color_factor = (0.58, 0.58, 0.72)
        mm.shading_toony_factor = 0.92
        mm.shading_shift_factor = -0.05
    for mt in rig.mats('SKIN'):
        m = mt.vrm_addon_extension.mtoon1
        m.pbr_metallic_roughness.base_color_factor = (0.96, 0.9, 0.86, 1.0)
        mm = m.extensions.vrmc_materials_mtoon
        mm.shade_color_factor = (0.9, 0.62, 0.6)
        mm.shading_toony_factor = 0.9
