// 알람이 울린 뒤 미션을 하는 동안의 상태 (미리보기도 같은 흐름을 써요)
import { router } from 'expo-router';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { MissionConfig, WakeSoundId } from './types';
import { get } from './index';
import { wakeSoundFile } from '../sounds';
import { SCHEDULE_ALARM_ID } from '../app-block';
import { localDay, recordWake } from './mission-history';

export type Run = {
  missions: MissionConfig[];
  index: number;
  preview: boolean;
  label: string;
  firstMissionAt: number | null;
  finishedAt: number | null;
  completed: MissionConfig['type'][];
  skipped: boolean;
  occurrence?: string;
  alarmId?: string;
  reportDate?: string;
  wakeSound: WakeSoundId;
  volume: number;
  gentleWake: boolean;
};

let run: Run = { missions: [], index: 0, preview: true, label: '', firstMissionAt: null, finishedAt: null, completed: [], skipped: false, wakeSound: 'dawn_bell', volume: 0.9, gentleWake: true };
let onDone: (() => void) | undefined;
let player: AudioPlayer | null = null;
let ramp: ReturnType<typeof setInterval> | undefined;
let missionActive = false;
let attempt = 0;
let missionResolved = false;

export const getRun = () => run;
export const getMissionAttempt = () => attempt;
export const isMissionActive = () => missionActive;

const ROUTE: Record<MissionConfig['type'], string> = {
  squat: '/run/squat', pushup: '/run/pose-camera', dance: '/run/pose-camera', pose: '/run/pose-camera', bed: '/run/bed', walk: '/run/walk', photo: '/run/photo', barcode: '/run/scan', repeat_sentence: '/run/voice', rhythm: '/run/rhythm',
};

/** 알람 화면부터 시작. 미리보기면 기록을 남기지 않아요. */
export function startRun(missions: MissionConfig[], opts: {
  preview: boolean;
  label?: string;
  wakeSound?: WakeSoundId;
  volume?: number;
  gentleWake?: boolean;
  occurrence?: string;
  alarmId?: string;
  reportDate?: string;
  onDone?: () => void;
}) {
  const schedule = get('schedule');
  run = {
    missions,
    index: 0,
    preview: opts.preview,
    label: opts.label ?? '',
    firstMissionAt: null,
    finishedAt: null,
    completed: [],
    skipped: false,
    occurrence: opts.occurrence,
    alarmId: opts.alarmId,
    reportDate: opts.reportDate,
    wakeSound: opts.wakeSound ?? schedule.wakeSound,
    volume: opts.volume ?? schedule.volume,
    gentleWake: opts.gentleWake ?? schedule.gentleWake,
  };
  missionActive = false;
  attempt++;
  onDone = opts.onDone;
  startSound();
  router.push('/run/alarm');
}

/** 중간에 알람 화면으로 돌아오면 진행 중이던 미션부터 다시 시작해요. */
export function goMission() {
  if (run.finishedAt !== null || missionActive) return;
  const mission = run.missions[run.index];
  if (!mission) return finish();
  run = { ...run, firstMissionAt: run.firstMissionAt ?? Date.now() };
  attempt++;
  missionResolved = false;
  missionActive = true;
  quietAlarm();
  router.replace(ROUTE[mission.type] as never);
}

export function resolveMission(expectedAttempt: number, completed: boolean) {
  if (attempt !== expectedAttempt || !missionActive || missionResolved) return;
  missionResolved = true;
  missionActive = false;
  const mission = run.missions[run.index];
  run = {
    ...run,
    completed: completed ? [...run.completed, mission.type] : run.completed,
    skipped: run.skipped || !completed,
  };
  const isLast = run.index === run.missions.length - 1;
  if (isLast) settleRun();
  return () => {
    if (attempt !== expectedAttempt) return;
    if (isLast) router.replace('/run/done');
    else {
      run = { ...run, index: run.index + 1 };
      goMission();
    }
  };
}

export function backToAlarm() {
  if (!missionActive) return;
  missionActive = false;
  attempt++;
  setVolume(1);
  router.replace('/run/alarm');
}

function settleRun() {
  if (run.finishedAt !== null) return;
  const finishedAt = Date.now();
  run = { ...run, finishedAt };
  missionActive = false;
  stopSound();
  const cleanup = onDone;
  onDone = undefined;
  if (!run.preview) {
    cleanup?.();
    if (!run.skipped && run.occurrence && run.firstMissionAt !== null && run.completed.length) {
      try {
        recordWake({ occurrence: run.occurrence, startedAt: run.firstMissionAt, finishedAt, missions: run.completed });
      } catch (error) {
        console.warn('기상 기록을 저장할 수 없어요.', error);
      }
    }
  }
}

export function finish() {
  settleRun();
  router.replace('/run/done');
}

/** 테스트 빌드에서 남은 미션을 모두 건너뛰고 알람을 꺼요. */
export function skipRun() {
  if (run.finishedAt === null) run = { ...run, skipped: true };
  attempt++;
  finish();
}

export function closeRun() {
  missionActive = false;
  stopSound();
  if (!run.preview && run.alarmId === SCHEDULE_ALARM_ID && run.occurrence) {
    const at = new Date(run.occurrence.split('@')[1]);
    if (Number.isFinite(at.getTime())) {
      router.dismissTo({ pathname: '/report', params: { date: run.reportDate ?? localDay(at) } });
      return;
    }
  }
  router.back();
}

// 기상 사운드: 작게 시작해 30초에 걸쳐 설정 음량까지 커짐
let level = 1;
function startSound() {
  stopSound();
  setAudioModeAsync({ allowsRecording: false, shouldRouteThroughEarpiece: false, playsInSilentMode: true });
  player = createAudioPlayer(wakeSoundFile(run.wakeSound));
  player.loop = true;
  player.volume = run.gentleWake ? 0 : run.volume;
  player.play();
  const t0 = Date.now();
  level = 1;
  ramp = setInterval(() => {
    if (!player) return;
    const k = run.gentleWake ? Math.min(1, (Date.now() - t0) / 30000) : 1;
    player.volume = run.volume * k * level;
  }, 500);
}
function setVolume(l: number) { level = l; }
/** 말하기 미션 중에는 마이크가 알람 소리를 듣지 않게 멈춰요 */
export function quietAlarm() {
  setVolume(0);
  if (player) player.volume = 0;
}
/** 어떤 길로 화면을 나가든 소리를 꺼요 (run/_layout에서도 불러요) */
export function stopSound() {
  clearInterval(ramp);
  player?.pause();
  player?.remove();
  player = null;
}
