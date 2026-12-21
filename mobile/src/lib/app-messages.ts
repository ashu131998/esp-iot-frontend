/**
 * Words only the phone app says (the rest are the website's: src/lib/i18n/messages), in Hindi and Gujarati, as the
 * website keeps its own: the English text is the key. __tests__/i18n-coverage.test.ts checks every key the app's t() and tn() calls use
 * has both, here or on the website.
 */
import type { Messages } from '@/lib/i18n/translate';

import { ALERTS_GU, ALERTS_HI } from './messages/alerts';
import { PLANTS_GU, PLANTS_HI } from './messages/plants';

const BASE_HI: Messages = {
  // The offline screen (3.0.1's res/values-hi strings, as they were)
  'FloorBeat will show once the phone is back on the network.': 'फ़ोन के नेटवर्क पर वापस आते ही FloorBeat दिखेगा।',
  'FloorBeat tries again by itself.': 'FloorBeat अपने आप फिर से कोशिश करता है।',
};

const BASE_GU: Messages = {
  'FloorBeat will show once the phone is back on the network.': 'ફોન નેટવર્ક પર પાછો આવતાં જ FloorBeat દેખાશે.',
  'FloorBeat tries again by itself.': 'FloorBeat આપમેળે ફરી પ્રયાસ કરે છે.',
};

export const APP_HI: Messages = { ...BASE_HI, ...ALERTS_HI, ...PLANTS_HI };
export const APP_GU: Messages = { ...BASE_GU, ...ALERTS_GU, ...PLANTS_GU };
