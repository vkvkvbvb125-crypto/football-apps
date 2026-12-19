import { withSupabase } from 'npm:@supabase/server@^1';

// 대기자 승격 알림: 참석을 취소한 멤버의 앱이 "정원 안으로 들어온 사람"을 보내면,
// 서버가 그 사람들이 지금 실제로 정원 안인지 다시 확인한 뒤 정해진 문구로만 보낸다.
// (일반 멤버도 부를 수 있으므로 제목·내용은 받지 않는다)
export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const callerId = ctx.userClaims?.id;
    if (!callerId) {
      return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { matchId, teamMemberIds } = await req.json();
    if (typeof matchId !== 'string' || !Array.isArray(teamMemberIds) || teamMemberIds.length === 0 || teamMemberIds.length > 50) {
      return Response.json({ error: 'matchId, teamMemberIds가 필요합니다.' }, { status: 400 });
    }

    const { data: match, error: matchError } = await ctx.supabaseAdmin
      .from('matches')
      .select('id, team_id, capacity, match_date, status, teams(name)')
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

    // 앱 resolveCapacity 와 같은 순서: 참석 투표를 updated_at, team_member_id 오름차순 → 앞에서 capacity 명
    const { data: votes, error: votesError } = await ctx.supabaseAdmin
      .from('attendance_votes')
      .select('team_member_id, updated_at')
      .eq('match_id', matchId)
      .eq('status', 'attend')
      .order('updated_at', { ascending: true })
      .order('team_member_id', { ascending: true });
    if (votesError) return Response.json({ error: votesError.message }, { status: 400 });
    const confirmed = new Set((votes ?? []).slice(0, match.capacity).map((v) => v.team_member_id));
    // 부른 사람은 방금 빠진 사람이어야 한다 (정원 안 참석자가 임의로 부르는 것 차단)
    if (confirmed.has(caller.id)) {
      return Response.json({ error: '참석을 취소한 뒤에만 보낼 수 있습니다.' }, { status: 403 });
    }
    const targets = teamMemberIds.filter((id: unknown) => typeof id === 'string' && confirmed.has(id));
    if (targets.length === 0) return Response.json({ sent: 0 });

    const { data: members, error: membersError } = await ctx.supabaseAdmin
      .from('team_members')
      .select('user_id, profiles(push_token)')
      .eq('team_id', match.team_id)
      .in('id', targets);
    if (membersError) return Response.json({ error: membersError.message }, { status: 400 });

    const teamName = (match.teams as { name?: string } | null)?.name ?? '';
    const dateLabel = new Date(match.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });
    const title = `${teamName} 참석 확정`;
    const body = `${dateLabel} 경기 대기에서 참석으로 확정됐어요`;

    const userIds = (members ?? []).map((m) => m.user_id);
    const { error: notifError } = await ctx.supabaseAdmin
      .from('notifications')
      .insert(userIds.map((userId) => ({ team_id: match.team_id, user_id: userId, title, body })));
    if (notifError) return Response.json({ error: notifError.message }, { status: 400 });

    const tokens = (members ?? [])
      .map((m) => (m.profiles as { push_token?: string | null } | null)?.push_token)
      .filter((t): t is string => !!t);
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
