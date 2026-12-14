import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { MovementCamera } from '../../modules/slipper-vision';
import type { Movement, PoseStatus } from '../../modules/slipper-vision/movement';
import { MOVEMENT } from '../config/thresholds';
import { MISSIONS } from '../missions';
import { getMissionAttempt, getRun } from '../store/run';
import { klockColor } from '../theme';
import { PermissionOff, useCamera } from './CameraBits';
import { Clear, MissionGoal, MissionTop, Prepare, sfx } from './mission';

const GUIDE: Record<Movement, { framing: string; ready: string }> = {
  squat: { framing: '엉덩이와 무릎 한쪽을 보여 주세요', ready: '가볍게 앉았다가 일어나세요' },
  pushup: { framing: '옆에서 어깨·팔꿈치·손목을 보여 주세요', ready: '팔을 굽혔다 펴세요. 무릎을 대도 돼요' },
  dance: { framing: '상체와 팔이 보이게 서 주세요', ready: '원하는 대로 춤춰 주세요' },
  pose: { framing: '양쪽 어깨와 손목을 보여 주세요', ready: '두 손을 어깨보다 높이 들어 주세요' },
};

export function MovementMission() {
  return <MovementAttempt key={getMissionAttempt()} />;
}

function MovementAttempt() {
  const run = getRun();
  const mission = run.missions[run.index];
  const mode = mission?.type;
  if (mode !== 'squat' && mode !== 'pushup' && mode !== 'dance' && mode !== 'pose') return null;
  const goal = mode === 'dance' ? mission.seconds : mode === 'pose' ? MOVEMENT.poseHoldSec : mission.count;
  return <MovementSession mode={mode} goal={goal} />;
}

function MovementSession({ mode, goal }: { mode: Movement; goal: number }) {
  const unavailable = !MovementCamera;
  const cameraPermission = useCamera();
  const [phase, setPhase] = useState<'prep' | 'live' | 'done'>('prep');
  const [pose, setPose] = useState<PoseStatus | null>(null);
  const [left, setLeft] = useState(goal);
  const [stalled, setStalled] = useState(false);
  const heartbeat = useRef(Date.now());
  const reps = useRef(goal);
  const isTimed = mode === 'dance' || mode === 'pose';
  const info = GUIDE[mode];

  useEffect(() => {
    if (phase !== 'live' || !cameraPermission || unavailable) return;
    heartbeat.current = Date.now();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') setStalled(Date.now() - heartbeat.current > 3000);
    }, 700);
    return () => clearInterval(timer);
  }, [phase, cameraPermission, unavailable]);

  const rep = () => {
    if (phase !== 'live' || isTimed || reps.current <= 0) return;
    reps.current--;
    setLeft(reps.current);
    sfx('rep');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!reps.current) setPhase('done');
  };

  const onPose = ({ nativeEvent }: { nativeEvent: PoseStatus }) => {
    heartbeat.current = Date.now();
    setStalled(false);
    setPose(nativeEvent);
    if (phase !== 'live' || !isTimed || nativeEvent.error) return;
    const remaining = Math.max(0, Math.ceil(goal - nativeEvent.seconds));
    setLeft(remaining);
    if (nativeEvent.seconds >= goal) setPhase('done');
  };

  const guide = stalled || pose?.error === 'tracking' ? '카메라 인식이 지연되고 있어요'
    : pose?.error === 'model' ? '동작 인식을 시작할 수 없어요'
    : pose?.error === 'camera' ? '전면 카메라를 열 수 없어요'
    : !pose?.tracked ? info.framing
    : mode === 'pose' && pose.moving ? '그대로 유지해 주세요'
    : mode === 'dance' && !pose.moving && left < goal ? '움직이면 시간이 이어서 줄어요'
    : info.ready;
  const showPrep = phase === 'prep' && !pose?.error;

  return (
    <View style={{ flex: 1, backgroundColor: klockColor.background }}>
      {MovementCamera && cameraPermission && phase !== 'done' ? (
        <MovementCamera style={StyleSheet.absoluteFill} movement={mode} thresholds={MOVEMENT} active={phase === 'live'} onPose={onPose} onRep={rep} />
      ) : unavailable ? (
        <View style={styles.unavailable}><Text style={styles.message}>동작 미션은 iPhone에서 실행할 수 있어요</Text></View>
      ) : !cameraPermission ? <PermissionOff showClose={false} /> : null}
      <MissionTop progressKey={phase + left} />
      {!unavailable && cameraPermission && showPrep ? (
        <>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.44)' }]} />
          <Prepare onDone={() => setPhase('live')} title={info.framing} />
        </>
      ) : null}
      {!unavailable && cameraPermission && !showPrep && phase !== 'done' ? (
        <MissionGoal name={MISSIONS[mode].name} guide={guide} value={left} unit={isTimed ? '초' : '회'}
          progress={mode === 'pose' ? Math.min(1, (pose?.seconds ?? 0) / goal) : undefined} />
      ) : null}
      {phase === 'done' ? <Clear /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  unavailable: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { color: klockColor.textPrimary, fontSize: 17, textAlign: 'center' },
});
