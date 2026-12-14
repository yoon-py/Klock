import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PermissionOff, useCamera } from '../../src/components/CameraBits';
import { Clear, MissionGoal, MissionTop } from '../../src/components/mission';
import SlipperVision from '../../modules/slipper-vision';
import { PHOTO } from '../../src/config/thresholds';
import { get } from '../../src/store';
import { getRun } from '../../src/store/run';
import { klockColor } from '../../src/theme';

export default function BedMission() {
  const run = getRun();
  const mission = run.missions[run.index];
  const reference = mission?.type === 'bed'
    ? get('photos').find((photo) => photo.id === mission.referencePhotoId)
    : undefined;
  const { bottom } = useSafeAreaInsets();
  const granted = useCamera();
  const cam = useRef<CameraView>(null);
  const taking = useRef(false);
  const mounted = useRef(true);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<'live' | 'taking' | 'done'>('live');
  const [error, setError] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const shoot = async () => {
    if (!reference || !SlipperVision || !cam.current || !ready || taking.current || phase !== 'live') return;
    taking.current = true;
    setError('');
    setPhase('taking');
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.4, shutterSound: false });
      if (!pic?.uri) throw new Error('No photo');
      try {
        const distance = await SlipperVision.photoDistance(pic.uri, reference.uri);
        if (!mounted.current) return;
        if (Number.isFinite(distance) && distance <= PHOTO.maxDistance) {
          setPhase('done');
        } else {
          setError('기준 사진과 달라요. 정리한 침대를 비슷한 방향에서 다시 찍어 주세요');
          setPhase('live');
        }
      } finally {
        try { new File(pic.uri).delete(); }
        catch (error) { console.warn('침대 정리 임시 사진을 삭제할 수 없어요.', error); }
      }
    } catch {
      if (mounted.current) {
        setError('사진을 확인할 수 없어요. 다시 찍어 주세요');
        setPhase('live');
      }
    } finally {
      taking.current = false;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: klockColor.background }}>
      <MissionTop progressKey={phase} />
      {!reference || !SlipperVision ? (
        <MissionGoal name="침대 정리" guide={reference
          ? '이 설치판에서는 사진 비교를 사용할 수 없어요'
          : '등록된 기준 사진이 없어요. 건너뛴 뒤 알람 편집에서 정리된 침대 사진을 등록해 주세요'} />
      ) : !granted ? <PermissionOff showClose={false} /> : phase === 'done' ? <Clear text="기준 사진과 비슷해요" /> : (
        <>
          <CameraView ref={cam} facing="back" style={StyleSheet.absoluteFill} onCameraReady={() => setReady(true)} onMountError={() => {
            setReady(false);
            setError('카메라를 열 수 없어요');
          }} />
          <MissionGoal name="침대 정리" guide={error || '정리한 침대를 기준 사진과 비슷한 방향에서 찍어 주세요'} />
          <Image accessibilityLabel="정리된 침대 기준 사진" source={{ uri: reference.uri }} style={styles.reference} />
          <View pointerEvents="none" style={styles.frame} />
          <Pressable accessibilityRole="button" accessibilityLabel="침대 사진 찍기" disabled={!ready || phase !== 'live'} onPress={shoot}
            style={[styles.shutter, { bottom: bottom + 66, opacity: ready ? 1 : 0.5 }]}>
            {phase === 'taking' ? <ActivityIndicator color="#000" /> : <SymbolView name="camera.fill" size={26} tintColor="#000" />}
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  reference: { position: 'absolute', bottom: '24%', left: '11%', width: 76, height: 54, borderRadius: 8, borderWidth: 1, borderColor: '#FFF' },
  frame: { position: 'absolute', left: '10%', right: '10%', top: '36%', bottom: '25%', borderRadius: 18, borderColor: '#FFFFFFBB', borderWidth: 1.5 },
  shutter: { position: 'absolute', alignSelf: 'center', width: 68, height: 68, borderRadius: 34, backgroundColor: klockColor.textPrimary, alignItems: 'center', justifyContent: 'center' },
});
