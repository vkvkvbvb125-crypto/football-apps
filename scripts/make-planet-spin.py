# 홈 행성 자전용 이미지 두 장을 만든다 (planet.png와 같은 구도·색).
#   planet-surface.png  흐르는 표면. 가로 1200px마다 반복되고, 끝에 400px(구 지름 382px 이상)를 이어 붙였다.
#   planet-shade.png    멈춰 있는 음영·테두리 빛·고리·바깥 입자. planet.png와 같은 567px 틀.
# 빛과 고리 식은 src/features/onboarding/components/orbRenderer.ts 셰이더를 옮긴 것이다.
# 실행: python scripts/make-planet-spin.py  (Pillow, numpy 필요)
import math
import numpy as np
from PIL import Image, ImageDraw

BOX, H, PERIOD, EXTRA = 567, 382, 1200, 400
rng = np.random.default_rng(7)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ── 표면: 온보딩 구와 같은 96점 망을 원통으로 편다 (가로=경도, 세로=sin 위도) ──
pts = []
for i in range(96):
    y = 1 - i / 95 * 2
    r, t = math.sqrt(1 - y * y), math.pi * (3 - math.sqrt(5)) * i
    x, z = math.cos(t) * r, math.sin(t) * r
    pts.append((x, y * math.cos(.45) - z * math.sin(.45), y * math.sin(.45) + z * math.cos(.45)))
pts = np.array(pts)
dist = ((pts[:, None] - pts[None]) ** 2).sum(-1)
edges = {tuple(sorted((i, int(j)))) for i in range(96) for j in np.argsort(dist[i])[1:6]}


def unroll(p):
    p = p / np.linalg.norm(p, axis=-1, keepdims=True)
    return np.arctan2(p[..., 0], p[..., 2]) / (2 * math.pi) * PERIOD, (1 - p[..., 1]) / 2 * H


SS = 3
line = Image.new('L', (PERIOD * SS, H * SS))
draw = ImageDraw.Draw(line)
for a, b in edges:
    k = np.linspace(0, 1, 60)[:, None]
    x, y = unroll(pts[a] * (1 - k) + pts[b] * k)
    x = np.unwrap(x, period=PERIOD)
    for shift in (-PERIOD, 0, PERIOD):
        draw.line([((u + shift) * SS, v * SS) for u, v in zip(x, y)], fill=255, width=5)
line = np.asarray(line.resize((PERIOD, H), Image.BOX)) / 255.

yy, xx = np.mgrid[0:H, 0:PERIOD] + .5
# 가로로 정확히 이어지는 옅은 구름 무늬
cloud = sum(np.cos(2 * math.pi * (kx * xx / PERIOD + ky * yy / H) + ph) / n for n, (kx, ky, ph) in enumerate(
    [(3, .8, 0), (5, -1.1, 2), (8, 1.7, 4), (13, -2.3, 1), (19, 2.9, 5)], 1))
cloud = smooth(-1.2, 2, cloud)
surface = np.array([.004, .035, .018]) + np.array([.012, .15, .062]) * (cloud ** 2)[..., None]
surface += np.array([.43, 1, .53]) * .5 * line[..., None]


def node(x, y, size, power):
    dx = np.abs((xx - x + PERIOD / 2) % PERIOD - PERIOD / 2) / (size / 2)
    dy = np.abs(yy - y) / (size / 2)
    r = np.hypot(dx, dy)
    flare = np.clip(1 - 24 * np.minimum(dx, dy), 0, 1) * np.clip(1 - 1.8 * r, 0, 1)
    core = 1 - smooth(.09, .16, r)
    glow = np.exp(-r * 5) * (1 - smooth(.65, 1, r))
    return power * (np.array([.97, 1, .92]) * core[..., None]
                    + np.array([.23, 1, .28]) * (glow * 1.75 + flare * .55)[..., None])


for i, (x, y) in enumerate(zip(*unroll(pts))):
    surface += node(x, y, 84 * (.74 + (i * 17 % 11) * .032), .95)
for _ in range(90):
    surface += node(rng.uniform(0, PERIOD), rng.uniform(0, H), rng.uniform(14, 30), rng.uniform(.3, .75))
