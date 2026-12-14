export type SoundLevel = '매우 조용함' | '조용함' | '보통' | '큼';

/**
 * dBFS is relative to the microphone's digital maximum. These bands are for
 * readable in-app feedback and must not be presented as calibrated room dB.
 */
export function soundLevel(dbfs: number): SoundLevel {
  if (dbfs <= -65) return '매우 조용함';
  if (dbfs <= -50) return '조용함';
  if (dbfs <= -35) return '보통';
  return '큼';
}
