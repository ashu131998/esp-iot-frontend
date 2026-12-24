/**
 * The Team page's forms (factory/team-accounts.tsx), rendered on the server: adding a person asks
 * for what the backend needs and explains the roles; managing one offers role, password, access
 * and removal, never for yourself (the panel hides that). In Hindi too.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { AuthUser } from '@/lib/auth-types';
import { hi } from '@/lib/i18n/messages/hi';
import { LocaleProvider } from '@/lib/i18n/context';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
// the form asks a company's admin for the plant (plant-field.tsx): here an admin of one factory, who is not asked
vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: null, loading: false }), getClientCsrf: () => 'csrf' }));

const { AddPersonForm, ManagePersonForm, AddPersonButton } = await import('@/components/factory/team-accounts');

function render(node: ReactNode, locale: 'en' | 'hi' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToString(
    <LocaleProvider locale={locale} messages={locale === 'hi' ? hi : {}}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </LocaleProvider>,
  ).replaceAll('<!-- -->', '');
}
const ravi: AuthUser = { user_id: 'u-ravi', role: 'employee', factory_id: 'mill', username: 'ravi', email: 'ravi@mill.in', status: 'active' };
const noop = () => {};

describe('adding a person', () => {
  it('a username, an optional email, the role explained, a password already generated', () => {
    const html = render(<AddPersonForm factoryId="mill" onDone={noop} />);
    for (const text of ['Username', 'Email (optional)', 'Role', 'Password', 'Admins can change everything. Operators run the day&#x27;s work, but cannot add or remove people. Employees can only look.', 'Generate', '>Add<']) {
      expect(html).toContain(text);
    }
    // the three a factory's account can be: a worker's (chosen to start with), the operator's, an admin's
    expect([...html.matchAll(/<option value="(employee|operator|admin)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]))
      .toEqual([['employee', 'employee'], ['operator', 'operator'], ['admin', 'admin']]);
    expect(html).toMatch(/<option value="employee"[^>]*selected/);
    expect(html).toMatch(/name="password"|autocomplete="new-password"/i);
    expect(html).toMatch(/value="[^"]{12,}"/);   // a password to hand over, generated
    expect(render(<AddPersonButton factoryId="mill" />)).toContain('Add person');
  });

  it('in Hindi', () => {
    const html = render(<AddPersonForm factoryId="mill" onDone={noop} />, 'hi');
    expect(html).toContain('एडमिन सब कुछ बदल सकते हैं। ऑपरेटर रोज़ का काम चलाते हैं, पर लोगों को जोड़ या हटा नहीं सकते। कर्मचारी सिर्फ़ देख सकते हैं।');
    expect(html).toMatch(/<option value="operator">ऑपरेटर<\/option>/);
    expect(html).toContain('बनाएँ');
  });
});

describe('managing a person', () => {
  it('who they are, their role to change, a new password, disable and remove', () => {
    const html = render(<ManagePersonForm factoryId="mill" user={ravi} onDone={noop} />);
    expect(html).toContain('ravi');
    expect(html).toContain('ravi@mill.in');
    expect(html).toMatch(/<select[^>]*>[\s\S]*<option value="employee"[^>]*selected/);
    for (const text of ['New password', 'Set password', 'Disable', 'Remove', 'They are signed out everywhere']) expect(html).toContain(text);
    expect(html).not.toContain('Enable');
  });

  it('a disabled account offers Enable; an admin is shown as one', () => {
    const html = render(<ManagePersonForm factoryId="mill" user={{ ...ravi, role: 'admin', status: 'disabled' }} onDone={noop} />);
    expect(html).toContain('Enable');
    expect(html).not.toMatch(/>Disable</);
    expect(html).toContain('disabled');
    expect(html).toMatch(/<option value="admin"[^>]*selected/);
  });
});

describe('the mobile number an account signs in with (a code on WhatsApp)', () => {
  it('adding a person: an optional mobile number beside +91, and what it is for', () => {
    const html = render(<AddPersonForm factoryId="mill" onDone={noop} />);
    expect(html).toContain('Mobile number (optional)');
    expect(html).toContain('>+91<');
    expect(html).toContain('type="tel"');
    expect(html).toContain('With a mobile number, they can sign in with a code sent to it on WhatsApp.');
    expect(render(<AddPersonForm factoryId="mill" onDone={noop} />, 'hi')).toContain('मोबाइल नंबर (वैकल्पिक)');
  });

  it('managing a person with a number: shown, in the field, nothing to save until it changes', () => {
    const html = render(<ManagePersonForm factoryId="mill" user={{ ...ravi, phone: '+919876543210' }} onDone={noop} />);
    expect(html).toContain('+91 98765 43210');
    expect(html).toContain('value="98765 43210"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Save number<\/button>/);
  });

  it('managing a person without one: an empty field to add it', () => {
    const html = render(<ManagePersonForm factoryId="mill" user={ravi} onDone={noop} />);
    expect(html).toContain('Mobile number');
    expect(html).not.toContain('+91 98765');
    expect(html).toContain('Save number');
    expect(html).not.toContain('Remove number');
  });
});
