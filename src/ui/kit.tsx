import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { useWiggle, usePop as useScalePop } from './motion';
import { accent, useTheme } from './theme';

export function Check({ on, color, size = 40, onPress, label }: { on: boolean; color?: string; size?: number; onPress: () => void; label: string }) {
  const { c } = useTheme();
  const col = color ?? accent.ok;
  const pop = useScalePop(on);
  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      hitSlop={6}
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: on ? col : color ?? c.line, backgroundColor: on ? col : 'transparent', alignItems: 'center', justifyContent: 'center' }}
    >
      {on ? <Ionicons name="checkmark" size={size * 0.55} color="#fff" /> : null}
    </Pressable>
    </Animated.View>
  );
}

export function Bell({ on, onPress, label, small }: { on: boolean; onPress: () => void; label: string; small?: boolean }) {
  const { c } = useTheme();
  const s = small ? 36 : 44;
  const rot = useWiggle(on);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      hitSlop={4}
      style={{ width: s, height: s, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? accent.coral : c.line, backgroundColor: on ? accent.coral : 'transparent' }}
    >
      <Animated.View style={{ transform: [{ rotate: rot }] }}>
        <Ionicons name={on ? 'notifications' : 'notifications-off-outline'} size={small ? 16 : 20} color={on ? '#fff' : c.mute} />
      </Animated.View>
    </Pressable>
  );
}

export function Btn({ title, onPress, kind = 'plain', style }: { title: string; onPress: () => void; kind?: 'plain' | 'primary' | 'danger'; style?: ViewStyle }) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? accent.coral : 'transparent';
  const border = kind === 'primary' ? accent.coral : kind === 'danger' ? accent.coral : c.line;
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? accent.coral : c.ink;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: border, backgroundColor: kind === 'plain' ? c.card : bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }, style]}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, color }: { label: string; on: boolean; onPress: () => void; color?: string }) {
  const { c } = useTheme();
  const col = color ?? c.teal;
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 12, minHeight: 38, justifyContent: 'center', borderRadius: 19, borderWidth: 1, borderColor: on ? col : c.line, backgroundColor: on ? col : c.card, marginRight: 8, marginBottom: 8 }}>
      <Text style={{ color: on ? '#fff' : c.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: c.mute, fontSize: 13, fontWeight: '600', marginBottom: 4 }}>{props.label}</Text>
      <TextInput placeholderTextColor={c.mute} {...props} style={[{ fontSize: 16, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, color: c.ink }, props.style]} />
    </View>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ color: c.mute, fontSize: 13, fontWeight: '600', marginTop: 14, marginBottom: 6 }}>{children}</Text>;
}

export function ToggleRow({ title, detail, value, onChange }: { title: string; detail?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 12, marginTop: 8 }}>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={{ color: c.ink, fontWeight: '600', fontSize: 15 }}>{title}</Text>
        {detail ? <Text style={{ color: c.mute, fontSize: 13, marginTop: 2 }}>{detail}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: accent.ok, false: c.line }} thumbColor="#fff" accessibilityLabel={title} />
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.45)' }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '88%' }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
            <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800', marginBottom: 6 }}>{title}</Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Two-tap delete button. */
export function DeleteBtn({ title, onConfirm }: { title: string; onConfirm: () => void }) {
  const [sure, setSure] = useState(false);
  return <Btn kind="danger" title={sure ? 'Tap again to delete' : title} onPress={() => (sure ? onConfirm() : setSure(true))} style={{ marginTop: 10 }} />;
}

// ---------- toast and the top popup ----------
interface Pop {
  toast: (msg: string) => void;
  popup: (text: string, ms?: number) => void;
}
const PopCtx = createContext<Pop>({ toast: () => {}, popup: () => {} });
export const usePop = () => useContext(PopCtx);

export function PopProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const [msg, setMsg] = useState<{ text: string; kind: 'toast' | 'popup' } | null>(null);
  const op = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback(
    (text: string, kind: 'toast' | 'popup', ms: number) => {
      if (timer.current) clearTimeout(timer.current);
      setMsg({ text, kind });
      op.setValue(0);
      Animated.spring(op, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }).start();
      timer.current = setTimeout(() => Animated.timing(op, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null)), ms);
    },
    [op],
  );
  const value = React.useMemo<Pop>(() => ({ toast: (t) => show(t, 'toast', 1800), popup: (t, ms = 3000) => show(t, 'popup', ms) }), [show]);
  return (
    <PopCtx.Provider value={value}>
      {children}
      {msg ? (
        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: op.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }, { scale: op.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
          <Pressable
            onPress={() => op.setValue(0)}
            style={
              msg.kind === 'popup'
                ? { position: 'absolute', top: 56, left: 12, right: 12, minHeight: 96, backgroundColor: c.card, borderRadius: 18, borderWidth: 2, borderColor: accent.ok, padding: 18, alignItems: 'center', justifyContent: 'center', elevation: 8 }
                : { position: 'absolute', top: 56, alignSelf: 'center', maxWidth: '88%', backgroundColor: c.ink, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16, elevation: 8 }
            }
          >
            <Text style={msg.kind === 'popup' ? { color: c.ink, fontSize: 22, lineHeight: 36, textAlign: 'center', writingDirection: 'rtl', fontWeight: '700' } : { color: c.bg, fontSize: 14, fontWeight: '600', textAlign: 'center' }}>
              {msg.text}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </PopCtx.Provider>
  );
}
