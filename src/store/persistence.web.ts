import type { WakeCompletion } from './mission-history';
import type { NightRecord } from './types';

const NIGHT_KEY = 'slipper.nights';

export const readSetting = (key: string) => globalThis.localStorage?.getItem(`slipper.${key}`) ?? null;
export const writeSetting = (key: string, value: string) => globalThis.localStorage?.setItem(`slipper.${key}`, value);

function readAllNights(): NightRecord[] {
  const raw = globalThis.localStorage?.getItem(NIGHT_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function saveNightRecord(night: NightRecord) {
  const nights = readAllNights().filter((item) => item.date !== night.date);
  nights.push(night);
  globalThis.localStorage?.setItem(NIGHT_KEY, JSON.stringify(nights));
}

export function readNightRecords(limit: number): NightRecord[] {
  return readAllNights()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

function wakeCompletions(): WakeCompletion[] {
  return JSON.parse(readSetting('wakeCompletions') ?? '[]');
}

export function saveWakeCompletion(completion: WakeCompletion) {
  const all = wakeCompletions();
  if (!all.some((result) => result.occurrence === completion.occurrence)) {
    writeSetting('wakeCompletions', JSON.stringify([...all, completion]));
  }
}

export function readWakeDays() {
  return [...new Set(wakeCompletions().map(({ day }) => day))];
}

export function readWakeCompletions(from: string, to: string): WakeCompletion[] {
  return wakeCompletions().filter(({ occurrence }) => occurrence >= from && occurrence < to)
    .sort((a, b) => a.occurrence.localeCompare(b.occurrence));
}
