import { withSupabase } from 'npm:@supabase/server@^1';
import { deliverPromotions } from './deliver.ts';

// 대기자 승격 알림. 누구에게 보낼지·문구는 서버 기록(waitlist_promotions, 20261220000500)만 따른다 — 호출자가 대상을 지정할 수 없다.
// - user 호출: 참석을 취소한 멤버의 앱이 경기 id(또는 멤버를 내보낸 총무의 앱이 팀 id)를 보낸다 → 그 팀만 수거.
// - secret 호출: pg_cron 매분 예약 실행(20261220000600) → 모든 팀 수거 (계정 삭제·탈퇴 cascade 승격 포함).
// 수거·발송·확정은 deliver.ts (상태 규칙은 20261220000700).

export default {
  fetch: withSupabase({ auth: ['user', 'secret'] }, async (req, ctx) => {
    let teamId: string | null = null;
    if (ctx.authMode === 'user') {
      const callerId = ctx.userClaims?.id;
      if (!callerId) return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 });

      const { matchId, teamId: bodyTeamId } = await req.json();
      teamId = typeof bodyTeamId === 'string' ? bodyTeamId : null;
      if (!teamId) {
        if (typeof matchId !== 'string') {
          return Response.json({ error: 'matchId 또는 teamId가 필요합니다.' }, { status: 400 });
        }
        const { data: match, error: matchError } = await ctx.supabaseAdmin
          .from('matches')
          .select('team_id')
          .eq('id', matchId)
          .maybeSingle();
        if (matchError) return Response.json({ error: matchError.message }, { status: 400 });
        if (!match) return Response.json({ error: '경기를 찾을 수 없습니다.' }, { status: 404 });
        teamId = match.team_id as string;
      }

      const { data: caller } = await ctx.supabaseAdmin
        .from('team_members')
        .select('id')
        .eq('team_id', teamId)
        .eq('user_id', callerId)
        .maybeSingle();
      if (!caller) return Response.json({ error: '이 팀의 멤버가 아닙니다.' }, { status: 403 });
    }

    const { status, body } = await deliverPromotions((fn, args) => ctx.supabaseAdmin.rpc(fn, args), teamId);
    return Response.json(body, { status });
  }),
};
