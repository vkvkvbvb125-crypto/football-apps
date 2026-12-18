// src/features/team/screens/TeamHomeScreen.tsx — 리디자인 적용판
// 모달(공지/멤버/투표/장소 검색)과 store 호출은 기존과 100% 동일. UI만 교체했습니다.
// 추가: 앱 로고 대신 "팀 엠블럼" 슬롯 (업로드 연결 전이라 안내 Alert)
import { useEffect, useState } from 'react';
import { Alert, Share, ScrollView, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useAuthStore } from '../../auth/stores/authStore';
import { useTeamStore } from '../stores/teamStore';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { AnnouncementFormModal } from '../../announcements/components/AnnouncementFormModal';
import { AnnouncementListModal } from '../../announcements/components/AnnouncementListModal';
import { AnnouncementDetailModal } from '../../announcements/components/AnnouncementDetailModal';
import { MemberListModal } from '../components/MemberListModal';
import { usePollsStore } from '../../polls/stores/pollsStore';
import { PollFormModal } from '../../polls/components/PollFormModal';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { confirmAction } from '../../../lib/confirm';
import { useAnnouncementUi } from '../hooks/useAnnouncementUi';
import {
  AnnouncementSection,
  EmblemSettingCard,
  HomeLocationCard,
  InviteCodeCard,
  MemberPreview,
  PollSection,
  TeamBanner,
  TeamSettingsLink,
} from '../components/TeamHomeSections';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;

