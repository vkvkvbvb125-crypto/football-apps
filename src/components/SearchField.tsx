// 이름 검색 칸(.newinput) — 글자가 있으면 오른쪽에 지우기 버튼
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { Field } from './Field';
import { Pressable } from './Pressable';
import { Icon } from '../kickday/Icon';
import { colors, size } from '../theme';

export function SearchField({ value, onChangeText, label, ...rest }: ComponentProps<typeof Field> & { value: string; onChangeText: (t: string) => void; label: string }) {
  return (
    <Field
      value={value}
      onChangeText={onChangeText}
      accessibilityLabel={label}
      returnKeyType="search"
      autoCorrect={false}
      right={value ? (
        <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="검색어 지우기" style={styles.clear}><Icon name="x" size={20} color={colors.iconTile} /></Pressable>
      ) : undefined}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({ clear: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' } });
