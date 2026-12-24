// 내보내기(65)와 회원 탈퇴(67)가 함께 쓰는 정산 안내 — 두 화면의 말이 어긋나지 않게 한 곳에 둔다.
// 지금 서버의 실제 동작이다(scripts/check-member-removal.mjs): 멤버 행이 지워지면 납부 기록도 지워지고, 정산의 총액·1인당 금액은 남는다.
// docs/server-approval/03 을 적용하거나 탈퇴 기록 처리가 정해지면 여기와 MemberSheet·DeleteAccountSheet·teamStore.checkRemoval 의 문구를 바꾼다.
export const PAST_SETTLEMENT_NOTE = '지난 정산의 총액과 인원은 그대로 보이지만, 낸 사람 목록에서는 빠져요.';
export const OPEN_SETTLEMENT_NOTE = '진행 중인 정산에서는 내 몫이 빠져 걷을 금액이 그만큼 줄어요.';
