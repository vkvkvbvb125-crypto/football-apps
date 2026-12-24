// 은행 선택 — Kickday 시안 52. 목록에 없는 곳은 검색칸에 쓴 이름을 그대로 고른다.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar } from '../../../components/Avatar';
import { Field } from '../../../components/Field';
import { ListGroup } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { colors, font } from '../../../theme';

const BANKS = [
  '카카오뱅크', '토스뱅크', '국민은행', '신한은행', '하나은행', '우리은행', '농협은행', '기업은행', '새마을금고', '신협', '우체국',
  'SC제일은행', 'iM뱅크(대구)', '부산은행', '경남은행', '광주은행', '전북은행', '제주은행', '수협은행', '산업은행', '한국씨티은행',
];

export function BankSheet({ visible, value, onClose, onSelect }: { visible: boolean; value: string; onClose: () => void; onSelect: (bank: string) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim();
  const listed = value && !BANKS.includes(value) ? [value, ...BANKS] : BANKS; // 직접 적었던 은행도 고른 표시가 보이게
  const found = listed.filter((b) => b.toLowerCase().includes(q.toLowerCase()));
  const close = () => {
    setQuery('');
    onClose();
  };
  const choose = (bank: string) => {
    onSelect(bank);
    close();
  };
  return (
    <Sheet visible={visible} onClose={close} title="은행 선택">
      <Field value={query} onChangeText={setQuery} maxLength={20} autoCorrect={false} placeholder="은행 이름으로 검색" accessibilityLabel="은행 이름" containerStyle={styles.search} />
      <Text accessibilityRole="header" style={styles.title}>은행 목록</Text>
      <ListGroup plain>
        {found.map((b) => (
          <Pressable key={b} onPress={() => choose(b)} scaleOnPress={false} accessibilityRole="button" accessibilityLabel={b} accessibilityState={{ selected: b === value }} style={styles.row}>
            <Avatar id="은행목록" name={b} size={32} />
            <Text style={styles.name}>{b}</Text>
            {b === value && <Icon name="check" size={18} color={colors.text} />}
          </Pressable>
        ))}
        {!!q && !listed.includes(q) && (
          <Pressable onPress={() => choose(q)} scaleOnPress={false} accessibilityRole="button" style={styles.row}>
            <View style={styles.plus}><Icon name="plus" size={18} color={colors.green} /></View>
            <Text style={[styles.name, { color: colors.green }]}>‘{q}’ 직접 입력</Text>
          </Pressable>
        )}
      </ListGroup>
      {!q && <Text style={styles.hint}>목록에 없으면 이름을 검색칸에 적어 고를 수 있어요.</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { backgroundColor: colors.bgRoot },
  title: { marginTop: 16, marginBottom: 8, color: colors.text, ...font.sheetTitle, lineHeight: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 51 },
  plus: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, color: colors.text, ...font.body, lineHeight: 24 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
