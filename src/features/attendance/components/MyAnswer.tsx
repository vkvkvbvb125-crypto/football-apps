// 투표가 끝난 경기의 내 응답 한 줄 — 홈·경기 상세가 누를 수 없는 투표 버튼 대신 쓴다.
import type { Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import type { AttendanceStatus } from '../../../types/database';

const LABEL: Record<AttendanceStatus, string> = { attend: '참석', undecided: '보류', absent: '불참' };

interface Props {
  myVote?: AttendanceStatus | null;
  /** 대기 순번. 대기가 아니면 0 */
  waitPosition: number;
  /** 홈 안내가 짚을 자리 */
  spotRef?: Ref<View>;
}

export function MyAnswer({ myVote, waitPosition, spotRef }: Props) {
  return (
    <View ref={spotRef} collapsable={false} style={styles.box}>
      <Text style={styles.text}>{!myVote ? '이 경기에는 응답하지 않았어요' : `내 응답 · ${waitPosition > 0 ? `대기 ${waitPosition}번` : LABEL[myVote]}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'flex-start' },
  text: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
});
