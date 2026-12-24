// src/lib/fonts.ts — Pretendard 로딩 + 굵기 매핑
//
// RN은 iOS/Android에서 fontWeight + 커스텀 폰트 조합이 제대로 안 먹는 경우가 많아,
// 굵기별 폰트 파일을 각각 등록하고 fontWeight → fontFamily로 매핑해준다.
// 실제 전역 적용은 ../components/nativeText.tsx의 Text/TextInput 래퍼가 담당한다.
import { useFonts } from 'expo-font';

export const PRETENDARD = {
  '400': 'Pretendard-Regular',
  '500': 'Pretendard-Medium',
  '600': 'Pretendard-SemiBold',
  '700': 'Pretendard-Bold',
} as const;
// ExtraBold(800)는 넣지 않는다 — DESIGN.md 굵기 상한 700. 앱 번들 −1.57MB. 라이선스: assets/fonts/LICENSE-Pretendard-OFL.txt (SIL OFL 1.1)

export function useAppFonts() {
  const [loaded, error] = useFonts({
    'Pretendard-Regular': require('../../assets/fonts/Pretendard-Regular.otf'),
    'Pretendard-Medium': require('../../assets/fonts/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('../../assets/fonts/Pretendard-SemiBold.otf'),
    'Pretendard-Bold': require('../../assets/fonts/Pretendard-Bold.otf'),
  });
  return loaded || !!error; // 폰트 실패해도 앱은 시스템 폰트로 계속 뜨게 한다
}

type AnyStyle = Record<string, unknown> | AnyStyle[] | null | undefined | false | string | number;

function flattenWeight(style: AnyStyle): string | undefined {
  if (!style || typeof style !== 'object') return undefined;
  if (Array.isArray(style)) {
    for (let i = style.length - 1; i >= 0; i--) {
      const w = flattenWeight(style[i]);
      if (w) return w;
    }
    return undefined;
  }
  const w = (style as { fontWeight?: string | number }).fontWeight;
  if (w == null) return undefined;
  const key = String(w) === 'bold' ? '700' : String(w) === 'normal' ? '400' : String(w);
  return key;
}

/** style에 적힌 fontWeight에 맞는 Pretendard fontFamily 이름. 굵기가 안 적혀 있으면 undefined (부모 글자를 따른다). */
export function fontFamilyForStyle(style: unknown): string | undefined {
  const weight = flattenWeight(style as AnyStyle);
  if (!weight) return undefined;
  const n = Number(weight);
  // 파일이 없는 굵기는 가까운 쪽으로: 100~300 → Regular, 800·900 → Bold
  // DESIGN.md: 굵기 상한은 700(Bold) — 800·900 을 적어도 Bold 로 낸다
  if (n >= 700) return PRETENDARD['700'];
  return PRETENDARD[weight as keyof typeof PRETENDARD] ?? PRETENDARD['400'];
}
