import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatWhen, sealedFor } from '@/lib/rules';
import { brand } from '@/lib/theme';
import type { Call } from '@/lib/types';
import { Logo } from './ui';

/** The shareable receipt card. Always light, so it looks the same everywhere it's posted. */
export type ReceiptRef = ComponentRef<typeof View>;

export function Receipt({ call, ref }: { call: Call; ref?: Ref<ReceiptRef> }) {
  const hit = call.mark === 'called';
  const rows: [string, string][] = [
    ['Vaulted', formatWhen(call.sealedAt)],
    ['Opened', formatWhen(call.opensAt)],
    ['Sealed for', sealedFor(call.opensAt - call.sealedAt)],
    ['Result', hit ? 'Called it' : 'Missed'],
  ];
  if (call.openedEarly === 'visible') rows.splice(2, 0, ['Opened early', 'Yes']);
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.head}>
        <Logo size={20} />
        <Text style={styles.small}>Receipt</Text>
      </View>
      <Text style={[styles.verdict, !hit && { color: brand.red }]}>{hit ? 'I told you so.' : 'Missed this one.'}</Text>
      <Text style={styles.quote}>“{call.body}”</Text>
      <View style={{ gap: 4 }}>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.row}>
            <Text style={[styles.small, { width: 92 }]}>{k}</Text>
            <Text style={styles.value}>{v}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.seal}>
        Nobody saw this call until it opened. Fingerprint {call.fingerprint.slice(0, 16)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 2, borderColor: brand.ink, padding: 22, gap: 12, shadowColor: brand.lime, shadowOffset: { width: 8, height: 8 }, shadowOpacity: 1, shadowRadius: 0, elevation: 0 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { fontSize: 13, color: '#5D5966' },
  verdict: { fontSize: 30, fontWeight: '800', color: brand.ink, letterSpacing: -0.5 },
  quote: { fontSize: 22, fontWeight: '600', color: brand.ink, lineHeight: 28 },
  row: { flexDirection: 'row', gap: 10 },
  value: { flex: 1, fontSize: 14, fontWeight: '600', color: brand.ink },
  seal: { fontSize: 12, color: '#5D5966', borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: '#B9B4AA', paddingTop: 10 },
});
