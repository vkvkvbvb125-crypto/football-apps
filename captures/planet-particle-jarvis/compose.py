# frames/a, frames/b → out/planet-particle.mp4 (A|B 나란히) + out/planet-particle-sheet.png (1.2초 간격 6장)
# python compose.py <ffmpeg.exe>
import os, subprocess, sys, shutil
from PIL import Image, ImageDraw, ImageFont

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, 'out'); os.makedirs(out, exist_ok=True)
font = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 30)
small = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 24)
BG, FG, DIM = (8, 20, 15), (236, 244, 239), (140, 170, 155)
LABEL = {'a': '배경 A (절제)', 'b': '배경 B (조금 더 밝게)'}
n = len(os.listdir(os.path.join(here, 'frames', 'a')))
frame = lambda bg, i: Image.open(os.path.join(here, 'frames', bg, f'{i:04d}.png')).convert('RGB')

# 영상: 두 배경을 나란히, 위에 이름표
tmp = os.path.join(out, '_vid'); shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
w, h = frame('a', 0).size
for i in range(n):
    c = Image.new('RGB', (w * 2 + 20, h + 64), BG)
    d = ImageDraw.Draw(c)
    for k, bg in enumerate('ab'):
        c.paste(frame(bg, i), (k * (w + 20), 64))
        d.text((k * (w + 20) + 24, 14), LABEL[bg], font=font, fill=FG)
    c.save(os.path.join(tmp, f'{i:04d}.png'))
subprocess.run([sys.argv[1], '-y', '-loglevel', 'error', '-framerate', '30', '-i', os.path.join(tmp, '%04d.png'),
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart',
                os.path.join(out, 'planet-particle.mp4')], check=True)
shutil.rmtree(tmp)

# 연속 캡처: 줄마다 [전체 화면 축소] + 행성 확대 6장(1.2초 간격)
picks = [round(t * 36) for t in range(6)]  # 0, 1.2, 2.4 ... 6.0초
crop = (460, 140, 780, 460)  # 2배율 픽셀 기준 행성 주변 320x320
cw = crop[2] - crop[0]; thumb_w = round(w * cw / h)
top = 56
sheet = Image.new('RGB', (thumb_w + 20 + 6 * (cw + 10) + 10, top + 2 * (cw + 50) + 10), BG)
d = ImageDraw.Draw(sheet)
for k, i in enumerate(picks):
    d.text((thumb_w + 30 + k * (cw + 10), 14), f'{i / 30:.1f}초', font=small, fill=DIM)
for r, bg in enumerate('ab'):
    y = top + r * (cw + 50)
    d.text((10, y), LABEL[bg], font=small, fill=FG)
    sheet.paste(frame(bg, 0).resize((thumb_w, cw), Image.LANCZOS), (10, y + 40))
    for k, i in enumerate(picks):
        sheet.paste(frame(bg, i).crop(crop), (thumb_w + 30 + k * (cw + 10), y + 40))
sheet.save(os.path.join(out, 'planet-particle-sheet.png'))
print('ok', n, 'frames')
# 배경 A 1.2초 간격 확대 캡처 (행성 주변을 2배 확대)
for k, i in enumerate(picks):
    frame('a', i).crop((500, 160, 740, 400)).resize((480, 480), Image.LANCZOS).save(os.path.join(out, f'planet-spot-{k + 1}-{i / 30:.1f}s.png'))
