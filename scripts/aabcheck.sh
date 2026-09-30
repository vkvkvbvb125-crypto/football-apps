#!/bin/bash
# scripts/aabcheck.sh — **AAB 산출물 정적 판정.** AAB는 설치가 안 되므로 여기서 닫는다.
#
# ── 왜 스크립트인가 ────────────────────────────────────────────────
# 2026-09-30에 이 판정을 인라인 명령으로 하려다 **세 번 연속으로 인용이 무너졌다**
# (Git Bash → wsl.exe → bash → awk). 한 번은 빈 파일 둘을 비교해 놓고
# **「두 산출물의 권한 집합이 같다」를 찍었다** — 거짓 통과다.
# 저장소가 이미 적어 둔 덫이고(서랍: `\\b`가 백스페이스가 된 건),
# 고치는 법도 이미 적혀 있다: **인용을 사람이 매번 맞추지 말고 파일에 담는다.**
#
# ⚠ **이 스크립트의 규칙은 apkperm.sh와 같다: 못 읽었으면 0이 아니라 실패다.**
#   비교 대상이 비어 있으면 「같다」가 아니라 exit 1이다.
#
# 쓰는 법:  bash scripts/aabcheck.sh <aab> <apk>
#   <apk>는 **같은 커밋의** APK다. 둘을 대조해 AAB만의 결함을 가른다.
set -u

AAB="${1:-}"
APK="${2:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"
FAIL=0

note() { printf '%s\n' "$*"; }
bad() { printf 'x %s\n' "$*" >&2; FAIL=1; }

if [ -z "$AAB" ] || [ -z "$APK" ]; then
  echo "사용법: bash scripts/aabcheck.sh <aab> <apk>" >&2
  exit 2
