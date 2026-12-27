# Two-bone IK in world/armature space + foot-contact detection and locking.
import math
from mathutils import Vector, Quaternion, Matrix


def two_bone(A, K, E, T, L1=None, L2=None):
    """Root A, mid joint K, end E (current), target T. Keeps the bend plane of the current pose (pole = K).
    Returns (dq_upper, dq_lower) world-space delta rotations to apply to the upper and lower bones."""
    L1 = L1 or (K - A).length
    L2 = L2 or (E - K).length
    d = T - A
    r = max(1e-4, min(d.length, (L1 + L2) * 0.9995, ))
    r = max(r, abs(L1 - L2) + 1e-3)
    dn = d.normalized()
    # pole: the current knee's offset from the A->T line
    pole = (K - A) - dn * (K - A).dot(dn)
    if pole.length < 1e-5:
        pole = (E - A).cross(dn).cross(dn) * -1
        if pole.length < 1e-5:
            pole = Vector((0, -1, 0)) - dn * dn.y
    pole.normalize()
    cos_a = (L1 * L1 + r * r - L2 * L2) / (2 * L1 * r)
    cos_a = max(-1.0, min(1.0, cos_a))
    a = math.acos(cos_a)
    Kn = A + (dn * math.cos(a) + pole * math.sin(a)) * L1
    En = A + dn * r
    dq1 = (K - A).rotation_difference(Kn - A)
    E1 = A + dq1 @ (E - A)
    dq2 = (E1 - Kn).rotation_difference(En - Kn)
    return dq1, dq2, Kn, En


def contacts(series, fps, speed=0.32, height=0.045, min_len=4):
    """series: list of world ankle positions per frame (floor at z_rest). Returns list of (f0, f1) planted ranges."""
    n = len(series)
    z0 = min(p.z for p in series)
    planted = []
    for i in range(n):
        a = series[max(0, i - 1)]
        b = series[min(n - 1, i + 1)]
        v = (b - a).length * fps / max(1, (min(n - 1, i + 1) - max(0, i - 1)))
        planted.append(v < speed and series[i].z < z0 + height)
    out = []
    i = 0
    while i < n:
        if planted[i]:
            j = i
            while j + 1 < n and planted[j + 1]:
                j += 1
            if j - i + 1 >= min_len:
                out.append((i, j))
            i = j + 1
        else:
            i += 1
    return out


def lock_targets(series, ranges, floor_z, blend=3):
    """Per-frame (target, weight) for one foot: inside a planted range the ankle is pinned at the range's mean
    position (z never below floor_z); weights ramp in/out over `blend` frames."""
    n = len(series)
    tgt = [None] * n
    w = [0.0] * n
    for (a, b) in ranges:
        m = Vector((0, 0, 0))
        for i in range(a, b + 1):
            m += series[i]
        m /= (b - a + 1)
        m.z = max(m.z, floor_z)
        for i in range(max(0, a - blend), min(n, b + blend + 1)):
            if i < a:
                k = 1 - (a - i) / (blend + 1)
            elif i > b:
                k = 1 - (i - b) / (blend + 1)
            else:
                k = 1.0
            k = k * k * (3 - 2 * k)
            if k > w[i]:
                w[i] = k
                tgt[i] = m.copy()
    return tgt, w
