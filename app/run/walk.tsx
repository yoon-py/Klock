import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Clear, MissionGoal, MissionTop, Prepare, sfx } from '../../src/components/mission';
import { getMissionAttempt, getRun } from '../../src/store/run';
import { klockColor } from '../../src/theme';

type Pedometer = typeof import('expo-sensors')['Pedometer'];

export default function WalkRoute() {
  return <Walk key={getMissionAttempt()} />;
}

function Walk() {
  const run = getRun();
  const mission = run.missions[run.index];
  const total = mission?.type === 'walk' ? mission.steps : 50;
  const [phase, setPhase] = useState<'prep' | 'count' | 'clear' | 'denied' | 'unavailable'>('prep');
  const [left, setLeft] = useState<number>(total);
  const verifiedLeft = useRef<number>(total);
  const displayedLeft = useRef<number>(total);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (phase !== 'count') return;
    let sub: { remove(): void } | undefined;
    let alive = true;

    const redraw = () => {
      if (!alive || displayedLeft.current <= verifiedLeft.current) return;
      displayedLeft.current--;
      setLeft(displayedLeft.current);
      timeout.current = displayedLeft.current > verifiedLeft.current ? setTimeout(redraw, 55) : undefined;
    };

    (async () => {
      try {
        const { Pedometer } = require('expo-sensors') as { Pedometer: Pedometer };
        if (!await Pedometer.isAvailableAsync()) {
          if (alive) setPhase('unavailable');
          return;
        }
        if (!(await Pedometer.requestPermissionsAsync()).granted) {
          if (alive) setPhase('denied');
          return;
        }
        if (!alive) return;
        sub = Pedometer.watchStepCount(({ steps }) => {
          if (!alive || !Number.isFinite(steps)) return;
          const remaining = Math.max(0, total - Math.floor(steps));
          if (remaining >= verifiedLeft.current) return;
          verifiedLeft.current = remaining;
          sfx('rep');
          if (remaining === 0) {
            clearTimeout(timeout.current);
            setLeft(0);
            setPhase('clear');
          } else if (!timeout.current) redraw();
        });
      } catch {
        if (alive) setPhase('unavailable');
      }
    })();

    return () => {
      alive = false;
      clearTimeout(timeout.current);
      timeout.current = undefined;
      sub?.remove();
    };
  }, [phase, total]);

  return (
    <View style={{ flex: 1, backgroundColor: klockColor.background }}>
      <MissionTop progressKey={phase + left} />
      {phase === 'prep' ? <Prepare onDone={() => setPhase('count')} /> : null}
      {phase === 'count' ? <MissionGoal name="걷기" guide="휴대폰을 들고 가볍게 걸어 주세요" value={left} unit="걸음" /> : null}
      {phase === 'count' ? (
        <View pointerEvents="none" style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 120 }}>
          <Text style={{ fontSize: 16, color: klockColor.textSecondary }}>걸음 수가 감지되면 숫자가 줄어요</Text>
        </View>
      ) : null}
      {phase === 'clear' ? <Clear /> : null}
      {phase === 'denied' || phase === 'unavailable' ? (
        <View style={{ flex: 1, justifyContent: 'center', gap: 14, alignItems: 'center', padding: 24 }}>
          <Text style={{ color: klockColor.textPrimary, fontSize: 17, textAlign: 'center' }}>
            {phase === 'denied' ? '동작 및 피트니스 권한이 필요해요' : '이 기기에서 걸음 수를 확인할 수 없어요'}
          </Text>
          {phase === 'denied' ? <Pressable onPress={() => Linking.openSettings()} style={{ padding: 12 }}>
            <Text style={{ color: klockColor.alarm, fontSize: 17, fontWeight: '600' }}>설정에서 켜기</Text>
          </Pressable> : null}
        </View>
      ) : null}
    </View>
  );
}
