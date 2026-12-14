import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Image, Pressable, StyleSheet, Text, View, type PressableProps, type ViewStyle } from 'react-native';
import { klockColor, klockFont, klockGradient, klockRadius } from '../theme';

const klockSymbol = require('../../assets/brand/klock-symbol.png');

export function KlockLogo({ size = 37 }: { size?: number }) {
  return <Image source={klockSymbol} resizeMode="contain" style={{ width: size, height: size }} />;
}

export function PageHeader({ title, icon = <KlockLogo /> }: { title: string; icon?: ReactNode }) {
  return (
    <View style={s.header}>
      {icon}
      <Text style={s.headerTitle}>{title}</Text>
    </View>
  );
}

export function SurfaceCard({ children, style }: { children: ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function BrandFab({ onPress, accessibilityLabel }: Pick<PressableProps, 'onPress' | 'accessibilityLabel'>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [s.fab, pressed && s.fabPressed]}>
      <BrandGradient />
      <View pointerEvents="none">
        <Svg width={28} height={28} viewBox="0 0 28 28">
          <Path d="M14 2.5v23M2.5 14h23" stroke="#000000" strokeWidth={4.5} strokeLinecap="round" />
        </Svg>
      </View>
    </Pressable>
  );
}

export function BrandGradient() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={klockGradient.brand}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={StyleSheet.absoluteFill}
    />
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 56 },
  headerTitle: { ...klockFont.pageTitle, color: klockColor.textPrimary },
  card: {
    borderRadius: klockRadius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: klockColor.cardBorder,
    backgroundColor: klockColor.card,
    overflow: 'hidden',
  },
  fab: {
    width: 68,
    height: 68,
    borderRadius: klockRadius.floatingButton,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: klockColor.alarm,
    overflow: 'hidden',
  },
  fabPressed: { transform: [{ scale: 0.96 }], opacity: 0.9 },
});
