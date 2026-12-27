# Animation evaluator: actors are driven by eased pose keys (with overshoot), root moves, crouch (leg IK), jumps,
# gaze targets, facial expressions, blinks, breathing/idle noise, talking head-bobs and viseme lip-sync.
# Everything is evaluated per frame in Python and baked to keyframes by build.py.
import math
import random
from mathutils import Quaternion, Vector, Euler
import rig as R

FPS = 24


# ------------------------------------------------------------------ easing
def ease(kind, x):
    x = min(1.0, max(0.0, x))
    if kind == 'linear':
        return x
    if kind == 'in':
        return x * x * x
    if kind == 'out':
        return 1 - (1 - x) ** 3
    if kind == 'back':  # overshoot then settle (follow-through)
        c1, c3 = 1.4, 2.4
        return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
    if kind == 'snap':  # quick out with small overshoot
        c1, c3 = 1.0, 2.0
        y = min(1.0, x * 1.25)
        return 1 + c3 * (y - 1) ** 3 + c1 * (y - 1) ** 2
    # 'io' default: smootherstep
    return x * x * x * (x * (x * 6 - 15) + 10)


def qpow_lerp(q0, q1, t):
    """Slerp that extrapolates for t outside 0..1 (needed for overshoot)."""
    if q0.dot(q1) < 0:
        q1 = -q1
    d = q0.inverted() @ q1
    ax, ang = d.to_axis_angle()
    return q0 @ Quaternion(ax, ang * t)


def noise1(t, seed):
    return (math.sin(t * 0.71 + seed) * 0.6 + math.sin(t * 1.37 + seed * 2.1) * 0.3 + math.sin(t * 2.93 + seed * 0.7) * 0.1)


# overlapping action: how many frames each body part trails the pose keys
DELAY = {'head': 0, 'neck': 0, 'leftEye': 0, 'rightEye': 0, 'hips': 1, 'spine': 1, 'chest': 2, 'upperChest': 2,
         'leftShoulder': 3, 'rightShoulder': 3, 'leftUpperArm': 3, 'rightUpperArm': 3, 'leftLowerArm': 4, 'rightLowerArm': 4,
         'leftHand': 5, 'rightHand': 5}


def DELAY_DEFAULT(h):
    if any(k in h for k in ('Thumb', 'Index', 'Middle', 'Ring', 'Little')):
        return 5
    return 1


class Keys:
    """Generic keyed channel: list of (frame_start, frame_end, value, ease). Value holds from frame_end on."""
    def __init__(self, initial):
        self.initial = initial
        self.k = []

    def add(self, f0, dur, value, ease_='io'):
        self.k.append((f0, f0 + max(1, dur), value, ease_))
        self.k.sort(key=lambda a: a[0])

    def set(self, f, value):
        """Instant change at frame f (a cut)."""
        self.k.append((f - 1e-3, f, value, 'linear'))
        self.k.sort(key=lambda a: a[0])

    def eval(self, f, lerp):
        # start from the last completed key, then blend through any keys still in transition
        c = -1
        for i, (a, b, v, e) in enumerate(self.k):
            if a > f:
                break
            if b <= f:
                c = i
        cur = self.k[c][2] if c >= 0 else self.initial
        for (a, b, v, e) in self.k[c + 1:]:
            if a > f:
                break
            cur = lerp(cur, v, ease(e, (f - a) / (b - a)))
        return cur


def lerpf(a, b, t):
    return a + (b - a) * t


