import { useRef } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { BottomButtons, PushHeader } from '../../../src/components/sheet';
import { MOVEMENT } from '../../../src/config/thresholds';
import { MISSIONS } from '../../../src/missions';
import { draftMissions, useDraft, useDropIfAbandoned } from '../../../src/store/draft';
import { useSetting } from '../../../src/store';
import { startRun } from '../../../src/store/run';
import { klockColor } from '../../../src/theme';

export default function SimpleMissionSettings() {
  const { i, adding } = useLocalSearchParams<{ i: string; adding?: string }>();
  const index = Number(i);
  const mission = draftMissions(useDraft())[index];
  const [photos] = useSetting('photos');
  const saved = useRef(false);
  useDropIfAbandoned(index, adding === '1', () => saved.current);
  if (mission?.type !== 'pose' && mission?.type !== 'bed') return null;
  const info = MISSIONS[mission.type];
  const bed = mission.type === 'bed';
  const reference = bed ? photos.find((photo) => photo.id === mission.referencePhotoId) : undefined;
  const ready = !bed || !!reference;
  return (
    <View style={{ flex: 1, backgroundColor: klockColor.background }}>
      <PushHeader title={info.name} />
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 124, gap: 20 }}>
        <View style={{ height: 180, backgroundColor: info.bg, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
          {reference
            ? <Image accessibilityLabel="정리된 침대 기준 사진" source={{ uri: reference.uri }} style={{ width: '100%', height: '100%', borderRadius: 22 }} />
            : <SymbolView name={info.icon} size={84} tintColor={info.fg} />}
        </View>
        <Text style={{ color: klockColor.textPrimary, textAlign: 'center', fontSize: 22, fontWeight: '700', lineHeight: 31 }}>
          {mission.type === 'pose' ? `두 손을 어깨보다 높이 들고\n${MOVEMENT.poseHoldSec}초 동안 유지해 주세요.` : '이불과 베개를 정리한 침대를\n기준 사진으로 찍어 주세요.'}
        </Text>
        {bed && (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/mission/photo-cam', params: { i: index } })}
            style={{ backgroundColor: klockColor.card, borderRadius: 16, alignItems: 'center', padding: 15 }}>
            <Text style={{ color: klockColor.alarm, fontSize: 17, fontWeight: '600' }}>
              {reference ? '기준 사진 다시 찍기' : '기준 사진 찍기'}
            </Text>
          </Pressable>
        )}
      </ScrollView>
      <BottomButtons left={ready ? "미리보기" : undefined} onLeft={() => startRun([mission], { preview: true })} right="저장" rightDisabled={!ready} onRight={() => {
        saved.current = true;
        router.back();
      }} />
    </View>
  );
}
