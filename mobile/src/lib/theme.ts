/**
 * The website's look (src/app/globals.css and the Tailwind colours its phone screens use), for the native screens:
 * the same colours, font (Geist, built into the app) and sizes, so a screen looks the same whichever draws it.
 */
import { StyleSheet } from 'react-native';

export const colors = {
  background: '#f8fafc',
  foreground: '#0f172a',
  card: '#ffffff',
  border: '#e2e8f0',
  primary: '#2563eb',
  primaryForeground: '#ffffff',
  muted: '#64748b',
  sidebar: '#0a0e17',
  slate50: '#f8fafc',
  slate100: '#f1f5f9',
  slate200: '#e2e8f0',
  slate300: '#cbd5e1',
  slate400: '#94a3b8',
  slate500: '#64748b',
  slate600: '#475569',
  slate700: '#334155',
  gray100: '#f3f4f6',
  blue50: '#eff6ff',
  red50: '#fef2f2',
  red100: '#fee2e2',
  red500: '#ef4444',
  red600: '#dc2626',
  red700: '#b91c1c',
  amber50: '#fffbeb',
  amber100: '#fef3c7',
  amber200: '#fde68a',
  amber600: '#d97706',
  amber700: '#b45309',
  amber900: '#78350f',
  emerald50: '#ecfdf5',
  emerald100: '#d1fae5',
  emerald600: '#059669',
  emerald700: '#047857',
  orange50: '#fff7ed',
  orange600: '#ea580c',
  sky50: '#f0f9ff',
  sky700: '#0369a1',
  teal50: '#f0fdfa',
  teal700: '#0f766e',
  violet50: '#f5f3ff',
  violet700: '#6d28d9',
  brandBlue: '#0f172a',
  brandOrange: '#f5561e',
} as const;

export const font = {
  regular: { fontFamily: 'Geist', fontWeight: '400' },
  medium: { fontFamily: 'Geist', fontWeight: '500' },
  semibold: { fontFamily: 'Geist', fontWeight: '600' },
  bold: { fontFamily: 'Geist', fontWeight: '700' },
  mono: { fontFamily: 'GeistMono', fontWeight: '400' },
} as const;

/** Tailwind's text sizes (font size, line height). */
export const text = StyleSheet.create({
  xs: { fontSize: 12, lineHeight: 16 },
  sm: { fontSize: 14, lineHeight: 20 },
  base: { fontSize: 16, lineHeight: 24 },
  lg: { fontSize: 18, lineHeight: 28 },
  xl: { fontSize: 20, lineHeight: 28 },
  xxl: { fontSize: 24, lineHeight: 32 },
});

export const radius = { md: 6, lg: 8, xl: 12, xxl: 16, xxxl: 24, full: 999 } as const;

/** A card as the website draws one: white, a thin border, rounded. */
export const card = StyleSheet.create({
  base: { backgroundColor: colors.card, borderRadius: radius.xxl, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
