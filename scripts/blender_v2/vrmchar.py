# Model-agnostic VRM character: import, humanoid map (VRM 1.0 or 0.x), rest data, a pure-Python FK, hair chains
# from the spring-bone data, and body colliders fitted to the actual mesh (so long hair can't pass through the
# shoulders, chest or back whatever the model's proportions).
import math
import os
import re
import bpy
from mathutils import Matrix, Vector, Quaternion

import cast

EXPR = {
    # VRoid Fcl_* recipes (same as v1); models without them fall back to VRM expression names below
    'happy': {'Fcl_BRW_Joy': 0.6, 'Fcl_EYE_Joy': 0.35, 'Fcl_MTH_Joy': 0.55},
    'laugh': {'Fcl_BRW_Joy': 0.8, 'Fcl_EYE_Joy': 1.0, 'Fcl_MTH_Joy': 0.9},
    'sad': {'Fcl_BRW_Sorrow': 0.9, 'Fcl_EYE_Sorrow': 0.5, 'Fcl_MTH_Sorrow': 0.4},
    'surprised': {'Fcl_BRW_Surprised': 1.0, 'Fcl_EYE_Surprised': 0.8, 'Fcl_MTH_Surprised': 0.35},
    'relaxed': {'Fcl_BRW_Fun': 0.5, 'Fcl_EYE_Fun': 0.25, 'Fcl_MTH_Fun': 0.45},
    'angry': {'Fcl_BRW_Angry': 0.8, 'Fcl_EYE_Angry': 0.4, 'Fcl_MTH_Angry': 0.4},
    'embarrassed': {'Fcl_BRW_Sorrow': 0.6, 'Fcl_EYE_Joy': 0.45, 'Fcl_MTH_Fun': 0.4},
    'think': {'Fcl_BRW_Angry': 0.3, 'Fcl_BRW_Sorrow': 0.3},
}


def camel(snake):
    p = snake.split('_')
    return p[0] + ''.join(x.title() for x in p[1:])


