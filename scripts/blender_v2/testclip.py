# v2 test beat: 18th floor, line 3 ("我又不姓周。肯定是快递员放错了。我给八楼送下去吧。") - Siyu shrugs, walks to the
# soaked parcel, squats, lifts it and carries it off toward the lift. ~9.9 s.
#
#   Blender -b --python scripts/blender_v2/testclip.py -- --stills 30,100,130,150,200 [--res 1920x1080]
#   Blender -b --python scripts/blender_v2/testclip.py -- --range 0 237 --res 1920x1080 --samples 24
#   options: --engine eevee|cycles  --out DIR  --every N  --diag (hair penetration report)  --save f.blend
#   Chunking for render farms: run several processes with different --range; frames are written as fNNNNN.jpg
#   and the evaluation is deterministic, but hair is simulated, so each chunk pre-rolls from frame 0 (cheap,
#   no rendering) before writing its range.
#
# Motion: CMU mocap 69_71 retargeted (retarget.py) + time-warped to the line, foot locking (ik.py), hand IK onto
# the box sides, additive gesture/gaze/breath layers, simulated hair with body colliders (hairsim.py),
# viseme lip-sync + expressions (anim.py from v1). Look: anime_shading.py.
import math
import os
import sys
import json
import time
import bpy
from mathutils import Vector, Matrix, Quaternion, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib
import look
import sets as SETS
import anim as A
import rig as R1
import vrmchar
import bvh as BV
import retarget
import ik
import hairsim
import anime_shading as AS

FPS = 24
SCRATCH = '/private/tmp/claude-501/s/204119412458/scratchpad'
MOCAP = os.environ.get('MOCAP_DIR', os.path.join(SCRATCH, 'mocap_dl'))
VOICE = json.load(open(os.path.join(lib.PUB, 'theater3d', 'ep-parcel.json')))['lines']
LINE = 3
PRE = 1.0                      # seconds of picture before the line starts
CLIP = '69_71'                 # CMU: walk up to object, squat, pick up, carry, set down
M_OFF = 1.6                    # mocap time = clip time - M_OFF (after the hold)
M_HOLD = 0.32                  # standing frame held while she talks
M_END = 8.3
N = int(round((M_END + M_OFF) * FPS))
M_GRAB = 3.78                  # hands at the box (lowest point of the reach)
BOX = (0.42, 0.32, 0.28)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'stills': None, 'range': None, 'res': (960, 540), 'samples': 16, 'out': os.path.join(SCRATCH, 'blender_v2'),
         'every': 1, 'engine': 'eevee', 'diag': False, 'save': None}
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
        elif k == '--every':
            o['every'] = int(a[i + 1]); i += 2
        elif k == '--engine':
            o['engine'] = a[i + 1].lower(); i += 2
        elif k == '--save':
            o['save'] = a[i + 1]; i += 2
        elif k == '--diag':
            o['diag'] = True; i += 1
        else:
            i += 1
    return o


def mtime(tc):
    """Clip time -> mocap time: hold the standing frame, ease into real time, then 1:1."""
    a, b = 1.55, 2.45
    if tc <= a:
        return M_HOLD
    u_b = b - M_OFF
    if tc >= b:
        return tc - M_OFF
    s = (tc - a) / (b - a)
    h00, h10, h01, h11 = 2 * s ** 3 - 3 * s ** 2 + 1, s ** 3 - 2 * s ** 2 + s, -2 * s ** 3 + 3 * s ** 2, s ** 3 - s ** 2
    return h00 * M_HOLD + h01 * u_b + h11 * (b - a) * 1.0


