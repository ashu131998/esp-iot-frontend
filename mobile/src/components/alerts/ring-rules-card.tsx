/**
 * Settings, for an admin: when their phone rings (the website's RingRulesCard; src/lib/alerts-app/ring-rules.ts):
 * ringing hours, a stopped machine ringing outside them, and which kinds ring. An alert that does not ring still comes
 * into the inbox. Each change is saved at once (shown at once, put back if the save fails). Not shown to workers.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Switch, View } from 'react-native';

import {
  RING_KINDS, RING_RULES_QUERY_KEY, clockLabel, timeChoices, withChange, type RingKind, type RingRules, type RingRulesAnswer,
} from '@/lib/alerts-app/ring-rules';

import { Bone, Text } from '~/components/ui';
import { alertsCalls } from '~/lib/alerts';
import { useT } from '~/lib/i18n';
import { useSession } from '~/lib/session';
import { colors, radius, text } from '~/lib/theme';

import { Panel } from './simple';
import { Sheet } from './sheet';

const TIMES = timeChoices();

export function RingRulesCard() {
  const { t } = useT();
  const session = useSession();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: RING_RULES_QUERY_KEY, queryFn: ({ signal }) => alertsCalls.ringRules(signal), staleTime: 60_000 });
  const [note, setNote] = useState<'saved' | 'failed' | null>(null);
  const save = useMutation({
    mutationFn: (rules: RingRules) => alertsCalls.saveRingRules(rules),
    onMutate: (rules) => {
      setNote(null);
      const before = queryClient.getQueryData<RingRulesAnswer>(RING_RULES_QUERY_KEY);
      if (before) queryClient.setQueryData<RingRulesAnswer>(RING_RULES_QUERY_KEY, { ...before, rules });
      return { before };
    },
    onSuccess: (answer) => {
      queryClient.setQueryData(RING_RULES_QUERY_KEY, answer);
      setNote('saved');
    },
    onError: (_err, _rules, context) => {
      if (context?.before) queryClient.setQueryData(RING_RULES_QUERY_KEY, context.before);
      setNote('failed');
    },
  });

  const answer = query.data;
  // While the rules are on their way an admin's card holds its place (a worker has none): nothing jumps when it comes.
  if (query.isPending) return session.status === 'in' && session.user.role === 'admin' ? <RingRulesPlaceholder /> : null;
  if (!answer?.allowed) return null;
  const { rules } = answer;
  const change = (c: Parameters<typeof withChange>[1]) => save.mutate(withChange(rules, c));
  const kindLabel: Record<RingKind, string> = {
    machine_stopped: t('Machine stopped'),
    machine_running: t('Machine running again'),
    camera: t('Cameras'),
    shift: t('Shift reminders'),
  };

  return (
    <Panel title={t('When my phone rings')} icon={<BellOff size={16} color={colors.foreground} />}>
      <Text style={[text.sm, styles.muted, { marginTop: 4 }]}>{t('Alerts that do not ring still come into your inbox.')}</Text>
      <View style={{ marginTop: 16, gap: 12 }}>
        <SwitchRow label={t('Only between these hours')} on={rules.hours.on} onChange={(on) => change({ hours: { on } })} />
        {rules.hours.on ? (
          <View style={styles.hours}>
            <View style={styles.timeRow}>
              <TimeSelect label={t('From')} value={rules.hours.from} onChange={(from) => change({ hours: { from } })} />
              <Text style={[text.sm, styles.muted]}>{t('to')}</Text>
              <TimeSelect label={t('To')} value={rules.hours.to} onChange={(to) => change({ hours: { to } })} />
            </View>
            <SwitchRow label={t('A stopped machine always rings')} on={rules.machine_always} onChange={(on) => change({ machine_always: on })} />
          </View>
        ) : null}
      </View>
      <Text weight="medium" style={[text.xs, styles.muted, styles.caps, { marginTop: 20 }]}>{t('What rings')}</Text>
      <View style={{ marginTop: 8, gap: 12 }}>
        {RING_KINDS.map((kind) => (
          <SwitchRow key={kind} label={kindLabel[kind]} on={rules.kinds[kind]} onChange={(on) => change({ kind: [kind, on] })} />
        ))}
      </View>
      {note ? (
        <Text accessibilityLiveRegion="polite" style={[text.sm, { marginTop: 12, color: note === 'saved' ? colors.emerald700 : colors.red700 }]}>
          {note === 'saved' ? t('Saved') : t('Could not save. Try again.')}
        </Text>
      ) : null}
    </Panel>
  );
}

/** The card's own headings with a bar where each switch will be. */
function RingRulesPlaceholder() {
  const { t } = useT();
  return (
    <Panel title={t('When my phone rings')} icon={<BellOff size={16} color={colors.foreground} />}>
      <Text style={[text.sm, styles.muted, { marginTop: 4 }]}>{t('Alerts that do not ring still come into your inbox.')}</Text>
      <Bone height={28} style={{ marginTop: 16 }} />
      <Text weight="medium" style={[text.xs, styles.muted, styles.caps, { marginTop: 20 }]}>{t('What rings')}</Text>
      <View style={{ marginTop: 8, gap: 12 }}>
        {RING_KINDS.map((kind) => <Bone key={kind} height={28} />)}
      </View>
    </Panel>
  );
}

function SwitchRow({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <View style={styles.switchRow}>
      <Text style={[text.sm, { flex: 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={on}
        onValueChange={onChange}
        trackColor={{ false: '#d1d5db', true: colors.primary }}
        thumbColor="#ffffff"
      />
    </View>
  );
}

/** A time of day, picked from a sheet of every half hour (the website's select). */
function TimeSelect({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const at = Math.max(0, TIMES.indexOf(value));
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${clockLabel(value)}`} onPress={() => setOpen(true)} style={styles.select}>
        <Text style={text.sm}>{clockLabel(value)}</Text>
        <ChevronDown size={16} color={colors.muted} />
      </Pressable>
      {open ? (
        <Sheet title={label} onClose={() => setOpen(false)} scroll={false}>
          <FlatList
            data={TIMES}
            keyExtractor={(time) => time}
            initialScrollIndex={Math.max(0, at - 3)}
            getItemLayout={(_, index) => ({ length: 48, offset: 48 * index, index })}
            style={{ maxHeight: 420 }}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: item === value }}
                onPress={() => {
                  setOpen(false);
                  if (item !== value) onChange(item);
                }}
                style={[styles.option, item === value && styles.optionOn]}
              >
                <Text weight={item === value ? 'semibold' : 'regular'} style={[text.base, item === value && { color: colors.primary }]}>{clockLabel(item)}</Text>
              </Pressable>
            )}
          />
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  caps: { textTransform: 'uppercase', letterSpacing: 0.6 },
  hours: { gap: 12, borderRadius: radius.xl, backgroundColor: '#f9fafb', padding: 12 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32 },
  select: {
    flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card,
  },
  option: { height: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.lg },
  optionOn: { backgroundColor: colors.blue50 },
});
