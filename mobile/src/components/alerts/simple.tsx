/**
 * The website's plain phone pieces (src/components/ui/simple.tsx), drawn natively: one big status line (SummaryCard),
 * big numbers (NumberTile), titled rounded lists (ListGroup, ListRow) and the status dots' colours.
 */
import { CheckCircle2, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Tone } from '@/lib/tone';

import { Text } from '~/components/ui';
import { colors, radius, text } from '~/lib/theme';

/** The website's dot colours (TONE_DOT): emerald-500, amber-400, red-500, gray-300. */
export const TONE_DOT: Record<Tone, string> = { good: '#10b981', warn: '#fbbf24', bad: '#ef4444', idle: '#d1d5db' };
/** A number's bubble (TONE_BUBBLE): emerald-500, amber-500, red-500, gray-400. */
const TONE_BUBBLE: Record<Tone, string> = { good: '#10b981', warn: '#f59e0b', bad: '#ef4444', idle: '#9ca3af' };

export const GRAY_100 = '#f3f4f6';

export function Dot({ tone, size = 10, style }: { tone: Tone; size?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: TONE_DOT[tone] }, style]} />;
}

/** The one sentence a person should read first: a number in a coloured circle, else a check mark. */
export function SummaryCard({ tone, badge, title, subtitle, action }: {
  tone: Tone;
  badge?: string | number;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <View style={[styles.panel, styles.summary]}>
      {badge === undefined ? (
        <CheckCircle2 size={40} color={tone === 'good' ? TONE_DOT.good : '#9ca3af'} />
      ) : (
        <View style={[styles.bubble, { backgroundColor: TONE_BUBBLE[tone] }]}>
          <Text weight="bold" style={[text.lg, { color: '#fff' }]}>{badge}</Text>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="semibold" style={text.lg}>{title}</Text>
        {subtitle ? <Text style={[text.sm, styles.muted]}>{subtitle}</Text> : null}
      </View>
      {action ? <View>{action}</View> : null}
    </View>
  );
}

/** Big numbers, two to a row. */
export function NumberTiles({ children }: { children: ReactNode }) {
  return <View style={styles.tiles}>{children}</View>;
}

export function NumberTile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <View style={[styles.panel, styles.tile]}>
      <View style={styles.tileLabel}>
        {tone ? <Dot tone={tone} /> : null}
        <Text weight="medium" style={[text.sm, styles.muted, { flexShrink: 1 }]} numberOfLines={2}>{label}</Text>
      </View>
      <Text weight="bold" style={[text.xxl, styles.figure]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {hint ? <Text style={[text.xs, styles.muted]} numberOfLines={2}>{hint}</Text> : null}
    </View>
  );
}

/** A list's title line: its name, how many, and a hint or an action at the right. */
export function ListHeading({ title, count, hint, action }: { title: string; count?: number; hint?: string; action?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <Text weight="semibold" style={[text.sm, { flexShrink: 1 }]}>
        {title}
        {count !== undefined ? <Text style={[text.sm, styles.muted]}> · {count}</Text> : null}
      </Text>
      {hint || action ? (
        <View style={styles.headingEnd}>
          {hint ? <Text style={[text.xs, styles.muted]}>{hint}</Text> : null}
          {action}
        </View>
      ) : null}
    </View>
  );
}

/** A titled, rounded list: rows go inside, a thin line between them. */
export function ListGroup({ title, count, hint, action, children }: {
  title: string; count?: number; hint?: string; action?: ReactNode; children: ReactNode;
}) {
  const rows = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View>
      <ListHeading title={title} count={count} hint={hint} action={action} />
      <View style={[styles.panel, styles.group]}>
        {rows.map((row, i) => (
          <View key={i} style={i > 0 ? styles.divider : undefined}>{row}</View>
        ))}
      </View>
    </View>
  );
}

/**
 * One row of a list drawn row by row (a FlashList): the card's corners on its first and last rows, the line between
 * rows, as ListGroup draws them in one piece.
 */
export function GroupRow({ first, last, children }: { first: boolean; last: boolean; children: ReactNode }) {
  return (
    <View
      style={[
        styles.groupRow,
        first && styles.groupFirst,
        last && styles.groupLast,
        !first && styles.divider,
      ]}
    >
      {children}
    </View>
  );
}

/** One row: a coloured dot, a name, one plain sentence, an optional big value; a chevron when it opens something. */
export function ListRow({ tone, title, detail, value, valueHint, onPress }: {
  tone?: Tone;
  title: string;
  detail?: string;
  value?: string;
  valueHint?: string;
  onPress?: () => void;
}) {
  const body = (
    <>
      {tone ? <Dot tone={tone} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="medium" style={text.base} numberOfLines={2}>{title}</Text>
        {detail ? <Text style={[text.sm, styles.muted]} numberOfLines={1}>{detail}</Text> : null}
      </View>
      {value !== undefined ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text weight="semibold" style={[text.base, styles.figure]}>{value}</Text>
          {valueHint ? <Text style={[{ fontSize: 11, lineHeight: 14 }, styles.muted]}>{valueHint}</Text> : null}
        </View>
      ) : null}
      {onPress ? <ChevronRight size={16} color={colors.slate300} /> : null}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} android_ripple={{ color: GRAY_100 }} style={styles.row}>{body}</Pressable>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

/** A plain white card with a title, as the website's settings sections. */
export function Panel({ title, icon, children, style }: { title?: string; icon?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.panel, styles.section, style]}>
      {title ? (
        <View style={styles.sectionTitle}>
          {icon}
          <Text weight="semibold" style={text.sm}>{title}</Text>
        </View>
      ) : null}
      {children}
    </View>
  );
}

export const simpleStyles = StyleSheet.create({
  muted: { color: colors.muted },
});

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  figure: { fontVariant: ['tabular-nums'] },
  panel: {
    backgroundColor: colors.card, borderRadius: radius.xxl, borderWidth: 1, borderColor: GRAY_100, elevation: 1,
  },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 20 },
  bubble: { minWidth: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: 16, paddingVertical: 16 },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4, marginBottom: 8 },
  headingEnd: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  group: { overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e5e7eb' },
  groupRow: { backgroundColor: colors.card, borderLeftWidth: 1, borderRightWidth: 1, borderColor: GRAY_100, overflow: 'hidden' },
  groupFirst: { borderTopWidth: 1, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl },
  groupLast: { borderBottomWidth: 1, borderBottomLeftRadius: radius.xxl, borderBottomRightRadius: radius.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  section: { padding: 20 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
