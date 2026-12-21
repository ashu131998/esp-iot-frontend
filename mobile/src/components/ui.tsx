/**
 * The app's basic pieces, drawn as the website draws them (src/components/ui): buttons, text fields, cards, a screen,
 * the skeleton blocks a screen shows before its first data. Plain React Native views (no styling library at run time).
 */
import type { ComponentRef, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, font, radius, text } from '~/lib/theme';

/** Text in the app's font (Geist) and the website's colours. */
export function Text({ style, weight = 'regular', ...props }: TextProps & { weight?: keyof typeof font }) {
  return <RNText {...props} style={[styles.text, font[weight], style]} />;
}

/** A whole screen: the page's background, clear of the phone's bars (the bottom only when asked). */
export function Screen({ children, edges = ['top'], style }: { children: ReactNode; edges?: Edge[]; style?: StyleProp<ViewStyle> }) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]}>
      {children}
    </SafeAreaView>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title, onPress, variant = 'primary', size = 'md', disabled, loading, style, textStyle, icon, testID, accessibilityLabel,
}: {
  title: string;
  onPress?: PressableProps['onPress'];
  variant?: ButtonVariant;
  /** sm: a small text button; md: the website's; lg: a full-width form button (h-11 text-base). */
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: ReactNode;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(loading) }}
      disabled={off}
      onPress={onPress}
      android_ripple={{ color: variant === 'primary' || variant === 'danger' ? 'rgba(255,255,255,0.25)' : 'rgba(15,23,42,0.08)' }}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' ? styles.buttonSm : size === 'lg' ? styles.buttonLg : styles.buttonMd,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'danger' && styles.danger,
        pressed && variant === 'ghost' && { backgroundColor: colors.slate100 },
        off && styles.off,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={variant === 'primary' || variant === 'danger' ? '#fff' : colors.muted} style={styles.spinner} /> : icon}
      <Text
        weight="medium"
        style={[
          size === 'lg' ? text.base : text.sm,
          { color: variant === 'primary' || variant === 'danger' ? colors.primaryForeground : variant === 'ghost' ? colors.foreground : colors.foreground },
          textStyle,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

/** A labelled text field, as the website's Field + Input. */
export function Field({
  label, prefix, style, error, ref, ...props
}: TextInputProps & { label: string; prefix?: string; error?: boolean; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  return (
    <View>
      <Text weight="medium" style={[text.sm, styles.label]}>{label}</Text>
      <View style={[styles.inputRow, error && { borderColor: colors.red500 }]}>
        {prefix ? (
          <View style={styles.prefix}>
            <Text style={[text.sm, { color: colors.muted }]}>{prefix}</Text>
          </View>
        ) : null}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.slate400}
          {...props}
          accessibilityLabel={props.accessibilityLabel ?? label}
          style={[styles.input, font.regular, style]}
        />
      </View>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** A grey block standing in for content still on its way (a skeleton), as the website's animate-pulse blocks. */
export function Bone({ width, height, style }: { width?: ViewStyle['width']; height: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.bone, { width: width ?? '100%', height }, style]} />;
}

/** A refusal or a failure, in red, read out by screen readers. */
export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <Text accessibilityRole="alert" style={[text.sm, { color: colors.red600 }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.foreground },
  screen: { flex: 1, backgroundColor: colors.background },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, overflow: 'hidden', gap: 8 },
  buttonSm: { paddingHorizontal: 12, paddingVertical: 6, minHeight: 36 },
  buttonMd: { paddingHorizontal: 16, paddingVertical: 8, minHeight: 40 },
  buttonLg: { paddingHorizontal: 16, minHeight: 44, alignSelf: 'stretch' },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  danger: { backgroundColor: colors.red600 },
  off: { opacity: 0.5 },
  spinner: { marginRight: 2 },
  label: { marginBottom: 4 },
  inputRow: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card, overflow: 'hidden' },
  prefix: { justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.slate50, borderRightWidth: 1, borderRightColor: colors.border },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 12, fontSize: 16, color: colors.foreground },
  card: { backgroundColor: colors.card, borderRadius: radius.xxl, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 16 },
  bone: { backgroundColor: colors.slate200, borderRadius: radius.lg },
});
