import Storage from 'expo-sqlite/kv-store';
import * as SQLite from 'expo-sqlite';
import type { WakeCompletion } from './mission-history';
import type { NightRecord } from './types';

const db = SQLite.openDatabaseSync('slipper.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS nights (date TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS wake_completions (occurrence TEXT PRIMARY KEY, day TEXT NOT NULL, data TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS wake_completions_day ON wake_completions(day);
`);

export const readSetting = (key: string) => Storage.getItemSync(key);
export const writeSetting = (key: string, value: string) => Storage.setItemSync(key, value);

export function saveNightRecord(night: NightRecord) {
  db.runSync('INSERT OR REPLACE INTO nights (date, data) VALUES (?, ?)', night.date, JSON.stringify(night));
}

export function readNightRecords(limit: number): NightRecord[] {
  return db
    .getAllSync<{ data: string }>('SELECT data FROM nights ORDER BY date DESC LIMIT ?', limit)
    .map((row) => JSON.parse(row.data));
}

export function saveWakeCompletion(completion: WakeCompletion) {
  db.runSync('INSERT OR IGNORE INTO wake_completions (occurrence, day, data) VALUES (?, ?, ?)',
    completion.occurrence, completion.day, JSON.stringify(completion));
}

export function readWakeDays() {
  return db.getAllSync<{ day: string }>('SELECT DISTINCT day FROM wake_completions').map(({ day }) => day);
}

export function readWakeCompletions(from: string, to: string): WakeCompletion[] {
  return db.getAllSync<{ data: string }>(
    'SELECT data FROM wake_completions WHERE occurrence >= ? AND occurrence < ? ORDER BY occurrence',
    from, to,
  ).map(({ data }) => JSON.parse(data));
}
