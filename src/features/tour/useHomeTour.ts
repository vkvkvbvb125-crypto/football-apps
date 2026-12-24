import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useOpenSheets } from '../../components/Modal';
import { useToastUp } from '../../components/Toast';
import { useHandoff } from '../../lib/handoff';
import { usePendingInvite } from '../team/stores/pendingInviteStore';
import { useTour, type Scene } from './tourStore';

/** 카드가 떠오르고 화면 전환이 끝난 뒤에 */
const SETTLE_MS = 600;

/** 홈이 부른다. scene 은 다 불러온 홈의 모습, 아직이거나 오류·오프라인이면 null */
export function useHomeTour(scene: Scene | null) {
  const focused = useIsFocused();
  const invite = usePendingInvite();
  const sheets = useOpenSheets((s) => s.count);
  const toast = useToastUp();
  const flying = useHandoff((s) => s.flying); // 로그인 화면의 공이 홈 카드로 오는 중
  const due = useTour((s) => s.seen !== null);
  const running = useTour((s) => s.run?.scene ?? null);
  // 기기 권한 창이 떠 있거나 앱이 뒤로 가 있으면 active 가 아니다
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  const free = due && !running && focused && active && !invite && !sheets && !toast && !flying;
  useEffect(() => {
    if (!free || !scene) return;
    const t = setTimeout(() => useTour.getState().start(scene), SETTLE_MS);
    return () => clearTimeout(t);
  }, [free, scene]);
  // 알림을 눌러 다른 화면으로 갔거나 홈의 모습이 바뀌면 짚던 버튼이 없다 — 덮개부터 치운다
  useEffect(() => {
    if (running && (!focused || running !== scene)) useTour.getState().stop();
  }, [running, focused, scene]);
  useEffect(() => () => useTour.getState().stop(), []);
}
