import type { Messages } from '../../translate';

/**
 * Hindi for a machine's own stop reasons: the ones of a gangsaw (query-api stop-reasons.js; the general ones are in
 * alerts-app.ts) and the sheet on the machine's page that changes them (see lib/i18n/README.md). Key = the exact English text.
 */
export const stop_reasons: Messages = {
  'Block change': 'ब्लॉक बदलना',
  'No block to cut': 'काटने के लिए ब्लॉक नहीं',
  'Blade change or tightening': 'ब्लेड बदलना या कसना',
  'Blade or segment broken': 'ब्लेड या सेगमेंट टूटा',
  'Block cracked or moved': 'ब्लॉक में दरार या ब्लॉक हिला',
  'Water or slurry problem': 'पानी या स्लरी की समस्या',
  'Power cut': 'बिजली गई',
  'Electrical fault': 'इलेक्ट्रिकल खराबी',
  'Hydraulic fault': 'हाइड्रोलिक खराबी',
  'Stop reasons': 'रुकने के कारण',
  'Stop reasons for {machine}': '{machine} रुकने के कारण',
  'When this machine stops, its workers pick one of these. A stop that already has a reason keeps it.': 'यह मशीन रुकने पर कारीगर इनमें से एक चुनते हैं। जिस रुकावट का कारण पहले से दर्ज है, वह वैसा ही रहता है।',
  'New reason': 'नया कारण',
  'Delete {reason}': '{reason} हटाएँ',
  'Add a reason': 'कारण जोड़ें',
  'Keep at least one reason.': 'कम से कम एक कारण रखें।',
  'At most {count} reasons.': 'ज़्यादा से ज़्यादा {count} कारण।',
  'The same reason is there twice.': 'एक ही कारण दो बार है।',
  'Write the reason, or delete it.': 'कारण लिखें, या उसे हटाएँ।',
};
