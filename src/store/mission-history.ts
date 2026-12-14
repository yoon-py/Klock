import { readWakeDays, saveWakeCompletion } from './persistence';
import type { MissionConfig } from './types';

export type WakeCompletion = {
  occurrence: string;
  day: string;
  startedAt: number;
  finishedAt: number;
  missions: MissionConfig['type'][];
};

export function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function recordWake(completion: Omit<WakeCompletion, 'day'>) {
  saveWakeCompletion({ ...completion, day: localDay(new Date(completion.startedAt)) });
}

export function wakeWeek(at: number, days: ReadonlySet<string>) {
  const date = new Date(at);
  date.setHours(12, 0, 0, 0);
  const recent = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(date);
    day.setDate(day.getDate() - (6 - i));
    const key = localDay(day);
    return { key, day, done: days.has(key) };
  });
  let streak = 0;
  if (!days.has(localDay(date))) date.setDate(date.getDate() - 1);
  while (days.has(localDay(date))) {
    streak++;
    date.setDate(date.getDate() - 1);
  }
  return { recent, streak };
}

export function readWakeWeek(at: number) {
  return wakeWeek(at, new Set(readWakeDays()));
}
