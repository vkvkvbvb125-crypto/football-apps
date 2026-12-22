// src/features/team/screens/TeamHomeScreen.tsx — 리디자인 적용판
// 모달(공지/멤버/투표/장소 검색)과 store 호출은 기존과 100% 동일. UI만 교체했습니다.
// 추가: 앱 로고 대신 "팀 엠블럼" 슬롯 (업로드 연결 전이라 안내 Alert)
import { useEffect, useState } from 'react';
import { Alert, Platform, RefreshControl, Share, ScrollView, StyleSheet, View } from 'react-native';
import { SkeletonCards } from '../../../components/Skeleton';
import { SwipeToDelete, useDeferredDelete } from '../../../components/SwipeToDelete';
import { Appear } from '../../../components/Appear';
import { useRefresh } from '../../../lib/useRefresh';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useAuthStore } from '../../auth/stores/authStore';
import { signOutWithCleanup } from '../../../lib/sessionCleanup';
import { useTeamStore } from '../stores/teamStore';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { AnnouncementFormModal } from '../../announcements/components/AnnouncementFormModal';
import { AnnouncementListModal } from '../../announcements/components/AnnouncementListModal';
import { AnnouncementDetailModal } from '../../announcements/components/AnnouncementDetailModal';
import type { AnnouncementRow } from '../../announcements/services/announcementsService';
import { MemberListModal } from '../components/MemberListModal';
import { usePollsStore } from '../../polls/stores/pollsStore';
import { PollFormModal } from '../../polls/components/PollFormModal';
import { PollCard } from '../../polls/components/PollCard';
import { TabHeader } from '../../../components/TabHeader';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { PlaceSearchModal } from '../../attendance/components/PlaceSearchModal';
import type { PlaceResult } from '../../attendance/services/placeService';
import { LinearGradient } from 'expo-linear-gradient';
import { glass, colors, radius, alpha, size, gradients, raised } from '../../../theme';
import { Avatar } from '../../../components/Avatar';
import { ToneChip } from '../../../components/ToneChip';
import { sportOf } from '../../../lib/sport';
import { AccountLinks } from '../../account/AccountLinks';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;

const GRID_LIMIT = 6;

