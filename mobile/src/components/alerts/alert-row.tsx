/**
 * One alert in the inbox (the website's AlertRow): its colour, its whole title on up to two lines (bold while
 * unread), when (its day too where the list is not by day: "7 Dec, 06:51 PM") and where; a question mark while it
 * waits for an answer. A tap opens it at once, from this row's own copy (lib/alerts.ts useAlert).
 */
import { ChevronRight, CircleHelp } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { asksQuestion, severityTone, whereLabel } from '@/lib/alerts-app/model';
import type { MyAlert } from '@/lib/alerts-app/types';
import { alertWords } from '@/lib/alerts-app/view';

import { Text } from '~/components/ui';
import { useFormat, useT } from '~/lib/i18n';
import { colors, text } from '~/lib/theme';

import { Dot, GRAY_100 } from './simple';

export const AlertRow = memo(function AlertRow({ alert, many, day, onOpen }: {
  alert: MyAlert;
  /** The inbox spans several factories: the row names its factory too. */
  many: boolean;
  /** The day in words, for a row in a list that mixes days. */
  day: string | null;
  onOpen: (id: string) => void;
}) {
  const tr = useT();
  const f = useFormat();
  const unread = !alert.read_at;
  const where = whereLabel(alert, many);
  const { title } = alertWords(alert, tr);
  const when = `${day ? `${day}, ` : ''}${f.time(alert.created_at)}`;
  return (
    <Pressable
      testID={`alert-${alert.notification_id}`}
      accessibilityRole="link"
      accessibilityLabel={`${unread ? `${tr.t('Unread')}: ` : ''}${title}, ${when}${where ? `, ${where}` : ''}`}
      onPress={() => onOpen(alert.notification_id)}
      android_ripple={{ color: GRAY_100 }}
      style={[styles.row, unread && styles.unread]}
    >
      <Dot tone={severityTone(alert)} style={styles.dot} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight={unread ? 'semibold' : 'medium'} style={[text.base, { lineHeight: 22 }]} numberOfLines={2}>{title}</Text>
        <Text style={[text.sm, styles.muted]} numberOfLines={1}>
          <Text style={[text.sm, styles.muted, styles.figure]}>{when}</Text>
          {where ? ` · ${where}` : ''}
        </Text>
      </View>
      {asksQuestion(alert) ? <CircleHelp size={20} color="#f59e0b" /> : null}
      <ChevronRight size={16} color={colors.slate300} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  unread: { backgroundColor: 'rgba(255,247,237,0.5)' },
  dot: { alignSelf: 'flex-start', marginTop: 8 },
  muted: { color: colors.muted },
  figure: { fontVariant: ['tabular-nums'] },
});
