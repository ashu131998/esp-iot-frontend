/**
 * Signing in to the phone apps, rendered (server render): first an email and a password; only when
 * they fit accounts at more than one factory, a next step with those factories to pick from. The
 * FloorBeat app's own sign-in page around it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ refresh: () => {} }) }));

const { SignInSteps } = await import('@/components/auth/sign-in-steps');
const { DashboardLoginForm } = await import('@/components/dashboard-app/login-form');
const { DashboardAppMark } = await import('@/components/dashboard-app/app-mark');

function render(node: ReactNode, messages: Record<string, string> | null = null) {
  return renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>{node}</LocaleProvider>
    </QueryClientProvider>,
  ).replace(/<!-- -->/g, '');
}
const PLANTS = [{ factory_id: 'shree-mills', name: 'Shree Mills' }, { factory_id: 'shree-dyeing', name: 'Shree Dyeing' }];

describe('the first step', () => {
  it('an email and a password, no factory', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="Ask your admin." />);
    expect(html).toContain('Email');
    expect(html).toContain('Password');
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('Sign in');
    expect(html).toContain('Ask your admin.');
    expect(html).not.toContain('Choose your factory');
    expect(html.toLowerCase()).not.toContain('factory id');
  });
});

describe('the next step, when the email and password fit more than one factory', () => {
  it('those factories by name and ID, the first picked, and a way back', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="Ask your admin." choices={PLANTS} />);
    expect(html).toContain('Choose your factory');
    expect(html).toContain('This email signs in at more than one factory. Which one are you signing in to?');
    expect(html).toContain('Shree Mills');
    expect(html).toContain('shree-mills');
    expect(html).toContain('Shree Dyeing');
    const picked = (id: string) => new RegExp(`<input[^>]*(checked=""[^>]*value="${id}"|value="${id}"[^>]*checked="")`).test(html);
    expect(picked('shree-mills')).toBe(true);
    expect(picked('shree-dyeing')).toBe(false);
    expect(html).toContain('Back');
    expect(html).not.toContain('type="password"');   // the first step's fields are not asked again
  });

  it('in Hindi', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="x" choices={PLANTS} />, hi);
    expect(html).toContain('अपनी फ़ैक्टरी चुनें');
    expect(html).toContain('वापस');
  });
});

const CODES_ON = { available: true, testMode: false };

describe('with WhatsApp codes on: a mobile number first', () => {
  it('the number beside +91, a button that sends the code on WhatsApp, and the way to email and password', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="Ask your admin." otp={CODES_ON} />);
    expect(html).toContain('Mobile number');
    expect(html).toContain('>+91<');
    expect(html).toContain('type="tel"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('autoComplete="tel-national"');
    expect(html).toContain('Send code on WhatsApp');
    expect(html).toContain('Use email and password instead');
    expect(html).toContain('Use the mobile number on your FloorBeat account. Your factory admin can add it on the Team page.');
    expect(html).not.toContain('type="password"');
    expect(html).not.toContain('Ask your admin.');   // the password hint belongs to the password form
  });

  it('off (not set up): email and password only, no way to a number', () => {
    for (const otp of [null, { available: false, testMode: false }]) {
      const html = render(<SignInSteps onSignedIn={() => {}} forgot="Ask your admin." otp={otp} />);
      expect(html).toContain('type="password"');
      expect(html).not.toContain('Mobile number');
      expect(html).not.toContain('Sign in with your mobile number instead');
    }
  });

  it('the code step: the number it went to, a one-time-code field, resend and change number', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="x" otp={CODES_ON} start={{ phone: '9876543210' }} />);
    expect(html).toContain('We sent a 6-digit code on WhatsApp to +91 98765 43210.');
    expect(html).toContain('autoComplete="one-time-code"');
    expect(html).toContain('maxLength="6"');
    expect(html).toContain('Resend code');
    expect(html).toContain('Change number');
    expect(html).toContain('No message? Check the number. If it is right, ask your factory admin to add it to your account.');
    expect(html).not.toContain('Test mode');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);   // no code typed yet
  });

  it('on stage: the code is shown, nothing is sent', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="x" otp={{ available: true, testMode: true }} start={{ phone: '9876543210', testCode: '042913' }} />);
    expect(html).toContain('Test mode: nothing is sent. Your code is 042913.');
  });

  it('a number at several factories: the same choice, said of the number', () => {
    const html = render(<SignInSteps onSignedIn={() => {}} forgot="x" otp={CODES_ON} start={{ phone: '9876543210' }} choices={PLANTS} />);
    expect(html).toContain('This number signs in at more than one factory. Which one are you signing in to?');
    expect(html).toContain('Shree Dyeing');
  });

  it('in Hindi', () => {
    expect(render(<SignInSteps onSignedIn={() => {}} forgot="x" otp={CODES_ON} />, hi)).toContain('WhatsApp पर कोड भेजें');
    expect(render(<SignInSteps onSignedIn={() => {}} forgot="x" otp={CODES_ON} start={{ phone: '9876543210' }} />, hi))
      .toContain('हमने +91 98765 43210 पर WhatsApp से 6 अंकों का कोड भेजा है।');
  });
});

describe('the FloorBeat app\'s sign-in page', () => {
  it('with codes on, it says to sign in with the mobile number', () => {
    expect(render(<DashboardLoginForm otp={CODES_ON} />)).toContain('Your factory&#x27;s alerts, dashboard and stock. Sign in with your mobile number.');
    expect(render(<DashboardLoginForm otp={CODES_ON} />, hi)).toContain('अपने मोबाइल नंबर से साइन इन करें।');
  });

  it('its own mark and name; a session is renewed first', () => {
    const html = render(<DashboardLoginForm />);
    expect(html).toContain('FloorBeat');
    expect(html).toContain('Your factory&#x27;s alerts, dashboard and stock. Sign in with your work email.');
    expect(html).toContain('Signing you in…');   // the renewal runs first; the form shows once it fails
    expect(html).toContain('#0f172a');            // the dashboard app's dark mark, not the alerts app's orange one
    expect(html).toContain('floorbeat.in/privacy');
    expect(render(<DashboardLoginForm />, hi)).toContain('आपकी फ़ैक्टरी के अलर्ट, डैशबोर्ड और माल। अपने काम के ईमेल से साइन इन करें।');
  });

  it('the mark: the brand\'s ring in white, its pulse in orange, on dark blue', () => {
    const html = renderToString(<DashboardAppMark className="h-8 w-8" />);
    expect(html).toContain('fill="#0f172a"');
    expect(html).toContain('stroke="#f5561e"');
    expect(html).toContain('h-8 w-8');
  });
});