strip = np.concatenate([surface, surface[:, :EXTRA]], axis=1)
Image.fromarray((np.clip(strip, 0, 1) * 255).round().astype('uint8')).save('assets/planet-surface.png', optimize=True)

# ── 음영: 구에 광선을 쏘아 셰이더의 빛만 계산한다 ──
S = BOX * 2
f = math.tan(math.radians(21))
v, u = np.mgrid[0:S, 0:S] + .5
d = np.stack([(u / S * 2 - 1) * f, (1 - v / S * 2) * f, -np.ones_like(u)], -1)
d /= np.linalg.norm(d, axis=-1, keepdims=True)
eye = np.array([0, 0, 4.])
b = d @ eye
disc = b * b - 15
t_hit = -b - np.sqrt(np.maximum(disc, 0))
n = eye + d * t_hit[..., None]
n /= np.linalg.norm(n, axis=-1, keepdims=True)
rim = 1 - np.clip(-(n * d).sum(-1), 0, 1)


def lobe(v3, power):
    v3 = np.array(v3) / np.linalg.norm(v3)
    return np.clip(n @ v3, 0, 1) ** power


light = (np.array([.06, .31, .09]) * (rim ** 4)[..., None] + np.array([.035, .5, .2]) * (rim ** 2)[..., None]
         + np.array([.48, .95, .47]) * (rim ** 10)[..., None]
         + np.array([.13, .56, .21]) * (lobe((-.49, .76, .45), 23) + 1.5 * lobe((0, -1, .33), 38))[..., None])
dark = .5 * smooth(.35, .95, rim)  # 가장자리로 갈수록 표면이 어두워져 둥글게 보인다


def over(color, alpha, base):  # premultiplied
    return np.concatenate([color, alpha[..., None]], -1) + base * (1 - alpha[..., None])


ball = over(np.array([.002, .03, .014]) * dark[..., None], dark, np.zeros((S, S, 4)))
light = np.clip(light, 0, 1)
ball = over(light, light.max(-1), ball)
radius = np.hypot(u - S / 2, v - S / 2) / 2  # 567px 틀 기준 px
R = math.tan(math.asin(.25)) / f * BOX / 2
ball *= np.clip((R - radius) * 2 + .5, 0, 1)[..., None]

# 고리: 구 앞쪽 호만 보이고 뒤쪽 호는 구에 가린다
axis = np.array([math.sin(math.pi / 8) * math.cos(.28), math.cos(math.pi / 8) * math.cos(.28), math.sin(.28)])
t_ring = -(eye @ axis) / (d @ axis)
track = (np.linalg.norm(eye + d * t_ring[..., None], axis=-1) - 1.21) * 10
off = np.abs(track - .34)
ring = np.where((track > 0) & (track < 1), .58 * (1 - smooth(.015, .105, off)) + .15 * (1 - smooth(0, .35, off))
                + .26 * (1 - smooth(0, .1, np.abs(track - .8))), 0)
ring *= (disc < 0) | (t_ring < t_hit)


def shrink(premultiplied):  # 2배로 그린 것을 567px로
    return premultiplied.reshape(BOX, 2, BOX, 2, 4).mean((1, 3))


ring, ball, radius = shrink(np.array([.51, 1, .58, 1]) * ring[..., None]), shrink(ball), radius[::2, ::2]
# 바깥 입자와 고리 끝은 planet.png 그대로. 테두리에 붙은 점의 번짐은 도는 표면과 어긋나므로 뺀다.
planet = np.asarray(Image.open('assets/planet.png').convert('RGBA')) / 255.
planet = np.concatenate([planet[..., :3] * planet[..., 3:], planet[..., 3:]], -1)
far = smooth(R * 1.12, R * 1.2, radius)[..., None]
shade = over(ring[..., :3], ring[..., 3], ball) * (1 - far) + planet * far
shade[..., :3] /= np.maximum(shade[..., 3:], 1e-4)
Image.fromarray((np.clip(shade, 0, 1) * 255).round().astype('uint8')).save('assets/planet-shade.png', optimize=True)
print('ok')
