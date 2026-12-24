# 아이콘 색 (CEO 지시 2026-12-24)

토큰 `iconTones` (src/theme.ts) — 같은 종류 아이콘은 앱 어디서나 같은 색. 글리프 = fg, 상자 면 = 같은 색 12%, 테두리 = 같은 색 28%.
킥데이 팔레트 두 색만: 노랑 `colors.yellow #FFC94D`, 초록 `colors.green #6EFF87`.

| 토큰 | 값 | 아이콘 | 쓰인 곳 |
|---|---|---|---|
| `iconTones.notice` | #FFC94D | megaphone | 홈 팀 소식 공지 상자 |
| `iconTones.money` | #FFC94D | wallet · calculator | 홈 팀 소식 정산 상자, 정산 빈 화면 2단계(정산 만들기) |
| `iconTones.alert` | #FFC94D | notifications(종) | 홈 미투표 독촉 버튼 글리프, 정산 미납 독촉 버튼 글리프(빨강→노랑), 권한 요청 알림 상자, 설정 알림 행 |
| `iconTones.poll` | #6EFF87 | stats-chart | 홈 팀 소식 투표 상자 |
| `iconTones.people` | #6EFF87 | people | 홈 참석 명단 버튼 상자, 마이페이지 팀 설정 행 |
| `iconTones.add` | #6EFF87 | add · add-circle | 홈 경기 만들기 버튼 상자, 팀 공지·투표 작성 아이콘 |
| `iconTones.settings` | #6EFF87 | settings | 팀 화면 팀 설정 상자, 마이페이지 설정 행 |
| `iconTones.location` | #6EFF87 | location | 권한 요청 위치 상자, 설정 위치 행 |
| `iconTones.match` | #6EFF87 | football | 정산 빈 화면 1단계 |
| `iconTones.check` | #6EFF87 | checkmark-done | 정산 빈 화면 3단계 |

대비 (글리프 vs 옅은 상자 면을 실제 바닥에 섞은 색, WCAG 1.4.11 비글자 3:1 기준, `scripts/check-chip-contrast.ts` 가 점검):
노랑 8.31(card)·10.29(bgRoot)·5.51(heroTop, 가장 밝은 면) / 초록 9.44(card)·11.89(bgRoot)·6.22(heroTop). 전체 값은 아래.

그대로 둔 것: 흰 제목·숫자, 회색 보조, 초록 버튼(면 위 어두운 글리프 포함), 행성 구, 탭바·헤더 종 아이콘(네비게이션), 노란 강조 글씨, 셰브론(›) 등 방향 표시.
버튼 안 아이콘(미투표 독촉)은 버튼 면·글자를 그대로 두고 글리프에만 색을 넣었다. 크기·간격은 바꾸지 않았다(상자 테두리 1px 은 고정 크기 안쪽).

캡처: `before/`(노란 글씨 적용 후 상태) · `after/`. 모든 변화가 기존 예시 데이터로 보인다(홈 총무 화면, 팀, 정산 빈 화면, 권한 요청, 설정, 마이페이지).

```
icon.notice on #232413(#050D0B): 10.29
icon.notice on #272a18(#091411): 9.59
icon.notice on #2e3523(#11211D): 8.31
icon.notice on #2d3421(#10201B): 8.44
icon.notice on #335533(#174530): 5.51
icon.money on #232413(#050D0B): 10.29
icon.money on #272a18(#091411): 9.59
icon.money on #2e3523(#11211D): 8.31
icon.money on #2d3421(#10201B): 8.44
icon.money on #335533(#174530): 5.51
icon.alert on #232413(#050D0B): 10.29
icon.alert on #272a18(#091411): 9.59
icon.alert on #2e3523(#11211D): 8.31
icon.alert on #2d3421(#10201B): 8.44
icon.alert on #335533(#174530): 5.51
icon.poll on #122a1a(#050D0B): 11.89
icon.poll on #15301f(#091411): 11.07
icon.poll on #1c3c2a(#11211D): 9.44
icon.poll on #1b3b28(#10201B): 9.58
icon.poll on #215b3a(#174530): 6.22
icon.people on #122a1a(#050D0B): 11.89
icon.people on #15301f(#091411): 11.07
icon.people on #1c3c2a(#11211D): 9.44
icon.people on #1b3b28(#10201B): 9.58
icon.people on #215b3a(#174530): 6.22
icon.add on #122a1a(#050D0B): 11.89
icon.add on #15301f(#091411): 11.07
icon.add on #1c3c2a(#11211D): 9.44
icon.add on #1b3b28(#10201B): 9.58
icon.add on #215b3a(#174530): 6.22
icon.settings on #122a1a(#050D0B): 11.89
icon.settings on #15301f(#091411): 11.07
icon.settings on #1c3c2a(#11211D): 9.44
icon.settings on #1b3b28(#10201B): 9.58
icon.settings on #215b3a(#174530): 6.22
icon.location on #122a1a(#050D0B): 11.89
icon.location on #15301f(#091411): 11.07
icon.location on #1c3c2a(#11211D): 9.44
icon.location on #1b3b28(#10201B): 9.58
icon.location on #215b3a(#174530): 6.22
icon.match on #122a1a(#050D0B): 11.89
icon.match on #15301f(#091411): 11.07
icon.match on #1c3c2a(#11211D): 9.44
icon.match on #1b3b28(#10201B): 9.58
icon.match on #215b3a(#174530): 6.22
icon.check on #122a1a(#050D0B): 11.89
icon.check on #15301f(#091411): 11.07
icon.check on #1c3c2a(#11211D): 9.44
icon.check on #1b3b28(#10201B): 9.58
icon.check on #215b3a(#174530): 6.22
```
