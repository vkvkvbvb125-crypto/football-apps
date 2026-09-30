# -*- coding: utf-8 -*-
"""scripts/bundlehas.py — **이 산출물이 그 고침을 담았는가.**

── 왜 이 도구가 있나 ─────────────────────────────────────────────
2026-10-01에 AAB를 두 번 뽑았다. 둘째에는 정산 0행 가드가 들어가야 했는데,
**정적 판정(권한·경로·환경변수)은 둘 다 똑같이 통과한다** — 그 검사들은
「무엇이 바뀌었는지」를 아예 안 본다.

⚠ **한쪽만 보면 판정이 안 된다.** 새 산출물에 문구가 있는 것만 확인하면
  「원래부터 있었나」를 못 가른다. **옛 산출물과 대조해서** 새 것에만 있어야 한다.

⚠ 그리고 **대조가 제대로 되고 있다는 증거**가 필요하다. 옛 번들을 잘못 읽어
  빈 바이트가 들어와도 「옛=False」가 나오기 때문이다(이 저장소가 반복해 만난
  「못 읽은 0이 그럴듯해 보인다」). 그래서 **둘 다 있어야 하는 대조용 문구**를
  하나 같이 본다 — 그게 False면 비교 자체가 틀린 것이다.

── 쓰는 법 ───────────────────────────────────────────────────────
    python3 scripts/bundlehas.py <새 산출물> <옛 산출물> <대조용 문구> <찾을 문구...>

    aab/apk 둘 다 받는다. 예:
      python3 scripts/bundlehas.py ~/kd-release2.aab ~/kd-release.aab \\
        '다른 총무가 방금 금액을 바꿨어요. 금액을 새로 불러왔어요 — 다시 해주세요' \\
        '입금 확인이 다 저장되지 않았어요. 새로고침해서 확인해주세요'

⚠ **한글은 Hermes가 UTF-16LE로도 둔다** — 둘 다 본다(서랍의 번들 grep 항목).
"""
import sys
import zipfile

BUNDLE = ("base/assets/index.android.bundle", "assets/index.android.bundle")


def bundle(path):
    z = zipfile.ZipFile(path)
    names = z.namelist()
    for p in BUNDLE:
        if p in names:
            return z.read(p)
    raise SystemExit("x 번들을 못 찾았다: %s" % path)


def has(buf, s):
    return s.encode() in buf or s.encode("utf-16-le") in buf


def main(argv):
    if len(argv) < 5:
        raise SystemExit(__doc__.split("쓰는 법")[1])
    new, old, control, needles = argv[1], argv[2], argv[3], argv[4:]
    a, b = bundle(new), bundle(old)
    print("번들 크기  새 %d · 옛 %d" % (len(a), len(b)))

    bad = 0
    # ⚠ 대조용을 **먼저** 본다. 이게 틀리면 아래 결과는 읽을 가치가 없다.
    cn, co = has(a, control), has(b, control)
    if not (cn and co):
        print("x  대조용 문구가 둘 다 있지 않다 (새=%s 옛=%s) — 비교 자체가 틀렸다" % (cn, co))
        return 1
    print("OK 대조용 문구가 둘 다 있다 — 비교가 성립한다")

    for s in needles:
        n, o = has(a, s), has(b, s)
        ok = n and not o
        if not ok:
            bad += 1
        print("  %s 새=%s 옛=%s  %s" % ("OK" if ok else "x ", n, o, s[:30]))

    print("담겼다" if bad == 0 else "x %d건 어긋남 — 새 산출물에만 있어야 한다" % bad)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
