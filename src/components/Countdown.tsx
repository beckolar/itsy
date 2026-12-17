import { StyleSheet, Text, View } from 'react-native';
import { remaining } from '@/lib/rules';
import { brand } from '@/lib/theme';

export function Countdown({ ms }: { ms: number }) {
  const r = remaining(ms);
  const parts: [number, string][] = [[r.d, 'days'], [r.h, 'hours'], [r.m, 'mins'], [r.s, 'secs']];
  return (
    <View style={styles.row} accessibilityLabel={`${r.d} days ${r.h} hours ${r.m} minutes ${r.s} seconds until it opens`}>
      {parts.map(([n, label]) => (
        <View key={label} style={styles.cell}>
          <Text style={styles.num}>{n}</Text>
          <Text style={styles.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  cell: { flex: 1, backgroundColor: '#24212E', borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  num: { fontSize: 30, fontWeight: '800', color: brand.lime, fontVariant: ['tabular-nums'] },
  label: { fontSize: 13, color: '#B4AFBF' },
});
