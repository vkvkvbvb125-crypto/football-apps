// 경기 결과 — Kickday 시안 40(경기 종료)·42(자동 종료). MVP 는 팀원들이 한 표씩 고르고, 팀장은 정산으로 이어 간다.
import { useState } from 'react';
import { Image, StyleSheet, View, type ImageStyle } from 'react-native';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { Kit } from '../../../kickday/Kit';
import { colors, font } from '../../../theme';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { useMatchdayStore } from '../stores/matchdayStore';
import { mvpWinners, winnerOf } from '../utils/matchday';
import { ScoreBoard } from './Arena';
import { GoalLog } from './GoalLog';
import type { RecordView } from './RecordPanel';

const trophy = require('../../../kickday/assets/trophy.png');

interface Props {
  v: RecordView;
  match: MatchWithVotes;
  isAdmin: boolean;
  me: string;
  confirmed: string[];
  /** 그 사람의 편 (유니폼 색). 모르면 -1 */
  sideOf: (id: string) => number;
  /** 정산이 이미 있다 */
  settled: boolean;
  onFix: () => void;
  onFinish: () => void;
  onSettle: () => void;
}

export function ResultPanel({ v, match, isAdmin, me, confirmed, sideOf, settled, onFix, onFinish, onSettle }: Props) {
  const { mvpVotes, checkins, quarters, memberRecords, voteMvp } = useMatchdayStore();
  const [picking, setPicking] = useState(false);
  const auto = match.status !== 'completed'; // 팀장이 끝내지 않았는데 시간이 지나 끝난 것으로 본다
  const keys = v.sides.map((s) => s.key);
  const score = Object.fromEntries(v.sides.map((s) => [s.key, s.score]));
  const total = v.sides.reduce((n, s) => n + s.score, 0);
  const played = Math.max(0, ...quarters.map((q) => q.quarter), ...v.goals.map((g) => g.quarter));
  const winner = winnerOf(score, keys);
  const recorded = total > 0 || played > 0;

  const candidates = [...new Set([...checkins.map((c) => c.team_member_id), ...confirmed])].filter((id) => id !== me);
  const myPick = mvpVotes.find((x) => x.voter_id === me)?.candidate_id;
  const best = mvpWinners(mvpVotes);
  const votesOf = (id: string) => mvpVotes.filter((x) => x.candidate_id === id).length;

  const leaders = (['goals', 'assists', 'mvps'] as const)
    .map((k) => ({ k, list: memberRecords.filter((r) => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 3) }))
    .filter((x) => x.list.length > 0);

  return (
    <>
      {auto && (
        <View style={[styles.note, !isAdmin && styles.noteAlone]}>
          <Text style={styles.noteText}>시작한 지 4시간이 지나 자동으로 끝났어요.</Text>
          {isAdmin && <Pressable onPress={onFix} accessibilityRole="button" style={styles.fix}><Text style={styles.fixText}>점수 수정</Text></Pressable>}
        </View>
      )}
      <ScoreBoard sides={v.sides} scoreKey={v.scoreKey} top={<Text style={styles.eyebrow}>{auto ? '자동 종료' : '경기 종료'}</Text>}>
        <Text style={[styles.outcome, !recorded && styles.blank]}>{!recorded ? '기록된 점수가 없어요' : winner ? `${v.sides.find((s) => s.key === winner)!.label} 승리` : '무승부'}</Text>
        <View style={styles.divider} />
        <Text style={styles.where}>{matchWhen(match.match_date).date} · {match.location || '장소 미정'}</Text>
      </ScoreBoard>

      <SectionTitle title="오늘의 MVP" action={candidates.length === 0 ? undefined : myPick ? '변경' : '선택하기'} onAction={() => setPicking(true)} />
      <Pressable disabled={candidates.length === 0} onPress={() => setPicking(true)} accessibilityRole="button" scaleOnPress={false} style={styles.mvp}>
        <Image source={trophy} accessible={false} resizeMode="contain" style={[styles.trophy, best.length > 0 && styles.trophyWon] as ImageStyle[]} />
        <View style={styles.mvpBody}>
          <Text style={[styles.mvpName, best.length > 0 && styles.mvpWon]}>{best.length > 0 ? best.map(v.nameOf).join(', ') : candidates.length > 0 ? 'MVP를 선택해 주세요' : '고를 참석자가 없어요'}</Text>
          <Text style={styles.mvpSub}>
            {best.length > 0 ? `${best.length > 1 ? '공동 ' : ''}${votesOf(best[0])}표 · ${myPick ? `나는 ${v.nameOf(myPick)} 선수를 골랐어요` : '아직 내 표가 없어요'}` : candidates.length > 0 ? '함께 뛴 사람 중 한 명을 고를 수 있어요.' : '참석한 사람이 있어야 고를 수 있어요.'}
          </Text>
        </View>
        {candidates.length > 0 && <Icon name="chevron-right" size={18} color={colors.text} />}
      </Pressable>

      <SectionTitle title="경기 요약" />
      <ListGroup>
        <ListRow icon="timer" title="진행한 쿼터" value={played > 0 ? `${played}쿼터` : '기록 없음'} />
        <ListRow icon="users" title="참석 인원" value={`${confirmed.length}명${checkins.length > 0 ? ` · 체크인 ${checkins.length}명` : ''}`} />
        <ListRow icon="target" title="총 득점" value={`${total}골`} />
      </ListGroup>

      <SectionTitle title="득점 기록" action={isAdmin ? '점수 수정' : undefined} onAction={onFix} />
      <GoalLog sides={v.sides} goals={v.goals} unlisted={v.unlisted} nameOf={v.nameOf} />

      {leaders.length > 0 && (
        <>
          <SectionTitle title="팀 누적 기록" />
          <ListGroup>
            {leaders.map(({ k, list }) => <ListRow key={k} title={{ goals: '득점', assists: '도움', mvps: 'MVP' }[k]} value={list.map((r) => `${v.nameOf(r.team_member_id)} ${r[k]}`).join(' · ')} />)}
          </ListGroup>
        </>
      )}

      <View style={styles.grow} />
      {isAdmin && auto ? (
        <PrimaryButton label="결과 확정하기" onPress={onFinish} style={styles.cta} />
      ) : isAdmin || settled ? (
        <PrimaryButton icon="wallet" label={settled ? '정산 보기' : '이 경기 정산하기'} onPress={onSettle} style={styles.cta} />
      ) : null}

      <Sheet visible={picking} onClose={() => setPicking(false)} title="오늘의 MVP 선택">
        <ListGroup plain>
          {candidates.map((id) => {
            const on = myPick === id;
            const at = sideOf(id);
            return (
              <Pressable key={id} scaleOnPress={false} onPress={() => { setPicking(false); if (!on) void voteMvp(id); }} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${v.nameOf(id)}, ${votesOf(id)}표`} style={styles.candidate}>
                {at >= 0 ? <Kit index={at} text={v.sides[at]?.letter} size={32} /> : <View style={styles.noKit}><Icon name="user-round" size={18} color={colors.textMuted} /></View>}
                <Text style={[styles.candidateName, on && styles.on]}>{v.nameOf(id)}</Text>
                {votesOf(id) > 0 && <Text style={styles.votes}>{votesOf(id)}표</Text>}
                {on && <Icon name="check" size={18} color={colors.green} />}
              </Pressable>
            );
          })}
        </ListGroup>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  // .little
  note: { paddingHorizontal: 16, paddingTop: 16, marginBottom: 16, borderRadius: 13, backgroundColor: colors.greenSurface },
  noteAlone: { paddingBottom: 16 }, // 팀원에게는 아래 단추가 없어 여백을 직접 둔다
  noteText: { color: colors.green, ...font.sub, lineHeight: 24 },
  fix: { alignSelf: 'flex-start', minHeight: 44, marginTop: -8, // 누르는 칸은 44, 보이는 간격은 시안대로
    justifyContent: 'center' },
  fixText: { color: colors.green, ...font.sub, fontWeight: '800', lineHeight: 24 },
  eyebrow: { color: colors.iconTile, fontSize: 11, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center' },
  outcome: { color: colors.green, ...font.lead, textAlign: 'center', marginTop: 8 },
  blank: { color: colors.textBody, ...font.section },
  divider: { height: 1, marginTop: 16, backgroundColor: '#ffffff17' },
  where: { marginTop: 8, color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24, textAlign: 'center' },
  // .accountline + .cupArt
  mvp: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, borderRadius: 16, backgroundColor: colors.card },
  trophy: { width: 64, height: 64 },
  trophyWon: { width: 88, height: 88 },
  mvpWon: { ...font.lead },
  mvpBody: { flex: 1, minWidth: 0 },
  mvpName: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '700', letterSpacing: -0.6 },
  mvpSub: { color: colors.textMuted, fontSize: 12, lineHeight: 16, letterSpacing: -0.4, ...font.num },
  grow: { flex: 1 },
  cta: { marginTop: 16 },
  candidate: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  noKit: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  candidateName: { flex: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  on: { color: colors.green },
  votes: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
});
