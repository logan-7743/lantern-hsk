# Episode timing (plain Python, no bpy): where each voice line starts in the rendered video, scene boundaries,
# fades. Used by build.py (animation), mux.py (audio placement) and make_subs.py (subtitle cue times).
#   python3 scripts/blender/timeline.py   -> prints the timeline
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FPS = 24
VOICE = os.path.join(ROOT, 'public', 'theater3d', 'ep-parcel.json')

# seconds of picture before each line's audio (scene openers are longer), and after the last line of a scene
PRE = {0: 3.6, 1: 0.9, 2: 0.45, 3: 0.5, 4: 3.4, 5: 0.45, 6: 0.5, 7: 0.5, 8: 0.5, 9: 1.0, 10: 0.7, 11: 0.45,
       12: 0.45, 13: 0.5, 14: 0.5, 15: 0.5, 16: 0.5, 17: 3.4, 18: 0.6}
POST = {3: 2.4, 16: 1.6, 18: 3.6}
SCENE_OF = ['hall18'] * 4 + ['hall8'] * 13 + ['home'] * 2
SPEAKER = ['xiaoyu', 'xiaoyu', 'xiaoyu', 'xiaoyu', 'xiaoyu', 'zhou', 'xiaoyu', 'zhou', 'xiaoyu', 'zhou', 'zhou',
           'xiaoyu', 'zhou', 'xiaoyu', 'zhou', 'xiaoyu', 'zhou', 'zhou', 'xiaoyu']
FADE = 0.45  # dip-to-black at scene changes (each side)


def build():
    voice = json.load(open(VOICE))
    lines = voice['lines']
    t = 0.0
    out = []
    scenes = []
    for i, l in enumerate(lines):
        if i == 0 or SCENE_OF[i] != SCENE_OF[i - 1]:
            scenes.append({'key': SCENE_OF[i], 'start': t, 'first': i})
        t += PRE.get(i, 0.55)
        start = round(t * FPS) / FPS  # audio starts on a frame boundary
        out.append({'i': i, 'start': start, 'dur': l['dur'], 'end': start + l['dur'], 'file': l['file'],
                    'speaker': SPEAKER[i], 'scene': SCENE_OF[i]})
        t = start + l['dur'] + POST.get(i, 0.0)
        if i == len(lines) - 1 or SCENE_OF[i + 1] != SCENE_OF[i]:
            scenes[-1]['end'] = t
            scenes[-1]['last'] = i
    total = t
    for s in scenes:
        s['f0'] = round(s['start'] * FPS)
        s['f1'] = round(s['end'] * FPS) - 1
    for o in out:
        o['f'] = round(o['start'] * FPS)
        o['fe'] = round(o['end'] * FPS)
    return {'fps': FPS, 'total': total, 'frames': round(total * FPS), 'lines': out, 'scenes': scenes, 'fade': FADE}


if __name__ == '__main__':
    tl = build()
    for s in tl['scenes']:
        print(f"scene {s['key']:7s} {s['start']:7.2f}-{s['end']:7.2f}  frames {s['f0']}-{s['f1']}")
    for l in tl['lines']:
        print(f"  line {l['i']:2d} {l['speaker']:6s} {l['start']:7.2f} +{l['dur']:.2f}  frame {l['f']}")
    print('total', round(tl['total'], 2), 's', tl['frames'], 'frames')
