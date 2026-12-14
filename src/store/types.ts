import type { ManualSleep } from '../sleep-report';
import type { AppBlockSelection } from '../../modules/klock-app-block';

// SPEC.md 5장 데이터 모델
export type MissionConfig =
  | { type: 'squat'; count: 5 | 10 | 15 | 20 | 25 | 30 }
  | { type: 'pushup'; count: 3 | 5 | 10 | 15 | 20 }
  | { type: 'dance'; seconds: 10 | 15 | 20 | 30 | 45 | 60 }
  | { type: 'pose' }
  | { type: 'bed'; referencePhotoId?: string }
  | { type: 'walk'; steps: 20 | 30 | 50 | 70 | 100 | 150 }
  | { type: 'photo'; photoIds: string[] }
  | { type: 'barcode'; codeIds: string[] }
  | { type: 'repeat_sentence'; sentenceIds: string[]; count: 1 | 2 | 3 | 4 | 5 }
  | { type: 'rhythm'; sentenceIds: string[]; rounds: 1 | 2 | 3 | 4 | 5; bgmLevel: 0 | 1 | 2 };

export type WakeSoundId =
  | 'dawn_bell' | 'sunrise_forest' | 'birds' | 'stream' | 'piano'
  | 'xylophone' | 'wind_chime' | 'guitar' | 'classic';

export type SceneId = 'fire' | 'rain' | 'sea' | 'train' | 'snow' | 'bugs' | 'fan' | 'white' | 'pink' | 'brown';

export type SleepSchedule = {
  enabled: boolean;
  bedtime: string; // "23:30"
  wakeTime: string; // "07:00"
  missions: MissionConfig[];
  antiSnooze: boolean;
  wakeSound: WakeSoundId;
  haptics: 'default' | 'none';
  volume: number;
  gentleWake: boolean;
  appBlock?: AppBlock;
  // 이전 버전의 수면 일정과 호환하기 위해 유지해요.
  lock: { allowList: string | null; leadMinutes: 30 | 60 | 90 | 120 };
};

export type WakeOverride = { at: string; replaces: string };

export type AppBlock = {
  start: string;
  end: { kind: 'afterAlarm'; minutes: number } | { kind: 'fixed'; time: string };
  mode: 'all' | 'selected';
  allowed?: AppBlockSelection;
  selected?: AppBlockSelection;
};

export type ExtraAlarm = {
  id: string;
  appBlock?: AppBlock;
  appBlockOnceAt?: number;
  appBlockFired?: boolean;
  enabled: boolean;
  time: string;
  label: string;
  repeat: boolean[]; // 일~토 7칸
  missions: MissionConfig[];
  antiSnooze: boolean;
  wakeSound: WakeSoundId;
  haptics: 'default' | 'none';
  volume: number;
  gentleWake: boolean;
};

export type SleepSound = {
  scenes: SceneId[];
  volumes: { sceneA: number; sceneB: number };
  offAfter: 30 | 60 | 'morning';
  favorites: SceneId[];
  recent: SceneId[][]; // 최근에 들은 조합, 최대 3개
};

export type NightRecord = {
  date: string;
  sleepStart?: string;
  sleepEnd?: string;
  alarmAt: string;
  missionDoneAt?: string;
  goalMinutes: number;
  reportGoalMinutes?: number;
  manualSleep?: ManualSleep;
  sounds: { id: string; kind: 'snore' | 'talk'; at: string; durationSec: number; file: string }[];
  emergencyUnlocks: { at: string; kind: '5min' | 'night' }[];
};
