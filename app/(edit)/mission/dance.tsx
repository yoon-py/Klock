import { MissionCount } from '../../../src/components/MissionCount';

const VALUES = [10, 15, 20, 30, 45, 60] as const;

export default function DanceSettings() {
  return (
    <MissionCount
      title="댄스"
      headline={'카메라 앞에서 원하는 대로 춤춰요.\n움직이는 동안만 시간이 줄어요.'}
      icon="music.note"
      values={VALUES}
      unit="초"
      read={(m) => m.type === 'dance' ? m.seconds : 20}
      write={(seconds) => ({ type: 'dance', seconds })}
    />
  );
}
