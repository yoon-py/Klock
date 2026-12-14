import { prepareAppBlock } from '../../src/app-block';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StatusBar } from 'expo-status-bar';
import Svg, { G, Rect } from 'react-native-svg';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandFab, PageHeader, SurfaceCard } from '../../src/components/klock';
import { Switch } from '../../src/components';
import '../../src/components/alarm-switch.css';
import { useSetting, type ExtraAlarm } from '../../src/store';
import { startAlarmDraft, startPlanDraft } from '../../src/store/draft';
import { repeatKo, splitKo, toMin } from '../../src/time';
import { klockColor, klockFont, klockRadius, klockSpace } from '../../src/theme';

export default function AlarmTab() {
  const [schedule] = useSetting('schedule');
  const [alarms, setAlarms] = useSetting('alarms');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const openPlan = () => { startPlanDraft(); router.push('/plan'); };
  const openAlarm = (id?: string) => { startAlarmDraft(id); router.push('/alarm'); };
  const horizontal = width < 360 ? 12 : klockSpace.screen;
  const compact = width < 390;
  const fabBottom = Platform.OS === 'web'
    ? klockSpace.webTabBottom + klockSpace.webTabHeight + klockSpace.floatingButtonGap
    : Platform.OS === 'ios'
      // The native tab navigator includes its bar in this screen's bottom safe area.
      ? Math.max(insets.bottom, 72) + klockSpace.floatingButtonGap
      : Math.max(insets.bottom, 12) + 82;

  return (
    <View style={st.screen}>
      <StatusBar style="light" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[st.page, { paddingHorizontal: horizontal }]}>
        <View style={st.headerInset}><PageHeader title="알람" /></View>

        <SurfaceCard style={compact ? [st.sleepCard, st.compactSleepCard] : st.sleepCard}>
          <View style={st.sleepTitleRow}>
            {Platform.OS === 'web'
              ? <WebBedIcon tint={klockColor.sleep} />
              : <SymbolView name="bed.double.fill" size={25} tintColor={klockColor.sleep} />}
            <Text style={st.sleepTitle}>수면 | 기상</Text>
          </View>

          <View style={st.scheduleRow}>
            <View style={st.scheduleCopy}>
              {schedule.enabled
                ? <BigTime min={toMin(schedule.wakeTime)} enabled size={compact ? "compactHero" : "hero"} />
                : <Text style={st.noSchedule}>알람 없음</Text>}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="수면 및 기상 일정 변경"
              onPress={openPlan}
              style={({ pressed }) => [st.change, pressed && st.pressed]}>
              <Text style={st.changeText}>변경</Text>
              {Platform.OS !== 'web'
                ? <SymbolView name="chevron.right" size={14} tintColor={klockColor.sleep} weight="bold" />
                : <Text style={st.chevron}>›</Text>}
            </Pressable>
          </View>
          {schedule.enabled && <Text style={st.scheduleMeta}>매일 · {schedule.bedtime}에 잠들어요</Text>}
        </SurfaceCard>

        <Text style={st.sectionTitle}>일반 알람</Text>
        {alarms.length > 0 ? (
          <SurfaceCard>
            {alarms.map((alarm, index) => (
              <View key={alarm.id}>
                <AlarmRow
                  alarm={alarm}
                  onPress={() => openAlarm(alarm.id)}
                  onToggle={(enabled) => setAlarms(alarms.map((item) => (item.id === alarm.id ? prepareAppBlock({ ...item, enabled, appBlockFired: undefined }, item) : item)))}
                  onDelete={() => setAlarms(alarms.filter((item) => item.id !== alarm.id))}
                />
                {index < alarms.length - 1 ? <View style={st.separator} /> : null}
              </View>
            ))}
          </SurfaceCard>
        ) : null}
      </ScrollView>

      <View pointerEvents="box-none" style={[st.fabPosition, { right: horizontal + 7, bottom: fabBottom }]}>
        <BrandFab accessibilityLabel="알람 추가" onPress={() => openAlarm()} />
      </View>
    </View>
  );
}

function WebBedIcon({ tint }: { tint: string }) {
  return (
    <Svg width={29} height={21} viewBox="0 0 29 21">
      <G fill={tint}>
        <Rect x="1" y="10" width="27" height="6" rx="1.8" />
        <Rect x="1" y="15" width="3" height="5" rx="1" />
        <Rect x="25" y="15" width="3" height="5" rx="1" />
        <Rect x="3" y="2" width="23" height="9" rx="2.5" fill="none" stroke={tint} strokeWidth="2.3" />
        <Rect x="6" y="6" width="7" height="4.5" rx="1.5" />
        <Rect x="16" y="6" width="7" height="4.5" rx="1.5" />
      </G>
    </Svg>
  );
}

