// 수면 중 · 소리 꺼진 뒤 듣기 (SPEC 6.13, 디자인 NightSession)
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import Svg, { Path } from 'react-native-svg';
import { NativeSleep } from '../../modules/klock-sleep';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EndConfirm } from '../../src/components/EndConfirm';
import { useSetting } from '../../src/store';
import { finishNight, nextWake, useNight, wakeMin } from '../../src/store/night';
import { soundLine } from '../../src/scenes';
import { soundLevel } from '../../src/sound-level';
import { durKo, fmtKo } from '../../src/time';

const wave = (amp: number, period: number, phase: number) =>
  'M0 40 ' + Array.from({ length: 79 }, (_, i) => `L${i * 10} ${(40 + amp * Math.sin((i * 10) / period + phase)).toFixed(1)}`).join(' ');
const WAVES = [
  { d: wave(6, 62, 0), c: '#7E6BFF', w: 3, o: 0.95, ms: 7000 },
  { d: wave(9, 70, 1), c: '#9B7BFF', w: 2, o: 0.7, ms: 9000 },
  { d: wave(4, 55, 2), c: '#5D7BFF', w: 2, o: 0.8, ms: 6000 },
  { d: wave(11, 66, 3), c: '#B08CFF', w: 1.2, o: 0.5, ms: 11000 },
];

export default function NightSession() {
  const inset = useSafeAreaInsets();
  const night = useNight();
  const [ss] = useSetting('sleepSound');
  const [prefs] = useSetting('prefs');
  const [now, setNow] = useState(new Date());
  const [db, setDb] = useState<number | null>(null);
  const [ending, setEnding] = useState(false);

  // 다시 소리를 틀면(사운드 시트) 소리 화면으로
  useEffect(() => { if (night.active && night.phase === 'sound') router.replace('/night/sound'); }, [night.active, night.phase]);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10_000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!prefs.recordNight || !night.active) return;
    const update = () => setDb(NativeSleep?.liveLevel() ?? null);
    update();
    const timer = setInterval(update, 1500);
    return () => clearInterval(timer);
  }, [prefs.recordNight, night.active]);

  const move = useRef(WAVES.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    WAVES.forEach((w, i) => Animated.loop(Animated.timing(move[i], { toValue: -390, duration: w.ms, easing: Easing.linear, useNativeDriver: true })).start());
  }, [move]);

  const clock = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const left = Math.round((nextWake(now).getTime() - now.getTime()) / 60_000);

  return (
    <LinearGradient colors={['#1C1E50', '#15163A', '#101016', '#0E0E12']} locations={[0, 0.32, 0.62, 1]} style={{ flex: 1 }}>
      <Pressable accessibilityLabel="내리기" onPress={() => router.back()} style={[st.down, { top: inset.top + 8 }]}>
        <SymbolView name="chevron.down" size={22} tintColor="#FFF" weight="semibold" />
      </Pressable>

      <View style={[st.content, { paddingTop: inset.top + 76, paddingBottom: Math.max(inset.bottom, 16) + 8 }]}>
        <View style={st.clockBlock}>
          <Text maxFontSizeMultiplier={1.05} adjustsFontSizeToFit numberOfLines={1} style={st.clock}>{clock}</Text>
          <Text maxFontSizeMultiplier={1.15} style={st.until}>{durKo(left)} 후에 알람이 울려요</Text>
        </View>

        <View pointerEvents="none" style={st.wave}>
          {WAVES.map((w, i) => (
            <Animated.View key={i} style={{ position: 'absolute', transform: [{ translateX: move[i] }] }}>
              <Svg width={780} height={80}><Path d={w.d} fill="none" stroke={w.c} strokeWidth={w.w} opacity={w.o} /></Svg>
            </Animated.View>
          ))}
        </View>

        <View style={st.status}>
          <Text maxFontSizeMultiplier={1.15} style={st.statusTitle}>{!prefs.recordNight ? '주변 소리 측정이 꺼져 있어요' : db === null ? '마이크 입력을 확인할 수 없어요' : '주변 소리 측정 중'}</Text>
          {prefs.recordNight && db !== null ? (
            <>
              <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.15} style={st.level}>{soundLevel(db)}</Text>
              <Text maxFontSizeMultiplier={1.15} style={st.meter}>마이크 기준 {db} dBFS</Text>
            </>
          ) : null}
        </View>

        <Pressable onPress={() => setEnding(true)} style={st.end}>
          <Text maxFontSizeMultiplier={1.1} style={st.endText}>종료</Text>
        </Pressable>

        <View style={st.card}>
          <View style={st.thumb}><SymbolView name="moon.fill" size={18} tintColor="#D1D1D6" /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text maxFontSizeMultiplier={1.15} style={st.cardTitle} numberOfLines={1}>{soundLine(ss.scenes)}</Text>
            <Text maxFontSizeMultiplier={1.15} style={st.cardNote} numberOfLines={2}>수면 사운드가 꺼졌어요</Text>
          </View>
          <Pressable accessibilityLabel="수면 사운드 고르기" onPress={() => router.push('/sound-sheet')} style={st.gridButton}>
            <SymbolView name="square.grid.2x2.fill" size={22} tintColor="#FFF" />
          </Pressable>
        </View>
      </View>

      {ending ? (
        <>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} onPress={() => setEnding(false)} />
          <EndConfirm
            title="수면 기록을 끝낼까요?"
            body={`수면 기록이 저장돼요. 앱 잠금과 ${fmtKo(wakeMin(nextWake()))} 알람은 그대로예요.`}
            action="기록 끝내기"
            onEnd={() => router.dismissTo({ pathname: '/report', params: { date: finishNight() } })}
            onKeep={() => setEnding(false)}
          />
        </>
      ) : null}
    </LinearGradient>
  );
}

const st = StyleSheet.create({
  down: { position: 'absolute', zIndex: 2, right: 14, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1 },
  clockBlock: { paddingHorizontal: 20, alignItems: 'center', gap: 8 },
  clock: { width: '100%', textAlign: 'center', fontSize: 78, lineHeight: 88, fontWeight: '600', letterSpacing: -2, color: '#FFF' },
  until: { fontSize: 18, textAlign: 'center', color: '#D1D2E0' },
  wave: { flexShrink: 0, width: '100%', height: 80, marginTop: 46, overflow: 'hidden' },
  status: { flex: 1, minHeight: 112, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center', gap: 6 },
  statusTitle: { fontSize: 19, textAlign: 'center', color: '#8E90A8' },
  level: { fontSize: 28, lineHeight: 36, fontWeight: '700', color: '#F2F2F7' },
  meter: { fontSize: 13, color: '#6F718A' },
  end: { flexShrink: 0, alignSelf: 'center', width: 84, height: 52, marginBottom: 14, borderRadius: 14, backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center' },
  endText: { fontSize: 17, fontWeight: '700', color: '#000' },
  card: { flexShrink: 0, minHeight: 82, marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: '#24242C', flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { flexShrink: 0, width: 54, height: 46, borderRadius: 10, backgroundColor: '#2C2C36', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, color: '#FFF' },
  cardNote: { fontSize: 13, lineHeight: 17, color: '#8E90A8' },
  gridButton: { flexShrink: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
