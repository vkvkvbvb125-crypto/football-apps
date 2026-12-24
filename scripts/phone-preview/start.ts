// ?start=1 에서만 쓰는 도움 — 실제 정보를 넣지 않고도 가입·로그인·재설정을 끝까지 볼 수 있게 오른쪽 위에 작은 버튼을 띄운다.
// 권한 창도 실제로 띄우지 않고 허용한 것으로 답한다.
import { handleIncomingUrl } from '../../src/features/auth/incomingUrl';
import { device } from '../../src/lib/permissions';
import { TOKENS } from './fakeServer';

const FILL: Record<string, string> = { 이름: '이하늘', 이메일: 'kickday@example.com', 비밀번호: 'kickday12!', '새 비밀번호': 'kickday34!', '새 비밀번호 확인': 'kickday34!', '팀 이름': '새벽 FC', '초대 코드': 'SAMPLE-01' };
const inputs = () => [...document.querySelectorAll('input')].filter((e) => FILL[e.getAttribute('aria-label') ?? ''] && e.checkVisibility());
const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const fill = () => inputs().forEach((e) => { setValue.call(e, FILL[e.getAttribute('aria-label')!]); e.dispatchEvent(new Event('input', { bubbles: true })); });
const openMail = () => void handleIncomingUrl(`kickday://auth-callback#type=recovery&${TOKENS}`);

export function startHelp() {
  for (const kind of ['notifications', 'location'] as const) {
    let granted = false;
    Object.assign(device[kind], { supported: true, get: async () => ({ granted, canAskAgain: !granted }), ask: async () => ((granted = true), { granted, canAskAgain: false }) });
  }
  if (new URLSearchParams(location.search).get('invite') === '1') void handleIncomingUrl('kickday://join?code=SAMPLE-01');

  const b = document.createElement('button');
  b.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top) + 8px);right:16px;z-index:9999;min-height:44px;padding:0 12px;border:1px dashed #3DF5A0;border-radius:12px;background:#0E1113;color:#3DF5A0;font:600 13px sans-serif;display:none';
  document.body.append(b);
  setInterval(() => {
    const mail = [...document.querySelectorAll('[dir=auto]')].some((e) => e.textContent!.startsWith('킥데이에 가입한 이메일이라면 재설정 링크가 도착해요') && (e as HTMLElement).checkVisibility());
    const show = mail || inputs().length > 0;
    b.style.display = show ? 'block' : 'none';
    b.textContent = mail ? '메일 링크 누르기 (예시)' : '예시로 채우기';
    b.onclick = mail ? openMail : fill;
  }, 250);
}
