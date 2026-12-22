  // L 출시 수준 시안: 글자가 주인공. 첫 화면은 ① 일시·장소 ② 참석 응답 ③ 참석 인원 세 가지만 크게.
  // 카드·테두리·그림자·글로우 없음. 구분은 여백(32)과 얇은 선(divider). 행성은 상단 로고 자리에 작게만.
  if (L) {
    // 1. 누르면 바로 반영: 누른 순간 내 표를 화면에 먼저 그린다(ov). 서버 응답 뒤 ov 를 지우면 스토어 값으로 돌아간다
    const [ov, setOv] = useState<AttendanceStatus | null>(null);
    const [stuck, setStuck] = useState(false);
    const [voteBottom, setVoteBottom] = useState(9999);
    const me = activeTeam?.membershipId;
    const oVotes = next && ov ? [...next.votes.filter((v) => v.team_member_id !== me), { id: 'ov', match_id: next.id, team_member_id: me!, status: ov, updated_at: new Date().toISOString() }] : next?.votes ?? [];
    const oCap = next ? resolveCapacity(oVotes as any, capacity, members.length, me) : null;
    const oAttend = oCap?.attendCount ?? 0;
    const oMine = ov ?? myVote;
    const oPeople = (oCap?.confirmed ?? []).map((id) => ({ id, name: members.find((m) => m.id === id)?.displayName ?? '멤버' }));
    const onVote = async (status: AttendanceStatus) => {
      if (!next) return;
      setOv(status);
      await voteWithToast(next.id, status);
      setOv(null);
    };
    const saving = !!ov && ov !== myVote;
    const rows: { key: string; label: string; value: string; sub?: string; go: () => void }[] = [];
    if (myShare) rows.push({ key: 'dues', label: myShare.markedPaid ? '회비 · 확인 대기' : '내 회비', value: `${myShare.amount.toLocaleString()}원`, sub: duesSummary ? `입금 ${duesSummary.paid}/${current?.shares.length ?? 0}명` : undefined, go: () => navigation.navigate('Settlement') });
    rows.push({ key: 'rate', label: isAdmin ? '이번 달 팀 참석률' : '이번 달 내 참석률', value: matchesLoaded && !showError ? `${monthRate}%` : '–', go: () => navigation.navigate('Attendance') });
    if (after) rows.push({ key: 'after', label: '이후 일정', value: `${new Date(after.match_date).getMonth() + 1}월 ${new Date(after.match_date).getDate()}일 (${wd(new Date(after.match_date))})`, sub: after.location ?? '장소 미정', go: () => navigation.navigate('Attendance') });
    rows.push({ key: 'notice', label: topNotice?.is_pinned ? '고정 공지' : '공지', value: topNotice ? topNotice.title : '아직 공지가 없어요', go: () => navigation.navigate('Team') });
    rows.push({ key: 'poll', label: openPoll ? `투표 · ${openPoll.responses.length}명 참여` : '투표', value: openPoll ? openPoll.question : '진행 중인 투표가 없어요', go: () => navigation.navigate('Team') });
    return (
      <ScreenGradient>
        <TabHeader title="홈" />
        <View style={{ flex: 1 }}>
          <ScrollView scrollEventThrottle={16} onScroll={MO ? (e) => setStuck(e.nativeEvent.contentOffset.y > voteBottom - 72) : undefined} contentContainerStyle={ls.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textMuted} colors={[colors.textMuted]} />}>
            {showLoading ? <SkeletonCards count={2} tall /> : next && d ? (
              <>
                {/* ① 일시·장소 */}
                <Rise i={0} style={{ gap: T.s }}>
                  <Text style={ls.cap}>다음 경기 · {ddayLabel(next.match_date)} · {matchTypeChip(next).label}{nextWeather ? ` · ${nextWeather}` : ''}</Text>
                  <View>
                    <Text style={ls.title}>{d.getMonth() + 1}월 {d.getDate()}일 ({wd(d)})</Text>
                    <Text style={ls.title}>{hm(d)}</Text>
                  </View>
                  <Pressable style={ls.place} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel={`장소 ${next.location ?? '미정'} · 일정 자세히`}>
                    <Text style={[ls.body, { flex: 1 }]} numberOfLines={1}>{next.location ?? '장소 미정'}</Text>
                    <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                  </Pressable>
                </Rise>

                {/* ② 참석 응답 */}
                <Rise i={1} style={{ gap: T.s }} onLayout={(e) => { const { y, height } = e.nativeEvent.layout; setVoteBottom(y + height); }}>
                  <MeetVote myVote={oMine} attendLabel={oCap ? attendButtonLabel(oCap, oMine) : '참석'} onVote={onVote} />
                  <Text style={ls.cap}>{saving ? '내 응답 · 저장 중' : oMine ? `내 응답 · ${voteHint}` : `투표 마감 ${next.vote_deadline ? ddayLabel(next.vote_deadline) : '전'} · 경기 전까지 바꿀 수 있어요`}</Text>
                </Rise>

                {/* ③ 참석 인원: 숫자 + 게이지 + 얼굴 줄 (실제 참석 확정자) */}
                <Rise i={2} style={{ gap: T.m }}>
                  <View style={ls.rule} />
                  <View style={ls.between}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: T.s }}>
                      <Text style={ls.title}>{oAttend}</Text>
                      <Text style={ls.body}>/ {capacity}명 참석</Text>
                    </View>
                    <Text style={ls.cap}>미투표 {oCap?.pendingCount ?? 0} · 불참 {oCap?.absentCount ?? 0}{oCap?.waitlist.length ? ` · 대기 ${oCap.waitlist.length}` : ''}</Text>
                  </View>
                  <View style={ls.track}><View style={[ls.fill, { width: `${Math.min(1, oAttend / total) * 100}%` }]} /></View>
                  <FaceStack people={oPeople} max={7} size={32} ring={colors.bgRoot} />
                  {isAdmin && (
                    <View style={{ flexDirection: 'row', gap: T.s }}>
                      <Pressable style={ls.btn} onPress={() => setRosterOpen(true)} accessibilityRole="button" accessibilityLabel="참석 명단">
                        <Text style={ls.btnText}>참석 명단</Text>
                      </Pressable>
                      <Pressable disabled={pending === 0} style={[ls.btn, pending === 0 && { opacity: 0.4 }]} onPress={remindNotVoted} accessibilityRole="button">
                        <Text style={ls.btnText}>{remindState === 'sent' ? '보냈어요' : remindState === 'failed' ? '다시 시도' : `미투표 ${pending}명 알림`}</Text>
                      </Pressable>
                    </View>
                  )}
                </Rise>
              </>
            ) : (
              <View style={{ gap: T.m }}>
                <Text style={ls.title}>{showError ? '일정을 불러오지 못했어요' : '예정된 경기가 없어요'}</Text>
                {isAdmin && <Pressable style={[ls.btn, { flex: 0, backgroundColor: colors.green }]} onPress={() => showError ? loadMatches() : navigation.navigate('Attendance', { openCreate: true })}><Text style={[ls.btnText, { color: colors.bgRoot }]}>{showError ? '다시 시도' : '경기 만들기'}</Text></Pressable>}
              </View>
            )}

            {/* 나머지는 아래로: 회비·참석률·일정·공지·투표를 한 줄씩. 카드 대신 얇은 선 */}
            <Rise i={3}>
              <Text style={[ls.cap, { paddingBottom: T.s }]}>팀 소식</Text>
              {rows.map((r) => (
                <Pressable key={r.key} onPress={r.go} accessibilityRole="button" accessibilityLabel={`${r.label} ${r.value}`} style={ls.row}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={ls.cap}>{r.label}</Text>
                    <Text style={ls.bodyStrong} numberOfLines={1}>{r.value}</Text>
                  </View>
                  {!!r.sub && <Text style={[ls.cap, { maxWidth: 140, textAlign: 'right' }]} numberOfLines={1}>{r.sub}</Text>}
                  <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                </Pressable>
              ))}
              {isAdmin && (
                <Pressable style={[ls.btn, { flex: 0, marginTop: T.m }]} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button" accessibilityLabel="경기 만들기">
                  <Ionicons name="add" size={22} color={colors.textStrong} />
                  <Text style={ls.btnText}>경기 만들기</Text>
                </Pressable>
              )}
            </Rise>
          </ScrollView>
          {/* 3. 상단 고정: 응답 줄이 위로 지나가면 일시·내 응답 한 줄이 남는다 */}
          {MO && next && d && (
            <Pin show={stuck} label="다음 경기 요약">
              <View style={{ flex: 1 }}>
                <Text style={ls.cap}>다음 경기 · {ddayLabel(next.match_date)}</Text>
                <Text style={ls.bodyStrong} numberOfLines={1}>{d.getMonth() + 1}월 {d.getDate()}일 ({wd(d)}) {hm(d)}</Text>
              </View>
              {oMine ? (
                <View style={[ls.pinState, oMine === 'attend' && { backgroundColor: colors.green }]}>
                  <Text style={[ls.btnText, oMine === 'attend' && { color: colors.bgRoot }]}>{oMine === 'attend' ? '참석' : oMine === 'absent' ? '불참' : '미정'}</Text>
                </View>
              ) : (
                <Pressable onPress={() => onVote('attend')} accessibilityRole="button" accessibilityLabel="참석으로 응답" style={[ls.pinState, { backgroundColor: colors.green }]}>
                  <Text style={[ls.btnText, { color: colors.bgRoot }]}>참석</Text>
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

