# Cast sheet: which VRM plays which part. Swapping in a new (e.g. Booth) model is a one-line change of 'vrm'.
# Everything downstream reads the VRM humanoid map, spring-bone chains and expression shape keys from the file,
# so any VRM 0.x / 1.0 humanoid works (VRoid-style Fcl_* shape keys give the richest faces; see vrmchar.EXPR_FALLBACK).
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MODELS = os.path.join(ROOT, 'public', 'theater3d', 'models')

CAST = {
    # Siyu (internal id 'xiaoyu'): young woman, ~25
    'xiaoyu': {
        'vrm': os.path.join(MODELS, 'VRM1_Constraint_Twist_Sample.vrm'),
        'height': None,             # metres; None = keep the model's own height
        # shadow tints (multiplied on albedo in shadow) per material keyword; warm skin, cool cloth
        'tints': {'SKIN': '#e9a99a', 'HAIR': '#a7787a', 'CLOTH': '#a9a8c9', 'Tops': '#b8b6d6', 'default': '#b0a6c4'},
        'rim': 0.55,
        'hair_hit_min': 0.022,      # minimum collision radius for hair joints (m)
    },
    # Uncle Zhou: middle-aged man (v1 restyles a VRoid sample; see scripts/blender/rig.py restyle_zhou)
    'zhou': {
        'vrm': os.path.join(MODELS, 'AvatarSample_C.vrm'),
        'height': None,
        'tints': {'SKIN': '#d9a08e', 'HAIR': '#8f8c95', 'CLOTH': '#9c96b0', 'default': '#a49cb8'},
        'rim': 0.45,
        'hair_hit_min': 0.02,
    },
}
