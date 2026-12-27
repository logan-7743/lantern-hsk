# The three sets, built from primitives at different X offsets so one timeline can cut between them:
#   hall18 (x=0)   cream corridor, 18th floor, door 1802 open, rainy window, the soaked parcel
#   hall8  (x=100) mint corridor, 8th floor, lift "8 ▼", door 802 (Uncle Zhou), shoe cabinet
#   home   (x=200) Xiaoyu's dining room: round table, pendant lamp, city lights
# Coordinates inside a set: corridor along X, back wall (doors) at y=+1.1 facing -Y, front wall y=-1.1.
import math
import bpy
from mathutils import Vector
import lib
import textures as tx
from lib import box, plane, cylinder, text, toon, emissive

OFF = {'hall18': 0.0, 'hall8': 100.0, 'home': 200.0}
W = 1.1          # half corridor width
H = 2.75         # ceiling
DOOR_W, DOOR_H = 0.92, 2.12

PAL = {
    'cream': dict(wall='#efe2cb', low='#b98f68', rail='#f6ecdc', skirt='#6e5038', shade='#b7a2b4'),
    'mint': dict(wall='#d3e4d6', low='#6f9483', rail='#eef5ef', skirt='#3e5a4e', shade='#9eb0bf'),
}


class SetBuilder:
    def __init__(self, key):
        self.key = key
        self.ox = OFF[key]
        self.coll = lib.collection(f'set_{key}')
        self.objs = []
        self.lights = []
        self.props = {}

    def P(self, x, y, z):
        return (x + self.ox, y, z)

    def add(self, o):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        self.coll.objects.link(o)
        self.objs.append(o)
        return o

    def box(self, name, size, loc, mat, **kw):
        return self.add(box(f'{self.key}_{name}', size, self.P(*loc), mat, **kw))

    def plane(self, name, w, h, loc, rot, mat):
        return self.add(plane(f'{self.key}_{name}', w, h, self.P(*loc), rot, mat))

    def cyl(self, name, r, h, loc, mat, **kw):
        return self.add(cylinder(f'{self.key}_{name}', r, h, self.P(*loc), mat, **kw))

    def text(self, name, body, size, loc, rot, mat, **kw):
        return self.add(text(f'{self.key}_{name}', body, size, self.P(*loc), rot, mat, **kw))

    def light(self, name, kind, loc, energy, color=(1, 1, 1), size=0.5, target=None, rot=None, spot=None, shadow=True):
        L = bpy.data.lights.new(f'{self.key}_{name}', kind)
        L.energy = energy
        L.color = color
        if kind == 'AREA':
            if isinstance(size, tuple):
                L.shape = 'RECTANGLE'
                L.size, L.size_y = size
            else:
                L.shape = 'SQUARE'
                L.size = size
        elif kind in ('POINT', 'SPOT'):
            L.shadow_soft_size = size
        if spot:
            L.spot_size = math.radians(spot)
            L.spot_blend = 0.6
        L.use_shadow = shadow
        o = bpy.data.objects.new(L.name, L)
        o.location = self.P(*loc)
        if target is not None:
            o.rotation_euler = lib.look_at_rot(o.location, self.P(*target))
        elif rot is not None:
            o.rotation_euler = [math.radians(a) for a in rot]
        self.add(o)
        self.lights.append(o)
        return o


