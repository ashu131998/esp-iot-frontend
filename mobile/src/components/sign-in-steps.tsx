/**
 * Signing in, in steps, as the website's SignInSteps (src/components/auth/sign-in-steps.tsx), with its words and its
 * rules: a mobile number first, then the 6-digit code sent to it on WhatsApp (on stage, shown on the screen), or "Use
 * email and password instead"; when the code or the password fits accounts at more than one factory, a next step asks
 * which. The refusals say what the website says (src/lib/sign-in-code.ts).
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AlertsApiError } from '@/lib/alerts-app/api-error';
import type { Plant } from '@/lib/alerts-app/types';
import { codeDigits, indianMobile, showMobile } from '@/lib/indian-mobile';
import type { OtpSignIn } from '@/lib/otp-sign-in';
import { codeSignInError, sendCodeError } from '@/lib/sign-in-code';

import { useT } from '~/lib/i18n';
import { sendSignInCode, signInWithCode, signInWithPassword, type SignInResult } from '~/lib/sign-in';
import { colors, font, radius, text } from '~/lib/theme';

import { Button, ErrorText, Field, Text } from './ui';

export function SignInSteps({ otp, forgot }: { otp: OtpSignIn; forgot: string }) {
  const { t } = useT();
  const codesOn = otp.available;
  const [mode, setMode] = useState<'phone' | 'password'>(codesOn ? 'phone' : 'password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [typedPhone, setTypedPhone] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [choices, setChoices] = useState<Plant[] | null>(null);
  const [factoryId, setFactoryId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);

  // The API's answer on WhatsApp codes may come after the first frame: the steps follow it.
  useEffect(() => {
    if (codesOn) setMode((m) => (m === 'password' && !email && !password ? 'phone' : m));
  }, [codesOn, email, password]);

  // The "Resend code" countdown: a tick a second while it runs.
  useEffect(() => {
    if (resendAt <= Date.now()) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  /** Signs in (or reaches the factory step): the shared end of both ways. Signed in, the app moves on by itself. */
  async function finish(attempt: () => Promise<SignInResult>, failed: (err: unknown) => void) {
    setError('');
    setNote('');
    setLoading(true);
    let leaving = false;
    try {
      const result = await attempt();
      if (result.choose) {
        setChoices(result.choose);
        setFactoryId(result.choose[0]?.factory_id ?? null);
        return;
      }
      leaving = true;
    } catch (err) {
      failed(err);
    } finally {
      if (!leaving) setLoading(false);
    }
  }

  function withPassword() {
    return finish(
      () => signInWithPassword({ email: email.trim(), password, factory_id: choices ? factoryId : null }),
      (err) => {
        // The password changed, or was mistyped, between the steps: back to the first.
        if (err instanceof AlertsApiError && err.status === 401) {
          setChoices(null);
          setError(t('Wrong email or password.'));
        } else if (err instanceof AlertsApiError && err.status === 429) setError(t('Too many attempts. Wait a minute and try again.'));
        else if (err instanceof AlertsApiError) setError(err.message);
        else setError(t('Could not sign in. Check your connection and try again.'));
      },
    );
  }

  function withCode() {
    if (!phone) return Promise.resolve();
    return finish(
      () => signInWithCode({ phone, code, factory_id: choices ? factoryId : null }),
      (err) => {
        if (err instanceof AlertsApiError && (err.status === 401 || err.status === 429)) {
          setChoices(null);   // back to the code: a new one may be needed
          setCode('');
        }
        setError(codeSignInError(err, t));
      },
    );
  }

  async function askForCode(number: string) {
    setError('');
    setNote('');
    setLoading(true);
    try {
      const sent = await sendSignInCode(number);
      setPhone(number);
      setCode('');
      setTestCode(sent.testCode);
      setResendAt(Date.now() + sent.resendIn * 1000);
      setNow(Date.now());
      return true;
    } catch (err) {
      setError(sendCodeError(err, t));
      return false;
    } finally {
      setLoading(false);
    }
  }

  const switchTo = (next: 'phone' | 'password') => {
    setMode(next);
    setChoices(null);
    setError('');
    setNote('');
  };

  if (choices) {
    return (
      <View key="factory" style={styles.form}>
        <View>
          <Text weight="semibold" style={text.base}>{t('Choose your factory')}</Text>
          <Text style={[text.sm, styles.muted, { marginTop: 4 }]}>
            {mode === 'phone'
              ? t('This number signs in at more than one factory. Which one are you signing in to?')
              : t('This email signs in at more than one factory. Which one are you signing in to?')}
          </Text>
          <View accessibilityRole="radiogroup" style={{ marginTop: 12, gap: 8 }}>
            {choices.map((plant) => {
              const on = factoryId === plant.factory_id;
              return (
                <Pressable
                  key={plant.factory_id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setFactoryId(plant.factory_id)}
                  style={[styles.plant, on && styles.plantOn]}
                >
                  <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text weight="medium" style={text.sm} numberOfLines={2}>{plant.name}</Text>
                    <Text style={[text.xs, styles.muted, font.mono]} numberOfLines={1}>{plant.factory_id}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
        <ErrorText>{error}</ErrorText>
        <Button
          size="lg"
          title={loading ? t('Signing in…') : t('Sign in')}
          loading={loading}
          disabled={!factoryId}
          onPress={() => void (mode === 'phone' ? withCode() : withPassword())}
        />
        <Button
          size="lg"
          variant="ghost"
          title={t('Back')}
          disabled={loading}
          onPress={() => {
            setChoices(null);
            setError('');
          }}
        />
      </View>
    );
  }

  if (mode === 'phone' && phone) {
    return (
      <View key="code" style={styles.form}>
        <Text style={[text.sm, styles.muted]}>{t('We sent a 6-digit code on WhatsApp to {number}.', { number: showMobile(phone) })}</Text>
        {testCode ? (
          <View style={styles.testCode} accessibilityLiveRegion="polite">
            <Text style={[text.sm, { color: colors.amber900 }]}>{t('Test mode: nothing is sent. Your code is {code}.', { code: testCode })}</Text>
          </View>
        ) : null}
        <Field
          testID="code"
          label={t('Code')}
          value={code}
          onChangeText={(v) => setCode(codeDigits(v))}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={6}
          autoFocus
          style={[font.mono, styles.codeInput]}
          onSubmitEditing={() => {
            if (code.length === 6) void withCode();
          }}
        />
        <ErrorText>{error}</ErrorText>
        {note && !error ? <Text style={[text.sm, { color: colors.emerald700 }]}>{note}</Text> : null}
        <Button
          size="lg"
          testID="sign-in"
          title={loading ? t('Signing in…') : t('Sign in')}
          loading={loading}
          disabled={code.length !== 6}
          onPress={() => void withCode()}
        />
        <View style={styles.row}>
          <Button
            size="sm"
            variant="ghost"
            title={t('Change number')}
            disabled={loading}
            onPress={() => {
              setPhone(null);
              setCode('');
              setTestCode(null);
              setError('');
              setNote('');
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            title={resendIn > 0 ? t('Resend code in {n} s', { n: resendIn }) : t('Resend code')}
            disabled={loading || resendIn > 0}
            onPress={() => {
              void askForCode(phone).then((ok) => {
                if (ok) setNote(t('A new code is on its way.'));
              });
            }}
          />
        </View>
        <Text style={[text.xs, styles.muted]}>{t('No message? Check the number. If it is right, ask your factory admin to add it to your account.')}</Text>
      </View>
    );
  }

  if (mode === 'phone') {
    const submit = () => {
      const number = indianMobile(typedPhone);
      if (!number) {
        setError(t('Enter a 10-digit Indian mobile number.'));
        return;
      }
      void askForCode(number);
    };
    return (
      <View key="phone" style={styles.form}>
        <Field
          testID="phone"
          label={t('Mobile number')}
          prefix="+91"
          value={typedPhone}
          onChangeText={setTypedPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          placeholder="98765 43210"
          maxLength={16}
          returnKeyType="send"
          onSubmitEditing={submit}
        />
        <ErrorText>{error}</ErrorText>
        <Button size="lg" testID="send-code" title={loading ? t('Sending…') : t('Send code on WhatsApp')} loading={loading} onPress={submit} />
        <Button size="lg" variant="ghost" title={t('Use email and password instead')} disabled={loading} onPress={() => switchTo('password')} />
        <Text style={[text.xs, styles.muted]}>{t('Use the mobile number on your FloorBeat account. Your factory admin can add it on the Team page.')}</Text>
      </View>
    );
  }

  return (
    <View key="account" style={styles.form}>
      {/* An email keyboard, but any login is accepted: stage's test logins are usernames. */}
      <Field
        testID="email"
        label={t('Email')}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="next"
      />
      <Field
        testID="password"
        label={t('Password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        returnKeyType="go"
        onSubmitEditing={() => void withPassword()}
      />
      <ErrorText>{error}</ErrorText>
      <Button size="lg" testID="sign-in" title={loading ? t('Signing in…') : t('Sign in')} loading={loading} onPress={() => void withPassword()} />
      {codesOn ? (
        <Button size="lg" variant="ghost" title={t('Sign in with your mobile number instead')} disabled={loading} onPress={() => switchTo('phone')} />
      ) : null}
      <Text style={[text.xs, styles.muted]}>{forgot}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 24, gap: 16 },
  muted: { color: colors.muted },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  testCode: { borderWidth: 1, borderColor: colors.amber200, backgroundColor: colors.amber50, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
  codeInput: { textAlign: 'center', fontSize: 18, letterSpacing: 7 },
  plant: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, paddingHorizontal: 12, paddingVertical: 12 },
  plantOn: { borderColor: colors.primary, backgroundColor: 'rgba(239,246,255,0.6)' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.slate400, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
});
