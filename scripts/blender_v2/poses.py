# Pose library (see rig.py for the rotation convention). Values are degrees; right side mirrors left unless given.
from rig import m

RELAX_FINGERS = {
    'Index1': (0, 12, 0), 'Index2': (0, 18, 0), 'Index3': (0, 10, 0),
    'Middle1': (0, 16, 0), 'Middle2': (0, 22, 0), 'Middle3': (0, 12, 0),
    'Ring1': (0, 20, 0), 'Ring2': (0, 26, 0), 'Ring3': (0, 14, 0),
    'Little1': (0, 24, 0), 'Little2': (0, 28, 0), 'Little3': (0, 16, 0),
    'Thumb1': (0, 0, -10), 'Thumb2': (0, 8, -10), 'Thumb3': (0, 10, 0),
}
FIST = {
    'Index1': (0, 70, 0), 'Index2': (0, 90, 0), 'Index3': (0, 60, 0),
    'Middle1': (0, 75, 0), 'Middle2': (0, 90, 0), 'Middle3': (0, 60, 0),
    'Ring1': (0, 80, 0), 'Ring2': (0, 90, 0), 'Ring3': (0, 60, 0),
    'Little1': (0, 85, 0), 'Little2': (0, 90, 0), 'Little3': (0, 60, 0),
    'Thumb1': (0, 15, -25), 'Thumb2': (0, 30, -10), 'Thumb3': (0, 30, 0),
}
POINT = dict(FIST, Index1=(0, 2, 0), Index2=(0, 4, 0), Index3=(0, 2, 0))
OPEN = {k: (0, v[1] * 0.3, v[2] * 0.5) for k, v in RELAX_FINGERS.items()}
GRIP = {  # flat hand pressed on a box side
    'Index1': (0, 8, 0), 'Index2': (0, 10, 0), 'Index3': (0, 6, 0),
    'Middle1': (0, 8, 0), 'Middle2': (0, 10, 0), 'Middle3': (0, 6, 0),
    'Ring1': (0, 10, 0), 'Ring2': (0, 12, 0), 'Ring3': (0, 6, 0),
    'Little1': (0, 12, 0), 'Little2': (0, 12, 0), 'Little3': (0, 6, 0),
    'Thumb1': (0, -10, -25), 'Thumb2': (0, 0, -5), 'Thumb3': (0, 5, 0),
}
PINCH = dict(RELAX_FINGERS, Index1=(0, 35, 0), Index2=(0, 45, 0), Thumb1=(0, 20, -35), Thumb2=(0, 25, -15), Thumb3=(0, 20, 0))


def hand(side, fingers):
    s = 'left' if side == 'L' else 'right'
    out = {}
    for k, v in fingers.items():
        out[f'{s}{k}'] = v if side == 'L' else m(*v)
    return out


def sym(**kw):
    """Build a pose from left-side keys (upperArm=…) mirrored to both sides; centre keys pass through."""
    out = {}
    for k, v in kw.items():
        if k in ('hips', 'spine', 'chest', 'upperChest', 'neck', 'head'):
            out[k] = v
        else:
            out['left' + k[0].upper() + k[1:]] = v
            out['right' + k[0].upper() + k[1:]] = m(*v)
    return out


def merge(*ps):
    out = {}
    for p in ps:
        out.update(p)
    return out


def L(**kw):
    return {'left' + k[0].upper() + k[1:]: v for k, v in kw.items()}


def R(**kw):
    """Right side given in LEFT-side convention (mirrored here)."""
    return {'right' + k[0].upper() + k[1:]: m(*v) for k, v in kw.items()}


# ---- base stances
IDLE = merge(
    sym(upperArm=(0, 72, -6), lowerArm=(0, 0, -12), hand=(-6, 0, 4), shoulder=(0, 4, 0),
        upperLeg=(0, 0, -2), lowerLeg=(2, 0, 0), foot=(-2, 0, 0)),
    {'spine': (2, 0, 0), 'chest': (-1, 0, 0), 'neck': (2, 0, 0), 'head': (-1, 0, 0)},
    hand('L', RELAX_FINGERS), hand('R', RELAX_FINGERS),
)
# hands loosely clasped in front (polite)
CLASP = merge(IDLE, sym(upperArm=(0, 66, -22), lowerArm=(0, 0, -62), hand=(0, 8, 8)))
# Zhou stance: slight paunchy lean back, hands relaxed
UNCLE = merge(IDLE, {'spine': (-3, 0, 0), 'chest': (2, 0, 0), 'neck': (8, 0, 0), 'head': (-4, 0, 0)},
              sym(upperArm=(0, 70, -4), lowerArm=(0, 0, -16)))
