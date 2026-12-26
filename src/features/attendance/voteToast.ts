// 참석·불참·미정 버튼 → 기존 vote 그대로 부르고, 끝난 뒤 내 표가 바뀌었는지 보고 짧은 확인 토스트.
// 투표 로직(대기 순번·승격 알림·다시 불러오기)은 attendanceStore.vote 그대로다.
import { showToast } from '../../components/Toast';
import { OFFLINE_MESSAGE, useOnline } from '../../lib/online';
import { useTeamStore } from '../team/stores/teamStore';
import { useAttendanceStore } from './stores/attendanceStore';
import { VOTE_CLOSED } from './utils/voteDeadline';
import type { AttendanceStatus } from '../../types/database';

const LABEL: Record<AttendanceStatus, string> = { attend: '참석', absent: '불참', undecided: '보류' };

function myVote(matchId: string) {
  const me = useTeamStore.getState().activeTeam?.membershipId;
  return useAttendanceStore.getState().matches.find((m) => m.id === matchId)?.votes.find((v) => v.team_member_id === me)?.status;
}

export async function voteWithToast(matchId: string, status: AttendanceStatus, quietOnSuccess = false) {
  if (myVote(matchId) === status) return; // 같은 버튼 다시 누름 — vote도 아무것도 안 한다
  const team = useTeamStore.getState().activeTeam?.team.id;
  await useAttendanceStore.getState().vote(matchId, status);
  if (useTeamStore.getState().activeTeam?.team.id !== team) return; // 그 사이 팀을 바꿨다 — 이전 팀 결과는 알리지 않는다
  const saved = myVote(matchId) === status;
  if (saved && quietOnSuccess) return; // 화면이 저장 결과를 따로 보여 준다
  showToast({ message: saved ? `${LABEL[status]}${status === 'undecided' ? '로' : '으로'} 바꿨어요` : useAttendanceStore.getState().error === VOTE_CLOSED ? VOTE_CLOSED : useOnline.getState().online ? '투표를 저장하지 못했어요. 다시 눌러 주세요' : OFFLINE_MESSAGE });
}
