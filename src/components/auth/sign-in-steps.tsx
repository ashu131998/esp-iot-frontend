'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AlertsApiError, appLogin, sendSignInCode, signInWithCode, type AppLoginResult } from '@/lib/alerts-app/api';
import type { Plant } from '@/lib/alerts-app/types';
import { useT } from '@/lib/i18n/context';
import { codeDigits, indianMobile, showMobile } from '@/lib/indian-mobile';
import type { OtpSignIn } from '@/lib/otp-sign-in';
import { codeSignInError, sendCodeError } from '@/lib/sign-in-code';

/**
 * Signing in to a FloorBeat phone app (the alerts app, the dashboard app), in steps.
 *
 * With WhatsApp codes on (`otp`, the API says so): a mobile number first, then the 6-digit code sent
 * to it on WhatsApp (on stage, shown on the page); "Use email and password instead" switches to the
 * other way. Otherwise an email and a password, no factory to type. Either one usually fits one
 * account, signed in at once; when it fits accounts at more than one factory, a next step asks which,
 * listing those (it comes only once the code or the password is right). `onSignedIn` moves on; the
 * button stays "Signing in…" meanwhile. `choices`: the factories to start that step with; `start`: a
 * number whose code was just sent, to start at the code step (both for pages drawn in tests).
 */
