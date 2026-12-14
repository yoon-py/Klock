import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { getNights } from '../src/store';
import { dayKey, shiftDay, sleepFor } from '../src/sleep-report';
import { durKo } from '../src/time';
import { klockColor } from '../src/theme';

export default function ReportDates() {
  const today = dayKey(new Date());
  const initial = useLocalSearchParams<{ date?: string }>().date ?? today;
  const [sel, setSel] = useState(initial);
  const nights = getNights(90);
  const dates = Array.from(new Set([...Array.from({ length: 30 }, (_, i) => shiftDay(today, -i)), ...nights.map((night) => night.date), initial])).sort().reverse();
  const label = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

  return (
    <View style={st.screen}>
      <Text style={st.title}>리포트 날짜 선택</Text>
      <ScrollView style={{ marginTop: 16 }} contentContainerStyle={{ gap: 2 }}>
        {dates.map((date) => {
          const sleep = sleepFor(nights.find((night) => night.date === date), undefined);
          const on = sel === date;
          return (
            <Pressable key={date} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setSel(date)} style={[st.row, on && { backgroundColor: klockColor.report + '24' }]}>
              <View style={{ gap: 3 }}>
                <Text style={{ fontSize: 16, fontWeight: on ? '600' : '500', color: '#FFF' }}>{date === today ? '오늘 · ' : ''}{label(date)}</Text>
                {sleep ? <Text style={st.note}>{sleep.kind === 'manual' ? '직접 입력' : 'Klock 기록'} · {durKo(sleep.minutes)}</Text> : null}
              </View>
              {on ? <SymbolView name="checkmark.circle.fill" size={18} tintColor={klockColor.report} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={() => router.dismissTo({ pathname: '/report', params: { date: sel } })} style={st.cta}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: '#000' }}>일간 리포트 보기</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: klockColor.card, paddingHorizontal: 24, paddingTop: 24 },
  title: { fontSize: 22, fontWeight: '700', color: '#FFF' },
  row: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  note: { fontSize: 13, color: klockColor.textSecondary },
  cta: { marginTop: 16, marginBottom: 30, minHeight: 54, borderRadius: 27, backgroundColor: klockColor.report, alignItems: 'center', justifyContent: 'center' },
});
