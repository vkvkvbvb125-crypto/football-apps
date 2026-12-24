// src/kickday/KickdayLogo.tsx — K 심벌(docs/kickday-kit/web/assets/Kickday-K.svg 그대로) + 'Kickday' 글자
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { color } from './tokens';

function MarkPaths() {
  return (
    <>
      <Defs>
        <LinearGradient id="kdMain" x1="0" y1="0" x2="1" y2="1">
          <Stop stopColor="#8dffc2" />
          <Stop offset="1" stopColor="#14e795" />
        </LinearGradient>
        <LinearGradient id="kdTail" x1="0" y1="0" x2="1" y2="1">
          <Stop stopColor="#015e4e" />
          <Stop offset="1" stopColor="#5bffcb" />
        </LinearGradient>
      </Defs>
      <Path fill="url(#kdTail)" d="M39.6 72 60.5 53 90.2 98H60.5Z" />
      <Path fill="url(#kdMain)" d="M0 96 30.8 7H58.3L31.9 57 80.3 7H110L34.1 78 0 99Z" />
    </>
  );
}

/** 'Kickday' 글자 — Pretendard Bold 를 14도 기울인 윤곽(1em = 100, 줄 높이 115). 글꼴이 늦게 와도 모양이 바뀌지 않는다 */
const WORD = 'M132.6 93H147.3L152.3 72.8L162 63.8L174.3 93H191.9L175 54L209.3 22.3H191.6L158.1 53.7H157.1L164.9 22.3H150.3ZM193.2 93H207.7L220.9 40H206.5ZM215.4 33.1C219.7 33.1 224.1 29.8 225.1 25.8C226.1 21.7 223.4 18.3 219.1 18.3C214.7 18.3 210.4 21.7 209.4 25.8C208.4 29.8 211 33.1 215.4 33.1ZM237 94.1C251.1 94.1 262 85.8 265.7 73.8H252.1C249.8 79.5 245.2 82.6 240.1 82.6C233.1 82.6 230.1 76.7 232.6 66.5C235.1 56.4 241.2 50.6 248.1 50.6C253.6 50.6 256.1 54.2 255.7 59.5H269.3C271.7 47.3 264.4 39.3 250.7 39.3C234.6 39.3 222 50.5 217.9 66.7C213.9 82.9 220.8 94.1 237 94.1ZM264.4 93H278.9L283.1 76.1L288.4 71.5L297.5 93H314.5L301.2 63L326.7 40H310.1L287.8 60.3H287.1L296.5 22.3H282.1ZM334.1 93.9C342.7 93.9 348.3 88.9 351.5 84.6H352.1L350 93H364.3L382 22.3H367.5L360.9 48.9H360.4C359.5 44.6 356.6 39.3 347.7 39.3C336 39.3 323.9 48.4 319.3 66.6C314.9 84.3 322 93.9 334.1 93.9ZM341.5 82.4C334.1 82.4 331.9 75.9 334.2 66.5C336.5 57.2 342 50.9 349.3 50.9C356.6 50.9 359.2 56.9 356.8 66.5C354.4 76.1 348.7 82.4 341.5 82.4ZM371.7 78.2C369 88.8 375.2 94 385.4 94C393.3 94 399.1 90.6 403 85.7H403.4L401.5 93H415.2L424.1 57.3C427.3 44.5 417.7 39.3 406.2 39.3C392.1 39.3 382.3 46.6 379.1 55.7H392.9C394.6 52.1 398.3 49.9 403.1 49.9C408.5 49.9 410.9 52.5 409.9 56.9L408.8 61.2C406.5 61.3 399.3 61.7 395.5 61.9C385.2 62.5 374.6 66.4 371.7 78.2ZM385.6 77.8C386.6 73.7 390.5 71.4 395.6 70.9C398.1 70.6 404.3 70.3 406.6 70.2L405.6 74.1C404.3 79.7 398.5 84.1 392 84.1C387.4 84.1 384.6 81.9 385.6 77.8ZM424.3 113C435.6 113 442.7 107.4 447.9 98.9L483.3 40H468L447 79.1H446.4L445 40H429.9L435.3 94.5L433.9 96.8C431 101.3 428.5 101.6 425.7 101.6C423.9 101.6 421.7 101.5 419.9 101.4L417.1 112.7C418.9 112.9 421.5 113 424.3 113Z';

/** 로고 폭 = 글자 크기 × 이 값 */
const LOGO_RATIO = 4.84;
/** 앱을 여는 화면들의 로고 크기 — 시작 그림(app.json, assets/splash-logo.png)과 같다. Android 가 시작 그림을 지름 192 원으로 자르므로 더 키우지 않는다 */
export const OPENING_LOGO = 38;

/** 시안 .framehead .brand — 글자 24, 심벌 1.1em×1em */
export function KickdayLogo({ size = 24 }: { size?: number }) {
  return (
    <View style={{ width: size * LOGO_RATIO, height: size * 1.15 }} accessible accessibilityRole="header" accessibilityLabel="Kickday">
      <Svg width="100%" height="100%" viewBox="0 0 484 115">
        <G y={7.5}><MarkPaths /></G>
        <Path fill={color.text} d={WORD} />
      </Svg>
    </View>
  );
}
