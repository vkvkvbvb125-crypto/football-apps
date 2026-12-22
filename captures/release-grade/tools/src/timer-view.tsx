  // 계산은 위(현재 앱)에서 그대로, 그리는 자리만 부모가 정한다: 시계는 상단 헤더, 조작은 하단 고정줄
  return render({
    state: remainingSeconds === 0 ? `${quarter}쿼터 종료` : isFresh && !isRunning ? `${quarter}쿼터 시작 전` : `${quarter}쿼터 ${stateLabel}`,
    clock: formatTime(remainingSeconds),
    progress,
    caption: `쿼터 ${quarterMinutes}분 · ${totalQuarters}쿼터 중 ${quarter}번째`,
    controls: (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable style={styles.ghost} onPress={handleReset}>
          <Ionicons name="refresh-outline" size={16} color={colors.textMuted} />
          <Text style={styles.ghostText}>초기화</Text>
        </Pressable>
        <Pressable style={[styles.main, isRunning && { backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.goldLine }]} onPress={handleStartPause}>
          <Ionicons name={isRunning ? 'pause' : 'play'} size={18} color={isRunning ? colors.gold : colors.bgRoot} />
          <Text style={[styles.mainText, isRunning && { color: colors.gold }]}>{isRunning ? '일시정지' : isFresh ? '시작' : '계속'}</Text>
        </Pressable>
        <Pressable style={styles.ghost} onPress={handleAddMinute}>
          <Ionicons name="add" size={16} color={colors.textMuted} />
          <Text style={styles.ghostText}>1분</Text>
        </Pressable>
      </View>
    ),
    length: (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TextInput
          style={[styles.input, isRunning && { color: colors.textDim, borderColor: 'transparent' }]}
          value={String(quarterMinutes)}
          onChangeText={(text) => handleMinutesChange(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          editable={!isRunning}
          maxLength={3}
          accessibilityLabel="쿼터 길이(분)"
        />
        <Text style={styles.ghostText}>분</Text>
      </View>
    ),
  });
}

export interface TimerSlots { state: string; clock: string; progress: number; caption: string; controls: React.ReactNode; length: React.ReactNode }

const styles = StyleSheet.create({
  main: { flex: 1, height: 50, borderRadius: 16, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenTimer },
  mainText: { color: colors.bgRoot, fontSize: 16, fontWeight: '800' },
  ghost: { width: 88, height: 50, borderRadius: 16, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  ghostText: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  input: { width: 48, height: 44, padding: 0, textAlign: 'center', color: colors.green, fontSize: 17, fontWeight: '800', borderRadius: 12, borderWidth: 1, borderColor: colors.greenDeep, fontVariant: ['tabular-nums'] },
});
