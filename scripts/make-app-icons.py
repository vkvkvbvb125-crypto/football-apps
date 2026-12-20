# 앱 아이콘 생성: assets/planet.png(행성)를 가운데 두고 app.json이 가리키는 아이콘 파일을 만든다.
# 실행: python scripts/make-app-icons.py  (Pillow 필요)
from PIL import Image, ImageDraw

SRC = 'assets/planet.png'
BG = (7, 16, 13)  # #07100D, app.json backgroundColor와 같음
planet = Image.open(SRC).convert('RGBA')
# 고리 포함 행성 영역(알파>200 bbox, 567px 원본 기준) — 이 박스를 캔버스 비율에 맞춰 키운다
BOX = planet.split()[3].point(lambda v: 255 if v > 200 else 0).getbbox()


def place(canvas_size, ratio):
    """행성 박스의 긴 변이 canvas*ratio가 되게 키워 가운데 둔 투명 레이어."""
    l, t, r, b = BOX
    scale = canvas_size * ratio / max(r - l, b - t)
    p = planet.resize((round(planet.width * scale), round(planet.height * scale)), Image.LANCZOS)
    cx, cy = (l + r) / 2 * scale, (t + b) / 2 * scale
    layer = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    layer.alpha_composite(p, (round(canvas_size / 2 - cx), round(canvas_size / 2 - cy)))
    return layer


def glow_bg(size):
    """#07100D 바탕 + 가운데 은은한 초록 빛 (불투명)."""
    bg = Image.new('RGB', (size, size), BG)
    glow = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(glow)
    for i in range(60):
        rr = size * 0.5 * (1 - i / 60)
        d.ellipse((size / 2 - rr, size / 2 - rr, size / 2 + rr, size / 2 + rr), fill=int(70 * i / 60))
    bg.paste(Image.new('RGB', (size, size), (30, 90, 63)), mask=glow)
    return bg.convert('RGBA')


def white_silhouette(layer, size):
    """밝은 선·점만 흰색으로 남기고 나머지는 투명 (모노크롬/알림 아이콘용)."""
    from PIL import ImageChops
    lum = ImageChops.multiply(layer.convert('L'), layer.split()[3])  # 투명 가장자리 제외
    alpha = Image.eval(lum, lambda v: 0 if v < 110 else min(255, (v - 110) * 4))
    out = Image.new('RGBA', layer.size, (255, 255, 255, 0))
    out.putalpha(alpha)
    return out.resize((size, size), Image.LANCZOS)


# iOS/공통 아이콘: 불투명, 행성 82%
icon = glow_bg(1024)
icon.alpha_composite(place(1024, 0.82))
icon.convert('RGB').save('assets/icon.png')

# Android 적응형: 안전영역(가운데 66%) 안에 들어가도록 행성 62%
fg = place(1024, 0.62)
fg.save('assets/android-icon-foreground.png')
glow_bg(1024).convert('RGB').save('assets/android-icon-background.png')
white_silhouette(fg, 1024).save('assets/android-icon-monochrome.png')

# 알림 아이콘 96px 흰색+투명, 파비콘 48px
white_silhouette(place(1024, 0.9), 96).save('assets/notification-icon.png')
icon.convert('RGB').resize((48, 48), Image.LANCZOS).save('assets/favicon.png')
print('ok')
