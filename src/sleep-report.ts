import type { NightSound, SleepSample, SleepStage } from '../modules/klock-sleep';
import type { NightRecord } from './store/types';

const MINUTE = 60_000;
export const goalBands = [
  { id: '13-17', label: '13–17세', recommendation: '8–10시간', suggested: 480 },
  { id: '18-60', label: '18–60세', recommendation: '7시간 이상', suggested: 420 },
  { id: '61-64', label: '61–64세', recommendation: '7–9시간', suggested: 420 },
  { id: '65+', label: '65세 이상', recommendation: '7–8시간', suggested: 420 },
] as const;

export type SleepGoal = { band: typeof goalBands[number]['id']; minutes: number; from: string };
export type ManualSleep = { start: number; end: number; awakeMinutes?: number };
export type WatchNight = { start: number; end: number; minutes: number; stages: SleepSample[] };

export function dayKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

export function minutesBetween(start: number, end: number) {
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.round((end - start) / MINUTE) : null;
}

function stagesWithoutOverlap(samples: SleepSample[]) {
  const edges = new Map<number, { start: SleepSample[]; end: SleepSample[] }>();
  for (const sample of samples) {
    const start = edges.get(sample.start) ?? { start: [], end: [] };
    start.start.push(sample);
    edges.set(sample.start, start);
    const end = edges.get(sample.end) ?? { start: [], end: [] };
    end.end.push(sample);
    edges.set(sample.end, end);
  }
  const times = Array.from(edges.keys()).sort((a, b) => a - b);
  const active = new Set<SleepSample>();
  const priority: Record<SleepStage, number> = { awake: 0, rem: 1, core: 1, deep: 1, asleep: 2 };
  const result: SleepSample[] = [];
  for (let i = 0; i < times.length - 1; i++) {
    const start = times[i];
    const end = times[i + 1];
    const events = edges.get(start)!;
    events.end.forEach((sample) => active.delete(sample));
    events.start.forEach((sample) => active.add(sample));
    let preferred: SleepSample | undefined;
    for (const sample of active) {
      if (!preferred || priority[sample.stage] < priority[preferred.stage]) preferred = sample;
    }
    if (!preferred) continue;
    const stage = preferred.stage;
    const previous = result.at(-1);
    if (previous?.end === start && previous.stage === stage) previous.end = end;
    else result.push({ start, end, stage, source: preferred.source });
  }
  return result;
}

export function watchNights(samples: SleepSample[]) {
  const result = new Map<string, WatchNight>();
  const bySource = new Map<string, SleepSample[]>();
  for (const sample of samples) {
    if (minutesBetween(sample.start, sample.end) === null) continue;
    const source = bySource.get(sample.source) ?? [];
    source.push(sample);
    bySource.set(sample.source, source);
  }
  function addBout(stages: SleepSample[]) {
    const asleep = stages.filter((stage) => stage.stage !== 'awake');
    const start = asleep[0]?.start;
    const end = asleep.at(-1)?.end;
    if (start === undefined || end === undefined) return;
    const minutes = Math.round(asleep.reduce((total, stage) => total + (stage.end - stage.start), 0) / MINUTE);
    if (minutes < 1) return;
    const day = dayKey(new Date(end));
    const previous = result.get(day);
    if (!previous || minutes > previous.minutes) {
      result.set(day, {
        start, end, minutes,
        stages: stages.filter((stage) => stage.start >= start && stage.end <= end),
      });
    }
  }
  // Within each source, split bouts on longer gaps. Keep the main bout that ended on each date.
  for (const source of bySource.values()) {
    let bout: SleepSample[] = [];
    for (const stage of stagesWithoutOverlap(source)) {
      const previous = bout.at(-1);
      if (previous && stage.start - previous.end > 90 * MINUTE) {
        addBout(bout);
        bout = [];
      }
      bout.push(stage);
    }
    addBout(bout);
  }
  return result;
}

export function goalFor(day: string, goals: SleepGoal[], night?: NightRecord) {
  if (night?.reportGoalMinutes != null) return night.reportGoalMinutes;
  return goals.find((goal) => goal.from <= day)?.minutes ?? null;
}

export function sleepFor(night: NightRecord | undefined, watch: WatchNight | undefined) {
  const manual = night?.manualSleep;
  if (manual) {
    const minutes = minutesBetween(manual.start, manual.end);
    const asleep = minutes === null ? null : minutes - (manual.awakeMinutes ?? 0);
    if (asleep !== null && asleep > 0) return { ...manual, minutes: asleep, kind: 'manual' as const };
  }
  if (watch) return { ...watch, kind: 'watch' as const };
  const from = Date.parse(night?.sleepStart ?? '');
  const to = Date.parse(night?.sleepEnd || night?.alarmAt || '');
  const minutes = minutesBetween(from, to);
  return minutes === null ? null : { start: from, end: to, minutes, kind: 'record' as const };
}

export function recentSleepDebt(day: string, records: NightRecord[], watch: Map<string, WatchNight>, goals: SleepGoal[]) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(day, index - 6);
    const night = records.find((record) => record.date === date);
    const goal = goalFor(date, goals, night);
    const sleep = sleepFor(night, watch.get(date));
    const shortfall = goal !== null && sleep && sleep.kind !== 'record' ? Math.max(goal - sleep.minutes, 0) : null;
    return { date, shortfall };
  });
}

export function soundBins(sound: NightSound, start: number, end: number, limit = 80) {
  const duration = end - start;
  if (!Number.isFinite(duration) || duration <= 0 || limit < 1) return [];
  const width = Math.max(MINUTE, Math.ceil(duration / limit / MINUTE) * MINUTE);
  return Array.from({ length: Math.ceil(duration / width) }, (_, i) => {
    const left = start + i * width;
    const right = Math.min(left + width, end);
    const playback = sound.playback.some((span) => span.start < right && span.end > left);
    let seconds = 0;
    let energy = 0;
    for (const level of sound.levels) {
      const overlap = Math.min(level.at + 10_000, right) - Math.max(level.at, left);
      if (overlap <= 0) continue;
      const weight = level.count * overlap / 10_000;
      seconds += weight;
      energy += 10 ** (level.db / 10) * weight;
    }
    const db = seconds >= Math.min(10, (right - left) / 2000) && energy > 0 ? 10 * Math.log10(energy / seconds) : null;
    return { left, right, playback, db: playback ? null : db };
  });
}

export function soundId(record?: NightRecord) {
  const key = Date.parse(record?.sleepStart ?? '');
  return Number.isFinite(key) ? String(key) : null;
}
