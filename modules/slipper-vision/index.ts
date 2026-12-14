// 사진 비교와 동작 인식은 iOS 기기 안에서 처리해요.
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { MovementCameraProps } from './movement';

type SlipperVision = {
  photoDistance(a: string, b: string): Promise<number>;
};

const vision = requireOptionalNativeModule<SlipperVision>('SlipperVision');
export default vision;

export const MovementCamera = vision ? requireNativeView<MovementCameraProps>('SlipperVision') : null;
