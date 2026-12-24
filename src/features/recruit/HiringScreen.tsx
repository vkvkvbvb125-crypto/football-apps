// 팀원 모집 — Kickday 시안 83. 앱에 글을 올릴 서버가 아직 없어, 지금은 적은 글을 다른 앱으로 보낸다(recruitService.ready).
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { Field, FieldLabel } from '../../components/Field';
import { ForestSurface } from '../../components/ForestSurface';
import { FormScreen } from '../../components/FormScreen';
import { ListGroup, SectionTitle } from '../../components/ListGroup';
import { StackHeader } from '../../components/StackHeader';
import { SwitchRow } from '../../components/SwitchRow';
import { TeamCrest } from '../../components/TeamCrest';
import { showToast } from '../../components/Toast';
import { Text } from '../../components/nativeText';
import { errorText, useLock } from '../../lib/useLock';
import { colors, font } from '../../theme';
import { isActiveTeam, useTeamStore } from '../team/stores/teamStore';
import { inviteLink } from '../team/utils/invite';
import { teamRegion } from '../team/utils/region';
import { POSITIONS, recruiting, recruitMessage, type Recruitment } from './recruitService';

const NO_CONTACT = '링크와 연락처는 저절로 들어가지 않아요. 연락 방법은 소개에 적어 주세요.';

export function HiringScreen({ navigation }: NativeStackScreenProps<any>) {
  const active = useTeamStore((s) => s.activeTeam);
  if (active?.role !== 'admin') {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="팀원 모집" onBack={navigation.goBack} />
        <EmptyState icon="shield" title="팀원 모집은 팀장이 해요" />
      </SafeAreaView>
    );
  }
  return <Form key={active.team.id} team={active.team} onLeave={navigation.goBack} />; // 팀을 바꾸면 새 팀의 빈 글부터
}

function Form({ team, onLeave }: { team: NonNullable<ReturnType<typeof useTeamStore.getState>['activeTeam']>['team']; onLeave: () => void }) {
  const [post, setPost] = useState<Recruitment>({ region: teamRegion(team) ?? '', position: '전체', title: '', intro: '' });
  const [withLink, setWithLink] = useState(false); // 받은 사람이 승인 없이 들어온다 — 팀장이 이번에 직접 켰을 때만 넣는다
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const lock = useLock();
  const set = (patch: Partial<Recruitment>) => { setPost((p) => ({ ...p, ...patch })); setError(''); };
  const code = team.invite_code;

  useEffect(() => {
    if (recruiting.ready) recruiting.post(team.id).then((p) => p && lock.alive() && setPost(p), () => {});
  }, []);

  const submit = () => {
    setTried(true);
    if (!post.region.trim() || !post.title.trim()) return setError('활동 지역과 모집 제목을 적어 주세요');
    return lock.run('send', async () => {
      setError('');
      try {
        if (!recruiting.ready) return void (await Share.share({ message: recruitMessage(team.name, post, withLink && code ? inviteLink(code) : null) }));
        await recruiting.publish(team.id, post);
        if (!isActiveTeam(team.id) || !lock.alive()) return;
        showToast({ message: '모집 글을 올렸어요' });
        onLeave();
      } catch (e) {
        setError(errorText(e, recruiting.ready ? '모집 글을 올리지 못했어요. 다시 시도해 주세요' : '보내기 창을 열지 못했어요. 다시 눌러 주세요'));
      }
    });
  };

  return (
    <FormScreen
      title="팀원 모집"
      leave="back"
      onLeave={onLeave}
      submitLabel={recruiting.ready ? '모집 글 등록' : '모집 글 보내기'}
      submitIcon={recruiting.ready ? 'megaphone' : 'send'}
      submitting={lock.busy('send')}
      submittingLabel={recruiting.ready ? '올리는 중' : '보내기 창 여는 중'}
      onSubmit={submit}
      error={error}
      note={recruiting.ready ? undefined : '앱에 글을 올리는 기능은 준비 중이에요. 지금은 카카오톡 같은 다른 앱으로 보내요.'}
    >
      <ForestSurface>
        <View style={styles.team}>
          <TeamCrest name={team.name} size={40} onForest />
          <Text style={styles.name}>{team.name}</Text>
        </View>
      </ForestSurface>
      <FieldLabel>활동 지역</FieldLabel>
      <Field accessibilityLabel="활동 지역" placeholder="예: 서울 송파구" value={post.region} onChangeText={(region) => set({ region })} maxLength={40} error={tried && !post.region.trim()} />
      <SectionTitle title="모집 포지션" />
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="모집 포지션">
        {POSITIONS.map((p) => <Chip key={p} role="radio" label={p} selected={post.position === p} onPress={() => set({ position: p })} />)}
      </View>
      <FieldLabel>모집 제목</FieldLabel>
      <Field accessibilityLabel="모집 제목" placeholder="예: 토요일 저녁에 함께 뛸 분을 찾아요" value={post.title} onChangeText={(title) => set({ title })} maxLength={60} error={tried && !post.title.trim()} />
      <FieldLabel>소개</FieldLabel>
      <Field accessibilityLabel="소개" placeholder="예: 실력에 관계없이 즐겁게 뛰어요." value={post.intro} onChangeText={(intro) => set({ intro })} maxLength={500} multiline containerStyle={styles.intro} />
      {!recruiting.ready && (
        <View style={styles.link}>
          <ListGroup>
            <SwitchRow title="초대 링크 함께 보내기" sub={!code ? `초대 코드를 불러오지 못했어요. ${NO_CONTACT}` : withLink ? '링크를 받은 사람은 승인 없이 바로 팀원이 될 수 있어요.' : NO_CONTACT} value={withLink && !!code} disabled={!code} onChange={setWithLink} />
          </ListGroup>
        </View>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  team: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: colors.text, ...font.section },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // 시트 안이 아니라 화면 바탕에 놓이는 여러 줄 칸 — 옆 칸들과 같은 테두리
  intro: { borderColor: colors.fieldLine, backgroundColor: colors.fieldBg },
  link: { marginTop: 16 },
});
