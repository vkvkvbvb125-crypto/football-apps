import { withSupabase } from 'npm:@supabase/server@^1';

// 대기자 승격 알림: 참석을 취소한 멤버의 앱이 경기 id 만 보낸다.
// 누구에게 보낼지는 서버 기록(waitlist_promotions, 20261220000500 트리거)만 따른다 — 앱이 대상을 지정할 수 없다.
// claim_waitlist_promotions 가 "아직 안 보냈고, 지금도 같은 참석 투표로 정원 안"인 승격만 한 번 넘겨준다
// (그 사이 취소한 사람·이미 보낸 승격은 빠짐, 동시 호출도 한쪽만 받음). 문구는 서버 고정.
export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const callerId = ctx.userClaims?.id;
    if (!callerId) {
      return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { matchId } = await req.json();
    if (typeof matchId !== 'string') {
      return Response.json({ error: 'matchId가 필요합니다.' }, { status: 400 });
    }

    const { data: match, error: matchError } = await ctx.supabaseAdmin
      .from('matches')
      .select('id, team_id, match_date, teams(name)')
      .eq('id', matchId)
      .maybeSingle();
    if (matchError) return Response.json({ error: matchError.message }, { status: 400 });
    if (!match) return Response.json({ error: '경기를 찾을 수 없습니다.' }, { status: 404 });

    const { data: caller } = await ctx.supabaseAdmin
      .from('team_members')
      .select('id')
      .eq('team_id', match.team_id)
      .eq('user_id', callerId)
      .maybeSingle();
    if (!caller) return Response.json({ error: '이 팀의 멤버가 아닙니다.' }, { status: 403 });

    const { data: claimed, error: claimError } = await ctx.supabaseAdmin.rpc('claim_waitlist_promotions', { p_match_id: matchId });
    if (claimError) return Response.json({ error: claimError.message }, { status: 400 });
    const userIds = ((claimed ?? []) as { user_id: string }[]).map((r) => r.user_id);
    if (userIds.length === 0) return Response.json({ sent: 0 });

    const { data: profiles, error: profilesError } = await ctx.supabaseAdmin
      .from('profiles')
      .select('push_token')
      .in('id', userIds);
    if (profilesError) return Response.json({ error: profilesError.message }, { status: 400 });

    const teamName = (match.teams as { name?: string } | null)?.name ?? '';
    const dateLabel = new Date(match.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });
    const title = `${teamName} 참석 확정`;
    const body = `${dateLabel} 경기 대기에서 참석으로 확정됐어요`;

    const { error: notifError } = await ctx.supabaseAdmin
      .from('notifications')
      .insert(userIds.map((userId) => ({ team_id: match.team_id, user_id: userId, title, body })));
    if (notifError) return Response.json({ error: notifError.message }, { status: 400 });

    const tokens = (profiles ?? []).map((p) => p.push_token).filter((t): t is string => !!t);
    if (tokens.length === 0) return Response.json({ sent: 0 });

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(
        tokens.map((to) => ({ to, title, body, sound: 'default', data: { teamId: match.team_id, screen: 'Attendance' } }))
      ),
    });
    return Response.json({ sent: tokens.length, result: await pushRes.json() });
  }),
};
