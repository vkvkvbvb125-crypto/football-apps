// 로드 가드 — 경기 기록·매치데이·타이머·휘슬 코드를 불러오려 하면 바로 멈춘다.
// 쓰기: 점검 맨 위에서 import './no-match-load.mjs', 또는 node --import ./scripts/no-match-load.mjs scripts/check-….mjs
import { registerHooks } from 'node:module';

registerHooks({
  load(url, ctx, next) {
    if (/\/(features\/(matchday|timer)|matchday-preview)\/|whistle|MainTabNavigator|\/navigation\/RootNavigator/i.test(url) && !url.startsWith('data:')) {
      console.error(`로드 가드: ${decodeURIComponent(url).split('/src/').pop()} 를 불러오려 해서 멈춤`);
      process.exit(3);
    }
    return next(url, ctx);
  },
});
