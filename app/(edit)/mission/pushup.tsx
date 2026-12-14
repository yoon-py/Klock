import { MissionCount } from '../../../src/components/MissionCount';

const VALUES = [3, 5, 10, 15, 20] as const;

export default function PushupSettings() {
  return (
    <MissionCount
      title="팔굽혀펴기"
      headline={'한쪽 팔이 카메라에 보이게 해 주세요.\n무릎을 대고 해도 돼요.'}
      icon="figure.strengthtraining.traditional"
      values={VALUES}
      unit="회"
      read={(m) => m.type === 'pushup' ? m.count : 5}
      write={(count) => ({ type: 'pushup', count })}
    />
  );
}
