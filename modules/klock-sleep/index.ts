import { requireOptionalNativeModule } from 'expo';

export type SleepStage = 'awake' | 'core' | 'deep' | 'rem' | 'asleep';
export type SleepSample = { start: number; end: number; stage: SleepStage; source: string };
export type SoundLevel = { at: number; count: number; db: number };
export type NightSound = { levels: SoundLevel[]; playback: { start: number; end: number }[] };

export const NativeSleep = requireOptionalNativeModule<{
  healthAvailable(): boolean;
  requestSleepAccess(): Promise<void>;
  sleepSamples(start: number, end: number): Promise<SleepSample[]>;
  startLevels(id: string, deadline: number): void;
  stopLevels(): void;
  markPlayback(id: string, start: number, end: number): void;
  liveLevel(): number | null;
  nightSound(id: string): NightSound | null;
  deleteSound(id: string): void;
}>('KlockSleep');
