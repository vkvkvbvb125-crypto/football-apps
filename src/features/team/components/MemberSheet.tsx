// 멤버 정보·관리 시트 — 누구나 역할·포지션·다음 경기 응답을 보고, 팀장만 실력·역할을 바꾸고 내보낼 수 있다.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FieldLabel } from '../../../components/Field';
import { ListGroup, ListRow } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Segmented } from '../../../components/Segmented';
import { Sheet } from '../../../components/Sheet';
import { SwitchRow } from '../../../components/SwitchRow';
import { showToast, tell } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { confirmThen } from '../../../lib/confirm';
import { isKeeper } from '../../../lib/sport';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import type { SkillTag } from '../../../types/database';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { PAST_SETTLEMENT_NOTE } from '../../settlement/utils/leaving';
import { LEVELS } from '../../skill/skillLevel';
import type { TeamMemberWithProfile } from '../services/teamService';
import { isActiveTeam, useTeamStore } from '../stores/teamStore';

const SKILLS = [{ key: '상', label: '상' }, { key: '중', label: '중' }, { key: '하', label: '하' }, { key: '', label: '미지정' }];
const LEVEL_KEYS = [...LEVELS.map((_, i) => ({ key: String(i + 1), label: String(i + 1) })), { key: '', label: '미지정' }];
const levelText = (n: number) => `${n} ${LEVELS[n - 1].name}`;
const VOTE = { attend: '참석', undecided: '보류', absent: '불참' } as const;

export function MemberSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const found = useTeamStore((s) => s.members.find((m) => m.id === id));
  // 닫히는 동안에도 내용이 남아 있게 마지막 사람을 들고 있는다
  const [last, setLast] = useState<TeamMemberWithProfile | undefined>(found);
  useEffect(() => { if (found) setLast(found); }, [found]);
  const member = found ?? last;
  return (
    <Sheet visible={!!found} onClose={onClose} title={member?.displayName ?? '멤버'}>
      {member && <Body key={member.id} member={member} onClose={onClose} />}
    </Sheet>
  );
}