class Char:
    def __init__(self, cid, coll_parent=None):
        import addon_utils
        addon_utils.enable('bl_ext.user_default.vrm', default_set=True)
        self.cid = cid
        self.cfg = cast.CAST[cid]
        before = set(bpy.data.objects)
        bpy.ops.import_scene.vrm(filepath=self.cfg['vrm'])
        new = [o for o in bpy.data.objects if o not in before]
        self.arm = [o for o in new if o.type == 'ARMATURE'][0]
        self.arm.name = cid
        self.arm.rotation_mode = 'XYZ'
        self.coll = bpy.data.collections.new(f'char_{cid}')
        (coll_parent or bpy.context.scene.collection).children.link(self.coll)
        for o in new:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            self.coll.objects.link(o)
            if o.type == 'EMPTY':
                o.hide_render = o.hide_viewport = True
        self.meshes = [o for o in new if o.type == 'MESH']
        for o in self.meshes:
            o.name = f'{cid}_{o.name.split(".")[0]}'
        ext = self.arm.data.vrm_addon_extension
        try:
            ext.spring_bone1.enable_animation = False     # we simulate hair ourselves (with colliders)
        except Exception:
            pass
        self.human = self._humanoid(ext)
        self.bones = self.arm.data.bones
        self.pb = self.arm.pose.bones
        for b in self.pb:
            b.rotation_mode = 'QUATERNION'
        # rest data (armature space)
        self.rest = {b.name: b.matrix_local.copy() for b in self.bones}
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in self.bones}
        self.order = []
        seen = set()

        def visit(b):
            self.order.append(b.name)
            for c in b.children:
                visit(c)
        for b in self.bones:
            if b.parent is None:
                visit(b)
        self.relrest = {}
        for n in self.order:
            p = self.parent[n]
            self.relrest[n] = (self.rest[p].inverted() @ self.rest[n]) if p else self.rest[n].copy()
        self.relrot = {n: m.to_quaternion() for n, m in self.relrest.items()}
        self.H = self.human          # humanName -> bone
        hb = lambda h: self.bones[self.H[h]].head_local
        self.hip_h = hb('hips').z
        self.ankle_h = hb('leftFoot').z
        self.leg = ((hb('leftLowerLeg') - hb('leftUpperLeg')).length, (hb('leftFoot') - hb('leftLowerLeg')).length)
        self.arm_len = ((hb('leftLowerArm') - hb('leftUpperArm')).length, (hb('leftHand') - hb('leftLowerArm')).length)
        # face mesh / shape keys
        self.face = None
        for o in self.meshes:
            sk = o.data.shape_keys
            if sk and any('MTH_A' in k.name or k.name.lower() in ('aa', 'a') for k in sk.key_blocks):
                self.face = o
        self.keys = {}
        if self.face:
            for kb in self.face.data.shape_keys.key_blocks:
                short = kb.name.split('Fcl_')[-1]
                self.keys['Fcl_' + short] = kb.name
        self.hair_mesh = [o for o in self.meshes if 'hair' in o.name.lower()]

    # ---------------------------------------------------------------- humanoid
    def _humanoid(self, ext):
        out = {}
        try:
            hb = ext.vrm1.humanoid.human_bones
            for n in dir(hb):
                if n.startswith('_') or n in ('bl_rna', 'rna_type'):
                    continue
                v = getattr(hb, n)
                if hasattr(v, 'node') and getattr(v.node, 'bone_name', ''):
                    out[camel(n)] = v.node.bone_name
        except Exception:
            pass
        if len(out) < 15:
            try:
                for h in ext.vrm0.humanoid.human_bones:
                    if h.node.bone_name:
                        out[h.bone] = h.node.bone_name
            except Exception:
                pass
        # VRM 1.0 calls the thumb chain metacarpal/proximal/distal; normalise names used by our code
        ren = {}
        for k, v in out.items():
            k2 = k.replace('UpperArm', 'UpperArm')
            ren[k2] = v
        return ren

    def b(self, human):
        return self.H.get(human)

    # ---------------------------------------------------------------- FK
    def fk(self, basis, hips_loc=None):
        """basis: {bone: Quaternion} local rotations (missing = identity). hips_loc: pose-space location of the
        root-most humanoid bone (hips), in the bone's rest frame. Returns {bone: Matrix4 armature-space}."""
        M = {}
        hips = self.H['hips']
        for n in self.order:
            q = basis.get(n)
            B = q.to_matrix().to_4x4() if q is not None else Matrix.Identity(4)
            if n == hips and hips_loc is not None:
                B = Matrix.Translation(hips_loc) @ B
            p = self.parent[n]
            M[n] = (M[p] @ self.relrest[n] @ B) if p else (self.relrest[n] @ B)
        return M

    def local_rot(self, n, R_world, M):
        """Local quaternion for bone n so that its armature-space rotation becomes R_world (Matrix3/Quat),
        given the parent's current armature matrix in M."""
        p = self.parent[n]
        Rp = M[p].to_quaternion() if p else Quaternion()
        Rw = R_world if isinstance(R_world, Quaternion) else R_world.to_quaternion()
        return self.relrot[n].inverted() @ Rp.inverted() @ Rw

    def apply(self, basis, hips_loc):
        hips = self.H['hips']
        for n, q in basis.items():
            self.pb[n].rotation_quaternion = q
        if hips_loc is not None:
            self.pb[hips].location = hips_loc

    def key_name(self, short):
        return self.keys.get(short)

    # ---------------------------------------------------------------- hair chains
    def hair_chains(self):
        """[(joint bone names root->tip, hit radius, stiffness, drag, gravity)] from VRM spring data
        (falls back to every bone chain with 'hair' in its name)."""
        chains = []
        ext = self.arm.data.vrm_addon_extension
        try:
            for sp in ext.spring_bone1.springs:
                js = [j for j in sp.joints if j.node.bone_name in self.bones]
                names = [j.node.bone_name for j in js]
                if not names or not any('hair' in n.lower() for n in names):
                    continue
                j0 = js[0]
                chains.append((names, max(j0.hit_radius, self.cfg.get('hair_hit_min', 0.02)), j0.stiffness, j0.drag_force, j0.gravity_power))
        except Exception:
            pass
        if not chains:
            for b in self.bones:
                if 'hair' in b.name.lower() and (b.parent is None or 'hair' not in b.parent.name.lower()):
                    names = [b.name]
                    c = b
                    while c.children:
                        c = c.children[0]
                        names.append(c.name)
                    chains.append((names, self.cfg.get('hair_hit_min', 0.02), 0.6, 0.4, 0.0))
        return chains

    # ---------------------------------------------------------------- colliders fitted to the body mesh
    def fit_colliders(self, margin=0.006):
        """Capsules (bone, p0, p1, r) in ARMATURE REST space; move with the bone's skinning matrix
        M[bone] @ rest[bone]^-1 at runtime."""
        import numpy as np
        humanset = set(self.H.values())
        owner = {}
        for n in self.order:                # map every non-humanoid, non-hair bone to its humanoid ancestor
            c = n
            while c and c not in humanset:
                c = self.parent[c]
            owner[n] = c
        pts = {}
        for o in self.meshes:
            if o in self.hair_mesh:
                continue
            names = {g.index: g.name for g in o.vertex_groups}
            mw = o.matrix_world
            for v in o.data.vertices:
                best, bw = None, 0.0
                for g in v.groups:
                    nm = names.get(g.group)
                    if nm and g.weight > bw and 'hair' not in nm.lower():
                        best, bw = nm, g.weight
                if best is None:
                    continue
                h = owner.get(best)
                if h:
                    pts.setdefault(h, []).append(tuple(mw @ v.co))
        H = self.H
        rev = {v: k for k, v in H.items()}
        cols = []

        def P(h):
            return np.array(pts.get(H.get(h), []), dtype=np.float32)

        def seg_r(a, b, X, q=88):
            ab = b - a
            t = np.clip(((X - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
            d = np.linalg.norm(X - (a + t[:, None] * ab), axis=1)
            return float(np.percentile(d, q))
        head = lambda h: np.array(self.bones[H[h]].head_local)
        # torso: horizontal (left-right) capsules per torso bone, sized to the cross-section incl. clothes/bust
        for h in ('hips', 'spine', 'chest', 'upperChest'):
            X = P(h)
            if h not in H or len(X) < 20:
                continue
            x0, x1 = np.percentile(X[:, 0], [4, 96])
            y0, y1 = np.percentile(X[:, 1], [3, 97])
            z0, z1 = np.percentile(X[:, 2], [10, 90])
            r = (y1 - y0) / 2 + margin
            cy, cz = (y0 + y1) / 2, (z0 + z1) / 2
            hw = max(0.0, (x1 - x0) / 2 - r * 0.85)
            cx = (x0 + x1) / 2
            for zz in ((cz,) if (z1 - z0) < r * 1.2 else (z0 + r * 0.6, z1 - r * 0.6)):
                cols.append((H[h], Vector((cx - hw, cy, zz)), Vector((cx + hw, cy, zz)), r))
        # neck
        if 'neck' in H:
            a, b = head('neck'), head('head')
            X = P('neck')
            r = (seg_r(a, b, X) if len(X) > 10 else 0.045) + margin
            cols.append((H['neck'], Vector(a), Vector(b), r))
        # head: sphere-ish capsule from the face/head verts
        X = P('head')
        if len(X) > 50:
            lo, hi = np.percentile(X, 2, axis=0), np.percentile(X, 98, axis=0)
            c = (lo + hi) / 2
            r = float(min(hi[0] - lo[0], hi[1] - lo[1]) / 2) + margin
            zc0, zc1 = max(lo[2] + r, c[2] - 0.02), max(lo[2] + r, hi[2] - r)
            cols.append((H['head'], Vector((c[0], c[1], zc0)), Vector((c[0], c[1], zc1)), r))
        for side in ('left', 'right'):
            ua, la, hd = f'{side}UpperArm', f'{side}LowerArm', f'{side}Hand'
            if ua in H:
                a, b = head(ua), head(la)
                r_ua = seg_r(a, b, P(ua)) + margin if len(P(ua)) > 10 else 0.05
                cols.append((H[ua], Vector(a), Vector(b), r_ua))
                # shoulder top: from the base of the neck out to the arm root, radius of the upper arm
                sh = f'{side}Shoulder'
                if sh in H:
                    s0 = head(sh)
                    cols.append((H[sh], Vector(s0 + np.array((0, 0, 0.0))), Vector(a), r_ua * 1.15))
            if la in H:
                a, b = head(la), head(hd)
                r = seg_r(a, b, P(la)) + margin if len(P(la)) > 10 else 0.035
                cols.append((H[la], Vector(a), Vector(b), r))
            ul, ll = f'{side}UpperLeg', f'{side}LowerLeg'
            if ul in H:
                a, b = head(ul), head(ll)
                r = seg_r(a, b, P(ul)) + margin if len(P(ul)) > 10 else 0.07
                cols.append((H[ul], Vector(a), Vector(b), r))
        self.colliders = cols
        return cols
