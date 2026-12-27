# BVH -> VRM retarget by world-space rotation transfer with rest-pose correction:
#   R_vrm(t) = G_bvh(t) @ O @ Rest_vrm,  O = rotation taking the VRM rest bone direction onto the BVH rest bone direction
# (so differing rest poses - CMU legs splay 20 deg, arm angles, foot pitch - don't leak into the motion).
# Hips translation is scaled by leg length so stride length matches the character; foot locking (ik.py) removes
# the remaining slide.
from mathutils import Quaternion, Vector, Matrix
import bvh as B

# humanBone: (bvh joint, bvh joint used as the 'child' for the rest direction or 'END')
CMU = {
    'hips': ('Hips', 'Spine'),
    'spine': ('LowerBack', 'Spine'),
    'chest': ('Spine', 'Spine1'),
    'upperChest': ('Spine1', 'Neck1'),
    'neck': ('Neck1', 'Head'),
    'head': ('Head', 'END'),
    'leftShoulder': ('LeftShoulder', 'LeftArm'), 'rightShoulder': ('RightShoulder', 'RightArm'),
    'leftUpperArm': ('LeftArm', 'LeftForeArm'), 'rightUpperArm': ('RightArm', 'RightForeArm'),
    'leftLowerArm': ('LeftForeArm', 'LeftHand'), 'rightLowerArm': ('RightForeArm', 'RightHand'),
    'leftHand': ('LeftHand', 'LeftHandIndex1'), 'rightHand': ('RightHand', 'RightHandIndex1'),
    'leftUpperLeg': ('LeftUpLeg', 'LeftLeg'), 'rightUpperLeg': ('RightUpLeg', 'RightLeg'),
    'leftLowerLeg': ('LeftLeg', 'LeftFoot'), 'rightLowerLeg': ('RightLeg', 'RightFoot'),
    'leftFoot': ('LeftFoot', 'LeftToeBase'), 'rightFoot': ('RightFoot', 'RightToeBase'),
    'leftToes': ('LeftToeBase', 'END'), 'rightToes': ('RightToeBase', 'END'),
}
# VRM child used for the rest direction of each human bone ('TAIL' = the Blender bone tail)
VRM_CHILD = {
    'hips': 'spine', 'spine': 'chest', 'chest': 'upperChest', 'upperChest': 'neck', 'neck': 'head', 'head': 'TAIL',
    'leftShoulder': 'leftUpperArm', 'rightShoulder': 'rightUpperArm', 'leftUpperArm': 'leftLowerArm',
    'rightUpperArm': 'rightLowerArm', 'leftLowerArm': 'leftHand', 'rightLowerArm': 'rightHand',
    'leftHand': 'leftMiddleProximal', 'rightHand': 'rightMiddleProximal',
    'leftUpperLeg': 'leftLowerLeg', 'rightUpperLeg': 'rightLowerLeg', 'leftLowerLeg': 'leftFoot',
    'rightLowerLeg': 'rightFoot', 'leftFoot': 'leftToes', 'rightFoot': 'rightToes', 'leftToes': 'TAIL', 'rightToes': 'TAIL',
}


class Retarget:
    def __init__(self, char, bvh, ref_time=0.4, mapping=CMU, smooth=1.5):
        self.c = char
        self.b = bvh
        self.smooth = smooth
        rest = bvh.rest()
        self.map = {}
        for h, (j, cj) in mapping.items():
            if h not in char.H or j not in bvh.joints:
                continue
            if cj == 'END':
                e = bvh.joints[j].end
                if e is None:
                    continue
                bd = B.C @ e
            else:
                bd = rest[cj] - rest[j]
            if bd.length < 1e-6:
                raise ValueError(f'zero-length rest direction for {h}: {j}->{cj}')
            vb = char.bones[char.H[h]]
            ch = VRM_CHILD.get(h)
            if ch == 'TAIL' or ch not in char.H:
                vd = vb.tail_local - vb.head_local
            else:
                vd = char.bones[char.H[ch]].head_local - vb.head_local
            O = vd.normalized().rotation_difference(bd.normalized())
            self.map[char.H[h]] = (j, O @ char.rest[char.H[h]].to_quaternion())
        # scale + ground from a standing reference frame
        P = bvh.pose(ref_time * bvh.fps)
        hip = P['Hips'][0]
        ank = (P['LeftFoot'][0] + P['RightFoot'][0]) / 2
        self.scale = (char.hip_h - char.ankle_h) / (hip.z - ank.z)
        self.ground = ank.z - char.ankle_h / self.scale
        self.hips_bone = char.H['hips']
        self.hips_rest = char.rest[self.hips_bone]

    def sample(self, t):
        """BVH pose at source time t (s), lightly smoothed (removes marker jitter)."""
        f = t * self.b.fps
        if self.smooth <= 0:
            return self.b.pose(f)
        ps = [self.b.pose(f + d) for d in (-self.smooth, 0.0, self.smooth)]
        out = {}
        for n in ps[1]:
            q0 = ps[1][n][1].to_quaternion()
            acc = Vector((0, 0, 0, 0))
            for w, p in zip((0.25, 0.5, 0.25), ps):
                q = p[n][1].to_quaternion()
                if q.dot(q0) < 0:
                    q = -q
                acc += Vector(q) * w
            pos = ps[0][n][0] * 0.25 + ps[1][n][0] * 0.5 + ps[2][n][0] * 0.25
            out[n] = (pos, Quaternion(acc).normalized())
        return out

    def hips_pos(self, P):
        """Armature-space hips position for a sampled BVH pose."""
        h = P['Hips'][0]
        return Vector((h.x * self.scale, h.y * self.scale, (h.z - self.ground) * self.scale))

    def pose(self, t, origin=None):
        """-> (basis {bone: local quat}, hips_loc (pose-space), world_rots {bone: quat})
        origin: BVH-space (x, y) that maps to the armature origin (so the clip can be placed in the set)."""
        P = self.sample(t)
        c = self.c
        basis = {}
        world = {}
        for n in c.order:
            p = c.parent[n]
            Rp = world[p] if p else Quaternion()
            if n in self.map:
                j, OR = self.map[n]
                Rw = P[j][1] @ OR
                basis[n] = c.relrot[n].inverted() @ Rp.inverted() @ Rw
                world[n] = Rw
            else:
                world[n] = Rp @ c.relrot[n]
        hp = self.hips_pos(P)
        if origin is not None:
            hp = hp - Vector((origin[0], origin[1], 0))
        hips_loc = self.hips_rest.inverted() @ hp
        return basis, hips_loc, world, P
