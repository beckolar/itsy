import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { Countdown } from '@/components/Countdown';
import { LockIcon } from '@/components/LockIcon';
import { Receipt, type ReceiptRef } from '@/components/Receipt';
import { Body, Button, Logo, Screen, Title } from '@/components/ui';
import { formatWhen, friendlyError, isOpen, newBadges, sealedFor, shareText } from '@/lib/rules';
import { useStore } from '@/lib/store';
import { brand, useColors } from '@/lib/theme';
import type { Call, Mark } from '@/lib/types';

export default function CallScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { calls, now } = useStore();
  const call = calls.find((c) => c.id === id);
  const [badgeNote, setBadgeNote] = useState<string | null>(null);

  return (
    <Screen>
      <View style={styles.header}>
        <Button kind="ghost" title="‹ Vault" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Logo size={20} />
      </View>
      {!call ? (
        <Body quiet>Loading this call…</Body>
      ) : !isOpen(call, now) ? (
        <Locked call={call} now={now} fresh={fresh === '1'} />
      ) : !call.mark ? (
        <Opened call={call} onBadge={setBadgeNote} />
      ) : (
        <Marked call={call} />
      )}
      {badgeNote && <Body style={{ fontWeight: '700' }}>{badgeNote}</Body>}
    </Screen>
  );
}

function Locked({ call, now, fresh }: { call: Call; now: number; fresh: boolean }) {
  const c = useColors();
  const [show, setShow] = useState(false);
  return (
    <>
      <View style={styles.vault}>
        <View style={styles.lock}><LockIcon color={brand.ink} size={40} /></View>
        <Text style={styles.vaultTitle}>{fresh ? 'Sealed.' : 'Still sealed.'}</Text>
        <Text style={{ color: '#B4AFBF', fontSize: 15 }}>Opens {formatWhen(call.opensAt)}</Text>
        <Countdown ms={call.opensAt - now} />
        <Pressable accessibilityRole="button" onPress={() => setShow(!show)} style={styles.reveal}>
          <Text style={{ fontWeight: '700', color: brand.ink }}>{show ? 'Hide my call' : 'Read my call (only you can see it)'}</Text>
          {show && <Text style={styles.quote}>{call.body}</Text>}
        </Pressable>
      </View>
      <Body quiet>Vaulted {formatWhen(call.sealedAt)}. Nobody can edit or delete it.</Body>
      <Button kind="outline" disabled title="Open early (£4.99 / £9.99), coming with payments" textStyle={{ fontSize: 14, color: c.quiet }} />
    </>
  );
}

function Opened({ call, onBadge }: { call: Call; onBadge: (note: string) => void }) {
  const { calls, mark } = useStore();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function choose(m: Mark) {
    setBusy(true);
    setMsg(null);
    try {
      const before = calls;
      const updated = await mark(call.id, m);
      const got = newBadges(before, [...before.filter((x) => x.id !== updated.id), updated]);
      if (got.length) onBadge(`Badge unlocked: ${got.map((b) => b.name).join(', ')}`);
    } catch (e) {
      setMsg(friendlyError(e));
      setBusy(false);
    }
  }

  return (
    <>
      <Title>It’s open.</Title>
      <Body quiet>Sealed {formatWhen(call.sealedAt)}, unseen for {sealedFor(call.opensAt - call.sealedAt)}.</Body>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
        <Text style={[styles.quote, { color: c.ink, marginTop: 0 }]}>{call.body}</Text>
      </View>
      <Title size={22}>Did you call it?</Title>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="violet" title="Called it" disabled={busy} onPress={() => choose('called')} style={styles.markBtn} />
        <Button kind="miss" title="Missed" disabled={busy} onPress={() => choose('missed')} style={styles.markBtn} />
      </View>
      {msg && <Text style={{ color: c.miss, fontWeight: '600' }}>{msg}</Text>}
      <Body quiet>Be honest: you can only mark it once, and sharing unlocks after you do.</Body>
    </>
  );
}

function Marked({ call }: { call: Call }) {
  const { calls, markShared } = useStore();
  const c = useColors();
  const card = useRef<ReceiptRef>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function share() {
    setMsg(null);
    try {
      if (Platform.OS !== 'web' && card.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your ITSY receipt', UTI: 'public.png' });
      } else {
        await Share.share({ message: shareText(call) });
      }
      const before = calls;
      const updated = await markShared(call.id);
      const got = newBadges(before, [...before.filter((x) => x.id !== updated.id), updated]);
      if (got.length) setMsg(`Badge unlocked: ${got.map((b) => b.name).join(', ')}`);
    } catch (e) {
      setMsg(friendlyError(e));
    }
  }

  return (
    <>
      <Receipt ref={card} call={call} />
      <Button title="Share receipt" onPress={share} style={{ minHeight: 58, marginTop: 6 }} />
      {msg && <Text style={{ color: c.ink, fontWeight: '700' }}>{msg}</Text>}
      <Body quiet>Shares the receipt as a picture to Instagram Stories, TikTok, X, WhatsApp or anywhere else on your phone.</Body>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vault: { backgroundColor: brand.ink, borderRadius: 26, padding: 22, gap: 14, alignItems: 'center' },
  lock: { width: 84, height: 84, borderRadius: 24, backgroundColor: brand.lime, alignItems: 'center', justifyContent: 'center' },
  vaultTitle: { color: brand.paper, fontSize: 30, fontWeight: '800' },
  reveal: { alignSelf: 'stretch', backgroundColor: brand.paper, borderRadius: 16, padding: 14, minHeight: 48 },
  quote: { fontSize: 22, fontWeight: '600', lineHeight: 28, color: brand.ink, marginTop: 10 },
  card: { borderWidth: 1, borderRadius: 18, padding: 16 },
  markBtn: { flex: 1, minHeight: 64 },
});
