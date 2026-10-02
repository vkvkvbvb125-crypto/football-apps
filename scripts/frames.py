# -*- coding: utf-8 -*-
"""scripts/frames.py — **짧은 움직임을 프레임으로 꺼낸다.**

── 왜 필요한가 ────────────────────────────────────────────────────
`adb exec-out screencap`은 왕복이 **200ms 넘게** 걸린다. 그래서 짧은 움직임은
**끝난 뒤만** 잡힌다 — 2026-10-02에 투표 팝(260ms)과 카운트업(320ms)을
「코드 근거뿐」으로 남길 뻔했다. 포메이션 이동(240ms)을 잡은 것은 전환이
화면 전체를 다시 그려 느려서였지 방법이 좋아서가 아니었다.

⚠ **`screenrecord`는 mp4를 뱉고 이 환경에는 ffmpeg가 없다**(윈도·WSL 둘 다).
  그런데 `--output-format=raw-frames`가 **된다** — 컨테이너 없이 RGBA가
  연달아 쌓인다. 프레임 하나 = width × height × 4 바이트. 그걸 여기서 자른다.

⚠ **크기를 줄여서 찍어라.** 1080×2400이면 프레임당 10.4MB라 몇 초에 수 GB가 된다
  (실제로 2.8GB를 쌓고 지웠다). `--size 360x800`이면 1.15MB다.
⚠ **`--time-limit`이 안 먹는다.** raw-frames에서는 무시되는 것으로 보인다 —
  `pkill -f screenrecord`로 끊어야 한다.

── 쓰는 법 ────────────────────────────────────────────────────────
    python scripts/frames.py <raw 파일> <가로> <세로> <출력폴더> [건너뛸수] [뽑을수] [x,y,w,h]

    예: python scripts/frames.py r.raw 360 800 out 0 12
        → out/f000.png … f011.png

⚠ **마지막 인자로 잘라낼 자리를 주면 그 조각만 쓴다.** 숫자 하나가 굴러가는지
  보려고 전체 화면 열몇 장을 읽으면 그것만으로 비싸다 — 카드 하나만 잘라라.
  좌표는 **찍을 때 준 --size 기준**이지 기기 해상도가 아니다.

⚠ **출력이 `.png`로 끝나면 한 장에 위에서 아래로 이어 붙인다.** 굴러가는 숫자는
  낱장으로 보면 「언제 바뀌었나」가 안 보이고, 낱장마다 한 번씩 읽는 값이 비싸다.
  잘라낸 띠를 쌓으면 **한 번 보고 순서대로 읽는다.**

    예: python scripts/frames.py c.raw 540 1200 strip.png 0 40 180,940,200,100

⚠ PNG는 표준 라이브러리(zlib + struct)로 직접 쓴다. Pillow가 없어도 된다.
"""
import io
import os
import struct
import sys
import zlib


BPP = 3  # ⚠ raw-frames는 **RGB 3바이트**다. RGBA로 읽으면 프레임 수가 안 떨어진다
         #   (540×1200에서 9,720,000 ÷ (540×1200×3) = 정확히 5였다)


def png(path, w, h, rgb):
    """RGB 바이트를 PNG로 쓴다 — 줄마다 필터 바이트 0을 끼운다"""
    raw = bytearray()
    stride = w * BPP
    for y in range(h):
        raw.append(0)
        raw += rgb[y * stride : (y + 1) * stride]

    def chunk(tag, data):
        return (
            struct.pack('>I', len(data))
            + tag
            + data
            + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    out = b'\x89PNG\r\n\x1a\n'
    out += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
    out += chunk(b'IDAT', zlib.compress(bytes(raw), 6))
    out += chunk(b'IEND', b'')
    io.open(path, 'wb').write(out)


def cut(buf, w, box):
    """프레임 한 장에서 box(x, y, 가로, 세로)만 떼어낸다 — 줄 단위로 자른다"""
    x, y, cw, ch = box
    out = bytearray()
    for row in range(y, y + ch):
        o = (row * w + x) * BPP
        out += buf[o : o + cw * BPP]
    return bytes(out)


def main(argv):
    if len(argv) < 5:
        raise SystemExit(__doc__.split('쓰는 법')[1])
    src, w, h, outdir = argv[1], int(argv[2]), int(argv[3]), argv[4]
    skip = int(argv[5]) if len(argv) > 5 else 0
    count = int(argv[6]) if len(argv) > 6 else 10
    box = [int(v) for v in argv[7].split(',')] if len(argv) > 7 else None
    if box and (box[0] + box[2] > w or box[1] + box[3] > h):
        raise SystemExit('x 잘라낼 자리가 프레임 밖이다 — 좌표는 --size 기준이다')

    size = w * h * BPP
    total = os.path.getsize(src)
    frames = total // size
    print('프레임 %d개 (파일 %d바이트 / 프레임 %d바이트)' % (frames, total, size))
    if frames == 0:
        raise SystemExit('x 프레임이 0이다 — 가로/세로가 찍을 때 준 --size와 같은지 봐라')

    strip = outdir.endswith('.png')
    if not strip:
        os.makedirs(outdir, exist_ok=True)
    ow, oh = (box[2], box[3]) if box else (w, h)
    stacked = bytearray()
    rows = 0
    with io.open(src, 'rb') as f:
        for i in range(count):
            n = skip + i
            if n >= frames:
                break
            f.seek(n * size)
            buf = f.read(size)
            one = cut(buf, w, box) if box else buf
            if strip:
                stacked += one
                rows += 1
            else:
                png(os.path.join(outdir, 'f%03d.png' % i), ow, oh, one)
                print('  f%03d  ← 원본 %d번째' % (i, n))
    if strip:
        png(outdir, ow, oh * rows, bytes(stacked))
        print('  %s ← %d장을 위에서 아래로 (한 칸 %dx%d)' % (outdir, rows, ow, oh))


if __name__ == '__main__':
    main(sys.argv)
