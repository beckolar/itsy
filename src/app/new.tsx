import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { DatePick } from '@/components/DatePick';
import { Body, Button, Logo, Note, Screen, Title } from '@/components/ui';
import { canVault, FREE_LIMIT, formatWhen, friendlyError, MAX_LENGTH, quickOptions } from '@/lib/rules';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

export default function NewCall() {
  const { calls, plan, now, vault } = useStore();
  const c = useColors();
  const [body, setBody] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [custom, setCustom] = useState<number | null>(null);
  const [tell, setTell] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Work the quick options out once per minute so they don't jump around.
  const minute = Math.floor(now / 60_000);
  const options = useMemo(() => quickOptions(minute * 60_000), [minute]);
  const opensAt = choice === 'custom' ? custom : options.find((o) => o.key === choice)?.at ?? null;
  const full = !canVault(calls, plan, now);
  const ready = body.trim().length > 0 && opensAt != null && opensAt > now && !full && !busy;

  async function seal() {
    if (!ready || opensAt == null) return;
    setBusy(true);
    setError(null);
    try {
      // "In 1 minute" counts from the moment you tap, not when you picked it.
      const at = choice === 'test' ? Date.now() + 60_000 : opensAt;
      const call = await vault(body, at, tell);
      router.replace({ pathname: '/call/[id]', params: { id: call.id, fresh: '1' } });
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Button kind="ghost" title="‹ Vault" onPress={() => router.back()} />
        <Logo size={20} />
      </View>
      <Title>Vault a call</Title>
      {full && <Note>Your free vault holds {FREE_LIMIT} locked calls. A slot frees up when one opens. Unlimited calls come with the £1.99 founder lifetime deal.</Note>}

      <View style={{ gap: 6 }}>
        <Text style={[styles.label, { color: c.ink }]} nativeID="callLabel">Your prediction</Text>
        <TextInput
          accessibilityLabelledBy="callLabel"
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={MAX_LENGTH}
          placeholder="Tom bails on drinks Saturday at 8pm"
          placeholderTextColor={c.quiet}
          style={[styles.input, { color: c.ink, backgroundColor: c.card, borderColor: c.line }]}
        />
        <Body quiet>{body.length} / {MAX_LENGTH}</Body>
      </View>

      <View style={{ gap: 10 }}>
        <Text style={[styles.label, { color: c.ink }]}>When does it open?</Text>
        <View style={styles.chips}>
          {[...options.map((o) => ({ key: o.key, label: o.label })), { key: 'custom', label: 'Pick a date' }].map((o) => {
            const on = choice === o.key;
            return (
              <Pressable
                key={o.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setChoice(o.key)}
                style={[styles.chip, { borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card }]}
              >
                <Text style={{ color: on ? c.bg : c.ink, fontWeight: '600' }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {choice === 'custom' && <DatePick value={custom} onChange={setCustom} now={now} />}
        {opensAt != null && <Body quiet>{opensAt > now ? `Opens ${formatWhen(opensAt)}` : 'Pick a time in the future'}</Body>}
      </View>

      <View style={[styles.toggle, { borderColor: c.line, backgroundColor: c.card }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '600' }}>Tell my friends I sealed one</Text>
          <Body quiet>They’ll only see that you sealed a call and when it opens, never the words.</Body>
        </View>
        <Switch value={tell} onValueChange={setTell} trackColor={{ true: c.violet }} accessibilityLabel="Tell my friends I sealed one" />
      </View>

      <Note>Once it’s vaulted you can read it, but nobody can edit it, delete it or open it early. Not even you.</Note>
      {error && <Text style={{ color: c.miss, fontWeight: '600' }}>{error}</Text>}
      <Button title={busy ? 'Sealing…' : 'Vault it'} disabled={!ready} onPress={seal} style={{ minHeight: 58 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 16, fontWeight: '700' },
  input: { minHeight: 130, borderWidth: 1.5, borderRadius: 18, padding: 16, fontSize: 18, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, justifyContent: 'center' },
  toggle: { flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 14 },
});

