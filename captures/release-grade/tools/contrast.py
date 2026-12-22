# raw/measure.json 의 글자 위치로 스크린샷 픽셀에서 실제 바탕을 다시 잰다 (그라데이션·글로우 위 글자 포함).
# 글자 상자 네 귀퉁이(글자 획이 없는 곳) 중 가장 밝은 픽셀을 바탕으로 본다 — 밝은 글자에 가장 불리한 값.
import json, pathlib, sys, re
from PIL import Image
S = pathlib.Path(__file__).parent
M = json.loads((S/'raw/measure.json').read_text(encoding='utf8'))
TOK = {'#050D0B':'bgRoot','#11211D':'card','#1C332B':'modalRaised','#3A4842':'neutralFill','#57EE9A':'green','#31473F':'border','#000000':'검정'}
def lum(c):
    f=[(v/255)/12.92 if v/255<=0.03928 else ((v/255+0.055)/1.055)**2.4 for v in c]; return .2126*f[0]+.7152*f[1]+.0722*f[2]
def ratio(a,b): x,y=sorted([lum(a),lum(b)],reverse=True); return (x+.05)/(y+.05)
h2c=lambda h:tuple(int(h[i:i+2],16) for i in (1,3,5))
c2h=lambda c:'#%02X%02X%02X'%tuple(c[:3])
def name(c):
    for h,n in TOK.items():
        if max(abs(a-b) for a,b in zip(h2c(h),c))<=3: return f'`{n}` {h}'
    return f'배경 그라데이션·글로우 {c2h(c)}'
out={}
for key,res in M.items():
    if not key.endswith(('rel','rel-goal')) and '--all' not in sys.argv: continue
    img=Image.open(S/f'raw/{key}.png').convert('RGB'); W,H=img.size
    rows=[]
    for t in res['texts']:
        if t['nav'] or 'rect' not in t or t.get('occ') or re.search('[\ue000-\uf8ff]', t['t']): continue  # 가려진 글자·아이콘 글리프 제외
        x,y,w,h=[v*2 for v in t['rect']]
        if y<0 or y+h>H or w<4: continue
        fg=h2c(t['fg'])
        pts=[(x+1,y+1),(x+w-2,y+1),(x+1,y+h-2),(x+w-2,y+h-2)]
        cs=[img.getpixel((int(min(W-1,max(0,a))),int(min(H-1,max(0,b))))) for a,b in pts]
        cs=[c for c in cs if max(abs(p-q) for p,q in zip(c,fg))>60] or cs
        bg=max(cs,key=lum)
        rows.append(dict(t=t['t'],fs=t['fs'],fg=t['fg'],bg=c2h(bg),bgname=name(bg),r=round(ratio(fg,bg),2)))
    out[key]=rows
    print(key,'texts',len(rows),'min',min(r['r'] for r in rows), [ (r['t'],r['fg'],r['bg'],r['r']) for r in sorted(rows,key=lambda r:r['r'])[:4]])
# 색 쌍별 최저값
pairs={}
for key,rows in out.items():
    for r in rows:
        k=(r['fg'],r['bgname']); p=pairs.setdefault(k,dict(r=99,ex=set(),fs=set(),scr=set()))
        p['r']=min(p['r'],r['r']); p['fs'].add(r['fs']); p['scr'].add(key)
        if len(p['ex'])<3: p['ex'].add(r['t'])
for (fg,bg),p in sorted(pairs.items(),key=lambda kv:kv[1]['r']):
    print(f"| {fg} | {bg} | {p['r']} | {'·'.join(str(int(f)) if f==int(f) else str(f) for f in sorted(p['fs']))} | {', '.join(sorted(p['ex']))} | {', '.join(sorted(p['scr']))} |")
(S/'raw/contrast.json').write_text(json.dumps(out,ensure_ascii=False,indent=1),encoding='utf8')
