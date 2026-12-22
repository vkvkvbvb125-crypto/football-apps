  // 계산은 위(현재 앱) 그대로. 시계는 상단에서 보고, 시작·일시정지·1분은 하단 엄지 영역, 초기화는 위로 떼어 둔다
  return render({
    state: remainingSeconds === 0 ? `${quarter}쿼터 종료` : isFresh && !isRunning ? `${quarter}쿼터 시작 전` : `${quarter}쿼터 ${stateLabel}`,
    clock: formatTime(remainingSeconds),
    progress,
    caption: `쿼터 ${quarterMinutes}분 · ${totalQuarters}쿼터 중 ${quarter}번째`,
    controls: (
      <>
        <Pressable style={[styles.btn, { flex: 1 }]} onPress={handleStartPause} accessibilityRole="button">
          <Ionicons name={isRunning ? 'pause' : 'play'} size={20} color={colors.textStrong} />
          <Text style={styles.text}>{isRunning ? '일시정지' : isFresh ? '시작' : '계속'}</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={handleAddMinute} accessibilityRole="button" accessibilityLabel="1분 추가">
          <Ionicons name="add" size={20} color={colors.textStrong} />
          <Text style={styles.text}>1분</Text>
        </Pressable>
      </>
    ),
    reset: (
      <Pressable style={styles.btn} onPress={handleReset} accessibilityRole="button">
        <Ionicons name="refresh-outline" size={20} color={colors.textStrong} />
        <Text style={styles.text}>초기화</Text>
      </Pressable>
    ),
    length: (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          style={[styles.input, isRunning && { color: colors.textMuted }]}
          value={String(quarterMinutes)}
          onChangeText={(text) => handleMinutesChange(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          editable={!isRunning}
          maxLength={3}
          accessibilityLabel="쿼터 길이(분)"
        />
        <Text style={styles.text}>분</Text>
      </View>
    ),
  });
}

export interface TimerSlots { state: string; clock: string; progress: number; caption: string; controls: React.ReactNode; reset: React.ReactNode; length: React.ReactNode }

const styles = StyleSheet.create({
  btn: { minHeight: L ? 56 : 48, paddingHorizontal: 16, borderRadius: L ? 12 : M.r, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neutralFill },
  text: { color: colors.textStrong, fontSize: 17, fontWeight: '700' },
  input: { width: 56, height: 48, padding: 0, textAlign: 'center', color: colors.text, fontSize: 17, fontWeight: '800', borderRadius: L ? 12 : M.r, backgroundColor: colors.neutralFill, fontVariant: ['tabular-nums'] },
});
