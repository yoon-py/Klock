import assert from 'node:assert/strict';
import { dayKey, goalFor, recentSleepDebt, shiftDay, sleepFor, soundBins, watchNights } from '../src/sleep-report.ts';

const day = '2026-11-27';
const at = (value) => new Date(value).getTime();
const sample = (start, end, stage, source = 'watch') => ({ start: at(start), end: at(end), stage, source });
const overview = watchNights([
  sample('2026-11-26T23:00', '2026-11-27T01:00', 'core'),
  sample('2026-11-26T23:00', '2026-11-27T01:00', 'asleep'),
  sample('2026-11-27T01:15', '2026-11-27T01:30', 'awake'),
  sample('2026-11-27T01:30', '2026-11-27T06:00', 'deep'),
  sample('2026-11-27T01:30', '2026-11-27T06:00', 'deep', 'second-watch'),
  sample('2026-11-27T15:00', '2026-11-27T16:00', 'core'),
]);
const watch = overview.get(day);
assert.equal(watch.minutes, 390);
assert.deepEqual(watch.stages.map(({ stage }) => stage), ['core', 'awake', 'deep']);
assert.equal(dayKey(new Date(watch.end)), day);
assert.equal(shiftDay('2026-12-01', -1), '2026-11-30');

const night = { date: day, sleepStart: '2026-11-26T22:30', alarmAt: '2026-11-27T07:00', goalMinutes: 510, sounds: [], emergencyUnlocks: [] };
const goals = [{ from: day, minutes: 420, band: '18-60' }];
assert.equal(goalFor(day, [], night), null);
assert.equal(goalFor(day, goals, { ...night, reportGoalMinutes: 480 }), 480);
assert.equal(sleepFor(night, undefined).minutes, 510);
assert.equal(sleepFor(night, watch).minutes, 390);
const manual = { ...night, manualSleep: { start: at('2026-11-27T00:00'), end: at('2026-11-27T07:30') } };
assert.equal(sleepFor(manual, watch).minutes, 450);
assert.deepEqual(recentSleepDebt(day, [night], new Map(), goals).map((item) => item.shortfall), Array(7).fill(null));
assert.equal(recentSleepDebt(day, [night], overview, goals).at(-1).shortfall, 30);
assert.equal(recentSleepDebt(day, [manual], overview, goals).at(-1).shortfall, 0);

const sound = {
  levels: [
    { at: 0, db: -30, count: 10 },
    { at: 10_000, db: -30, count: 10 },
    { at: 130_000, db: -60, count: 10 },
  ],
  playback: [{ start: 120_000, end: 180_000 }],
};
const bins = soundBins(sound, 0, 180_000);
assert.deepEqual(bins.map(({ db, playback }) => [db, playback]), [[-30, false], [null, false], [null, true]]);
console.log('Sleep report calculations passed.');