fi
[ -f "$AAB" ] || { echo "x aab가 없다: $AAB" >&2; exit 1; }
[ -f "$APK" ] || { echo "x apk가 없다: $APK" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

note "=== ① 권한 — AAB와 APK를 대조한다 ==============================="
bash "$HERE/apkperm.sh" "$AAB" > "$TMP/aab.out" || { bad "AAB 권한을 못 읽었다"; cat "$TMP/aab.out"; exit 1; }
bash "$HERE/apkperm.sh" "$APK" > "$TMP/apk.out" || { bad "APK 권한을 못 읽었다"; cat "$TMP/apk.out"; exit 1; }
sed -n '/--- 전체 ---/,$p' "$TMP/aab.out" | tail -n +2 | sed 's/^ *//' > "$TMP/aab.perm"
sed -n '/--- 전체 ---/,$p' "$TMP/apk.out" | tail -n +2 | sed 's/^ *//' > "$TMP/apk.perm"

NA="$(wc -l < "$TMP/aab.perm")"
NP="$(wc -l < "$TMP/apk.perm")"
# ⚠ **빈 목록을 「같다」로 읽지 않는다.** 이게 이 스크립트가 생긴 이유다.
if [ "$NA" -lt 10 ] || [ "$NP" -lt 10 ]; then
  bad "권한 목록이 비었다 (aab=$NA apk=$NP) — 못 읽은 것이지 없는 것이 아니다"
else
  note "  aab $NA개 · apk $NP개"
  if diff -q "$TMP/aab.perm" "$TMP/apk.perm" >/dev/null; then
    note "  ✓ 두 산출물의 권한 집합이 같다"
  else
    bad "권한 집합이 다르다:"
    diff "$TMP/aab.perm" "$TMP/apk.perm" >&2
  fi
fi

want() { # want <개수> <패턴> <설명>
  n="$(grep -c "$2" "$TMP/aab.perm" || true)"
  if [ "$n" = "$1" ]; then note "  ✓ $3 = $n"; else bad "$3 = $n (기대 $1)"; fi
}
want 35 '.' 'uses-permission 총수'
want 1 'gms.permission.AD_ID' 'AD_ID'
want 0 'permission.SYSTEM_ALERT_WINDOW' 'SYSTEM_ALERT_WINDOW'
want 0 'permission.CAMERA' 'CAMERA'
want 0 'permission.RECORD_AUDIO' 'RECORD_AUDIO'
want 0 'FOREGROUND_SERVICE_MEDIA_PLAYBACK' 'FGS_MEDIA_PLAYBACK'
want 1 'permission.INTERNET' 'INTERNET'
want 1 'permission.ACCESS_FINE_LOCATION' 'ACCESS_FINE_LOCATION'
want 1 'permission.POST_NOTIFICATIONS' 'POST_NOTIFICATIONS'

note ""
note "=== ② 경로 구조 ================================================"
python3 - "$AAB" > "$TMP/paths.txt" <<'PY'
import sys, zipfile, collections
z = zipfile.ZipFile(sys.argv[1])
n = z.namelist()
print("항목 %d" % len(n))
for k, v in sorted(collections.Counter(p.split("/")[0] for p in n).items()):
    print("  %-18s %d" % (k, v))
for k, v in sorted(collections.Counter("/".join(p.split("/")[:2]) for p in n if p.startswith("base/")).items()):
    print("  %-26s %d" % (k, v))
PY
sed 's/^/  /' "$TMP/paths.txt"
for want_path in base/manifest/AndroidManifest.xml base/assets/index.android.bundle base/dex BundleConfig.pb; do
  if python3 -c "import sys,zipfile;n=zipfile.ZipFile(sys.argv[1]).namelist();sys.exit(0 if any(p.startswith(sys.argv[2]) for p in n) else 1)" "$AAB" "$want_path"; then
    note "  ✓ $want_path"
  else
    bad "없다: $want_path"
  fi
done

note ""
note "=== ③ 번들 — 환경변수·광고 단위 ================================"
python3 - "$AAB" "$APK" <<'PY'
import sys, zipfile, re

REAL_AD = "ca-app-pub-8655981738970005" + "/" + "8011439612"

def bundle(path, inner):
    return zipfile.ZipFile(path).read(inner)

aab = bundle(sys.argv[1], "base/assets/index.android.bundle")
apk = bundle(sys.argv[2], "assets/index.android.bundle")
print("  번들 크기  aab %d · apk %d" % (len(aab), len(apk)))

def has(buf, s):
    """ASCII는 그대로, 한글은 Hermes가 UTF-16LE로도 둔다 — 둘 다 본다"""
    return s.encode() in buf or s.encode("utf-16-le") in buf

checks = [
    ("supabase URL", "supabase.co", True, True),
    # 주의: anon key는 **JWT가 아니다.** 새 형식(sb_publishable_...)이다.
    # 처음에 eyJ로 찾고 「번들에 키가 없다」로 읽을 뻔했다 — 검사가 틀렸지
    # 번들이 아니었다. **접두사만 본다. 키 자체를 여기 적지 마라.**
    ("anon key(sb_publishable)", "sb_publishable_", True, True),
    ("auth 확인 리다이렉트", "/auth/confirm", True, True),
]
for name, needle, want_aab, want_apk in checks:
    a, p = has(aab, needle), has(apk, needle)
    ok = (a == want_aab) and (p == want_apk)
    print("  %s %-22s aab=%s apk=%s" % ("OK" if ok else "x ", name, a, p))
    if not ok:
        sys.exit(1)

# ⚠ 여기가 핵심이다 — production 프로필은 **실제 단위 ID**여야 하고
#   production-apk(테스트 프로필)에는 **없어야** 한다. 한쪽만 보면 못 가른다.
a, p = has(aab, REAL_AD), has(apk, REAL_AD)
print("  %s 실제 광고 단위 ID     aab=%s apk=%s  (기대: aab=True apk=False)"
      % ("OK" if (a and not p) else "x ", a, p))
if not (a and not p):
    sys.exit(1)

# 픽스처 — **문구가 번들에 있는 것은 정상이다.** 단언하지 않고 알리기만 한다.
#
#   서랍에 이미 적혀 있다: 첫 가드가 `__DEV__`였을 때는 Metro가 블록을 통째로
#   접어 없애서 모듈이 릴리스 번들에 안 들어갔다. 그런데 스토어 스크린샷은
#   **릴리스 빌드로 찍어야** 해서(dev client가 헤더를 가린다) 그 가드를 뺐고,
#   그 대가로 **모듈이 번들에 들어간다 — 잠든 채로.**
#   안전장치는 「번들에 없다」가 아니라 **「켜진 빌드는 Play에 올릴 수가 없다」**다
#   (screenshot 프로필은 APK만 뽑고 Play는 신규 앱에 AAB만 받는다).
#   그러니 문구가 있다고 FAIL을 내면 **설계를 모르는 검사**가 된다.
for name in ("다음 달 정기전, 어느 요일이 좋으세요?",):
    a, p = has(aab, name), has(apk, name)
    print("  -- 픽스처 문구(잠든 모듈)   aab=%s apk=%s  — 있는 것이 정상" % (a, p))
PY
[ $? -eq 0 ] || bad "번들 검사 실패"

note ""
note "=== ④ 버전 ====================================================="
BT="${BUNDLETOOL:-$HOME/tools/bundletool.jar}"
java -jar "$BT" dump manifest --bundle "$AAB" 2>/dev/null > "$TMP/man.xml" || { bad "매니페스트를 못 읽었다"; }
grep -o 'android:versionCode="[0-9]*"' "$TMP/man.xml" | head -1 | sed 's/^/  aab /'
grep -o 'android:versionName="[^"]*"' "$TMP/man.xml" | head -1 | sed 's/^/  aab /'
grep -o 'package="[^"]*"' "$TMP/man.xml" | head -1 | sed 's/^/  aab /'
"$HERE/../node_modules/.bin/true" 2>/dev/null || true
AAPT="$(ls -1 "$HOME"/Android/Sdk/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)"
if [ -n "$AAPT" ]; then
  "$AAPT" dump badging "$APK" 2>/dev/null | head -1 | sed 's/^/  apk /'
fi

note ""
if [ "$FAIL" -eq 0 ]; then
  note "AAB 정적 판정 — 전부 통과"
else
  note "x AAB 정적 판정 — 실패가 있다"
fi
exit "$FAIL"
