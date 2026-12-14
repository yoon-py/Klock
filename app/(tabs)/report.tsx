import { useCallback, useState, type ReactNode } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import Svg, { Line, Rect } from 'react-native-svg';
import { NativeSleep, type NightSound, type SleepStage } from '../../modules/klock-sleep';
import { PageHeader } from '../../src/components/klock';
import {
  dayKey, goalFor, minutesBetween, recentSleepDebt, shiftDay, sleepFor, soundBins, soundId, watchNights, type WatchNight,
} from '../../src/sleep-report';
import { getNights, useSetting } from '../../src/store';
import { durKo } from '../../src/time';
import { klockColor } from '../../src/theme';

const time = (value: number) => new Date(value).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
const stageNames: Record<SleepStage, string> = { awake: '깸', rem: 'REM', core: '코어', deep: '깊음', asleep: '수면' };
const stageColors: Record<SleepStage, string> = { awake: '#FF967A', rem: '#75D9FF', core: '#5B90FF', deep: '#A078F5', asleep: '#8E9CB7' };
const stages = Object.keys(stageNames) as SleepStage[];

export default function ReportTab() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const today = dayKey(new Date());
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) ? date : today;
  const [goals] = useSetting('sleepGoals');
  const [requested, setRequested] = useSetting('healthSleepRequested');
  const [prefs] = useSetting('prefs');
  const [nights, setNights] = useState(() => getNights(90));
  const [watch, setWatch] = useState<Map<string, WatchNight>>(new Map());
  const [healthStatus, setHealthStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [requesting, setRequesting] = useState(false);
  const [showDebt, setShowDebt] = useState(false);
  const [deleted, setDeleted] = useState<string | null>(null);
  const healthAvailable = NativeSleep?.healthAvailable() === true;

  useFocusEffect(useCallback(() => {
    let active = true;
    let request = 0;
    setShowDebt(false);
    const refresh = () => {
      setNights(getNights(90));
      setWatch(new Map());
      if (!requested || !NativeSleep || !healthAvailable) return;
      const version = ++request;
      const start = Date.parse(shiftDay(day, -8) + 'T00:00:00');
      const end = Math.min(Date.now(), Date.parse(shiftDay(day, 2) + 'T00:00:00'));
      setHealthStatus('loading');
      NativeSleep.sleepSamples(start, end).then((samples) => {
        if (!active || version !== request) return;
        setWatch(watchNights(samples));
        setHealthStatus('done');
      }).catch(() => { if (active && version === request) setHealthStatus('error'); });
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { active = false; sub.remove(); };
  }, [day, requested, healthAvailable]));

  const night = nights.find((record) => record.date === day);
  const fromWatch = watch.get(day);
  const sleep = sleepFor(night, fromWatch);
  const goal = goalFor(day, goals, night);
  const compare = sleep && goal !== null ? goal - sleep.minutes : null;
  const debt = recentSleepDebt(day, nights, watch, goals);
  const included = debt.filter((row) => row.shortfall !== null);
  const totalDebt = included.reduce((total, row) => total + (row.shortfall ?? 0), 0);
  const key = soundId(night);
  const sound = key && deleted !== key ? NativeSleep?.nightSound(key) : null;
  const from = Date.parse(night?.sleepStart ?? '');
  const to = Date.parse(night?.sleepEnd || night?.alarmAt || '');

  const authorize = async () => {
    if (!NativeSleep || requesting) return;
    setRequesting(true);
    try {
      await NativeSleep.requestSleepAccess();
      setRequested(true);
    } catch {
      Alert.alert('Apple 건강을 연결할 수 없어요', '건강 앱에서 Klock의 수면 읽기 권한을 확인해 주세요.');
    } finally {
      setRequesting(false);
    }
  };
  const removeSound = () => {
    if (!key) return;
    const remove = () => {
      NativeSleep?.deleteSound(key);
      setDeleted(key);
    };
    Alert.alert('소리 측정 기록을 삭제할까요?', '이 날짜의 소리 크기 그래프가 삭제돼요.', [
      { text: '취소', style: 'cancel' }, { text: '삭제', style: 'destructive', onPress: remove },
    ]);
  };
  return (
    <ScrollView style={st.screen} contentContainerStyle={st.scroll} contentInsetAdjustmentBehavior="automatic">
      <View style={st.head}>
        <View style={st.title}><PageHeader title="리포트" icon={<SymbolView name={{ ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' }} size={29} tintColor={klockColor.report} />} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="리포트 날짜 선택" onPress={() => router.push({ pathname: '/report-dates', params: { date: day } })} style={st.chip}>
          <Text style={st.accent}>{day === today ? '오늘' : new Date(day + 'T12:00:00').toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</Text>
          <SymbolView name="chevron.down" size={11} tintColor={klockColor.report} weight="semibold" />
        </Pressable>
      </View>
      <Text style={st.date}>{new Date(day + 'T12:00:00').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })} · 일간 리포트</Text>

      <View style={st.body}>
        <Section title="지난밤 수면">
          {sleep ? <>
            <Text style={st.label}>{sleep.kind === 'watch' ? 'Apple Watch 추정 수면 시간' : sleep.kind === 'manual' ? '직접 입력한 수면 시간' : 'Klock 수면 기록 시간'}</Text>
            <Text style={st.big}>{Math.floor(sleep.minutes / 60)}<Text style={st.unit}>시간 </Text>{sleep.minutes % 60}<Text style={st.unit}>분</Text></Text>
            <Text style={st.text}>{time(sleep.start)} → {time(sleep.end)}</Text>
            {sleep.kind === 'record' && <Text style={st.note}>수면 시작 버튼부터 기록 종료 또는 기상 알람까지예요.</Text>}
            {sleep.kind === 'watch' && <StageTimeline night={sleep} />}
          </> : <Text style={st.note}>{healthStatus === 'loading' ? 'Apple 건강 기록을 가져오는 중이에요.' : night?.sleepStart && !night.sleepEnd && !night.alarmAt ? '수면 기록의 종료 시각이 아직 없어요.' : '이 날짜에 저장된 수면 기록이 없어요.'}</Text>}
          <View style={st.actions}>
            <Action label={night?.manualSleep ? '입력 편집' : '직접 입력'} onPress={() => router.push({ pathname: '/report-detail', params: { mode: 'manual', date: day } })} />
            {healthAvailable && !requested ? <Action label={requesting ? '권한 확인 중' : 'Apple 건강 연결'} onPress={authorize} disabled={requesting} /> : null}
          </View>
          {requested && healthStatus === 'error' ? <Text style={st.note}>Apple 건강을 읽을 수 없어요. iPhone 잠금을 푼 뒤 리포트를 다시 열어 주세요.</Text> : null}
          {requested && healthStatus === 'done' && !fromWatch ? <Text style={st.note}>가져올 Apple Watch 기록이 없어요. 건강 앱에서 수면 기록과 접근 설정을 확인할 수 있어요.</Text> : null}
        </Section>

        <Section title="내 수면 목표">
          {goal !== null ? <Text style={st.metric}>{durKo(goal)}</Text> : <Text style={st.note}>연령대에 맞는 CDC 권장 시간을 확인하고 수면 목표를 정할 수 있어요.</Text>}
          {compare !== null && sleep ? (
            <Text style={st.note}>{sleep.kind === 'record'
              ? compare === 0 ? '기록 시간이 목표와 같아요.' : `기록 시간이 목표보다 ${durKo(Math.abs(compare))} ${compare > 0 ? '짧아요' : '길어요'}.`
              : compare > 0 ? `이날 목표보다 ${durKo(compare)} 부족해요.` : '이날 목표를 채웠어요.'}</Text>
          ) : null}
          <View style={st.actions}>
            <Action label={goals.length ? '목표 편집' : '목표 설정'} onPress={() => router.push('/report-detail')} />
            {goals.length ? <Action label={showDebt ? '수면 부채 접기' : '수면 부채 보기'} onPress={() => setShowDebt(!showDebt)} /> : null}
          </View>
          {showDebt ? <View style={st.debt}>
            <Text style={st.text}>최근 7일 수면 부채</Text>
            <Text style={st.metric}>{included.length ? totalDebt ? durKo(totalDebt) : '0분' : '계산할 기록 없음'}</Text>
            <Text style={st.note}>7일 중 {included.length}일 포함 · Apple Watch 수면과 직접 입력한 수면에 대해 목표보다 부족한 시간을 더해요.</Text>
          </View> : null}
        </Section>

        <Section title="밤사이 소리">
          {sound && minutesBetween(from, to) !== null ? <SoundTimeline sound={sound} from={from} to={to} /> : <Text style={st.note}>이 날짜에 저장된 마이크 측정 기록이 없어요.</Text>}
          <View style={st.actions}>
            {!prefs.recordNight ? <Action label="소리 측정 설정" onPress={() => router.push('/settings')} /> : null}
            {sound ? <Action label="측정 기록 삭제" onPress={removeSound} /> : null}
          </View>
        </Section>
      </View>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={st.section}><Text accessibilityRole="header" style={st.sectionTitle}>{title}</Text><View style={st.card}>{children}</View></View>;
}

function Action({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={st.action}><Text style={st.accent}>{label}</Text></Pressable>;
}

function StageTimeline({ night }: { night: WatchNight }) {
  const duration = night.end - night.start;
  const rows = stages.filter((stage) => night.stages.some((item) => item.stage === stage));
  if (duration <= 0 || rows.length === 1 && rows[0] === 'asleep') return null;
  return (
    <View style={st.chart}>
      <View style={st.chartBody}>
        <View style={st.axis}>{rows.map((stage) => <Text key={stage} style={st.axisLabel}>{stageNames[stage]}</Text>)}</View>
        <Svg accessible accessibilityLabel="Apple Watch 수면 단계 타임라인" width="100%" height={rows.length * 22} viewBox={`0 0 300 ${rows.length * 22}`} preserveAspectRatio="none" style={st.chartSvg}>
          {rows.map((stage, i) => <Line key={stage} x1={0} x2={300} y1={i * 22 + 11} y2={i * 22 + 11} stroke={klockColor.separator} />)}
          {night.stages.map((stage) => <Rect key={stage.start} x={(stage.start - night.start) / duration * 300} y={rows.indexOf(stage.stage) * 22 + 4}
            width={(stage.end - stage.start) / duration * 300} height={14} fill={stageColors[stage.stage]} rx={2} />)}
        </Svg>
      </View>
      <View style={st.chartTimes}><Text style={st.axisLabel}>{time(night.start)}</Text><Text style={st.axisLabel}>{time(night.end)}</Text></View>
    </View>
  );
}

function SoundTimeline({ sound, from, to }: { sound: NightSound; from: number; to: number }) {
  const bins = soundBins(sound, from, to);
  const scale = 300 / (to - from);
  const measured = bins.filter((bin) => bin.db !== null);
  const coverage = Math.round(sound.levels.reduce((total, level) => total + level.count, 0) / 60);
  return (
    <View style={st.chart}>
      <Text style={st.label}>상대적인 소리 크기</Text>
      <View style={st.chartBody}>
        <View style={[st.axis, st.soundAxis]}>{['큼', '보통', '조용'].map((value) => <Text key={value} style={st.axisLabel}>{value}</Text>)}</View>
        <Svg accessible accessibilityLabel={measured.length ? `밤사이 소리 크기 그래프, 약 ${durKo(coverage)} 측정` : '표시할 마이크 측정값 없음'}
          width="100%" height={88} viewBox="0 0 300 88" preserveAspectRatio="none" style={st.chartSvg}>
          {[4, 44, 84].map((y) => <Line key={y} x1={0} x2={300} y1={y} y2={y} stroke={klockColor.separator} />)}
          {bins.map(({ left, right, playback, db }) => {
            const height = db === null ? 0 : Math.max(2, 80 + Math.min(0, db));
            if (!playback && !height) return null;
            return <Rect key={left} x={(left - from) * scale} width={Math.max(0.5, (right - left) * scale - 0.8)}
              y={playback ? 4 : 84 - height} height={playback ? 80 : height} rx={1} fill={playback ? '#56456F' : klockColor.report} />;
          })}
        </Svg>
      </View>
      <View style={st.chartTimes}><Text style={st.axisLabel}>{time(from)}</Text><Text style={st.axisLabel}>{time(to)}</Text></View>
      <Text style={st.note}>{measured.length ? `측정 ${coverage ? durKo(coverage) : '1분 미만'} · 빈 구간은 측정값이 없어요.` : '표시할 마이크 측정값이 없어요.'}</Text>
      <Text style={st.note}>휴대폰 마이크 기준의 상대적인 크기이며 소음계 데시벨과는 달라요.</Text>
      {bins.some((bin) => bin.playback) ? <Text style={st.note}>보라색 구간 · 수면 사운드 재생</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { backgroundColor: klockColor.background },
  scroll: { paddingTop: 8, paddingBottom: 140 },
  head: { minHeight: 56, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, minWidth: 0 },
  chip: { minHeight: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: klockColor.card, flexDirection: 'row', alignItems: 'center', gap: 6 },
  date: { paddingHorizontal: 24, marginTop: 2, color: klockColor.textSecondary, fontSize: 15 },
  body: { gap: 24, paddingTop: 24, paddingHorizontal: 16 },
  section: { gap: 8 },
  sectionTitle: { color: '#FFF', marginHorizontal: 6, fontSize: 20, fontWeight: '700' },
  card: { padding: 17, borderRadius: 22, backgroundColor: klockColor.card, borderWidth: StyleSheet.hairlineWidth, borderColor: klockColor.separator, gap: 8 },
  label: { color: klockColor.textSecondary, fontSize: 14, lineHeight: 20 },
  note: { color: klockColor.textSecondary, fontSize: 14, lineHeight: 21 },
  text: { color: '#FFF', fontSize: 16, lineHeight: 22 },
  big: { color: '#FFF', fontSize: 48, fontWeight: '300', fontVariant: ['tabular-nums'] },
  unit: { color: klockColor.textSecondary, fontSize: 19 },
  metric: { color: '#FFF', fontSize: 23, fontWeight: '600' },
  accent: { color: klockColor.report, fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: klockColor.report + '15', borderRadius: 16 },
  debt: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: klockColor.separator, paddingTop: 12, marginTop: 4 },
  chart: { gap: 6, paddingTop: 4 },
  chartBody: { flexDirection: 'row', gap: 8 },
  chartSvg: { flex: 1, minWidth: 0 },
  axis: { width: 30, justifyContent: 'space-between' },
  soundAxis: { width: 34 },
  axisLabel: { fontSize: 11, color: klockColor.textSecondary },
  chartTimes: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 38 },
});
