# Minimal BVH reader + forward kinematics (mathutils only; runs inside Blender).
# Converts the BVH Y-up frame to Blender Z-up: (x, y, z)_bvh -> (x, -z, y). CMU/cgspeed files face +Z in BVH,
# which becomes -Y in Blender, the same way a VRM faces, so no extra yaw is needed.
import math
from mathutils import Matrix, Vector, Quaternion, Euler

C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))       # bvh -> blender basis
CI = C.inverted()


class Joint:
    def __init__(self, name, parent):
        self.name = name
        self.parent = parent
        self.offset = Vector()
        self.channels = []
        self.children = []
        self.end = None          # End Site offset
        self.ci = 0              # first channel index into a frame row


class BVH:
    def __init__(self, path):
        tok = open(path).read().split()
        self.joints = {}
        self.order = []
        i = 0
        stack = []
        nch = 0
        cur = None
        while tok[i] != 'MOTION':
            t = tok[i]
            if t in ('ROOT', 'JOINT'):
                j = Joint(tok[i + 1], stack[-1] if stack else None)
                if j.parent:
                    j.parent.children.append(j)
                self.joints[j.name] = j
                self.order.append(j)
                cur = j
                i += 2
            elif t == 'End':
                # End Site { OFFSET x y z }
                cur.end = Vector((float(tok[i + 4]), float(tok[i + 5]), float(tok[i + 6])))
                i += 8
            elif t == '{':
                stack.append(cur)
                i += 1
            elif t == '}':
                stack.pop()
                cur = stack[-1] if stack else None
                i += 1
            elif t == 'OFFSET':
                cur.offset = Vector((float(tok[i + 1]), float(tok[i + 2]), float(tok[i + 3])))
                i += 4
            elif t == 'CHANNELS':
                n = int(tok[i + 1])
                cur.channels = tok[i + 2:i + 2 + n]
                cur.ci = nch
                nch += n
                i += 2 + n
            else:
                i += 1
        i += 1
        self.nframes = int(tok[i + 1]); i += 2
        self.dt = float(tok[i + 2]); i += 3
        vals = tok[i:]
        self.frames = [[float(v) for v in vals[k * nch:(k + 1) * nch]] for k in range(self.nframes)]
        self.nch = nch
        self.root = self.order[0]
        self.fps = 1.0 / self.dt

    # ---------------------------------------------------------------- FK
    def local(self, j, row):
        loc = Vector(j.offset)
        rot = Matrix.Identity(3)
        for k, ch in enumerate(j.channels):
            v = row[j.ci + k]
            if ch == 'Xposition':
                loc.x = v
            elif ch == 'Yposition':
                loc.y = v
            elif ch == 'Zposition':
                loc.z = v
            elif ch.endswith('rotation'):
                rot = rot @ Matrix.Rotation(math.radians(v), 3, ch[0])
        return loc, rot

    def fk(self, row):
        """-> {name: (pos Vector, rot Matrix3)} in BLENDER axes (BVH units)."""
        out = {}
        self._raw = {}
        for j in self.order:
            loc, rot = self.local(j, row)
            if j.parent is None:
                P, R = loc, rot
            else:
                pp, pr = self._raw[j.parent.name]
                P = pp + pr @ loc
                R = pr @ rot
            self._raw[j.name] = (P, R)
        for n, (P, R) in self._raw.items():
            out[n] = (C @ P, C @ R @ CI)
        return out

    def pose(self, f):
        """FK at (fractional) source frame f with linear/slerp blending between frames."""
        f = max(0.0, min(self.nframes - 1.0, f))
        a = int(math.floor(f))
        b = min(self.nframes - 1, a + 1)
        t = f - a
        if t < 1e-4:
            return self.fk(self.frames[a])
        A = self.fk(self.frames[a])
        B = self.fk(self.frames[b])
        out = {}
        for n in A:
            pa, ra = A[n]
            pb, rb = B[n]
            q = ra.to_quaternion().slerp(rb.to_quaternion(), t)
            out[n] = (pa.lerp(pb, t), q.to_matrix())
        return out

    def rest(self):
        """Positions with all rotations zero (bind pose), Blender axes."""
        raw = {}
        for j in self.order:
            P = Vector(j.offset) if j.parent is None else raw[j.parent.name] + j.offset
            raw[j.name] = P
        return {n: C @ p for n, p in raw.items()}
