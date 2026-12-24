import { useAuthStore } from '../auth/stores/authStore';
import { useTeamStore } from '../team/stores/teamStore';

/** 멈춘 데부터 다시: 로그인 확인을 못 했으면 그것부터, 팀을 못 불러왔으면 팀을. 나머지는 화면이 연결을 보고 스스로 불러온다 */
export async function reconnect() {
  if (useAuthStore.getState().unreachable || !useAuthStore.getState().initialized) return useAuthStore.getState().checkSession();
  const { loaded, membershipsFailed } = useTeamStore.getState();
  if (useAuthStore.getState().session && (membershipsFailed || !loaded)) return useTeamStore.getState().loadMemberships();
}
