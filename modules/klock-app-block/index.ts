import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ViewProps } from 'react-native';

export type AppBlockSelection = { encoded: string; apps: number; categories: number };
export type AppBlockAuthorization = 'approved' | 'denied' | 'notDetermined';

export const NativeAppBlock = requireOptionalNativeModule<{
  authorizationStatus(): Promise<AppBlockAuthorization>;
  authorize(): Promise<AppBlockAuthorization>;
  pick(value: string | null, all: boolean): Promise<AppBlockSelection | null>;
  activeUntil(alarmId: string): Promise<number | null>;
  sync(json: string): Promise<boolean>;
}>('KlockAppBlock');

export const AppBlockIcons = NativeAppBlock
  ? requireNativeView<ViewProps & { selection: string }>('KlockAppBlock')
  : null;
