import type { Messages } from '../../translate';

/**
 * Gujarati for a machine's own stop reasons: the ones of a gangsaw (query-api stop-reasons.js; the general ones are in
 * alerts-app.ts) and the sheet on the machine's page that changes them (see lib/i18n/README.md). Key = the exact English text.
 */
export const stop_reasons: Messages = {
  'Block change': 'બ્લોક બદલવો',
  'No block to cut': 'કાપવા માટે બ્લોક નથી',
  'Blade change or tightening': 'બ્લેડ બદલવી કે કસવી',
  'Blade or segment broken': 'બ્લેડ કે સેગમેન્ટ તૂટ્યું',
  'Block cracked or moved': 'બ્લોકમાં તિરાડ કે બ્લોક ખસ્યો',
  'Water or slurry problem': 'પાણી કે સ્લરીની સમસ્યા',
  'Power cut': 'વીજળી ગઈ',
  'Electrical fault': 'ઇલેક્ટ્રિકલ ખામી',
  'Hydraulic fault': 'હાઇડ્રોલિક ખામી',
  'Stop reasons': 'બંધ થવાનાં કારણો',
  'Stop reasons for {machine}': '{machine} બંધ થવાનાં કારણો',
  'When this machine stops, its workers pick one of these. A stop that already has a reason keeps it.': 'આ મશીન બંધ થાય ત્યારે કારીગરો આમાંથી એક પસંદ કરે છે. જે સ્ટોપનું કારણ પહેલેથી નોંધાયેલું છે, તે એમ જ રહે છે.',
  'New reason': 'નવું કારણ',
  'Delete {reason}': '{reason} કાઢી નાખો',
  'Add a reason': 'કારણ ઉમેરો',
  'Keep at least one reason.': 'ઓછામાં ઓછું એક કારણ રાખો.',
  'At most {count} reasons.': 'વધુમાં વધુ {count} કારણો.',
  'The same reason is there twice.': 'એક જ કારણ બે વાર છે.',
  'Write the reason, or delete it.': 'કારણ લખો, અથવા તેને કાઢી નાખો.',
};
