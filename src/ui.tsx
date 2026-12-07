import type { PropsWithChildren } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { percent, tokenImage, type Coin } from './api';

export const color = {
  bg: '#0D121A', surface: '#151E2A', inset: '#1C2835', border: '#283747',
  text: '#F1F6FA', muted: '#A2B3C5', mint: '#83EDC0', red: '#FFA0A1', ink: '#0A251C',
};

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { padding: 20, gap: 16, paddingBottom: 32 },
  card: { backgroundColor: color.surface, borderColor: color.border, borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  title: { color: color.text, fontSize: 30, fontWeight: '800', letterSpacing: -1.1 },
  heading: { color: color.text, fontSize: 18, fontWeight: '700' },
  text: { color: color.text, fontSize: 15 },
  muted: { color: color.muted, fontSize: 13, lineHeight: 19 },
  label: { color: color.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.65 },
  value: { color: color.text, fontWeight: '700', fontSize: 15, fontVariant: ['tabular-nums'] },
  input: { minHeight: 48, borderRadius: 12, paddingHorizontal: 13, backgroundColor: color.inset, color: color.text, fontSize: 16, borderColor: color.border, borderWidth: 1 },
  button: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: color.mint },
  secondaryButton: { backgroundColor: color.inset, borderWidth: 1, borderColor: color.border },
  buttonText: { color: color.ink, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 9, padding: 24 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.inset, alignItems: 'center', justifyContent: 'center' },
  error: { color: color.red, fontSize: 14, lineHeight: 20 },
});

export function Button({ label, onPress, secondary, disabled }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable
    accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [ui.button, secondary && ui.secondaryButton, { opacity: disabled ? 0.55 : pressed ? 0.75 : 1 }]}
  >
    <Text style={[ui.buttonText, secondary && { color: color.text }]}>{label}</Text>
  </Pressable>;
}

export function Card({ children }: PropsWithChildren) {
  return <View style={ui.card}>{children}</View>;
}

export function CoinIcon({ coin }: { coin: Coin }) {
  const uri = tokenImage(coin.image);
  return <View style={ui.icon}>
    <Text style={[ui.value, { color: color.mint }]}>{coin.symbol.slice(0, 2).toUpperCase()}</Text>
    {uri && <Image source={{ uri }} style={[StyleSheet.absoluteFill, { width: 40, height: 40, borderRadius: 20 }]} />}
  </View>;
}

export function Change({ value }: { value: number | null }) {
  return <Text style={[ui.value, { color: value == null || value === 0 ? color.muted : value > 0 ? color.mint : color.red }]}>{percent(value)}</Text>;
}

export function Spinner() {
  return <View style={ui.center}><ActivityIndicator color={color.mint} /><Text style={ui.muted}>Loading market data…</Text></View>;
}

export function Credit() {
  return <Text accessibilityRole="link" style={[ui.muted, { color: color.mint }]}
    onPress={() => { void Linking.openURL('https://www.coingecko.com').catch(() => undefined); }}>Data by CoinGecko</Text>;
}