def mats():
    M = {}
    M['floorTile'] = toon('floorTile', '#ffffff', shade='#8f8aa0', image=tx.tiles('img_tiles', base=(0.8, 0.76, 0.7), n=2), uv_scale=(1 / 1.2, 1 / 1.2))
    M['floorTileMint'] = toon('floorTileMint', '#ffffff', shade='#8f8aa0', image=tx.tiles('img_tiles2', base=(0.72, 0.74, 0.72), grout=(0.42, 0.44, 0.43), n=2, seed=4), uv_scale=(1 / 1.2, 1 / 1.2))
    M['woodFloor'] = toon('woodFloor', '#ffffff', shade='#9a8090', image=tx.wood('img_wood', base=(0.62, 0.42, 0.27)), uv_scale=(1 / 1.6, 1 / 1.6))
    M['ceiling'] = toon('ceiling', '#f4efe6', shade='#a9a2b6')
    M['doorWood'] = toon('doorWood', '#8a5a3a', shade='#6b4e5e')
    M['doorWoodDark'] = toon('doorWoodDark', '#5e3c28', shade='#4a3846')
    M['doorRed'] = toon('doorRed', '#8e3b2f', shade='#5e3346')
    M['steel'] = toon('steel', '#b9bec4', shade='#7d8294', step=0.5, soft=0.15)
    M['steelDark'] = toon('steelDark', '#6c7178', shade='#4b4f5c')
    M['brass'] = toon('brass', '#d2a85c', shade='#8f6b4a', step=0.35)
    M['black'] = toon('black', '#24201f', shade='#1b1820')
    M['plate'] = toon('plate', '#2d2926', shade='#221e24')
    M['plateText'] = emissive('plateText', '#f1d9a6', 0.9)
    M['white'] = toon('white', '#f3f1ec', shade='#b6b0c4')
    M['cardboard'] = toon('cardboard', '#ffffff', shade='#9a8496', image=tx.cardboard('img_cardboard'), uv_scale=(1 / 0.45, 1 / 0.45))
    M['cardboardDry'] = toon('cardboardDry', '#ffffff', shade='#9a8496', image=tx.cardboard('img_cardboard_dry', wet=False, seed=8), uv_scale=(1 / 0.45, 1 / 0.45))
    M['tape'] = toon('tape', '#c9a56e', shade='#8e7468', step=0.45)
    M['label'] = toon('label', '#ffffff', shade='#b9b4c6', image=tx.paper_stains('img_paper'))
    M['ink'] = toon('ink', '#1d2433', shade='#151a26')
    M['inkRed'] = toon('inkRed', '#c8372d', shade='#8c2c35')
    M['inkFaded'] = toon('inkFaded', '#a9b3c2', shade='#8e97a8')
    M['inkFaded2'] = toon('inkFaded2', '#c6ccd5', shade='#a3aab8')
    M['mat'] = toon('doormat', '#7c3a32', shade='#53303e')
    M['plant'] = toon('plant', '#4d8a4a', shade='#2f5a4f')
    M['pot'] = toon('pot', '#c8774f', shade='#8a5056')
    M['green'] = emissive('exitGreen', '#27c46b', 2.2)
    M['exitText'] = emissive('exitText', '#e9fff1', 2.5)
    M['lamp'] = emissive('lampPanel', '#fff2dc', 6.0)
    M['lampWarm'] = emissive('lampWarm', '#ffd6a0', 9.0)
    M['interior'] = toon('interior', '#e8c9a2', shade='#a88a8e')
    M['windowFrame'] = toon('windowFrame', '#e9e6df', shade='#9f9aae')
    M['cityImg'] = tx.city('img_city')
    M['city'] = emissive('city', '#ffffff', 1.0, image=M['cityImg'])
    M['board'] = toon('noticeBoard', '#c69c6d', shade='#8a6a68')
    M['paper1'] = toon('paper1', '#f6f1e3', shade='#b7b0c0')
    M['paper2'] = toon('paper2', '#ffe9a8', shade='#c0aa90')
    M['paper3'] = toon('paper3', '#cfe6f5', shade='#9fb0c6')
    M['meter'] = toon('meter', '#d9d6cf', shade='#9d99aa')
    M['lightSwitch'] = toon('switch', '#f6f4ef', shade='#b4afc0')
    M['red'] = toon('redBox', '#c53a2e', shade='#7e2d3a')
    M['tableWood'] = toon('tableWood', '#9a6440', shade='#6e4a58')
    M['cloth'] = toon('tablecloth', '#f1ead9', shade='#b9aebd')
    M['porcelain'] = toon('porcelain', '#f7f6f2', shade='#b5b8cc', step=0.38)
    M['blueRim'] = toon('blueRim', '#3c6fb4', shade='#2e4a80')
    M['dumpling'] = toon('dumpling', '#f6eedd', shade='#c9b1a6', step=0.36, soft=0.12)
    M['orange'] = toon('orange', '#f08a24', shade='#b34a3a', step=0.4)
    M['leaf'] = toon('leaf', '#3f8f45', shade='#2a5a46')
    M['curtain'] = toon('curtain', '#c9864f', shade='#8a5458')
    M['homeWall'] = toon('homeWall', '#f0dcc0', shade='#b39aa6')
    M['homeLow'] = toon('homeLow', '#a8794f', shade='#7a5a62')
    M['sofa'] = toon('sofa', '#6d86a3', shade='#4b5a7a')
    M['chop'] = toon('chopsticks', '#b5814f', shade='#7e5a54')
    M['teapot'] = toon('teapot', '#dfe9e4', shade='#9fb0b6')
    M['plastic'] = toon('container', '#eef6fa', shade='#aab8c8', alpha=0.35)
    M['lid'] = toon('lid', '#e74c3c', shade='#a3364a')
    M['vinegar'] = toon('vinegar', '#3a2216', shade='#24161a')
    M['note'] = toon('note', '#fff8e6', shade='#c9bfc4')
    M['noteInk'] = toon('noteInk', '#2a3550', shade='#1d2438')
    M['lantern'] = toon('lanternRed', '#d8342a', shade='#922a3c', emit='#ff4a2a', emit_strength=0.25)
    M['tassel'] = toon('tassel', '#e8b23c', shade='#a07040')
    M['rain'] = rain_mat(tx.rain('img_rain'))
    M['drops'] = drops_mat(tx.droplets('img_drops'))
    return M