function Body({ member, onClose }: { member: TeamMemberWithProfile; onClose: () => void }) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const setMemberRole = useTeamStore((s) => s.setMemberRole);
  const updateMemberSkillTag = useTeamStore((s) => s.updateMemberSkillTag);
  const updateMemberLevel = useTeamStore((s) => s.updateMemberLevel);
  const setKeeper = useTeamStore((s) => s.setKeeper);
  const removeMember = useTeamStore((s) => s.removeMember);
  const checkRemoval = useTeamStore((s) => s.checkRemoval);
  const next = useAttendanceStore((s) => s.matches.filter((m) => m.team_id === activeTeam?.team.id && m.status !== 'completed' && Date.parse(m.match_date) > Date.now()).sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date))[0]);
  const lock = useLock();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<{ skill?: string; keeper?: boolean } | null>(null); // 저장 중인 값
  const teamId = activeTeam?.team.id;
  const canManage = activeTeam?.role === 'admin';
  const isMe = member.id === activeTeam?.membershipId;
  const admin = member.role === 'admin';
  const busy = lock.busy('save');
  const vote = next?.votes.find((v) => v.team_member_id === member.id)?.status;

  // 한 번에 하나만 저장한다. 시트가 열려 있는 동안 토스트는 뒤에 가려지므로 실패는 시트 안에 적는다
  const save = (job: () => Promise<void>, failed: string, done?: string) =>
    lock.run('save', async () => {
      setError('');
      try {
        await job();
        if (!done || !isActiveTeam(teamId)) return;
        if (lock.alive()) onClose();
        showToast({ message: done });
      } catch (e) {
        if (isActiveTeam(teamId)) (lock.alive() ? setError : tell)(errorText(e, failed));
      }
    });
  // 레벨 서버(docs/server-approval/12)가 있으면 다섯 단계, 없으면 예전 상·중·하
  const { level } = member;
  const skillName = level ? '레벨' : '실력';
  const skill = saving?.skill ?? (level ? String(level.captain ?? '') : member.skillTag ?? '');
  const keeper = saving?.keeper ?? isKeeper(member.position);
  const pickSkill = (key: string) => {
    if (busy || key === skill) return;
    setSaving({ skill: key });
    void save(() => (level ? updateMemberLevel(member.id, key ? Number(key) : null) : updateMemberSkillTag(member.id, (key || null) as SkillTag | null)), `${skillName}을 저장하지 못했어요. 다시 눌러 주세요`).finally(() => setSaving(null));
  };
  const pickKeeper = (on: boolean) => {
    if (busy) return;
    setSaving({ keeper: on });
    void save(() => setKeeper(member.id, on), '골키퍼를 저장하지 못했어요. 다시 눌러 주세요').finally(() => setSaving(null));
  };
  const said = level?.self ? `본인은 ${levelText(level.self)}${level.self <= 3 ? '으로' : '로'} 골랐어요.` : '';
  const changeRole = () => {
    const to = admin ? 'member' : 'admin';
    confirmThen(
      admin ? '팀원으로 변경' : '팀장으로 지정',
      admin ? `${member.displayName}님을 팀원으로 바꿀까요? 경기·정산·멤버 관리를 할 수 없게 돼요.` : `${member.displayName}님을 팀장으로 지정할까요? 경기·정산·멤버를 모두 관리할 수 있게 돼요.`,
      admin ? '팀원으로 변경' : '팀장으로 지정',
      () => { if (isActiveTeam(teamId)) void save(() => setMemberRole(member.id, to), '역할을 바꾸지 못했어요. 다시 시도해 주세요', admin ? `${member.displayName}님을 팀원으로 바꿨어요` : `${member.displayName}님을 팀장으로 지정했어요`); }
    );
  };
  // 무엇이 지워지는지는 실제 외래키 동작 그대로 적는다 (docs/server-approval/03 의 표, scripts/check-member-removal.mjs)
  const remove = async () => {
    let paid = -1;
    await save(async () => { paid = await checkRemoval(member.id); }, '정산 기록을 확인하지 못해 내보내지 않았어요. 다시 시도해 주세요');
    // 확인 창은 저장 잠금을 푼 뒤에 띄운다 — 잠근 채 띄우면 바로 '내보내기'를 눌러도 무시된다
    if (paid >= 0 && isActiveTeam(teamId) && lock.alive()) {
      const gone = ['참석 투표', '팀 나누기', '투표 응답', '체크인·MVP 기록', paid > 0 && `지난 정산의 납부 기록 ${paid}건`].filter(Boolean).join(', ');
      confirmThen(
        '팀에서 내보내기',
        `${member.displayName}님을 팀에서 내보낼까요?\n\n지워져요: ${gone}\n${paid > 0 ? `${PAST_SETTLEMENT_NOTE}\n` : ''}남아요: 득점·도움은 이름 없이, 쓴 공지와 투표는 그대로\n\n되돌릴 수 없어요.`,
        '내보내기',
        () => { if (isActiveTeam(teamId)) void save(() => removeMember(member.id), '내보내지 못했어요. 다시 시도해 주세요', `${member.displayName}님을 내보냈어요`); }
      );
    }
  };

  return (
    <>
      <ListGroup plain>
        <ListRow title="역할" value={`${admin ? '팀장' : '팀원'}${isMe ? ' · 나' : ''}`} />
        {!!member.position?.trim() && <ListRow title="포지션" value={member.position.trim()} />}
        {next && <ListRow title={`${matchWhen(next.match_date).monthDay} 경기`} value={vote ? VOTE[vote] : '미응답'} />}
      </ListGroup>
      {canManage && (
        <>
          <FieldLabel>{skillName}</FieldLabel>
          <View pointerEvents={busy ? 'none' : 'auto'} style={busy && styles.off}>
            <Segmented options={level ? LEVEL_KEYS : SKILLS} value={skill} onChange={pickSkill} accessibilityLabel={skillName} style={styles.skill} />
          </View>
          {level && <Text style={styles.hint}>{skill ? `${levelText(Number(skill))} · ${LEVELS[Number(skill) - 1].about}` : said ? `${said} 팀장이 고르면 그 레벨을 써요.` : '아직 고르지 않아 팀을 나눌 때 3으로 봐요.'}</Text>}
          <Text style={level ? styles.small : styles.hint}>{level ? `${skill && Number(skill) !== level.self ? said : ''} 본인과 팀장만 볼 수 있어요. 누르면 바로 저장돼요.`.trim() : '팀원 화면에는 나오지 않아요. 누르면 바로 저장돼요.'}</Text>
          <SwitchRow title="골키퍼를 맡아요" sub="골키퍼끼리 다른 팀에 넣어요. 팀원에게도 보여요" value={keeper} onChange={pickKeeper} disabled={busy} />
        </>
      )}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {canManage && !isMe && (
        <>
          <PrimaryButton label={admin ? '팀원으로 변경' : '팀장으로 지정'} quiet={admin} loading={busy && !saving} loadingLabel="저장하는 중" onPress={changeRole} style={styles.action} />
          <Pressable onPress={remove} disabled={busy} accessibilityRole="button" style={styles.remove}><Text style={styles.removeText}>팀에서 내보내기</Text></Pressable>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  skill: { backgroundColor: colors.bgRoot },
  off: { opacity: 0.6 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  small: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  action: { marginTop: 16 },
  remove: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 8 },
  removeText: { color: colors.danger, ...font.button, lineHeight: 24 },
});
