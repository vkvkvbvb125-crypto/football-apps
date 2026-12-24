// 실력 레벨 시안(docs/skill-level/design.md) — 공용 컴포넌트로 만든 화면. 자료는 모두 props 로 받고 저장하지 않는다.
// 출시 앱의 어떤 화면도 부르지 않는다. scripts/skill-preview 에서만 열린다 (scripts/check-skill-level.ts 가 지킨다).
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { FieldLabel } from '../../components/Field';
import { ForestSurface } from '../../components/ForestSurface';
import { Lead } from '../../components/Lead';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Segmented } from '../../components/Segmented';
import { StackHeader } from '../../components/StackHeader';
import { SwitchRow } from '../../components/SwitchRow';
import { ToneChip } from '../../components/ToneChip';
import { Text } from '../../components/nativeText';
import { Icon } from '../../kickday/Icon';
import { Kit } from '../../kickday/Kit';
import { colors, font, radius, raised, size } from '../../theme';
import { LEVELS, RULES, gapOf, levelOf, type SkillInput, type skillScore } from './skillLevel';

export interface SkillPerson { id: string; name: string; input: SkillInput; result: ReturnType<typeof skillScore> }

const levelText = (score: number) => `레벨 ${levelOf(score)} ${LEVELS[levelOf(score) - 1].name}`;
const moves = (p: SkillPerson) => p.result.next !== p.result.now;
/** 정확한 평가 점수 대신 세 가지 말로만 */
const compared = (gap: number) => (gap >= 0.5 ? '지금보다 높아요' : gap <= -0.5 ? '지금보다 낮아요' : '지금과 비슷해요');

function Frame({ title, onBack, children, foot }: { title: string; onBack: () => void; children: ReactNode; foot?: ReactNode }) {
  return (
    <SafeAreaView style={styles.root}>
      <StackHeader center title={title} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>{children}</ScrollView>
      {foot && <View style={styles.foot}>{foot}</View>}
    </SafeAreaView>
  );
}

/** 팀장: 팀원 레벨 목록과 이번 달 조정 제안 */
export function LevelListScreen({ people, onOpen, onApplyAll, onBack }: { people: SkillPerson[]; onOpen: (id: string) => void; onApplyAll: () => void; onBack: () => void }) {
  const offers = people.filter(moves);
  const row = (p: SkillPerson, i: number, right: ReactNode, sub: string) => (
    <Pressable key={p.id} onPress={() => onOpen(p.id)} scaleOnPress={false} accessibilityRole="button" style={[styles.person, i > 0 && styles.line]}>
      <Avatar id={p.id} name={p.name} size={32} />
      <View style={styles.grow}>
        <Text style={styles.name}>{p.name}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      {right}
      <Icon name="chevron-right" size={16} color={colors.textBody} />
    </Pressable>
  );
  const why = (p: SkillPerson) => [p.result.peerMove && '팀원 평가', p.result.recordMove && '경기 기록'].filter(Boolean).join(' · ');
  const state = (p: SkillPerson) => (p.input.locked ? '팀장이 고정했어요' : p.input.captain ? '팀장이 정했어요' : p.input.self ? '본인이 골랐어요' : '아직 고르지 않았어요');
  return (
    <Frame title="팀원 레벨" onBack={onBack} foot={offers.length > 0 && <PrimaryButton label={`제안 ${offers.length}건 모두 적용`} onPress={onApplyAll} />}>
      <Text style={styles.note}>팀을 고르게 나눌 때 써요. 전체 레벨은 팀장만 볼 수 있어요.</Text>
      {offers.length > 0 && (
        <>
          <SectionTitle title="이번 달 조정 제안" count={offers.length} />
          <View>{offers.map((p, i) => row(p, i, <Text style={styles.score}>{p.result.now.toFixed(1)} → <Text style={styles.next}>{p.result.next.toFixed(1)}</Text></Text>, `${levelText(p.result.now)} · ${why(p)}`))}</View>
        </>
      )}
      <SectionTitle title="그대로인 팀원" count={people.length - offers.length} />
      <View>{people.filter((p) => !moves(p)).map((p, i) => row(p, i, <View><ToneChip tone="neutral" label={`레벨 ${p.result.level}`} /></View>, state(p)))}</View>
    </Frame>
  );
}

