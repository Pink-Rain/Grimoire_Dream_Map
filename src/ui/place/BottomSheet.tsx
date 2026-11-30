/**
 * Volet du bas du téléphone, à 3 hauteurs (comme Google Maps) : « peek » (la tête du lieu : nom, note, boutons ; la
 * carte reste visible), « half » (la moitié de l'écran), « full » (tout l'écran). On le fait glisser par la poignée ou
 * par la tête ; toucher la poignée passe à la hauteur suivante. Glisser vers le bas depuis « peek » le ferme.
 * Animated + PanResponder (pas de bibliothèque) : marche pareil sur Android et sur le web.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View, type PanResponderGestureState } from 'react-native';
import { colors } from '../theme';
import { SheetDrag } from './PlacePanel';

export type SnapState = 'peek' | 'half' | 'full';
const ORDER: SnapState[] = ['peek', 'half', 'full'];
const HANDLE = 22;

export function BottomSheet(props: { snap: SnapState; onSnap: (s: SnapState) => void; onClose?: () => void; background: string; children: ReactNode; testID?: string }) {
  const [H, setH] = useState(0);
  const [headH, setHeadH] = useState(190);
  const peek = Math.min(Math.max(0, H - 6), HANDLE + headH);
  const heights: Record<SnapState, number> = { peek, half: Math.max(peek, Math.round(H * 0.56)), full: Math.max(peek, H - 6) };
  const anim = useRef(new Animated.Value(0)).current;
  const st = useRef({ heights, snap: props.snap, onSnap: props.onSnap, onClose: props.onClose, start: 0 });
  st.current.heights = heights;
  st.current.snap = props.snap;
  st.current.onSnap = props.onSnap;
  st.current.onClose = props.onClose;

  const springTo = (v: number) => Animated.spring(anim, { toValue: v, useNativeDriver: false, bounciness: 0, speed: 16 }).start();
  useEffect(() => {
    if (H) springTo(heights[props.snap]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.snap, H, peek]);

  const release = (g: PanResponderGestureState, tap: boolean) => {
    const { heights: hs, snap } = st.current;
    if (Math.abs(g.dy) < 6) {
      if (tap) {
        const next = ORDER[(ORDER.indexOf(snap) + 1) % 3];
        st.current.onSnap(next);
        springTo(hs[next]);
      } else springTo(hs[snap]);
      return;
    }
    const h = st.current.start - g.dy;
    if (snap === 'peek' && g.dy > 0 && (h < hs.peek * 0.6 || g.vy > 1.2) && st.current.onClose) {
      st.current.onClose();
      return;
    }
    let target: SnapState;
    if (g.vy < -0.6) target = ORDER.find((s) => hs[s] > h + 4) ?? 'full';
    else if (g.vy > 0.6) target = [...ORDER].reverse().find((s) => hs[s] < h - 4) ?? 'peek';
    else target = ORDER.reduce((best, s) => (Math.abs(hs[s] - h) < Math.abs(hs[best] - h) ? s : best), 'peek' as SnapState);
    st.current.onSnap(target);
    springTo(hs[target]);
  };
  const make = (tap: boolean) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => tap,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        anim.stopAnimation((v) => {
          st.current.start = v;
        });
      },
      onPanResponderMove: (_, g) => {
        const hs = st.current.heights;
        anim.setValue(Math.max(hs.peek * 0.4, Math.min(hs.full, st.current.start - g.dy)));
      },
      onPanResponderRelease: (_, g) => release(g, tap),
      onPanResponderTerminate: () => springTo(st.current.heights[st.current.snap]),
      onPanResponderTerminationRequest: () => false,
    });
  const handlePan = useRef(make(true)).current;
  const headPan = useRef(make(false)).current;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      <Animated.View style={[styles.sheet, { height: anim, backgroundColor: props.background }]} testID={props.testID}>
        <View
          {...handlePan.panHandlers}
          style={styles.handleZone}
          accessibilityRole="button"
          accessibilityLabel={props.snap === 'full' ? 'Réduire la fiche' : 'Agrandir la fiche'}
          onAccessibilityTap={() => props.onSnap(ORDER[(ORDER.indexOf(props.snap) + 1) % 3])}
          testID="sheet-handle"
        >
          <View style={styles.handle} />
        </View>
        <SheetDrag.Provider value={{ handle: handlePan.panHandlers, head: headPan.panHandlers, onHeadHeight: (h) => setHeadH(Math.round(h)) }}>
          <View style={{ flex: 1, minHeight: 0 }}>{props.children}</View>
        </SheetDrag.Provider>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderTopWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  handleZone: { height: HANDLE, alignItems: 'center', justifyContent: 'center', ...(Platform.OS === 'web' ? ({ cursor: 'grab' } as object) : {}) },
  handle: { width: 42, height: 5, borderRadius: 3, backgroundColor: colors.border },
});