def smooth(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def win(t, a, b, ramp=0.25):
    """1 inside [a, b] with smooth ramps."""
    return smooth((t - a) / ramp + 1) * smooth((b - t) / ramp + 1) if ramp > 0 else float(a <= t <= b)


def rz(deg):
    return Matrix.Rotation(math.radians(deg), 4, 'Z')


class Beat:
    def __init__(self, opts):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        import addon_utils
        addon_utils.enable('bl_ext.user_default.vrm', default_set=True)
        self.o = opts
        self.scene = bpy.context.scene
        self.M = SETS.mats()
        self.S = SETS.build_hall18(self.M)
        self.S.props['door1802'].rotation_euler.z = math.radians(95)
        self.box = self.S.props['parcel']
        self.chars = bpy.data.collections.new('chars')
        self.scene.collection.children.link(self.chars)
        self.c = vrmchar.Char('xiaoyu', self.chars)
        self.cols = self.c.fit_colliders()
        AS.apply(self.c)
        self.b = BV.BVH(os.path.join(MOCAP, CLIP + '.bvh'))
        self.rt = retarget.Retarget(self.c, self.b, ref_time=0.4)
        self.hair = hairsim.Hair(self.c, self.cols, substeps=3, gravity_min=0.08)
        self.rest_rot = {n: m.to_quaternion() for n, m in self.c.rest.items()}
        self.stage()
        self.prepass()
        self.direct_face()
        self.camera_setup()
        look.setup(self.scene, (960, 540), 16)
        look.world(self.scene, (0.025, 0.027, 0.045), 1.0)
        self.grade()
        self.scene.frame_start, self.scene.frame_end = 0, N - 1

    # ------------------------------------------------------------------ staging
    def stage(self):
        rt = self.rt
        c = self.c

        def hips_xy(m):
            P = rt.sample(m)
            return rt.hips_pos(P)
        d = hips_xy(3.0) - hips_xy(1.0)
        want = Vector((1.0, 0.1, 0.0)).normalized()          # walk along the corridor toward the door
        theta = math.atan2(want.y, want.x) - math.atan2(d.y, d.x)
        self.theta = theta
        basis, hl, world, P = rt.pose(M_GRAB)
        Mg = c.fk(basis, hl)
        hm = (Mg[c.H['leftHand']].translation + Mg[c.H['rightHand']].translation) / 2
        Rw = Matrix.Rotation(theta, 4, 'Z')
        # box centre sits where the hands meet, in front of the door
        box_c = Vector((0.08, 0.42, 0.0))
        p = Rw @ Vector((hm.x, hm.y, 0))
        self.W = Matrix.Translation((box_c.x - p.x, box_c.y - p.y, 0.0)) @ Rw
        self.c.arm.matrix_world = self.W
        # face the box squarely to her: yaw = chest facing at the grab
        chest = (self.W @ Mg[c.H['upperChest']]).to_quaternion() @ (self.rest_rot[c.H['upperChest']].inverted() @ Vector((0, -1, 0)))
        yaw = math.atan2(chest.y, chest.x) + math.pi / 2     # box local -Y faces her
        self.box_yaw = yaw
        self.B0 = Matrix.Translation((box_c.x, box_c.y, 0.012)) @ Matrix.Rotation(yaw, 4, 'Z')
        self.box.matrix_world = self.B0

    # ------------------------------------------------------------------ pre-pass: feet + paths
    def prepass(self):
        c = self.c
        self.ank = {'left': [], 'right': []}
        self.headp = []
        self.hipp = []
        for F in range(N):
            basis, hl, world, P = self.rt.pose(mtime(F / FPS))
            Mx = c.fk(basis, hl)
            for s in ('left', 'right'):
                self.ank[s].append(self.W @ Mx[c.H[f'{s}Foot']].translation)
            self.headp.append(self.W @ Mx[c.H['head']].translation)
            self.hipp.append(self.W @ Mx[c.H['hips']].translation)
        self.lock = {}
        self.steps = []
        for s in ('left', 'right'):
            rngs = ik.contacts(self.ank[s], FPS, speed=0.35, height=0.06)
            self.lock[s] = ik.lock_targets(self.ank[s], rngs, c.ankle_h - 0.004)
            self.steps += [r[0] / FPS for r in rngs if r[0] > 2]
            print(f'[feet] {s}: {len(rngs)} plants', rngs)
        self.F_grab = int(round((M_GRAB + M_OFF) * FPS))
        self.F_reach = int(round((3.35 + M_OFF) * FPS))
        print('[beat] frames', N, 'grab', self.F_grab)

    # ------------------------------------------------------------------ face, voice
    def direct_face(self):
        a = A.Actor(None, 'xiaoyu', seed=3)
        a.mouth_gain = 0.75
        fa = round(PRE * FPS)
        a.speak(fa, VOICE[LINE]['visemes'], VOICE[LINE]['words'])
        w = lambda k, d=0.0: fa + round((VOICE[LINE]['words'][k][0] + d) * FPS)
        a.expr(0, {'think': 0.45, 'sad': 0.25}, 1)
        a.expr(w(0, -0.15), {'happy': 0.35, 'think': 0.3}, 6)
        a.expr(w(5), {'relaxed': 0.5, 'happy': 0.2}, 8)
        a.expr(w(11, -0.1), {'happy': 0.6}, 6)
        a.expr(self.F_grab - 2, {'happy': 0.3, 'angry': 0.18}, 5)
        a.expr(self.F_grab + 18, {'happy': 0.75}, 10)
        a.make_blinks(0, N)
        self.actor = a
        self.words = [fa + round(wd[0] * FPS) for wd in VOICE[LINE]['words']]

    # ------------------------------------------------------------------ additive layers
    def add_local(self, basis, human, e):
        n = self.c.H.get(human)
        if not n:
            return
        r = self.rest_rot[n]
        q = Euler([math.radians(x) for x in e], 'XYZ').to_quaternion()
        basis[n] = (r.inverted() @ q @ r) @ basis.get(n, Quaternion())

    def layers(self, basis, F):
        t = F / FPS
        tl = t - PRE
        # breathing + idle sway (sway mostly while the mocap is held)
        br = math.sin(2 * math.pi * t / 3.6)
        self.add_local(basis, 'chest', (0.8 * br, 0, 0))
        self.add_local(basis, 'upperChest', (0.6 * br, 0, 0))
        hold = 1 - smooth((t - 1.6) / 0.8)
        nz = A.noise1
        self.add_local(basis, 'spine', (1.2 * nz(t * 0.7, 3) * hold, 1.5 * nz(t * 0.5, 5) * hold, 2.0 * nz(t * 0.4, 7) * hold))
        self.add_local(basis, 'hips', (0, 1.2 * nz(t * 0.45, 2) * hold, 1.5 * nz(t * 0.35, 9) * hold))
        # "我又不姓周": little shrug + head shake
        sh = win(tl, 0.05, 0.95, 0.25)
        if sh > 0:
            self.add_local(basis, 'leftShoulder', (0, -9 * sh, 0))
            self.add_local(basis, 'rightShoulder', (0, 9 * sh, 0))
            self.add_local(basis, 'leftLowerArm', (0, 18 * sh, -38 * sh))
            self.add_local(basis, 'rightLowerArm', (0, -18 * sh, 38 * sh))
            self.add_local(basis, 'leftHand', (-35 * sh, 0, 12 * sh))
            self.add_local(basis, 'rightHand', (-35 * sh, 0, -12 * sh))
            yaw = 11 * math.sin(2 * math.pi * (tl - 0.2) / 0.42) * win(tl, 0.2, 0.9, 0.12)
            self.add_local(basis, 'head', (2 * sh, -4 * sh, yaw))
        # word accents: small head dips
        for fw in self.words:
            d = F - fw
            if -2 < d < 10:
                k = math.sin(max(0.0, (d + 2) / 12) * math.pi) * 1.8
                self.add_local(basis, 'head', (k, 0, 0))
                self.add_local(basis, 'neck', (k * 0.4, 0, 0))

    def gaze_plan(self, F):
        t = F / FPS
        box = self.box.matrix_world @ Vector((0, 0, BOX[2]))
        cam = self.cam.matrix_world.translation
        if t < 1.05:
            return box, 0.35
        if t < 2.25:
            return cam, 0.75 * win(t, 1.05, 2.25, 0.25) + 0.35 * (1 - win(t, 1.05, 2.25, 0.25))
        if t < 5.0:
            return box, 0.45
        if t < 6.3:
            return box, 0.2 * (1 - smooth((t - 5.6) / 0.7))
        if t > 8.6:
            return cam, 0.35 * smooth((t - 8.6) / 0.5)
        return None, 0.0

    def gaze(self, basis, hl, F):
        tgt, w = self.gaze_plan(F)
        c = self.c
        Mx = c.fk(basis, hl)
        if tgt is None or w <= 1e-3:
            return Mx
        for bone_h, share, cap in (('neck', 0.4, 35), ('head', 1.0, 45)):
            n = c.H[bone_h]
            Mw = self.W @ Mx[n]
            fwd = Mw.to_quaternion() @ (self.rest_rot[n].inverted() @ Vector((0, -1, 0)))
            d = tgt - Mw.translation
            q = fwd.rotation_difference(d)
            ang = math.degrees(q.angle)
            k = w * share * min(1.0, cap / max(1e-3, ang))
            D = Quaternion().slerp(q, k)
            Rw = Mw.to_quaternion()
            p = c.parent[n]
            Rp = (self.W @ Mx[p]).to_quaternion()
            basis[n] = c.relrot[n].inverted() @ Rp.inverted() @ D @ Rw
            Mx = c.fk(basis, hl)
        # eyes take the rest
        for e in ('leftEye', 'rightEye'):
            n = c.H.get(e)
            if not n:
                continue
            Mw = self.W @ Mx[n]
            fwd = Mw.to_quaternion() @ (self.rest_rot[n].inverted() @ Vector((0, -1, 0)))
            q = fwd.rotation_difference(tgt - Mw.translation)
            ang = math.degrees(q.angle)
            D = Quaternion().slerp(q, min(1.0, 16 / max(1e-3, ang)) * min(1.0, w * 1.5))
            Rp = (self.W @ Mx[c.parent[n]]).to_quaternion()
            basis[n] = c.relrot[n].inverted() @ Rp.inverted() @ D @ Mw.to_quaternion()
        return c.fk(basis, hl)

    # ------------------------------------------------------------------ IK helpers
    def chain_ik(self, basis, Mx, up, lo, end, T_world, w, end_rot_world=None, wrot=0.0):
        """Two-bone IK with blend weight; keeps (or sets) the end bone's world rotation."""
        c = self.c
        Wi = self.W.inverted()
        A_, K_, E_ = (Mx[c.H[h]].translation for h in (up, lo, end))
        T = Wi @ T_world
        dq1, dq2, _, _ = ik.two_bone(A_, K_, E_, T)
        dq1 = Quaternion().slerp(dq1, w)
        dq2 = Quaternion().slerp(dq2, w)
        nu, nl, ne = c.H[up], c.H[lo], c.H[end]
        Ru = Mx[nu].to_quaternion()
        Rl = Mx[nl].to_quaternion()
        Re = Mx[ne].to_quaternion()
        Ru2 = dq1 @ Ru
        Rl2 = dq2 @ dq1 @ Rl
        if end_rot_world is not None and wrot > 0:
            Rdes = self.W.to_quaternion().inverted() @ end_rot_world
            if Rdes.dot(Re) < 0:
                Rdes = -Rdes
            Re = Re.slerp(Rdes, wrot)
        Rp = Mx[c.parent[nu]].to_quaternion()
        basis[nu] = c.relrot[nu].inverted() @ Rp.inverted() @ Ru2
        basis[nl] = c.relrot[nl].inverted() @ Ru2.inverted() @ Rl2
        basis[ne] = c.relrot[ne].inverted() @ Rl2.inverted() @ Re

    def box_matrix(self, F, Mx):
        """World matrix of the box root (bottom centre)."""
        if F < self.F_grab:
            return self.B0
        c = self.c
        lh = self.W @ Mx[c.H['leftHand']].translation
        rh = self.W @ Mx[c.H['rightHand']].translation
        mid = (lh + rh) / 2
        chest_n = c.H['upperChest']
        Cw = self.W @ Mx[chest_n]
        fwd = Cw.to_quaternion() @ (self.rest_rot[chest_n].inverted() @ Vector((0, -1, 0)))
        fwd.z = 0
        fwd.normalize()
        # clearance: box centre at least half-depth + body + margin in front of the chest
        need = BOX[1] / 2 + 0.17
        dd = (mid - Cw.translation).dot(fwd)
        if dd < need:
            mid = mid + fwd * (need - dd)
        side = (lh - rh)
        roll = math.atan2(side.z, max(1e-3, side.xy.length)) * 0.6
        yaw = math.atan2(fwd.y, fwd.x) + math.pi / 2
        R = Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(roll, 4, 'Y')
        T = Matrix.Translation(mid) @ R @ Matrix.Translation((0, 0, -0.13))
        # blend from the floor pose into the carry over 14 frames (the lift)
        k = smooth((F - self.F_grab) / 14.0)
        loc = self.B0.translation.lerp(T.translation, k)
        rot = self.B0.to_quaternion().slerp(T.to_quaternion(), k)
        Bm = Matrix.Translation(loc) @ rot.to_matrix().to_4x4()
        # temporal smoothing (removes hand jitter from the box)
        if getattr(self, '_box_prev', None) is not None and F > self.F_grab:
            pl, pr = self._box_prev
            loc = pl.lerp(Bm.translation, 0.55)
            rot = pr.slerp(Bm.to_quaternion(), 0.55)
            Bm = Matrix.Translation(loc) @ rot.to_matrix().to_4x4()
        self._box_prev = (Bm.translation.copy(), Bm.to_quaternion())
        return Bm

    def hand_targets(self, Bm, side):
        """Wrist target + hand world rotation so the palm sits flat on the box side, fingers forward-down."""
        s = 1 if side == 'left' else -1
        Rb = Bm.to_quaternion()
        inward = Rb @ Vector((-s, 0, 0))
        fwd = Rb @ Vector((0, -1, 0))
        down = Rb @ Vector((0, 0, -1))
        fing = (fwd * 0.55 + down * 0.83).normalized()
        n = (inward - fing * inward.dot(fing)).normalized()
        contact = Bm @ Vector((s * (BOX[0] / 2), -0.03, 0.115))
        wrist = contact - fing * 0.05 - n * 0.022
        # rest frame of the hand in armature axes: fingers along +X (left) / -X (right), palm normal -Z
        Wq = self.W.to_quaternion()
        f0 = Wq @ Vector((s, 0, 0))
        n0 = Wq @ Vector((0, 0, -1))
        M0 = Matrix((f0, n0, f0.cross(n0))).transposed()
        M1 = Matrix((fing, n, fing.cross(n))).transposed()
        D = (M1 @ M0.inverted()).to_quaternion()
        hb = self.c.H[f'{side}Hand']
        Rhand = D @ Wq @ self.rest_rot[hb]
        return wrist, Rhand

    def fingers(self, basis, w):
        if w <= 0:
            return
        grip = {'Index': (0, 14, 0), 'Middle': (0, 16, 0), 'Ring': (0, 18, 0), 'Little': (0, 20, 0)}
        for side, sg in (('left', 1), ('right', -1)):
            for f, e in grip.items():
                for seg in ('Proximal', 'Intermediate', 'Distal'):
                    self.add_local(basis, f'{side}{f}{seg}', (0, e[1] * w * sg, 0))
            self.add_local(basis, f'{side}ThumbProximal', (0, -8 * w * sg, -18 * w * sg))

    # ------------------------------------------------------------------ evaluate one frame
    def evaluate(self, F, sim=True):
        c = self.c
        t = F / FPS
        basis, hl, world, P = self.rt.pose(mtime(t))
        self.layers(basis, F)
        Mx = self.gaze(basis, hl, F)
        # feet
        for s in ('left', 'right'):
            tgt, w = self.lock[s]
            if tgt[F] is not None and w[F] > 0:
                self.chain_ik(basis, Mx, f'{s}UpperLeg', f'{s}LowerLeg', f'{s}Foot', tgt[F], w[F])
        Mx = c.fk(basis, hl)
        # box + hands
        Bm = self.box_matrix(F, Mx)
        wh = smooth((F - self.F_reach) / max(1, self.F_grab - self.F_reach))
        if wh > 0:
            for s in ('left', 'right'):
                wrist, Rh = self.hand_targets(Bm, s)
                self.chain_ik(basis, Mx, f'{s}UpperArm', f'{s}LowerArm', f'{s}Hand', wrist, wh, Rh, wh)
            self.fingers(basis, wh)
        Mx = c.fk(basis, hl)
        if sim:
            hq = self.hair.step(self.W, Mx, init=(F == 0), warm=60 if F == 0 else 0)
            basis.update(hq)
        c.apply(basis, hl)
        self.box.matrix_world = Bm
        self.Mx = c.fk(basis, hl)
        # face
        vals = self.actor.face(F)
        kb = c.face.data.shape_keys.key_blocks
        for k in kb:
            if k.value:
                k.value = 0.0
        for short, v in vals.items():
            n = c.key_name(short)
            if n:
                kb[n].value = v
        self.update_camera(F)
        AS.update_outlines(c, self.cam)

    # ------------------------------------------------------------------ camera + lights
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
        self.key = self._light('charKey', 'AREA', 22, (1.0, 0.92, 0.84), 1.0)
        self.rim = self._light('charRim', 'AREA', 70, (0.78, 0.86, 1.0), 0.5)
        self.fill = self._light('charFill', 'AREA', 6, (0.8, 0.85, 1.0), 2.0)
        for o in (self.key, self.rim, self.fill):
            try:
                o.light_linking.receiver_collection = self.chars
            except Exception as ex:
                print('[light linking]', ex)
        # walk heading after the turn (for shot C)
        e0, e1 = self.hipp[int((7.9) * FPS)], self.hipp[N - 1]
        self.away = (e1 - e0)
        self.away.z = 0
        self.away.normalize()
        self.F_A = int(round(4.72 * FPS))        # cut on action: the squat starts
        self.F_B = int(round(7.0 * FPS))         # cut as she turns away with the box
        self._look = None

    def _light(self, name, kind, energy, color, size):
        L = bpy.data.lights.new(name, kind)
        L.energy, L.color, L.size = energy, color, size
        L.use_shadow = False
        o = bpy.data.objects.new(name, L)
        self.scene.collection.objects.link(o)
        return o

    def shot(self, F):
        V = Vector
        t = F / FPS
        head = self.headp[F]
        if F < self.F_A:
            k = smooth(F / self.F_A)
            g = self.headp[self.F_grab]
            pos = V((g.x + 1.05 - 0.15 * k, -0.78 + 0.08 * k, 1.28 - 0.04 * k))
            look = head + V((0.0, 0.0, -0.12))
            return pos, look, 38 + 4 * k, 2.4, head, 'A'
        if F < self.F_B:
            k = smooth((F - self.F_A) / (self.F_B - self.F_A))
            bx = self.B0.translation
            pos = V((bx.x + 0.95, -0.62, 0.52 + 0.1 * k))
            look = (bx + V((0, 0, 0.25))).lerp(head + V((0, 0, -0.2)), 0.35 + 0.45 * k)
            return pos, look, 30, 2.4, head, 'B'
        k = smooth((F - self.F_B) / (N - self.F_B))
        e = self.headp[N - 1]
        pos = e + self.away * (1.75 + 0.35 * k) + V((0, 0, -0.2))
        pos.y = max(-0.95, min(0.95, pos.y - 0.3))
        look = head + V((0, 0, -0.22))
        return pos, look, 40, 2.2, head, 'C'

    def update_camera(self, F):
        pos, look_at, lens, fstop, focus, name = self.shot(F)
        if self._look is None or name != getattr(self, '_shot', None):
            self._look = look_at.copy()
        self._look = self._look.lerp(look_at, 0.25)
        self._shot = name
        t = F / FPS
        hand = 0.004
        pos = pos + Vector((A.noise1(t * 0.8, 1), A.noise1(t * 0.7, 4) * 0.5, A.noise1(t * 0.9, 7) * 0.7)) * hand
        la = self._look + Vector((A.noise1(t * 0.6, 2), 0, A.noise1(t * 0.65, 5))) * hand * 0.6
        self.cam.location = pos
        self.cam.rotation_euler = lib.look_at_rot(pos, la)
        self.cam.data.lens = lens
        self.cam.data.dof.focus_distance = max(0.1, (focus - pos).length)
        self.cam.data.dof.aperture_fstop = fstop
        # motivated character lights: key from camera-left/high (matches the ceiling lamps), rim from behind
        # on the window side (cool), soft fill from below-camera
        subj = focus
        cf = (subj - pos).normalized()
        right = cf.cross(Vector((0, 0, 1))).normalized()
        kp = pos - right * 1.1 + Vector((0, 0, 0.9)) + cf * 0.4
        self.key.location = kp
        self.key.rotation_euler = lib.look_at_rot(kp, subj)
        rp = subj + cf * 1.2 + right * 0.7 + Vector((0, 0, 0.5))
        self.rim.location = rp
        self.rim.rotation_euler = lib.look_at_rot(rp, subj)
        fp = pos + right * 0.4 + Vector((0, 0, -0.5))
        self.fill.location = fp
        self.fill.rotation_euler = lib.look_at_rot(fp, subj)
        AS.set_rim(rp - subj, (0.85, 0.9, 1.0), 0.55)

    # ------------------------------------------------------------------ grade
    def grade(self):
        sc = self.scene
        e = sc.eevee
        try:
            e.use_raytracing = True
            e.ray_tracing_method = 'SCREEN'
            e.use_fast_gi = True
            e.fast_gi_distance = 1.2
        except Exception as ex:
            print('[grade] raytracing', ex)
        vs = sc.view_settings
        vs.view_transform = 'AgX'
        try:
            vs.look = 'AgX - Base Contrast'
        except TypeError:
            pass
        vs.exposure = 0.25
        ng = sc.compositing_node_group
        N_ = ng.nodes
        out = [n for n in N_ if n.bl_idname == 'NodeGroupOutput'][0]
        src = out.inputs[0].links[0].from_socket
        try:
            cb = N_.new('CompositorNodeColorBalance')
            cb.correction_method = 'LIFT_GAMMA_GAIN'
            cb.lift = (0.985, 0.99, 1.03)
            cb.gamma = (1.0, 0.99, 1.0)
            cb.gain = (1.04, 1.01, 0.97)
            ng.links.new(src, cb.inputs['Image'])
            ng.links.new(cb.outputs[0], out.inputs[0])
        except Exception as ex:
            print('[grade] color balance', ex)

    # ------------------------------------------------------------------ render
    def render(self, frames, outdir, res, samples, engine='eevee', diag=False):
        look.setup(self.scene, res, samples)
        self.grade()
        if engine == 'cycles':
            sc = self.scene
            sc.render.engine = 'CYCLES'
            sc.cycles.samples = samples
            sc.cycles.use_denoising = True
            try:
                sc.cycles.device = 'GPU'
            except Exception:
                pass
        os.makedirs(outdir, exist_ok=True)
        want = set(frames)
        last = max(frames)
        t0 = time.time()
        n = 0
        log = []
        for F in range(0, last + 1):
            self.evaluate(F)
            if diag and F % 6 == 0:
                log.append((F, *self.hair_diag()))
            if F in want:
                fp = os.path.join(outdir, f'f{F:05d}.jpg')
                if os.environ.get('RESUME') and os.path.exists(fp):
                    continue
                self.scene.render.filepath = fp
                ts = time.time()
                bpy.ops.render.render(write_still=True)
                n += 1
                print(f'[render] frame {F} {time.time() - ts:.2f}s ({n}/{len(want)}, elapsed {time.time() - t0:.0f}s)', flush=True)
        json.dump({'steps': sorted(self.steps), 'grab': self.F_grab / FPS, 'line_start': PRE, 'frames': N},
                  open(os.path.join(self.o['out'], 'beat_events.json'), 'w'))
        if log:
            print('[hair-diag] frame, hair verts inside body, worst depth (m), worst body part')
            for r in log:
                print('[hair-diag]', r)

    def hair_diag(self):
        """Count deformed hair vertices inside the (un-inflated) body capsules this frame."""
        import numpy as np
        dg = bpy.context.evaluated_depsgraph_get()
        pts = []
        for o in self.c.hair_mesh:
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            a = np.empty(len(me.vertices) * 3, dtype=np.float32)
            me.vertices.foreach_get('co', a)
            a = a.reshape(-1, 3)
            mw = np.array(ev.matrix_world)
            a = a @ mw[:3, :3].T + mw[:3, 3]
            pts.append(a)
            ev.to_mesh_clear()
        X = np.concatenate(pts)
        cols = self.hair.world_cols(self.W, self.Mx)
        inside = np.zeros(len(X), dtype=bool)
        worst, wpart = 0.0, ''
        for (a, b, r), meta in zip(cols, self.cols):
            a, b = np.array(a), np.array(b)
            ab = b - a
            tt = np.clip(((X - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
            d = np.linalg.norm(X - (a + tt[:, None] * ab), axis=1)
            pen = (r - 0.01) - d
            m = pen > 0
            inside |= m
            if m.any() and pen.max() > worst:
                worst, wpart = float(pen.max()), meta[0]
        return int(inside.sum()), round(worst, 4), wpart


def main():
    o = args()
    bt = Beat(o)
    if o['save']:
        bt.evaluate(0)
        bpy.ops.wm.save_as_mainfile(filepath=o['save'])
    if o['stills']:
        bt.render(o['stills'], os.path.join(o['out'], 'stills'), o['res'], o['samples'], o['engine'], o['diag'])
    elif o['range']:
        a, b = o['range']
        bt.render(list(range(a, min(b, N - 1) + 1, o['every'])), os.path.join(o['out'], 'frames'), o['res'], o['samples'], o['engine'], o['diag'])


if __name__ == '__main__':
    main()
