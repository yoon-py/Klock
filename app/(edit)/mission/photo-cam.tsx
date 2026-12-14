// 사진 등록 카메라 (디자인 MissionPhotoCam)
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import { CloseButton, PermissionOff, TipCard, useCamera } from '../../../src/components/CameraBits';
import { get, set } from '../../../src/store';
import { draftMissions, getDraft, setDraftMissions, useDraft } from '../../../src/store/draft';
import { keepPhoto } from '../../../src/files';

export default function PhotoCam() {
  const i = Number(useLocalSearchParams<{ i: string }>().i ?? 0);
  const list = draftMissions(useDraft());
  const bed = list[i]?.type === 'bed';
  const granted = useCamera();
  const cam = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  if (!granted) return <PermissionOff />;

  const shoot = async () => {
    if (busy || !ready || !cam.current) return;
    setBusy(true);
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.7 });
      if (!pic?.uri) throw new Error('No photo');
      try {
        const next = draftMissions(getDraft()).slice();
        const mission = next[i];
        if (mission?.type !== 'photo' && mission?.type !== 'bed') return;
        const id = String(Date.now());
        const uri = await keepPhoto(pic.uri, 'photo-' + id);
        set('photos', [...get('photos'), { id, uri }]);
        next[i] = mission.type === 'bed'
          ? { ...mission, referencePhotoId: id }
          : { ...mission, photoIds: [...mission.photoIds, id] };
        setDraftMissions(next);
        router.back();
      } finally {
        try { new File(pic.uri).delete(); } catch {}
      }
    } catch {
      Alert.alert('사진을 저장할 수 없어요', '카메라를 다시 확인한 뒤 찍어 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} onMountError={() => setReady(false)} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 104, backgroundColor: 'rgba(0,0,0,0.55)' }} />
      <CloseButton />
      <TipCard
        text={bed ? '이불과 베개를 정리한 뒤\n침대가 잘 보이게 찍으세요' : '일어나서 할 일과 관련된\n물건이나 장소를 찍으세요'}
        icons={bed ? ['bed.double.fill'] : ['sink.fill', 'shower.fill', 'mug.fill']}
      />
      <Pressable accessibilityLabel="찍기" disabled={busy || !ready} onPress={shoot} style={st.shutter}>
        <View style={{ flex: 1, borderRadius: 40, backgroundColor: '#FFF' }} />
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  shutter: { position: 'absolute', bottom: 42, alignSelf: 'center', width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#FFF', padding: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
});
