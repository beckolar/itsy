import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Body, Button, Logo, Note, Screen, Title } from '@/components/ui';
import { badges, stats } from '@/lib/rules';
import { useStore } from '@/lib/store';
import { saveProfile } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

export default function ProfileScreen() {
  const { profile } = useStore();
  // Re-mount the form when the saved profile arrives, so it starts filled in.
  return <ProfileForm key={profile ? `${profile.handle}|${profile.displayName}|${profile.isPublic}` : 'new'} />;
}

function ProfileForm() {
  const { backend, session, profile, setProfile, calls, now, plan, signOut } = useStore();
  const c = useColors();
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [name, setName] = useState(profile?.displayName ?? '');
  const [isPublic, setIsPublic] = useState(profile?.isPublic ?? false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const st = stats(calls, now);
  const earned = badges(calls).filter((b) => b.earned).length;
  const cleanHandle = handle.trim().toLowerCase();
  const valid = /^[a-z0-9_]{3,20}$/.test(cleanHandle) && name.trim().length > 0;

  async function save() {
    if (!session) return;
    setBusy(true);
    setMsg(null);
    try {
      const p = { id: session.user.id, handle: cleanHandle, displayName: name.trim(), isPublic };
      await saveProfile(p);
      setProfile(p);
      setMsg('Saved.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const input = [styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.card }];
  return (
    <Screen>
      <View style={styles.header}>
        <Button kind="ghost" title="‹ Vault" onPress={() => router.back()} />
        <Logo size={20} />
      </View>
      <Title>Your profile</Title>
      <Body quiet>
        {st.called} called · {st.missed} missed · {st.locked} in the vault · {earned} of 8 badges · {plan === 'free' ? 'Free plan' : plan === 'lifetime' ? 'Founder lifetime' : 'Monthly'}
      </Body>

      {backend.kind === 'device' ? (
        <Note>This test build keeps your calls on this phone only. Once ITSY’s online vault is switched on you’ll sign in, set your handle, and your calls will be sealed on the server.</Note>
      ) : (
        <>
          <Text style={[styles.label, { color: c.ink }]}>Name</Text>
          <TextInput style={input} value={name} onChangeText={setName} maxLength={40} placeholder="Becky" placeholderTextColor={c.quiet} accessibilityLabel="Name" />
          <Text style={[styles.label, { color: c.ink }]}>Handle</Text>
          <TextInput style={input} value={handle} onChangeText={setHandle} autoCapitalize="none" maxLength={20} placeholder="becky" placeholderTextColor={c.quiet} accessibilityLabel="Handle" />
          <Body quiet>3 to 20 letters, numbers or underscores.</Body>
          <View style={[styles.toggle, { borderColor: c.line, backgroundColor: c.card }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontWeight: '600' }}>Public profile</Text>
              <Body quiet>Anyone can see your stats and badges. Off means friends only. Nobody ever sees a sealed call.</Body>
            </View>
            <Switch value={isPublic} onValueChange={setIsPublic} trackColor={{ true: c.violet }} accessibilityLabel="Public profile" />
          </View>
          <Button title={busy ? 'Saving…' : 'Save profile'} disabled={!valid || busy} onPress={save} />
          {msg && <Text style={{ color: c.ink, fontWeight: '600' }}>{msg}</Text>}
          <Button kind="outline" title="Sign out" onPress={signOut} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 16, fontWeight: '700', marginBottom: -8 },
  input: { borderWidth: 1.5, borderRadius: 14, padding: 14, fontSize: 17 },
  toggle: { flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 14 },
});
