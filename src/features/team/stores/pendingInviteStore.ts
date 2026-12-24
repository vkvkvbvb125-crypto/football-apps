// 초대 링크(kickday://join?code=…)로 받은 코드. 로그인·회원가입(메일 확인하러 앱을 나감)을 거쳐도 남도록 기기에 둔다.
// 저절로 가입시키지 않는다 — 팀 참여 화면에 채워 두고 사용자가 누른다.
// 다른 사람에게 넘어가지 않게: 처음 로그인한 계정의 것이 되고, 로그아웃하면 지운다. 점검: node scripts/check-auth.mjs
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useAuthStore } from '../../auth/stores/authStore';

const KEY = 'kickday.invite';
const KEEP_MS = 7 * 24 * 3600_000;
interface Invite { code: string; at: number; owner: string | null }

const useInvite = create<{ invite: Invite | null }>(() => ({ invite: null }));
const me = () => useAuthStore.getState().session?.user.id ?? null;

/** 새 팀은 12자리, 2026-12 이전에 만든 팀은 8자리. 서버가 소문자·숫자로 만든다 */
export const cleanCode = (text: string) => text.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 12);
export const MIN_CODE = 8;

function put(invite: Invite | null) {
  useInvite.setState({ invite });
  void (invite ? AsyncStorage.setItem(KEY, JSON.stringify(invite)) : AsyncStorage.removeItem(KEY)).catch(() => {});
}
export const keepInvite = (code: string) => put({ code: cleanCode(code), at: Date.now(), owner: me() });
export const clearInvite = () => put(null);

export const hasPendingInvite = () => !!useInvite.getState().invite;

/** 지금 로그인한 사람이 받은 초대 코드 */
export function usePendingInvite(): string | null {
  const invite = useInvite((s) => s.invite);
  const id = useAuthStore((s) => s.session?.user.id ?? null);
  return invite && (!invite.owner || invite.owner === id) ? invite.code : null;
}

/** 로그인한 순간: 주인 없는 초대는 이 계정의 것으로, 다른 계정의 것은 지운다 */
useAuthStore.subscribe((s, prev) => {
  const id = s.session?.user.id;
  const { invite } = useInvite.getState();
  if (!id || id === prev.session?.user.id || !invite || invite.owner === id) return;
  put(invite.owner ? null : { ...invite, owner: id });
});

void AsyncStorage.getItem(KEY).catch(() => null).then((raw) => {
  if (!raw || useInvite.getState().invite) return; // 읽는 사이 새 링크를 받았으면 그것
  try {
    const old = JSON.parse(raw) as Invite;
    const id = me();
    if (Date.now() - old.at > KEEP_MS || (old.owner && id && old.owner !== id)) put(null);
    else put({ ...old, owner: old.owner ?? id });
  } catch {
    put(null);
  }
});
