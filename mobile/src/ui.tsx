import React from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle} from 'react-native';
import {BG, BRAND, CARD, DANGER, LINE, MUTED, SOFT, TEXT, rtlRow, rtlText} from './theme';

export function Screen({children}: {children: React.ReactNode}) {
  return <View style={s.screen}>{children}</View>;
}

export function Heading({children, color = BRAND}: {children: React.ReactNode; color?: string}) {
  return <Text style={[s.heading, {color}]}>{children}</Text>;
}

export function Muted({children}: {children: React.ReactNode}) {
  return <Text style={s.muted}>{children}</Text>;
}

export function ErrorText({children}: {children: React.ReactNode}) {
  return children ? <Text accessibilityRole="alert" style={s.error}>{children}</Text> : null;
}

export function OkText({children}: {children: React.ReactNode}) {
  return children ? <Text accessibilityRole="text" style={s.ok}>{children}</Text> : null;
}

export function Card({children, style}: {children: React.ReactNode; style?: ViewStyle}) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Back({onPress, color = BRAND}: {onPress: () => void; color?: string}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={12} style={s.back}>
      <Text style={{color, fontWeight: '700', fontSize: 16}}>رجوع ›</Text>
    </Pressable>
  );
}

export function Button({label, onPress, color = BRAND, disabled, busy, danger}: {
  label: string; onPress: () => void; color?: string; disabled?: boolean; busy?: boolean; danger?: boolean;
}) {
  const bg = danger ? DANGER : color;
  return (
    <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress}
      style={[s.button, {backgroundColor: bg}, (disabled || busy) && {opacity: 0.5}]}>
      {busy ? <ActivityIndicator color="white"/> : <Text style={s.buttonText}>{label}</Text>}
    </Pressable>
  );
}

export function OutlineButton({label, onPress, color = BRAND}: {label: string; onPress: () => void; color?: string}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.outline, {borderColor: color}]}>
      <Text style={[s.outlineText, {color}]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={MUTED} {...props} style={[s.input, props.style]}/>;
}

export function Row({title, subtitle, onPress, color = BRAND}: {title: string; subtitle?: string; onPress: () => void; color?: string}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({pressed}) => [s.row, pressed && {opacity: 0.65}]}>
      <View style={{flex: 1}}>
        <Text style={s.rowText}>{title}</Text>
        {!!subtitle && <Text style={s.rowSub}>{subtitle}</Text>}
      </View>
      <Text style={[s.chevron, {color}]}>‹</Text>
    </Pressable>
  );
}

export function Tile({label, hint, onPress, color = BRAND}: {label: string; hint?: string; onPress: () => void; color?: string}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({pressed}) => [s.tile, pressed && {opacity: 0.7}]}>
      <Text style={[s.tileLabel, {color}]}>{label}</Text>
      {!!hint && <Text style={s.tileHint}>{hint}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: {gap: 12},
  heading: {fontSize: 21, fontWeight: '700', ...rtlText, marginBottom: 2},
  muted: {color: MUTED, ...rtlText, lineHeight: 22},
  error: {color: DANGER, ...rtlText},
  ok: {color: '#1d6f6b', ...rtlText},
  card: {backgroundColor: CARD, padding: 16, borderRadius: 16, gap: 10},
  back: {alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center'},
  button: {minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16},
  buttonText: {color: 'white', fontWeight: '700', fontSize: 16},
  outline: {minHeight: 48, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16},
  outlineText: {fontWeight: '700', fontSize: 16},
  input: {backgroundColor: CARD, borderColor: LINE, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, color: TEXT, ...rtlText},
  row: {backgroundColor: CARD, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, flexDirection: rtlRow, alignItems: 'center', justifyContent: 'space-between', gap: 10},
  rowText: {fontSize: 16, color: TEXT, fontWeight: '700', ...rtlText},
  rowSub: {fontSize: 13, color: MUTED, ...rtlText, marginTop: 2},
  chevron: {fontSize: 22, color: MUTED},
  tile: {backgroundColor: CARD, borderRadius: 16, padding: 16, minHeight: 84, justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: SOFT},
  tileLabel: {fontSize: 17, fontWeight: '700', ...rtlText},
  tileHint: {fontSize: 13, color: MUTED, ...rtlText},
});

export const ui = {BG};
