#!/usr/bin/env bash
# scripts/demobar.sh — 스토어 스크린샷용 상태바 고정 (SystemUI 데모 모드)
#
#   scripts/demobar.sh on     시계 9:30 · 배터리 100% · 와이파이만 · 알림 숨김
#   scripts/demobar.sh off    원래대로
#
# ⚠ **왜 스크립트인가.** 2026-10-03에 스토어 일곱 장을 다시 찍은 이유의 절반이
#   「장마다 상태바가 갈린다」였다. 손으로 broadcast를 보내면 한두 줄이 빠지고,
#   빠진 장만 시계가 다르다 — 묶음으로 보면 그게 먼저 보인다.
#
# ⚠ **밟아서 안 것 둘** (같은 날):
#   - `wifi show`를 따로 보내면 **무시된다.** `mobile hide`와 **같은 broadcast**여야 한다.
#   - `-e fully true`가 없으면 와이파이에 「!」(인터넷 없음) 배지가 붙는다.
set -euo pipefail

d() { adb shell am broadcast -a com.android.systemui.demo "$@" >/dev/null; }

case "${1:-}" in
  on)
    adb shell settings put global sysui_demo_allowed 1
    d -e command enter
    d -e command clock -e hhmm 0930
    d -e command battery -e level 100 -e plugged false
    # ⚠ 한 번에 보낸다 — 나누면 wifi가 무시된다
    d -e command network -e mobile hide -e wifi show -e level 4 -e fully true
    d -e command notifications -e visible false
    echo "데모 모드 on — 9:30 · 100% · 와이파이 4칸"
    ;;
  off)
    d -e command exit
    adb shell settings put global sysui_demo_allowed 0
    echo "데모 모드 off"
    ;;
  *)
    echo "쓰는 법: scripts/demobar.sh on|off" >&2
    exit 2
    ;;
esac