def lerpv(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Actor:
    def __init__(self, rig, name, seed=1, base_pose=None):
        self.rig = rig
        self.name = name
        self.seed = seed
        self.base = base_pose or {}
        self.poses = Keys(dict(self.base))
        self.rootk = Keys(((0.0, 0.0), 0.0))    # ((x, y), yawDeg)
        self.crouchk = Keys(0.0)                # metres the hips drop (legs solve)
        self.liftk = Keys(0.0)                  # extra root z (jumps)
        self.leank = Keys(0.0)                  # extra forward lean (deg) on spine
        self.gazek = []                         # (f0, dur, target)
        self.exprk = {}                         # name -> Keys
        self.speech = []                        # (f_audio, visemes, words)
        self.blinks = []
        self.extra_keys = Keys({})              # arbitrary shape key overrides (name->value)
        self.mouth_gain = 0.8
        self.set_offset = Keys(0.0)
        self.sit = False
        self._mouth = {k: 0.0 for k in R.MOUTH_KEYS}
        self._last_f = None
        self.bob = []                           # (frame, amp) head-bob impulses
        self.headk = Keys((0.0, 0.0, 0.0))      # extra head rotation (x pitch, y roll, z yaw) deg
        self.shake = []                         # (f0, f1, amp, freq) laugh shakes
        self.walks = []

    # ---- authoring API
    def pose(self, f, pose, dur=8, ease_='io'):
        full = dict(self.base)
        full.update(pose)
        self.poses.add(f, dur, full, ease_)

    def root(self, f, xy, yaw, dur=1, ease_='io'):
        self.rootk.add(f, dur, (tuple(xy), float(yaw)), ease_)

    def place(self, f, xy, yaw):
        """Teleport (cut)."""
        self.rootk.set(f, (tuple(xy), float(yaw)))

    def crouch(self, f, depth, dur=10, ease_='io'):
        self.crouchk.add(f, dur, depth, ease_)

    def lean(self, f, deg, dur=8, ease_='io'):
        self.leank.add(f, dur, deg, ease_)

    def jump(self, f, height=0.12, squat=0.07):
        """Anticipation squat, takeoff, airtime, landing squash, recover."""
        self.crouchk.add(f, 5, squat, 'io')
        self.crouchk.add(f + 5, 3, 0.0, 'out')
        self.liftk.add(f + 5, 5, height, 'out')
        self.liftk.add(f + 10, 5, 0.0, 'in')
        self.crouchk.add(f + 14, 3, squat * 0.8, 'out')
        self.crouchk.add(f + 17, 7, 0.0, 'io')

    def gaze(self, f, target, dur=6):
        self.gazek.append((f, dur, target))
        self.gazek.sort(key=lambda a: a[0])

    def expr(self, f, weights, dur=6, ease_='io', keep=False):
        names = set(R.EXPR_KEYS)
        for n in names:
            if n in weights:
                self.exprk.setdefault(n, Keys(0.0)).add(f, dur, weights[n], ease_)
            elif not keep and n in self.exprk:
                self.exprk[n].add(f, dur, 0.0, ease_)

    def head(self, f, rot, dur=8, ease_='io'):
        self.headk.add(f, dur, tuple(rot), ease_)

    def laugh(self, f0, f1, amp=2.5, freq=7.0):
        self.shake.append((f0, f1, amp, freq))

    def speak(self, f_audio, visemes, words, bob=1.0):
        self.speech.append((f_audio, visemes, words))
        rnd = random.Random(int(f_audio) * 7 + self.seed)
        for k, w in enumerate(words):
            if k == 0 or rnd.random() < 0.55:
                self.bob.append((f_audio + w[0] * FPS, bob * rnd.uniform(1.2, 2.6) * (1.3 if k == 0 else 1)))

    def make_blinks(self, f0, f1):
        rnd = random.Random(self.seed * 31)
        f = f0 + rnd.uniform(10, 40)
        while f < f1:
            self.blinks.append(f)
            if rnd.random() < 0.15:
                self.blinks.append(f + 7)
            f += rnd.uniform(2.2, 4.8) * FPS
        for (g0, dur, tgt) in self.gazek:
            if rnd.random() < 0.6:
                self.blinks.append(g0 + 1)
        self.blinks.sort()

    # ---- evaluation
    def _quats(self, i):
        cache = self.__dict__.setdefault('_qc', {})
        key = id(self.poses.k[i][2]) if i >= 0 else 'init'
        if key not in cache:
            pose = self.poses.k[i][2] if i >= 0 else self.poses.initial
            full = dict(self.base)
            full.update(pose)
            cache[key] = {h: self.rig.local_quat(h, v) for h, v in full.items() if h in self.rig.rest}
        return cache[key]

    def _pose_at(self, f):
        ks = self.poses.k
        c = -1
        for i, (a, b, v, e) in enumerate(ks):
            if a > f:
                break
            if b <= f:
                c = i
        out = dict(self._quats(c))
        for i in range(c + 1, len(ks)):
            a, b, v, e = ks[i]
            if a > f:
                break
            t = ease(e, (f - a) / (b - a))
            q1 = self._quats(i)
            for h, qq in q1.items():
                out[h] = qpow_lerp(out.get(h, Quaternion()), qq, t)
        return out

    # ---- walking with planted feet
    def walk(self, f, dur, p0, p1, yaw, steps=2):
        self.walks.append((f, dur, tuple(p0), tuple(p1), float(yaw), steps))
        self.root(f, p1, yaw, dur, 'linear')

    def walk_state(self, f):
        """If f is inside a walk: dict with root xy, feet (world xy + lift) and yaw."""
        for (w0, dur, p0, p1, yaw, steps) in self.walks:
            if w0 <= f <= w0 + dur:
                n = steps + 1                    # last move closes the stance
                seg = dur / n
                fr = [0.0, 0.0]                  # path fraction of [left, right] foot
                lift = [0.0, 0.0]
                for k in range(n):
                    foot = k % 2                 # 0 = left first
                    target = min(1.0, (k + 1) / steps)
                    a = w0 + k * seg
                    if f >= a + seg:
                        fr[foot] = target
                    elif f >= a:
                        t = ease('io', (f - a) / seg)
                        start = fr[foot]
                        fr[foot] = start + (target - start) * t
                        lift[foot] = 0.055 * math.sin(math.pi * t)
                        break
                P = lambda s_: (p0[0] + (p1[0] - p0[0]) * s_, p0[1] + (p1[1] - p0[1]) * s_)
                left = (math.cos(math.radians(yaw)), math.sin(math.radians(yaw)))
                hw = self.rig.hip_w
                feet = []
                for i, sg in ((0, 1), (1, -1)):
                    c = P(fr[i])
                    feet.append(((c[0] + left[0] * hw * sg, c[1] + left[1] * hw * sg), lift[i]))
                root = P((fr[0] + fr[1]) / 2)
                return {'root': root, 'feet': feet, 'yaw': yaw}
        return None

    def leg_ik(self, hip_xy, hip_z, foot_xy, foot_lift, yaw):
        rig = self.rig
        L1, L2 = rig.leg
        fwd = (math.sin(math.radians(yaw)), -math.cos(math.radians(yaw)))
        dx = (foot_xy[0] - hip_xy[0]) * fwd[0] + (foot_xy[1] - hip_xy[1]) * fwd[1]
        d = hip_z - (rig.ankle_h + foot_lift)
        return dx + rig.ankle_fwd, d

    def solve_leg(self, dx, d):
        """Two-bone IK in the sagittal plane: ankle at (dx forward, d below the hip joint).
        Returns X rotations (deg) for upper leg, lower leg, foot relative to the rest pose."""
        rig = self.rig
        L1, L2 = rig.leg
        r = max(0.05, min(math.hypot(dx, d), (L1 + L2) * 0.9995))
        phi = math.degrees(math.atan2(dx, d))
        al = math.degrees(math.acos(max(-1, min(1, (L1 * L1 + r * r - L2 * L2) / (2 * L1 * r)))))
        be = math.degrees(math.acos(max(-1, min(1, (L2 * L2 + r * r - L1 * L1) / (2 * L2 * r)))))
        th, sh = phi + al, phi - be
        t0, s0 = rig.thigh0, rig.shin0
        return -(th - t0), (th - sh) - (t0 - s0), (sh - s0)

    def rest_reach(self):
        rig = self.rig
        ul_z = rig.leg_top
        return ul_z - rig.ankle_h

    def walk_drop(self, ws):
        """Hip drop needed so both feet reach the floor targets."""
        rig = self.rig
        d0 = sum(rig.leg) * 0.995
        left = (math.cos(math.radians(ws['yaw'])), math.sin(math.radians(ws['yaw'])))
        drop = 0.0
        for i, sg in ((0, 1), (1, -1)):
            hip = (ws['root'][0] + left[0] * rig.hip_w * sg, ws['root'][1] + left[1] * rig.hip_w * sg)
            dx, d = self.leg_ik(hip, rig.leg_top, ws['feet'][i][0], ws['feet'][i][1], ws['yaw'])
            if dx * dx + d * d > d0 * d0:
                drop = max(drop, d - math.sqrt(max(0.0, d0 * d0 - dx * dx)))
        return drop

    def eval_pose(self, f):
        """Return {human: local quaternion} for the frame (pose keys + crouch IK + procedural layers)."""
        rig = self.rig
        # pose keys, evaluated with per-body-part delays so motion overlaps: eyes/head lead, then spine,
        # shoulders, arms and hands follow a few frames later (follow-through)
        out = {}
        cache_t = {}
        for h in rig.rest:
            dl = DELAY.get(h, DELAY_DEFAULT(h))
            if dl not in cache_t:
                cache_t[dl] = self._pose_at(f - dl)
            if h in cache_t[dl]:
                out[h] = cache_t[dl][h]
        sec = f / FPS
        add = {}

        def addrot(h, e):
            a = add.get(h, (0, 0, 0))
            add[h] = (a[0] + e[0], a[1] + e[1], a[2] + e[2])
        # breathing + idle sway
        br = math.sin(2 * math.pi * sec / 3.8 + self.seed)
        addrot('chest', (0.9 * br, 0, 0))
        addrot('upperChest', (0.6 * br, 0, 0))
        addrot('leftShoulder', (0, -0.8 * br, 0))
        addrot('rightShoulder', (0, 0.8 * br, 0))
        addrot('spine', (0.5 * noise1(sec * 0.6, self.seed), 0.7 * noise1(sec * 0.5, self.seed + 3), 0.8 * noise1(sec * 0.4, self.seed + 5)))
        addrot('head', (1.0 * noise1(sec * 0.9, self.seed + 7), 0.8 * noise1(sec * 0.7, self.seed + 9), 1.2 * noise1(sec * 0.6, self.seed + 11)))
        # talking head bobs (each word onset: quick dip and return)
        for (fb, amp) in self.bob:
            d = f - fb
            if -2 < d < 10:
                k = math.sin(max(0.0, (d + 2) / 12) * math.pi) * amp
                addrot('head', (k, 0, 0))
                addrot('neck', (k * 0.4, 0, 0))
        # laugh shakes
        for (a, b, amp, fr) in self.shake:
            if a <= f <= b:
                env = math.sin(math.pi * (f - a) / max(1, b - a))
                s = math.sin(sec * fr * 2 * math.pi) * amp * env
                addrot('chest', (s * 0.6, 0, 0))
                addrot('head', (-abs(s) * 0.8, 0, 0))
                addrot('leftShoulder', (0, -abs(s) * 0.8, 0))
                addrot('rightShoulder', (0, abs(s) * 0.8, 0))
        hx = self.headk.eval(f, lerpv)
        addrot('head', (hx[0] * 0.65, hx[1] * 0.65, hx[2] * 0.65))
        addrot('neck', (hx[0] * 0.35, hx[1] * 0.35, hx[2] * 0.35))
        ln = self.leank.eval(f, lerpf)
        if ln:
            addrot('spine', (ln * 0.6, 0, 0))
            addrot('chest', (ln * 0.4, 0, 0))
        # crouch: two-bone IK in the sagittal plane, ankles stay put
        c = self.crouchk.eval(f, lerpf)
        if c > 1e-4 and not self.sit:
            d = max(0.25, self.rest_reach() - c)
            for side, sg in (('left', 1), ('right', -1)):
                ul, ll, ft = self.solve_leg(rig.ankle_fwd, d)
                out[f'{side}UpperLeg'] = rig.local_quat(f'{side}UpperLeg', (ul - c * 20, 0, sg * -4))
                out[f'{side}LowerLeg'] = rig.local_quat(f'{side}LowerLeg', (ll, 0, 0))
                out[f'{side}Foot'] = rig.local_quat(f'{side}Foot', (ft + c * 20, 0, 0))
            addrot('spine', (c * 18, 0, 0))
            addrot('hips', (c * 12, 0, 0))
        ws = self.walk_state(f)
        if ws and not self.sit:
            drop = self.walk_drop(ws)
            left = (math.cos(math.radians(ws['yaw'])), math.sin(math.radians(ws['yaw'])))
            for i, (side, sg) in enumerate((('left', 1), ('right', -1))):
                hip = (ws['root'][0] + left[0] * rig.hip_w * sg, ws['root'][1] + left[1] * rig.hip_w * sg)
                dx, d = self.leg_ik(hip, rig.leg_top - drop, ws['feet'][i][0], ws['feet'][i][1], ws['yaw'])
                ul, ll, ft = self.solve_leg(dx, d)
                out[f'{side}UpperLeg'] = rig.local_quat(f'{side}UpperLeg', (ul, 0, 0))
                out[f'{side}LowerLeg'] = rig.local_quat(f'{side}LowerLeg', (ll, 0, 0))
                out[f'{side}Foot'] = rig.local_quat(f'{side}Foot', (ft, 0, 0))
        for h, e in add.items():
            if h in rig.rest:
                qa = rig.local_quat(h, e)
                out[h] = qa @ out.get(h, Quaternion())
        return out

    def root_at(self, f):
        (xy, yaw) = self.rootk.eval(f, lambda a, b, t: (lerpv(a[0], b[0], t), lerpf(a[1], b[1], t)))
        c = self.crouchk.eval(f, lerpf) if not self.sit else 0.0
        z = -c + self.liftk.eval(f, lerpf)
        ws = self.walk_state(f)
        if ws and not self.sit:
            xy, yaw = ws['root'], ws['yaw']
            z -= self.walk_drop(ws)
        return (xy[0], xy[1], z), yaw

    def gaze_target(self, f):
        """Returns (target_prev, target_new, blend) for frame f."""
        prev, cur, t = None, None, 1.0
        for (g0, dur, tgt) in self.gazek:
            if f < g0:
                break
            prev, cur = cur, tgt
            t = ease('io', (f - g0) / max(1, dur))
        return prev, cur, t

    def face(self, f):
        """Shape-key short names -> value for the frame."""
        vals = {}
        if self.name == 'zhou':
            for k, v in R.ZHOU_FACE_BASE.items():
                vals[k] = v
        eye_joy = 0.0
        for n, keys in self.exprk.items():
            w = keys.eval(f, lerpf)
            if w <= 1e-4:
                continue
            for k, v in R.EXPR_KEYS[n].items():
                vals[k] = vals.get(k, 0) + v * w
                if k == 'Fcl_EYE_Joy':
                    eye_joy += v * w
        # lip-sync
        tgt = {k: 0.0 for k in R.MOUTH_KEYS}
        for (fa, vis, words) in self.speech:
            ts = (f - fa) / FPS
            if -0.1 <= ts <= vis[-1][0] + 0.3 if vis else False:
                viseme_target(vis, ts, tgt)
        # smoothing (fast attack, soft release), stepped per frame
        dt = 1 / FPS
        for k in R.MOUTH_KEYS:
            goal = tgt[k] * self.mouth_gain
            rate = 30 if goal > self._mouth[k] else 18
            self._mouth[k] += (goal - self._mouth[k]) * (1 - math.exp(-rate * dt))
            if self._mouth[k] > 0.003:
                vals[R.MOUTH_KEYS[k]] = vals.get(R.MOUTH_KEYS[k], 0) + self._mouth[k]
        open_amt = sum(self._mouth.values())
        if open_amt > 0.05:
            # talking over a smile: tone the smile mouth down so shapes don't fight
            for k in ('Fcl_MTH_Joy', 'Fcl_MTH_Fun', 'Fcl_MTH_Sorrow', 'Fcl_MTH_Surprised', 'Fcl_MTH_Angry'):
                if k in vals:
                    vals[k] *= max(0.35, 1 - open_amt * 0.8)
        # blinks
        b = 0.0
        for fb in self.blinks:
            d = f - fb
            if 0 <= d < 7:
                b = max(b, [0.45, 1.0, 1.0, 0.7, 0.4, 0.15, 0.0][int(d)])
        b *= max(0.0, 1 - eye_joy * 1.2)
        if b > 0:
            vals[R.BLINK_KEY] = vals.get(R.BLINK_KEY, 0) + b
        for k, v in self.extra_keys.eval(f, lambda a, b_, t: b_ if t > 0.5 else a).items():
            vals[k] = vals.get(k, 0) + v
        return {k: max(0.0, min(1.0, v)) for k, v in vals.items()}


# Azure viseme id -> (aa, ih, ou, ee, oh)  (same table as src/components/theater3d/lipsync.js)
VIS = [
    (0, 0, 0, 0, 0), (0.55, 0.15, 0, 0.1, 0), (0.95, 0, 0, 0, 0), (0.25, 0, 0.1, 0, 0.75), (0.2, 0.1, 0, 0.6, 0),
    (0.2, 0, 0.3, 0.35, 0), (0.05, 0.75, 0, 0.3, 0), (0, 0, 0.9, 0, 0.1), (0.1, 0, 0.15, 0, 0.85), (0.6, 0, 0.35, 0, 0.1),
    (0, 0.25, 0, 0, 0.65), (0.7, 0.3, 0, 0, 0), (0.4, 0.1, 0, 0, 0), (0.1, 0, 0.45, 0.1, 0), (0.3, 0.25, 0, 0, 0),
    (0.05, 0.5, 0, 0.25, 0), (0.05, 0.1, 0.45, 0.2, 0), (0.15, 0.3, 0, 0, 0), (0.05, 0.3, 0, 0, 0), (0.25, 0.3, 0, 0, 0),
    (0.35, 0.2, 0, 0, 0), (0, 0, 0, 0, 0),
]
_MK = ['aa', 'ih', 'ou', 'ee', 'oh']


def viseme_target(vis, t, out):
    LEAD, FADE = 0.045, 0.06
    tt = t + LEAD
    i = -1
    for k, v in enumerate(vis):
        if v[0] <= tt:
            i = k
        else:
            break
    if i < 0:
        return out
    cur = VIS[vis[i][1]] if vis[i][1] < len(VIS) else VIS[0]
    nx = vis[i + 1] if i + 1 < len(vis) else None
    f = 0.0
    if nx is not None:
        left = nx[0] - tt
        if left < FADE:
            f = 1 - left / FADE
    nv = VIS[nx[1]] if nx is not None and nx[1] < len(VIS) else VIS[0]
    for j, k in enumerate(_MK):
        out[k] = max(out[k], cur[j] * (1 - f) + nv[j] * f)
    return out
