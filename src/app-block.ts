import { NativeAppBlock } from '../modules/klock-app-block';
import type { AppBlock, ExtraAlarm, SleepSchedule, WakeOverride } from './store/types';
import { toMin } from './time';

const DAY = 1440;
const MINUTE_MS = 60_000;
export const SCHEDULE_ALARM_ID = 'schedule';

type AppBlockRule = {
  id: string;
  start: number;
  duration: number;
  startWeekdays: number[];
  onceFrom?: number;
  onceUntil?: number;
  skipFrom?: number;
  skipUntil?: number;
  alarmId?: string;
  all: boolean;
  selection?: string;
};
export const defaultAppBlock: AppBlock = {
  start: '22:00',
  end: { kind: 'afterAlarm', minutes: 30 },
  mode: 'selected',
};

export function appBlockWindow(block: AppBlock, time: string) {
  const start = toMin(block.start);
  const wake = toMin(time);
  const wakeDay = start > wake ? 1 : 0;
  const end = block.end.kind === 'afterAlarm'
    ? wake + wakeDay * DAY + block.end.minutes
    : toMin(block.end.time) + (toMin(block.end.time) < start ? DAY : 0);
  return { start, end, wakeDay, duration: end - start };
}

export function isValidAppBlock(block: AppBlock, time: string) {
  const { duration } = appBlockWindow(block, time);
  return duration >= 15 && duration < DAY
    && (block.mode === 'all' || ((block.selected?.apps ?? 0) + (block.selected?.categories ?? 0) > 0));
}

export function nextOneShotWake(time: string, now = new Date()) {
  const minutes = toMin(time);
  const at = new Date(now);
  at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at.getTime();
}

export function prepareAppBlock(alarm: ExtraAlarm, previous?: ExtraAlarm): ExtraAlarm {
  if (!alarm.appBlock || alarm.repeat.some(Boolean)) {
    return { ...alarm, appBlockOnceAt: undefined, appBlockFired: undefined };
  }
  if (!alarm.enabled) {
    const sameWindow = previous?.time === alarm.time
      && JSON.stringify(previous?.appBlock) === JSON.stringify(alarm.appBlock);
    return sameWindow ? alarm : { ...alarm, appBlockOnceAt: undefined, appBlockFired: undefined };
  }
  if (alarm.appBlockOnceAt && previous?.enabled && previous.time === alarm.time) return alarm;
  return { ...alarm, appBlockOnceAt: nextOneShotWake(alarm.time), appBlockFired: undefined };
}

function dateAt(anchor: number, minutes: number, dayOffset: number) {
  const date = new Date(anchor);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(0, minutes, 0, 0);
  return date.getTime();
}

export function appBlockRules(alarms: ExtraAlarm[], now = Date.now()): AppBlockRule[] {
  return alarms.flatMap((alarm) => {
    const block = alarm.appBlock;
    if (!block || (!alarm.enabled && !alarm.appBlockFired) || !isValidAppBlock(block, alarm.time)) return [];
    const { start, end, wakeDay, duration } = appBlockWindow(block, alarm.time);
    const startWeekdays = alarm.repeat.flatMap((on, day) => on ? [(day + 7 - wakeDay) % 7] : []);
    const anchor = alarm.appBlockOnceAt;
    if (!startWeekdays.length && !anchor) return [];
    const onceFrom = !startWeekdays.length && anchor ? dateAt(anchor, start, -wakeDay) : undefined;
    const onceUntil = !startWeekdays.length && anchor ? dateAt(anchor, end, -wakeDay) : undefined;
    if (onceUntil && onceUntil <= now) return [];
    return [{
      id: alarm.id,
      start,
      duration,
      startWeekdays,
      onceFrom,
      onceUntil,
      all: block.mode === 'all',
      selection: (block.mode === 'all' ? block.allowed : block.selected)?.encoded,
    }];
  });
}

export function scheduleBlockOverride(block: AppBlock, wakeTime: string, change: WakeOverride | null) {
  if (!change || block.end.kind !== 'afterAlarm') return null;
  const { start, end, wakeDay } = appBlockWindow(block, wakeTime);
  const originalWake = new Date(change.replaces).getTime();
  const from = dateAt(originalWake, start, -wakeDay);
  const regularUntil = dateAt(originalWake, end, -wakeDay);
  const nextStart = dateAt(originalWake, start, 1 - wakeDay);
  const until = new Date(change.at).getTime() + block.end.minutes * MINUTE_MS;
  return { from, regularUntil, nextStart, until };
}

export function isValidScheduleBlockOverride(schedule: SleepSchedule, change: WakeOverride | null, now = Date.now()) {
  const window = schedule.appBlock && scheduleBlockOverride(schedule.appBlock, schedule.wakeTime, change);
  if (!window || Math.max(window.regularUntil, window.until) <= now) return true;
  return window.until - window.from >= 15 * MINUTE_MS && window.until < window.nextStart;
}

export function scheduleBlockRules(schedule: SleepSchedule, change: WakeOverride | null, now = Date.now()): AppBlockRule[] {
  const block = schedule.appBlock;
  if (!schedule.enabled || !block || !isValidAppBlock(block, schedule.wakeTime)) return [];

  const { start, duration } = appBlockWindow(block, schedule.wakeTime);
  const base: AppBlockRule = {
    id: SCHEDULE_ALARM_ID,
    start,
    duration,
    startWeekdays: [0, 1, 2, 3, 4, 5, 6],
    all: block.mode === 'all',
    selection: (block.mode === 'all' ? block.allowed : block.selected)?.encoded,
  };
  const window = scheduleBlockOverride(block, schedule.wakeTime, change);
  if (!window || Math.max(window.regularUntil, window.until) <= now) return [base];
  if (!isValidScheduleBlockOverride(schedule, change, now)) return [base];

  const recurring = { ...base, skipFrom: window.from, skipUntil: window.regularUntil };
  if (window.until <= now) return [recurring];
  return [recurring, {
    ...base,
    id: SCHEDULE_ALARM_ID + '.override',
    alarmId: SCHEDULE_ALARM_ID,
    startWeekdays: [],
    onceFrom: window.from,
    onceUntil: window.until,
  }];
}

export const syncAppBlocks = (alarms: ExtraAlarm[], schedule: SleepSchedule, change: WakeOverride | null) => {
  const now = Date.now();
  const rules = [...appBlockRules(alarms, now), ...scheduleBlockRules(schedule, change, now)];
  return NativeAppBlock?.sync(JSON.stringify(rules)) ?? Promise.resolve(true);
};
