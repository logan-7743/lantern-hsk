# Subtitle cues for the rendered anime video: the tokens/pinyin/English from public/subs/ep-parcel.json with
# start/end times taken from the render timeline (timeline.py), so they line up with the MP4.
#   python3 scripts/blender/make_subs.py  -> public/theater-video/parcel-anime.subs.json
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import timeline as TL

src = json.load(open(os.path.join(TL.ROOT, 'public', 'subs', 'ep-parcel.json')))
tl = TL.build()
cues = []
for c, l in zip(src['cues'], tl['lines']):
    cues.append({**c, 'start': round(l['start'], 3), 'end': round(l['end'], 3)})
out = {'id': 'ep-parcel', 'kind': 'theater-video', 'duration': round(tl['total'], 3), 'cues': cues}
dst = os.path.join(TL.ROOT, 'public', 'theater-video', 'parcel-anime.subs.json')
os.makedirs(os.path.dirname(dst), exist_ok=True)
json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', dst, len(cues), 'cues, duration', out['duration'])
