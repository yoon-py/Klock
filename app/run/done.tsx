import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeAppBlock } from '../../modules/klock-app-block';
import { MISSIONS } from '../../src/missions';
import { readWakeWeek, wakeWeek } from '../../src/store/mission-history';
import { closeRun, getRun } from '../../src/store/run';
import { klockColor as color, klockRadius as radius, klockSpace as spacing } from '../../src/theme';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function timeParts(at: number) {
  const date = new Date(at);
  return {
    period: date.getHours() >= 12 ? '오후' : '오전',
    time: `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}`,
  };
}

function elapsedText(start: number, end: number) {
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}분 ${seconds % 60}초` : `${seconds}초`;
}

function useActiveBlock(alarmId?: string) {
  const [until, setUntil] = useState<number | null>(null);
  useEffect(() => {
    const module = NativeAppBlock;
    if (!alarmId || !module?.activeUntil) return;
    let current = true;
    const refresh = () => {
      module.activeUntil(alarmId).then((end) => {
        if (current) setUntil(end && end > Date.now() ? end : null);
      }).catch(() => { if (current) setUntil(null); });
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    const timer = setInterval(refresh, 10_000);
    return () => { current = false; sub.remove(); clearInterval(timer); };
  }, [alarmId]);
  return until;
}

export default function Done() {
  const run = getRun();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 720;
  const startedAt = run.firstMissionAt;
  const at = startedAt ?? run.finishedAt ?? Date.now();
  const { period, time } = timeParts(at);
  const result = useMemo(() => {
    try { return readWakeWeek(at); }
    catch { return wakeWeek(at, new Set()); }
  }, [at]);
  const blockEnd = useActiveBlock(run.preview ? undefined : run.alarmId);
  const block = blockEnd ? timeParts(blockEnd) : null;
  const showResult = run.missions.length > 0;
  const showStreak = showResult && !run.preview;
  const summary = run.skipped ? '미션을 건너뛰었어요' : showResult ? `미션 ${run.completed.length}개 완료` : '알람을 껐어요';

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <ScrollView bounces={false} contentContainerStyle={[styles.content, { paddingTop: compact ? 24 : 44, gap: compact ? 20 : 30 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          {run.preview ? <Text style={styles.preview}>미리보기</Text> : null}
          <View accessible accessibilityLabel={`기상 시간 ${period} ${time}`} style={styles.timeRow}>
            <Text style={[styles.period, { fontSize: compact ? 26 : 32 }]}>{period}</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.time, { fontSize: compact ? 69 : 86 }]}>{time}</Text>
          </View>
          <Text style={styles.summary}>{summary}</Text>
          {run.completed.length ? (
            <Text style={styles.detail}>{run.completed.map((type) => MISSIONS[type].name).join(' → ')}</Text>
          ) : null}
          {startedAt !== null && run.finishedAt !== null && !run.skipped ? (
            <Text style={styles.detail}>총 {elapsedText(startedAt, run.finishedAt)}</Text>
          ) : null}
        </View>
        {showStreak ? (
          <View style={styles.week}>
            <View style={styles.weekTitle}>
              <SymbolView name="flame.fill" size={18} tintColor={result.streak ? color.alarm : color.textDisabled} />
              <Text style={styles.weekTitleText}>{result.streak ? `${result.streak}일 연속` : '최근 7일'}</Text>
            </View>
            <View style={styles.days}>
              {result.recent.map(({ key, day, done }) => (
                <View key={key} accessible accessibilityLabel={`${day.getMonth() + 1}월 ${day.getDate()}일 ${done ? '달성' : '기록 없음'}`} style={styles.day}>
                  <View style={[styles.dayMark, done && styles.dayDone]}>
                    <SymbolView name={done ? 'checkmark' : 'minus'} size={14} weight="bold" tintColor={done ? '#000' : color.textDisabled} />
                  </View>
                  <Text style={[styles.dayLabel, done && { color: color.textPrimary }]}>{WEEKDAYS[day.getDay()]}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {block ? (
          <View style={styles.block}>
            <SymbolView name="lock.fill" size={14} tintColor={color.textSecondary} />
            <Text style={styles.detail}>{block.period} {block.time}까지 앱 차단</Text>
          </View>
        ) : null}
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={closeRun} style={({ pressed }) => [styles.close, pressed && { opacity: 0.8 }]}>
        <Text style={styles.closeText}>닫기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  content: { flexGrow: 1, paddingHorizontal: spacing.card, paddingBottom: 16 },
  hero: { alignItems: 'center', gap: 8 },
  preview: { color: color.textSecondary, fontSize: 14, fontWeight: '600' },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8, marginBottom: 7, maxWidth: '100%' },
  time: { color: color.textPrimary, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -3, flexShrink: 1 },
  period: { color: color.textSecondary, fontWeight: '600' },
  summary: { color: color.textPrimary, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  detail: { color: color.textSecondary, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  week: { paddingVertical: 20, paddingHorizontal: 11, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: color.cardBorder, backgroundColor: color.card, gap: 17 },
  weekTitle: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  weekTitleText: { color: color.textPrimary, fontSize: 19, fontWeight: '700' },
  days: { flexDirection: 'row' },
  day: { flex: 1, alignItems: 'center', gap: 7 },
  dayMark: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.cardPressed, alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: color.alarm },
  dayLabel: { color: color.textSecondary, fontSize: 12 },
  block: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.card, borderRadius: 22, paddingHorizontal: 13, paddingVertical: 8 },
  close: { height: 56, marginTop: 10, marginHorizontal: spacing.card, borderRadius: 28, backgroundColor: color.alarm, justifyContent: 'center', alignItems: 'center' },
  closeText: { color: '#000', fontSize: 19, fontWeight: '700' },
});
