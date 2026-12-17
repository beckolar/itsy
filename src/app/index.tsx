import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LockIcon } from '@/components/LockIcon';
import { Body, Button, Logo, Screen } from '@/components/ui';
import { badges, formatWhen, isOpen, shortCountdown, stats } from '@/lib/rules';
import { useStore } from '@/lib/store';
import { brand, useColors } from '@/lib/theme';
import type { Call } from '@/lib/types';

export default function Vault() {
  const { backend, ready, session, profile, calls, now } = useStore();
  const c = useColors();
  if (!ready) return <Screen><Logo /></Screen>;
  if (backend.kind === 'cloud' && !session) return <Redirect href="/sign-in" />;

  const st = stats(calls, now);
  const toMark = calls.filter((x) => isOpen(x, now) && !x.mark).sort((a, b) => a.opensAt - b.opensAt);
  const locked = calls.filter((x) => !isOpen(x, now)).sort((a, b) => a.opensAt - b.opensAt);
  const done = calls.filter((x) => x.mark).sort((a, b) => (b.markedAt ?? 0) - (a.markedAt ?? 0));

  return (
    <Screen footer={<Button title="+  Vault a call" onPress={() => router.push('/new')} style={styles.fab} />}>
      <View style={styles.header}>
        <Logo />
        <Pressable accessibilityRole="button" onPress={() => router.push('/profile')} hitSlop={12}>
          <Text style={{ color: c.quiet, fontSize: 14 }}>
            {backend.kind === 'device' ? 'Saved on this phone' : profile ? `@${profile.handle}` : 'Set up profile'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.stats}>
        {[
          [String(st.locked), 'In vault'],
          [String(st.called), 'Called'],
          [String(st.missed), 'Missed'],
          [st.hitRate == null ? '–' : `${Math.round(st.hitRate * 100)}%`, 'Hit rate'],
        ].map(([n, l]) => (
          <View key={l} style={[styles.stat, { backgroundColor: c.card, borderColor: c.line }]}>
            <Text style={{ color: c.ink, fontSize: 24, fontWeight: '800' }}>{n}</Text>
            <Text style={{ color: c.quiet, fontSize: 13 }}>{l}</Text>
          </View>
        ))}
      </View>

      <View style={styles.badges}>
        {badges(calls).map((b) => (
          <View key={b.key} style={[styles.badge, b.earned ? { backgroundColor: c.violet } : { borderColor: c.line, borderWidth: 1, borderStyle: 'dashed' }]} accessibilityLabel={`${b.name}: ${b.earned ? 'earned' : b.how}`}>
            <Text style={{ fontSize: 13, fontWeight: b.earned ? '700' : '500', color: b.earned ? c.onViolet : c.quiet }}>{b.name}</Text>
          </View>
        ))}
      </View>

      {toMark.length > 0 && <Section title="Opened, mark it">{toMark.map((x) => <Row key={x.id} call={x} kind="mark" now={now} />)}</Section>}

      <Section title="Locked">
        {locked.length ? (
          locked.map((x) => <Row key={x.id} call={x} kind="locked" now={now} />)
        ) : (
          <View style={[styles.empty, { borderColor: c.line, backgroundColor: c.card }]}>
            <Body quiet style={{ textAlign: 'center' }}>Nothing sealed yet. Tap Vault a call and try one that opens in a minute.</Body>
          </View>
        )}
      </Section>

      {done.length > 0 && <Section title="Receipts">{done.map((x) => <Row key={x.id} call={x} kind="done" now={now} />)}</Section>}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ call, kind, now }: { call: Call; kind: 'locked' | 'mark' | 'done'; now: number }) {
  const c = useColors();
  const hit = call.mark === 'called';
  const icon =
    kind === 'locked' ? { bg: c.ink, fg: brand.lime, t: 'lock' } :
    kind === 'mark' ? { bg: brand.lime, fg: brand.ink, t: 'open' } :
    hit ? { bg: c.violet, fg: c.onViolet, t: '✓' } : { bg: 'transparent', fg: c.miss, t: '✕' };
  const title = kind === 'locked' ? 'Sealed call' : call.body;
  const sub =
    kind === 'locked' ? `Opens ${formatWhen(call.opensAt)}` :
    kind === 'mark' ? `Opened ${formatWhen(call.opensAt)}` :
    `${hit ? 'Called it' : 'Missed'} · ${formatWhen(call.opensAt)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={() => router.push({ pathname: '/call/[id]', params: { id: call.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.line }, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.icon, { backgroundColor: icon.bg }, kind === 'done' && !hit && { borderWidth: 2, borderColor: c.miss }]}>
        {kind === 'done' ? (
          <Text style={{ color: icon.fg, fontSize: 18, fontWeight: '800' }}>{icon.t}</Text>
        ) : (
          <LockIcon color={icon.fg} open={kind === 'mark'} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16 }} numberOfLines={2}>{title}</Text>
        <Text style={{ color: c.quiet, fontSize: 14 }}>{sub}</Text>
      </View>
      {kind !== 'done' && (
        <View style={styles.tag}>
          <Text style={{ color: brand.ink, fontWeight: '800', fontSize: 13, fontVariant: ['tabular-nums'] }}>
            {kind === 'locked' ? shortCountdown(call.opensAt - now) : 'Mark it'}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderWidth: 1, borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14, minHeight: 72 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tag: { backgroundColor: brand.lime, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  fab: { borderRadius: 999, paddingHorizontal: 30, minHeight: 58, shadowColor: brand.ink, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 0, elevation: 6 },
});
