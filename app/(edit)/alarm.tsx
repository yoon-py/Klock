// 알람 추가 / 편집 (SPEC 6.2, 디자인 AlarmAdd)
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AlarmSoundCard, MissionCard, NavRow, SheetHeader, s as sheet } from '../../src/components/sheet';
import { commitDraft, updateDraft, useDraft } from '../../src/store/draft';
import { get } from '../../src/store';
import { isValidAppBlock } from '../../src/app-block';
import { DAYS, fmtKo, fromMin, repeatKo, toMin } from '../../src/time';
import { color, font, klockColor } from '../../src/theme';

export default function AlarmAdd() {
  const { alarm } = useDraft();
  if (!alarm) return null;
  const isNew = !get('alarms').some((a) => a.id === alarm.id);
  const m = toMin(alarm.time);
  const date = new Date();
  date.setHours(Math.floor(m / 60), m % 60, 0, 0);

  return (
    <ScrollView style={{ backgroundColor: color.card }} contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
      <SheetHeader accent={klockColor.alarm} title={isNew ? '알람 추가' : '알람 편집'} onSave={() => {
        if (alarm.appBlock && !isValidAppBlock(alarm.appBlock, alarm.time)) {
          Alert.alert('앱 차단 시간을 확인해 주세요', '알람 시간에 맞춰 차단 시작과 종료를 다시 설정해 주세요.', [
            { text: '취소', style: 'cancel' },
            { text: '앱 차단 설정', onPress: () => router.push('/app-block') },
          ]);
          return;
        }
        commitDraft();
        router.back();
      }} />

      <View style={[sheet.card, { paddingTop: 14, paddingBottom: 20 }]}>
        <Text style={st.time}>{fmtKo(m)}</Text>
        <DateTimePicker
          value={date}
          mode="time"
          display="spinner"
          themeVariant="dark"
          locale="ko-KR"
          onChange={(_, d) => d && updateDraft((x) => { x.alarm!.time = fromMin(d.getHours() * 60 + d.getMinutes()); })}
        />
        <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ ...font.subhead, color: color.textSecondary }}>이름</Text>
          <TextInput
            value={alarm.label}
            onChangeText={(t) => updateDraft((x) => { x.alarm!.label = t; })}
            placeholder="예: 약 먹기"
            placeholderTextColor={color.textTertiary}
            accessibilityLabel="알람 이름"
            style={st.input}
          />
        </View>
      </View>

      <View style={sheet.card}>
        <View style={[sheet.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.separator }]}>
          <Text style={{ ...font.body, color: color.text, flex: 1 }}>반복</Text>
          <Text style={{ ...font.body, color: color.textSecondary }}>{repeatKo(alarm.repeat)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, padding: 14, paddingTop: 12 }}>
          {DAYS.map((d, i) => (
            <Pressable
              key={d}
              accessibilityLabel={d + '요일'}
              accessibilityState={{ selected: alarm.repeat[i] }}
              onPress={() => updateDraft((x) => { x.alarm!.repeat[i] = !x.alarm!.repeat[i]; })}
              style={[st.day, { backgroundColor: alarm.repeat[i] ? klockColor.alarm : color.fill }]}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: alarm.repeat[i] ? '#000' : color.text }}>{d}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <MissionCard />
      <AlarmSoundCard accent={klockColor.alarm} />
      {Platform.OS === 'ios' && (
        <View style={sheet.card}>
          <NavRow accent={alarm.appBlock ? klockColor.alarm : undefined} title="앱 차단" value={alarm.appBlock ? '켬' : '끔'} onPress={() => router.push('/app-block')} />
        </View>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48, gap: 18 },
  time: { ...font.headline, color: klockColor.alarm, alignSelf: 'center' },
  input: { flex: 1, height: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.fill, color: color.text, fontSize: 17 },
  day: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
