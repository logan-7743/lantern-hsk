# Audio + encode: places the 19 voice lines at their timeline offsets, builds a quiet synthesized ambience bed
# (rain on glass, lift hum + ding, door clicks, dinner room tone + bowl clinks) ducked under the voices, and encodes
# the rendered JPEG frames to H.264 MP4s (1080p + 720p) with faststart. Everything is generated with ffmpeg
# (no third-party sound assets).
#   python3 scripts/blender/mux.py --frames DIR [--out public/theater-video] [--v1080 2.2M] [--v720 0.9M]
import argparse
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import timeline as TL

ROOT = TL.ROOT
AUD = os.path.join(ROOT, 'public', 'theater3d', 'audio')


def run(cmd):
    print('+', ' '.join(cmd[:6]), '...', flush=True)
    subprocess.run(cmd, check=True)


def build_audio(tl, work):
    total = tl['total']
    sc = {s['key']: s for s in tl['scenes']}
    # ---- voice track
    inputs, parts = [], []
    for k, l in enumerate(tl['lines']):
        inputs += ['-i', os.path.join(AUD, l['file'])]
        ms = int(round(l['start'] * 1000))
        parts.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=mono,adelay={ms}:all=1,volume=1.5[v{k}]')
    n = len(tl['lines'])
    mix = ''.join(f'[v{k}]' for k in range(n)) + f'amix=inputs={n}:normalize=0:duration=longest,apad=whole_dur={total:.3f},atrim=0:{total:.3f}[voice]'
    voice = os.path.join(work, 'voice.wav')
    run(['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', ';'.join(parts) + ';' + mix, '-map', '[voice]', '-ar', '48000', '-ac', '1', voice])
    # ---- ambience per scene
    segs = []
    for key in ('hall18', 'hall8', 'home'):
        s = sc[key]
        d = s['end'] - s['start'] + 0.5
        f = os.path.join(work, f'amb_{key}.wav')
        if key == 'home':
            g = (f"anoisesrc=color=brown:amplitude=0.5:duration={d:.2f}:seed=3,lowpass=f=380,volume=0.22[rt];"
                 f"anoisesrc=color=pink:amplitude=0.5:duration={d:.2f}:seed=5,highpass=f=500,lowpass=f=2400,volume=0.05[rn];"
                 f"[rt][rn]amix=inputs=2:normalize=0[a]")
        else:
            rain = 0.16 if key == 'hall18' else 0.11
            g = (f"anoisesrc=color=pink:amplitude=0.6:duration={d:.2f}:seed={7 if key == 'hall18' else 9},highpass=f=350,lowpass=f=4200,"
                 f"tremolo=f=0.23:d=0.25,volume={rain}[rn];"
                 f"anoisesrc=color=brown:amplitude=0.4:duration={d:.2f}:seed=11,lowpass=f=200,volume=0.12[hum];"
                 f"sine=f={98 if key == 'hall8' else 60}:duration={d:.2f},volume={0.012 if key == 'hall8' else 0.004}[mains];"
                 f"[rn][hum][mains]amix=inputs=3:normalize=0[a]")
        run(['ffmpeg', '-loglevel', 'error', '-y', '-filter_complex', g, '-map', '[a]', '-ar', '48000', '-ac', '1', f])
        segs.append((f, s['start']))
    # ---- one-shot effects: (time s, kind)
    fps = TL.FPS
    fx = [(18 / fps, 'click'), (sc['hall8']['start'] + 0.25, 'ding'), ((sc['hall8']['f0'] + 34) / fps, 'click')]
    for t in (sc['home']['start'] + 1.2, sc['home']['start'] + 2.6, tl['lines'][17]['start'] - 0.4, tl['lines'][18]['end'] + 0.6):
        fx.append((t, 'clink'))
    fxin, fxparts = [], []
    for k, (t, kind) in enumerate(fx):
        ms = int(t * 1000)
        if kind == 'ding':
            src = "sine=f=1318:duration=1.6,volume=0.09[x0];sine=f=1046:duration=1.6,volume=0.07,adelay=380[x1];[x0][x1]amix=inputs=2:normalize=0,afade=t=out:st=0.2:d=1.4"
        elif kind == 'click':
            src = "anoisesrc=color=white:amplitude=0.6:duration=0.05:seed=21,highpass=f=1500,afade=t=out:st=0:d=0.05,volume=0.35"
        else:
            src = "sine=f=2650:duration=0.35,volume=0.05,afade=t=out:st=0:d=0.35"
        fxparts.append(f"{src},aresample=48000,adelay={ms}:all=1[fx{k}]")
    fxmix = ''.join(f'[fx{k}]' for k in range(len(fx))) + f'amix=inputs={len(fx)}:normalize=0,apad=whole_dur={total:.3f},atrim=0:{total:.3f}[fx]'
    fxf = os.path.join(work, 'fx.wav')
    run(['ffmpeg', '-loglevel', 'error', '-y', '-filter_complex', ';'.join(fxparts) + ';' + fxmix, '-map', '[fx]', '-ac', '1', fxf])
    # ---- assemble ambience with short crossfades at scene changes, duck under the voice, final mix
    amb_in = []
    amb_parts = []
    for k, (f, st) in enumerate(segs):
        amb_in += ['-i', f]
        fade_in = 'afade=t=in:st=0:d=0.5,' if k else 'afade=t=in:st=0:d=1.0,'
        amb_parts.append(f'[{k}:a]{fade_in}afade=t=out:st={(tl["scenes"][k]["end"] - st):.2f}:d=0.5,adelay={int(st * 1000)}:all=1[m{k}]')
    nseg = len(segs)
    amb_in += ['-i', fxf, '-i', voice]
    fxi, vi = nseg, nseg + 1
    graph = ';'.join(amb_parts) + ';' + ''.join(f'[m{k}]' for k in range(nseg)) + \
        f'amix=inputs={nseg}:normalize=0,apad=whole_dur={total:.3f},atrim=0:{total:.3f},afade=t=out:st={total - 2.2:.2f}:d=2.0[amb];' \
        f'[{vi}:a]asplit=2[vsc][vmix];' \
        f'[amb][vsc]sidechaincompress=threshold=0.015:ratio=8:attack=15:release=450:makeup=1[ducked];' \
        f'[ducked][{fxi}:a][vmix]amix=inputs=3:normalize=0,alimiter=limit=0.95[out]'
    out = os.path.join(work, 'mix.m4a')
    run(['ffmpeg', '-loglevel', 'error', '-y', *amb_in, '-filter_complex', graph, '-map', '[out]', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', out])
    return out


def encode(frames, audio, out, height, vbit, maxrate):
    vf = f'scale=-2:{height}:flags=lanczos,format=yuv420p' if height != 1080 else 'format=yuv420p'
    run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(TL.FPS), '-i', os.path.join(frames, 'f%05d.jpg'), '-i', audio,
         '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-b:v', vbit, '-maxrate', maxrate, '-bufsize', '8M',
         '-profile:v', 'high', '-level', '4.1', '-g', '48', '-c:a', 'copy', '-movflags', '+faststart', '-shortest', out])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', required=True)
    ap.add_argument('--out', default=os.path.join(ROOT, 'public', 'theater-video'))
    ap.add_argument('--work', default='/private/tmp/claude-501/s/204119412458/scratchpad/blender/audio')
    ap.add_argument('--v1080', default='2.2M')
    ap.add_argument('--v720', default='0.9M')
    ap.add_argument('--audio-only', action='store_true')
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    os.makedirs(a.out, exist_ok=True)
    tl = TL.build()
    audio = build_audio(tl, a.work)
    if a.audio_only:
        return
    encode(a.frames, audio, os.path.join(a.out, 'parcel-anime-1080.mp4'), 1080, a.v1080, '3.5M')
    encode(a.frames, audio, os.path.join(a.out, 'parcel-anime-720.mp4'), 720, a.v720, '1.6M')


if __name__ == '__main__':
    main()
