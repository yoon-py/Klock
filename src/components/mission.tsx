// 미션 진행 화면 공통 부품 (SPEC 6.15, 디자인 MissionSquat* 등)
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { backToAlarm, getMissionAttempt, getRun, resolveMission } from '../store/run';
import { playSfx, type SFX } from '../sounds';
import { color, klockColor } from '../theme';

const LIMIT_MS = 90_000; // 미션 남은 시간. 진행하면 다시 차요

// 미션 효과음 켜기/끄기 (미션이 여러 개여도 유지)
let soundOn = false;
export const sfx = (name: keyof typeof SFX) => { if (soundOn) playSfx(name); };

/** 맨 위 흰 줄(남은 시간) + ‹ 알람으로 + 소리 스위치. progressKey가 바뀌면 시간이 다시 차요. */
export function MissionTop({ progressKey }: { progressKey: unknown }) {
  const { top } = useSafeAreaInsets();
  const run = getRun();
  const w = useRef(new Animated.Value(1)).current;
  const [on, setOn] = useState(soundOn);
  useEffect(() => {
    w.setValue(1);
    const a = Animated.timing(w, { toValue: 0, duration: LIMIT_MS, easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => finished && backToAlarm()); // 시간이 다 되면 알람이 다시 크게 울려요
    return () => a.stop();
  }, [progressKey, w]);
  return (
    <>
      <View style={[st.barBg, { top }]}>
        <Animated.View style={[st.bar, { width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
      <View style={[st.top, { top: top + 4 }]}>
        <Pressable accessibilityLabel="알람으로 돌아가기" onPress={backToAlarm} style={st.back}>
          <SymbolView name="chevron.left" size={20} tintColor="#FFF" weight="semibold" />
        </Pressable>
        <Text style={st.step}>{`미션 ${run.index + 1} / ${run.missions.length}`}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <SymbolView name={on ? 'speaker.wave.2.fill' : 'speaker.slash.fill'} size={18} tintColor="#8E8E93" />
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="미션 소리"
            accessibilityState={{ checked: on }}
            onPress={() => { soundOn = !on; setOn(!on); }}
            style={[st.track, { backgroundColor: on ? color.accent : color.fill }]}>
            <View style={[st.knob, { transform: [{ translateX: on ? 20 : 0 }] }]} />
          </Pressable>
        </View>
      </View>
    </>
  );
}

/** 원형 5초 카운트다운 + "자리에서 일어나 준비하세요" + 바로 시작 */
export function Prepare({ onDone, title = '자리에서 일어나\n준비하세요' }: { onDone: () => void; title?: string }) {
  const [sec, setSec] = useState(5);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (sec === 0) return done.current();
    const t = setTimeout(() => setSec(sec - 1), 1000);
    return () => clearTimeout(t);
  }, [sec]);
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', top: top + 104, left: 20, right: 20, alignItems: 'center' }}>
      <View accessibilityLabel={`${sec}초 뒤 시작`} style={st.ring}>
        <Text style={{ fontSize: 24, fontWeight: '700', color: '#FFF' }}>{sec}</Text>
      </View>
      <Text style={st.h1}>{title}</Text>
      <Pressable onPress={onDone} style={st.start}>
        <Text style={{ fontSize: 17, fontWeight: '600', color: '#000' }}>바로 시작</Text>
      </Pressable>
    </View>
  );
}

/** 카메라 중앙을 가리지 않도록 화면 상단에 남은 목표를 보여 줘요. */
export function MissionGoal({ name, guide, value, unit, progress }: {
  name: string; guide: string; value?: number; unit?: string; progress?: number;
}) {
  const { top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[st.goal, { top: top + 60 }]}>
      <Text style={st.goalName}>{name}</Text>
      {value !== undefined ? (
        <View accessible accessibilityLabel={`${value}${unit ?? ''} 남았어요`} style={st.goalValue}>
          <Text style={[st.number, { fontSize: height < 720 ? 62 : 76 }]}>{value}</Text>
          <Text style={st.unit}>{unit}</Text>
        </View>
      ) : null}
      {progress !== undefined ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={st.holdTrack}>
          <View style={[st.hold, { width: `${progress * 100}%` }]} />
        </View>
      ) : null}
      <Text style={st.goalGuide}>{guide}</Text>
    </View>
  );
}

/** 초록 체크 → 다음 미션으로 */
export function Clear({ text, skipped = false }: { text?: string; skipped?: boolean }) {
  const [attempt] = useState(getMissionAttempt);
  const advance = useRef<(() => void) | undefined>(undefined);
  const s = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    advance.current ??= resolveMission(attempt, !skipped);
    if (!skipped) sfx('success');
    Animated.spring(s, { toValue: 1, useNativeDriver: true, friction: 5 }).start();
    const t = setTimeout(() => advance.current?.(), 700);
    return () => clearTimeout(t);
  }, [attempt, s, skipped]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', gap: 22, zIndex: 40 }]}>
      <Animated.View style={[st.clear, skipped && { backgroundColor: klockColor.cardPressed }, { transform: [{ scale: s }] }]}>
        <SymbolView name={skipped ? "forward.end.fill" : "checkmark"} size={52} tintColor="#EEFBE6" weight="heavy" />
      </Animated.View>
      {text ? <Text style={{ fontSize: 22, fontWeight: '700', color: '#FFF' }}>{text}</Text> : null}
    </View>
  );
}

export const st = StyleSheet.create({
  barBg: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: 'rgba(255,255,255,0.14)', zIndex: 31 },
  bar: { height: '100%', backgroundColor: '#FFF' },
  top: { position: 'absolute', left: 0, right: 0, height: 56, paddingLeft: 8, paddingRight: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 20 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  track: { width: 62, height: 30, borderRadius: 15, padding: 2 },
  knob: { width: 38, height: 26, borderRadius: 13, backgroundColor: '#FFF' },
  ring: { width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  h1: { marginTop: 42, fontSize: 34, fontWeight: '700', lineHeight: 46, letterSpacing: -0.6, color: '#FFF', textAlign: 'center' },
  h2: { fontSize: 27, fontWeight: '700', lineHeight: 36, letterSpacing: -0.5, color: '#FFF', textAlign: 'center' },
  start: { marginTop: 44, width: 116, height: 56, borderRadius: 10, backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center' },
  step: { position: 'absolute', left: 56, right: 98, textAlign: 'center', color: klockColor.textPrimary, fontSize: 15, fontWeight: '700' },
  goal: { position: 'absolute', left: 12, right: 12, borderRadius: 20, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 11, gap: 5, backgroundColor: 'rgba(0,0,0,0.78)' },
  goalName: { color: klockColor.alarm, fontSize: 15, fontWeight: '700' },
  goalValue: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  number: { color: '#FFF', fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -2 },
  unit: { color: klockColor.textSecondary, fontSize: 19, fontWeight: '600' },
  goalGuide: { color: klockColor.textPrimary, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  holdTrack: { width: '64%', height: 5, borderRadius: 3, backgroundColor: klockColor.separator, overflow: 'hidden' },
  hold: { height: '100%', borderRadius: 3, backgroundColor: klockColor.alarm },
  clear: { width: 110, height: 110, borderRadius: 55, backgroundColor: klockColor.alarm, alignItems: 'center', justifyContent: 'center' },
});
