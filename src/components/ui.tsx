import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand, useColors } from '@/lib/theme';

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <View style={[styles.logo, { borderRadius: size / 4 }]}>
      <Text style={{ fontSize: size, fontWeight: '800', color: brand.ink, letterSpacing: -0.5 }}>ITSY</Text>
    </View>
  );
}

type Kind = 'primary' | 'violet' | 'outline' | 'miss' | 'ghost';
export function Button({ title, kind = 'primary', style, textStyle, ...rest }: PressableProps & { title: string; kind?: Kind; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  const c = useColors();
  const look: Record<Kind, { bg: string; fg: string; border?: string }> = {
    primary: { bg: brand.lime, fg: brand.ink },
    violet: { bg: c.violet, fg: c.onViolet },
    outline: { bg: 'transparent', fg: c.ink, border: c.line },
    miss: { bg: 'transparent', fg: c.miss, border: c.miss },
    ghost: { bg: 'transparent', fg: c.quiet },
  };
  const l = look[kind];
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: l.bg, borderColor: l.border ?? 'transparent', borderWidth: l.border ? 2 : 0 },
        kind === 'ghost' && { paddingHorizontal: 4, alignSelf: 'flex-start' },
        pressed && { transform: [{ scale: 0.97 }] },
        rest.disabled && { opacity: 0.45 },
        style,
      ]}
    >
      <Text style={[{ color: l.fg, fontSize: 17, fontWeight: '700' }, textStyle]}>{title}</Text>
    </Pressable>
  );
}

export function Title({ children, size = 34 }: { children: ReactNode; size?: number }) {
  const c = useColors();
  return <Text style={{ color: c.ink, fontSize: size, fontWeight: '800', letterSpacing: -0.6 }}>{children}</Text>;
}

export function Body({ children, quiet, style }: { children: ReactNode; quiet?: boolean; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <Text style={[{ color: quiet ? c.quiet : c.ink, fontSize: quiet ? 14 : 16, lineHeight: quiet ? 20 : 23 }, style]}>{children}</Text>;
}

export function Note({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.warn, borderRadius: 14, padding: 14 }}>
      <Text style={{ color: c.ink, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 20, paddingBottom: 120, gap: 18, maxWidth: 520, width: '100%', alignSelf: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 28, alignItems: 'center' },
  logo: { backgroundColor: brand.lime, paddingHorizontal: 8, alignSelf: 'flex-start' },
  button: { minHeight: 54, borderRadius: 16, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
});
