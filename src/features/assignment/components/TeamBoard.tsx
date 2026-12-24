// 팀 편성 — Kickday 시안 38(편성)·41(보기)·39의 '팀 편성' 시트. 두 팀이면 코트 위에, 세 팀 이상이거나 인원이 많으면 팀별 목록으로 보여 준다.
// 팀장은 선수를 누른 뒤 상대 팀 선수를 눌러 맞바꾸거나 다른 팀으로 옮긴다. 실력은 팀장이 고른 선수에게만 보인다.
import { useState } from 'react';
import { Image, StyleSheet, View, type ImageStyle } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { Kit } from '../../../kickday/Kit';
import { useLock } from '../../../lib/useLock';
import { colors, font, radius, size } from '../../../theme';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { useTeamStore } from '../../team/stores/teamStore';
import { groupLabelsFor } from '../services/assignmentService';
import { useAssignmentStore } from '../stores/assignmentStore';
import { isKeeper } from '../../../lib/sport';
import { BalanceCard } from '../../skill/BalanceCard';
import { PITCH_MAX, keeperToGoal, pitchSlots } from '../utils/pitchSlots';

const court = require('../../../kickday/assets/futsal-court.png');

interface Props {
  match: MatchWithVotes;
  /** 정원 안 참석자 */
  confirmed: string[];
  /** 팀장이 편성을 바꾸는 중 */
  edit?: boolean;
  /** 바로 위에 제목이 있어 팀 이름 줄을 뺀다 (시안 41) */
  bare?: boolean;
  /** 이미 득점이 있는 팀 — 없앨 수 없다 */
  scored?: string[];
}

export function TeamBoard({ match, confirmed, edit, bare, scored = [] }: Props) {
  const members = useTeamStore((s) => s.members);
  const { assignments, loaded, error, loadAssignments, randomize, place, addGroup, removeLastGroup } = useAssignmentStore();
  const [picked, setPicked] = useState<string | null>(null);
  const lock = useLock();
  const busy = lock.busy('board');
  const run = (job: () => Promise<void>) => { setPicked(null); void lock.run('board', job); };

  const mine = assignments.filter((a) => a.match_id === match.id);
  const labels = groupLabelsFor(match.team_count);
  const teams = labels.map((g) => mine.filter((a) => a.group_label === g).map((a) => a.team_member_id));
  const groupOf = (id: string) => mine.find((a) => a.team_member_id === id)?.group_label;
  const bench = confirmed.filter((id) => !groupOf(id));
  const gone = mine.filter((a) => !confirmed.includes(a.team_member_id));
  const member = (id: string) => members.find((m) => m.id === id);
  const nameOf = (id: string) => member(id)?.displayName ?? '팀원';
  const most = Math.max(...teams.map((t) => t.length));
  const onPitch = labels.length === 2 && most <= PITCH_MAX;
  const roomy = most > 5;

  const tap = (id: string) => {
    const from = picked && groupOf(picked);
    const to = groupOf(id);
    if (picked === id) return setPicked(null);
    if (!picked || !from || !to || from === to) return setPicked(id);
    run(() => place(match.id, [{ teamMemberId: picked, groupLabel: to }, { teamMemberId: id, groupLabel: from }]));
  };
  const chip = (id: string) => (
    <Pressable key={id} disabled={!edit || busy} onPress={() => tap(id)} accessibilityRole={edit ? 'button' : 'text'} aria-selected={picked === id} accessibilityLabel={`${groupOf(id) ? `${groupOf(id)}팀 ` : ''}${nameOf(id)}`} style={[styles.chip, picked === id && styles.chipOn]}>
      <Text style={[styles.chipText, picked === id && styles.on]}>{nameOf(id)}</Text>
    </Pressable>
  );

  const { skillTag, level } = (picked && member(picked)) || {};
  const set = level?.captain ?? level?.self;
  const skill = set ? ` · 레벨 ${set}` : skillTag ? ` · 실력 ${skillTag}` : '';
  const help = !picked
    ? '선수 두 명을 차례로 누르면 자리가 바뀌어요.'
    : groupOf(picked)
      ? `${nameOf(picked)}${skill} 선수와 바꿀 상대 팀 선수를 누르거나 옮길 팀을 고르세요.`
      : `${nameOf(picked)}${skill} 선수가 들어갈 팀을 고르세요.`;

  return (
    <View>
      {!bare && <View style={styles.head}>
        <View style={styles.legend}>
          {labels.map((g, i) => (
            <View key={g} style={styles.legendItem}>
              <Kit index={i} text={g} size={32} />
              <Text style={styles.legendText}>{g}팀{onPitch ? '' : ` ${teams[i].length}`}</Text>
            </View>
          ))}
        </View>
        {edit && confirmed.length > 0 && (
          <Pressable disabled={busy} onPress={() => run(() => randomize(match.id))} accessibilityRole="button" style={[styles.shuffle, busy && styles.off]}>
            <Icon name="shuffle" size={16} color={colors.text} />
            <Text style={styles.shuffleText}>{mine.length > 0 ? '다시 섞기' : '팀 나누기'}</Text>
          </Pressable>
        )}
      </View>}

      {onPitch ? (
        <View style={[styles.pitch, roomy && styles.roomy]}>
          <Image source={court} accessible={false} resizeMode="stretch" style={styles.court as ImageStyle} />
          {mine.length === 0 && (
            <View style={styles.none}>
              <Text style={styles.noneText}>
                {error ? '편성을 불러오지 못했어요' : !loaded ? '편성을 불러오고 있어요' : confirmed.length === 0 ? '아직 참석한 사람이 없어요' : `참석 ${confirmed.length}명 · 아직 팀을 나누지 않았어요`}
              </Text>
            </View>
          )}
          {teams.map((ids, t) => {
            const slots = pitchSlots(ids.length, t as 0 | 1, roomy);
            return keeperToGoal(ids, (id) => isKeeper(member(id)?.position), t as 0 | 1).map((id, i) => {
              const on = picked === id;
              return (
                <Pressable
                  key={id}
                  disabled={!edit || busy}
                  onPress={() => tap(id)}
                  accessibilityRole={edit ? 'button' : 'text'}
                  aria-selected={on}
                  accessibilityLabel={`${labels[t]}팀 ${nameOf(id)}`}
                  style={[styles.player, { left: `${slots[i][0]}%`, top: `${slots[i][1]}%` }]}
                >
                  <Kit index={t} text={i + 1} size={36} />
                  <View style={[styles.surname, on && styles.surnameOn]}><Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.surnameText, on && styles.surnameTextOn]}>{nameOf(id)}</Text></View>
                </Pressable>
              );
            });
          })}
        </View>
      ) : (
        <View style={styles.lists}>
          {labels.map((g, i) => (
            <View key={g} style={styles.list}>
              <View style={styles.listHead}>
                <Kit index={i} text={g} size={32} />
                <Text style={styles.listTitle}>{g}팀</Text>
                <Text style={styles.listCount}>{teams[i].length}명</Text>
              </View>
              {teams[i].length > 0 ? <View style={styles.chips}>{teams[i].map(chip)}</View> : <Text style={styles.empty}>아직 아무도 없어요</Text>}
            </View>
          ))}
        </View>
      )}

      {!!error && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
          {!loaded || mine.length === 0 ? <PrimaryButton compact quiet label="다시 불러오기" onPress={loadAssignments} /> : null}
        </View>
      )}
      {edit && mine.length > 0 && <Text style={styles.help} accessibilityLiveRegion="polite">{help}</Text>}
      {edit && picked && (
        <View style={styles.moves}>
          {labels.filter((g) => g !== groupOf(picked)).map((g) => (
            <PrimaryButton key={g} compact quiet label={`${g}팀으로 옮기기`} onPress={() => run(() => place(match.id, [{ teamMemberId: picked, groupLabel: g }]))} />
          ))}
        </View>
      )}
      {mine.length > 0 && bench.length > 0 && (
        <View style={styles.list}>
          <Text style={styles.listTitle}>아직 팀이 없는 참석자 {bench.length}명</Text>
          <View style={styles.chips}>{bench.map(chip)}</View>
        </View>
      )}
      {edit && gone.length > 0 && <Text style={styles.help}>{gone.map((a) => nameOf(a.team_member_id)).join(', ')} 선수는 이제 참석이 아니에요. 다시 섞으면 빠져요.</Text>}
      {edit && !picked && (
        <View style={styles.moves}>
          {labels.length < 5 && <PrimaryButton compact quiet icon="plus" label="팀 추가" disabled={busy} onPress={() => run(() => addGroup(match.id))} />}
          {labels.length > 2 && !scored.includes(labels[labels.length - 1]) && <PrimaryButton compact quiet label={`${labels[labels.length - 1]}팀 없애기`} disabled={busy} onPress={() => run(() => removeLastGroup(match.id))} />}
        </View>
      )}
      {edit && mine.length > 0 && <BalanceCard members={members} teams={labels.map((label, i) => ({ label, ids: teams[i] }))} />}
    </View>
  );
}

