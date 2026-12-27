# "The Parcel for 802 · Anime": builds the whole episode in one Blender scene and renders it.
#
#   Blender -b --python scripts/blender/build.py -- --stills 120,400,900          (test frames, 960x540)
#   Blender -b --python scripts/blender/build.py -- --range 0 2809 --res 1920x1080  (frames -> OUT/frames/)
#   options: --res WxH  --samples N  --out DIR  --save file.blend
#
# Pipeline: sets.py (procedural sets) + rig.py (VRM characters, Zhou restyle) + anim.py (acting evaluator) +
# direction below (staging, acting, props, shot list) -> each frame is evaluated in Python and rendered with EEVEE.
import math
import os
import sys
import time
import json
import bpy
from mathutils import Vector, Matrix, Quaternion, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
import look
import rig as R
import poses as P
import anim as A
import sets as SETS
import timeline as TL

FPS = lib.FPS
VOICE = json.load(open(os.path.join(lib.PUB, 'theater3d', 'ep-parcel.json')))['lines']


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'stills': None, 'range': None, 'res': (960, 540), 'samples': 16, 'out': lib.OUT, 'save': None, 'every': 1}
    i = 0
    while i < len(a):
        k = a[i]
        if k == '--stills':
            o['stills'] = [int(x) for x in a[i + 1].split(',')]; i += 2
        elif k == '--range':
            o['range'] = (int(a[i + 1]), int(a[i + 2])); i += 3
        elif k == '--res':
            w, h = a[i + 1].split('x'); o['res'] = (int(w), int(h)); i += 2
        elif k == '--samples':
            o['samples'] = int(a[i + 1]); i += 2
        elif k == '--out':
            o['out'] = a[i + 1]; i += 2
        elif k == '--save':
            o['save'] = a[i + 1]; i += 2
        elif k == '--every':
            o['every'] = int(a[i + 1]); i += 2
        else:
            i += 1
    return o


def yaw_to(src, dst):
    """Yaw (deg) so a character at src faces dst (forward at yaw 0 is -Y)."""
    dx, dy = dst[0] - src[0], dst[1] - src[1]
    return math.degrees(math.atan2(dx, -dy))


