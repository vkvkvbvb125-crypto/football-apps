import { withSupabase } from 'npm:@supabase/server@^1';
import { sendPushes } from './push.ts';

export default {
  // 사용자 JWT 필수: anon 키만으로는 호출할 수 없다.
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const callerId = ctx.userClaims?.id;
    if (!callerId) {
      return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { teamId, title, body, excludeUserId, userIds: targetUserIds, screen } = await req.json();
    // 알림을 눌렀을 때 열 탭 (앱 pushTarget.ts 의 PUSH_SCREENS 와 같은 목록)
    const pushScreen = ['Home', 'Attendance', 'Matchday', 'Assignment', 'Settlement', 'Team'].includes(screen) ? screen : undefined;
    if (typeof teamId !== 'string' || typeof title !== 'string' || typeof body !== 'string' || !title || !body) {
      return Response.json({ error: 'teamId, title, body가 필요합니다.' }, { status: 400 });
    }
    if (title.length > 100 || body.length > 500) {
      return Response.json({ error: '알림 제목/내용이 너무 깁니다.' }, { status: 400 });
    }

    // 호출자가 그 팀 멤버인지 확인. 특정 인원 지정(독촉)은 팀장만.
    const { data: caller, error: callerError } = await ctx.supabaseAdmin
      .from('team_members')
      .select('role')
      .eq('team_id', teamId)
      .eq('user_id', callerId)
      .maybeSingle();
    if (callerError) {
      return Response.json({ error: callerError.message }, { status: 400 });
    }
    if (!caller) {
      return Response.json({ error: '이 팀의 멤버가 아닙니다.' }, { status: 403 });
    }
    // 팀 전체 알림·특정 인원 알림 모두 팀장만 (일반 멤버가 팀 전체에 임의 푸시를 보내지 못하게)
    // 빈 목록은 '받을 사람 없음'이다 — 팀 전체로 읽지 않는다
    const hasTargets = Array.isArray(targetUserIds);
    if (caller.role !== 'admin') {
      return Response.json({ error: '팀장만 팀 알림을 보낼 수 있습니다.' }, { status: 403 });
    }

    let userIds: string[];
    if (hasTargets) {
      // 특정 인원만 대상 (예: 미투표자 독촉) — 그래도 같은 팀 소속인지는 확인한다
      const { data: members, error: membersError } = await ctx.supabaseAdmin
        .from('team_members')
        .select('user_id')
        .eq('team_id', teamId)
        .in('user_id', targetUserIds);
      if (membersError) {
        return Response.json({ error: membersError.message }, { status: 400 });
      }
      userIds = (members ?? []).map((m) => m.user_id).filter((id) => id !== excludeUserId);
    } else {
      const { data: members, error: membersError } = await ctx.supabaseAdmin
        .from('team_members')
        .select('user_id')
        .eq('team_id', teamId);
      if (membersError) {
        return Response.json({ error: membersError.message }, { status: 400 });
      }
      userIds = (members ?? []).map((m) => m.user_id).filter((id) => id !== excludeUserId);
    }
    // recipients = 앱 알림함에 남긴 사람 수, sent = 푸시를 보내려 한 기기 수, result = 기기별 결과
    if (userIds.length === 0) {
      return Response.json({ sent: 0, recipients: 0 });
    }

    const { error: notifError } = await ctx.supabaseAdmin
      .from('notifications')
      .insert(userIds.map((userId) => ({ team_id: teamId, user_id: userId, title, body })));
    if (notifError) {
      return Response.json({ error: notifError.message }, { status: 400 });
    }

    const { data: profiles, error: profilesError } = await ctx.supabaseAdmin
      .from('profiles')
      .select('push_token')
      .in('id', userIds);
    if (profilesError) {
      return Response.json({ error: profilesError.message }, { status: 400 });
    }

    const tokens = (profiles ?? []).map((p) => p.push_token).filter((t): t is string => !!t);
    if (tokens.length === 0) {
      return Response.json({ sent: 0, recipients: userIds.length });
    }

    // channelId: 앱이 만드는 Android 채널(높은 중요도) — 없으면 기본 채널로 가서 배너가 안 뜰 수 있다
    const messages = tokens.map((to) => ({ to, title, body, sound: 'default', channelId: 'default', priority: 'high', data: { teamId, screen: pushScreen } }));

    const { ok, data, dead } = await sendPushes(messages);
    if (dead.length > 0) {
      // 앱을 지운 기기. 다시 설치하면 앱이 새로 등록한다
      const { error: deadError } = await ctx.supabaseAdmin.from('profiles').update({ push_token: null }).in('push_token', dead);
      if (deadError) console.error('notify-team dead tokens', deadError);
    }
    if (!ok) {
      // 인앱 알림은 이미 저장됨 — 푸시만 실패. 호출한 쪽에서 실패를 알 수 있게 상태 코드를 전달
      return Response.json({ error: '푸시 전송 실패', sentInApp: userIds.length, result: { data } }, { status: 502 });
    }

    return Response.json({ sent: tokens.length, recipients: userIds.length, result: { data } });
  }),
};
