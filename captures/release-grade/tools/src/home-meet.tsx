  // 회의 원칙 시안: "이번 경기 올 거야?" 하나. 일시 → 장소 → 응답 → 인원, 그 아래 벤토는 나머지 소식만
  const d = next ? new Date(next.match_date) : null;
  const wd = (x: Date) => x.toLocaleDateString('ko-KR', { weekday: 'short' }).replace('요일', '');
  const hm = (x: Date) => x.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const after = later[0];

  // R 풍성한 배치 시안: 행성 히어로(초록 빛 번짐) → 다음 경기 카드 덩어리(아바타·원형 게이지·응답) → 회비·참석률·일정·공지·투표 타일
  if (R) {
    // 움직임 시안(MO) 1. 낙관적 반영: 누른 순간 내 표를 화면에 먼저 반영(ov). 서버 응답이 오면 ov 를 지워
    // 스토어 값으로 돌아간다 — 성공이면 같은 값, 실패면 누르기 전 값으로 되돌아간다
    const [ov, setOv] = useState<AttendanceStatus | null>(null);
    const [stuck, setStuck] = useState(false);
    // 고정 시점: 참석 버튼 줄이 요약 줄(64) 아래로 들어가는 순간. 카드 위치 + 카드 안 버튼 줄 아래 끝
    const [at, setAt] = useState({ rise: 0, main: 0, vote: 9999 });
    const pinAt = at.rise + at.main + at.vote - 64;
    const me = activeTeam?.membershipId;
    const oVotes = next && ov ? [...next.votes.filter((v) => v.team_member_id !== me), { id: 'ov', match_id: next.id, team_member_id: me!, status: ov, updated_at: new Date().toISOString() }] : next?.votes ?? [];
    const oCap = next ? resolveCapacity(oVotes as any, capacity, members.length, me) : null;
    const oAttend = oCap?.attendCount ?? 0;
    const oMine = ov ?? myVote;
    const oPeople = (oCap?.confirmed ?? []).map((id) => ({ id, name: members.find((m) => m.id === id)?.displayName ?? '멤버' }));
    const onVote = async (status: AttendanceStatus) => {
      if (!next) return;
      if (!MO) return voteWithToast(next.id, status);
      setOv(status);
      await voteWithToast(next.id, status);
      setOv(null);
    };
    const saving = MO && !!ov && ov !== myVote;
    const voters = openPoll ? openPoll.responses.map((r) => ({ id: r.team_member_id, name: members.find((m) => m.id === r.team_member_id)?.displayName ?? '멤버' })) : [];
    const paidPct = current ? (duesSummary?.paid ?? 0) / Math.max(1, current.shares.length) : 0;
    return (
      <ScreenGradient>
        <View pointerEvents="none" style={rs.glow}><Glow size={560} opacity={0.34} /></View>
        <TabHeader title="홈" />
        <View style={{ flex: 1 }}>
        <ScrollView scrollEventThrottle={16} onScroll={MO ? (e) => setStuck(e.nativeEvent.contentOffset.y > pinAt) : undefined} contentContainerStyle={rs.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
          {showLoading ? <SkeletonCards count={2} tall /> : next && d ? (
            <Rise i={0} style={{ gap: M.s }} onLayout={(e) => { const y = e.nativeEvent.layout.y; setAt((o) => ({ ...o, rise: y })); }}>
              <View style={rs.hero}><PlanetStill size={184} /></View>
              {/* 다음 경기 카드 덩어리: 행성 아래쪽을 덮어 한 덩어리로 읽힌다 */}
              <View style={rs.main} onLayout={(e) => { const y = e.nativeEvent.layout.y; setAt((o) => ({ ...o, main: y })); }}>
                <View style={styles.between}>
                  <Text style={rs.capOn}>다음 경기 · {ddayLabel(next.match_date)}</Text>
                  <Text style={rs.capOn}>{matchTypeChip(next).label}{nextWeather ? ` · ${nextWeather}` : ''}</Text>
                </View>
                <Text style={styles.big}>{d.getMonth() + 1}월 {d.getDate()}일 ({wd(d)})</Text>
                <Pressable style={styles.place} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel={`장소 ${next.location ?? '미정'} · 일정 자세히`}>
                  <Ionicons name="location-outline" size={20} color={colors.textBody} />
                  <Text style={[styles.body, { flex: 1 }]} numberOfLines={1}>{hm(d)} · {next.location ?? '장소 미정'}</Text>
                  <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                </Pressable>
                <View style={[styles.between, { alignItems: 'center' }]}>
                  <View style={{ flex: 1, gap: M.s }}>
                    <Text style={rs.capOn}>참석 확정</Text>
                    <FaceStack people={oPeople} max={5} size={34} ring={colors.modalRaised} />
                    <Text style={rs.capOn}>미투표 {oCap?.pendingCount ?? 0} · 불참 {oCap?.absentCount ?? 0} · 대기 {oCap?.waitlist.length ?? 0}</Text>
                  </View>
                  <Ring value={Math.min(1, oAttend / total)} size={96} stroke={9}>
                    <Text style={rs.ringNum}>{oAttend}</Text>
                    <Text style={rs.ringCap}>/ {capacity}명</Text>
                  </Ring>
                </View>
                <View onLayout={(e) => { const { y, height } = e.nativeEvent.layout; setAt((o) => ({ ...o, vote: y + height })); }}>
                  <MeetVote myVote={oMine} attendLabel={oCap ? attendButtonLabel(oCap, oMine) : '참석'} onVote={onVote} />
                </View>
                <Text style={[rs.capOn, { color: colors.textBody }]}>{saving ? '내 응답 · 저장 중' : myVote ? `내 응답 · ${voteHint}` : `투표 마감 ${next.vote_deadline ? ddayLabel(next.vote_deadline) : '전'} · 경기 전까지 바꿀 수 있어요`}</Text>
                {isAdmin && (
                  <View style={styles.row}>
                    <Pressable style={[styles.btn, styles.plain]} onPress={() => setRosterOpen(true)} accessibilityRole="button" accessibilityLabel="참석 명단">
                      <Ionicons name="people-outline" size={20} color={colors.textStrong} />
                      <Text style={styles.plainText}>참석 명단</Text>
                    </Pressable>
                    <Pressable disabled={pending === 0} style={[styles.btn, styles.plain, pending === 0 && { opacity: 0.4 }]} onPress={remindNotVoted} accessibilityRole="button">
                      <Ionicons name="notifications-outline" size={20} color={colors.textStrong} />
                      <Text style={styles.plainText}>{remindState === 'sent' ? '보냈어요' : remindState === 'failed' ? '다시 시도' : '미투표 알림'}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </Rise>
          ) : (
            <View style={rs.main}>
              <Text style={styles.h}>{showError ? '일정을 불러오지 못했어요' : '예정된 경기가 없어요'}</Text>
              {isAdmin && <Pressable style={[styles.btn, styles.green]} onPress={() => showError ? loadMatches() : navigation.navigate('Attendance', { openCreate: true })}><Text style={styles.greenText}>{showError ? '다시 시도' : '경기 만들기'}</Text></Pressable>}
            </View>
          )}

          {/* 타일: 테두리 없이 card 면. 숫자는 원형 게이지로 */}
          <View style={styles.bento}>
            {!!myShare && (
              <Rise i={1} style={rs.line}>
              <View style={[rs.tile, { flexBasis: '100%' }]}>
                <View style={[styles.between, { alignItems: 'flex-start' }]}>
                  <View style={{ flex: 1, gap: M.s }}>
                    <Text style={styles.cap}>{myShare.markedPaid ? '입금 표시함 · 확인 대기' : '내 회비'}{current?.memo ? ` · ${current.memo}` : ''}</Text>
                    <Text style={styles.big}>{myShare.amount.toLocaleString()}원</Text>
                    {duesSummary && <Text style={styles.cap}>입금 {duesSummary.paid} · 확인 대기 {duesSummary.marked} · 미납 {duesSummary.unpaid}</Text>}
                  </View>
                  <Ring value={paidPct} size={72} stroke={7}>
                    <Text style={rs.ringSmall}>{duesSummary?.paid ?? 0}/{current?.shares.length ?? 0}</Text>
                  </Ring>
                </View>
                <View style={styles.row}>
                  {!!current?.accountNo && (
                    <Pressable onPress={copyDuesAccount} style={[styles.btn, styles.plain]} accessibilityRole="button">
                      <Ionicons name={duesState === 'copied' ? 'checkmark' : 'copy-outline'} size={20} color={colors.textStrong} />
                      <Text style={styles.plainText}>{duesState === 'copied' ? '복사됐어요' : '계좌 복사'}</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={handleDuesAction} style={[styles.btn, styles.plain]} accessibilityRole="button">
                    <Text style={styles.plainText}>{duesState === 'failed' ? '다시 시도' : isAdmin ? '내 몫 입금 확인' : myShare.markedPaid ? '입금 표시 취소' : '입금했어요'}</Text>
                  </Pressable>
                </View>
              </View>
              </Rise>
            )}
            <Rise i={2} style={rs.line}>
            <View style={[rs.tile, rs.tileRow]}>
              <Ring value={(matchesLoaded && !showError ? monthRate : 0) / 100} size={56} stroke={6}>
                <Text style={rs.ringTiny}>{matchesLoaded && !showError ? `${monthRate}%` : '–'}</Text>
              </Ring>
              <View style={{ flex: 1 }}>
                <Text style={styles.cap}>{isAdmin ? '이번 달 팀' : '이번 달 내'}</Text>
                <Text style={styles.bodyStrong}>참석률</Text>
              </View>
            </View>
            {after && (
              <Pressable style={rs.tile} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel="이후 일정">
                <Text style={styles.cap}>이후 일정</Text>
                <Text style={styles.bodyStrong}>{new Date(after.match_date).getMonth() + 1}월 {new Date(after.match_date).getDate()}일 ({wd(new Date(after.match_date))})</Text>
                <Text style={styles.cap} numberOfLines={1}>{after.location ?? '장소 미정'}</Text>
              </Pressable>
            )}
            </Rise>
            <Rise i={3} style={rs.line}>
            <Pressable style={rs.tile} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="공지 보기">
              <View style={styles.between}><Text style={styles.cap}>{topNotice?.is_pinned ? '고정 공지' : '공지'}</Text><Ionicons name="megaphone-outline" size={20} color={colors.textMuted} /></View>
              <Text style={styles.bodyStrong} numberOfLines={2}>{topNotice ? topNotice.title : '아직 공지가 없어요'}</Text>
            </Pressable>
            <Pressable style={rs.tile} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="투표 보기">
              <View style={styles.between}><Text style={styles.cap}>투표</Text><Ionicons name="stats-chart-outline" size={20} color={colors.textMuted} /></View>
              <Text style={styles.bodyStrong} numberOfLines={2}>{openPoll ? openPoll.question : '진행 중인 투표가 없어요'}</Text>
              {voters.length > 0 && <FaceStack people={voters} max={3} size={26} ring={colors.card} />}
            </Pressable>
            </Rise>
            {isAdmin && (
              <Rise i={4} style={rs.line}>
              <Pressable style={[rs.tile, { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', minHeight: 56 }]} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button" accessibilityLabel="경기 만들기">
                <Ionicons name="add" size={24} color={colors.textStrong} />
                <Text style={styles.bodyStrong}>경기 만들기</Text>
              </Pressable>
              </Rise>
            )}
          </View>
        </ScrollView>
        {/* 3. 상단 고정: 다음 경기 카드가 위로 지나가면 일시·내 응답 요약 줄이 남는다 */}
        {MO && next && d && (
          <Pin show={stuck} label="다음 경기 요약">
            <View style={{ flex: 1 }}>
              <Text style={rs.capOn}>다음 경기 · {ddayLabel(next.match_date)}</Text>
              <Text style={styles.bodyStrong} numberOfLines={1}>{d.getMonth() + 1}월 {d.getDate()}일 ({wd(d)}) {hm(d)}</Text>
            </View>
            {oMine ? (
              <View style={[rs.pinState, oMine === 'attend' && { backgroundColor: colors.green }]}>
                <Ionicons name={oMine === 'attend' ? 'checkmark-circle' : oMine === 'absent' ? 'close' : 'help'} size={20} color={oMine === 'attend' ? colors.bgRoot : colors.textStrong} />
                <Text style={[styles.plainText, oMine === 'attend' && { color: colors.bgRoot }]}>{oMine === 'attend' ? '참석' : oMine === 'absent' ? '불참' : '미정'}</Text>
              </View>
            ) : (
              <Pressable onPress={() => onVote('attend')} accessibilityRole="button" accessibilityLabel="참석으로 응답" style={[rs.pinState, { backgroundColor: colors.green }]}>
                <Ionicons name="checkmark" size={20} color={colors.bgRoot} />
                <Text style={[styles.plainText, { color: colors.bgRoot }]}>참석</Text>
              </Pressable>
            )}
          </Pin>
        )}
        </View>
        {!!next && (
          <RosterSheet visible={rosterOpen} onClose={() => setRosterOpen(false)}
            matchLabel={`${new Date(next.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}${next.location ? ` · ${next.location}` : ''}`}
            capacity={capacity} deadlineLabel={next.vote_deadline ? ddayLabel(next.vote_deadline) : undefined} members={rosterMembers} isAdmin={!!isAdmin} />
        )}
      </ScreenGradient>
    );
  }

  return (
    <ScreenGradient>
      <TabHeader title="홈" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        {showLoading ? (
          <SkeletonCards count={2} tall />
        ) : showError ? (
          <View style={styles.group}>
            <Text style={styles.h}>일정을 불러오지 못했어요</Text>
            <Text style={styles.cap}>네트워크 상태를 확인한 뒤 다시 시도해주세요</Text>
            <Pressable style={[styles.btn, styles.green]} onPress={() => loadMatches()}><Text style={styles.greenText}>다시 시도</Text></Pressable>
          </View>
        ) : next && d ? (
          <>
            {/* 1 일시 · 2 장소 */}
            <View style={styles.group}>
              <View style={styles.between}>
                <Text style={[styles.cap, !G && { color: colors.green }]}>다음 경기 · {ddayLabel(next.match_date)}</Text>
                <Text style={styles.cap}>{matchTypeChip(next).label}{nextWeather ? ` · ${nextWeather}` : ''}</Text>
              </View>
              <View style={[styles.row, { alignItems: 'center', gap: M.m }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.big}>{d.getMonth() + 1}월 {d.getDate()}일 ({wd(d)})</Text>
                  <Text style={styles.big}>{hm(d)}</Text>
                </View>
                <PlanetStill size={64} glow={!G} />
              </View>
              <Pressable style={styles.place} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel={`장소 ${next.location ?? '미정'} · 일정 자세히`}>
                <Ionicons name="location-outline" size={20} color={colors.textBody} />
                <Text style={[styles.body, { flex: 1 }]} numberOfLines={1}>{next.location ?? '장소 미정'}</Text>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            {/* 3 참석 응답 */}
            <View style={styles.group}>
              <View style={styles.between}>
                <Text style={styles.h}>이번 경기 올 거야?</Text>
                {!!next.vote_deadline && <Text style={styles.cap}>투표 마감 {ddayLabel(next.vote_deadline)}</Text>}
              </View>
              <MeetVote myVote={myVote} attendLabel={nextCap ? attendButtonLabel(nextCap, myVote) : '참석'} onVote={(status) => voteWithToast(next.id, status)} />
              <Text style={[styles.cap, { color: colors.textBody }]}>{myVote ? `내 응답 · ${voteHint}` : '응답은 경기 전까지 언제든 바꿀 수 있어요'}</Text>
            </View>

            {/* 4 인원 */}
            <View style={styles.group}>
              <View style={styles.between}>
                <Text style={styles.h}>참석 인원</Text>
                <Text style={styles.cap}>{isAdmin ? '이번 달 팀 참석률' : '이번 달 내 참석률'} {matchesLoaded && !showError ? `${monthRate}%` : '–'}</Text>
              </View>
              <View style={{ gap: M.s }}>
                <View style={[styles.row, { alignItems: 'baseline' }]}>
                  <Text style={[styles.big, !G && { color: colors.green }]}>{attend}</Text>
                  <Text style={styles.body}>/ {capacity}명 참석</Text>
                </View>
                <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(1, attend / Math.max(1, capacity)) * 100}%` }]} /></View>
                <Text style={styles.cap}>미투표 {pending} · 불참 {nextCap?.absentCount ?? 0} · 대기 {nextCap?.waitlist.length ?? 0}</Text>
              </View>
              {isAdmin && (
                <View style={styles.row}>
                  <Pressable style={[styles.btn, styles.plain]} onPress={() => setRosterOpen(true)} accessibilityRole="button" accessibilityLabel="참석 명단">
                    <Ionicons name="people-outline" size={20} color={colors.textStrong} />
                    <Text style={styles.plainText}>참석 명단</Text>
                  </Pressable>
                  <Pressable disabled={pending === 0} style={[styles.btn, styles.plain, pending === 0 && { opacity: 0.4 }]} onPress={remindNotVoted} accessibilityRole="button">
                    <Ionicons name="notifications-outline" size={20} color={colors.textStrong} />
                    <Text style={styles.plainText}>{remindState === 'sent' ? '보냈어요' : remindState === 'failed' ? '다시 시도' : `미투표 ${pending}명 알림`}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </>
        ) : (
          <View style={styles.group}>
            <Text style={styles.h}>예정된 경기가 없어요</Text>
            <Text style={styles.cap}>{isAdmin ? '새 경기를 만들어 참석 투표를 시작해보세요' : '총무가 경기를 만들면 여기에 보여드릴게요'}</Text>
            {isAdmin && <Pressable style={[styles.btn, styles.green]} onPress={() => navigation.navigate('Attendance', { openCreate: true })}><Text style={styles.greenText}>경기 만들기</Text></Pressable>}
          </View>
        )}

        {/* 벤토: 홈 아래쪽 소식만. 테두리 없이 면 밝기로 구분 */}
        <View style={styles.group}>
          <Text style={styles.h}>팀 소식</Text>
          <View style={styles.bento}>
            {!!myShare && (
              <View style={[styles.tile, { flexBasis: '100%' }]}>
                <View style={styles.between}>
                  <Text style={styles.cap}>{myShare.markedPaid ? '입금 표시함 · 확인 대기' : '내 회비'}{current?.memo ? ` · ${current.memo}` : ''}</Text>
                  {duesSummary && <Text style={styles.cap}>미납 {duesSummary.unpaid}명</Text>}
                </View>
                <Text style={styles.big}>{myShare.amount.toLocaleString()}원</Text>
                <View style={styles.row}>
                  {!!current?.accountNo && (
                    <Pressable onPress={copyDuesAccount} style={[styles.btn, styles.plain]} accessibilityRole="button">
                      <Ionicons name={duesState === 'copied' ? 'checkmark' : 'copy-outline'} size={20} color={colors.textStrong} />
                      <Text style={styles.plainText}>{duesState === 'copied' ? '복사됐어요' : '계좌 복사'}</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={handleDuesAction} style={[styles.btn, styles.plain]} accessibilityRole="button">
                    <Text style={styles.plainText}>{duesState === 'failed' ? '다시 시도' : isAdmin ? '내 몫 입금 확인' : myShare.markedPaid ? '입금 표시 취소' : '입금했어요'}</Text>
                  </Pressable>
                </View>
              </View>
            )}
            {after && (
              <Pressable style={styles.tile} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel="이후 일정">
                <Text style={styles.cap}>이후 일정</Text>
                <Text style={styles.bodyStrong}>{new Date(after.match_date).getMonth() + 1}월 {new Date(after.match_date).getDate()}일 ({wd(new Date(after.match_date))})</Text>
                <Text style={styles.cap} numberOfLines={1}>{after.location ?? '장소 미정'}</Text>
              </Pressable>
            )}
            <Pressable style={styles.tile} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="공지 보기">
              <Text style={styles.cap}>{topNotice?.is_pinned ? '고정 공지' : '공지'}</Text>
              <Text style={styles.bodyStrong} numberOfLines={2}>{topNotice ? topNotice.title : '아직 공지가 없어요'}</Text>
            </Pressable>
            <Pressable style={styles.tile} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="투표 보기">
              <Text style={styles.cap}>{openPoll ? `투표 · ${openPoll.responses.length}명 참여` : '투표'}</Text>
              <Text style={styles.bodyStrong} numberOfLines={2}>{openPoll ? openPoll.question : '진행 중인 투표가 없어요'}</Text>
            </Pressable>
            {isAdmin && (
              <Pressable style={styles.tile} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button" accessibilityLabel="경기 만들기">
                <Ionicons name="add" size={24} color={colors.textStrong} />
                <Text style={styles.bodyStrong}>경기 만들기</Text>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>

      {!!next && (
        <RosterSheet
          visible={rosterOpen}
          onClose={() => setRosterOpen(false)}
          matchLabel={`${new Date(next.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}${next.location ? ` · ${next.location}` : ''}`}
          capacity={capacity}
          deadlineLabel={next.vote_deadline ? ddayLabel(next.vote_deadline) : undefined}
          members={rosterMembers}
          isAdmin={!!isAdmin}
        />
      )}
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  rowMeta: { color: colors.textMuted, fontSize: M.cap, fontWeight: '600' },
  content: { paddingHorizontal: M.m, paddingTop: M.m, paddingBottom: size.tabBarClearance, gap: M.l },
  group: { gap: M.m },
  row: { flexDirection: 'row', gap: M.s },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: M.s },
  // 글자 4단계: 14 · 17 · 36 · 72(매치데이 점수)
  cap: { color: colors.textMuted, fontSize: M.cap, lineHeight: 20, fontWeight: '600' },
  body: { color: colors.textBody, fontSize: M.body, lineHeight: 24, fontWeight: '600' },
  bodyStrong: { color: colors.textStrong, fontSize: M.body, lineHeight: 24, fontWeight: '700' },
  h: { color: colors.text, fontSize: M.body, lineHeight: 24, fontWeight: '800' },
  big: { color: colors.text, fontSize: M.big, lineHeight: 44, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  place: { flexDirection: 'row', alignItems: 'center', gap: M.s, minHeight: 48 },
  track: { height: 8, borderRadius: 4, backgroundColor: G ? colors.neutralFill : colors.greenTrack, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: G ? colors.textBody : colors.green },
  btn: { flex: 1, minHeight: 48, paddingHorizontal: M.m, borderRadius: M.r, flexDirection: 'row', gap: M.s, alignItems: 'center', justifyContent: 'center' },
  plain: { backgroundColor: M.control },
  plainText: { color: colors.textStrong, fontSize: M.body, fontWeight: '700' },
  green: { backgroundColor: colors.green },
  greenText: { color: colors.bgRoot, fontSize: M.body, fontWeight: '800' },
  bento: { flexDirection: 'row', flexWrap: 'wrap', gap: M.s },
  tile: { flexGrow: 1, flexBasis: '40%', minHeight: 96, padding: M.m, gap: M.s, borderRadius: M.rt, backgroundColor: M.tile },
});

// R: 카드 덩어리 (테두리 없음, 면 밝기: 바탕 bgRoot < 타일 card < 다음 경기 카드 modalRaised)
const rs = StyleSheet.create({
  glow: { position: 'absolute', top: -150, left: -85 },
  content: { paddingHorizontal: M.m, paddingTop: 0, paddingBottom: size.tabBarClearance, gap: M.s },
  hero: { height: 150, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 0 },
  main: { marginTop: -44, padding: M.m, gap: 12, borderRadius: M.card, backgroundColor: colors.modalRaised },
  capOn: { color: colors.textMuted, fontSize: M.cap, lineHeight: 20, fontWeight: '600' },
  ringNum: { color: colors.text, fontSize: M.big, lineHeight: 40, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  ringCap: { color: colors.textBody, fontSize: M.cap, lineHeight: 18, fontWeight: '700' },
  ringSmall: { color: colors.text, fontSize: M.cap, fontWeight: '800', fontVariant: ['tabular-nums'] },
  ringTiny: { color: colors.text, fontSize: M.cap, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tile: { flexGrow: 1, flexBasis: '40%', minHeight: 96, padding: M.m, gap: M.s, borderRadius: M.card, backgroundColor: colors.card },
  tileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // 움직임 시안: 타일을 줄 단위로 묶는다(배치는 그대로)
  line: { flexBasis: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: M.s },
  pinState: { minHeight: 48, minWidth: 96, paddingHorizontal: M.m, borderRadius: M.r, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neutralFill },
});

// L: 출시 수준 시안. 글자 3단계(40·17·14), 버튼 한 규격(높이 56·모서리 12), 간격 8·16·32
const ls = StyleSheet.create({
  content: { paddingHorizontal: T.m, paddingTop: T.m, paddingBottom: size.tabBarClearance, gap: T.l },
  title: { color: colors.text, fontSize: T.title, lineHeight: T.titleLh, fontWeight: '800', letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  body: { color: colors.textBody, fontSize: T.body, lineHeight: T.bodyLh, fontWeight: '600' },
  bodyStrong: { color: colors.textStrong, fontSize: T.body, lineHeight: T.bodyLh, fontWeight: '700' },
  cap: { color: colors.textMuted, fontSize: T.cap, lineHeight: T.capLh, fontWeight: '600' },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: T.s },
  place: { flexDirection: 'row', alignItems: 'center', gap: T.s, minHeight: 48 },
  rule: { height: 1, backgroundColor: colors.divider },
  track: { height: 4, backgroundColor: colors.neutralFill, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.textStrong },
  btn: { flex: 1, height: T.btn, minHeight: T.btn, paddingHorizontal: T.m, borderRadius: T.r, flexDirection: 'row', gap: T.s, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neutralFill },
  btnText: { color: colors.textStrong, fontSize: T.body, fontWeight: '700' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: T.s, borderTopWidth: 1, borderTopColor: colors.divider },
  pinState: { height: T.btn, minWidth: 80, paddingHorizontal: T.m, borderRadius: T.r, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neutralFill },
});
