# Hair dynamics: the VRM spring-bone algorithm (UniVRM's verlet: inertia * (1 - drag) + stiffness toward the
# animated rest direction + gravity, length constraint) run at 72 Hz substeps, with collision against capsules
# fitted to the body (head, neck, shoulders, upper arms, chest, back, hips). Collisions test the joint and the
# segment midpoint, so a strand can't cut across a shoulder between two joints.
import math
from mathutils import Vector, Quaternion, Matrix


def closest_on_seg(p, a, b):
    ab = b - a
    L = ab.length_squared
    if L < 1e-12:
        return a
    t = max(0.0, min(1.0, (p - a).dot(ab) / L))
    return a + ab * t


class Hair:
    def __init__(self, char, colliders, substeps=3, gravity_min=0.06, stiff_mul=1.0, drag_add=0.0):
        self.c = char
        self.cols = colliders
        self.sub = substeps
        self.chains = []
        for names, hit, stiff, drag, grav in char.hair_chains():
            joints = []
            for i in range(len(names) - 1):
                b, nb = names[i], names[i + 1]
                rest_b = char.rest[b]
                child_local = rest_b.inverted() @ char.rest[nb].translation
                joints.append({'bone': b, 'axis': child_local.normalized(), 'len': child_local.length,
                               'cur': None, 'prev': None})
            if joints:
                self.chains.append({'joints': joints, 'hit': hit, 'stiff': stiff * stiff_mul,
                                    'drag': min(0.95, drag + drag_add), 'grav': max(grav, gravity_min),
                                    'root_parent': char.parent[names[0]]})
        self.prevP = None

    # collider world capsules for this frame
    def world_cols(self, W, M):
        out = []
        for (bone, p0, p1, r) in self.cols:
            S = W @ M[bone] @ self.c.rest[bone].inverted()
            out.append((S @ p0, S @ p1, r))
        return out

    def collide(self, pos, tail, L, hit, cols):
        for _ in range(2):
            moved = False
            for (a, b, r) in cols:
                rr = r + hit
                c = closest_on_seg(tail, a, b)
                d = tail - c
                if d.length < rr:
                    tail = c + (d.normalized() if d.length > 1e-6 else Vector((0, -1, 0))) * rr
                    moved = True
                mid = (pos + tail) * 0.5
                c = closest_on_seg(mid, a, b)
                d = mid - c
                if d.length < rr * 0.9:
                    push = (d.normalized() if d.length > 1e-6 else Vector((0, -1, 0))) * (rr * 0.9 - d.length)
                    tail = tail + push * 2.0
                    moved = True
            tail = pos + (tail - pos).normalized() * L
            if not moved:
                break
        return tail

    def step(self, W, M, init=False, warm=0):
        """W: armature object world matrix; M: armature-space bone matrices (from Char.fk) for this frame.
        Returns {bone: local quaternion} for the hair bones."""
        c = self.c
        parents = {}
        for ch in self.chains:
            p = ch['root_parent']
            Pw = W @ M[p]
            parents[p] = (Pw.translation.copy(), Pw.to_quaternion())
        cols = self.world_cols(W, M)
        if self.prevP is None or init:
            self.prevP = parents
            for ch in self.chains:
                self._reset(ch, parents[ch['root_parent']])
            for _ in range(warm):
                out = self._sim(parents, parents, cols, 1.0 / 72)
        dt = 1.0 / (24 * self.sub)
        out = None
        for s in range(self.sub):
            k = (s + 1) / self.sub
            interp = {}
            for p, (pos, q) in parents.items():
                pp, pq = self.prevP.get(p, (pos, q))
                interp[p] = (pp.lerp(pos, k), pq.slerp(q, k))
            out = self._sim(interp, parents, cols, dt)
        self.prevP = parents
        return out

    def _reset(self, ch, parent):
        pos, q = parent
        Pw = Matrix.Translation(pos) @ q.to_matrix().to_4x4()
        for j in ch['joints']:
            Bw = Pw @ self.c.relrest[j['bone']]
            tail = Bw @ (j['axis'] * j['len'])
            j['cur'] = tail.copy()
            j['prev'] = tail.copy()
            Pw = Bw

    def _sim(self, parents, _final, cols, dt):
        c = self.c
        out = {}
        g = Vector((0, 0, -1))
        for ch in self.chains:
            pos0, q0 = parents[ch['root_parent']]
            Ppos, Prot = pos0, q0
            for j in ch['joints']:
                b = j['bone']
                rel = c.relrest[b]
                pos = Ppos + Prot @ rel.translation
                R = Prot @ c.relrot[b]
                cur, prev = j['cur'], j['prev']
                nxt = cur + (cur - prev) * (1.0 - ch['drag']) + (R @ j['axis']) * (ch['stiff'] * dt) + g * (ch['grav'] * dt)
                nxt = pos + (nxt - pos).normalized() * j['len']
                nxt = self.collide(pos, nxt, j['len'], ch['hit'], cols)
                j['prev'] = cur
                j['cur'] = nxt
                Rn = (R @ j['axis']).rotation_difference(nxt - pos) @ R
                out[b] = c.relrot[b].inverted() @ Prot.inverted() @ Rn
                Ppos, Prot = pos, Rn
        return out

    def penetration(self, W, M, pts):
        """Diagnostics: how many of the world points `pts` are inside the (un-inflated) body capsules."""
        cols = self.world_cols(W, M)
        n = 0
        worst = 0.0
        for p in pts:
            for (a, b, r) in cols:
                d = (p - closest_on_seg(p, a, b)).length
                if d < r - 0.012:
                    n += 1
                    worst = max(worst, r - d)
                    break
        return n, worst
