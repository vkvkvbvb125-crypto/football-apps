/** 초대 링크 — 누르면 코드가 채워진 팀 참여 화면이 열린다 */
export const inviteLink = (code: string) => `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/invite-redirect?code=${code}`;
