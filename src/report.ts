// 리포트 계산 (SPEC 6.17). 폰으로 정확히 남는 것만: 잔 시간, 이번 주, 일어나기, 밤사이 소리
import { SCHEDULE_ALARM_ID } from './app-block';
import { readWakeCompletions } from './store/persistence';
import { getNights, type NightRecord } from './store';
import { toMin } from './time';

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const atDate = (date: string, hhmm: string) => {
  const [y, m, d] = date.split('-').map(Number), t = toMin(hhmm);
  return new Date(y, m - 1, d, Math.floor(t / 60), t % 60);
};

/** 수면 기록 시간(분): 시작 버튼을 누른 시각부터 저장된 종료 시각까지. */
export function sleptMin(n: NightRecord) {
  const endedAt = n.sleepEnd || n.alarmAt;
  if (!n.sleepStart || !endedAt) return null;
  const end = new Date(endedAt);
  const m = Math.round((end.getTime() - new Date(n.sleepStart).getTime()) / 60_000);
  return end.getTime() >= new Date(n.sleepStart).getTime() ? m : null;
}
/** 일어나기(초): 알람 → 미션 완료 */
export function wakeSec(n: NightRecord) {
  if (!n.alarmAt || !n.missionDoneAt) return null;
  return Math.round((new Date(n.missionDoneAt).getTime() - new Date(n.alarmAt).getTime()) / 1000);
}

export function wakeRecords(first: string, last: string) {
  const end = atDate(last, '00:00');
  end.setDate(end.getDate() + 1);
  const occurrencePrefix = SCHEDULE_ALARM_ID + '@';
  const records = new Map<string, { seconds: number; count: number }>();
  for (const record of readWakeCompletions(occurrencePrefix + atDate(first, '00:00').toISOString(), occurrencePrefix + end.toISOString())) {
    const alarm = new Date(record.occurrence.slice(occurrencePrefix.length));
    const seconds = Math.round((record.finishedAt - alarm.getTime()) / 1000);
    if (!Number.isFinite(seconds) || seconds < 0 || record.missions.length === 0) continue;
    records.set(ymd(alarm), { seconds, count: record.missions.length });
  }
  return records;
}

export const nightOf = (date: string) => getNights(60).find((n) => n.date === date);

/** 이번 주(월~일) 날짜 7개 */
export function weekDates(of: Date) {
  const monday = new Date(of);
  monday.setDate(of.getDate() - ((of.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return ymd(d); });
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
export function weekStats(of: Date) {
  const nights = getNights(60);
  const dates = weekDates(of);
  const completions = wakeRecords(dates[0], dates[6]);
  const days = dates.map((date) => {
    const n = nights.find((x) => x.date === date);
    const completion = completions.get(date);
    return {
      date,
      slept: n ? sleptMin(n) : null,
      wake: completion?.seconds ?? (n ? wakeSec(n) : null),
      missions: completion?.count,
      goal: n?.goalMinutes ?? null,
    };
  });
  return {
    days,
    avgSlept: avg(days.flatMap((d) => (d.slept !== null ? [d.slept] : []))),
    avgWake: avg(days.flatMap((d) => (d.wake !== null ? [d.wake] : []))),
  };
}