export function TeamHomeScreen({ navigation }: any) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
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
  const [formVisible, setFormVisible] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<AnnouncementRow | null>(null);
  const [listVisible, setListVisible] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementRow | null>(null);

  const polls = usePollsStore((s) => s.polls);
  const loadPolls = usePollsStore((s) => s.loadPolls);
  const pollsLoaded = usePollsStore((s) => s.loaded);
  const pollsError = usePollsStore((s) => s.error);
  const createPoll = usePollsStore((s) => s.createPoll);
  const deletePoll = usePollsStore((s) => s.deletePoll);
  /** 밀어서 지운 투표는 몇 초간 숨겨 두고 되돌리기를 받는다 — 버튼 삭제(확인 창)는 그대로 */
  // deletePoll은 실패를 store 오류로만 남긴다 — 지운 뒤에도 남아 있으면 실패로 본다
  const pollSwipe = useDeferredDelete(async (id) => {
    await deletePoll(id);
    if (usePollsStore.getState().polls.some((p) => p.id === id)) throw new Error('delete failed');
  }, '투표');
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([loadAnnouncements(), loadMembers(), loadPolls()]));
  const votePoll = usePollsStore((s) => s.vote);
  const [pollFormVisible, setPollFormVisible] = useState(false);

  useEffect(() => {
    if (!activeTeam) return;
    loadAnnouncements();
    loadMembers();
    loadPolls();
  }, [activeTeam?.team.id]);

  const confirm = (title: string, message: string, onYes: () => void, yesLabel = '삭제') => {
    if (Platform.OS === 'web') {
      if (window.confirm(message)) onYes();
      return;
    }
    Alert.alert(title, message, [
      { text: '아니오', style: 'cancel' },
      { text: yesLabel, style: 'destructive', onPress: onYes },
    ]);
  };

  if (!activeTeam) return null;

  // 표기("총무 먼저 · 이름순")와 실제 순서를 맞춘다
  const sortedMembers = [...members].sort(
    (a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || a.displayName.localeCompare(b.displayName, 'ko')
  );

  const isAdmin = activeTeam.role === 'admin';
  const sport = sportOf(activeTeam.team);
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

  const emblemInitials = activeTeam.team.name.replace(/\s/g, '').slice(0, 2).toUpperCase();

  return (
    <ScreenGradient>
      <TabHeader title="팀" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        {/* 팀 배너 */}
        <LinearGradient colors={gradients.banner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <View style={styles.bannerRow}>
            <View>
              <Pressable
                onPress={isAdmin ? handlePickEmblem : undefined}
                accessibilityLabel={isAdmin ? '팀 엠블럼 수정' : '팀 엠블럼'}
                style={({ pressed }) => [styles.emblem, pressed && isAdmin && styles.pressed]}
              >
                <Text style={styles.emblemInitials}>{emblemInitials}</Text>
                <Text style={styles.emblemHint}>엠블럼</Text>
              </Pressable>
              {isAdmin && (
                <View pointerEvents="none" style={styles.emblemEdit}>
                  <Ionicons name="pencil-outline" size={14} color={colors.bgRoot} />
                </View>
              )}
            </View>

            <View style={styles.bannerBody}>
              <Text style={styles.teamName}>
                {activeTeam.team.name}
              </Text>
              <View style={styles.bannerMetaRow}>
                <View style={styles.roleBadge}>
                  <Text style={styles.roleBadgeText}>{isAdmin ? '총무' : '일반 멤버'}</Text>
                </View>
                <Text style={styles.bannerMeta}>
                  {sport.label} · 멤버 {members.length}명 · {createdAt.getFullYear()}.
                  {String(createdAt.getMonth() + 1).padStart(2, '0')} 개설
                </Text>
              </View>
            </View>

            <Pressable onPress={() => confirm('로그아웃', '로그아웃할까요?', signOutWithCleanup, '로그아웃')} accessibilityRole="button" accessibilityLabel="로그아웃">
              <Ionicons name="log-out-outline" size={20} color={alpha(colors.text, 0.75)} />
            </Pressable>
          </View>
        </LinearGradient>

        <View style={styles.content}>
          {/* 팀 관리 (총무) — 엠블럼·초대 코드·팀 설정을 카드 하나에 줄로 묶는다 */}
          {isAdmin && (
            <View style={[styles.card, styles.groupCard]}>
              <View style={[styles.rowCard, styles.groupRow]}>
                <View style={styles.rowIcon}>
                  <Ionicons name="shield-outline" size={16} color={colors.green} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle}>팀 엠블럼 설정</Text>
                  <Text style={styles.rowSub}>앱 로고 대신 우리 팀 엠블럼이 표시돼요</Text>
                </View>
                <Pressable onPress={handlePickEmblem} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
                  <Text style={styles.smallBtnText}>지정</Text>
                </Pressable>
              </View>
              <View style={[styles.inviteRow, styles.groupRow, styles.groupSep]}>
                <View style={{ flexGrow: 1, gap: 3 }}>
                  <Text style={styles.label}>초대 코드</Text>
                  <Text style={styles.inviteCode}>{activeTeam.team.invite_code}</Text>
                </View>
                <View style={styles.inviteButtons}>
                  <Pressable
                    onPress={handleCopyInviteCode}
                    style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallBtnText}>{copied ? '복사됨' : '복사'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleShareInvite}
                    style={({ pressed }) => [styles.smallBtnGhost, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallBtnGhostText}>공유</Text>
                  </Pressable>
                </View>
              </View>
              <Pressable onPress={() => navigation.navigate('TeamSettings')} style={[styles.groupRow, styles.groupSep]}>
              <View style={styles.rowCard}>
                <View style={styles.rowIcon}>
                  <Ionicons name="settings-outline" size={16} color={colors.green} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle}>팀 설정</Text>
                  <Text style={styles.rowSub}>정기모임 · 회비 · 실력 레벨 · 게스트</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </View>
              </Pressable>
            </View>
          )}

          {/* 팀 대표 지역 (총무) */}
          {isAdmin && (
            <View style={[styles.card, { gap: 10 }]}>
              <Text style={styles.label}>팀 대표 지역</Text>
              <PlaceSearchModal
                value={activeTeam.team.home_place_name ? { name: activeTeam.team.home_place_name } : null}
                onSelect={(place: PlaceResult) =>
                  updateHomeLocation({
                    placeName: place.name,
                    address: place.address,
                    latitude: place.latitude,
                    longitude: place.longitude,
                  })
                }
              />
              <Text style={styles.hint}>경기 없는 날의 예상 날씨를 이 위치 기준으로 보여줘요</Text>
            </View>
          )}

          {/* 멤버 */}
          <View style={[styles.card, { gap: 12 }]}>
            <View style={styles.sectionHead}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Text style={styles.sectionTitle}>멤버 {members.length}명</Text>
                {members.length > 1 && <Text style={styles.sortNote}>총무 먼저 · 이름순</Text>}
              </View>
              {members.length > 0 && (
                <Pressable onPress={() => setMemberListVisible(true)}>
                  <Text style={styles.sectionLink}>전체보기 ›</Text>
                </Pressable>
              )}
            </View>
            {members.length === 0 ? (
              <Text style={styles.empty}>멤버를 불러오는 중…</Text>
            ) : (
              <View>
                {sortedMembers.slice(0, GRID_LIMIT).map((m, i) => {
                  const isMe = m.id === activeTeam.membershipId;
                  const pos = m.position?.trim();
                  return (
                    <View key={m.id}>
                    {i > 0 && <View style={styles.memberRowSep} />}
                    <View style={styles.memberRow}>
                      <Avatar id={m.id} name={m.displayName} size={40} />
                      <View style={styles.memberMain}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {m.displayName}
                          {isMe ? ' (나)' : ''}
                        </Text>
                        {(m.role === 'admin' || !!pos) && (
                          <View style={styles.chipRow}>
                            {m.role === 'admin' && <ToneChip tone="green" label="총무" />}
                            {!!pos && <ToneChip tone={sport.positionTones[pos] ?? 'neutral'} label={pos} />}
                          </View>
                        )}
                      </View>
                      <Text style={styles.memberMeta}>{m.skillTag ? `실력 ${m.skillTag}` : '실력 미지정'}</Text>
                    </View>
                    </View>
                  );
                })}
              </View>
            )}
            {members.length === 1 && (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyHint}>
                  {isAdmin ? '아직 팀원이 없어요. 초대 링크를 보내 팀원을 모아보세요.' : '아직 다른 팀원이 없어요. 총무가 초대하면 여기에 보여요.'}
                </Text>
                {isAdmin && (
                  <Pressable onPress={handleShareInvite} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
                    <Text style={styles.smallBtnText}>초대 링크 보내기</Text>
                  </Pressable>
                )}
              </View>
            )}
            {members.length > GRID_LIMIT && (
              <Pressable onPress={() => setMemberListVisible(true)} style={({ pressed }) => [styles.smallBtnGhost, pressed && styles.pressed]}>
                <Text style={styles.smallBtnGhostText}>멤버 {members.length - GRID_LIMIT}명 더 보기</Text>
              </Pressable>
            )}
          </View>

          {/* 공지사항 */}
          <View style={[styles.card, { gap: 12 }]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>공지사항</Text>
              <View style={styles.sectionHeadRight}>
                {isAdmin && (
                  <Pressable
                    onPress={() => {
                      setEditingAnnouncement(null);
                      setFormVisible(true);
                    }} accessibilityRole="button" accessibilityLabel="공지 작성">
                    <Ionicons name="add-circle-outline" size={20} color={colors.green} />
                  </Pressable>
                )}
                <Pressable onPress={() => setListVisible(true)}>
                  <Text style={styles.sectionLink}>전체보기 ›</Text>
                </Pressable>
              </View>
            </View>

            {announcements.length === 0 && !!announcementsError ? (
              <ErrorRetry message="공지를 불러오지 못했어요" onRetry={loadAnnouncements} />
            ) : announcements.length === 0 && !announcementsLoaded ? (
              <SkeletonCards count={2} />
            ) : announcements.length === 0 ? (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyHint}>{isAdmin ? '아직 공지가 없어요. 팀원에게 알릴 소식을 남겨보세요.' : '새 공지가 등록되면 여기에서 확인할 수 있어요.'}</Text>
                {isAdmin && (
                  <Pressable
                    onPress={() => {
                      setEditingAnnouncement(null);
                      setFormVisible(true);
                    }}
                    style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallBtnText}>공지 쓰기</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View>
                {announcements.slice(0, 3).map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setSelectedAnnouncement(a)}
                    style={({ pressed }) => [styles.noticeRow, pressed && styles.pressed]}
                  >
                    {a.is_pinned && (
                      <View style={styles.pinBadge}>
                        <Text style={styles.pinBadgeText}>고정</Text>
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.noticeTitle} numberOfLines={1}>
                        {a.title}
                      </Text>
                      <Text style={styles.noticeBody} numberOfLines={1}>
                        {a.body}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* 투표 */}
          <View style={[styles.card, { gap: 12 }]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>투표</Text>
              {isAdmin && (
                <Pressable onPress={() => setPollFormVisible(true)} accessibilityRole="button" accessibilityLabel="투표 만들기">
                  <Ionicons name="add-circle-outline" size={20} color={colors.green} />
                </Pressable>
              )}
            </View>
            {polls.length === 0 && !!pollsError ? (
              <ErrorRetry message="투표를 불러오지 못했어요" onRetry={loadPolls} />
            ) : polls.length === 0 && !pollsLoaded ? (
              <SkeletonCards count={2} />
            ) : polls.length === 0 ? (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyHint}>{isAdmin ? '진행 중인 투표가 없어요. 팀원들의 의견을 모아보세요.' : '참여할 투표가 등록되면 여기에서 확인할 수 있어요.'}</Text>
                {isAdmin && (
                  <Pressable onPress={() => setPollFormVisible(true)} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
                    <Text style={styles.smallBtnText}>투표 만들기</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              polls
                .filter((poll) => !pollSwipe.hidden.includes(poll.id))
                .map((poll, i) => (
                  <Appear key={poll.id} index={i}>
                    <SwipeToDelete enabled={isAdmin} onDelete={() => pollSwipe.remove(poll.id)}>
                      <PollCard
                        poll={poll}
                        selfMemberId={activeTeam.membershipId}
                        isAdmin={isAdmin}
                        onVote={(optionIndex) => votePoll(poll.id, optionIndex)}
                        onDelete={() => confirm('투표 삭제', '이 투표를 삭제하시겠어요?', () => deletePoll(poll.id))}
                      />
                    </SwipeToDelete>
                  </Appear>
                ))
            )}
          </View>

          <AccountLinks />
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
  scroll: { paddingBottom: size.tabBarClearance },
  pressed: { opacity: 0.82 },

  emptyBlock: { gap: 10, alignItems: 'flex-start' },
  emptyHint: { color: colors.textMuted, fontSize: 13, lineHeight: 20 },
  sortNote: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  // 멤버 목록 — 카드 하나 안에 줄 단위, 줄 사이는 이름 시작선에 맞춘 얇은 구분선
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12 },
  memberRowSep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: 54 },
  memberMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  banner: {
    ...glass,
    ...raised,
    marginHorizontal: 20,
    marginTop: 8,
    borderRadius: radius.hero,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.heroBorder,
  },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  emblem: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: alpha(colors.bgRoot, 0.55),
    borderWidth: 1.5,
    borderColor: alpha(colors.text, 0.28),
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemInitials: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  emblemHint: { color: colors.textMuted, fontSize: 11, fontWeight: '800' },
  emblemEdit: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: colors.green,
    borderWidth: 2,
    borderColor: colors.greenSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBody: { flex: 1, gap: 6 },
  teamName: { color: colors.text, fontSize: 23, fontWeight: '800', letterSpacing: -0.4 },
  bannerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  roleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: alpha(colors.text, 0.18),
  },
  roleBadgeText: { color: colors.text, fontSize: 12, fontWeight: '800' },
  bannerMeta: { color: alpha(colors.text, 0.7), fontSize: 12, fontWeight: '600' },

  content: { padding: 20, paddingTop: 24, gap: 20 },
  card: {
    ...glass,
    ...raised,
    padding: 20,
  },

  groupCard: { paddingVertical: 4 },
  groupRow: { paddingVertical: 16 },
  groupSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.greenTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  rowSub: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },

  inviteRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  inviteCode: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  inviteButtons: { flexDirection: 'row', gap: 8 },
  smallBtn: {
    height: size.touch,
    paddingHorizontal: 15,
    borderRadius: 12,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnText: { color: colors.bgRoot, fontSize: 12.5, fontWeight: '800' },
  smallBtnGhost: {
    height: size.touch,
    paddingHorizontal: 15,
    borderRadius: 12,
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnGhostText: { color: colors.textStrong, fontSize: 12.5, fontWeight: '800' },
  hint: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionHeadRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  sectionLink: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  empty: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },

  memberName: { color: colors.textStrong, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  memberMeta: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  pinBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: colors.greenSoft,
    marginTop: 1,
  },
  pinBadgeText: { color: colors.green, fontSize: 11, fontWeight: '800' },
  noticeTitle: { color: colors.textStrong, fontSize: 15, fontWeight: '700' },
  noticeBody: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },
});