export function SignInSteps({
  onSignedIn, forgot, choices: startChoices = null, otp = null, start = null,
}: {
  onSignedIn: () => void;
  /** What someone who forgot their password is told. */
  forgot: string;
  choices?: Plant[] | null;
  otp?: OtpSignIn | null;
  start?: { phone: string; testCode?: string | null } | null;
}) {
  const { t } = useT();
  const codesOn = Boolean(otp?.available);
  const [mode, setMode] = useState<'phone' | 'password'>(codesOn || start ? 'phone' : 'password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [typedPhone, setTypedPhone] = useState('');
  const [phone, setPhone] = useState<string | null>(start ? indianMobile(start.phone) : null);
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState<string | null>(start?.testCode ?? null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [choices, setChoices] = useState<Plant[] | null>(startChoices);
  const [factoryId, setFactoryId] = useState<string | null>(startChoices?.[0]?.factory_id ?? null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);

  // The "Resend code" countdown: a tick a second while it runs.
  useEffect(() => {
    if (resendAt <= Date.now()) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  /** Signs in (or reaches the factory step): the shared end of both ways. */
  async function finish(attempt: () => Promise<AppLoginResult>, failed: (err: unknown) => void) {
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
      onSignedIn();
    } catch (err) {
      failed(err);
    } finally {
      if (!leaving) setLoading(false);
    }
  }

  function signInWithPassword() {
    return finish(
      () => appLogin({ email: email.trim(), password, factory_id: choices ? factoryId : null }),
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

  function signInWithTheCode() {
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

  // Each step is a form of its own (the keys): were its buttons reused, "Back" would become the first
  // step's "Sign in" while the tap on it is still being handled, and submit it.
  if (choices) {
    return (
      <form
        key="factory"
        onSubmit={(e) => {
          e.preventDefault();
          void (mode === 'phone' ? signInWithTheCode() : signInWithPassword());
        }}
        className="mt-6 space-y-4"
      >
        <fieldset>
          <legend className="text-base font-semibold text-foreground">{t('Choose your factory')}</legend>
          <p className="mt-1 text-sm text-muted">
            {mode === 'phone'
              ? t('This number signs in at more than one factory. Which one are you signing in to?')
              : t('This email signs in at more than one factory. Which one are you signing in to?')}
          </p>
          <div className="mt-3 space-y-2">
            {choices.map((plant) => (
              <label
                key={plant.factory_id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-sm ${factoryId === plant.factory_id ? 'border-primary bg-blue-50/60 ring-1 ring-primary' : 'hover:bg-slate-50'}`}
              >
                <input type="radio" name="factory" value={plant.factory_id} checked={factoryId === plant.factory_id} onChange={() => setFactoryId(plant.factory_id)} className="h-4 w-4" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{plant.name}</span>
                  <span className="block truncate font-mono text-xs text-muted">{plant.factory_id}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <Button type="submit" className="h-11 w-full text-base" disabled={loading || !factoryId}>
          {loading ? t('Signing in…') : t('Sign in')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full"
          disabled={loading}
          onClick={() => {
            setChoices(null);
            setError('');
          }}
        >
          {t('Back')}
        </Button>
      </form>
    );
  }

  if (mode === 'phone' && phone) {
    return (
      <form
        key="code"
        onSubmit={(e) => {
          e.preventDefault();
          void signInWithTheCode();
        }}
        className="mt-6 space-y-4"
      >
        <p className="text-sm text-muted">{t('We sent a 6-digit code on WhatsApp to {number}.', { number: showMobile(phone) })}</p>
        {testCode && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
            {t('Test mode: nothing is sent. Your code is {code}.', { code: testCode })}
          </p>
        )}
        <Field label={t('Code')}>
          <Input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus
            className="text-center font-mono text-lg tracking-[0.4em]"
            value={code}
            onChange={(e) => setCode(codeDigits(e.target.value))}
            required
          />
        </Field>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {note && !error && <p className="text-sm text-emerald-700" role="status">{note}</p>}
        <Button type="submit" className="h-11 w-full text-base" disabled={loading || code.length !== 6}>
          {loading ? t('Signing in…') : t('Sign in')}
        </Button>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => {
              setPhone(null);
              setCode('');
              setTestCode(null);
              setError('');
              setNote('');
            }}
          >
            {t('Change number')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading || resendIn > 0}
            onClick={() => {
              void askForCode(phone).then((ok) => { if (ok) setNote(t('A new code is on its way.')); });
            }}
          >
            {resendIn > 0 ? t('Resend code in {n} s', { n: resendIn }) : t('Resend code')}
          </Button>
        </div>
        <p className="text-xs text-muted">{t('No message? Check the number. If it is right, ask your factory admin to add it to your account.')}</p>
      </form>
    );
  }

  if (mode === 'phone') {
    return (
      <form
        key="phone"
        onSubmit={(e) => {
          e.preventDefault();
          const number = indianMobile(typedPhone);
          if (!number) {
            setError(t('Enter a 10-digit Indian mobile number.'));
            return;
          }
          void askForCode(number);
        }}
        className="mt-6 space-y-4"
      >
        <Field label={t('Mobile number')}>
          <div className="flex">
            <span className="inline-flex items-center rounded-l-md border border-r-0 bg-slate-50 px-3 text-sm text-muted">+91</span>
            <Input
              id="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
              maxLength={16}
              className="rounded-l-none"
              value={typedPhone}
              onChange={(e) => setTypedPhone(e.target.value)}
              required
            />
          </div>
        </Field>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <Button type="submit" className="h-11 w-full text-base" disabled={loading}>
          {loading ? t('Sending…') : t('Send code on WhatsApp')}
        </Button>
        <Button type="button" variant="ghost" className="h-10 w-full" disabled={loading} onClick={() => switchTo('password')}>
          {t('Use email and password instead')}
        </Button>
        <p className="text-xs text-muted">{t('Use the mobile number on your FloorBeat account. Your factory admin can add it on the Team page.')}</p>
      </form>
    );
  }

  return (
    <form
      key="account"
      onSubmit={(e) => {
        e.preventDefault();
        void signInWithPassword();
      }}
      className="mt-6 space-y-4"
    >
      <Field label={t('Email')}>
        {/* An email keyboard, but any login is accepted: stage's test logins are usernames. */}
        <Input
          id="email"
          type="text"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </Field>
      <Field label={t('Password')}>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <Button type="submit" className="h-11 w-full text-base" disabled={loading}>
        {loading ? t('Signing in…') : t('Sign in')}
      </Button>
      {codesOn && (
        <Button type="button" variant="ghost" className="h-10 w-full" disabled={loading} onClick={() => switchTo('phone')}>
          {t('Sign in with your mobile number instead')}
        </Button>
      )}
      <p className="text-xs text-muted">{forgot}</p>
    </form>
  );
}