# =====================================================================================================
class Episode:
    def __init__(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        import addon_utils
        addon_utils.enable('bl_ext.user_default.vrm', default_set=True)
        self.scene = bpy.context.scene
        self.tl = TL.build()
        self.L = self.tl['lines']
        self.nframes = self.tl['frames']
        self.sets, self.M = SETS.build_all()
        # characters
        self.X = R.Rig('xiaoyu', os.path.join(lib.MODELS, 'VRM1_Constraint_Twist_Sample.vrm'))
        self.Z = R.Rig('zhou', os.path.join(lib.MODELS, 'AvatarSample_C.vrm'))
        R.restyle_zhou(self.Z)
        R.zhou_hair_and_eyes(self.Z)
        R.zhou_props(self.Z, lib.toon('glassFrame', '#2b211c', shade='#231b20'), lib.toon('moustache', '#4a4440', shade='#3d3640'),
                     lib.emissive('faceLine', '#b58472', 0.75))
        # the moustache read as a drawn-on line: age him with hair, brows, glasses and smile lines instead
        bpy.data.objects.remove(bpy.data.objects['zhou_moustache'], do_unlink=True)
        R.soften_xiaoyu(self.X)
        self.chars = bpy.data.collections.new('chars')
        self.scene.collection.children.link(self.chars)
        for r in (self.X, self.Z):
            self.scene.collection.children.unlink(r.coll)
            self.chars.children.link(r.coll)
        self.x = A.Actor(self.X, 'xiaoyu', seed=3, base_pose=P.IDLE)
        self.z = A.Actor(self.Z, 'zhou', seed=8, base_pose=P.UNCLE)
        self.x.mouth_gain = 0.72
        self.z.mouth_gain = 0.8
        self.props = []        # (obj, schedule) see attach()
        self.shots = []        # (frame, name)
        self.headpos = {'xiaoyu': Vector((0, 0, 1.4)), 'zhou': Vector((0, 0, 1.5))}
        self.camera_setup()
        self.direct()
        self.hair_setup()
        self.x.make_blinks(0, self.nframes)
        self.z.make_blinks(0, self.nframes)
        self.visibility()
        look.setup(self.scene, (960, 540), 16)
        look.world(self.scene, (0.025, 0.027, 0.045), 1.0)
        self.scene.frame_start, self.scene.frame_end = 0, self.nframes - 1
        self.fade_setup()

    # ---------------------------------------------------------------- helpers
    def lf(self, i, sec=0.0):
        """Frame of line i audio start (+sec)."""
        return self.L[i]['f'] + round(sec * FPS)

    def wf(self, i, k, sec=0.0):
        """Frame of word k of line i."""
        return self.L[i]['f'] + round((VOICE[i]['words'][k][0] + sec) * FPS)

    def le(self, i, sec=0.0):
        return self.L[i]['fe'] + round(sec * FPS)

    def ox(self, key):
        return SETS.OFF[key]

    def say(self, i):
        who = self.x if self.L[i]['speaker'] == 'xiaoyu' else self.z
        who.speak(self.L[i]['f'], VOICE[i]['visemes'], VOICE[i]['words'])
        return who

    # ---------------------------------------------------------------- direction
    def direct(self):
        x, z, L = self.x, self.z, self.L
        sc = {s['key']: s for s in self.tl['scenes']}
        for i in range(len(L)):
            self.say(i)
        o18, o8, oh = self.ox('hall18'), self.ox('hall8'), self.ox('home')
        S18, S8 = self.sets['hall18'].props, self.sets['hall8'].props

        # ============ hall18: the box ============
        f0 = sc['hall18']['f0']
        x.place(f0, (o18 + 0.0, 1.55), 0)
        z.place(f0, (o18 + 40, 40), 0)       # parked off-set
        x.gaze(f0, None)
        door = S18['door1802']
        lib.bake_curve(door, 'rotation_euler', 2, [0, 18, 34, 40], [0, 0, math.radians(100), math.radians(95)], 'BEZIER')
        # step out of the doorway
        self.walk(x, 30, 22, (o18 + 0.0, 1.55), (o18 + 0.02, 0.9), 0, steps=2)
        x.gaze(56, 'parcel18', dur=8)
        x.expr(50, {'relaxed': 0.3})
        # L0 咦? surprised
        f = self.lf(0)
        x.pose(f - 7, P.SURPRISED, 6, 'back')
        x.expr(f - 6, {'surprised': 0.95}, 4)
        x.head(f - 6, (-6, 0, 0), 5, 'back')
        x.pose(self.wf(0, 1, -0.1), P.merge(P.IDLE, P.R(upperArm=(0, 60, -30), lowerArm=(0, 0, -100), hand=(-20, 0, 20))), 10)
        x.expr(self.wf(0, 1), {'surprised': 0.45, 'think': 0.6}, 10)
        x.head(self.wf(0, 1), (8, 6, 0), 12)
        # L1 crouch to look
        f = self.lf(1)
        x.crouch(self.le(0, 0.15), 0.4, 15, 'io')
        x.pose(self.le(0, 0.15), P.merge(P.IDLE, P.CROUCH_ARMS), 15)
        x.expr(self.le(0, 0.3), {'sad': 0.55}, 10)
        x.head(self.le(0, 0.2), (0, 0, 0), 12)
        x.head(self.wf(1, 6), (-4, -10, 0), 14)     # 上面的字… head tilt
        x.expr(self.wf(1, 9), {'sad': 0.75, 'think': 0.3}, 10)
        # L2 point at the label
        f = self.lf(2)
        x.pose(f - 6, P.merge(P.IDLE, P.CROUCH_ARMS, P.R(upperArm=(0, 30, -60), lowerArm=(0, 0, -15), hand=(10, 0, 0)), P.hand('R', P.POINT)), 9, 'back')
        x.expr(f - 4, {'think': 0.5, 'relaxed': 0.2}, 8)
        x.head(self.wf(2, 3), (0, 8, 0), 10)
        # L3 not my name -> shrug -> pick it up
        f = self.lf(3)
        x.pose(f - 4, P.merge(P.IDLE, P.CROUCH_ARMS), 8)
        x.gaze(f + 2, 'cam', 8)
        x.expr(f, {'happy': 0.35, 'think': 0.2}, 8)
        for k, yaw in enumerate((14, -14, 10, 0)):  # little head shake 我又不姓周
            x.head(self.wf(3, 1) + k * 4, (4, 0, yaw), 4)
        x.pose(self.wf(3, 5, -0.1), P.merge(P.CROUCH_ARMS, P.sym(upperArm=(0, 64, -20), lowerArm=(0, 30, -80), hand=(-50, 0, 20), shoulder=(0, -14, 0)), P.hand('L', P.OPEN), P.hand('R', P.OPEN)), 7, 'back')
        x.expr(self.wf(3, 5), {'happy': 0.5}, 8)
        x.head(self.wf(3, 5), (0, -7, 0), 8)
        grab = self.wf(3, 11)
        x.gaze(grab - 6, 'parcel18', 6)
        x.pose(grab - 6, P.merge(P.IDLE, {'spine': (22, 0, 0), 'chest': (8, 0, 0)}, P.sym(upperArm=(0, 58, -52), lowerArm=(0, -10, -30), hand=(-70, 0, -10)), P.hand('L', P.GRIP), P.hand('R', P.GRIP)), 8)
        x.head(grab - 6, (-6, 0, 0), 8)
        rise = self.wf(3, 14)
        x.crouch(rise, 0.0, 16, 'io')
        x.pose(rise, P.CARRY, 16)
        x.gaze(rise + 6, 'cam', 10)
        x.expr(rise, {'happy': 0.75}, 10)
        x.head(rise + 8, (0, 0, 0), 10)
        x.root(self.le(3, 0.6), (o18 + 0.02, 0.9), -35, 14)
        x.gaze(self.le(3, 0.5), None, 10)
        self.attach(S18['parcel'], [(0, 'world', None), (grab + 2, 'hands', 'xiaoyu'), ], blend=5)

        # ============ hall8: door 802 ============
        f0 = sc['hall8']['f0']
        XP = (o8 + 0.05, 0.25)
        ZP = (o8 + 1.08, 0.74)
        yawXZ = yaw_to(XP, ZP)
        x.place(f0, XP, yawXZ - 8)
        x.pose(f0, P.CARRY, 1)
        x.crouch(f0, 0.0, 1)
        x.expr(f0, {'happy': 0.35}, 1)
        x.gaze(f0, 'door802', 1)
        x.head(f0, (0, 0, 0), 1)
        z.place(f0, (o8 + 1.15, 1.6), 0)
        z.gaze(f0, None, 1)
        d802 = S8['door802']
        dopen = f0 + 34
        lib.bake_curve(d802, 'rotation_euler', 2, [0, dopen, dopen + 14, dopen + 20], [0, 0, math.radians(-95), math.radians(-90)], 'BEZIER')
        self.walk(z, dopen + 6, 20, (o8 + 1.15, 1.6), ZP, 0, steps=2)
        z.root(dopen + 26, ZP, yaw_to(ZP, XP), 12)
        z.gaze(dopen + 20, 'xiaoyu', 8)
        z.expr(dopen + 22, {'surprised': 0.3}, 8)
        x.gaze(dopen + 16, 'zhou', 8)
        x.root(dopen + 10, XP, yawXZ, 12)
        x.expr(dopen + 18, {'happy': 0.65}, 8)
        x.lean(dopen + 20, 10, 8)        # small polite bow
        x.lean(dopen + 34, 0, 10)
        # L4 您好，请问您姓周吗？
        f = self.lf(4)
        x.head(self.wf(4, 1), (4, -10, 0), 12)
        x.expr(self.wf(4, 1), {'happy': 0.5, 'think': 0.2}, 8)
        z.expr(f + 10, {'relaxed': 0.2}, 10)
        # L5 Zhou: 对，我姓周。你是……？
        f = self.lf(5)
        z.head(f - 2, (12, 0, 0), 4, 'out')
        z.head(f + 4, (0, 0, 0), 8)
        z.pose(self.wf(5, 1), P.merge(P.UNCLE, P.R(upperArm=(0, 62, -30), lowerArm=(0, 0, -95), hand=(-30, 0, 30))), 10)  # hand to chest
        z.expr(self.wf(5, 1), {'relaxed': 0.4}, 8)
        z.pose(self.wf(5, 4, -0.1), P.merge(P.UNCLE, P.R(upperArm=(0, 60, -40), lowerArm=(0, 30, -50), hand=(-70, 0, 0)), P.hand('R', P.OPEN)), 10)
        z.expr(self.wf(5, 4), {'surprised': 0.35, 'think': 0.4}, 8)
        z.head(self.wf(5, 4), (-2, 8, 0), 10)
        x.expr(f + 6, {'happy': 0.45}, 8)
        # L6 Xiaoyu explains, lifts the box a little
        f = self.lf(6)
        z.pose(f, P.UNCLE, 12)
        z.head(f, (0, 0, 0), 10)
        z.expr(f, {'relaxed': 0.15}, 10)
        x.head(self.wf(6, 2), (6, 0, 0), 6)
        x.head(self.wf(6, 4), (0, 0, 0), 8)
        x.pose(self.wf(6, 5, -0.1), P.merge(P.CARRY, P.sym(upperArm=(0, 50, -50), lowerArm=(0, -15, -70))), 8, 'back')
        x.gaze(self.wf(6, 5), 'parcel8', 6)
        x.gaze(self.wf(6, 9), 'zhou', 8)
        x.pose(self.wf(6, 9), P.CARRY, 10)
        x.expr(self.wf(6, 12), {'relaxed': 0.65}, 10)
        x.head(self.wf(6, 12), (2, -8, 0), 12)
        z.head(self.wf(6, 4), (7, 0, 0), 6); z.head(self.wf(6, 4, 0.3), (0, 0, 0), 8)
        z.gaze(self.wf(6, 5), 'parcel8', 8); z.gaze(self.wf(6, 9), 'xiaoyu', 8)
        # L7 Zhou: 我的？奇怪…
        f = self.lf(7)
        z.pose(f - 4, P.merge(P.UNCLE, P.R(upperArm=(0, 62, -30), lowerArm=(0, 0, -105), hand=(-20, 0, 30))), 8, 'back')
        z.expr(f - 2, {'surprised': 0.5}, 6)
        z.head(f, (-4, 0, 6), 6)
        z.pose(self.wf(7, 2, -0.15), P.merge(P.UNCLE, P.L(upperArm=(0, 66, -30), lowerArm=(0, 20, -70), hand=(-70, 0, 20)), P.hand('L', P.OPEN)), 10)
        z.expr(self.wf(7, 2), {'think': 0.8, 'sad': 0.2}, 8)
        z.head(self.wf(7, 2), (4, -10, 0), 10)
        z.gaze(self.wf(7, 3), 'down', 8)
        z.pose(self.wf(7, 5, -0.1), P.merge(P.UNCLE, P.sym(upperArm=(0, 62, -26), lowerArm=(0, 26, -70), hand=(-60, 0, 20), shoulder=(0, -10, 0)), P.hand('L', P.OPEN), P.hand('R', P.OPEN)), 9, 'back')
        z.gaze(self.wf(7, 6), 'xiaoyu', 8)
        z.head(self.wf(7, 6), (0, 0, -6), 10)
        z.expr(self.wf(7, 6), {'think': 0.5, 'surprised': 0.3}, 8)
        x.expr(f + 10, {'think': 0.3, 'happy': 0.3}, 10)
        # L8 Xiaoyu sets the box on the cabinet and points to the label
        f = self.lf(8)
        CAB = (o8 + 0.33, SETS.W - 0.18)
        XP2 = (o8 + 0.27, 0.5)
        z.pose(f, P.UNCLE, 12)
        z.expr(f, {'relaxed': 0.1}, 10)
        x.root(f - 6, XP2, yaw_to(XP2, CAB) - 10, 14)
        x.gaze(f - 6, 'cabinet', 8)
        place = self.wf(8, 3)
        x.pose(f - 6, P.PLACE_BOX, place - f + 6 - 4)
        x.lean(place - 8, 8, 8); x.lean(place + 6, 0, 10)
        x.pose(place + 4, P.IDLE, 12)
        XP3 = (o8 + 0.08, 0.3)
        self.walk(x, place + 10, 16, XP2, XP3, yaw_to(XP3, ZP) - 15, steps=2)
        x.gaze(place + 6, 'parcel8', 8)
        x.pose(self.wf(8, 6, -0.15), P.merge(P.IDLE, P.R(upperArm=(0, 50, -55), lowerArm=(0, 10, -30), hand=(-60, 0, 10)), P.hand('R', P.OPEN)), 10, 'back')
        x.gaze(self.wf(8, 6), 'zhou', 8)
        x.expr(self.wf(8, 6), {'happy': 0.6}, 8)
        x.head(self.wf(8, 6), (0, -8, 0), 10)
        z.gaze(place - 4, 'parcel8', 8)
        z.gaze(self.wf(8, 6), 'xiaoyu', 8)
        self.attach(S8['parcel'], [(0, 'hands', 'xiaoyu'), (place, 'world', None)], blend=6, world_mat=self._mat(CAB[0], CAB[1], 0.89, 0))
        # L9 Zhou opens it: 好吧……哎？里面是饺子，还有一张纸条
        f = self.lf(9)
        ZP2 = (o8 + 0.86, 0.74)
        x.pose(f - 10, P.CLASP, 12)
        z.head(f, (8, 0, 0), 6); z.head(f + 6, (0, 0, 0), 8)
        self.walk(z, f + 2, 18, ZP, ZP2, -90, steps=2)
        z.root(f + 21, ZP2, yaw_to(ZP2, CAB), 8)
        z.gaze(f + 4, 'parcel8', 8)
        opn = self.wf(9, 2, -0.35)
        z.pose(opn - 8, P.OPEN_BOX, 8)
        z.lean(opn - 8, 6, 8)
        for side, hinge in ((-1, S8['parcel_hinge-1']), (1, S8['parcel_hinge1'])):
            lib.bake_curve(hinge, 'rotation_euler', 0, [0, opn + (0 if side < 0 else 3), opn + (8 if side < 0 else 11), opn + (12 if side < 0 else 15)],
                           [0, 0, math.radians(-125 * side), math.radians(-115 * side)], 'BEZIER')
        z.pose(opn + 6, P.merge(P.OPEN_BOX, P.sym(upperArm=(0, 62, -30), lowerArm=(0, 0, -60), hand=(0, 0, 0))), 6, 'back')
        z.expr(self.wf(9, 2), {'surprised': 0.95}, 4, 'snap')
        z.head(self.wf(9, 2), (-6, 0, 0), 4, 'back')
        z.expr(self.wf(9, 5), {'surprised': 0.4, 'happy': 0.5}, 10)
        pick = self.wf(9, 6)
        z.pose(pick - 8, P.merge(P.OPEN_BOX, P.R(upperArm=(0, 52, -55), lowerArm=(0, 0, -30), hand=(30, 0, 0)), P.hand('R', P.PINCH)), 8)
        z.pose(pick + 4, P.READ, 14)
        z.lean(pick + 4, 0, 10)
        z.gaze(pick + 4, 'note', 8)
        x.gaze(f + 4, 'parcel8', 10)
        x.expr(self.wf(9, 2), {'surprised': 0.5}, 6)
        x.expr(self.wf(9, 5), {'happy': 0.4, 'surprised': 0.3}, 10)
        # L10 reads the note; looks up: 小雨是谁？
        f = self.lf(10)
        z.expr(f - 4, {'relaxed': 0.4, 'think': 0.2}, 10)
        z.head(f, (6, 0, 0), 30, 'linear')
        z.head(self.wf(10, 8), (10, 0, 0), 20)
        who = self.wf(10, 9, -0.25)
        z.gaze(who, 'xiaoyu', 6)
        z.pose(who, P.merge(P.UNCLE, P.R(upperArm=(0, 62, -32), lowerArm=(0, -10, -80), hand=(-70, 0, -15)), P.hand('R', P.PINCH)), 10)
        z.head(who, (-2, 10, 0), 8)
        z.expr(who, {'surprised': 0.55, 'think': 0.5}, 6)
        x.gaze(f, 'note', 10)
        x.gaze(who - 2, 'zhou', 6)
        x.expr(self.wf(10, 1), {'surprised': 0.35, 'sad': 0.2}, 12)
        x.expr(self.wf(10, 8), {'surprised': 0.7}, 8)
        self.attach(S8['note'], [(0, 'world', None), (pick, 'hands', 'zhou'), (who + 4, 'rhand', 'zhou')], blend=5,
                    world_fn=lambda: S8['parcel'].matrix_world @ Matrix.Translation((0.02, -0.01, 0.135)) @ Euler((0, 0, math.radians(12))).to_matrix().to_4x4())
        # L11 小雨就是我啊！ jump
        f = self.lf(11)
        x.jump(f + 4, 0.1, 0.06)
        x.pose(f + 2, P.CHEER, 7, 'back')
        x.expr(f, {'happy': 1.0}, 4, 'snap')
        x.head(f + 2, (-6, 0, 0), 6)
        x.pose(self.wf(11, 5, -0.1), P.merge(P.IDLE, P.R(upperArm=(0, 60, -32), lowerArm=(0, 0, -105), hand=(-30, 0, 30)), P.hand('R', P.OPEN)), 10)  # hand to chest
        x.head(self.wf(11, 5), (4, -8, 0), 10)
        x.expr(self.wf(11, 5), {'happy': 0.8}, 8)
        z.expr(f + 4, {'surprised': 0.7}, 6)
        z.head(f + 4, (-4, 0, 0), 8)
        # L12 哈哈 原来周是寄件人
        f = self.lf(12)
        z.laugh(f, self.wf(12, 1), 3.0, 6)
        z.pose(f - 2, P.merge(P.LAUGH, P.R(upperArm=(0, 62, -32), lowerArm=(0, -10, -80), hand=(-70, 0, -15)), P.hand('R', P.PINCH)), 8, 'back')
        z.expr(f - 2, {'laugh': 1.0}, 4)
        z.expr(self.wf(12, 1), {'happy': 0.9}, 8)
        z.pose(self.wf(12, 2, -0.1), P.merge(P.UNCLE, P.R(upperArm=(0, 52, -45), lowerArm=(0, -10, -70), hand=(-70, 0, -15)), P.hand('R', P.PINCH),
                                             P.L(upperArm=(0, 60, -36), lowerArm=(0, 0, -80), hand=(0, 0, 0)), P.hand('L', P.POINT)), 10)
        z.gaze(self.wf(12, 2), 'note', 6)
        z.gaze(self.wf(12, 5), 'xiaoyu', 6)
        z.head(self.wf(12, 5), (0, 8, 0), 10)
        x.expr(f + 6, {'happy': 0.6, 'embarrassed': 0.3}, 8)
        # L13 那802呢？啊，前面的一被雨水冲掉了 (facepalm)
        f = self.lf(13)
        x.pose(f - 4, P.merge(P.IDLE, P.R(upperArm=(0, 58, -34), lowerArm=(0, -10, -128), hand=(10, 0, -20)), P.hand('R', P.POINT)), 9)  # finger to chin
        x.head(f, (2, 10, 0), 10)
        x.expr(f, {'think': 0.7}, 8)
        aha = self.wf(13, 3)
        x.expr(aha - 2, {'surprised': 0.9}, 3, 'snap')
        x.head(aha - 2, (-8, 0, 0), 4, 'back')
        x.pose(aha - 3, P.SURPRISED, 5, 'back')
        x.pose(self.wf(13, 7, -0.2), P.FACEPALM, 9, 'back')
        x.expr(self.wf(13, 7), {'embarrassed': 1.0}, 8)
        x.head(self.wf(13, 7), (4, 10, 0), 8)
        z.expr(f + 8, {'relaxed': 0.4}, 8)
        z.pose(f, P.merge(P.UNCLE, P.R(upperArm=(0, 66, -20), lowerArm=(0, -10, -60), hand=(-70, 0, -15)), P.hand('R', P.PINCH)), 12)
        # L14 没关系…多认识了一个邻居
        f = self.lf(14)
        x.pose(f + 8, P.CLASP, 14)
        x.expr(f + 6, {'embarrassed': 0.5, 'happy': 0.3}, 10)
        z.pose(f - 4, P.merge(P.UNCLE, P.L(upperArm=(0, 50, -45), lowerArm=(0, 0, -70), hand=(-80, 0, 0)), P.hand('L', P.OPEN)), 8)  # no-problem wave
        for k in range(3):
            z.pose(f + 4 + k * 5, P.merge(P.UNCLE, P.L(upperArm=(0, 50, -45), lowerArm=(0, 12 * (1 if k % 2 == 0 else -1), -70), hand=(-80, 0, 0)), P.hand('L', P.OPEN)), 5)
        z.expr(f, {'relaxed': 0.85}, 8)
        z.head(f, (6, -6, 0), 10)
        z.pose(self.wf(14, 6, -0.15), P.merge(P.UNCLE, P.L(upperArm=(0, 56, -45), lowerArm=(0, 25, -45), hand=(-80, 0, 10)), P.hand('L', P.OPEN)), 10)
        z.expr(self.wf(14, 6), {'happy': 0.8}, 8)
        z.head(self.wf(14, 6), (0, 6, 0), 12)
        z.head(self.wf(14, 11), (8, 0, 0), 6); z.head(self.wf(14, 11, 0.35), (0, 0, 0), 8)
        # L15 周叔叔，…来我家一起吃吧！
        f = self.lf(15)
        x.pose(f - 3, P.HANDS_TOGETHER, 8, 'back')
        x.expr(f, {'happy': 0.85}, 6)
        x.head(f, (0, -6, 0), 8)
        x.pose(self.wf(15, 7, -0.1), P.INVITE, 10, 'back')
        x.lean(self.wf(15, 7), 8, 8); x.lean(self.wf(15, 11), 0, 12)
        x.head(self.wf(15, 11), (-4, 8, 0), 10)
        z.pose(f, P.merge(P.UNCLE, P.R(upperArm=(0, 66, -20), lowerArm=(0, -10, -60), hand=(-70, 0, -15)), P.hand('R', P.PINCH)), 12)
        z.expr(f + 4, {'surprised': 0.3, 'happy': 0.4}, 10)
        # L16 好啊，那我带点儿水果上去
        f = self.lf(16)
        z.head(f - 2, (14, 0, 0), 4, 'out'); z.head(f + 4, (0, 0, 0), 8)
        z.expr(f - 2, {'happy': 0.95}, 5)
        z.laugh(f, f + 14, 2.0, 6)
        z.pose(self.wf(16, 2, -0.1), P.merge(P.UNCLE, P.L(upperArm=(0, 20, -40), lowerArm=(0, 0, -100), hand=(0, 0, 0)), P.hand('L', P.POINT)), 10, 'back')  # points up
        z.gaze(self.wf(16, 2), 'up', 6)
        z.gaze(self.wf(16, 5), 'xiaoyu', 8)
        x.jump(self.wf(16, 1), 0.08, 0.05)
        x.pose(self.wf(16, 1), P.CHEER, 7, 'back')
        x.expr(self.wf(16, 1), {'happy': 1.0}, 4)
        x.pose(self.le(16, 0.2), P.WAVE, 10, 'back')
        for k in range(4):
            x.pose(self.le(16, 0.6) + k * 5, P.merge(P.WAVE, P.R(upperArm=(0, -40, -20), lowerArm=(0, 0, -60 + (20 if k % 2 == 0 else -10)))), 5)
        z.pose(self.le(16, 0.3), P.merge(P.UNCLE, P.R(upperArm=(0, 66, -20), lowerArm=(0, -10, -60), hand=(-70, 0, -15)), P.hand('R', P.PINCH)), 12)

        # ============ home: dinner ============
        f0 = sc['home']['f0']
        XS = (oh - 0.8, 0.0)
        ZS = (oh + 0.8, 0.0)
        for a, pos, yaw, rig in ((x, XS, 90, self.X), (z, ZS, -90, self.Z)):
            a.place(f0, pos, yaw)
            a.crouch(f0, 0.0, 1)
            a.lean(f0, 0, 1)
            a.liftk.set(f0, 0.56 - rig.hip_height)
        x.pose(f0, P.SIT, 1); z.pose(f0, P.SIT, 1)
        self.sit_from = f0
        x.expr(f0, {'happy': 0.6}, 1); z.expr(f0, {'happy': 0.7}, 1)
        x.gaze(f0, 'zhou', 1); z.gaze(f0, 'dumplings', 1); z.expr(f0 + 10, {'laugh': 0.8}, 8); x.expr(f0 + 16, {'laugh': 0.7}, 8)
        x.head(f0, (0, 0, 0), 1); z.head(f0, (0, 0, 0), 1)
        z.gaze(f0 + 4, 'xiaoyu', 8)
        z.laugh(f0 + 20, f0 + 44, 1.6, 5)
        x.laugh(f0 + 26, f0 + 46, 1.4, 6)
        x.head(f0 + 30, (4, -8, 0), 14)
        # L17 你妈妈包的饺子真好吃！
        f = self.lf(17)
        z.expr(f - 2, {'happy': 1.0}, 6)
        z.head(self.wf(17, 5), (10, 0, 0), 4, 'out'); z.head(self.wf(17, 5, 0.25), (-4, 0, 0), 8)
        z.laugh(self.wf(17, 5), self.le(17, 0.6), 2.2, 6)
        z.pose(self.wf(17, 5, -0.1), P.merge(P.SIT, P.R(upperArm=(0, 50, -40), lowerArm=(0, 20, -95), hand=(-20, 0, 0)), P.hand('R', P.FIST)), 8, 'back')  # thumbs-up-ish
        x.expr(f + 8, {'happy': 0.9}, 8)
        x.head(f + 8, (6, 0, 0), 6); x.head(f + 16, (0, -6, 0), 10)
        # L18 我明天给她打电话…只是先送到了八楼！
        f = self.lf(18)
        x.pose(self.wf(18, 2, -0.2), P.merge(P.SIT, P.R(upperArm=(0, 25, -40), lowerArm=(0, 0, -150), hand=(0, 0, -20)), P.hand('R', P.OPEN)), 9, 'back')  # phone gesture
        x.head(self.wf(18, 2), (0, 12, 0), 10)
        x.expr(f, {'happy': 0.8}, 6)
        x.pose(self.wf(18, 5, -0.1), P.merge(P.SIT, P.sym(upperArm=(0, 56, -40), lowerArm=(0, 20, -70), hand=(-70, 0, 10))), 10)
        x.head(self.wf(18, 5), (0, -4, 0), 10)
        x.expr(self.wf(18, 11), {'laugh': 1.0}, 6)
        x.laugh(self.wf(18, 11), self.le(18, 2.5), 2.6, 6)
        x.pose(self.wf(18, 11, -0.1), P.merge(P.SIT, P.sym(upperArm=(0, 58, -44), lowerArm=(0, 0, -100), hand=(-40, 0, 20))), 10)
        z.pose(f + 6, P.SIT, 12)
        z.expr(f + 6, {'happy': 0.7}, 8)
        z.expr(self.wf(18, 12), {'laugh': 1.0}, 6)
        z.laugh(self.wf(18, 12), self.le(18, 2.8), 3.0, 5.5)
        z.head(self.wf(18, 12), (-8, 0, 0), 10)

        # ============ shots ============
        sh = self.shots
        sh += [(0, 'open18'), (self.lf(0, -0.35), 'xiaoyu18'), (self.lf(1, -0.85), 'lowBox'), (self.lf(2, -0.3), 'insertLabel'),
               (self.lf(3, -0.3), 'mcuXiaoyu18'), (self.wf(3, 14, 0.1), 'carry18'),
               (sc['hall8']['f0'], 'establish8'), (self.lf(5, -0.3), 'otsZhou'), (self.lf(6, -0.3), 'otsXiaoyu'), (self.lf(7, -0.3), 'cuZhou'),
               (self.lf(8, -0.35), 'twoSide'), (self.lf(9, -0.4), 'boxOpen'), (self.wf(9, 3, -0.2), 'insertBox'), (self.wf(9, 6, -0.3), 'boxOpen2'),
               (self.lf(10, -0.3), 'insertNote'), (self.wf(10, 9, -0.45), 'cuZhouNote'), (self.lf(11, -0.25), 'mcuXiaoyu8'),
               (self.lf(12, -0.25), 'cuZhou'), (self.lf(13, -0.3), 'otsXiaoyu'), (self.lf(14, -0.3), 'twoWide8'),
               (self.lf(15, -0.3), 'otsXiaoyu2'), (self.lf(16, -0.25), 'cuZhou'), (self.le(16, 0.15), 'twoWide8b'),
               (sc['home']['f0'], 'homeOpen'), (self.lf(17, -0.3), 'homeZhou'), (self.lf(18, -0.3), 'homeXiaoyu'),
               (self.wf(18, 11, -0.2), 'homeEnding')]
        sh.sort()

    def walk(self, a, f, dur, p0, p1, yaw, steps=2):
        """Walk with planted feet (anim.Actor.walk solves the legs); turn to the walking direction first,
        arms swing opposite to the stepping foot."""
        wy = yaw_to(p0, p1)                       # walk straight along the path (no sideways sliding)
        a.root(f - 6, p0, wy, 6, 'io')
        a.walk(f, dur, p0, p1, wy, steps)
        a.root(f + dur, p1, yaw, 8, 'io')
        n = steps + 1
        seg = dur / n
        for k in range(n):
            s_ = 1 if k % 2 == 0 else -1
            a.pose(f + k * seg, P.merge(a.base, P.L(upperArm=(0, 72, 12 * s_)), P.R(upperArm=(0, 72, -12 * s_)), {'spine': (3, 0, -3 * s_)}), max(3, int(seg * 0.8)))
        a.pose(f + dur - 2, a.base, 8)

    def _mat(self, x, y, z, yaw):
        return Matrix.Translation((x, y, z)) @ Euler((0, 0, math.radians(yaw))).to_matrix().to_4x4()

    def attach(self, obj, schedule, blend=5, world_mat=None, world_fn=None):
        """schedule: [(frame, mode, who)] with mode 'world' | 'hands' | 'rhand'."""
        self.props.append({'obj': obj, 'sched': schedule, 'blend': blend, 'world': world_mat or obj.matrix_world.copy(), 'world_fn': world_fn, 'prev': None})

    # ---------------------------------------------------------------- per-frame props
    def bone_world(self, rig, human):
        pb = rig.pb[R.HUMAN[human]]
        return rig.arm.matrix_world @ pb.matrix

    def prop_target(self, p, mode, who, f):
        if mode == 'world':
            return p['world_fn']() if p['world_fn'] else p['world']
        rg = self.X if who == 'xiaoyu' else self.Z
        yaw = rg.arm.rotation_euler.z
        if mode == 'hands':
            lh = self.bone_world(rg, 'leftHand').translation
            rh = self.bone_world(rg, 'rightHand').translation
            lm = self.bone_world(rg, 'leftMiddle1').translation
            rm = self.bone_world(rg, 'rightMiddle1').translation
            mid = (lh + rh + lm + rm) / 4
            name = p['obj'].name
            if 'parcel' in name:
                # box bottom-centre sits ~0.12 below the palms' midpoint
                return Matrix.Translation(mid + Vector((0, 0, -0.13))) @ Euler((0, 0, yaw)).to_matrix().to_4x4()
            # note: held up toward the face, tilted ~65 degrees
            fwd = Vector((math.sin(yaw), -math.cos(yaw), 0))
            return Matrix.Translation(mid + fwd * 0.05 + Vector((0, 0, 0.075))) @ Euler((math.radians(65), 0, math.radians(180) + yaw), 'XYZ').to_matrix().to_4x4()
        if mode == 'rhand':
            hm = self.bone_world(rg, 'rightMiddle1')
            m = self.bone_world(rg, 'rightHand')
            pos = (hm.translation + m.translation) / 2
            return Matrix.Translation(pos + Vector((0, 0, -0.02))) @ Euler((math.radians(80), 0, math.radians(180) + yaw), 'XYZ').to_matrix().to_4x4()

    def update_props(self, f):
        for p in self.props:
            sched = p['sched']
            k = 0
            for i, (fs, mode, who) in enumerate(sched):
                if f >= fs:
                    k = i
            fs, mode, who = sched[k]
            tgt = self.prop_target(p, mode, who, f)
            t = (f - fs) / max(1, p['blend'])
            if k > 0 and t < 1:
                pf, pm, pw = sched[k - 1]
                src = self.prop_target(p, pm, pw, f)
                e = A.ease('io', t)
                loc = src.translation.lerp(tgt.translation, e)
                rot = src.to_quaternion().slerp(tgt.to_quaternion(), e)
                tgt = Matrix.Translation(loc) @ rot.to_matrix().to_4x4()
            p['obj'].matrix_world = tgt

    # ---------------------------------------------------------------- gaze
    def target_point(self, name, a, f):
        if name is None or name == 'ahead':
            return None
        if isinstance(name, (tuple, list, Vector)):
            return Vector(name)
        if name == 'xiaoyu':
            return self.headpos['xiaoyu']
        if name == 'zhou':
            return self.headpos['zhou']
        if name == 'cam':
            return self.cam.matrix_world.translation.copy()
        if name == 'parcel18':
            return self.sets['hall18'].props['parcel'].matrix_world.translation + Vector((0, 0, 0.25))
        if name == 'parcel8':
            return self.sets['hall8'].props['parcel'].matrix_world.translation + Vector((0, 0, 0.2))
        if name == 'note':
            return self.sets['hall8'].props['note'].matrix_world.translation.copy()
        if name == 'door802':
            return Vector((self.ox('hall8') + 1.2, SETS.W, 1.5))
        if name == 'cabinet':
            return Vector((self.ox('hall8') + 0.33, SETS.W - 0.18, 0.95))
        if name == 'dumplings':
            return Vector((self.ox('home'), 0.02, 0.8))
        rg = a.rig
        h = self.headpos[a.name]
        yaw = rg.arm.rotation_euler.z
        fwd = Vector((math.sin(yaw), -math.cos(yaw), 0))
        if name == 'down':
            return h + fwd * 1.0 + Vector((0, 0, -0.35))
        if name == 'up':
            return h + fwd * 1.0 + Vector((0, 0, 0.3))
        return None

    def gaze_angles(self, a, tgt, f):
        p = self.target_point(tgt, a, f)
        if p is None:
            return 0.0, 0.0
        rg = a.rig
        h = self.headpos[a.name]
        d = p - h
        yaw = rg.arm.rotation_euler.z
        # into the character's root frame (forward = -Y)
        c, s = math.cos(-yaw), math.sin(-yaw)
        lx, ly = d.x * c - d.y * s, d.x * s + d.y * c
        ang_yaw = math.degrees(math.atan2(lx, -ly))   # + = to the character's left
        horiz = math.hypot(lx, ly)
        pitch = math.degrees(math.atan2(-d.z, max(1e-3, horiz)))  # + = look down
        return max(-75, min(75, ang_yaw)), max(-30, min(26, pitch))

    def gaze_at(self, a, f):
        prev, cur, t = a.gaze_target(f)
        y1, p1 = self.gaze_angles(a, cur, f)
        if t < 1:
            y0, p0 = self.gaze_angles(a, prev, f)
            return y0 + (y1 - y0) * t, p0 + (p1 - p0) * t
        return y1, p1

    def apply_gaze(self, a, q, f):
        """Eyes lead (they reach a new target first), the head follows ~3 frames later; the eyes then re-centre."""
        yw, pt = self.gaze_at(a, f - 3)          # head
        ye, pe = self.gaze_at(a, f + 1)          # eyes' target
        rg = a.rig
        for h, share in (('neck', 0.35), ('head', 0.55)):
            if h in q:
                qa = rg.local_quat(h, (pt * share, 0, yw * share))
                q[h] = qa @ q[h]
        ey = max(-22, min(22, (ye - yw * 0.9) * 0.9 + yw * 0.1))
        ep = max(-12, min(14, (pe - pt * 0.9) * 0.7 + pt * 0.08))
        for e in ('leftEye', 'rightEye'):
            if e in rg.rest:
                q[e] = rg.local_quat(e, (ep, 0, ey))
        return q

    # ---------------------------------------------------------------- hair follow-through
    def hair_setup(self):
        self.hair = {}
        for r in (self.X, self.Z):
            bones = []
            for b in r.arm.data.bones:
                if b.parent and b.parent.name == R.HUMAN['head'] and ('Hair' in b.name) and not (r is self.Z and b.head_local.y < -0.05):
                    bones.append((b.name, 1.0))
                    for c in b.children:
                        bones.append((c.name, 0.6))
            for n, _ in bones:
                r.pb[n].rotation_mode = 'QUATERNION'
            self.hair[r.name] = {'bones': bones, 'rest': {n: r.arm.data.bones[n].matrix_local.to_quaternion() for n, _ in bones},
                                 'x': [0.0, 0.0], 'v': [0.0, 0.0], 'prev': None}

    def update_hair(self, r):
        H = self.hair[r.name]
        M = r.arm.matrix_world @ r.pb[R.HUMAN['head']].matrix
        pos = M.translation.copy()
        fwd = (M.to_quaternion() @ Vector((0, -1, 0)))
        if H['prev'] is None:
            H['prev'] = (pos, fwd)
        ppos, pfwd = H['prev']
        H['prev'] = (pos, fwd)
        if (pos - ppos).length > 0.5:      # cut / teleport: reset
            H['x'], H['v'] = [0.0, 0.0], [0.0, 0.0]
            return
        q = M.to_quaternion()
        right = q @ Vector((1, 0, 0))
        up = q @ Vector((0, 0, 1))
        dpos = (pos - ppos) * FPS                       # m/s
        dturn = (fwd - pfwd) * FPS                      # 1/s
        # hair lags behind motion: forward/back swing (about X) and side swing (about Y)
        tgt = [max(-14, min(14, -dpos.dot(fwd * -1) * 6 + dpos.z * 9 - dturn.dot(up) * 3)),
               max(-14, min(14, dturn.dot(right) * 9 + dpos.dot(right) * 6))]
        k, c, dt = 160.0, 11.0, 1.0 / FPS
        for i in range(2):
            acc = -k * (H['x'][i] - tgt[i]) - c * H['v'][i]
            H['v'][i] += acc * dt
            H['x'][i] += H['v'][i] * dt
        for n, w in H['bones']:
            rq = H['rest'][n]
            Q = Euler((math.radians(H['x'][0] * w), math.radians(H['x'][1] * w), 0)).to_quaternion()
            r.pb[n].rotation_quaternion = rq.inverted() @ Q @ rq

    # ---------------------------------------------------------------- camera + character lights
    def camera_setup(self):
        cd = bpy.data.cameras.new('cam')
        cd.sensor_width = 36
        cd.clip_start = 0.05
        cd.clip_end = 40
        cd.dof.use_dof = True
        cd.dof.aperture_blades = 7
        self.cam = bpy.data.objects.new('cam', cd)
        self.scene.collection.objects.link(self.cam)
        self.scene.camera = self.cam
        # character-only lights (light linking): soft key near camera + rim from behind
        self.ckey = self._clight('charKey', 'AREA', 14, (1.0, 0.93, 0.85), 1.2)
        self.crim = self._clight('charRim', 'AREA', 90, (0.75, 0.85, 1.0), 0.6)
        self.cur_shot = None

    def _clight(self, name, kind, energy, color, size):
        L = bpy.data.lights.new(name, kind)
        L.energy = energy
        L.color = color
        L.size = size
        L.use_shadow = False
        o = bpy.data.objects.new(name, L)
        self.scene.collection.objects.link(o)
        return o

    def link_char_lights(self):
        for o in (self.ckey, self.crim):
            try:
                o.light_linking.receiver_collection = self.chars
            except Exception as ex:
                print('[light linking unavailable]', ex)

    def shot_at(self, f):
        cur = self.shots[0]
        for s in self.shots:
            if f >= s[0]:
                cur = s
        return cur

    def shot_def(self, name, f):
        """Shot setup computed at the shot's first frame from where the actors are."""
        X, Z = self.headpos['xiaoyu'].copy(), self.headpos['zhou'].copy()
        V = Vector
        o18, o8, oh = self.ox('hall18'), self.ox('hall8'), self.ox('home')

        def orbit(h, yaw_deg, ang, dist, dy):
            a = math.radians(yaw_deg + ang)
            return h + V((math.sin(a), -math.cos(a), 0)) * dist + V((0, 0, dy))

        def ots(a, b, back=0.75, side=0.32, dy=0.06, push=0.1):
            fwd = (b - a); fwd.z = 0; fwd.normalize()
            right = fwd.cross(V((0, 0, 1))).normalized()
            fr = a - fwd * back + right * side + V((0, 0, dy))
            return fr, fr + fwd * push
        xyaw = math.degrees(self.X.arm.rotation_euler.z)
        zyaw = math.degrees(self.Z.arm.rotation_euler.z)
        D = dict(fstop=2.8, lens=(35, 35), track=None, focus='xiaoyu', look_off=V((0, 0, 0)), hand=0.6)
        if name == 'open18':
            D.update(frm=V((o18 + 3.3, -0.62, 1.52)), to=V((o18 + 2.9, -0.55, 1.45)), look=V((o18 - 1.7, -0.9, 1.5)), look2=V((o18 + 0.0, 0.9, 1.15)),
                     pan=(10, 70), lens=(24, 26), fstop=4.0, focus=V((o18 + 0.0, 0.9, 1.2)))
        elif name == 'xiaoyu18':
            D.update(frm=V((o18 - 1.25, -0.35, 1.18)), to=V((o18 - 1.1, -0.25, 1.15)), look=None, track='xiaoyu', look_off=V((0.15, -0.15, -0.28)), lens=(32, 34), fstop=3.2)
        elif name == 'lowBox':
            D.update(frm=V((o18 + 0.85, -0.12, 0.72)), to=V((o18 + 0.75, -0.05, 0.74)), look=None, track='xiaoyu', look_off=V((0.0, -0.1, -0.16)), lens=(30, 31), fstop=2.4)
        elif name == 'insertLabel':
            p = self.sets['hall18'].props['parcel'].matrix_world.translation
            D.update(frm=p + V((0.02, -0.16, 0.86)), to=p + V((0.02, -0.13, 0.74)), look=p + V((0.0, -0.01, 0.28)), lens=(58, 62), fstop=2.2, focus=p + V((0, 0, 0.28)), hand=0.4)
        elif name == 'mcuXiaoyu18':
            D.update(frm=orbit(X, xyaw, -32, 1.25, -0.24), to=orbit(X, xyaw, -26, 1.12, -0.2), look=None, track='xiaoyu', look_off=V((0, 0, -0.06)), lens=(40, 42), fstop=2.2)
        elif name == 'carry18':
            D.update(frm=orbit(X, xyaw, -30, 1.9, -0.2), to=orbit(X, xyaw, -36, 1.75, -0.22), look=None, track='xiaoyu', look_off=V((0, 0, -0.3)), lens=(32, 33), fstop=2.8)
        elif name == 'establish8':
            D.update(frm=V((o8 + 3.1, -0.72, 1.55)), to=V((o8 + 2.75, -0.62, 1.5)), look=V((o8 + 0.6, 0.75, 1.15)), lens=(26, 28), fstop=4.0, focus=V((o8 + 0.6, 0.7, 1.3)))
        elif name == 'otsZhou':
            fr, to = ots(X, Z, back=0.7, side=0.42, dy=0.08)
            D.update(frm=fr, to=to, look=None, track='zhou', look_off=V((0, 0, -0.04)), lens=(50, 52), fstop=2.0, focus='zhou')
        elif name in ('otsXiaoyu', 'otsXiaoyu2'):
            fr, to = ots(Z, X, back=0.42, side=-0.48, dy=0.02)
            D.update(frm=fr, to=to, look=None, track='xiaoyu', look_off=V((0, 0, -0.06 if name == 'otsXiaoyu' else -0.12)), lens=(50, 52) if name == 'otsXiaoyu' else (40, 42), fstop=2.0)
        elif name == 'cuZhou':
            D.update(frm=orbit(Z, zyaw, 26, 1.0, -0.15), to=orbit(Z, zyaw, 22, 0.92, -0.15), look=None, track='zhou', look_off=V((0, 0, -0.04)), lens=(62, 64), fstop=1.8, focus='zhou')
        elif name == 'twoSide':
            D.update(frm=V((Z.x + 0.35, -0.55, 1.4)), to=V((Z.x + 0.25, -0.5, 1.38)), look=X.lerp(Z, 0.35) + V((0, 0.15, -0.28)), lens=(30, 31), fstop=3.2, focus='xiaoyu')
        elif name == 'boxOpen':
            p = self.sets['hall8'].props['parcel'].matrix_world.translation
            D.update(frm=V((p.x + 0.35, -0.12, 1.62)), to=V((p.x + 0.3, -0.05, 1.6)), look=p.lerp(Z, 0.45), lens=(32, 33), fstop=2.8, focus='zhou')
        elif name == 'boxOpen2':
            p = self.sets['hall8'].props['parcel'].matrix_world.translation
            D.update(frm=V((Z.x - 0.62, -0.5, 1.42)), to=V((Z.x - 0.55, -0.45, 1.4)), look=None, track='zhou', look_off=V((0, 0, -0.2)), lens=(36, 38), fstop=2.4, focus='zhou')
        elif name == 'insertBox':
            p = self.sets['hall8'].props['parcel'].matrix_world.translation
            D.update(frm=p + V((0.03, -0.14, 0.8)), to=p + V((0.02, -0.1, 0.68)), look=p + V((0, 0.02, 0.1)), lens=(36, 40), fstop=2.4, focus=p + V((0, 0, 0.12)), hand=0.4)
        elif name == 'insertNote':
            D.update(frm=None, to=None, look=None, track='note', lens=(50, 52), fstop=2.0, focus='note', hand=0.35)
        elif name == 'cuZhouNote':
            D.update(frm=orbit(Z, zyaw, 24, 1.0, -0.14), to=orbit(Z, zyaw, 20, 0.92, -0.13), look=None, track='zhou', look_off=V((0, 0, -0.08)), lens=(55, 56), fstop=2.0, focus='zhou')
        elif name == 'mcuXiaoyu8':
            D.update(frm=orbit(X, xyaw, -28, 1.6, -0.18), to=orbit(X, xyaw, -24, 1.5, -0.15), look=None, track='xiaoyu', look_off=V((0, 0, -0.16)), lens=(38, 40), fstop=2.4)
        elif name in ('twoWide8', 'twoWide8b'):
            m = (X + Z) / 2
            D.update(frm=V((m.x + 0.75, -0.95, 1.42)), to=V((m.x + 0.6, -0.9, 1.4)), look=m + V((-0.1, 0.1, -0.32)), lens=(27, 28), fstop=4.0, focus=m)
        elif name == 'homeOpen':
            D.update(frm=V((oh + 0.0, -1.95, 1.45)), to=V((oh + 0.0, -1.6, 1.38)), look=V((oh, 0.2, 1.0)), lens=(30, 32), fstop=4.0, focus=V((oh, 0, 1.0)))
        elif name == 'homeZhou':
            fr, to = ots(X, Z, back=0.45, side=0.42, dy=0.04)
            D.update(frm=fr, to=to, look=None, track='zhou', look_off=V((0, 0, -0.08)), lens=(45, 47), fstop=2.0, focus='zhou')
        elif name == 'homeXiaoyu':
            fr, to = ots(Z, X, back=0.45, side=-0.42, dy=0.02)
            D.update(frm=fr, to=to, look=None, track='xiaoyu', look_off=V((0, 0, -0.1)), lens=(42, 44), fstop=2.0)
        elif name == 'homeEnding':
            D.update(frm=V((oh + 0.0, -1.8, 1.3)), to=V((oh + 0.0, -2.3, 1.48)), look=V((oh, 0.1, 1.02)), look2=V((oh, 0.4, 1.28)), pan=(0, 110), lens=(28, 26), fstop=4.0, focus=V((oh, 0, 1.0)), dur=110)
        else:
            raise KeyError(name)
        D['name'] = name
        D['f0'] = f
        return D

    def update_camera(self, f):
        sf, name = self.shot_at(f)
        if self.cur_shot is None or self.cur_shot['f0'] != sf:
            self.cur_shot = self.shot_def(name, sf)
            self.cur_shot['look_s'] = None
            nxt = [s[0] for s in self.shots if s[0] > sf]
            self.cur_shot['f1'] = nxt[0] if nxt else self.nframes
        D = self.cur_shot
        dur = D.get('dur') or (D['f1'] - D['f0'])
        k = A.ease('io', (f - D['f0']) / max(1, dur))
        if D['name'] == 'insertNote':
            note = self.sets['hall8'].props['note'].matrix_world
            n = note.to_quaternion() @ Vector((0, 0, 1))
            up = note.to_quaternion() @ Vector((0, 1, 0))
            c = note.translation
            # over Zhou's shoulder (POV): the note faces him, so the camera sits between his eyes and the paper
            H = self.headpos['zhou']
            side = (c - H); side.z = 0; side = side.normalized().cross(Vector((0, 0, 1)))
            tp = H.lerp(c, 0.3 + 0.05 * k) + side * 0.05 + Vector((0, 0, 0.03))
            tl_ = c + up * 0.008
            if D['look_s'] is None:
                D['look_s'] = (tp.copy(), tl_.copy())
            D['look_s'] = (D['look_s'][0].lerp(tp, 0.12), D['look_s'][1].lerp(tl_, 0.12))
            pos, look_at = D['look_s']
        else:
            pos = D['frm'].lerp(D['to'], k)
            if D.get('track'):
                tgt = self.headpos[D['track']] + D['look_off']
                if D['look_s'] is None:
                    D['look_s'] = tgt.copy()
                D['look_s'] = D['look_s'].lerp(tgt, 0.18)
                look_at = D['look_s']
            elif D.get('look2') is not None:
                a, b = D['pan']
                kk = A.ease('io', (f - D['f0'] - a) / max(1, b - a))
                look_at = D['look'].lerp(D['look2'], kk)
            else:
                look_at = D['look']
        # handheld drift
        hand = D.get('hand', 0.6) * 0.006
        t = f / FPS
        pos = pos + Vector((A.noise1(t * 0.8, 1), A.noise1(t * 0.7, 4) * 0.5, A.noise1(t * 0.9, 7) * 0.7)) * hand
        look_at = look_at + Vector((A.noise1(t * 0.6, 2), 0, A.noise1(t * 0.65, 5))) * hand * 0.6
        self.cam.location = pos
        self.cam.rotation_euler = lib.look_at_rot(pos, look_at)
        self.cam.data.lens = D['lens'][0] + (D['lens'][1] - D['lens'][0]) * k
        fo = D['focus']
        fp = self.headpos[fo] if isinstance(fo, str) and fo in self.headpos else (self.sets['hall8'].props['note'].matrix_world.translation if fo == 'note' else fo)
        if fp is None:
            fp = look_at
        self.cam.data.dof.focus_distance = max(0.1, (fp - pos).length)
        self.cam.data.dof.aperture_fstop = D['fstop']
        # character lights relative to camera + focus subject
        subj = fp
        cf = (subj - pos).normalized()
        right = cf.cross(Vector((0, 0, 1))).normalized()
        kp = pos + right * -0.9 + Vector((0, 0, 0.7)) + cf * 0.3
        self.ckey.location = kp
        self.ckey.rotation_euler = lib.look_at_rot(kp, subj)
        rp = subj + cf * 1.1 + right * 0.55 + Vector((0, 0, 0.55))
        self.crim.location = rp
        self.crim.rotation_euler = lib.look_at_rot(rp, subj)
        scene_key = self.scene_at(f)
        if scene_key == 'home':
            self.crim.data.color = (1.0, 0.78, 0.55); self.crim.data.energy = 80
            self.ckey.data.color = (1.0, 0.88, 0.75); self.ckey.data.energy = 12
        else:
            self.crim.data.color = (0.7, 0.82, 1.0); self.crim.data.energy = 90
            self.ckey.data.color = (1.0, 0.94, 0.86); self.ckey.data.energy = 12

    def scene_at(self, f):
        for s in self.tl['scenes']:
            if s['f0'] <= f <= s['f1']:
                return s['key']
        return self.tl['scenes'][-1]['key']

    # ---------------------------------------------------------------- visibility + fades
    def visibility(self):
        total = self.nframes
        for s in self.tl['scenes']:
            st = self.sets[s['key']]
            objs = [o for o in st.coll.objects]
            lib.visible_in(objs, [(s['f0'], s['f1'])], total)

    def fade_setup(self):
        ng = self.scene.compositing_node_group
        N = ng.nodes
        out = [n for n in N if n.bl_idname == 'NodeGroupOutput'][0]
        src = out.inputs[0].links[0].from_socket
        try:
            mix = N.new('CompositorNodeMixRGB')
            mix.blend_type = 'MIX'
            a, b, fac = mix.inputs[1], mix.inputs[2], mix.inputs[0]
            res = mix.outputs[0]
        except RuntimeError:
            mix = N.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            a, b, fac = mix.inputs['A'], mix.inputs['B'], mix.inputs['Factor']
            res = mix.outputs['Result']
        mix.name = 'Fade'
        ng.links.new(src, a)
        b.default_value = (0, 0, 0, 1)
        ng.links.new(res, out.inputs[0])
        fd = round(self.tl['fade'] * FPS)
        pts = [(0, 1.0), (10, 0.0)]
        for s in self.tl['scenes'][1:]:
            pts += [(s['f0'] - fd, 0.0), (s['f0'] - 1, 1.0), (s['f0'], 1.0), (s['f0'] + fd, 0.0)]
        end = self.nframes
        pts += [(end - 40, 0.0), (end - 1, 1.0)]
        path = f'nodes["Fade"].inputs[{list(mix.inputs).index(fac)}].default_value'
        lib.bake_curve(ng, path, 0, [p[0] for p in pts], [p[1] for p in pts], 'LINEAR')

    # ---------------------------------------------------------------- per-frame evaluation
    def apply_actor(self, a, f):
        rg = a.rig
        a.sit = f >= getattr(self, 'sit_from', 10 ** 9)
        q = a.eval_pose(f)
        q = self.apply_gaze(a, q, f)
        for h, qq in q.items():
            rg.pb[R.HUMAN[h]].rotation_quaternion = qq
        loc, yaw = a.root_at(f)
        rg.arm.location = loc
        rg.arm.rotation_euler = (0, 0, math.radians(yaw))
        vals = a.face(f)
        kb = rg.face.data.shape_keys.key_blocks
        for k in kb:
            if k.value:
                k.value = 0.0
        for short, v in vals.items():
            n = rg.key_name(short)
            if n:
                kb[n].value = v

    def evaluate(self, f):
        self.scene.frame_set(f)
        for a in (self.x, self.z):
            self.apply_actor(a, f)
        bpy.context.view_layer.update()
        for a in (self.x, self.z):
            self.headpos[a.name] = a.rig.arm.matrix_world @ (a.rig.pb[R.HUMAN['head']].head + Vector((0, -0.02, 0.06)))
        self.update_props(f)
        self.update_camera(f)
        for r in (self.X, self.Z):
            self.update_hair(r)

    def render(self, frames, outdir, res, samples):
        look.setup(self.scene, res, samples)
        self.fade_setup()
        self.link_char_lights()
        os.makedirs(outdir, exist_ok=True)
        want = set(frames)
        last = max(frames)
        t0 = time.time()
        n = 0
        for f in range(0, last + 1):
            self.evaluate(f)
            if f in want:
                if os.path.exists(os.path.join(outdir, f'f{f:05d}.jpg')) and os.environ.get('RESUME'):
                    continue
                self.scene.render.filepath = os.path.join(outdir, f'f{f:05d}.jpg')
                ts = time.time()
                bpy.ops.render.render(write_still=True)
                n += 1
                print(f'[render] frame {f} {time.time() - ts:.2f}s  ({n}/{len(want)}, elapsed {time.time() - t0:.0f}s)', flush=True)


def main():
    o = args()
    ep = Episode()
    if o['save']:
        ep.evaluate(0)
        bpy.ops.wm.save_as_mainfile(filepath=o['save'])
    if o['stills']:
        ep.render(o['stills'], os.path.join(o['out'], 'stills'), o['res'], o['samples'])
    elif o['range']:
        a, b = o['range']
        ep.render(list(range(a, b + 1, o['every'])), os.path.join(o['out'], 'frames'), o['res'], o['samples'])


if __name__ == '__main__':
    main()