const styles = StyleSheet.create({
  // .minihead
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, marginBottom: 16, minHeight: 44 },
  legend: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendText: { color: colors.text, fontSize: 14, lineHeight: 24, fontWeight: '700', letterSpacing: -0.4, ...font.num },
  shuffle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.modalRaised },
  shuffleText: { color: colors.text, ...font.sub, fontWeight: '600', lineHeight: 24 },
  off: { opacity: 0.6 },
  // .pitch
  pitch: { width: '100%', maxWidth: 480, alignSelf: 'center', height: 368 },
  roomy: { height: 464 },
  court: { position: 'absolute', width: '100%', height: '100%' },
  none: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  noneText: { backgroundColor: '#041815DE', borderRadius: 12, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 8, color: colors.text, ...font.sub, lineHeight: 24 },
  player: { position: 'absolute', width: 64, height: 56, marginLeft: -32, marginTop: -28, alignItems: 'center' },
  surname: { minWidth: 44, maxWidth: 64, borderRadius: 7, paddingHorizontal: 4, backgroundColor: '#041815DE', alignItems: 'center' },
  surnameOn: { backgroundColor: colors.green },
  surnameText: { color: colors.text, fontSize: 12, lineHeight: 20, fontWeight: '600', letterSpacing: -0.4 },
  surnameTextOn: { color: colors.onGreen },
  // 목록 배치
  lists: { gap: 8 },
  list: { gap: 8, marginTop: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  listTitle: { flex: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  listCount: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: size.touch, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.control, backgroundColor: colors.modalRaised, borderWidth: 1, borderColor: colors.modalRaised },
  chipOn: { backgroundColor: colors.greenSurface, borderColor: colors.green },
  chipText: { color: colors.text, ...font.control, lineHeight: 24 },
  on: { color: colors.green },
  empty: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  help: { marginTop: 8, color: colors.textMuted, fontSize: 12, lineHeight: 24, letterSpacing: -0.4, textAlign: 'center' },
  moves: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 },
  error: { alignItems: 'center', gap: 8, marginTop: 8 },
  errorText: { color: colors.danger, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
