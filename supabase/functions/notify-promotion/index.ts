import { withSupabase } from 'npm:@supabase/server@^1';

// 대기자 승격 알림. 누구에게 보낼지·문구는 서버 기록(waitlist_promotions, 20261220000500)만 따른다 — 호출자가 대상을 지정할 수 없다.
// - user 호출: 참석을 취소한 멤버의 앱이 경기 id(또는 멤버를 내보낸 총무의 앱이 팀 id)를 보낸다 → 그 팀만 수거.
// - secret 호출: pg_cron 매분 예약 실행(20261220000600) → 모든 팀 수거 (계정 삭제·탈퇴 cascade 승격 포함).
// claim 이 돌려준 push=false 건(앞 실행이 확정 전에 멈춤·시도 5회 초과)은 중복 푸시 대신 알림함만 확정한다.
// Expo 티켓별 status 를 보고 실패한 대상만 retry 로 되돌린다. 확정(finish)은 notified_at + 알림함 저장을 한 트랜잭션으로.
type Claimed = { id: string; team_id: string; push_token: string | null; push: boolean; title: string; body: string };
type Ticket = { status?: string; details?: { error?: string } };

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

    const { data: claimed, error: claimError } = await ctx.supabaseAdmin.rpc('claim_waitlist_promotions', { p_team_id: teamId });
    if (claimError) return Response.json({ error: claimError.message }, { status: 500 });
    const rows = (claimed ?? []) as Claimed[];
    if (rows.length === 0) return Response.json({ sent: 0, retry: 0 });

    // 토큰 없음·push=false → 푸시 없이 알림함만 확정
    const done = rows.filter((r) => !(r.push && r.push_token)).map((r) => r.id);
    const retry: string[] = [];
    const pushes = rows.filter((r) => r.push && r.push_token);
    let sent = 0;
    for (let i = 0; i < pushes.length; i += 100) {
      const chunk = pushes.slice(i, i + 100); // Expo 요청당 최대 100건
      try {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(
            chunk.map((r) => ({ to: r.push_token, title: r.title, body: r.body, sound: 'default', data: { teamId: r.team_id, screen: 'Attendance' } }))
          ),
        });
        if (!res.ok) throw new Error(`push ${res.status}`);
        const tickets = (await res.json())?.data as Ticket[] | undefined;
        if (!Array.isArray(tickets)) throw new Error('push 응답에 티켓 없음');
        chunk.forEach((r, j) => {
          const t = tickets[j];
          if (t?.status === 'ok') {
            done.push(r.id);
            sent++;
          } else if (t?.details?.error === 'DeviceNotRegistered') {
            done.push(r.id); // 앱 삭제 등으로 다시 보내도 안 감 → 알림함만
          } else {
            retry.push(r.id);
          }
        });
      } catch (err) {
        console.error('notify-promotion push', err);
        retry.push(...chunk.map((r) => r.id));
      }
    }

    // 실패하면 행은 claimed_at 이 남아 5분 뒤 push=false 로 다시 수거된다(중복 푸시 없이 알림함만)
    const { error: finishError } = await ctx.supabaseAdmin.rpc('finish_waitlist_promotions', { p_done: done, p_retry: retry });
    if (finishError) {
      console.error('notify-promotion finish', finishError);
      return Response.json({ error: finishError.message, sent }, { status: 500 });
    }
    return Response.json({ sent, retry: retry.length }, { status: retry.length > 0 ? 502 : 200 });
  }),
};
