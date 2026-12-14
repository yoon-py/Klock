import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import { get, getNights, saveNight, set } from '../src/store';
import { dayKey, goalBands, minutesBetween, shiftDay, type SleepGoal } from '../src/sleep-report';
import { klockColor } from '../src/theme';

export default function ReportDetail() {
  const { mode, date } = useLocalSearchParams<{ mode?: string; date?: string }>();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <SymbolView name="chevron.left" size={17} tintColor={klockColor.report} />
          <Text style={styles.action}>리포트</Text>
        </Pressable>
        {mode === 'manual' && date ? <ManualEditor day={date} /> : <GoalEditor />}
      </ScrollView>
    </SafeAreaView>
  );
}

function GoalEditor() {
  const current = get('sleepGoals')[0];
  const [band, setBand] = useState<SleepGoal['band'] | undefined>(current?.band);
  const [minutes, setMinutes] = useState(current?.minutes ?? 420);
  const selected = goalBands.find((item) => item.id === band);
  const commit = () => {
    if (!band) return;
    const from = dayKey(new Date());
    set('sleepGoals', [{ band, minutes, from }, ...get('sleepGoals').filter((item) => item.from !== from)]);
    router.back();
  };
  return (
    <>
      <Text style={styles.title}>내 수면 목표</Text>
      <Text style={styles.note}>연령대별 CDC 권장 시간에서 시작해 나에게 맞는 목표를 정해요.</Text>
      <View style={styles.card}>
        {goalBands.map((item) => (
          <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: band === item.id }} style={styles.row}
            onPress={() => { setBand(item.id); setMinutes(item.suggested); }}>
            <Text style={styles.text}>{item.label}</Text>
            <Text style={styles.note}>{item.recommendation}</Text>
            <SymbolView name={band === item.id ? 'checkmark.circle.fill' : 'circle'} size={20} tintColor={band === item.id ? klockColor.report : klockColor.textSecondary} />
          </Pressable>
        ))}
      </View>
      {selected && (
        <View style={[styles.card, styles.row]}>
          <Adjust label="15분 줄이기" symbol="minus" disabled={minutes <= 60} onPress={() => setMinutes((n) => n - 15)} />
          <Text accessibilityLiveRegion="polite" style={styles.big}>{Math.floor(minutes / 60)}시간 {minutes % 60}분</Text>
          <Adjust label="15분 늘리기" symbol="plus" disabled={minutes >= 1440} onPress={() => setMinutes((n) => n + 15)} />
        </View>
      )}
      <Text style={styles.note}>새 목표는 오늘부터 적용돼요. 기록 시작 시 저장한 목표는 해당 기록에 남아요.</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !band }} disabled={!band} onPress={commit} style={[styles.button, !band && styles.disabled]}>
        <Text style={styles.buttonText}>목표 저장</Text>
      </Pressable>
    </>
  );
}

function Adjust({ label, symbol, disabled, onPress }: { label: string; symbol: 'minus' | 'plus'; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.adjust, disabled && styles.disabled]}>
      <SymbolView name={symbol} size={16} tintColor={klockColor.report} weight="semibold" />
    </Pressable>
  );
}

