// 내 레벨 — 본인이 시작 레벨과 골키퍼를 고른다. 팀장이 정한 뒤에는 그 레벨을 보여 주고 골키퍼만 바꾼다.
// 레벨 서버(docs/server-approval/12)가 있을 때만 내 정보에서 열린다.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Sheet } from '../../components/Sheet';
import { SwitchRow } from '../../components/SwitchRow';
import { showToast, tell } from '../../components/Toast';
import { Text } from '../../components/nativeText';
import { Icon } from '../../kickday/Icon';
import { errorText, useLock } from '../../lib/useLock';
import { colors, font, radius } from '../../theme';
import { saveMySkill, type MySkill } from '../team/services/teamService';
import { isActiveTeam } from '../team/stores/teamStore';
import { LEVELS } from './skillLevel';

interface Props { teamId: string; teamName: string; mine: MySkill; onSaved: (mine: MySkill) => void; onClose: () => void }

export function MySkillSheet({ visible, ...props }: Props & { visible: boolean }) {
  return <Sheet visible={visible} onClose={props.onClose} title="내 레벨">{visible && <Body {...props} />}</Sheet>;
}

function Body({ teamId, teamName, mine, onSaved, onClose }: Props) {
  const [level, setLevel] = useState(mine.self);
  const [goalkeeper, setGoalkeeper] = useState(mine.goalkeeper);
  const [error, setError] = useState('');
  const lock = useLock();
  const busy = lock.busy('save');
  const { captain } = mine;
  const save = () => lock.run('save', async () => {
    setError('');
    try {
      await saveMySkill(teamId, captain === null ? level : null, goalkeeper);
      if (!isActiveTeam(teamId)) return;
      onSaved({ self: level, captain, goalkeeper });
      if (lock.alive()) onClose();
      showToast({ message: '내 레벨을 저장했어요' });
    } catch (e) {
      if (isActiveTeam(teamId)) (lock.alive() ? setError : tell)(errorText(e, '내 레벨을 저장하지 못했어요. 다시 시도해 주세요'));
    }
  });
  return (
    <>
      <Text style={styles.note}>{captain === null ? `${teamName}에서 뛰는 내 모습에 가까운 것을 골라 주세요.` : '팀장이 정한 레벨이에요. 다르다고 느끼면 팀장에게 말해 주세요.'}</Text>
      <View accessibilityRole={captain === null ? 'radiogroup' : undefined} accessibilityLabel="내 레벨" style={styles.choices}>
        {LEVELS.map((l, i) => {
          const on = (captain ?? level) === i + 1;
          if (captain !== null && !on) return null;
          return (
            <Pressable key={l.name} disabled={busy || captain !== null} role={captain === null ? 'radio' : undefined} aria-checked={captain === null ? on : undefined} onPress={() => setLevel(i + 1)} style={[styles.choice, on && styles.on]}>
              <Text style={[styles.number, on && styles.onText]}>{i + 1}</Text>
              <View style={styles.grow}>
                <Text style={[styles.name, on && styles.onText]}>{l.name}</Text>
                <Text style={styles.about}>{l.about}</Text>
              </View>
              {on && captain === null && <Icon name="check" size={18} color={colors.green} />}
            </Pressable>
          );
        })}
      </View>
      <SwitchRow title="골키퍼를 맡아요" sub="골키퍼끼리 다른 팀에 넣어요. 팀원에게도 보여요" value={goalkeeper} onChange={setGoalkeeper} disabled={busy} />
      <Text style={styles.about}>레벨은 나와 팀장만 볼 수 있고, 팀마다 따로 있어요. 팀을 고르게 나눌 때만 써요.</Text>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <PrimaryButton label="저장" loading={busy} loadingLabel="저장하는 중" disabled={level === mine.self && goalkeeper === mine.goalkeeper} onPress={save} style={styles.action} />
    </>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textBody, ...font.body, lineHeight: 24 },
  choices: { gap: 8, marginVertical: 8 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.control, borderWidth: 1, borderColor: colors.bgRoot, backgroundColor: colors.bgRoot },
  on: { borderColor: colors.green, backgroundColor: colors.greenSurface },
  onText: { color: colors.green },
  number: { width: 16, color: colors.textMuted, ...font.section, ...font.num, textAlign: 'center' },
  grow: { flex: 1, minWidth: 0 },
  name: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  about: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  action: { marginTop: 16 },
});
