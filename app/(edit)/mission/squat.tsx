import { MissionCount } from '../../../src/components/MissionCount';

const COUNTS = [5, 10, 15, 20, 25, 30] as const;

export default function SquatSettings() {
  return (
    <MissionCount
      title="스쿼트"
      headline={'엉덩이와 한쪽 무릎이 보이게\n가볍게 앉았다 일어나세요'}
      icon="figure.cross.training"
      values={COUNTS}
      unit="회"
      read={(m) => (m.type === 'squat' ? m.count : 10)}
      write={(count) => ({ type: 'squat', count })}
    />
  );
}
