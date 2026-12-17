import { View } from 'react-native';

/** A simple padlock drawn with views, open or closed. */
export function LockIcon({ color, size = 20, open = false }: { color: string; size?: number; open?: boolean }) {
  const w = size * 0.8;
  const stroke = Math.max(2, size / 9);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no">
      <View
        style={{
          width: w * 0.62, height: size * 0.5, borderWidth: stroke, borderBottomWidth: 0, borderColor: color,
          borderTopLeftRadius: w, borderTopRightRadius: w, marginBottom: -stroke / 2,
          transform: open ? [{ translateX: w * 0.28 }, { translateY: -size * 0.08 }] : [],
        }}
      />
      <View style={{ width: w, height: size * 0.52, borderRadius: size * 0.14, backgroundColor: color }} />
    </View>
  );
}
