/**
 * The Stop summary tab (the website's AlertsStops; components/alerts/stop-summary.tsx) for the plant the person is at.
 * It is the factory's admins', while the factory's downtime section is on; anyone else opening it is told it is not
 * theirs.
 */
import { ScrollView, StyleSheet } from 'react-native';

import { Panel } from '~/components/alerts/simple';
import { StopSummarySkeleton } from '~/components/alerts/skeletons';
import { StopSummaryScreen } from '~/components/alerts/stop-summary';
import { Text } from '~/components/ui';
import { useCanWriteFactory, useStopsTab } from '~/lib/alerts';
import { useT } from '~/lib/i18n';
import { text } from '~/lib/theme';

export default function Stops() {
  const { t } = useT();
  const { factoryId, allowed } = useStopsTab();
  const canWrite = useCanWriteFactory();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {allowed === false ? (
        <Panel style={styles.center}>
          <Text weight="medium" style={[text.base, { textAlign: 'center' }]}>{t('The Stop summary is not available for this account.')}</Text>
        </Panel>
      ) : !factoryId ? (
        <StopSummarySkeleton />
      ) : (
        <StopSummaryScreen factoryId={factoryId} canWrite={canWrite} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 32 },
  center: { alignItems: 'center', paddingVertical: 32 },
});
