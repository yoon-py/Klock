import type { ViewProps } from 'react-native';

export type Movement = 'squat' | 'pushup' | 'dance' | 'pose';

export type PoseStatus = {
  tracked: boolean;
  moving: boolean;
  seconds: number;
  error?: 'camera' | 'model' | 'tracking';
};

export type MovementCameraProps = ViewProps & {
  movement: Movement;
  thresholds: Record<string, number>;
  active: boolean;
  onPose: (event: { nativeEvent: PoseStatus }) => void;
  onRep: () => void;
};
