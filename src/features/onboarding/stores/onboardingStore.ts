import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { canAsk } from '../../../lib/permissions';

const SEEN = 'futsalclub:onboarding_seen';
const ASKED = 'kickday.permissions_seen';

interface OnboardingState {
  loaded: boolean;
  /** 소개를 봤다 */
  seen: boolean;
  /** 로그인한 뒤 권한 안내(시안 9)를 한 번 보여 줄 차례 */
  askPermissions: boolean;
  checkSeen: () => Promise<void>;
  markSeen: () => void;
  markAsked: () => void;
}
const read = (key: string) => AsyncStorage.getItem(key).then((v) => v === 'true', () => false);
// 저장하지 못해도 화면은 넘어간다 — 다음에 한 번 더 보일 뿐이다
const write = (key: string) => void AsyncStorage.setItem(key, 'true').catch(() => {});

export const useOnboardingStore = create<OnboardingState>((set) => ({
  loaded: false,
  seen: false,
  askPermissions: false,
  checkSeen: async () => {
    const [seen, asked, can] = await Promise.all([read(SEEN), read(ASKED), canAsk('notifications')]);
    set({ seen, askPermissions: !asked && can, loaded: true });
  },
  markSeen: () => { set({ seen: true }); write(SEEN); },
  markAsked: () => { set({ askPermissions: false }); write(ASKED); },
}));
