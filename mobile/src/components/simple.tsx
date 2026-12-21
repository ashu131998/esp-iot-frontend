/**
 * Plain, phone-style building blocks, as the website's (src/components/ui/simple.tsx): one big status line
 * (SummaryCard), a few big numbers (NumberTiles), and a titled list of rows (ListGroup).
 */
import { CircleCheck } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radius, text } from '~/lib/theme';

import { Text } from './ui';

export type Tone = 'good' | 'warn' | 'bad' | 'idle';

/** Tailwind's colours the website's tones use, beside the app's theme. */
const TW = {
  emerald500: '#10b981',
  amber400: '#fbbf24',
  amber500: '#f59e0b',
  gray300: '#d1d5db',
  gray400: '#9ca3af',
};

export const TONE_DOT: Record<Tone, string> = { good: TW.emerald500, warn: TW.amber400, bad: colors.red500, idle: TW.gray300 };
const TONE_BUBBLE: Record<Tone, string> = { good: TW.emerald500, warn: TW.amber500, bad: colors.red500, idle: TW.gray400 };
const TONE_SOFT: Record<Tone, { bg: string; fg: string }> = {
  good: { bg: colors.emerald50, fg: colors.emerald600 },
  warn: { bg: colors.amber50, fg: colors.amber600 },
  bad: { bg: colors.red50, fg: colors.red600 },
  idle: { bg: colors.slate100, fg: colors.slate600 },
};

/**
 * The one sentence a person should read first. `badge` shows a number in a coloured circle, `icon` a symbol for
 * numbers that are neither good nor bad (given its colour); with neither, a check mark.
 */
export function SummaryCard({ tone, badge, icon, title, subtitle }: {
  tone: Tone;
  badge?: string | number;
  icon?: (color: string) => ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={[styles.box, styles.summary]}>
      {icon ? (
        <View style={[styles.round, { backgroundColor: TONE_SOFT[tone].bg }]}>{icon(TONE_SOFT[tone].fg)}</View>
      ) : badge === undefined ? (
        <CircleCheck size={40} color={tone === 'good' ? TW.emerald500 : TW.gray400} />
      ) : (
        <View style={[styles.round, styles.bubble, { backgroundColor: TONE_BUBBLE[tone] }]}>
          <Text weight="bold" style={[text.lg, { color: '#fff' }]}>{badge}</Text>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="semibold" style={text.lg}>{title}</Text>
        {subtitle ? <Text style={[text.sm, { color: colors.muted }]}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

/** Big numbers, two to a row. */
export function NumberTiles({ children }: { children: ReactNode }) {
  return <View style={styles.tiles}>{children}</View>;
}

export function NumberTile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <View style={[styles.box, styles.tile]}>
      <View style={styles.tileLabel}>
        {tone ? <View style={[styles.dot, { backgroundColor: TONE_DOT[tone] }]} /> : null}
        <Text weight="medium" style={[text.sm, { color: colors.muted, flexShrink: 1 }]}>{label}</Text>
      </View>
      <Text weight="bold" style={[text.xxl, styles.number]}>{value}</Text>
      {hint ? <Text style={[text.xs, { color: colors.muted }]}>{hint}</Text> : null}
    </View>
  );
}

/** A titled, rounded list; rows go inside as children, a hairline between them. */
export function ListGroup({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <View>
      <Text weight="semibold" style={[text.sm, styles.groupTitle]}>
        {title}
        {count !== undefined ? <Text style={[text.sm, { color: colors.muted }]}>{` · ${count}`}</Text> : null}
      </Text>
      <View style={[styles.box, styles.group]}>{children}</View>
    </View>
  );
}

/** A line between two rows of a ListGroup. */
export function RowDivider() {
  return <View style={styles.divider} />;
}

/** Shown inside a ListGroup when it has nothing to list. */
export function ListEmpty({ children }: { children: ReactNode }) {
  return <Text style={[text.sm, styles.empty]}>{children}</Text>;
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.card, borderRadius: radius.xxl, borderWidth: 1, borderColor: colors.gray100, elevation: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 20 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bubble: { minWidth: 40, width: undefined, paddingHorizontal: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: '40%', paddingHorizontal: 16, paddingVertical: 16 },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  number: { marginTop: 4, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  groupTitle: { marginBottom: 8, paddingHorizontal: 4 },
  group: { overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.gray100, marginLeft: 16 },
  empty: { color: colors.muted, textAlign: 'center', paddingHorizontal: 16, paddingVertical: 24 },
});