const clock = (time: number) => new Date(time).toTimeString().slice(0, 5);
function ManualEditor({ day }: { day: string }) {
  const previous = getNights(90).find((n) => n.date === day);
  const from = previous?.manualSleep?.start ?? Date.parse(previous?.sleepStart ?? '');
  const to = previous?.manualSleep?.end ?? Date.parse(previous?.sleepEnd || previous?.alarmAt || '');
  const [startText, setStart] = useState(Number.isFinite(from) ? clock(from) : '');
  const [endText, setEnd] = useState(Number.isFinite(to) ? clock(to) : '');
  const [awakeText, setAwake] = useState(previous?.manualSleep?.awakeMinutes?.toString() ?? '');
  const endDay = Number.isFinite(to) ? dayKey(new Date(to)) : day;
  const commit = () => {
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!time.test(startText) || !time.test(endText) || startText === endText) {
      Alert.alert('시간을 확인해 주세요', '잠든 시각과 깬 시각을 24시간 형식으로 입력해 주세요.');
      return;
    }
    const start = Date.parse((startText > endText ? shiftDay(endDay, -1) : endDay) + 'T' + startText);
    const end = Date.parse(endDay + 'T' + endText);
    const duration = minutesBetween(start, end);
    if (!duration || end > Date.now()) {
      Alert.alert('시간을 확인해 주세요', '지금까지의 수면 시각을 입력해 주세요.');
      return;
    }
    const awakeMinutes = Number(awakeText);
    if (!/^\d*$/.test(awakeText) || awakeMinutes >= duration) {
      Alert.alert('깨어 있던 시간을 확인해 주세요', '잠든 시각과 깬 시각 사이에 깨어 있었던 시간을 분으로 입력해 주세요.');
      return;
    }
    const latest = getNights(90).find((night) => night.date === day);
    saveNight({ ...(latest ?? { date: day, alarmAt: '', goalMinutes: 0, sounds: [], emergencyUnlocks: [] }), manualSleep: { start, end, awakeMinutes } });
    router.back();
  };
  const clear = () => {
    const latest = getNights(90).find((night) => night.date === day);
    if (latest?.manualSleep) saveNight({ ...latest, manualSleep: undefined });
    router.back();
  };
  return (
    <>
      <Text style={styles.title}>수면 시간 직접 입력</Text>
      <Text style={styles.note}>{endDay} 기상 기준이에요. 잠든 시각이 깬 시각보다 늦으면 전날로 계산해요.</Text>
      <View style={styles.card}>
        {([{ label: '잠든 시각', value: startText, change: setStart, example: '23:30' }, { label: '깬 시각', value: endText, change: setEnd, example: '07:00' }]).map((field) => (
          <View style={styles.row} key={field.label}>
            <Text style={styles.text}>{field.label}</Text>
            <TextInput style={styles.input} value={field.value} accessibilityLabel={field.label} onChangeText={field.change} placeholder={field.example} placeholderTextColor={klockColor.textSecondary} maxLength={5} autoCorrect={false} />
          </View>
        ))}
        <View style={styles.row}>
          <Text style={styles.text}>중간에 깨어 있던 시간 (분)</Text>
          <TextInput style={styles.input} value={awakeText} accessibilityLabel="중간에 깨어 있던 시간 (분)" onChangeText={setAwake} placeholder="선택" placeholderTextColor={klockColor.textSecondary} maxLength={4} inputMode="numeric" />
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={commit} style={styles.button}><Text style={styles.buttonText}>기록 저장</Text></Pressable>
      {previous?.manualSleep ? <Pressable accessibilityRole="button" style={styles.back} onPress={clear}><Text style={styles.action}>직접 입력 삭제</Text></Pressable> : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: klockColor.background },
  content: { padding: 20, gap: 14 },
  title: { color: '#FFF', fontSize: 30, fontWeight: '700' },
  note: { color: klockColor.textSecondary, fontSize: 14, lineHeight: 21 },
  card: { borderRadius: 22, backgroundColor: klockColor.card, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, minHeight: 52, gap: 12 },
  text: { flex: 1, color: '#FFF', fontSize: 16 },
  big: { color: '#FFF', fontSize: 22, fontWeight: '600', textAlign: 'center' },
  input: { color: '#FFF', minHeight: 44, minWidth: 90, textAlign: 'right', borderBottomWidth: 1, borderColor: klockColor.separator, fontSize: 18 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  action: { color: klockColor.report, fontSize: 16, fontWeight: '600' },
  adjust: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: klockColor.background, borderRadius: 22 },
  button: { minHeight: 52, backgroundColor: klockColor.report, borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#000', fontSize: 17, fontWeight: '700' },
  disabled: { opacity: 0.45 },
});
