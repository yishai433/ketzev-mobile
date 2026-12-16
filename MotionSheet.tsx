import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, TextInput, type TextInputProps } from 'react-native';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

const InSheet = createContext(false);

export function SheetInput(props: TextInputProps) {
  const inside = useContext(InSheet);
  return inside && Platform.OS !== 'web' ? <BottomSheetTextInput {...props} /> : <TextInput {...props} />;
}

type MotionSheetProps = {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  height?: number;
  dark?: boolean;
};

export default function MotionSheet({ open, onClose, children, height = 84, dark = false }: MotionSheetProps) {
  const [presented, setPresented] = useState(open);
  const bottomSheet = useRef<BottomSheet>(null);
  const retainedContent = useRef(children);
  if (open) retainedContent.current = children;

  useEffect(() => {
    if (open) {
      setPresented(true);
      void Haptics.selectionAsync().catch(() => {});
      return;
    }
    bottomSheet.current?.close();
    const finish = setTimeout(() => setPresented(false), 420);
    return () => clearTimeout(finish);
  }, [open]);

  return <Modal visible={presented} transparent animationType="none" onRequestClose={onClose}>
    <GestureHandlerRootView style={{ flex: 1 }}>
    <BottomSheet
    ref={bottomSheet}
    index={open ? 0 : -1}
    snapPoints={[height + '%']}
    enableDynamicSizing={false}
    enablePanDownToClose
    enableBlurKeyboardOnGesture
    keyboardBehavior="interactive"
    keyboardBlurBehavior="restore"
    android_keyboardInputMode="adjustResize"
    onClose={() => { setPresented(false); if (open) onClose(); }}
    animationConfigs={{ damping: 32, stiffness: 270, mass: 1, overshootClamping: true }}
    backgroundStyle={[styles.background, dark && styles.darkBackground]}
    handleIndicatorStyle={[styles.handle, dark && styles.darkHandle]}
    backdropComponent={props => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1}
      opacity={0.3} pressBehavior="close" />}
  >
    <InSheet.Provider value>
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {open ? children : retainedContent.current}
      </BottomSheetScrollView>
    </InSheet.Provider>
  </BottomSheet>
  </GestureHandlerRootView></Modal>;
}

const styles = StyleSheet.create({
  background: { backgroundColor: '#f5f7f3', borderRadius: 30 }, darkBackground: { backgroundColor: '#1a2a25' },
  handle: { width: 36, height: 4, backgroundColor: '#a4b0a7' }, darkHandle: { backgroundColor: '#82998e' },
  content: { padding: 20, paddingBottom: 48, gap: 14 },
});
