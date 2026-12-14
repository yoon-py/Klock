// 수면 | 기상 변경 (SPEC 6.3, 디자인 PlanEdit)
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler'; // 링이 손가락을 잡으면 스크롤이 양보하게
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { SleepRing, GOAL_MIN } from '../../src/components/SleepRing';
import { AlarmSoundCard, MissionCard, NavRow, SheetHeader, s as sheet } from '../../src/components/sheet';
import { commitDraft, updateDraft, useDraft } from '../../src/store/draft';
import { isValidAppBlock, isValidScheduleBlockOverride } from '../../src/app-block';
import { soundLine } from '../../src/scenes';
import { get, useSetting } from '../../src/store';
import { getNightState, startSound } from '../../src/store/night';
import { durKo, fmtKo, fromMin, toMin } from '../../src/time';
import { color, font, klockColor } from '../../src/theme';

export default function PlanEdit() {
  const d = useDraft();
  const [sleepSound] = useSetting('sleepSound');
  const bed = toMin(d.schedule.bedtime), wake = toMin(d.schedule.wakeTime);
  const dur = (((wake - bed) % 1440) + 1440) % 1440;
  const block = d.schedule.appBlock;
  const [dragging, setDragging] = useState(false);

  const save = () => {
    const override = d.schedule.wakeTime === get('schedule').wakeTime ? get('wakeOnce') : null;
    if (block && (!isValidAppBlock(block, d.schedule.wakeTime) || !isValidScheduleBlockOverride(d.schedule, override))) {
      Alert.alert('앱 차단 시간을 확인해 주세요', '기상 시간에 맞춰 차단 시작과 종료를 다시 설정해 주세요.', [
        { text: '취소', style: 'cancel' },
        { text: '앱 차단 설정', onPress: () => router.push('/app-block') },
      ]);
      return;
    }
    commitDraft();
    const night = getNightState();
    if (d.sleepSound && night.active) {
      startSound(night.phase === 'listen').catch((error) => console.warn('수면 사운드를 다시 재생할 수 없어요.', error));
    }
    router.back();
  };

  return (
    <ScrollView scrollEnabled={!dragging} style={{ backgroundColor: color.card }} contentContainerStyle={st.page}>
      <SheetHeader title="수면 | 기상" accent={klockColor.alarm} onSave={save} />

      <View style={[sheet.card, { paddingTop: 18, paddingBottom: 22, gap: 14 }]}>
        <View style={{ flexDirection: 'row' }}>
          <TimeLabel icon="bed.double.fill" label="취침 시간" value={fmtKo(bed)} />
          <TimeLabel icon="alarm.fill" label="기상" value={fmtKo(wake)} />
        </View>
        <SleepRing
          bed={bed}
          wake={wake}
          onDrag={setDragging}
          onChange={(b, w) => updateDraft((x) => { x.schedule.bedtime = fromMin(b); x.schedule.wakeTime = fromMin(w); })}
        />
        <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 18 }}>
          <Text style={{ fontSize: 30, fontWeight: '700', color: color.text }}>{durKo(dur)}</Text>
          <Text style={{ ...font.subhead, color: color.textSecondary, textAlign: 'center' }}>
            {dur >= GOAL_MIN ? '이렇게 시간을 지정하면 수면 목표를 충족합니다.' : '이렇게 시간을 지정하면 수면 목표를 충족하지 않습니다.'}
          </Text>
        </View>
      </View>

      <MissionCard />
      <View style={sheet.card}>
        <NavRow
          title="수면 사운드"
          value={soundLine((d.sleepSound ?? sleepSound).scenes)}
          accent={klockColor.alarm}
          onPress={() => router.push({ pathname: '/sound-library', params: { mode: 'sleep', from: 'plan' } })}
        />
      </View>
      <AlarmSoundCard accent={klockColor.alarm} />

      {Platform.OS === 'ios' && (
        <View style={sheet.card}>
          <NavRow
            title="앱 잠금"
            value={block ? `${fmtKo(toMin(block.start))}부터` : '끔'}
            accent={block ? klockColor.alarm : undefined}
            onPress={() => router.push('/app-block')}
          />
        </View>
      )}
    </ScrollView>
  );
}

function TimeLabel({ icon, label, value }: { icon: 'bed.double.fill' | 'alarm.fill'; label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <SymbolView name={icon} size={15} tintColor={klockColor.alarm} />
        <Text style={{ fontSize: 14, fontWeight: '600', color: color.textSecondary }}>{label}</Text>
      </View>
      <Text style={{ fontSize: 30, fontWeight: '700', letterSpacing: -0.4, color: klockColor.alarm }}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({ page: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48, gap: 16 } });
