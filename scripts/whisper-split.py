# Turn whisper-cli JSON (-ojf, run with large-v3-turbo, -l zh) into a sentence-timed VTT for scripts/vtt-to-subs.mjs.
# usage: python3 scripts/whisper-split.py <base> ...   (reads <base>.L.json, writes <base>.vtt). FIX/DROP are per-batch hand corrections.
import json,sys,re
JUNK=re.compile(r'字幕|点赞|订阅|打赏|明镜')
FIX={'幸运孩子':'是女孩子','天哥们儿':'铁哥们儿','断炒饭':'蛋炒饭','事已至死':'事已至此','我都快毒了':'我都快秃了','注意消息':'注意休息','坏坏了':'挂了','不错吗哪吒':'不错嘛，哪吒','你打我干什么':'你挡我干什么','你杀了':'你……','小月':'小玉','不错嘛，哪吒？':'不错嘛，哪吒！','挡不挡得住':'挡不挡得住！','…………':'……','都杀了他这件事':'都杀了的这件事'}
DROP={'你们买醉油啊！','有啥气？','啊。','唉……'}
def fmt(ms):
    s=ms/1000; return f"{int(s//3600):02d}:{int(s%3600//60):02d}:{s%60:06.3f}"
for b in sys.argv[1:]:
    d=json.load(open(b+'.L.json'))
    lines=[];cur='';t0=None;t1=0
    for seg in d['transcription']:
        for t in seg['tokens']:
            x=t['text']
            if x.startswith('[_'): continue
            if t0 is None and x.strip(): t0=t['offsets']['from']
            cur+=x; t1=t['offsets']['to']
            end=re.search(r'[。！？!?…]$',x) or (re.search(r'[，,]$',x) and len(cur)>=14)
            if end:
                lines.append([t0,t1,cur.strip()]);cur='';t0=None
        if cur.strip(): lines.append([t0,t1,cur.strip()]);cur='';t0=None
    out=['WEBVTT','']
    for a,z,s in lines:
        s=s.replace(',','，').replace('!','！').replace('?','？')
        for k,v in FIX.items(): s=s.replace(k.replace(',','，'),v)
        if s in DROP or JUNK.search(s) or not re.search(r'[一-鿿]',s): continue
        out+= [f"{fmt(a)} --> {fmt(max(z,a+700))}", s, '']
    open(b+'.vtt','w').write('\n'.join(out))
    print('==',b); print('\n'.join(o for o in out if '-->' not in o and o and o!='WEBVTT'))
