import { useEffect } from 'react';
import { AppState, Pressable, Text, View, StyleSheet } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { alarmIfMissionInterrupted, silenceInterruptedMissionAlarm } from '../../src/alarm';
import { getRun, isMissionActive, skipRun, stopSound } from '../../src/store/run';

// 배포 전 false로 바꾸면 테스트용 해제 버튼이 사라져요.
const ALLOW_MISSION_SKIP = true;

export default function RunLayout() {
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  const showSkip = ALLOW_MISSION_SKIP && path.startsWith('/run/') && path !== '/run/done' && getRun().missions.length > 0;
  useEffect(() => stopSound, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!isMissionActive()) return;
      if (state === 'active') silenceInterruptedMissionAlarm();
      else if (state === 'background') alarmIfMissionInterrupted().catch(() => {});
    });
    return () => sub.remove();
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: '#000' } }} />
      {showSkip ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="남은 미션을 건너뛰고 알람을 꺼요"
          onPress={skipRun}
          style={[styles.skip, { bottom: bottom + 8 }]}>
          <Text style={styles.skipText}>건너뛰기</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  skip: { position: 'absolute', right: 12, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, backgroundColor: '#29292E', zIndex: 60 },
  skipText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
});
