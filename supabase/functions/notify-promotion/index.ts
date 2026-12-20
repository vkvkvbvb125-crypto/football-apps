import { withSupabase } from 'npm:@supabase/server@^1';

// 대기자 승격 알림: 참석을 취소한 멤버의 앱이 경기 id(또는 멤버를 내보낸 총무의 앱이 팀 id)만 보낸다.
// 누구에게 보낼지는 서버 기록(waitlist_promotions, 20261220000500 트리거)만 따른다 — 앱이 대상을 지정할 수 없다.
// claim_waitlist_promotions 는 그 팀 전체에서 "아직 안 보냈고, 지금도 같은 참석 투표로 정원 안"인 승격을 한 번 넘겨준다
// (계정 삭제·내보내기 cascade 로 생긴 승격도 여기서 함께 수거). 발송 성공 뒤에만 notified_at 을 확정하고,
// 푸시가 실패하면 되돌려 다음 호출이 다시 보낸다. 문구는 서버 고정.
export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const callerId = ctx.userClaims?.id;
    if (!callerId) {
      return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { matchId, teamId: bodyTeamId } = await req.json();
    let teamId: string | null = typeof bodyTeamId === 'string' ? bodyTeamId : null;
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

    const { data: claimed, error: claimError } = await ctx.supabaseAdmin.rpc('claim_waitlist_promotions', { p_team_id: teamId });
    if (claimError) return Response.json({ error: claimError.message }, { status: 400 });
    const rows = (claimed ?? []) as { id: string; match_id: string; user_id: string }[];
    if (rows.length === 0) return Response.json({ sent: 0 });
    const ids = rows.map((r) => r.id);
    const finish = (sent: boolean) => ctx.supabaseAdmin.rpc('finish_waitlist_promotions', { p_ids: ids, p_sent: sent });

    try {
      const [{ data: matches, error: matchesError }, { data: team }, { data: profiles, error: profilesError }] = await Promise.all([
        ctx.supabaseAdmin.from('matches').select('id, match_date').in('id', [...new Set(rows.map((r) => r.match_id))]),
        ctx.supabaseAdmin.from('teams').select('name').eq('id', teamId).maybeSingle(),
        ctx.supabaseAdmin.from('profiles').select('id, push_token').in('id', rows.map((r) => r.user_id)),
      ]);
      if (matchesError || profilesError) throw matchesError ?? profilesError;

      const dateOf = new Map((matches ?? []).map((m) => [m.id, m.match_date as string]));
      const tokenOf = new Map((profiles ?? []).map((p) => [p.id, p.push_token as string | null]));
      const title = `${team?.name ?? ''} 참석 확정`;
      const messages = rows.map((r) => ({
        userId: r.user_id,
        body: `${new Date(dateOf.get(r.match_id) ?? '').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' })} 경기 대기에서 참석으로 확정됐어요`,
        token: tokenOf.get(r.user_id) ?? null,
      }));

      // 푸시 먼저: 실패하면 기록을 되돌려 재시도. 성공 뒤 앱 알림함 기록 (여기서 실패해도 푸시는 이미 갔으니 중복 발송하지 않음)
      const pushes = messages.filter((m) => m.token);
      let result: unknown = null;
      if (pushes.length > 0) {
        const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(
            pushes.map((m) => ({ to: m.token, title, body: m.body, sound: 'default', data: { teamId, screen: 'Attendance' } }))
          ),
        });
        if (!pushRes.ok) throw new Error(`push ${pushRes.status}`);
        result = await pushRes.json();
      }
      await finish(true);

      const { error: notifError } = await ctx.supabaseAdmin
        .from('notifications')
        .insert(messages.map((m) => ({ team_id: teamId, user_id: m.userId, title, body: m.body })));
      if (notifError) return Response.json({ error: notifError.message, sent: pushes.length }, { status: 500 });
      return Response.json({ sent: pushes.length, result });
    } catch (err) {
      await finish(false);
      return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
    }
  }),
};
