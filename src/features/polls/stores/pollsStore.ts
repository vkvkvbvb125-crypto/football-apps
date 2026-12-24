import { errorText } from '../../../lib/useLock';
import { create } from 'zustand';
import { isActiveTeam, onTeamSwitch, useTeamStore } from '../../team/stores/teamStore';
import {
  castPollVote as castPollVoteRequest,
  createPoll as createPollRequest,
  deletePoll as deletePollRequest,
  fetchPolls,
  type PollWithResponses,
} from '../services/pollsService';

interface PollsState {
  polls: PollWithResponses[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadPolls: () => Promise<void>;
  createPoll: (input: { question: string; options: string[]; deadline: string | null }) => Promise<void>;
  deletePoll: (id: string) => Promise<void>;
  vote: (pollId: string, optionIndex: number) => Promise<void>;
}

export const usePollsStore = create<PollsState>((set, get) => ({
  polls: [],
  loaded: false,
  loading: false,
  error: null,
  loadPolls: async () => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    set({ loading: true, error: null });
    try {
      const polls = await fetchPolls(activeTeam.team.id);
      if (isActiveTeam(activeTeam.team.id)) set({ polls, loaded: true });
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: errorText(err, '투표를 불러오지 못했습니다.'), loaded: true });
    } finally {
      if (isActiveTeam(activeTeam.team.id)) set({ loading: false });
    }
  },
  // 쓰기는 실패하면 던진다 — 화면이 useLock·errorText 로 알린다
  createPoll: async (input) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    await createPollRequest({ ...input, teamId: activeTeam.team.id, authorId: activeTeam.membershipId });
    if (isActiveTeam(activeTeam.team.id)) await get().loadPolls();
  },
  deletePoll: async (id) => {
    await deletePollRequest(id);
    set((s) => ({ polls: s.polls.filter((p) => p.id !== id) }));
  },
  vote: async (pollId, optionIndex) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    await castPollVoteRequest(pollId, activeTeam.membershipId, optionIndex);
    if (isActiveTeam(activeTeam.team.id)) await get().loadPolls();
  },
}));

// 이전 팀 자료가 새 팀 화면에 남지 않게
onTeamSwitch(() => usePollsStore.setState({ polls: [], loaded: false, loading: false, error: null }));