# carrying the box in front of the chest (box ~0.35 m wide)
CARRY = merge(IDLE, {'spine': (-5, 0, 0), 'chest': (-2, 0, 0)},
              sym(upperArm=(0, 66, -35), lowerArm=(0, -20, -40), hand=(-70, 0, -10), shoulder=(0, -2, 0)),
              hand('L', GRIP), hand('R', GRIP))
SURPRISED = merge(IDLE, {'spine': (-6, 0, 0), 'chest': (-4, 0, 0), 'head': (-6, 0, 0)},
                  sym(upperArm=(0, 50, -28), lowerArm=(0, 0, -95), hand=(-20, 0, 0), shoulder=(0, -8, 0)),
                  hand('L', OPEN), hand('R', OPEN))
# crouch over the box: leg values filled by IK at runtime (see anim.crouch)
CROUCH_ARMS = merge(sym(upperArm=(0, 66, -34), lowerArm=(0, 0, -46), hand=(-10, 0, 0)), {'spine': (12, 0, 0), 'chest': (6, 0, 0), 'neck': (4, 0, 0)})
SHRUG = merge(IDLE, sym(upperArm=(0, 64, -18), lowerArm=(0, 30, -80), hand=(-50, 0, 20), shoulder=(0, -14, 0)),
              {'head': (-2, 0, -8)}, hand('L', OPEN), hand('R', OPEN))
POINT_R = merge(IDLE, R(upperArm=(0, 35, -45), lowerArm=(0, 0, -20), hand=(0, 0, 0)), hand('R', POINT))
THINK = merge(UNCLE, R(upperArm=(0, 58, -30), lowerArm=(0, -10, -128), hand=(10, 0, -20)),
              L(upperArm=(0, 68, -28), lowerArm=(0, 0, -78), hand=(0, 0, 10)), {'head': (4, 0, 6)})
SCRATCH = merge(UNCLE, R(upperArm=(0, 10, -40), lowerArm=(0, -20, -140), hand=(20, 0, -10)), {'head': (2, -8, 0)})
LAUGH = merge(UNCLE, {'spine': (-6, 0, 0), 'chest': (-6, 0, 0), 'head': (-10, 0, 0)},
              sym(upperArm=(0, 66, -16), lowerArm=(0, 0, -40)))
NOD = {'neck': (10, 0, 0), 'head': (10, 0, 0)}
READ = merge(UNCLE, sym(upperArm=(0, 64, -32), lowerArm=(0, -14, -80), hand=(-75, 0, -15)),
             {'neck': (16, 0, 0), 'head': (16, 0, 0)}, hand('L', PINCH), hand('R', PINCH))
FACEPALM = merge(IDLE, R(upperArm=(0, 0, -60), lowerArm=(0, -30, -145), hand=(-20, 0, -30)), {'neck': (12, 0, 0), 'head': (14, 0, 0)},
                 hand('R', OPEN))
WAVE = merge(IDLE, R(upperArm=(0, -40, -20), lowerArm=(0, 0, -60), hand=(0, 0, 0)), hand('R', OPEN))
INVITE = merge(IDLE, sym(upperArm=(0, 60, -40), lowerArm=(0, 20, -55), hand=(-80, 0, 10)), hand('L', OPEN), hand('R', OPEN),
               {'spine': (4, 0, 0)})
CHEER = merge(IDLE, sym(upperArm=(0, 45, -30), lowerArm=(0, 0, -110), hand=(0, 0, 0)), hand('L', FIST), hand('R', FIST))
HANDS_TOGETHER = merge(IDLE, sym(upperArm=(0, 60, -38), lowerArm=(0, 0, -95), hand=(-80, 0, 30)), hand('L', OPEN), hand('R', OPEN))
OPEN_BOX = merge(UNCLE, sym(upperArm=(0, 55, -45), lowerArm=(0, 0, -40), hand=(30, 0, 0)), {'spine': (12, 0, 0), 'neck': (14, 0, 0), 'head': (10, 0, 0)},
                 hand('L', RELAX_FINGERS), hand('R', RELAX_FINGERS))
PLACE_BOX = merge(CARRY, {'spine': (20, 0, 0), 'chest': (6, 0, 0)}, sym(upperArm=(0, 46, -55), lowerArm=(0, -25, -30), hand=(-70, 0, -10)))
# seated at the table: thighs forward, knees bent, forearms resting toward the table
SIT = merge(IDLE, sym(upperLeg=(-88, 0, -4), lowerLeg=(86, 0, 0), foot=(-4, 0, 0)),
            sym(upperArm=(0, 62, -36), lowerArm=(0, 0, -70), hand=(-40, 0, 10)), {'spine': (-2, 0, 0), 'chest': (-2, 0, 0), 'neck': (0, 0, 0), 'head': (0, 0, 0)})
SIT_CHOPSTICKS = merge(SIT, R(upperArm=(0, 55, -40), lowerArm=(0, -5, -100), hand=(-30, 0, 0)), hand('R', PINCH))
