// src/features/settlement/hooks/useSettlementScreenData.ts
// 정산 화면 진입 시 경기·정산·팀 기본 계좌를 불러오고, 정산 만들 때 쓸 계좌를 고른다.
import { useEffect, useMemo, useState } from 'react';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../stores/settlementStore';
import { fetchTeamSettings } from '../../team/services/teamSettingsService';
import type { AccountDraft } from '../components/AccountSetupPrompt';

export function useSettlementScreenData() {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const current = useSettlementStore((s) => s.current);
  const past = useSettlementStore((s) => s.past);
  const load = useSettlementStore((s) => s.load);

  const [defaultAccount, setDefaultAccount] = useState<AccountDraft | null>(null);

  useEffect(() => {
    if (!activeTeam) return;
    (async () => {
      await loadMatches();
      await load(activeTeam.team.id, activeTeam.membershipId);
      try {
        const settings = await fetchTeamSettings(activeTeam.team.id);
        if (settings?.bankName && settings.accountNo && settings.accountHolder) {
          setDefaultAccount({
            bankName: settings.bankName,
            accountNo: settings.accountNo,
            accountHolder: settings.accountHolder,
          });
        }
      } catch {
        // 팀 설정을 아직 안 만들었으면 그냥 무시 (계좌 직접 입력으로 폴백)
      }
    })();
  }, [activeTeam?.team.id]);

  // 팀 설정에 계좌가 없으면 가장 최근 정산(진행중이든 완료든)의 계좌를 대신 제안한다
  const latestAccount = useMemo<AccountDraft | null>(() => {
    if (defaultAccount) return defaultAccount;
    const latest = current ?? past[0];
    if (!latest?.bankName || !latest.accountNo || !latest.accountHolder) return null;
    return { bankName: latest.bankName, accountNo: latest.accountNo, accountHolder: latest.accountHolder };
  }, [defaultAccount, current, past]);

  return { latestAccount };
}
