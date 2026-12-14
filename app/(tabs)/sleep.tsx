import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandGradient, PageHeader } from '../../src/components/klock';
import { isValidScheduleBlockOverride } from '../../src/app-block';
import { missionSummary } from '../../src/missions';
import { soundLine } from '../../src/scenes';
import { wakeSoundName } from '../../src/sounds';
import { useSetting } from '../../src/store';
import { startPlanDraft } from '../../src/store/draft';
import { nextWake, nextWakeChange, useNight, wakeMin } from '../../src/store/night';
import { durKo, fmtKo, toMin } from '../../src/time';
import { klockColor, klockSpace } from '../../src/theme';

export default function SleepTab() {
  const [schedule] = useSetting('schedule');
  const [, setWakeOnce] = useSetting('wakeOnce');
  const [seen] = useSetting('seen');
  const [sleepSound] = useSetting('sleepSound');
  const night = useNight();
  const { bottom } = useSafeAreaInsets();
  const [now, setNow] = useState(new Date());
  const [pickerVersion, resetPicker] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const next = nextWake(now);
  const wake = wakeMin(next);
  const left = Math.round((next.getTime() - now.getTime()) / 60_000);
  const openPlan = () => { startPlanDraft(); router.push('/plan'); };
  const openBlock = () => {
    startPlanDraft();
    router.push({ pathname: '/app-block', params: { from: 'sleep' } });
  };
  const changeWake = (minutes: number) => {
    const change = nextWakeChange(minutes);
    if (!isValidScheduleBlockOverride(schedule, change)) {
      resetPicker((version) => version + 1);
      Alert.alert('앱 차단 시간을 확인해 주세요', '이번 기상 시간에 맞춰 앱 잠금의 시작 또는 종료 시간을 조정해 주세요.');
      return;
    }
    setWakeOnce(change);
    setNow(new Date());
  };
  const start = () => {
    if (night.active) return router.push(night.phase === 'sound' ? '/night/sound' : '/night/session');
    router.push(seen.phoneTip ? '/night/sound?start=1' : '/night/tip');
  };

  return (
    <LinearGradient colors={['#17183A', '#0D0E1D', '#09090F']} locations={[0, 0.34, 1]} style={st.screen}>
      <StatusBar style="light" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          st.page,
          Platform.OS === 'ios' && { paddingBottom: Math.max(bottom, 72) + 36 },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={st.header}>
          <PageHeader title="수면" icon={
            <SymbolView name={{ ios: 'bed.double.fill', android: 'bed', web: 'bed' }} size={37} tintColor={klockColor.sleep} />
          } />
          {schedule.enabled && <Text style={st.sub}>{durKo(left)} 동안 잘 수 있어요.</Text>}
        </View>
        {schedule.enabled ? (
          <>
            <View style={st.wheel}>
              {Platform.OS === 'web' ? (
                <Text style={st.webTime}>{fmtKo(wake)}</Text>
              ) : (
                <DateTimePicker
                  key={pickerVersion}
                  accessibilityLabel="이번 기상 시간"
                  value={new Date(2000, 0, 1, Math.floor(wake / 60), wake % 60)}
                  mode="time"
                  display="spinner"
                  themeVariant="dark"
                  locale="ko-KR"
                  minuteInterval={5}
                  style={st.picker}
                  onChange={(_, date) => date && changeWake(wakeMin(date))}
                />
              )}
            </View>
            <View style={st.facts}>
              <Fact label="미션" value={missionSummary(schedule.missions)} onPress={openPlan} />
              <Fact label="앱 잠금" value={schedule.appBlock ? `${fmtKo(toMin(schedule.appBlock.start))}부터` : '끔'} onPress={Platform.OS === 'ios' ? openBlock : openPlan} />
              <Fact label="수면 사운드" value={soundLine(sleepSound.scenes)} onPress={() => router.push({ pathname: '/sound-library', params: { mode: 'sleep', from: 'sleep' } })} />
              <Fact label="기상 사운드" value={wakeSoundName(schedule.wakeSound)} onPress={() => router.push({ pathname: '/sound-library', params: { mode: 'alarm', from: 'sleep' } })} />
            </View>
          </>
        ) : (
          <View style={st.empty}>
            <Text style={st.emptyTitle}>알람 없음</Text>
            <Pressable accessibilityRole="button" onPress={openPlan} style={st.setBtn}>
              <Text style={st.setText}>수면 | 기상 정하기</Text>
            </Pressable>
          </View>
        )}

        <Pressable accessibilityRole="button" onPress={start} style={({ pressed }) => [st.start, pressed && { opacity: 0.85 }]}>
          <BrandGradient />
          {Platform.OS === 'web' ? <Text aria-hidden style={st.startText}>▶</Text> : <SymbolView name="play.fill" size={16} tintColor="#000" />}
          <Text style={st.startText}>수면 시작하기</Text>
        </Pressable>
      </ScrollView>
    </LinearGradient>
  );
}

function Fact({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <View style={st.fact}>
      <Text style={st.factKey}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={onPress} style={({ pressed }) => [st.factBox, pressed && { opacity: 0.6 }]}>
        <Text style={st.factValue} numberOfLines={1}>{value}</Text>
        {Platform.OS === 'web' ? <Text aria-hidden style={st.factKey}>›</Text> : <SymbolView name="chevron.right" size={11} tintColor={klockColor.textDisabled} weight="semibold" />}
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1 },
  page: {
    width: '100%', maxWidth: 720, alignSelf: 'center', flexGrow: 1,
    paddingHorizontal: 24, paddingTop: Platform.OS === 'ios' ? 12 : 18,
    paddingBottom: Platform.OS === 'web' ? klockSpace.webTabHeight + klockSpace.webTabBottom + 16 : 16,
  },
  header: { gap: 5 },
  sub: { fontSize: 17, color: klockColor.textSecondary },
  wheel: { flexGrow: 1, justifyContent: 'center', marginVertical: 4 },
  picker: { height: 162 },
  webTime: { fontSize: 42, color: klockColor.textPrimary, textAlign: 'center', paddingVertical: 32 },
  facts: { gap: 4 },
  fact: { flexDirection: 'row', alignItems: 'center', minHeight: 42 },
  factKey: { width: 95, fontSize: 15, color: klockColor.textSecondary },
  factValue: { flexShrink: 1, fontSize: 15, color: klockColor.textPrimary },
  factBox: {
    minHeight: 40, flexShrink: 1, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)', flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  empty: { flexGrow: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 18 },
  emptyTitle: { fontSize: 42, fontWeight: '300', color: klockColor.textDisabled },
  setBtn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', justifyContent: 'center' },
  setText: { fontSize: 17, fontWeight: '600', color: klockColor.sleep },
  start: {
    marginTop: 12, minHeight: 56, borderRadius: 28, overflow: 'hidden',
    backgroundColor: klockColor.alarm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  startText: { fontSize: 18, fontWeight: '700', color: '#000' },
});