function BigTime({ min, enabled, size }: { min: number; enabled: boolean; size: 'hero' | 'compactHero' | 'row' }) {
  const { ap, t } = splitKo(min);
  const tint = enabled ? klockColor.textPrimary : klockColor.textDisabled;
  return (
    <View style={st.timeRow}>
      <Text style={[st.meridiem, size !== 'hero' && st.rowMeridiem, { color: tint }]}>{ap}</Text>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        minimumFontScale={0.84}
        style={[st.time, size === 'row' && st.rowTime, size === 'compactHero' && st.compactHeroTime, { color: tint }]}>{t}</Text>
    </View>
  );
}

function AlarmRow({ alarm, onPress, onToggle, onDelete }: {
  alarm: ExtraAlarm;
  onPress: () => void;
  onToggle: (value: boolean) => void;
  onDelete: () => void;
}) {
  return (
    <Swipeable
      overshootRight={false}
      renderRightActions={() => (
        <Pressable accessibilityLabel="알람 삭제" onPress={onDelete} style={st.delete}>
          <Text style={st.deleteText}>삭제</Text>
        </Pressable>
      )}>
      <View style={st.alarmRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${alarm.time} 알람 편집`}
          onPress={onPress}
          style={({ pressed }) => [st.alarmBody, pressed && st.pressed]}>
          <BigTime min={toMin(alarm.time)} enabled={alarm.enabled} size="row" />
          <Text style={st.alarmMeta}>
            {(alarm.label || '알람') + ', ' + repeatKo(alarm.repeat)}
          </Text>
        </Pressable>
        <View style={st.switchSlot}>
          <Switch
            value={alarm.enabled}
            trackColor={{ true: klockColor.alarm, false: klockColor.alarmSwitchOff }}
            ios_backgroundColor={klockColor.alarmSwitchOff}
            thumbColor="#FFFFFF"
            {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
            style={Platform.OS === 'web' ? st.webSwitch : st.nativeSwitch}
            testID="alarm-row-switch"
            onValueChange={onToggle}
            accessibilityLabel={`${alarm.time} 알람 ${alarm.enabled ? '끄기' : '켜기'}`}
          />
        </View>
      </View>
    </Swipeable>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: klockColor.background },
  page: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingTop: Platform.OS === 'ios' ? 12 : 18,
    paddingBottom: klockSpace.tabClearance + 48,
  },
  headerInset: { paddingLeft: 11 },
  sleepCard: { marginTop: Platform.OS === 'ios' ? 14 : 30, padding: klockSpace.card, minHeight: 175 },
  compactSleepCard: { paddingVertical: 16, minHeight: 154 },
  sleepTitleRow: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 13 },
  sleepTitle: { ...klockFont.cardTitle, color: klockColor.textPrimary },
  scheduleRow: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  scheduleCopy: { flex: 1, minWidth: 0, justifyContent: 'center' },
  scheduleMeta: { ...klockFont.body, marginTop: 7, color: klockColor.textSecondary },
  noSchedule: { fontSize: 38, lineHeight: 48, fontWeight: '300', color: klockColor.textDisabled, letterSpacing: -1 },
  change: {
    minHeight: 37,
    paddingHorizontal: 15,
    borderRadius: klockRadius.button,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#45454A',
    backgroundColor: '#2A2A2E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  changeText: { fontSize: 16, fontWeight: '700', color: klockColor.sleep },
  chevron: { marginTop: -2, fontSize: 29, lineHeight: 30, fontWeight: '500', color: klockColor.sleep },
  sectionTitle: { ...klockFont.sectionTitle, marginTop: 22, marginBottom: 9, marginLeft: 11, color: klockColor.textPrimary },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', minWidth: 0 },
  meridiem: { ...klockFont.meridiem, marginRight: 6 },
  time: { ...klockFont.time, flexShrink: 1 },
  rowMeridiem: { fontSize: 24, lineHeight: 31, marginRight: 5 },
  compactHeroTime: { fontSize: 56, lineHeight: 60 },
  rowTime: { fontSize: 42, lineHeight: 46, letterSpacing: -1.3 },
  alarmRow: { minHeight: 83, flexDirection: 'row', alignItems: 'stretch', backgroundColor: klockColor.card },
  alarmBody: { flex: 1, minWidth: 0, paddingLeft: klockSpace.card, paddingVertical: 5, paddingRight: 78, justifyContent: 'center' },
  alarmMeta: { ...klockFont.body, marginTop: 2, color: klockColor.textSecondary },
  webSwitch: { width: 58, height: 29 },
  nativeSwitch: { transform: [{ scaleX: 0.92 }, { scaleY: 1.1 }] },
  switchSlot: { position: 'absolute', top: 0, right: klockSpace.card, bottom: 0, justifyContent: 'center', alignItems: 'flex-end' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: klockSpace.card, marginRight: klockSpace.card, backgroundColor: klockColor.separator },
  delete: { width: 86, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  fabPosition: { position: 'absolute' },
  pressed: { opacity: 0.62 },
});
