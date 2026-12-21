/**
 * The app's language: English, Hindi or Gujarati, with the website's own words (src/lib/i18n: the English text is the
 * key, `t('Running')`), so a word is translated once for the phone, the web app and the computer. The choice is kept
 * on the phone (under the website's cookie name, fb_lang), told to the push code (notifications are worded in it) and
 * set as the web view's cookie (its pages show in it too).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import * as fmt from '@/lib/format';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale, type Locale } from '@/lib/i18n/locale';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import { makeTranslator, type Messages, type Translator } from '@/lib/i18n/translate';

import FloorBeatNative from '../../modules/floorbeat-native';
import { APP_GU, APP_HI } from './app-messages';
import { APP_URL } from './config';
import { kv } from './storage';

const MESSAGES: Record<Locale, Messages | null> = { en: null, hi: { ...hi, ...APP_HI }, gu: { ...gu, ...APP_GU } };

/** The language chosen on this phone; null before the first start's choice. */
export function chosenLocale(): Locale | null {
  const stored = kv.get(LOCALE_COOKIE);
  return isLocale(stored) ? stored : null;
}

/** The web view's pages in the app's language (the website reads its cookie). */
export function webLanguageCookie(locale: Locale): string {
  return `${LOCALE_COOKIE}=${locale}; Max-Age=${LOCALE_COOKIE_MAX_AGE}; Path=/; Secure; SameSite=Lax`;
}

function tellOthers(locale: Locale) {
  try {
    FloorBeatNative.setLanguage(locale);
  } catch {
    // the push code is not in this build (a test run): notifications stay in English
  }
  void FloorBeatNative.setCookie(APP_URL, webLanguageCookie(locale)).catch(() => undefined);
}

interface LocaleValue extends Translator {
  setLocale: (locale: Locale) => void;
  /** Whether the language has been chosen on this phone (the first start asks). */
  chosen: boolean;
}

const LocaleContext = createContext<LocaleValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => ({ locale: chosenLocale() ?? ('en' as Locale), chosen: chosenLocale() !== null }));
  const setLocale = useCallback((locale: Locale) => {
    kv.set(LOCALE_COOKIE, locale);
    tellOthers(locale);
    setState({ locale, chosen: true });
  }, []);
  const value = useMemo<LocaleValue>(
    () => ({ ...makeTranslator(MESSAGES[state.locale], state.locale), setLocale, chosen: state.chosen }),
    [state, setLocale],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useT(): LocaleValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useT outside LocaleProvider');
  return value;
}

/** Numbers and dates the website's way (Indian grouping, the factory's clock, 12-hour), in the app's language. */
export function useFormat() {
  const { locale } = useT();
  return useMemo(
    () => ({
      locale,
      int: (n: number) => fmt.formatInt(n, locale),
      decimal: (n: number, digits: number) => fmt.formatDecimal(n, digits, locale),
      compact: (n: number) => fmt.formatCompact(n, locale),
      dateTime: (v: string | number | Date) => fmt.formatDateTime(v, locale),
      time: (v: string | number | Date) => fmt.formatTime(v, locale),
      dayMonth: (v: string | number | Date) => fmt.formatDayMonth(v, locale),
      weekdayDayMonth: (v: string | number | Date) => fmt.formatWeekdayDayMonth(v, locale),
      fullDate: (v: string | number | Date) => fmt.formatFullDate(v, locale),
    }),
    [locale],
  );
}
