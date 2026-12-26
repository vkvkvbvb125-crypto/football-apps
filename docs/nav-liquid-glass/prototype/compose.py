# python compose.py <raw 폴더> <captures 폴더>
# 화면 그림은 손대지 않고 나란히 놓기만 한다. 이름은 화면 바깥 여백에만 적는다.
import subprocess, sys, os
from PIL import Image, ImageDraw, ImageFont
raw, out = sys.argv[1:3]
BG, INK, SUB = '#E9ECEB', '#101614', '#5A6662'
A, B, E = ('A안 지금', '앱 코드를 그대로 그린 것'), ('B안 큰 유리 렌즈', '웹 시안 · 뒤 화면 굴절 포함'), ('B안 · Android 예상 모습', '12 이상 기준 · 굴절 없이 흐림만')
font = lambda s, b=True: ImageFont.truetype('C:/Windows/Fonts/malgun%s.ttf' % ('bd' if b else ''), s)
im = lambda n: Image.open(f'{raw}/{n}.png').convert('RGB')

def sheet(cols, rows, k=3, gap=28, row_names=None, crop=None):
    """cols: [(이름, 설명)], rows: [[그림, ...]]"""
    rows = [[i.crop(tuple(v * 3 for v in crop)) if crop else i for i in r] for r in rows]
    g, head, left = gap * k, 74 * k, (74 * k if row_names else gap * k)
    w, h = rows[0][0].size
    s = Image.new('RGB', (left + len(cols) * (w + g), head + len(rows) * (h + g)), BG); d = ImageDraw.Draw(s)
    for c, (a, b) in enumerate(cols):
        x = left + c * (w + g); d.text((x, 15 * k), a, INK, font(20 * k)); d.text((x, 44 * k), b, SUB, font(13 * k, False))
    for r, row in enumerate(rows):
        y = head + r * (h + g)
        if row_names: d.multiline_text((left / 2, y + h / 2), row_names[r], INK, font(14 * k), anchor='mm', align='center')
        for c, i in enumerate(row): s.paste(i, (left + c * (w + g), y))
    return s
put = lambda s, n: s.save(f'{out}/{n}.png', optimize=True)

T = ['home', 'settle', 'me']; N = ['홈', '정산', '내 정보']
for n, (t, f) in enumerate(zip(T, ['home', 'settlement', 'profile'])): put(sheet([A, B], [[im(f'{t}-A'), im(f'{t}-B')]]), f'0{n+1}-{f}-selected-ab')
nav = lambda w: (0, 716, w, 844)
put(sheet([A, B], [[im(f'{t}-A'), im(f'{t}-B')] for t in T], row_names=N, crop=nav(390)), '04-nav-closeup-ab')
put(sheet([B, E], [[im(f'{t}-B'), im(f'{t}-android')] for t in T] + [[im('scroll-home-B'), im('scroll-home-android')]], row_names=N + ['홈\n(스크롤)'], crop=nav(390)), '05-b-vs-android-expected')
put(sheet([A, B, E], [[im(f'scroll-home-{m}') for m in ('A', 'B', 'android')]]), '06-scrolled-home-a-b-android')
put(sheet([A, B, E], [[im(f'w360-{t}-{m}') for m in ('A', 'B', 'android')] for t in T], row_names=N, crop=nav(360)), '07-width-360-nav')

# 움직임: 20ms 간격으로 고정해 뽑은 장면
fr = lambda m, i: Image.open(f'{raw}/frames/{m}-{i:03d}.png').convert('RGB')
pick = [0, 3, 5, 7, 9, 11, 14, 18, 22, 32]
cells = [[fr(m, i).crop((0, 292 * 3, 1170, 1260)) for m in 'AB'] for i in pick]
put(sheet([A, B], cells, gap=14, row_names=[f'{(i + 1) * 20}ms' for i in pick]).resize((int((74 + 2 * 404) * 2), int((74 + len(pick) * 142) * 2)), Image.LANCZOS), '09-motion-sequence-home-to-settlement')
S = 1.5
frames = [sheet([A, B], [[fr('A', i), fr('B', i)]]) for i in range(135)]
W, H = [int(v / 3 * S) // 2 * 2 for v in frames[0].size]
frames = [f.resize((W, H), Image.LANCZOS) for f in frames]
tmp = f'{raw}/../mp4'; os.makedirs(tmp, exist_ok=True)
for i, f in enumerate(frames): f.save(f'{tmp}/{i:03d}.png')
# 256색을 렌즈 쪽에 몰아준다: 렌즈가 지나가는 줄만 모으고, 나머지 화면은 작게 한 번만 넣는다
by, bh = int((74 + (756 - 6 - 424)) * S) - 12, 144
picks = range(0, 135, 9); mix = Image.new('RGB', (W // 2, bh * len(picks) + H // 3), BG)
for k, i in enumerate(picks): mix.paste(frames[i].crop((W // 2, by, W, by + bh)), (0, k * bh))
mix.paste(frames[0].resize((W // 3, H // 3)), (0, bh * len(picks)))
pal = mix.quantize(256, method=Image.Quantize.MEDIANCUT, kmeans=3)
gif, dur = [], []
for f in frames:
    q = f.quantize(palette=pal, dither=Image.Dither.FLOYDSTEINBERG)
    if gif and q.tobytes() == gif[-1].tobytes(): dur[-1] += 20
    else: gif.append(q); dur.append(20)
gif[0].save(f'{out}/08-motion-ab.gif', save_all=True, append_images=gif[1:], duration=dur, loop=0, optimize=False, disposal=1)
print('gif 장면', len(gif), '길이', sum(dur), 'ms', W, H)
subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mp4.ps1'), os.path.abspath(tmp), os.path.abspath(f'{out}/08-motion-ab.mp4'), str(W), str(H)], check=True)
