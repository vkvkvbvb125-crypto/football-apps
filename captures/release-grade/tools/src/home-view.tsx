  const d = next ? new Date(next.match_date) : null;
  const wd = (x: Date) => x.toLocaleDateString('ko-KR', { weekday: 'short' }).replace('요일', '');

  return (
    <ScreenGradient>
      <TabHeader title="홈" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        {showLoading ? (
          <SkeletonCards count={2} tall />
        ) : showError ? (
          <View style={styles.section}>
            <Text style={styles.h2}>일정을 불러오지 못했어요</Text>
            <Text style={styles.meta}>네트워크 상태를 확인한 뒤 다시 시도해주세요</Text>
            <Pressable style={[styles.btn, styles.green]} onPress={() => loadMatches()}><Text style={styles.greenText}>다시 시도</Text></Pressable>
          </View>
        ) : next && d ? (
          <>
            {/* 경기 한 장: 왼쪽은 언제·어디서, 오른쪽은 남은 날·인원, 아래는 내 응답 */}
            <LinearGradient colors={gradients.hero} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
              <Pressable style={styles.heroTop} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel="다음 경기 일정 자세히 보기">
                <View style={styles.heroInfo}>
                  <Text style={styles.meta}>다음 경기</Text>
                  <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                    <View style={styles.date}>
                      <Text style={styles.month}>{d.getMonth() + 1}월</Text>
                      <Text style={styles.heroDay}>{d.getDate()}</Text>
                      <Text style={styles.week}>{wd(d)}요일</Text>
                    </View>
                    <View style={{ flex: 1, gap: 5 }}>
                      <Text style={styles.heroTime}>{d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</Text>
                      <Text style={styles.place}>{next.location ?? '장소 미정'}</Text>
                      <Text style={styles.meta}><Text style={{ color: tones[matchTypeChip(next).tone].fg }}>{matchTypeChip(next).label}</Text>{nextWeather ? `  ${nextWeather}` : ''}</Text>
                    </View>
                  </View>
                </View>
                <View style={styles.heroStub}>
                  <View style={styles.dday}><Text style={styles.ddayText}>{ddayLabel(next.match_date)}</Text></View>
                  <PlanetStill size={64} glow />
                </View>
              </Pressable>
              <View style={styles.heroVote}>
                <View style={styles.between}>
                  <Text style={[styles.hint, { color: voteHintColor }]}>{voteHint}</Text>
                  {!!next.vote_deadline && <Text style={styles.meta}>투표 마감 {ddayLabel(next.vote_deadline)}</Text>}
                </View>
                <SplitVote myVote={myVote} attendLabel={nextCap ? attendButtonLabel(nextCap, myVote) : '참석'} waiting={myWait > 0} onVote={(status) => voteWithToast(next.id, status)} />
              </View>
            </LinearGradient>

            <View style={styles.section}>
              <View style={styles.between}>
                <Text style={styles.h2}>참석 현황</Text>
                <Text style={styles.meta}>{isAdmin ? '이번 달 팀 참석률' : '이번 달 내 참석률'} {matchesLoaded && !showError ? `${monthRate}%` : '–'}</Text>
              </View>
              <AttendSummary
                count={attend} capacity={capacity} unit="참석" numColor={colors.green}
                rest={[['미투표', pending], ['불참', nextCap?.absentCount ?? 0], ['대기', nextCap?.waitlist.length ?? 0]]}
                right={attendees.length > 0 ? <Faces people={attendees} /> : null}
              />
              {isAdmin && (
                <View style={styles.row}>
                  <Pressable style={[styles.btn, styles.plain]} onPress={() => setRosterOpen(true)} accessibilityRole="button" accessibilityLabel="참석 명단">
                    <Ionicons name="people-outline" size={18} color={colors.textStrong} />
                    <Text style={styles.plainText}>참석 명단</Text>
                  </Pressable>
                  <Pressable disabled={pending === 0} style={[styles.btn, styles.green, { flex: 1.35 }, pending === 0 && { opacity: 0.4 }]} onPress={remindNotVoted}>
                    <Text style={styles.greenText}>{remindState === 'sent' ? '알림을 보냈어요' : remindState === 'failed' ? '전송 실패 · 다시 시도' : '독촉 알림 보내기'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </>
        ) : (
          <View style={styles.section}>
            <Text style={styles.h2}>예정된 경기가 없어요</Text>
            <Text style={styles.meta}>{isAdmin ? '새 경기를 만들어 참석 투표를 시작해보세요' : '총무가 경기를 만들면 여기에 보여드릴게요'}</Text>
            {isAdmin && <Pressable style={[styles.btn, styles.green]} onPress={() => navigation.navigate('Attendance', { openCreate: true })}><Text style={styles.greenText}>경기 만들기</Text></Pressable>}
          </View>
        )}

        {/* 회비: 내 몫과 팀 현황을 한 장에 */}
        {!!myShare && (
          <View style={styles.dues}>
            <View style={styles.between}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.duesTitle}>{myShare.markedPaid ? '입금 표시함 · 총무 확인 대기' : '내 회비'}{current?.memo ? ` · ${current.memo}` : ''}</Text>
                {!!current?.accountNo && <Text style={[styles.meta, { color: colors.textMuted }]}>{current.bankName} {current.accountNo}</Text>}
              </View>
              <Text style={styles.amount}>{myShare.amount.toLocaleString()}<Text style={styles.won}>원</Text></Text>
            </View>
            {duesSummary && (
              <Pressable style={styles.counts} onPress={() => navigation.navigate('Settlement')} accessibilityRole="button" accessibilityLabel="정산 보기">
                {([['입금', duesSummary.paid, 'paid'], ['미납', duesSummary.unpaid, 'unpaid'], ['확인 대기', duesSummary.marked, 'marked']] as const).map(([k, n, tone], i) => (
                  <View key={k} style={[styles.countCell, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.divider }]}>
                    <Text style={[styles.countNum, { color: tones[statusTone[tone]].fg }]}>{n}</Text>
                    <Text style={[styles.small, { color: colors.textMuted }]}>{k}</Text>
                  </View>
                ))}
              </Pressable>
            )}
            <View style={styles.row}>
              {!!current?.accountNo && (
                <Pressable onPress={copyDuesAccount} style={[styles.btn, styles.plain]}>
                  <Ionicons name={duesState === 'copied' ? 'checkmark' : 'copy-outline'} size={16} color={colors.textStrong} />
                  <Text style={styles.plainText}>{duesState === 'copied' ? '복사됐어요' : '계좌 복사'}</Text>
                </Pressable>
              )}
              <Pressable onPress={handleDuesAction} style={[styles.btn, { flex: 1.35 }, myShare.markedPaid && !isAdmin ? styles.plain : styles.green]}>
                <Text style={myShare.markedPaid && !isAdmin ? styles.plainText : styles.greenText}>
                  {duesState === 'failed' ? '실패 · 다시 시도' : isAdmin ? '내 몫 입금 확인' : myShare.markedPaid ? '입금 표시 취소' : '입금했어요'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* 이후 일정: 맨 위 카드와 같은 뼈대를 작게 반복 */}
        {(later.length > 0 || isAdmin) && (
          <View style={styles.section}>
            <View style={styles.between}>
              <Pressable onPress={() => navigation.navigate('Attendance')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button">
                <Text style={styles.h2}>이후 일정</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>전체보기 ›</Text>
              </Pressable>
              {isAdmin && (
                <Pressable style={styles.add} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button" accessibilityLabel="경기 만들기">
                  <Ionicons name="add" size={18} color={colors.textStrong} />
                  <Text style={styles.plainText}>경기 만들기</Text>
                </Pressable>
              )}
            </View>
            {later.map((m) => {
              const at = new Date(m.match_date);
              const c = m.capacity ?? sportOf(activeTeam.team).capacity;
              const a = resolveCapacity(m.votes, c, members.length, activeTeam.membershipId).attendCount;
              const badge = resolveBadge({ confirmed: a, capacity: c, voteDeadline: m.vote_deadline, status: m.status });
              return (
                <Pressable key={m.id} style={styles.match} onPress={() => navigation.navigate('Attendance')}>
                  <View style={styles.matchInfo}>
                    <View style={styles.date}>
                      <Text style={styles.month}>{at.getMonth() + 1}월</Text>
                      <Text style={styles.day}>{at.getDate()}</Text>
                      <Text style={styles.week}>{wd(at)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.matchTime}>{at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</Text>
                      <Text style={styles.meta} numberOfLines={1}>{m.location ?? '장소 미정'}</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Text style={[styles.small, { color: tones[matchTypeChip(m).tone].fg }]}>{matchTypeChip(m).label}</Text>
                        <MatchWeatherText match={m} />
                      </View>
                    </View>
                  </View>
                  <View style={styles.stub}>
                    <Text style={styles.stubSmall}>{a}<Text style={styles.stubCap}>/{c}</Text></Text>
                    <Text style={[styles.small, { color: BADGE_TONE[badge].fg }]}>{badge}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.h2}>팀 소식</Text>
          <View>
            <Pressable style={styles.news} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="공지 보기">
              <Ionicons name="megaphone-outline" size={20} color={tones.blue.fg} />
              <View style={styles.newsBody}>
                <Text style={styles.small}>{topNotice?.is_pinned ? '고정 공지' : '공지'}</Text>
                <Text style={styles.newsTitle} numberOfLines={2}>{topNotice ? topNotice.title : '아직 공지가 없어요'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
            </Pressable>
            <Rule />
            <Pressable style={styles.news} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="투표 보기">
              <Ionicons name="stats-chart-outline" size={20} color={tones.amber.fg} />
              <View style={styles.newsBody}>
                <Text style={styles.small}>{openPoll ? `투표 진행 중 · ${openPoll.responses.length}명 참여` : '투표'}</Text>
                <Text style={styles.newsTitle} numberOfLines={2}>{openPoll ? openPoll.question : '진행 중인 투표가 없어요'}</Text>
              </View>
              {openPoll && !myPollAnswered ? <Text style={styles.join}>참여하기</Text> : <Ionicons name="chevron-forward" size={16} color={colors.textDim} />}
            </Pressable>
            {!myShare && (
              <>
                <Rule />
                <Pressable style={styles.news} onPress={() => navigation.navigate('Settlement')} accessibilityRole="button" accessibilityLabel="정산 보기">
                  <Ionicons name="wallet-outline" size={20} color={tones.green.fg} />
                  <View style={styles.newsBody}>
                    <Text style={styles.small}>{current ? `정산 진행 중 · 1인당 ${current.perPerson.toLocaleString()}원` : '정산'}</Text>
                    <Text style={styles.newsTitle}>{duesSummary ? `입금 ${duesSummary.paid} · 미납 ${duesSummary.unpaid} · 확인 대기 ${duesSummary.marked}` : '진행 중인 정산이 없어요'}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
                </Pressable>
              </>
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
  content: { paddingHorizontal: PAGE, paddingTop: 4, paddingBottom: size.tabBarClearance, gap: 28 },
  section: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h2: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  meta: { color: colors.textBody, fontSize: 13.5, lineHeight: 18, fontWeight: '600' },
  rowMeta: { color: colors.textBody, fontSize: 12.5, fontWeight: '600' },
  small: { color: colors.textDim, fontSize: 12.5, fontWeight: '600' },

  hero: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.heroBorder, overflow: 'hidden' },
  heroTop: { flexDirection: 'row' },
  heroInfo: { flex: 1, padding: 16, gap: 10 },
  heroStub: { width: 92, borderLeftWidth: 1, borderLeftColor: colors.greenLine, alignItems: 'center', justifyContent: 'center', gap: 14 },
  heroVote: { borderTopWidth: 1, borderTopColor: colors.greenLine, padding: 16, gap: 12 },
  date: { width: 52, alignItems: 'center' },
  month: { color: colors.green, fontSize: 13, lineHeight: 17, fontWeight: '800' },
  heroDay: { color: colors.text, fontSize: 44, lineHeight: 48, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  day: { color: colors.text, fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  week: { color: colors.textBody, fontSize: 13, lineHeight: 17, fontWeight: '700' },
  heroTime: { color: colors.text, fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.9, fontVariant: ['tabular-nums'] },
  place: { color: colors.textBody, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  dday: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.green },
  ddayText: { color: colors.bgRoot, fontSize: 13, fontWeight: '800' },
  stubSmall: { color: colors.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stubCap: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  hint: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },

  btn: { flex: 1, minHeight: 48, borderRadius: radius.button, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  plain: { backgroundColor: colors.fillMuted, borderWidth: 1, borderColor: colors.borderControl },
  plainText: { color: colors.textStrong, fontSize: 14.5, fontWeight: '800' },
  green: { backgroundColor: colors.green },
  greenText: { color: colors.bgRoot, fontSize: 14.5, fontWeight: '800' },
  add: { minHeight: 44, paddingLeft: 10, paddingRight: 14, borderRadius: radius.button, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillMuted, borderWidth: 1, borderColor: colors.borderControl },

  dues: { padding: 16, gap: 14, ...glass, borderColor: colors.goldLine },
  duesTitle: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  amount: { color: colors.text, fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  won: { color: colors.textMuted, fontSize: 14, fontWeight: '700', letterSpacing: 0 },
  counts: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 14 },
  countCell: { flex: 1, alignItems: 'center', gap: 2 },
  countNum: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },

  match: { flexDirection: 'row', ...glass },
  matchInfo: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 16, alignItems: 'center', padding: 16 },
  matchTime: { color: colors.textStrong, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stub: { width: 92, borderLeftWidth: 1, borderLeftColor: colors.divider, alignItems: 'center', justifyContent: 'center', gap: 4 },

  news: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 10 },
  newsBody: { flex: 1, minWidth: 0, gap: 3 },
  newsTitle: { color: colors.textStrong, fontSize: 15.5, fontWeight: '700', letterSpacing: -0.3 },
  join: { color: colors.green, fontSize: 14, fontWeight: '800' },
});