def rain_mat(img):
    """Falling rain streaks: alpha texture scrolling downward (mapping offset keyed linearly)."""
    m = bpy.data.materials.new('rain')
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.name = 'RainMap'
    mp.inputs['Scale'].default_value = (2.0, 1.2, 1)
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 0.5
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = 0.2
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], tex.inputs['Vector'])
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(tex.outputs['Alpha'], mul.inputs[0])
    nt.links.new(mul.outputs[0], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.surface_render_method = 'BLENDED'
    # scroll: 1.6 image heights per second
    lib.bake_curve(nt, 'nodes["RainMap"].inputs[1].default_value', 1, [0, 4000], [0, 4000 / lib.FPS * 1.6], 'LINEAR')
    return m


def drops_mat(img):
    m = bpy.data.materials.new('glassDrops')
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.55, 0.65, 0.85, 1)
    em.inputs['Strength'].default_value = 0.3
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    am = nt.nodes.new('ShaderNodeMath')
    am.operation = 'MULTIPLY'
    am.inputs[1].default_value = 0.5
    nt.links.new(tex.outputs['Alpha'], am.inputs[0])
    nt.links.new(am.outputs[0], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.surface_render_method = 'BLENDED'
    return m


# ------------------------------------------------------------------ corridor pieces
def wall_with_holes(S, name, y, x0, x1, holes, pal, face, M, height=H):
    """A wall plane strip from x0..x1 at y with rectangular holes [(xc, w, z0, z1)], plus wainscot/rail/skirting
    built as thin boxes. face = -1 means the visible side faces -Y (back wall), +1 faces +Y (front wall)."""
    wallm = toon(f'{S.key}_{name}_wall', pal['wall'], shade=pal['shade'])
    lowm = toon(f'{S.key}_{name}_low', pal['low'], shade=pal['shade'])
    railm = toon(f'{S.key}_{name}_rail', pal['rail'], shade=pal['shade'])
    skirtm = toon(f'{S.key}_{name}_skirt', pal['skirt'], shade=pal['shade'])
    t = 0.12
    cy = y + (t / 2 if face < 0 else -t / 2)  # wall body extends away from the corridor
    # split into vertical spans around holes
    hs = sorted(holes, key=lambda h: h[0])
    xs = x0
    for (hc, hw, hz0, hz1) in hs + [(x1 + 10, 0, 0, 0)]:
        a, b = xs, min(hc - hw / 2, x1)
        if b - a > 0.005:
            S.box(f'{name}_seg{a:.2f}', (b - a, t, height), ((a + b) / 2, cy, height / 2), wallm)
            for (zz, hh, mm, pr) in ((0.06, 0.12, skirtm, 0.018), (0.5, 0.88, lowm, 0.008), (0.955, 0.06, railm, 0.022)):
                S.box(f'{name}_trim{a:.2f}_{zz}', (b - a, 2 * pr, hh), ((a + b) / 2, y, zz), mm)
        if hc < x1 + 5:
            # header above hole and sill below
            S.box(f'{name}_hdr{hc:.2f}', (hw, t, height - hz1), (hc, cy, (height + hz1) / 2), wallm)
            if hz0 > 0.01:
                S.box(f'{name}_sill{hc:.2f}', (hw, t, hz0), (hc, cy, hz0 / 2), wallm)
                S.box(f'{name}_sillLow{hc:.2f}', (hw, 0.03, min(hz0, 0.88)), (hc, y + (-(0.007) if face < 0 else 0.007), min(hz0, 0.88) / 2 + 0.06), lowm)
        xs = hc + hw / 2


def door_unit(S, M, x, y, label, open_deg=0.0, face=-1, leaf_mat=None, hinge='left', interior=True, plate=True):
    """Door frame + leaf in the back wall (face=-1) at x. Leaf hinge on the left/right; open_deg swings it inward.
    Returns the leaf pivot object (rotate its Z to open)."""
    fm = M['doorWoodDark']
    t = 0.07
    sgn = 1 if face < 0 else -1  # +1: wall interior is +Y
    S.box(f'jambL{label}', (t, 0.16, DOOR_H + t), (x - DOOR_W / 2 - t / 2, y, (DOOR_H + t) / 2), fm)
    S.box(f'jambR{label}', (t, 0.16, DOOR_H + t), (x + DOOR_W / 2 + t / 2, y, (DOOR_H + t) / 2), fm)
    S.box(f'head{label}', (DOOR_W + 2 * t, 0.16, t), (x, y, DOOR_H + t / 2), fm)
    # pivot
    hx = x - DOOR_W / 2 if hinge == 'left' else x + DOOR_W / 2
    piv = bpy.data.objects.new(f'{S.key}_doorPivot{label}', None)
    piv.location = S.P(hx, y + sgn * 0.02, 0)
    S.add(piv)
    lm = leaf_mat or M['doorRed']
    leaf = box(f'{S.key}_leaf{label}', (DOOR_W - 0.01, 0.05, DOOR_H - 0.01), (0, 0, 0), lm)
    S.add(leaf)
    leaf.parent = piv
    dx = DOOR_W / 2 if hinge == 'left' else -DOOR_W / 2
    leaf.location = (dx, 0, DOOR_H / 2)
    # panels + handle (children of the leaf)
    for (pz, ph) in ((1.5, 0.75), (0.55, 0.8)):
        p = box(f'{S.key}_panel{label}{pz}', (DOOR_W * 0.68, 0.012, ph), (0, -sgn * 0.031, pz - DOOR_H / 2), M['doorWoodDark'] if lm != M['doorWoodDark'] else M['doorWood'])
        S.add(p)
        p.parent = leaf
    hxl = -dx * 0.82
    for side in (-1, 1):
        hd = box(f'{S.key}_handle{label}{side}', (0.13, 0.03, 0.03), (hxl + (0.04 if hinge == 'left' else -0.04), side * 0.05, 1.02 - DOOR_H / 2), M['brass'])
        S.add(hd)
        hd.parent = leaf
    eye = cylinder(f'{S.key}_peep{label}', 0.012, 0.01, (0, -sgn * 0.03, 1.55 - DOOR_H / 2), M['brass'], rot=(90, 0, 0), verts=12)
    S.add(eye)
    eye.parent = leaf
    piv.rotation_euler = (0, 0, math.radians(open_deg * (1 if hinge == 'left' else -1) * sgn))
    if plate:
        S.box(f'plate{label}', (0.2, 0.015, 0.09), (x + DOOR_W / 2 + 0.22, y - sgn * 0.065, 1.55), M['plate'])
        S.text(f'plateT{label}', label, 0.06, (x + DOOR_W / 2 + 0.22, y - sgn * 0.075, 1.548), (90, 0, 0 if face < 0 else 180), M['plateText'], font='/System/Library/Fonts/Supplemental/Arial Bold.ttf')
    if interior:
        # warm room glimpsed through the door
        d = 2.0
        S.box(f'room{label}_floor', (2.4, d, 0.02), (x, y + sgn * (d / 2 + 0.08), 0.0), M['woodFloor'])
        S.box(f'room{label}_back', (2.4, 0.05, H), (x, y + sgn * (d + 0.1), H / 2), M['interior'])
        S.box(f'room{label}_l', (0.05, d, H), (x - 1.2, y + sgn * (d / 2 + 0.08), H / 2), M['interior'])
        S.box(f'room{label}_r', (0.05, d, H), (x + 1.2, y + sgn * (d / 2 + 0.08), H / 2), M['interior'])
        S.box(f'room{label}_c', (2.4, d, 0.05), (x, y + sgn * (d / 2 + 0.08), H), M['ceiling'])
        # shoe rack + coat silhouette
        S.box(f'room{label}_rack', (0.7, 0.3, 0.9), (x + 0.65, y + sgn * 0.5, 0.45), M['tableWood'])
        S.box(f'room{label}_coat', (0.35, 0.12, 0.8), (x - 0.75, y + sgn * 1.85, 1.3), M['sofa'])
        S.light(f'roomLight{label}', 'POINT', (x, y + sgn * 1.2, 2.2), 60, (1.0, 0.78, 0.5), size=0.3)
    return piv


def corridor(S, M, pal, doors, front_doors=(), window=None, x0=-6.5, x1=6.5, floor_mat='floorTile'):
    S.box('floor', (x1 - x0, 2 * W + 0.4, 0.04), ((x0 + x1) / 2, 0, -0.02), M[floor_mat])
    S.box('ceil', (x1 - x0, 2 * W + 0.4, 0.04), ((x0 + x1) / 2, 0, H + 0.02), M['ceiling'])
    holes = [(d['x'], DOOR_W + 0.14, 0, DOOR_H + 0.07) for d in doors]
    wall_with_holes(S, 'back', W, x0, x1, holes + [h for h in S.props.get('back_extra_holes', [])], pal, -1, M)
    fholes = [(d['x'], DOOR_W + 0.14, 0, DOOR_H + 0.07) for d in front_doors]
    if window:
        fholes.append((window['x'], window['w'], window['z0'], window['z1']))
    wall_with_holes(S, 'front', -W, x0, x1, fholes, pal, 1, M)
    # end walls
    S.box('endL', (0.1, 2 * W, H), (x0, 0, H / 2), toon(f'{S.key}_end', pal['wall'], shade=pal['shade']))
    S.box('endR', (0.1, 2 * W, H), (x1, 0, H / 2), toon(f'{S.key}_end2', pal['wall'], shade=pal['shade']))
    # ceiling lamps + lights
    for lx in (-4.2, -1.0, 2.2, 5.4):
        if x0 < lx < x1:
            S.box(f'lamp{lx}', (0.55, 0.55, 0.03), (lx, 0, H - 0.015), M['lamp'])
            S.box(f'lampRim{lx}', (0.6, 0.6, 0.02), (lx, 0, H - 0.005), M['white'])
    for d in front_doors:
        door_unit(S, M, d['x'], -W, d['label'], face=1, interior=False, leaf_mat=d.get('mat'))


def window_unit(S, M, x, y, w, z0, z1, face=1):
    """Window in a wall at y (face=+1: wall is the front wall, outside is -Y)."""
    fm = M['windowFrame']
    out = -1 if face > 0 else 1
    h = z1 - z0
    t = 0.06
    S.box('winTop', (w + 0.1, 0.14, t), (x, y, z1 + t / 2), fm)
    S.box('winBot', (w + 0.18, 0.22, 0.05), (x, y + 0.04 * face, z0 - 0.025), fm)
    S.box('winL', (t, 0.14, h), (x - w / 2 - t / 2, y, (z0 + z1) / 2), fm)
    S.box('winR', (t, 0.14, h), (x + w / 2 + t / 2, y, (z0 + z1) / 2), fm)
    S.box('winMid', (0.045, 0.1, h), (x, y, (z0 + z1) / 2), fm)
    S.box('winBar', (w, 0.08, 0.035), (x, y, z0 + h * 0.62), fm)
    # glass droplets + falling rain + the city
    S.plane('drops', w, h, (x, y + out * 0.01, (z0 + z1) / 2), (90, 0, 0 if face > 0 else 180), M['drops'])
    for i, dd in enumerate((0.6, 1.6)):
        S.plane(f'rain{i}', w * (2.2 + i), h * 2.2, (x + 0.3 * i, y + out * dd, (z0 + z1) / 2 + 0.2), (90, 0, 0 if face > 0 else 180), M['rain'])
    S.plane('city', 26, 9.5, (x, y + out * 9.0, 2.2), (90, 0, 0 if face > 0 else 180), M['city'])
    # cool light from outside
    S.light('winLight', 'AREA', (x, y + out * 0.3, (z0 + z1) / 2), 35, (0.55, 0.66, 1.0), size=(w, h), target=(x, y - out * 2, 0.9))


def notice_board(S, M, x, y, face=-1):
    sg = 1 if face < 0 else -1
    S.box('board', (0.9, 0.025, 0.6), (x, y - sg * 0.02, 1.55), M['board'])
    import random
    rnd = random.Random(int(abs(x) * 100))
    for i in range(6):
        px, pz = x - 0.32 + (i % 3) * 0.3 + rnd.uniform(-0.04, 0.04), 1.68 - (i // 3) * 0.27 + rnd.uniform(-0.03, 0.03)
        S.box(f'paper{i}', (0.2 + rnd.uniform(-0.03, 0.03), 0.006, 0.22), (px, y - sg * 0.036, pz), M[f'paper{1 + i % 3}'], rot=(0, rnd.uniform(-6, 6), 0))
    S.text('boardTitle', '通知', 0.05, (x, y - sg * 0.04, 1.81), (90, 0, 0 if face < 0 else 180), M['inkRed'])


def exit_sign(S, M, x, y, face=-1):
    sg = 1 if face < 0 else -1
    S.box('exitBox', (0.36, 0.04, 0.14), (x, y - sg * 0.03, 2.4), M['green'])
    S.text('exitT', '安全出口', 0.055, (x + 0.03, y - sg * 0.052, 2.4), (90, 0, 0 if face < 0 else 180), M['exitText'])


def plant(S, M, x, y):
    S.cyl('pot', 0.15, 0.3, (x, y, 0), M['pot'], r2=0.18)
    import random
    r = random.Random(3)
    for i in range(9):
        a = i / 9 * 2 * math.pi
        lf = cylinder(f'{S.key}_leaf{i}', 0.03, 0.55 + r.uniform(0, 0.2), S.P(x, y, 0.28), M['plant'], verts=6, r2=0.005,
                      rot=(math.degrees(0.35) * math.cos(a) * 1.4, math.degrees(0.35) * math.sin(a) * 1.4, 0))
        lf.scale = (2.2, 0.5, 1)
        S.add(lf)


# ------------------------------------------------------------------ the parcel
def parcel(S, M, loc, name='parcel', wet=True, label=True, flaps=False):
    """Returns an empty 'parcel root'. Box 0.42 x 0.32 x 0.28; label on the top face; optional animated flaps."""
    bw, bd, bh = 0.42, 0.32, 0.28
    root = bpy.data.objects.new(f'{S.key}_{name}', None)
    root.location = S.P(*loc)
    root.empty_display_size = 0.2
    S.add(root)
    cm = M['cardboard'] if wet else M['cardboardDry']
    parts = []
    if not flaps:
        b = box(f'{S.key}_{name}_body', (bw, bd, bh), (0, 0, bh / 2), cm, bevel=0.006)
        parts.append(b)
        tp = box(f'{S.key}_{name}_tape', (0.06, bd + 0.004, 0.003), (0, 0, bh + 0.001), M['tape'])
        parts.append(tp)
        tp2 = box(f'{S.key}_{name}_tapeF', (0.06, 0.003, 0.09), (0, -bd / 2 - 0.001, bh - 0.045), M['tape'])
        parts.append(tp2)
    else:
        # open-able box: 4 walls + bottom + 2 long flaps hinged on the long edges
        th = 0.008
        parts += [box(f'{S.key}_{name}_bot', (bw, bd, th), (0, 0, th / 2), cm),
                  box(f'{S.key}_{name}_wF', (bw, th, bh), (0, -bd / 2, bh / 2), cm),
                  box(f'{S.key}_{name}_wB', (bw, th, bh), (0, bd / 2, bh / 2), cm),
                  box(f'{S.key}_{name}_wL', (th, bd, bh), (-bw / 2, 0, bh / 2), cm),
                  box(f'{S.key}_{name}_wR', (th, bd, bh), (bw / 2, 0, bh / 2), cm)]
        for side in (-1, 1):
            hinge = bpy.data.objects.new(f'{S.key}_{name}_hinge{side}', None)
            hinge.location = (0, side * bd / 2, bh)
            S.add(hinge)
            hinge.parent = root
            fl = box(f'{S.key}_{name}_flap{side}', (bw - 0.004, bd / 2, th), (0, -side * bd / 4, 0), cm)
            S.add(fl)
            fl.parent = hinge
            lib.add_outline(fl, 0.004)
            S.props[f'{name}_hinge{side}'] = hinge
            if side == -1 and label:
                _label(S, M, fl, (0.0, -side * bd / 4 + 0.0, th / 2 + 0.0015), small=True)
        # interior: plastic container of dumplings + the note
        cont = box(f'{S.key}_{name}_cont', (bw - 0.05, bd - 0.05, 0.1), (0, 0, 0.06), M['plastic'])
        parts.append(cont)
        lid = box(f'{S.key}_{name}_lid', (bw - 0.045, bd - 0.045, 0.012), (0, 0, 0.115), M['lid'])
        lid.scale = (1, 1, 1)
        parts.append(lid)
        dumplings(S, M, root, (0, 0, 0.012), (bw - 0.08, bd - 0.08), name)
    for p in parts:
        S.add(p)
        p.parent = root
        lib.add_outline(p, 0.004)
    if label and not flaps:
        _label(S, M, root, (0.0, 0.0, bh + 0.0035))
    return root


def _label(S, M, parent, loc, small=False):
    """Shipping label: 快递 EXPRESS header, sender 周 (big, readable), address with the '1' washed out of 1802."""
    k = S.key
    lw, lh = (0.2, 0.15) if small else (0.24, 0.17)
    objs = []
    paper = plane(f'{k}_label', lw, lh, (0, 0, 0), (0, 0, 0), M['label'])
    objs.append(paper)
    hdr = plane(f'{k}_labelHdr', lw, lh * 0.2, (0, lh * 0.4, 0.0006), (0, 0, 0), M['inkRed'])
    objs.append(hdr)
    f_bold = '/System/Library/Fonts/STHeiti Medium.ttc'
    f_hand = '/System/Library/Fonts/Supplemental/Songti.ttc'
    s = lw / 0.24
    objs.append(text(f'{k}_lt1', '快递 EXPRESS', 0.026 * s, (0, lh * 0.4, 0.0012), (0, 0, 0), M['white'], font=f_bold))
    objs.append(text(f'{k}_lt2', '寄件人', 0.014 * s, (-lw * 0.36, lh * 0.18, 0.0012), (0, 0, 0), M['inkFaded']))
    objs.append(text(f'{k}_lt3', '周', 0.06 * s, (-lw * 0.12, lh * 0.08, 0.0012), (0, 0, 0), M['ink'], font=f_hand))
    objs.append(text(f'{k}_lt4', '收件人', 0.014 * s, (-lw * 0.36, -lh * 0.12, 0.0012), (0, 0, 0), M['inkFaded']))
    objs.append(text(f'{k}_lt5', '幸福小区 3栋', 0.016 * s, (-lw * 0.16, -lh * 0.12, 0.0012), (0, 0, 0), M['inkFaded2'], align='LEFT'))
    objs.append(text(f'{k}_lt6', '1', 0.05 * s, (-lw * 0.02, -lh * 0.32, 0.0012), (0, 0, 0), M['inkFaded2'], font=f_hand))
    objs.append(text(f'{k}_lt7', '802', 0.05 * s, (lw * 0.17, -lh * 0.32, 0.0012), (0, 0, 0), M['ink'], font=f_hand))
    objs.append(text(f'{k}_lt8', '☂', 0.03 * s, (lw * 0.38, lh * 0.1, 0.0012), (0, 0, 0), M['inkFaded']))
    for o in objs:
        S.add(o)
        lp = o.location.copy()
        o.parent = parent
        o.location = Vector(loc) + lp
        o.rotation_euler = (0, 0, 0)
    return objs


def dumplings(S, M, parent, base, area, name):
    import random
    r = random.Random(5)
    nx, ny = 4, 3
    for i in range(nx):
        for j in range(ny):
            x = -area[0] / 2 + (i + 0.5) * area[0] / nx
            y = -area[1] / 2 + (j + 0.5) * area[1] / ny
            d = dumpling_mesh(f'{S.key}_{name}_dump{i}{j}', M['dumpling'])
            S.add(d)
            d.parent = parent
            d.location = (base[0] + x + r.uniform(-0.006, 0.006), base[1] + y, base[2] + 0.012)
            d.rotation_euler = (0, 0, math.radians(r.uniform(-25, 25)))
            d.scale = (1.0, 1.0, 1.0)


def dumpling_mesh(name, mat, size=1.0):
    """Half-moon dumpling with a crimped ridge (lathe-free: deformed UV sphere)."""
    me = bpy.data.meshes.new(name)
    vs, fs = [], []
    nu, nv = 16, 8
    L, R, Hh = 0.045 * size, 0.022 * size, 0.022 * size
    for i in range(nu + 1):
        u = i / nu  # along the crescent
        a = (u - 0.5) * math.pi * 0.9
        cx, cy = math.sin(a) * L * 0.55, (1 - math.cos(a)) * L * 0.35
        rr = R * math.sin(math.pi * (0.08 + 0.84 * u))
        for j in range(nv + 1):
            v = j / nv * math.pi  # half circle over the top
            ridge = 1 + 0.12 * math.sin(i * 2.4) * (abs(math.cos(v)) < 0.25)
            px = cx
            py = cy + math.cos(v) * rr
            pz = math.sin(v) * rr * (Hh / R) * ridge + (0.004 if 0.4 < j / nv < 0.6 else 0)
            vs.append((px, py, pz))
    for i in range(nu):
        for j in range(nv):
            a = i * (nv + 1) + j
            fs.append((a, a + nv + 1, a + nv + 2, a + 1))
    me.from_pydata(vs, [], fs)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    lib.add_outline(o, 0.0015)
    return o


def note_prop(S, M, name='note'):
    """Folded note from Mum (two leaves), handwritten lines."""
    root = bpy.data.objects.new(f'{S.key}_{name}', None)
    S.add(root)
    p = plane(f'{S.key}_{name}_paper', 0.15, 0.1, (0, 0, 0), (0, 0, 0), M['note'])
    S.add(p)
    p.parent = root
    lib.add_outline(p, 0.0015)
    t = text(f'{S.key}_{name}_txt', '小雨：\n天冷了，\n记得多穿衣服。\n            妈妈', 0.0125, (-0.064, 0.0, 0.0008), (0, 0, 0), M['noteInk'],
             align='LEFT', font='/System/Library/Fonts/Supplemental/Songti.ttc')
    S.add(t)
    t.parent = root
    p2 = plane(f'{S.key}_{name}_back', 0.15, 0.1, (0, 0, -0.0008), (180, 0, 0), M['note'])
    S.add(p2)
    p2.parent = root
    return root


# ------------------------------------------------------------------ sets
def build_hall18(M):
    S = SetBuilder('hall18')
    pal = PAL['cream']
    doors = [{'x': -3.6, 'label': '1801'}, {'x': 0.0, 'label': '1802'}, {'x': 3.6, 'label': '1803'}]
    corridor(S, M, pal, doors, front_doors=[{'x': 4.4, 'label': '1804', 'mat': M['doorWood']}],
             window={'x': -1.7, 'w': 1.5, 'z0': 0.9, 'z1': 2.25})
    window_unit(S, M, -1.7, -W, 1.5, 0.9, 2.25, face=1)
    S.props['door1802'] = door_unit(S, M, 0.0, W, '1802', open_deg=0.0, hinge='left')
    door_unit(S, M, -3.6, W, '1801', interior=False, leaf_mat=M['doorWood'])
    door_unit(S, M, 3.6, W, '1803', interior=False)
    S.box('doormat', (0.75, 0.5, 0.012), (0.0, W - 0.33, 0.006), M['mat'], bevel=0.004)
    notice_board(S, M, 1.85, W)
    exit_sign(S, M, -5.2, W)
    plant(S, M, -2.75, -W + 0.3)
    S.box('meter', (0.5, 0.12, 0.7), (-5.0, -W + 0.06, 1.6), M['meter'])
    S.box('switch', (0.08, 0.02, 0.12), (0.75, W - 0.01, 1.3), M['lightSwitch'])
    S.box('fireBox', (0.55, 0.16, 0.75), (5.6, -W + 0.08, 0.7), M['red'])
    S.text('fireT', '消防栓', 0.07, (5.6, -W + 0.165, 0.85), (90, 0, 180), M['white'])
    # parcel at the door
    S.props['parcel'] = parcel(S, M, (0.08, 0.5, 0.012), 'parcel', wet=True)
    S.props['parcel'].rotation_euler = (0, 0, math.radians(8))
    # lights: warm ceiling, cool window, warm spill from 1802
    for lx in (-4.2, -1.0, 2.2, 5.4):
        S.light(f'ceil{lx}', 'AREA', (lx, 0, H - 0.05), 50, (1.0, 0.86, 0.68), size=0.6, rot=(0, 0, 0))
    S.light('fill', 'AREA', (1.5, -0.6, 1.6), 25, (0.75, 0.8, 1.0), size=2.0, target=(0, 0.8, 1.0), shadow=False)
    return S


def build_hall8(M):
    S = SetBuilder('hall8')
    pal = PAL['mint']
    doors = [{'x': -2.1, 'label': '801'}, {'x': 1.2, 'label': '802'}]
    S.props['back_extra_holes'] = [(-4.3, 1.1, 0, 2.15)]
    corridor(S, M, pal, doors, window={'x': -0.4, 'w': 1.3, 'z0': 0.95, 'z1': 2.2}, x0=-6.0, x1=5.0, floor_mat='floorTileMint')
    window_unit(S, M, -0.4, -W, 1.3, 0.95, 2.2, face=1)
    door_unit(S, M, -2.1, W, '801', interior=False, leaf_mat=M['doorWood'])
    S.props['door802'] = door_unit(S, M, 1.2, W, '802', open_deg=0.0, hinge='right', leaf_mat=M['doorRed'])
    # lift: steel doors, frame, display "8 ▼", call buttons
    lx = -4.3
    S.box('liftFrame', (1.25, 0.18, 2.3), (lx, W + 0.02, 1.15), M['steelDark'])
    S.box('liftDoorL', (0.5, 0.05, 2.1), (lx - 0.255, W - 0.08, 1.05), M['steel'])
    S.box('liftDoorR', (0.5, 0.05, 2.1), (lx + 0.255, W - 0.08, 1.05), M['steel'])
    S.box('liftDisp', (0.32, 0.03, 0.14), (lx, W - 0.09, 2.42), M['black'])
    S.text('liftNum', '8 ▼', 0.08, (lx, W - 0.106, 2.42), (90, 0, 0), emissive('liftRed', '#ff5a3c', 3.0), font='/System/Library/Fonts/Supplemental/Arial Bold.ttf')
    S.box('liftBtn', (0.1, 0.03, 0.2), (lx + 0.8, W - 0.02, 1.2), M['steel'])
    S.cyl('liftBtnD', 0.018, 0.012, (lx + 0.8, W - 0.035, 1.16), emissive('btnGlow', '#ffd38a', 2), rot=(90, 0, 0), verts=12)
    S.text('liftFloor', '8F', 0.16, (lx + 0.95, W - 0.01, 2.0), (90, 0, 0), M['ink'], font='/System/Library/Fonts/Supplemental/Arial Bold.ttf')
    # shoe cabinet beside 802 (the box gets put here)
    S.box('cabinet', (0.62, 0.34, 0.86), (0.33, W - 0.18, 0.43), M['tableWood'], bevel=0.01)
    S.box('cabTop', (0.66, 0.37, 0.03), (0.33, W - 0.185, 0.875), M['doorWoodDark'], bevel=0.005)
    for i, dx in enumerate((-0.15, 0.15)):
        S.box(f'cabDoor{i}', (0.28, 0.01, 0.76), (0.33 + dx, W - 0.355, 0.43), M['doorWood'])
        S.box(f'cabKnob{i}', (0.02, 0.02, 0.06), (0.33 + dx - (0.1 if dx > 0 else -0.1), W - 0.365, 0.6), M['brass'])
    S.cyl('vase', 0.04, 0.16, (0.12, W - 0.15, 0.89), M['porcelain'], r2=0.03)
    S.box('doormat', (0.75, 0.5, 0.012), (1.2, W - 0.33, 0.006), M['mat'], bevel=0.004)
    # chunlian couplets + 福 on Zhou's door (reads as a long-time resident)
    red = toon('chunlian', '#c4281f', shade='#86243a')
    gold = toon('gold', '#f2c14e', shade='#b0884a')
    for i, (x, w) in enumerate(((1.2 - DOOR_W / 2 - 0.2, 0.15), (1.2 + DOOR_W / 2 + 0.2, 0.15))):
        S.box(f'couplet{i}', (w, 0.006, 1.2), (x, W - 0.09, 1.35), red)
    S.box('couplet_top', (0.7, 0.006, 0.16), (1.2, W - 0.09, 2.32), red)
    S.text('couplet_topT', '万事如意', 0.085, (1.2, W - 0.095, 2.32), (90, 0, 0), gold, font='/System/Library/Fonts/Supplemental/Songti.ttc')
    for i, x in enumerate((1.2 - DOOR_W / 2 - 0.2, 1.2 + DOOR_W / 2 + 0.2)):
        S.text(f'couplet{i}T', '\n'.join('天天开心' if i else '岁岁平安'), 0.095, (x, W - 0.095, 1.35), (90, 0, 0), gold, font='/System/Library/Fonts/Supplemental/Songti.ttc')
    leaf = bpy.data.objects['hall8_leaf802']
    fu = S.box('fuDiamond', (0.26, 0.006, 0.26), (0, 0, 0), red, rot=(0, 45, 0))
    fu.parent = leaf
    fu.location = (0, -0.04, 0.45)
    fut = S.text('fuT', '福', 0.15, (0, 0, 0), (90, 0, 0), gold, font='/System/Library/Fonts/Supplemental/Songti.ttc')
    fut.parent = leaf
    fut.location = (0, -0.045, 0.44)
    notice_board(S, M, -3.0, -W, face=1)
    exit_sign(S, M, 3.8, W)
    S.box('meter', (0.5, 0.12, 0.7), (3.4, -W + 0.06, 1.6), M['meter'])
    plant(S, M, -1.45, -W + 0.32)
    # Zhou's parcel (open-able copy) and the note
    S.props['parcel'] = parcel(S, M, (0.33, W - 0.18, 0.89), 'parcel', wet=True, flaps=True)
    S.props['note'] = note_prop(S, M)
    for lx in (-4.2, -1.0, 2.2):
        S.light(f'ceil{lx}', 'AREA', (lx, 0, H - 0.05), 50, (1.0, 0.9, 0.75), size=0.6, rot=(0, 0, 0))
    S.light('fill', 'AREA', (0.5, -0.8, 1.6), 25, (0.8, 0.85, 1.0), size=2.0, target=(0.5, 0.8, 1.0), shadow=False)
    return S


def build_home(M):
    S = SetBuilder('home')
    # room 6 x 4.4, window wall at y=+1.9
    S.box('floor', (7, 5, 0.04), (0, 0, -0.02), M['woodFloor'])
    S.box('ceil', (7, 5, 0.04), (0, 0, H + 0.02), M['ceiling'])
    wall = M['homeWall']
    pal = dict(wall='#f0dcc0', low='#a8794f', rail='#f6e7d3', skirt='#6e4a33', shade='#b39aa6')
    holes = [(0.2, 2.6, 0.55, 2.3)]
    wall_with_holes(S, 'win', 1.9, -3.5, 3.5, holes, pal, -1, M)
    S.box('wallL', (0.1, 5, H), (-3.0, 0, H / 2), wall)
    S.box('wallR', (0.1, 5, H), (3.0, 0, H / 2), wall)
    S.box('wallF', (7, 0.1, H), (0, -2.4, H / 2), wall)
    # big window: frame + mullions + city
    fm = M['windowFrame']
    x, w, z0, z1, y = 0.2, 2.6, 0.55, 2.3, 1.9
    S.box('wTop', (w + 0.1, 0.14, 0.06), (x, y, z1 + 0.03), fm)
    S.box('wBot', (w + 0.2, 0.25, 0.05), (x, y - 0.04, z0 - 0.025), fm)
    for i in range(4):
        S.box(f'wMul{i}', (0.05, 0.1, z1 - z0), (x - w / 2 + i * w / 3, y, (z0 + z1) / 2), fm)
    S.plane('drops', w, z1 - z0, (x, y + 0.02, (z0 + z1) / 2), (90, 0, 180), M['drops'])
    S.plane('city', 30, 11, (x, y + 10, 2.2), (90, 0, 180), M['city'])
    # curtains (folded: a row of thin cylinders)
    for side in (-1, 1):
        for i in range(6):
            cx = x + side * (w / 2 + 0.1 + i * 0.07)
            S.cyl(f'curt{side}{i}', 0.05, z1 - z0 + 0.5, (cx, y - 0.12, z0 - 0.3), M['curtain'], verts=10)
    # table, cloth, chairs
    T = (0.0, 0.0)
    S.cyl('tableTop', 0.62, 0.04, (T[0], T[1], 0.72), M['tableWood'], verts=48)
    S.cyl('cloth', 0.64, 0.012, (T[0], T[1], 0.76), M['cloth'], verts=48)
    S.cyl('tableLeg', 0.06, 0.72, (T[0], T[1], 0.0), M['tableWood'], verts=16)
    S.cyl('tableFoot', 0.3, 0.03, (T[0], T[1], 0.0), M['tableWood'], verts=24)
    for i, cx in enumerate((-0.84, 0.84)):
        s = -1 if cx < 0 else 1
        S.box(f'seat{i}', (0.42, 0.42, 0.05), (cx, 0, 0.46), M['tableWood'], bevel=0.01)
        S.box(f'back{i}', (0.04, 0.42, 0.5), (cx + s * 0.2, 0, 0.74), M['tableWood'], bevel=0.01)
        for lx_ in (-0.18, 0.18):
            for ly_ in (-0.18, 0.18):
                S.box(f'leg{i}{lx_}{ly_}', (0.035, 0.035, 0.46), (cx + lx_, ly_, 0.23), M['tableWood'])
    # food: dumplings on a blue-rim plate, bowls + chopsticks, oranges, vinegar dish, teapot
    ztop = 0.766
    S.cyl('plate', 0.17, 0.018, (0, 0.02, ztop), M['porcelain'], verts=40, r2=0.2)
    S.cyl('plateRim', 0.2, 0.004, (0, 0.02, ztop + 0.016), M['blueRim'], verts=40, r2=0.205)
    import random
    r = random.Random(11)
    for k in range(9):
        a = k / 9 * 2 * math.pi + 0.3
        rr = 0.1 if k < 8 else 0.0
        d = dumpling_mesh(f'home_dump{k}', M['dumpling'], 1.05)
        S.add(d)
        d.location = S.P(math.cos(a) * rr, 0.02 + math.sin(a) * rr, ztop + 0.022)
        d.rotation_euler = (0, 0, a + math.pi / 2 + r.uniform(-0.2, 0.2))
    for i, (bx, by) in enumerate(((-0.38, -0.08), (0.38, -0.08))):
        S.cyl(f'bowl{i}', 0.04, 0.05, (bx, by, ztop), M['porcelain'], verts=24, r2=0.065)
        S.cyl(f'bowlRim{i}', 0.065, 0.004, (bx, by, ztop + 0.048), M['blueRim'], verts=24)
        S.cyl(f'vin{i}', 0.03, 0.012, (bx * 0.7, by - 0.14, ztop), M['porcelain'], verts=16, r2=0.04)
        S.cyl(f'vinL{i}', 0.034, 0.002, (bx * 0.7, by - 0.14, ztop + 0.008), M['vinegar'], verts=16)
    S.cyl('fruitPlate', 0.1, 0.02, (0.2, 0.36, ztop), M['porcelain'], verts=32, r2=0.13)
    for k, (fx, fy) in enumerate(((0.17, 0.33), (0.25, 0.38), (0.21, 0.42), (0.13, 0.4))):
        o = S.add(_sphere(f'orange{k}', 0.038, S.P(fx, fy, ztop + 0.05 + (0.03 if k == 3 else 0)), M['orange']))
        lib.add_outline(o, 0.002)
    S.cyl('teapot', 0.07, 0.11, (-0.24, 0.34, ztop), M['teapot'], verts=24, r2=0.05)
    S.cyl('teaLid', 0.03, 0.03, (-0.24, 0.34, ztop + 0.11), M['teapot'], verts=16, r2=0.01)
    for i, cx in enumerate((-0.1, -0.36)):
        S.cyl(f'cup{i}', 0.025, 0.045, (cx, 0.22 + 0.05 * i, ztop), M['porcelain'], verts=16, r2=0.03)
    # Zhou's chopsticks (held), Xiaoyu's on a rest
    for i in range(2):
        S.box(f'chopX{i}', (0.22, 0.006, 0.006), (-0.3, -0.2 + i * 0.012, ztop + 0.01), M['chop'], rot=(0, 0, 70))
    zc = []
    for i in range(2):
        zc.append(S.box(f'chopZ{i}', (0.006, 0.006, 0.22), (0, 0, 0), M['chop']))
    S.props['chopZ'] = zc
    # pendant lamp
    S.cyl('cord', 0.007, H - 1.96, (0, 0, 1.96), M['black'], verts=10)
    S.cyl('canopy', 0.07, 0.04, (0, 0, H - 0.04), M['white'], verts=24)
    S.cyl('shade', 0.28, 0.2, (0, 0, 1.78), toon('lampShade', '#f2e2c4', shade='#c6a07e', emit='#ffd8a0', emit_strength=0.35), verts=40, r2=0.06)
    S.cyl('bulb', 0.05, 0.05, (0, 0, 1.76), M['lampWarm'], verts=16)
    S.light('pendant', 'SPOT', (0, 0, 1.74), 160, (1.0, 0.78, 0.5), size=0.15, rot=(0, 0, 0), spot=110)
    S.light('pendantUp', 'POINT', (0, 0, 1.85), 25, (1.0, 0.75, 0.45), size=0.2)
    S.light('cityFill', 'AREA', (0.2, 1.7, 1.4), 30, (0.5, 0.6, 1.0), size=(2.5, 1.6), target=(0, -1, 1.0))
    S.light('roomFill', 'AREA', (0, -2.0, 2.2), 30, (1.0, 0.85, 0.7), size=2.5, target=(0, 0, 0.9), shadow=False)
    # set dressing: sideboard with plant + red lantern + photo frame, wall clock, sofa back
    S.box('sideboard', (1.3, 0.42, 0.8), (-2.2, 1.55, 0.4), M['tableWood'], bevel=0.01)
    plant(S, M, -2.65, 1.5)
    S.box('photo', (0.22, 0.03, 0.28), (-1.85, 1.62, 0.95), M['doorWoodDark'])
    S.box('photoIn', (0.17, 0.01, 0.22), (-1.85, 1.6, 0.95), M['paper3'])
    S.box('sofa', (1.8, 0.8, 0.45), (2.0, -1.5, 0.225), M['sofa'], bevel=0.04)
    S.box('sofaBack', (1.8, 0.2, 0.45), (2.0, -1.85, 0.6), M['sofa'], bevel=0.04)
    return S


def _sphere(name, r, loc, mat):
    me = bpy.data.meshes.new(name)
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    o.location = loc
    me.materials.append(mat)
    lib.link(o)
    return o


def build_all():
    M = mats()
    sets = {'hall18': build_hall18(M), 'hall8': build_hall8(M), 'home': build_home(M)}
    return sets, M
