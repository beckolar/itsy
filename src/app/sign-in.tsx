import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { Body, Button, Logo, Screen, Title } from '@/components/ui';
import { useStore } from '@/lib/store';
import { sendCode, verifyCode } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

export default function SignIn() {
  const { session, backend } = useStore();
  const c = useColors();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session || backend.kind === 'device') return <Redirect href="/" />;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const input = [styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.card }];
  return (
    <Screen>
      <Logo size={40} />
      <Title>Call it. Seal it. Prove it.</Title>
      <Body quiet>Sign in with your email. We’ll send you a 6-digit code, no password needed.</Body>
      {!sent ? (
        <>
          <TextInput style={input} value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={c.quiet}
            autoCapitalize="none" autoComplete="email" keyboardType="email-address" accessibilityLabel="Email address" />
          <Button title={busy ? 'Sending…' : 'Send my code'} disabled={busy || !email.includes('@')}
            onPress={() => run(async () => { await sendCode(email.trim()); setSent(true); })} />
        </>
      ) : (
        <>
          <Body>Code sent to {email}.</Body>
          <TextInput style={input} value={code} onChangeText={setCode} placeholder="123456" placeholderTextColor={c.quiet}
            keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} accessibilityLabel="6-digit code" />
          <Button title={busy ? 'Checking…' : 'Sign in'} disabled={busy || code.length < 6}
            onPress={() => run(() => verifyCode(email.trim(), code))} />
          <Button kind="ghost" title="Use a different email" onPress={() => { setSent(false); setCode(''); }} />
        </>
      )}
      {error && <Text style={{ color: c.miss, fontWeight: '600' }}>{error}</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1.5, borderRadius: 14, padding: 14, fontSize: 18 },
});