export function TeamHomeScreen({ navigation }: any) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const signOut = useAuthStore((s) => s.signOut);
  const updateHomeLocation = useTeamStore((s) => s.updateHomeLocation);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const updateMemberSkillTag = useTeamStore((s) => s.updateMemberSkillTag);
  const promoteToAdmin = useTeamStore((s) => s.promoteToAdmin);
  const removeMember = useTeamStore((s) => s.removeMember);

  const [memberListVisible, setMemberListVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const announcements = useAnnouncementsStore((s) => s.announcements);
  const loadAnnouncements = useAnnouncementsStore((s) => s.loadAnnouncements);
  const announcementsLoaded = useAnnouncementsStore((s) => s.loaded);
  const announcementsError = useAnnouncementsStore((s) => s.error);
  const createAnnouncement = useAnnouncementsStore((s) => s.createAnnouncement);
  const updateAnnouncement = useAnnouncementsStore((s) => s.updateAnnouncement);
  const deleteAnnouncement = useAnnouncementsStore((s) => s.deleteAnnouncement);
  const {
    formVisible,
    setFormVisible,
    editingAnnouncement,
    setEditingAnnouncement,
    listVisible,
    setListVisible,
    selectedAnnouncement,
    setSelectedAnnouncement,
  } = useAnnouncementUi();

  const polls = usePollsStore((s) => s.polls);
  const loadPolls = usePollsStore((s) => s.loadPolls);
  const pollsLoaded = usePollsStore((s) => s.loaded);
  const pollsError = usePollsStore((s) => s.error);
  const createPoll = usePollsStore((s) => s.createPoll);
  const deletePoll = usePollsStore((s) => s.deletePoll);
  const votePoll = usePollsStore((s) => s.vote);
  const [pollFormVisible, setPollFormVisible] = useState(false);

  useEffect(() => {
    if (!activeTeam) return;
    loadAnnouncements();
    loadMembers();
    loadPolls();
  }, [activeTeam?.team.id]);

  const confirm = (title: string, message: string, onYes: () => void) =>
    confirmAction({ title, message, confirmText: '삭제', onConfirm: onYes });

  if (!activeTeam) return null;

  const isAdmin = activeTeam.role === 'admin';
  const inviteUrl = `${SUPABASE_URL}/functions/v1/invite-redirect?code=${activeTeam.team.invite_code}`;
  const createdAt = new Date(activeTeam.team.created_at ?? Date.now());

  const handleCopyInviteCode = async () => {
    await Clipboard.setStringAsync(activeTeam.team.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleShareInvite = () => {
    Share.share({
      message: `${activeTeam.team.name}에 초대할게요! 아래 링크를 눌러 참여해주세요.\n${inviteUrl}`,
    });
  };

  const handlePickEmblem = () =>
    Alert.alert('팀 엠블럼', '이미지 업로드는 아직 준비 중이에요.\n곧 우리 팀 엠블럼을 지정할 수 있어요.');

  return (
    <ScreenGradient>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* 팀 배너 */}
        <TeamBanner
          teamName={activeTeam.team.name}
          isAdmin={isAdmin}
          memberCount={members.length}
          createdAt={createdAt}
          onPickEmblem={handlePickEmblem}
          onSignOut={signOut}
        />

        <View style={styles.content}>
          {!!(announcementsError || pollsError) && (
            <ErrorRetry
              message={announcementsError ?? pollsError ?? ''}
              onRetry={() => {
                loadAnnouncements();
                loadPolls();
              }}
            />
          )}
          {isAdmin && <EmblemSettingCard onPickEmblem={handlePickEmblem} />}
          {isAdmin && (
            <InviteCodeCard
              inviteCode={activeTeam.team.invite_code}
              copied={copied}
              onCopy={handleCopyInviteCode}
              onShare={handleShareInvite}
            />
          )}
          {isAdmin && <TeamSettingsLink onPress={() => navigation.navigate('TeamSettings')} />}
          {isAdmin && <HomeLocationCard placeName={activeTeam.team.home_place_name} onChange={updateHomeLocation} />}

          <MemberPreview
            members={members}
            myMembershipId={activeTeam.membershipId}
            onOpenAll={() => setMemberListVisible(true)}
          />

          <AnnouncementSection
            announcements={announcements}
            loaded={announcementsLoaded}
            isAdmin={isAdmin}
            onCreate={() => {
              setEditingAnnouncement(null);
              setFormVisible(true);
            }}
            onOpenList={() => setListVisible(true)}
            onSelect={setSelectedAnnouncement}
          />

          <PollSection
            polls={polls}
            loaded={pollsLoaded}
            membershipId={activeTeam.membershipId}
            isAdmin={isAdmin}
            onCreate={() => setPollFormVisible(true)}
            onVote={votePoll}
            onDelete={(pollId) => confirm('투표 삭제', '이 투표를 삭제하시겠어요?', () => deletePoll(pollId))}
          />
        </View>
      </ScrollView>

      <AnnouncementFormModal
        visible={formVisible}
        editing={editingAnnouncement}
        onClose={() => setFormVisible(false)}
        onSubmit={(input) => {
          if (editingAnnouncement) updateAnnouncement(editingAnnouncement.id, input);
          else createAnnouncement(input);
          setFormVisible(false);
        }}
      />
      <AnnouncementListModal
        visible={listVisible}
        announcements={announcements}
        isAdmin={isAdmin}
        onClose={() => setListVisible(false)}
        onSelect={(a) => {
          setListVisible(false);
          setSelectedAnnouncement(a);
        }}
        onCreate={() => {
          setListVisible(false);
          setEditingAnnouncement(null);
          setFormVisible(true);
        }}
      />
      <AnnouncementDetailModal
        announcement={selectedAnnouncement}
        isAdmin={isAdmin}
        onClose={() => setSelectedAnnouncement(null)}
        onEdit={(a) => {
          setSelectedAnnouncement(null);
          setEditingAnnouncement(a);
          setFormVisible(true);
        }}
        onDelete={(a) =>
          confirm('공지 삭제', '이 공지를 삭제하시겠어요?', () => {
            deleteAnnouncement(a.id);
            setSelectedAnnouncement(null);
          })
        }
      />
      <MemberListModal
        visible={memberListVisible}
        members={members}
        selfMemberId={activeTeam.membershipId}
        isAdmin={isAdmin}
        onClose={() => setMemberListVisible(false)}
        onChangeSkillTag={updateMemberSkillTag}
        onPromote={promoteToAdmin}
        onRemove={removeMember}
      />
      <PollFormModal
        visible={pollFormVisible}
        onClose={() => setPollFormVisible(false)}
        onSubmit={(input) => {
          createPoll(input);
          setPollFormVisible(false);
        }}
      />
    </ScreenGradient>
  );
}
const styles = StyleSheet.create({
  scroll: { paddingBottom: 110 },
  content: { padding: 20, gap: 14 },
});
