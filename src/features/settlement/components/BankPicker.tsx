import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import { type Palette } from '../../../theme';
import { useThemed } from '../../../lib/useThemed';

interface Bank {
  name: string;
  color: string;
}

const BANKS: Bank[] = [
  { name: '카카오뱅크', color: '#F9E000' },
  { name: '국민은행', color: '#FFB300' },
  { name: '기업은행', color: '#0067AC' },
  { name: '농협은행', color: '#00A651' },
  { name: '신한은행', color: '#0046FF' },
  { name: 'iM뱅크(대구)', color: '#00A19C' },
  { name: '산업은행', color: '#00468B' },
  { name: '우리은행', color: '#0066B3' },
  { name: '한국씨티은행', color: '#003DA5' },
  { name: '하나은행', color: '#00857C' },
  { name: 'SC제일은행', color: '#0C7CBA' },
  { name: '경남은행', color: '#F58220' },
  { name: '광주은행', color: '#EC6C00' },
  { name: '토스뱅크', color: '#0064FF' },
  { name: '부산은행', color: '#0F4C9B' },
  { name: '전북은행', color: '#00A0DE' },
  { name: '제주은행', color: '#0093D0' },
  { name: '새마을금고', color: '#FF9C00' },
  { name: '수협은행', color: '#005BAC' },
  { name: '신협', color: '#0055A5' },
  { name: '우체국', color: '#E60012' },
];

interface BankPickerProps {
  value: string;
  onChange: (bankName: string) => void;
}

export function BankPicker({ value, onChange }: BankPickerProps) {
  const { colors, styles } = useThemed(makeStyles);
  const [modalVisible, setModalVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [manualText, setManualText] = useState('');

  const filtered = query.trim() ? BANKS.filter((b) => b.name.includes(query.trim())) : BANKS;

  const close = () => {
    setQuery('');
    setManualMode(false);
    setManualText('');
    setModalVisible(false);
  };

  const handleSelect = (bankName: string) => {
    onChange(bankName);
    close();
  };

  const handleManualConfirm = () => {
    if (!manualText.trim()) return;
    onChange(manualText.trim());
    close();
  };

  return (
    <>
      <Pressable
        style={styles.field}
        onPress={() => setModalVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={`은행 ${value || '선택 안 함'}`}
      >
        <Ionicons name="business-outline" size={16} color={value ? colors.green : colors.placeholder} />
        <Text style={[styles.fieldText, !value && styles.fieldTextPlaceholder]}>{value || '은행 선택'}</Text>
      </Pressable>

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={close}>
        <Pressable
          style={styles.overlay}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="닫기"
        >
          {/* 스크림의 탭이 카드 안까지 번지는 것만 막는다 — 누르는 것이 아니라 초점도 주지 않는다 */}
          <Pressable style={styles.card} onPress={() => {}} accessible={false}>
            {manualMode ? (
              <>
                <View style={styles.titleRow}>
                  <Pressable
                    onPress={() => setManualMode(false)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="은행 목록으로"
                  >
                    <Ionicons name="chevron-back" size={18} color={colors.textMuted} />
                  </Pressable>
                  <Text style={styles.title}>은행명 직접 입력</Text>
                  <View style={{ width: 18 }} />
                </View>

                <TextInput
                  style={styles.manualInput}
                  placeholder="은행명을 입력하세요"
                  placeholderTextColor={colors.placeholder}
                  value={manualText}
                  onChangeText={setManualText}
                  autoFocus
                />

                <Pressable
                  accessibilityRole="button"
                  style={[styles.confirmButton, !manualText.trim() && styles.confirmButtonDisabled]}
                  disabled={!manualText.trim()}
                  onPress={handleManualConfirm}
                >
                  <Text style={styles.confirmButtonText}>확인</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.title}>은행 선택</Text>

                <View style={styles.searchRow}>
                  <Ionicons name="search" size={15} color={colors.placeholder} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="은행 검색"
                    placeholderTextColor={colors.placeholder}
                    value={query}
                    onChangeText={setQuery}
                    autoFocus
                  />
                </View>

                <FlatList
                  data={filtered}
                  keyExtractor={(b) => b.name}
                  style={styles.list}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => (
                    <Pressable
                      style={styles.bankRow}
                      accessibilityRole="button"
                      onPress={() => handleSelect(item.name)}
                    >
                      <View style={[styles.badge, { backgroundColor: item.color }]}>
                        <Text style={styles.badgeText}>{item.name.slice(0, 1)}</Text>
                      </View>
                      <Text style={styles.bankName}>{item.name}</Text>
                    </Pressable>
                  )}
                  ListEmptyComponent={<Text style={styles.emptyText}>검색 결과가 없어요</Text>}
                />

                <Pressable
                  accessibilityRole="button"
                  style={styles.manualLink}
                  onPress={() => {
                    setManualText('');
                    setManualMode(true);
                  }}
                >
                  <Ionicons name="add-circle-outline" size={15} color={colors.textMuted} />
                  <Text style={styles.manualLinkText}>목록에 없는 은행 (직접 입력)</Text>
                </Pressable>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.card,
  },
  /*
    ⚠ **라이트에서 은행 이름이 통째로 안 보였다** (2026-10-04에 화면에서 봤다).
      `#FFFFFF`는 다크 팔레트의 `text` 값과 **글자 하나까지 같다** — 그래서 다크에서는
      몇 달 동안 멀쩡했고, 라이트로 바꾸는 순간 **흰 시트 위 흰 글자**가 됐다.
      토큰을 쓰면 라이트에서 `#161917`이 되고 **다크 픽셀은 하나도 안 바뀐다.**
    ⚠ 「색을 하드코딩해도 지금 화면에서는 맞다」가 이 결함의 모양이다 —
      맞는 것은 **한 테마에서만**이고, 그걸 알려 주는 것은 토큰뿐이다.
  */
  fieldText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  fieldTextPlaceholder: {
    color: colors.placeholder,
    fontWeight: '400',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: 300,
    maxHeight: '70%',
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  manualInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    backgroundColor: colors.card,
  },
  confirmButton: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.green,
  },
  confirmButtonDisabled: {
    opacity: 0.4,
  },
  confirmButtonText: {
    color: colors.bgRoot,
    fontWeight: '700',
  },
  manualLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  manualLinkText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.card,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    padding: 0,
  },
  list: {
    marginTop: 12,
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.bgRoot,
    fontSize: 12,
    fontWeight: '800',
  },
  bankName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  emptyText: {
    color: colors.placeholder,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
  });
