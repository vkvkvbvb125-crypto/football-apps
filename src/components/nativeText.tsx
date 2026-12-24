// src/components/nativeText.tsx — Pretendard가 실제로 전역 적용되게 하는 지점.
//
// RN 0.86의 Text/TextInput은 함수형 컴포넌트라 render 패치나 exports 재할당으로는
// 폰트를 가로챌 수 없다(둘 다 시도해봤고 조용히 no-op이었음). 그래서 대신 Text/TextInput을
// 이 래퍼로 감싸고, 코드베이스 전체의 import를 이 파일로 돌린다.
// 사용하는 쪽 JSX(<Text>, <TextInput>)는 이름이 같아서 바꿀 게 없다.
//
// 굵기는 굵기별 파일(fontFamily)로만 낸다. fontWeight를 그대로 두면 웹은 이미 굵은 파일 위에
// 가짜 굵게를 한 번 더 입히고(파일이 전부 weight=normal로 등록됨), 안드로이드도 같은 일이 생긴다.
// 그래서 파일을 고른 뒤 fontWeight는 normal로 덮는다.
// 한글은 낱말 중간에서 줄을 바꾸지 않는다: iOS 는 lineBreakStrategyIOS, 웹은 keep-all, Android 는 이음표(lib/keepWords).
// 굵기를 안 적은 안쪽 <Text>는 바깥 <Text>의 파일을 그대로 따른다(context).
import { createContext, useContext } from 'react';
import { Platform, Text as RNText, TextInput as RNTextInput } from 'react-native';
import type { TextProps, TextInputProps, TextStyle } from 'react-native';
import { size } from '../theme';
import { PRETENDARD, fontFamilyForStyle } from '../lib/fonts';
import { keepWordsIn, plainText } from '../lib/keepWords';

const ParentFamily = createContext<string>(PRETENDARD['400']);
const NO_SYNTH = { fontWeight: 'normal' } as const;
const KEEP = Platform.OS === 'web' ? ({ wordBreak: 'keep-all' } as TextStyle) : null; // RN 타입에 없는 웹 전용 값

export function Text({ style, children, ...rest }: TextProps) {
  const parent = useContext(ParentFamily);
  const family = fontFamilyForStyle(style) ?? parent;
  // 복사할 수 있는 글(selectable)에는 이음표를 넣지 않는다 — 복사한 글에 섞인다. 낭독기에는 원래 문장을 준다
  const join = Platform.OS === 'android' && !rest.selectable;
  const text = (
    <RNText lineBreakStrategyIOS="hangul-word" {...(join && { accessibilityLabel: plainText(children) || undefined })} {...rest} style={[{ fontFamily: family }, KEEP, style, NO_SYNTH]}>
      {join ? keepWordsIn(children) : children}
    </RNText>
  );
  return family === parent ? text : <ParentFamily.Provider value={family}>{text}</ParentFamily.Provider>;
}

interface TextInputPropsWithRef extends TextInputProps {
  ref?: React.Ref<RNTextInput>;
}

export function TextInput({ style, ref, ...rest }: TextInputPropsWithRef) {
  const family = fontFamilyForStyle(style) ?? PRETENDARD['400'];
  return <RNTextInput ref={ref} {...rest} style={[{ minWidth: size.touch, minHeight: size.touch, fontFamily: family }, style, NO_SYNTH]} />;
}
