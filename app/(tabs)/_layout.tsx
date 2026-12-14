import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform, StyleSheet, type ColorValue } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { klockColor, klockRadius, klockSpace } from '../../src/theme';

const tabs = [
  { route: 'index', icon: 'alarm', sf: 'alarm.fill', md: 'alarm', title: '알람', tint: klockColor.alarm },
  { route: 'sleep', icon: 'sleep', sf: 'bed.double.fill', md: 'bed', title: '수면', tint: klockColor.sleep },
  { route: 'report', icon: 'report', sf: 'chart.bar.fill', md: 'bar_chart', title: '리포트', tint: klockColor.report },
  { route: 'profile', icon: 'profile', sf: 'person.fill', md: 'person', title: '프로필', tint: klockColor.profile },
] as const;

export default function TabsLayout() {
  if (Platform.OS === 'web') return <WebTabs />;

  return (
    <NativeTabs
      iconColor={klockColor.tabInactive}
      labelStyle={{ color: klockColor.tabInactive, fontSize: 11, fontWeight: '600' }}
      disableTransparentOnScrollEdge
      blurEffect="systemUltraThinMaterialDark"
      shadowColor="rgba(255,255,255,0.14)"
      minimizeBehavior="never">
      {tabs.map(({ route, sf, md, title, tint }) => (
        <NativeTabs.Trigger key={route} name={route}>
          <NativeTabs.Trigger.Icon sf={sf} md={md} selectedColor={tint} />
          <NativeTabs.Trigger.Label selectedStyle={{ color: tint }}>{title}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

function WebTabIcon({ name, tint }: { name: typeof tabs[number]['icon']; tint: ColorValue }) {
  if (name === 'alarm') {
    return (
      <Svg width={25} height={25} viewBox="0 0 24 24">
        <G fill={tint}>
          <Path d="M5.6 2.6a1 1 0 0 1 .1 1.4L3.6 6.2a1 1 0 1 1-1.5-1.3l2.1-2.2a1 1 0 0 1 1.4-.1zm12.8 0a1 1 0 0 0-.1 1.4l2.1 2.2a1 1 0 1 0 1.5-1.3l-2.1-2.2a1 1 0 0 0-1.4-.1z" />
          <Path fillRule="evenodd" d="M12 4.6a8.4 8.4 0 0 1 6.1 14.2l1.4 1.4a1 1 0 0 1-1.4 1.4l-1.6-1.6a8.4 8.4 0 0 1-9 0l-1.6 1.6a1 1 0 0 1-1.4-1.4l1.4-1.4A8.4 8.4 0 0 1 12 4.6Zm1 4a1 1 0 0 0-2 0v4H8a1 1 0 0 0 0 2h4a1 1 0 0 0 1-1V8.6Z" />
        </G>
      </Svg>
    );
  }
  if (name === 'sleep') {
    return (
      <Svg width={28} height={25} viewBox="0 0 28 24">
        <G fill={tint}>
          <Rect x="1.5" y="11" width="25" height="7" rx="2" />
          <Rect x="1.5" y="17" width="3" height="5" rx="1" />
          <Rect x="23.5" y="17" width="3" height="5" rx="1" />
          <Path d="M4 5.2A3.2 3.2 0 0 1 7.2 2h13.6A3.2 3.2 0 0 1 24 5.2V11H4V5.2Zm3.1.8A1.6 1.6 0 0 0 5.5 7.6V11h7V7.6A1.6 1.6 0 0 0 10.9 6H7.1Zm10 0a1.6 1.6 0 0 0-1.6 1.6V11h7V7.6A1.6 1.6 0 0 0 20.9 6h-3.8Z" />
        </G>
      </Svg>
    );
  }
  if (name === 'report') {
    return (
      <Svg width={25} height={25} viewBox="0 0 24 24">
        <Rect x="2" y="13" width="5" height="8" rx="1.5" fill={tint} />
        <Rect x="9.5" y="8" width="5" height="13" rx="1.5" fill={tint} />
        <Rect x="17" y="3" width="5" height="18" rx="1.5" fill={tint} />
      </Svg>
    );
  }
  return (
    <Svg width={25} height={25} viewBox="0 0 24 24">
      <Path fill={tint} d="M12 12a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4Zm0 1.8c-5.2 0-8.2 2.7-8.2 6.3 0 .7.5 1.3 1.2 1.3h14c.7 0 1.2-.6 1.2-1.3 0-3.6-3-6.3-8.2-6.3Z" />
    </Svg>
  );
}

function WebTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: 'bottom',
        tabBarInactiveTintColor: klockColor.tabInactive,
        tabBarLabelStyle: web.label,
        tabBarItemStyle: web.item,
        tabBarStyle: web.bar,
      }}>
      {tabs.map(({ route, icon, title, tint }) => (
        <Tabs.Screen key={route} name={route} options={{
          title,
          tabBarActiveTintColor: tint,
          tabBarActiveBackgroundColor: tint + '29',
          tabBarIcon: ({ color }) => <WebTabIcon name={icon} tint={color} />,
        }} />
      ))}
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}

const web = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: klockSpace.webTabBottom,
    height: klockSpace.webTabHeight,
    padding: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: klockRadius.tabBar,
    backgroundColor: 'rgba(28,28,31,0.76)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  item: { borderRadius: 29, overflow: 'hidden' },
  label: { fontSize: 12, lineHeight: 14, fontWeight: '600', marginTop: 1 },
});