/** 팀장: 한 사람의 근거와 조정. 채운 버튼은 하나 — 제안 적용, 직접 고른 레벨 저장, 확정 중 지금 할 일 */
export function LevelAdjust({ person: { input, result: r }, onSave }: { person: SkillPerson; onSave: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [locked, setLocked] = useState(!!input.locked);
  const now = levelOf(r.now);
  const level = picked ?? now;
  const offer = r.next !== r.now && picked === null && !locked;
  const n = (result: string) => input.matches.filter((m) => m.daysAgo <= 90 && m.result === result).length;
  const recent = input.matches.filter((m) => m.daysAgo <= 90);
  const points = recent.reduce((sum, m) => sum + m.points, 0);
  return (
    <>
      <View style={styles.now}>
        <Text style={styles.nowLevel}>{levelText(r.now)}{input.goalkeeper && ' · 골키퍼'}</Text>
        <Text style={styles.score}>{r.now.toFixed(1)}{offer && <Text style={styles.next}> → {r.next.toFixed(1)}</Text>}</Text>
      </View>
      <ListGroup plain>
        <ListRow title="기준 레벨" sub={input.captain ? '팀장이 정했어요' : input.self ? '본인이 골랐어요' : '아직 고르지 않아 가운데로 봐요'} right={<Text style={styles.value}>레벨 {r.base}</Text>} />
        <ListRow title="팀원 평가" sub={r.peer === null ? `${RULES.min}명 이상 답하면 합친 결과만 보여요` : '답을 합친 결과예요. 누가 답했는지는 볼 수 없어요'} right={<Text style={[styles.value, r.peer === null && styles.dim]}>{r.peer === null ? '모으는 중' : compared(r.peer - r.now)}</Text>} />
        <ListRow title="경기 기록" sub={r.record === null ? `최근 90일 ${recent.length}경기 · ${RULES.min}경기부터 반영해요` : [`최근 90일 ${recent.length}경기`, `${n('win')}승 ${n('draw')}무 ${n('loss')}패`, input.goalkeeper ? '골키퍼라 득점은 안 봐요' : `득점·도움 ${points}`].join(' · ')} right={<Text style={[styles.value, r.record === null && styles.dim]}>{r.record === null ? '모으는 중' : compared(r.record)}</Text>} />
      </ListGroup>
      <FieldLabel>직접 정하기</FieldLabel>
      <Segmented options={LEVELS.map((_, i) => ({ key: String(i + 1), label: String(i + 1) }))} value={String(level)} onChange={(k) => setPicked(Number(k))} accessibilityLabel="레벨" style={styles.track} />
      <Text style={styles.about}>{LEVELS[level - 1].name} · {LEVELS[level - 1].about}</Text>
      <SwitchRow title="이 레벨로 고정" sub="켜면 매달 오는 조정 제안을 받지 않아요" value={locked} onChange={setLocked} />
      <PrimaryButton label={offer ? `제안대로 ${r.next.toFixed(1)} 적용` : `레벨 ${level}${level === 3 ? '으로' : '로'} ${input.captain === null && level === now ? '확정' : '저장'}`} onPress={onSave} style={styles.action} />
    </>
  );
}

/** 본인: 내 레벨. 평가 결과와 팀 안 순위는 보여 주지 않는다 */
export function MyLevelScreen({ team, person: { input, result: r }, onEdit, onBack }: { team: string; person: SkillPerson; onEdit: () => void; onBack: () => void }) {
  const level = levelOf(r.now);
  const [keeper, setKeeper] = useState(!!input.goalkeeper);
  return (
    // 팀장이 정한 뒤에는 시작 레벨을 바꿔도 쓰이지 않으므로 버튼을 뺀다
    <Frame title="내 레벨" onBack={onBack} foot={input.captain === null && <PrimaryButton label="시작 레벨 다시 고르기" onPress={onEdit} />}>
      <ForestSurface>
        <Text style={styles.kicker}>{team}에서 내 레벨</Text>
        <Text style={styles.metric} maxFontSizeMultiplier={1.3}>{level} {LEVELS[level - 1].name}</Text>
        <Text style={styles.bannerText}>{LEVELS[level - 1].about}</Text>
      </ForestSurface>
      <SectionTitle title="레벨은 이렇게 정해져요" />
      <ListGroup>
        <ListRow icon="user-round" title="내가 고른 시작 레벨" value={input.self ? `레벨 ${input.self}` : '아직 없음'} />
        <ListRow icon="users" title="함께 뛴 팀원 평가" sub="합친 결과만 참고해요" value={r.peer === null ? '모으는 중' : '반영 중'} />
        <ListRow icon="chart-no-axes-column" title="최근 경기 기록" sub="참석한 경기만 봐요" value={r.record === null ? '모으는 중' : '반영 중'} />
        <ListRow icon="shield-check" title="마지막 결정" value="팀장" />
      </ListGroup>
      <View style={styles.keeper}><SwitchRow title="골키퍼를 맡아요" sub="팀을 나눌 때 골키퍼끼리 다른 팀에 넣어요" value={keeper} onChange={setKeeper} /></View>
      <SectionTitle title="누가 볼 수 있나요" />
      <Text style={styles.note}>나와 팀장만 볼 수 있어요. 다른 팀원에게는 보이지 않고, 팀마다 레벨이 따로 있어요.</Text>
    </Frame>
  );
}

/** 경기 후 익명 평가 — 한 화면에 한 사람 */
export function RateScreen({ people, keeper, onDone, onBack }: { people: { id: string; name: string }[]; keeper?: string; onDone: () => void; onBack: () => void }) {
  const [at, setAt] = useState(0);
  const [value, setValue] = useState<number | null>(null);
  const who = people[at];
  const last = at === people.length - 1;
  const next = () => { setValue(null); last ? onDone() : setAt(at + 1); };
  return (
    <Frame title={`팀원 평가 ${at + 1}/${people.length}`} onBack={onBack} foot={(
      <>
        <PrimaryButton label={last ? '평가 마치기' : '다음'} disabled={value === null} onPress={next} />
        <Pressable onPress={next} accessibilityRole="button" style={styles.skip}><Text style={styles.skipText}>잘 모르겠어요</Text></Pressable>
      </>
    )}>
      <Lead title={`${who.name} 님은\n어디에 가까웠나요?`} sub={keeper === who.id ? '골키퍼로 뛴 모습으로 답해 주세요.' : '오늘 함께 뛴 모습으로 답해 주세요.'} />
      <View accessibilityRole="radiogroup" accessibilityLabel={`${who.name} 님의 레벨`} style={styles.choices}>
        {LEVELS.map((l, i) => {
          const on = value === i + 1;
          return (
            <Pressable key={l.name} role="radio" aria-checked={on} onPress={() => setValue(i + 1)} style={[styles.choice, on && styles.choiceOn]}>
              <Text style={[styles.choiceNo, on && styles.next]}>{i + 1}</Text>
              <View style={styles.grow}>
                <Text style={[styles.name, on && styles.next]}>{l.name}</Text>
                <Text style={styles.sub}>{l.about}</Text>
              </View>
              {on && <Icon name="check" size={18} color={colors.green} />}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.privacy}>
        <Icon name="shield-check" size={16} color={colors.textMuted} />
        <Text style={styles.privacyText}>누가 어떻게 답했는지 팀장과 팀원에게 보이지 않아요. {RULES.min}명 이상 답해야 합친 결과만 쓰여요.</Text>
      </View>
    </Frame>
  );
}

/** 팀장: 팀 나누기 위에 붙는 균형 요약 */
export function BalanceCard({ teams, keepers }: { teams: { label: string; count: number; average: number }[]; keepers?: boolean }) {
  const even = gapOf(teams) <= RULES.even + 1e-9;
  return (
    <View style={styles.balance} accessible accessibilityLabel={`팀 균형 ${even ? '비슷해요' : '차이가 있어요'}. ${teams.map((t) => `${t.label}팀 평균 ${t.average.toFixed(1)}`).join(', ')}`}>
      <View style={styles.between}>
        <Text style={styles.name}>팀 균형</Text>
        <View><ToneChip tone={even ? 'green' : 'amber'} label={even ? '비슷해요' : '차이가 있어요'} /></View>
      </View>
      {teams.map((t, i) => (
        <View key={t.label} style={styles.team}>
          <Kit index={i} text={t.label} size={24} />
          <View style={styles.bar}><View style={[styles.fill, { width: `${(t.average / 5) * 100}%` }]} /></View>
          <Text style={styles.teamValue}>{t.count}명 · 평균 {t.average.toFixed(1)}</Text>
        </View>
      ))}
      <Text style={styles.sub}>{keepers ? '골키퍼는 서로 다른 팀에 먼저 나눴어요. ' : ''}이 숫자는 팀장에게만 보여요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, paddingTop: 8, paddingHorizontal: size.inset, paddingBottom: 24 },
  foot: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
  note: { color: colors.textBody, ...font.body, lineHeight: 24 },
  grow: { flex: 1, minWidth: 0 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  name: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  sub: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  score: { color: colors.textMuted, ...font.cardTitle, ...font.num, lineHeight: 24 },
  next: { color: colors.green },
  now: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  nowLevel: { flex: 1, color: colors.text, ...font.section },
  value: { color: colors.text, ...font.body, lineHeight: 24 },
  dim: { color: colors.textMuted },
  track: { backgroundColor: colors.bgRoot },
  about: { marginTop: 8, color: colors.textBody, ...font.sub, lineHeight: 24 },
  action: { marginTop: 8 },
  kicker: { color: colors.textBody, ...font.sub, lineHeight: 16 },
  metric: { marginTop: 8, color: colors.text, fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -1.8 },
  bannerText: { marginTop: 8, color: colors.text, ...font.body, lineHeight: 24 },
  keeper: { marginTop: 8 },
  choices: { gap: 8, marginTop: 8 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64, paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.control, borderWidth: 1, borderColor: colors.card, backgroundColor: colors.card },
  choiceOn: { borderColor: colors.green, backgroundColor: colors.greenSurface },
  choiceNo: { width: 16, color: colors.textMuted, ...font.section, ...font.num, textAlign: 'center' },
  privacy: { flexDirection: 'row', gap: 8, marginTop: 16 },
  privacyText: { flex: 1, color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  skip: { minHeight: 48, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: colors.textMuted, ...font.button, lineHeight: 24 },
  balance: { ...raised, gap: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  team: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.modalRaised, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
  teamValue: { minWidth: 96, textAlign: 'right', color: colors.text, ...font.sub, ...font.num, lineHeight: 24 },
});
