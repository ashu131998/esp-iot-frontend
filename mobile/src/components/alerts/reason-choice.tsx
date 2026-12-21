/**
 * Why a machine stopped (the website's ReasonChoice and GiveReasonSheet): the reasons to pick from, then Submit. A
 * stop's reason is given once, by anyone, and can never be changed after (the owner, 2026-12-18: "give submit
 * button, this reason cannot be changed later"), so nothing is sent on a tap: the person picks, looks, and submits.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { alreadyGiven } from '@/lib/alerts-app/api-error';
import { ALERTS_QUERY_KEY } from '@/lib/alerts-app/model';
import { reasonWords } from '@/lib/alerts-app/view';
import { alertsQueryKeys } from '@/lib/alerts-query-keys';
import { stopSummaryAllKey } from '@/lib/stop-summary';

import { Button, Text } from '~/components/ui';
import { alertsCalls } from '~/lib/alerts';
import { useT } from '~/lib/i18n';
import { colors, radius, text } from '~/lib/theme';

import { Sheet } from './sheet';

export interface ReasonOption {
  /** What is sent when it is chosen (an alert's reply id, or a reason's code). */
  id: string;
  /** The reason in English, as the server names it (shown in the person's language). */
  label: string;
}

export function ReasonChoice({ options, pending, onSubmit }: {
  options: ReasonOption[];
  /** The answer is being sent: nothing can be changed or sent again. */
  pending: boolean;
  onSubmit: (option: ReasonOption) => void;
}) {
  const { t } = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = options.find((o) => o.id === picked) ?? null;
  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Why did it stop?')} style={{ gap: 8 }}>
        {options.map((option) => {
          const on = option.id === picked;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: pending }}
              disabled={pending}
              onPress={() => setPicked(option.id)}
              style={[styles.option, on && styles.optionOn, pending && { opacity: 0.6 }]}
            >
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              <Text weight="medium" style={[text.base, { flex: 1 }]} numberOfLines={2}>{reasonWords(option.label, t)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button
        size="lg"
        style={{ marginTop: 16, minHeight: 48 }}
        title={pending ? t('Sending…') : t('Submit')}
        loading={pending}
        disabled={!chosen}
        onPress={() => {
          if (chosen) onSubmit(chosen);
        }}
      />
      <Text style={[text.xs, { color: colors.muted, textAlign: 'center', marginTop: 8 }]}>{t('Check before you submit: the reason cannot be changed later.')}</Text>
    </View>
  );
}

/** A stop the reason is asked for: what the sheet needs to name it. */
export interface ReasonStop {
  report_id: string;
  machine_id: string;
  machine_name: string | null;
}

/**
 * The reason for one stop, from the Stop summary: a sheet with the factory's reasons and Submit. Given first somewhere
 * else in the meantime (a worker's phone): it says so with that reason, and nothing is changed.
 */
export function GiveReasonSheet({ factoryId, stop, when, onClose }: {
  factoryId: string;
  stop: ReasonStop;
  when?: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const reasons = useQuery({
    queryKey: alertsQueryKeys.downtimeReasons(factoryId),
    queryFn: ({ signal }) => alertsCalls.downtimeReasons(factoryId, signal),
    staleTime: Infinity,
  });
  /** Every list that shows this stop, or the alerts asking its reason, is asked for again. */
  const refreshStops = () => {
    void queryClient.invalidateQueries({ queryKey: stopSummaryAllKey(factoryId) });
    void queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ['me-alert'] });
  };
  const give = useMutation({
    mutationFn: (option: ReasonOption) => alertsCalls.setDowntimeReason(factoryId, stop.report_id, option.id),
    onSuccess: () => {
      refreshStops();
      onClose();
    },
    onError: refreshStops,
  });
  const machine = stop.machine_name ?? stop.machine_id;
  const options: ReasonOption[] = (reasons.data?.reasons ?? []).map((r) => ({ id: r.code, label: r.title }));
  const given = alreadyGiven(give.error);

  return (
    <Sheet title={t('Why did {machine} stop?', { machine })} onClose={onClose}>
      {when ? <Text style={[text.sm, { color: colors.muted, marginBottom: 16 }]}>{when}</Text> : null}
      {given !== null ? (
        <View style={{ gap: 16 }}>
          <Text accessibilityLiveRegion="polite" style={text.sm}>
            {given
              ? t("Someone already gave this stop's reason: {reason}. It cannot be changed.", { reason: reasonWords(given, t) })
              : t("Someone already gave this stop's reason. It cannot be changed.")}
          </Text>
          <Button size="lg" variant="secondary" title={t('Close')} onPress={onClose} />
        </View>
      ) : reasons.isPending ? (
        <Text style={[text.sm, styles.center]}>{t('Loading…')}</Text>
      ) : options.length === 0 ? (
        <Text style={[text.sm, styles.center]}>{t('Could not load the reasons. Try again.')}</Text>
      ) : (
        <>
          <ReasonChoice options={options} pending={give.isPending} onSubmit={(option) => give.mutate(option)} />
          {give.isError ? (
            <Text accessibilityRole="alert" style={[text.sm, { color: colors.red600, textAlign: 'center', marginTop: 8 }]}>{t('Could not save the reason. Try again.')}</Text>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: 'rgba(37,99,235,0.05)' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#d1d5db', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  center: { color: colors.muted, textAlign: 'center', paddingVertical: 24 },
});
