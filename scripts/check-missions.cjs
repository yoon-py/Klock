const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const ts = require('typescript');

process.chdir(join(__dirname, '..'));

function loadTS(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (name) => {
    assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
    return dependencies[name];
  });
  return exports;
}

const results = new Map();
const history = loadTS('src/store/mission-history.ts', {
  './persistence': {
    saveWakeCompletion: (item) => results.set(item.occurrence, results.get(item.occurrence) ?? item),
    readWakeDays: () => [...results.values()].map(({ day }) => day),
  },
});
const routes = [];
let cleanups = 0;
let paused = 0;
const run = loadTS('src/store/run.ts', {
  'expo-router': { router: { push: (p) => routes.push(p), replace: (p) => routes.push(p), dismissTo: (p) => routes.push(p), back: () => routes.push('back') } },
  'expo-audio': {
    createAudioPlayer: () => ({ play() {}, pause() { paused++; }, remove() {} }),
    setAudioModeAsync() {},
  },
  './index': { get: () => ({ wakeSound: 'dawn_bell', volume: 0.9, gentleWake: true }) },
  '../sounds': { wakeSoundFile() {} },
  './mission-history': history,
  '../app-block': { SCHEDULE_ALARM_ID: 'schedule' },
});

const missions = [{ type: 'squat', count: 5 }, { type: 'dance', seconds: 20 }, { type: 'pose' }];
const complete = () => {
  const advance = run.resolveMission(run.getMissionAttempt(), true);
  assert.equal(typeof advance, 'function');
  assert.equal(run.resolveMission(run.getMissionAttempt(), true), undefined);
  advance();
};

run.startRun(missions, { preview: false, occurrence: 'skip', onDone: () => cleanups++ });
run.goMission();
complete();
assert.equal(routes.at(-1), '/run/pose-camera');
const retry = run.getMissionAttempt();
run.backToAlarm();
run.goMission();
assert.equal(run.getRun().index, 1);
assert.equal(run.resolveMission(retry, true), undefined);
run.skipRun();
assert.equal(cleanups, 1);
assert.equal(paused, 1);
assert.equal(routes.at(-1), '/run/done');
assert.deepEqual(run.getRun().completed, ['squat']);
assert.equal(run.getRun().skipped, true);
assert.equal(results.size, 0);

run.startRun(missions, { preview: false, occurrence: 'completed', onDone: () => cleanups++ });
run.goMission();
complete();
complete();
const showFinal = run.resolveMission(run.getMissionAttempt(), true);
assert.equal(cleanups, 2, 'Alarm cleanup runs when the last mission is resolved');
assert.deepEqual(results.get('completed').missions, ['squat', 'dance', 'pose']);
showFinal();
assert.equal(routes.at(-1), '/run/done');

run.startRun(missions.slice(0, 1), { preview: true, occurrence: 'preview', onDone: () => cleanups++ });
run.goMission();
complete();
assert.equal(cleanups, 2);
assert.equal(results.size, 1);

run.startRun(missions, { preview: false, occurrence: 'before-start', onDone: () => cleanups++ });
run.skipRun();
assert.equal(run.getRun().firstMissionAt, null);
assert.equal(cleanups, 3);
assert.equal(results.size, 1);

const at = new Date(2026, 10, 27, 7).getTime();
for (const occurrence of ['first', 'second', 'first']) {
  history.recordWake({ occurrence, startedAt: at, finishedAt: at + 5000, missions: ['walk'] });
}
const week = history.wakeWeek(at, new Set(['2026-11-27', '2026-11-26', '2026-11-24']));
assert.equal(week.recent.length, 7);
assert.equal(week.streak, 2);
assert.equal(week.recent.filter(({ done }) => done).length, 3);
assert.equal(results.size, 3, 'The same alarm occurrence can only be recorded once');
const { MISSIONS, MISSION_GROUPS } = loadTS('src/missions.ts', {
  './config/thresholds': loadTS('src/config/thresholds.ts'),
  './time': loadTS('src/time.ts'),
});
const selectable = MISSION_GROUPS.flatMap(({ types }) => types);
assert.deepEqual(selectable.slice().sort(), Object.keys(MISSIONS).sort(), 'Every implemented mission is selectable once');

const occurrence = 'schedule@' + new Date(at).toISOString();
run.startRun([], { preview: false, occurrence, alarmId: 'schedule' });
run.goMission();
run.closeRun();
assert.deepEqual(routes.at(-1), { pathname: '/report', params: { date: history.localDay(new Date(at)) } });
run.startRun([], { preview: true, occurrence, alarmId: 'schedule' });
run.closeRun();
assert.equal(routes.at(-1), 'back');
run.startRun([], { preview: false, occurrence, alarmId: 'extra' });
run.closeRun();
assert.equal(routes.at(-1), 'back');

console.log('Alarm completion, Skip, preview and streak checks passed.');

const { MOVEMENT } = loadTS('src/config/thresholds.ts');
const temp = mkdtempSync(join(tmpdir(), 'klock-motion-check-'));
try {
  const binary = join(temp, 'check');
  execFileSync('swiftc', ['modules/slipper-vision/ios/SquatView.swift', 'scripts/check-movements.swift', '-o', binary], { stdio: 'inherit' });
  process.stdout.write(execFileSync(binary, { input: JSON.stringify(MOVEMENT) }));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
