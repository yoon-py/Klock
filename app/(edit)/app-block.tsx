import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBlockIcons, NativeAppBlock } from '../../modules/klock-app-block';
import { appBlockWindow, defaultAppBlock, isValidAppBlock, isValidScheduleBlockOverride, scheduleBlockOverride } from '../../src/app-block';
import { get, set, type AppBlock } from '../../src/store';
import { updateDraft, useDraft } from '../../src/store/draft';
import { fmtKo, fromMin, toMin } from '../../src/time';
import { klockColor as color, klockFont as font, klockRadius as radius } from '../../src/theme';

type Panel = 'start' | 'end' | 'apps';
const modes = [{ key: 'all', title: '모든 앱' }, { key: 'selected', title: '선택한 앱' }] as const;
const endModes = [{ key: 'afterAlarm', title: '알람 후' }, { key: 'fixed', title: '정해진 시간에' }] as const;

export default function AppBlockScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { alarm, schedule } = useDraft();
  const direct = from === 'sleep';
  const target = direct ? schedule : alarm ?? schedule;
  const forSchedule = target === schedule;
  const wakeTime = forSchedule ? schedule.wakeTime : alarm!.time;
  const [enabled, setEnabled] = useState(!!target.appBlock);
  const [block, setBlock] = useState(target.appBlock ?? defaultAppBlock);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [pending, setPending] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let mounted = true;
    NativeAppBlock?.authorizationStatus().then((status) => {
      if (mounted) setAuthorized(status === 'approved');
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const preview = appBlockWindow(block, wakeTime);
  const selection = block.mode === 'all' ? block.allowed : block.selected;
  const count = (selection?.apps ?? 0) + (selection?.categories ?? 0);
  const override = forSchedule && schedule.wakeTime === get('schedule').wakeTime ? get('wakeOnce') : null;
  const validOverride = isValidScheduleBlockOverride({ ...schedule, appBlock: block }, override);
  const valid = isValidAppBlock(block, wakeTime) && validOverride;
  const changedWindow = override && validOverride ? scheduleBlockOverride(block, wakeTime, override) : null;
  let end = preview.end;
  if (changedWindow && changedWindow.until > Date.now()) {
    const until = new Date(changedWindow.until);
    end = until.getHours() * 60 + until.getMinutes();
    if (until.getDate() !== new Date(changedWindow.from).getDate()) end += 1440;
  }

  async function authorize() {
    if (!NativeAppBlock) {
      Alert.alert('iPhone에서 이용할 수 있어요', '앱 차단은 스크린타임 권한이 포함된 Klock iOS 설치판이 필요해요.');
      return;
    }
    setPending(true);
    try {
      const status = await NativeAppBlock.authorize();
      if (status !== 'approved') throw new Error();
      setAuthorized(true);
      setEnabled(true);
    } catch {
      Alert.alert('스크린타임 권한을 확인해 주세요', '설정에서 Klock의 스크린타임 접근을 허용한 뒤 다시 시도해 주세요.');
    } finally {
      setPending(false);
    }
  }

  function save(value?: AppBlock) {
    if (direct) {
      set('schedule', { ...get('schedule'), appBlock: value });
      router.back();
      return;
    }
    updateDraft((draft) => {
      if (!draft.alarm) {
        draft.schedule.appBlock = value;
        return;
      }
      draft.alarm.appBlock = value;
      if (!value) {
        draft.alarm.appBlockFired = undefined;
        draft.alarm.appBlockOnceAt = undefined;
      }
    });
    router.back();
  }

  return (
    <SafeAreaView style={st.page} edges={['bottom']}>
      <View style={st.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={() => router.back()} style={st.back}>
          <SymbolView name="chevron.left" size={18} tintColor={color.textPrimary} weight="semibold" />
        </Pressable>
        <Text style={[font.cardTitle, st.primaryText]}>앱 차단</Text>
      </View>
      <ScrollView contentContainerStyle={st.content}>
        {!enabled ? (
          <>
            <View style={[st.introIcon, { backgroundColor: color.alarm + "26" }]}>
              <SymbolView name="lock.shield.fill" size={40} tintColor={color.alarm} />
            </View>
            <Text style={[font.sectionTitle, st.center, st.primaryText]}>잠들기 전, 방해되는 앱 잠그기</Text>
            <Text style={[font.body, st.center, st.secondaryText]}>밤에 차단을 시작하고, 아침에 정한 시각에 다시 열어요.</Text>
            <View style={st.card}>
              <Feature icon="moon.fill" label="차단을 시작할 시각 설정" />
              <Feature icon="sun.max" label="알람 기준 또는 정해진 시각에 해제" />
              <Feature icon="square.grid.2x2" label="차단하거나 허용할 앱 선택" />
            </View>
            <Button title="앱 차단 켜기" onPress={authorize} disabled={pending} busy={pending} />
          </>
        ) : (
          <>
            <View style={st.card}>
              <View style={st.timeline}>
                <View style={st.timeBox}>
                  <Text style={st.secondaryText}>차단 시작</Text>
                  <Text style={st.time}>{fmtKo(preview.start)}</Text>
                </View>
                <SymbolView name="arrow.right" size={19} tintColor={color.alarm} />
                <View style={[st.timeBox, { alignItems: 'flex-end' }]}>
                  <Text style={st.secondaryText}>차단 종료</Text>
                  <Text style={st.time}>{fmtKo(end)}</Text>
                  {end >= 1440 && <Text style={[st.nextDay, { color: color.alarm }]}>다음 날</Text>}
                </View>
              </View>
              <ConfigRow icon="moon.fill" title="시작" value={fmtKo(preview.start)} onPress={() => setPanel('start')} divider />
              <ConfigRow icon="sun.max" title="종료" value={block.end.kind === 'afterAlarm' ? `알람 후 ${block.end.minutes}분` : fmtKo(preview.end)} onPress={() => setPanel('end')} divider />
              <ConfigRow icon="square.grid.2x2" title="앱" value={block.mode === 'all' ? (count ? `전체 · ${count}개 허용` : '모든 앱') : (count ? `${count}개 항목` : '선택 필요')} onPress={() => setPanel('apps')} />
              {AppBlockIcons && authorized && selection && count > 0 && (
                <AppBlockIcons selection={selection.encoded} style={st.icons} />
              )}
            </View>
            {preview.duration < 15 || preview.duration >= 1440 ? (
              <Text style={st.secondaryText}>차단 시간은 15분 이상, 24시간 미만으로 설정해 주세요.</Text>
            ) : null}
            {!validOverride && <Text style={st.secondaryText}>이번 기상 시간에도 차단 시간이 15분 이상, 다음 차단 시작 전까지여야 해요.</Text>}
            {!authorized && <Button title="스크린타임 권한 연결" onPress={authorize} disabled={pending} busy={pending} />}
            <Button title="완료" disabled={!valid || !authorized} onPress={() => save(block)} />
            <Button title="앱 차단 끄기" onPress={() => save()} tone="danger" />
          </>
        )}
      </ScrollView>
      {panel && (
        <BlockPanel
          panel={panel}
          block={block}
          wakeTime={wakeTime}
         
          close={() => setPanel(null)}
          submit={(value) => { setBlock(value); setPanel(null); }}
        />
      )}
    </SafeAreaView>
  );
}

function BlockPanel({ panel, block, wakeTime, close, submit }: {
  panel: Panel; block: AppBlock; wakeTime: string; close: () => void; submit: (value: AppBlock) => void;
}) {
  const [local, setLocal] = useState(block);
  const [picking, setPicking] = useState(false);
  const selection = local.mode === 'all' ? local.allowed : local.selected;
  const count = (selection?.apps ?? 0) + (selection?.categories ?? 0);
  const end = local.end;
  const title = { start: '차단 시작', end: '차단 종료', apps: '차단 대상' }[panel];

  async function pick() {
    if (!NativeAppBlock) return;
    setPicking(true);
    try {
      const result = await NativeAppBlock.pick(selection?.encoded ?? null, local.mode === 'all');
      if (result) setLocal((value) => ({ ...value, [value.mode === 'all' ? 'allowed' : 'selected']: result }));
    } catch {
      Alert.alert('앱 선택 화면을 열 수 없어요', '스크린타임 권한을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setPicking(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={st.overlay}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="설정 닫기" onPress={close} />
        <SafeAreaView edges={['bottom']} style={st.panel}>
          <ScrollView contentContainerStyle={st.panelContent} bounces={false}>
            <View style={st.grabber} />
            <Text style={[font.sectionTitle, st.primaryText]}>{title}</Text>
            {panel === 'start' && (
              <Clock value={local.start} onChange={(start) => setLocal({ ...local, start })} />
            )}
            {panel === 'end' && (
              <>
                <Segments options={endModes} value={end.kind} onChange={(kind) => {
                  if (kind === end.kind) return;
                  setLocal({
                    ...local,
                    end: kind === 'afterAlarm'
                      ? { kind, minutes: 30 }
                      : { kind, time: fromMin(appBlockWindow(local, wakeTime).end) },
                  });
                }} />
                {end.kind === 'fixed' ? (
                  <Clock value={end.time} onChange={(time) => setLocal({ ...local, end: { kind: 'fixed', time } })} />
                ) : (
                  <View style={st.stepper}>
                    <Step icon="minus" label="5분 줄이기" disabled={end.minutes <= 0} onPress={() => setLocal({ ...local, end: { ...end, minutes: end.minutes - 5 } })} />
                    <Text style={st.minutes}>{end.minutes}분</Text>
                    <Step icon="plus" label="5분 늘리기" disabled={end.minutes >= 180} onPress={() => setLocal({ ...local, end: { ...end, minutes: end.minutes + 5 } })} />
                  </View>
                )}
              </>
            )}
            {panel === 'apps' && (
              <>
                <Segments options={modes} value={local.mode} onChange={(mode) => setLocal({ ...local, mode })} />
                <Text style={[font.body, st.secondaryText]}>{local.mode === 'all' ? '허용한 앱을 제외하고 차단해요.' : '여기서 고른 앱과 카테고리를 차단해요.'}</Text>
                <View style={[st.card, st.appCard]}>
                  <Text style={[font.cardTitle, st.primaryText]}>{local.mode === 'all' ? '차단 중에도 사용 가능' : '차단할 항목'}{count ? ` · ${count}개` : ''}</Text>
                  {AppBlockIcons && selection && count > 0 && <AppBlockIcons selection={selection.encoded} style={{ height: 36 }} />}
                  <Button title="앱 선택" icon="plus" tone="outline" onPress={pick} disabled={picking} busy={picking} />
                </View>
              </>
            )}
            <Button title="완료" onPress={() => submit(local)} disabled={picking} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function Clock({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const date = new Date();
  const minutes = toMin(value);
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return <DateTimePicker value={date} mode="time" display="spinner" themeVariant="dark" locale="ko-KR"
    onChange={(_, next) => { if (next) onChange(fromMin(next.getHours() * 60 + next.getMinutes())); }} />;
}

function Segments<T extends string>({ options, value, onChange }: {
  options: ReadonlyArray<{ key: T; title: string }>; value: T; onChange: (value: T) => void;
}) {
  return (
    <View style={st.segments}>
      {options.map(({ key, title }) => (
        <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === value }}
          onPress={() => onChange(key)} style={[st.segment, key === value && { backgroundColor: color.alarm + '26' }]}>
          <Text style={key === value ? [st.segmentActiveText, { color: color.alarm }] : st.secondaryText}>{title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function ConfigRow({ icon, title, value, onPress, divider }: {
  icon: SFSymbol; title: string; value: string; onPress: () => void; divider?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${value}`} onPress={onPress}
      style={[st.configRow, divider && st.divider]}>
      <SymbolView name={icon} size={17} tintColor={color.textSecondary} />
      <Text style={[st.primaryText, st.configTitle]}>{title}</Text>
      <Text style={st.secondaryText}>{value}</Text>
      <SymbolView name="chevron.right" size={12} tintColor={color.textDisabled} weight="semibold" />
    </Pressable>
  );
}

function Feature({ icon, label }: { icon: SFSymbol; label: string }) {
  return <View style={st.feature}><SymbolView name={icon} size={17} tintColor={color.alarm} /><Text style={st.primaryText}>{label}</Text></View>;
}

function Step({ icon, label, onPress, disabled }: { icon: 'minus' | 'plus'; label: string; onPress: () => void; disabled: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={[st.step, disabled && st.disabled]}><SymbolView name={icon} size={21} tintColor={color.textPrimary} weight="bold" /></Pressable>;
}

function Button({ title, icon, onPress, disabled, busy, tone = 'primary' }: {
  title: string; icon?: SFSymbol; onPress: () => void; disabled?: boolean; busy?: boolean; tone?: 'primary' | 'outline' | 'danger';
}) {
  const tint = tone === 'primary' ? '#000' : tone === 'danger' ? '#FF808B' : color.alarm;
  const content: ReactNode = busy ? <ActivityIndicator color={tint} /> : <Text style={[st.buttonText, { color: tint }]}>{title}</Text>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={disabled}
      style={[st.button, tone === 'primary' ? { backgroundColor: color.alarm } : st.outline, disabled && st.disabled]}>
      {icon && !busy && <SymbolView name={icon} size={16} tintColor={tint} weight="semibold" />}
      {content}
    </Pressable>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.background },
  header: { minHeight: 55, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', left: 14, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: color.card },
  configRow: { minHeight: 55, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 16 },
  configTitle: { flex: 1, fontSize: 17, fontWeight: '500' },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.separator },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 16 },
  card: { backgroundColor: color.card, borderColor: color.cardBorder, borderWidth: 1, borderRadius: radius.card, overflow: 'hidden' },
  introIcon: { alignSelf: 'center', marginTop: 22, marginBottom: 6, borderRadius: 23, width: 82, height: 82, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  primaryText: { color: color.textPrimary },
  secondaryText: { color: color.textSecondary },
  feature: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  timeline: { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.separator },
  timeBox: { flex: 1, gap: 5 },
  time: { fontSize: 23, fontWeight: '600', color: color.textPrimary, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  nextDay: { fontSize: 12 },
  icons: { height: 36, marginHorizontal: 16, marginBottom: 14 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' },
  panel: { maxHeight: '90%', backgroundColor: color.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderColor: color.cardBorder, borderWidth: 1 },
  panelContent: { gap: 17, paddingHorizontal: 18, paddingBottom: 18 },
  grabber: { alignSelf: 'center', marginTop: 8, width: 38, height: 4, borderRadius: 2, backgroundColor: color.textDisabled },
  segments: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: color.background, borderRadius: 14, borderWidth: 1, borderColor: color.cardBorder },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, borderRadius: 10, paddingHorizontal: 4 },
  segmentActiveText: { fontWeight: '600' },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 19 },
  step: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.cardPressed, borderColor: color.cardBorder, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  minutes: { fontSize: 38, fontWeight: '600', color: color.textPrimary, fontVariant: ['tabular-nums'] },
  appCard: { padding: 14, gap: 12, backgroundColor: color.cardPressed },
  button: { minHeight: 51, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, padding: 10 },
  outline: { backgroundColor: color.cardPressed, borderWidth: 1, borderColor: color.cardBorder },
  disabled: { opacity: 0.45 },
  buttonText: { fontSize: 16, fontWeight: '700' },
});
